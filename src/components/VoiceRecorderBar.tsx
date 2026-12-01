import React, { useState } from 'react';
import {
  Check,
  Mic,
  MicOff,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import { useVoiceAssistant } from '../lib/voiceEngine';
import type { ChatbotLanguage } from '../types';

interface VoiceRecorderBarProps {
  language: ChatbotLanguage;
  onApplyTranscript: (text: string, mode: 'replace' | 'append') => void;
  applyButtonLabel?: string;
  compact?: boolean;
}

export const VoiceRecorderBar: React.FC<VoiceRecorderBarProps> = ({
  language,
  onApplyTranscript,
  applyButtonLabel = 'Use Voice Text',
  compact = false,
}) => {
  const [consentVerified, setConsentVerified] = useState(true);

  const {
    isRecording,
    isTranscribing,
    permissionDenied,
    liveTranscript,
    editedTranscript,
    setEditedTranscript,
    waveformLevels,
    voiceError,
    speechSupported,
    startRecording,
    stopRecording,
    retryRecording,
    clearTranscript,
  } = useVoiceAssistant({
    language,
    consentVerified,
  });

  const handleApply = () => {
    const clean = editedTranscript.trim();
    if (!clean) return;
    onApplyTranscript(clean, compact ? 'replace' : 'append');
    clearTranscript();
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-[#0B192E] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={consentVerified}
            onChange={(e) => setConsentVerified(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-[#15803D] focus:ring-[#15803D]"
          />
          <span>
            {language === 'hi'
              ? 'नागरिक वॉयस रिकॉर्डिंग सहमति सत्यापित'
              : 'Citizen voice consent verified'}
          </span>
        </label>

        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
          {language === 'hi' ? 'hi-IN' : language === 'hinglish' ? 'hi-IN / en-IN' : 'en-IN'}
          {speechSupported ? ' · Live STT' : ' · Audio/Text Fallback'}
        </span>
      </div>

      {/* Animated Waveform Visualizer */}
      <div
        aria-label="Microphone audio waveform"
        className="flex h-9 items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#07111e] px-3"
      >
        {waveformLevels.map((lvl, idx) => {
          const pct = isRecording ? Math.max(22, Math.round(lvl * 100)) : 14;
          return (
            <span
              key={idx}
              style={{ height: `${pct}%` }}
              className={`w-1 rounded-full transition-all duration-100 ${
                isRecording
                  ? 'bg-[#EA580C] dark:bg-amber-400'
                  : 'bg-slate-300 dark:bg-slate-700'
              }`}
            />
          );
        })}
        <span className="ml-2 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
          {isRecording
            ? language === 'hi'
              ? 'सुन रहा है...'
              : 'Listening...'
            : isTranscribing
              ? 'Transcribing...'
              : 'Ready'}
        </span>
      </div>

      {/* Recording Controls */}
      <div className="flex flex-wrap items-center gap-1.5">
        {!isRecording ? (
          <button
            type="button"
            onClick={() => void startRecording()}
            disabled={!consentVerified || isTranscribing}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#EA580C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#DC4C04] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Start Recording</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap shrink-0"
          >
            <Square className="h-3 w-3 fill-current" aria-hidden="true" />
            <span>Stop Recording</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => void retryRecording()}
          disabled={!consentVerified || isTranscribing}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1E35] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#0F294A] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          <span>Retry</span>
        </button>

        <button
          type="button"
          onClick={clearTranscript}
          disabled={isRecording && !editedTranscript}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1E35] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-red-500 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Trash2 className="h-3 w-3" aria-hidden="true" />
          <span>Clear</span>
        </button>
      </div>

      {voiceError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-2 text-[11px] text-amber-900 dark:text-amber-200"
        >
          <MicOff className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{voiceError}</span>
        </div>
      )}

      {/* Editable Recognized / Fallback Text Area */}
      {(editedTranscript || liveTranscript || permissionDenied) && (
        <div className="space-y-2">
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
            {permissionDenied
              ? 'Text Fallback (Type your complaint here if mic is unavailable):'
              : 'Review & Edit Recognized Speech:'}
          </label>
          <textarea
            rows={compact ? 2 : 3}
            value={editedTranscript}
            onChange={(e) => setEditedTranscript(e.target.value)}
            placeholder={
              language === 'hi'
                ? 'यहाँ बोली गई शिकायत समीक्षा या संपादित करें...'
                : 'Review or edit recognized speech before sending...'
            }
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1E35] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:border-[#0F294A] focus:outline-none"
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleApply}
              disabled={!editedTranscript.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{applyButtonLabel}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
