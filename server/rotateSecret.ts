import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * SamadhanLens 181 - Cryptographic Secret Rotation Engine
 *
 * Implements NIST SP 800-57 guidelines for Cryptoperiods and Key Management.
 * Generates 256-bit cryptographically secure hex keys for HMAC-SHA256 session signing
 * and automates zero-downtime key rotation procedures.
 */

function generateCryptographicKey(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function performSecretRotation(options: { updateLocalEnv?: boolean } = {}) {
  const newSecret = generateCryptographicKey();
  const timestamp = new Date().toISOString();

  console.log('='.repeat(72));
  console.log('  SAMADHANLENS 181 - PERIODIC CRYPTOGRAPHIC SECRET ROTATION');
  console.log('='.repeat(72));
  console.log(`[INFO] Rotation Timestamp: ${timestamp}`);
  console.log(`[INFO] Entropy: 256 bits (CSPRNG crypto.randomBytes)`);
  console.log(`[INFO] Algorithm: HMAC-SHA256 Token Signing`);
  console.log('');
  console.log(`Generated New SESSION_SECRET:`);
  console.log(`  ${newSecret}`);
  console.log('');

  const envPath = path.resolve(process.cwd(), '.env');
  const envExamplePath = path.resolve(process.cwd(), '.env.example');

  if (options.updateLocalEnv && fs.existsSync(envPath)) {
    try {
      const currentContent = fs.readFileSync(envPath, 'utf8');
      const lines = currentContent.split('\n');
      let currentSecret = '';

      for (const line of lines) {
        if (line.startsWith('SESSION_SECRET=')) {
          currentSecret = line.slice('SESSION_SECRET='.length).trim();
          break;
        }
      }

      const updatedLines = lines.map((line) => {
        if (line.startsWith('SESSION_SECRET=')) {
          return `SESSION_SECRET=${newSecret}`;
        }
        if (line.startsWith('SESSION_SECRET_PREVIOUS=')) {
          return `SESSION_SECRET_PREVIOUS=${currentSecret}`;
        }
        return line;
      });

      // If SESSION_SECRET_PREVIOUS didn't exist in file, add it
      if (!currentContent.includes('SESSION_SECRET_PREVIOUS=') && currentSecret) {
        updatedLines.push(`SESSION_SECRET_PREVIOUS=${currentSecret}`);
      }

      fs.writeFileSync(envPath, updatedLines.join('\n'), 'utf8');
      console.log(`[SUCCESS] Updated .env file with new active key and promoted previous key for zero-downtime grace period.`);
    } catch (err) {
      console.error(`[ERROR] Could not automatically update .env:`, err);
    }
  }

  console.log('ZERO-DOWNTIME ROTATION PROTOCOL INSTRUCTIONS:');
  console.log('1. Set SESSION_SECRET_PREVIOUS in production environment to current SESSION_SECRET.');
  console.log('2. Set SESSION_SECRET in production environment to the newly generated key.');
  console.log('3. Deploy or reload the application.');
  console.log('4. Active sessions remain valid during the 12-hour grace period via previous-key fallback.');
  console.log('');
  console.log('GOOGLE CLOUD SECRET MANAGER COMMANDS:');
  console.log(`  # 1. Update previous secret version`);
  console.log(`  gcloud secrets versions add SESSION_SECRET_PREVIOUS --data-file=<(printf "%s" "$CURRENT_SECRET")`);
  console.log(`  # 2. Add new active secret version`);
  console.log(`  printf "%s" "${newSecret}" | gcloud secrets versions add SESSION_SECRET --data-file=-`);
  console.log('='.repeat(72));

  return { newSecret, timestamp };
}

// Allow CLI execution: `tsx server/rotateSecret.ts`
if (process.argv[1]?.endsWith('rotateSecret.ts')) {
  const shouldUpdate = process.argv.includes('--update-env');
  performSecretRotation({ updateLocalEnv: shouldUpdate });
}
