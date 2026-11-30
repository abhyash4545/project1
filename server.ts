import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { initSchema } from './server/db.ts';
import { apiRouter } from './server/routes.ts';
import { seedPilotDatabaseIfEmpty } from './server/seed.ts';

function getOriginBase(req: express.Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured !== 'MY_APP_URL') {
    return configured.replace(/\/+$/, '');
  }
  const proto = req.get('x-forwarded-proto')?.split(',')[0]?.trim() || req.protocol || 'http';
  const host = req.get('x-forwarded-host')?.split(',')[0]?.trim() || req.get('host') || '127.0.0.1:3000';
  return `${proto}://${host}`;
}

async function startServer() {
  initSchema();
  seedPilotDatabaseIfEmpty();

  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '8mb' }));

  // Lightweight built-in gzip compression for production static & API payloads
  if (isProd) {
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      const accept = String(req.headers['accept-encoding'] || '');
      if (!accept.includes('gzip')) {
        next();
        return;
      }

      const originalWrite = res.write.bind(res);
      const originalEnd = res.end.bind(res);
      const chunks: Buffer[] = [];

      res.write = ((chunk: unknown, ...args: unknown[]) => {
        if (chunk) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        }
        return true;
      }) as typeof res.write;

      res.end = ((chunk?: unknown, ...args: unknown[]) => {
        if (chunk && typeof chunk !== 'function') {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        }
        const contentType = String(res.getHeader('Content-Type') || '');
        const compressible =
          /^(text\/|application\/(javascript|json|xml)|image\/svg\+xml)/i.test(contentType);
        const raw = Buffer.concat(chunks);

        if (!compressible || raw.length < 1024 || res.headersSent) {
          res.write = originalWrite;
          res.end = originalEnd;
          return originalEnd(raw.length > 0 ? raw : undefined);
        }

        const gz = zlib.gzipSync(raw, { level: 6 });
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Length', String(gz.length));
        res.write = originalWrite;
        res.end = originalEnd;
        return originalEnd(gz);
      }) as typeof res.end;

      next();
    });
  }

  // Security headers (preserving iframe embedding for AI Studio preview)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), payment=(), usb=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Strict same-origin / configured-origin check for API mutations
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      const host = req.get('x-forwarded-host')?.split(',')[0]?.trim() || req.get('host');
      const allowedAppUrl = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
        ? process.env.APP_URL.replace(/\/+$/, '')
        : null;
      let originHost = '';
      try {
        originHost = new URL(origin).host;
      } catch {
        res.status(403).json({ error: 'Invalid Origin header.' });
        return;
      }
      const sameHost = host && originHost === host;
      const matchesAppUrl = allowedAppUrl && origin === allowedAppUrl;
      if (!sameHost && !matchesAppUrl && req.method !== 'GET' && req.method !== 'HEAD') {
        res.status(403).json({ error: 'Cross-origin mutation rejected.' });
        return;
      }
      if (sameHost || matchesAppUrl) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
      }
    }
    next();
  });

  // SEO endpoints (served cleanly in both dev and production)
  app.get('/robots.txt', (req, res) => {
    const base = getOriginBase(req);
    res.type('text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        `Sitemap: ${base}/sitemap.xml`,
        '',
      ].join('\n'),
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const base = getOriginBase(req);
    const today = new Date().toISOString().slice(0, 10);
    res.type('application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(
      `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${base}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>`,
    );
  });

  app.use('/api', apiRouter);

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
      }),
    );
    app.use(
      express.static(distDir, {
        maxAge: '1h',
      }),
    );
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`SamadhanLens 181 server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SamadhanLens 181 server:', err);
  process.exit(1);
});
