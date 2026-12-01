import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  FileText,
  Mic,
  ShieldAlert,
  CheckCheck,
  AlertTriangle,
  Send,
} from 'lucide-react';
import { PILOT_DISTRICT_BLOCKS } from '../data/mpDistricts';
import { apiFetch, ApiError } from '../lib/api';
import { runDemoGrievanceAnalysis } from '../lib/demoSimulation';
import type { NlpAnalysisResponse, SessionUser } from '../types';

interface GrievanceAnalyzerDrawerProps {
  isOpen: boolean;
  user: SessionUser | null;
  onClose: () => void;
  onAnalyzedAndSaved: () => void;
}

const SAMPLE_GRIEVANCES = [
  {
    label: 'Hindi (Handpump Reopen + PII)',
    district: 'Sehore',
    block: 'Nasrullaganj',
    reopenCount: 2,
    text: 'मेरा नाम रमेश पाटीदार है, वार्ड 4 का इंडिया मार्क II हैंडपंप 10 दिन में दूसरी बार बंद हो गया है। पिछली बार बिना सिलेंडर वॉशर बदले टिकट बंद कर दिया गया। संपर्क 9826012345।',
  },
  {
    label: 'Hinglish (Tail-End Pressure)',
    district: 'Vidisha',
    block: 'Basoda',
    reopenCount: 1,
    text: 'Basoda Feeder B tail-end basti mein subah nal jal supply mein bilkul pressure nahi aa raha hai, beech ke valve khule rehte hain.',
  },
  {
    label: 'English (Voltage Motor Burnout)',
    district: 'Raisen',
    block: 'Goharganj',
    reopenCount: 2,
    text: 'Overhead tank 5HP borewell motor burnt twice in 3 weeks due to single-phase low voltage drop. Previous ticket closed citing electricity discom.',
  },
];

