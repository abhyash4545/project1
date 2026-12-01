import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  MapPin,
  Upload,
  X,
} from 'lucide-react';
import { captureLiveGpsLocation, stampGeoTagOnCanvas } from '../lib/geoTools';
import type { GeoLocationCapture, GeoTagPhotoCapture } from '../types';

interface GeoTagCameraModalProps {
  isOpen: boolean;
  district?: string;
  locationDetails?: string;
  initialCoords?: { lat: number; lng: number; accuracy?: number } | null;
  onClose: () => void;
  onAttachPhoto: (photo: GeoTagPhotoCapture, gps?: GeoLocationCapture | null) => void;
}

export const GeoTagCameraModal: React.FC<GeoTagCameraModalProps> = ({
  isOpen,
  district,
  locationDetails,
  initialCoords = null,
  onClose,
  onAttachPhoto,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [gpsCapture, setGpsCapture] = useState<GeoLocationCapture | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy?: number } | null>(
    initialCoords,
  );
  const [locating, setLocating] = useState(false);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [capturedFileName, setCapturedFileName] = useState<string>('geotag_evidence.jpg');

  useEffect(() => {
    setCoords(initialCoords);
  }, [initialCoords]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('keydown', handleEsc);
      stopCamera();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCaptureGps = async () => {
    setLocating(true);
    setCameraError(null);
    try {
      const gps = await captureLiveGpsLocation();
      setGpsCapture(gps);
      setCoords({ lat: gps.lat, lng: gps.lng, accuracy: gps.accuracy });
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Unable to capture GPS location.');
    } finally {
      setLocating(false);
    }
  };

  const handleStartCamera = async () => {
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera stream is unavailable here. Use "Upload Photo" below to attach & geo-tag an image.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
      });
    } catch {
      setCameraError('Camera access was denied or unavailable. Please upload a photo file below instead.');
    }
  };

  const handleSnapFromVideo = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const stampedUrl = stampGeoTagOnCanvas({
      source: video,
      width: video.videoWidth,
      height: video.videoHeight,
      coords,
      district: gpsCapture?.nearestDistrict ?? district,
      locationDetails,
    });
    setCapturedPreview(stampedUrl);
    setCapturedFileName(`MP181_geotag_${Date.now().toString(36)}.jpg`);
    stopCamera();
  };

  const handleFileFallback = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setCameraError('Please select a JPG, PNG, or WEBP image.');
      return;
    }
    setCameraError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const img = new Image();
      img.onload = () => {
        try {
          const stamped = stampGeoTagOnCanvas({
            source: img,
            width: img.naturalWidth || 800,
            height: img.naturalHeight || 600,
            coords,
            district: gpsCapture?.nearestDistrict ?? district,
            locationDetails,
          });
          setCapturedPreview(stamped);
        } catch {
          setCapturedPreview(dataUrl);
        }
        setCapturedFileName(`geotag_${file.name.replace(/[^\w.\-]/g, '_').slice(0, 60)}`);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmAttach = () => {
    if (!capturedPreview) return;
    onAttachPhoto(
      {
        fileName: capturedFileName,
        mimeType: 'image/jpeg',
        previewUrl: capturedPreview,
        geoLat: coords?.lat ?? null,
        geoLng: coords?.lng ?? null,
        geoAccuracy: coords?.accuracy ?? null,
        capturedAt: new Date().toISOString(),
      },
      gpsCapture,
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07111e]/70 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="geotag-modal-title"
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0A1628] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
            <h2 id="geotag-modal-title" className="text-sm font-bold text-[#0F294A] dark:text-white">
              Geo-Tag Evidence Camera
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Geo-Tag Camera"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* GPS Tag Status */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-white/[0.03] px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
              <MapPin className="h-4 w-4 text-[#15803D] dark:text-emerald-400 shrink-0" aria-hidden="true" />
              {coords ? (
                <span className="font-mono tabular-nums">
                  {coords.lat.toFixed(5)}°N, {coords.lng.toFixed(5)}°E
                  {gpsCapture ? ` · ${gpsCapture.nearestDistrict}` : ''}
                </span>
              ) : (
                <span>No GPS stamp yet (optional)</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => void handleCaptureGps()}
              disabled={locating}
              className="rounded-lg bg-[#0F294A] dark:bg-[#EA580C] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {locating ? 'Locating...' : coords ? 'Refresh GPS' : 'Add Live GPS'}
            </button>
          </div>

          {cameraError && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
              {cameraError}
            </div>
          )}

          {/* Camera Viewport or Captured Preview */}
          {cameraActive && (
            <div className="space-y-2.5">
              <div className="overflow-hidden rounded-xl border border-slate-300 dark:border-slate-700 bg-black">
                <video ref={videoRef} playsInline muted className="h-60 w-full object-cover" />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={stopCamera}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  Cancel Camera
                </button>
                <button
                  type="button"
                  onClick={handleSnapFromVideo}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#DC4C04]"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Capture Geo-Tagged Photo</span>
                </button>
              </div>
            </div>
          )}

          {capturedPreview && !cameraActive && (
            <div className="space-y-2">
              <img
                src={capturedPreview}
                alt="Geo-tagged grievance preview"
                className="max-h-64 w-full rounded-xl border border-slate-300 dark:border-slate-700 object-contain bg-slate-950"
              />
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-mono truncate">{capturedFileName}</span>
                <button
                  type="button"
                  onClick={() => setCapturedPreview(null)}
                  className="text-[#EA580C] hover:underline whitespace-nowrap shrink-0"
                >
                  Retake
                </button>
              </div>
            </div>
          )}

          {!cameraActive && !capturedPreview && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void handleStartCamera()}
                className="flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-white/[0.03] p-5 text-xs font-semibold text-[#0F294A] dark:text-white hover:border-[#EA580C]"
              >
                <Camera className="h-6 w-6 text-[#EA580C]" aria-hidden="true" />
                <span>Open Live Camera</span>
              </button>

              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-white/[0.03] p-5 text-xs font-semibold text-[#0F294A] dark:text-white hover:border-[#15803D]">
                <Upload className="h-6 w-6 text-[#15803D] dark:text-emerald-400" aria-hidden="true" />
                <span>Upload &amp; Stamp Photo</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  onChange={handleFileFallback}
                  className="sr-only"
                />
              </label>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800 px-5 py-3.5 bg-slate-50 dark:bg-[#081322]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            Close
          </button>
          <button
            type="button"
            disabled={!capturedPreview}
            onClick={handleConfirmAttach}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Attach Geo-Tagged Photo</span>
          </button>
        </div>
      </div>
    </div>
  );
};
