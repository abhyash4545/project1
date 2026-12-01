import { MP_55_DISTRICTS, type MpDistrictRecord } from '../data/mpDistricts';
import type { GeoLocationCapture } from '../types';

export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function findNearestMpDistrict(lat: number, lng: number): {
  district: MpDistrictRecord;
  distanceKm: number;
} {
  let nearest = MP_55_DISTRICTS[0];
  let minDistance = Infinity;

  for (const d of MP_55_DISTRICTS) {
    const dist = haversineDistanceKm(lat, lng, d.lat, d.lng);
    if (dist < minDistance) {
      minDistance = dist;
      nearest = d;
    }
  }

  return {
    district: nearest,
    distanceKm: Number(minDistance.toFixed(1)),
  };
}

export function captureLiveGpsLocation(timeoutMs = 10000): Promise<GeoLocationCapture> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('GPS geolocation is not supported in this browser. Please select your district manually.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        const accuracy = Math.round(position.coords.accuracy || 0);
        const { district, distanceKm } = findNearestMpDistrict(lat, lng);

        resolve({
          lat,
          lng,
          accuracy,
          nearestDistrict: district.nameEn,
          distanceKm,
          capturedAt: new Date().toISOString(),
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error('Location permission denied. Please select your MP district and enter ward/block manually.'));
        } else if (err.code === err.TIMEOUT) {
          reject(new Error('GPS request timed out. Please retry outdoors or enter location manually.'));
        } else {
          reject(new Error('Unable to read GPS signal right now. You can enter your ward/block manually.'));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 30_000,
      },
    );
  });
}

export function stampGeoTagOnCanvas(params: {
  source: HTMLVideoElement | HTMLImageElement;
  width: number;
  height: number;
  coords: { lat: number; lng: number; accuracy?: number | null } | null;
  district?: string;
  locationDetails?: string;
}): string {
  const maxWidth = 1080;
  const scale = params.width > maxWidth ? maxWidth / params.width : 1;
  const targetW = Math.max(320, Math.round(params.width * scale));
  const targetH = Math.max(240, Math.round(params.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize canvas for geo-tag stamping.');
  }

  ctx.drawImage(params.source, 0, 0, targetW, targetH);

  const barHeight = 64;
  ctx.fillStyle = 'rgba(7, 17, 30, 0.82)';
  ctx.fillRect(0, targetH - barHeight, targetW, barHeight);

  ctx.fillStyle = '#EA580C';
  ctx.fillRect(0, targetH - barHeight, 6, barHeight);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 15px sans-serif';
  const locLine = [
    params.district ? `MP · ${params.district}` : 'SamadhanLens 181 Geo-Tag',
    params.locationDetails ? params.locationDetails.slice(0, 42) : null,
  ]
    .filter(Boolean)
    .join(' — ');
  ctx.fillText(locLine, 18, targetH - 36);

  ctx.fillStyle = '#FCD34D';
  ctx.font = '13px monospace';
  const timestamp = new Date().toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const gpsLine = params.coords
    ? `GPS: ${params.coords.lat.toFixed(5)}°N, ${params.coords.lng.toFixed(5)}°E (±${Math.round(params.coords.accuracy ?? 0)}m) · ${timestamp}`
    : `Timestamp: ${timestamp} · Location entered manually`;
  ctx.fillText(gpsLine, 18, targetH - 14);

  return canvas.toDataURL('image/jpeg', 0.85);
}