export const GrievanceAnalyzerDrawer: React.FC<GrievanceAnalyzerDrawerProps> = ({
  isOpen,
  user,
  onClose,
  onAnalyzedAndSaved,
}) => {
  const [district, setDistrict] = useState<string>('Sehore');
  const [block, setBlock] = useState<string>('Nasrullaganj');
  const [rawText, setRawText] = useState<string>('');
  const [reopenCount, setReopenCount] = useState<number>(0);
  const [audioConsentVerified, setAudioConsentVerified] = useState<boolean>(false);
  const [saveToLedger, setSaveToLedger] = useState<boolean>(true);
  const [transcribing, setTranscribing] = useState<boolean>(false);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<NlpAnalysisResponse | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    drawerRef.current?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isDemoMode = user?.id === 'DEMO-GUEST';

  const handleDistrictChange = (nextDistrict: string) => {
    setDistrict(nextDistrict);
    const blocks = PILOT_DISTRICT_BLOCKS[nextDistrict] ?? [];
    setBlock(blocks[0] ?? '');
  };

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (!audioConsentVerified) {
      e.target.value = '';
      setError('Speech-to-text blocked: verify citizen audio consent first.');
      return;
    }

    if (isDemoMode) {
      e.target.value = '';
      setError('Audio transcription requires a verified pilot officer session (unavailable in Easy Demo sandbox).');
      return;
    }

    const allowedTypes = ['audio/webm', 'audio/mp3', 'audio/mpeg', 'audio/wav', 'audio/ogg'];
    if (!allowedTypes.includes(file.type)) {
      e.target.value = '';
      setError('Unsupported audio format. Please upload WAV, MP3, OGG, or WebM audio.');
      return;
    }

    if (file.size > 4_200_000) {
      e.target.value = '';
      setError('Audio recording exceeds the 4.2 MB pilot upload limit.');
      return;
    }

    setTranscribing(true);
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const chunks: string[] = [];
      for (let i = 0; i < bytes.byteLength; i += 8192) {
        chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
      }
      const audioBase64 = btoa(chunks.join(''));

      const res = await apiFetch<{ redactedTranscript: string; redactionCount: number }>(
        '/nlp/transcribe-consented',
        {
          method: 'POST',
          body: JSON.stringify({
            audioBase64,
            mimeType: file.type,
            audioConsentVerified: true,
          }),
        },
      );
      setRawText((prev) => (prev ? `${prev}\n${res.redactedTranscript}` : res.redactedTranscript));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Consented audio transcription failed.');
    } finally {
      setTranscribing(false);
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    setAnalyzing(true);

    try {
      if (isDemoMode) {
        const sim = runDemoGrievanceAnalysis({ rawText, district, block, reopenCount });
        setResult(sim);
        return;
      }

      const res = await apiFetch<NlpAnalysisResponse>('/nlp/analyze-grievance', {
        method: 'POST',
        body: JSON.stringify({
          rawText,
          district,
          block,
          reopenCount,
          audioConsentVerified,
          saveToLedger,
        }),
      });
      setResult(res);
      if (saveToLedger) {
        onAnalyzedAndSaved();
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.details?.join(' · ') || err.message);
      } else {
        setError('Unable to analyze grievance.');
      }
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="analyzer-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={drawerRef}
        tabIndex={-1}
        className="flex h-full w-full max-w-2xl flex-col border-l border-slate-200 dark:border-emerald-200/15 bg-white dark:bg-[#081714] shadow-2xl focus:outline-none"
      >
        {/* Chat-Header Inspired Triage Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0b201b] px-6 py-4">
          <div>
            <h2 id="analyzer-drawer-title" className="font-display text-base font-bold text-slate-900 dark:text-white">
              Bilingual Grievance Root-Cause Thread
            </h2>
            <p className="text-xs font-mono text-emerald-700 dark:text-emerald-300">
              Hindi / Hinglish / English NLP · Auto PII Scrubbing · {isDemoMode ? 'Easy Demo Sandbox' : 'Advisory Only'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white"
            aria-label="Close analyzer drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          <div>
            <div className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              Load De-Identified Test Sample
            </div>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_GRIEVANCES.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => {
                    setDistrict(s.district);
                    setBlock(s.block);
                    setReopenCount(s.reopenCount);
                    setRawText(s.text);
                    setResult(null);
                    setError(null);
                  }}
                  className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 hover:bg-emerald-500/10"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleAnalyze} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="nlp-district" className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Pilot District
                </label>
                <select
                  id="nlp-district"
                  value={district}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
                >
                  {Object.keys(PILOT_DISTRICT_BLOCKS).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="nlp-block" className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Block / Tehsil
                </label>
                <select
                  id="nlp-block"
                  value={block}
                  onChange={(e) => setBlock(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
                >
                  {(PILOT_DISTRICT_BLOCKS[district] ?? []).map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="nlp-reopens" className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Prior Reopen Count
                </label>
                <input
                  id="nlp-reopens"
                  type="number"
                  min={0}
                  max={10}
                  value={reopenCount}
                  onChange={(e) => setReopenCount(Number(e.target.value) || 0)}
                  className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="nlp-text" className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Grievance Description (Hindi, Hinglish, or English — PII masked before saving/AI)
              </label>
              <textarea
                id="nlp-text"
                rows={4}
                required
                minLength={10}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Type or paste CM Helpline 181 complaint message..."
                className="w-full rounded-2xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-4 py-3 text-sm leading-relaxed text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <input
                  id="consent-check"
                  type="checkbox"
                  checked={audioConsentVerified}
                  onChange={(e) => setAudioConsentVerified(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-white/20 accent-emerald-600"
                />
                <label htmlFor="consent-check" className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-white">Citizen explicit audio consent verified.</span> Speech-to-text transcription is strictly blocked unless caller consent is documented.
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                    audioConsentVerified && !isDemoMode
                      ? 'cursor-pointer border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200 hover:bg-emerald-500/20'
                      : 'cursor-not-allowed border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-400 dark:text-slate-500'
                  }`}
                >
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{transcribing ? 'Transcribing audio...' : 'Transcribe Consented Audio'}</span>
                  <input
                    type="file"
                    accept="audio/*"
                    disabled={!audioConsentVerified || transcribing || isDemoMode}
                    onChange={handleAudioUpload}
                    className="sr-only"
                  />
                </label>

                {!isDemoMode && (
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={saveToLedger}
                      onChange={(e) => setSaveToLedger(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 dark:border-white/20 accent-emerald-600"
                    />
                    <span>Save redacted record to ledger</span>
                  </label>
                )}
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-200" role="alert">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-300 dark:border-white/15 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={analyzing || rawText.trim().length < 10}
                className="inline-flex items-center gap-2 rounded-xl bg-[#1F7A4D] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#19663F] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{analyzing ? 'Redacting PII & Analyzing...' : 'Analyze Grievance'}</span>
              </button>
            </div>
          </form>

          {analyzing && (
            <div className="chat-bubble-in rounded-2xl p-4 text-sm text-emerald-700 dark:text-emerald-200" aria-live="polite">
              Scrubbing PII tokens → Checking 30-day block duplicates → Mapping CM Helpline taxonomy &amp; root cause...
            </div>
          )}

          {/* Chat-Thread Style Analysis Output */}
          {result && (
            <div className="space-y-4 border-t border-slate-200 dark:border-white/10 pt-5" aria-live="polite">
              {/* Outgoing Scrubbed Submission Bubble */}
              <div className="flex justify-end">
                <div className="chat-bubble-out max-w-[92%] rounded-2xl rounded-tr-sm p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-4 text-[11px] font-mono text-emerald-800 dark:text-emerald-300 tabular-nums">
                    <span>Redacted Grievance Input · {district} / {block}</span>
                    <span className="inline-flex items-center gap-1">
                      <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      PII Masked: {result.piiRedactedCount}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-900 dark:text-slate-100">{result.redactedText}</p>
                </div>
              </div>

              {/* Incoming Diagnostic Synthesis Bubble */}
              <div className="flex justify-start">
                <div className="chat-bubble-in max-w-[96%] rounded-2xl rounded-tl-sm p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-white/10 pb-2.5 text-xs">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                      {result.analysis.category} · {result.analysis.subcategory}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {result.savedGrievanceId ? `${result.savedGrievanceId} · ` : ''}
                      {result.analysis.matchedClusterId} · {result.modelName}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Summary (English)</div>
                      <p className="mt-1 text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                        {result.analysis.bilingualSummaryEn}
                      </p>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">सारांश (Hindi)</div>
                      <p className="mt-1 text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                        {result.analysis.bilingualSummaryHi}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-white/10 pt-2.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    <span>
                      Near-duplicates in {block}:{' '}
                      <strong className="text-slate-900 dark:text-white">{result.duplicateMatch.nearDuplicateCount}</strong>{' '}
                      ({Math.round(result.duplicateMatch.highestSimilarity * 100)}% max similarity)
                    </span>
                    <span className="font-mono text-amber-700 dark:text-amber-300">
                      Flag: {result.analysis.resolutionQualityFlag}
                    </span>
                  </div>

                  <div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Evidence Signals Cited</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-slate-700 dark:text-slate-300">
                      {result.analysis.evidenceSignals.map((sig, idx) => (
                        <li key={idx}>{sig}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Recommended Preventive SOP (Advisory Only)</span>
                    </div>
                    <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                      {result.analysis.advisorySop}
                    </p>
                  </div>

                  <div className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-400">
                    {result.guardrailPassed ? (
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-500" aria-hidden="true" />
                    )}
                    <span>
                      Advisory Only — Requires Officer Review. {result.analysis.guardrailNote}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
