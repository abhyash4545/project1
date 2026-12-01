import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, ApiError } from './api';
import type { ChatbotLanguage } from '../types';

interface SpeechRecognitionResultAlternative {
  transcript: string;
}

interface SpeechRecognitionResultItem {
  isFinal: boolean;
  0: SpeechRecognitionResultAlternative;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultItem>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface SpeechWindow extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

const DEFAULT_WAVE = Array.from({ length: 16 }, () => 0.14);

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as SpeechWindow;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function detectSpokenLanguage(text: string, fallback: ChatbotLanguage): 'hi' | 'en' | 'hinglish' {
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (fallback === 'hinglish') return 'hinglish';
  return fallback;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to encode audio recording.'));
    reader.readAsDataURL(blob);
  });
}

export function useVoiceAssistant(params: {
  language: ChatbotLanguage;
  consentVerified: boolean;
}) {
  const { language, consentVerified } = params;
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [editedTranscript, setEditedTranscript] = useState('');
  const [waveformLevels, setWaveformLevels] = useState<number[]>(DEFAULT_WAVE);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const finalTranscriptRef = useRef('');

  const cleanupMedia = useCallback(() => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setWaveformLevels(DEFAULT_WAVE);
  }, []);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupMedia();
    };
  }, [cleanupMedia]);

  const startWaveformMeter = useCallback((stream: MediaStream) => {
    if (typeof window === 'undefined' || typeof window.AudioContext === 'undefined') return;
    try {
      const ctx = new window.AudioContext();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const buffer = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteFrequencyData(buffer);
        const bars: number[] = [];
        for (let i = 0; i < 16; i += 1) {
          const val = buffer[i % buffer.length] ?? 0;
          bars.push(Math.max(0.14, Math.min(1, val / 180)));
        }
        setWaveformLevels(bars);
        animFrameRef.current = requestAnimationFrame(tick);
      };
      animFrameRef.current = requestAnimationFrame(tick);
    } catch {
      // Fallback animated wave if AudioContext unavailable
    }
  }, []);

  const stopRecording = useCallback(() => {
    setIsRecording(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        cleanupMedia();
      }
    } else {
      cleanupMedia();
    }
  }, [cleanupMedia]);

  const startRecording = useCallback(async () => {
    setVoiceError(null);
    setPermissionDenied(false);

    if (!consentVerified) {
      setVoiceError('Please tick the Citizen Voice Consent checkbox before recording.');
      return;
    }

    const speechSupported = isSpeechRecognitionSupported();
    const hasGetUserMedia =
      typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

    if (!speechSupported && !hasGetUserMedia) {
      setPermissionDenied(true);
      setVoiceError('Voice recording is not supported in this browser. Please type your complaint below.');
      return;
    }

    finalTranscriptRef.current = '';
    setLiveTranscript('');
    setIsRecording(true);

    // 1. Optional live Web Speech API recognition
    if (speechSupported) {
      try {
        const w = window as SpeechWindow;
        const RecCtor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
        if (RecCtor) {
          const rec = new RecCtor();
          rec.lang = language === 'en' ? 'en-IN' : 'hi-IN';
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (ev) => {
            let finalPart = '';
            let interimPart = '';
            for (let i = 0; i < ev.results.length; i += 1) {
              const item = ev.results[i];
              if (item.isFinal) {
                finalPart += `${item[0].transcript} `;
              } else {
                interimPart += item[0].transcript;
              }
            }
            const combined = `${finalPart}${interimPart}`.trim();
            finalTranscriptRef.current = finalPart.trim() || combined;
            setLiveTranscript(combined);
            setEditedTranscript(combined);
          };
          rec.onerror = (ev) => {
            if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
              setPermissionDenied(true);
              setVoiceError('Microphone access was denied. Please use the text box fallback below.');
              setIsRecording(false);
            }
          };
          rec.onend = () => {
            recognitionRef.current = null;
          };
          recognitionRef.current = rec;
          rec.start();
        }
      } catch {
        // Continue with MediaRecorder if SpeechRecognition start fails
      }
    }

    // 2. Capture microphone audio for waveform & optional Gemini STT fallback
    if (hasGetUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        startWaveformMeter(stream);

        if (typeof MediaRecorder !== 'undefined') {
          const preferredMime = MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : MediaRecorder.isTypeSupported('audio/ogg')
              ? 'audio/ogg'
              : '';
          const recorder = preferredMime
            ? new MediaRecorder(stream, { mimeType: preferredMime })
            : new MediaRecorder(stream);

          chunksRef.current = [];
          recorder.ondataavailable = (ev) => {
            if (ev.data.size > 0) chunksRef.current.push(ev.data);
          };
          recorder.onstop = async () => {
            const chunks = chunksRef.current;
            chunksRef.current = [];
            cleanupMedia();

            // If browser live speech already captured usable text, keep it; otherwise try Gemini STT
            if (!finalTranscriptRef.current.trim() && chunks.length > 0) {
              const rawMime = recorder.mimeType || 'audio/webm';
              const normalizedMime: 'audio/webm' | 'audio/ogg' | 'audio/wav' =
                rawMime.includes('ogg') ? 'audio/ogg' : rawMime.includes('wav') ? 'audio/wav' : 'audio/webm';
              const blob = new Blob(chunks, { type: normalizedMime });
              if (blob.size > 1200) {
                setIsTranscribing(true);
                try {
                  const audioBase64 = await blobToBase64(blob);
                  const res = await apiFetch<{ redactedTranscript: string }>('/chatbot/transcribe', {
                    method: 'POST',
                    body: JSON.stringify({
                      audioBase64,
                      mimeType: normalizedMime,
                      language,
                      audioConsentVerified: true,
                    }),
                  });
                  setLiveTranscript(res.redactedTranscript);
                  setEditedTranscript(res.redactedTranscript);
                } catch (err) {
                  const msg =
                    err instanceof ApiError
                      ? err.message
                      : 'Speech transcription could not complete. Please type or edit your complaint text.';
                  setVoiceError(msg);
                } finally {
                  setIsTranscribing(false);
                }
              }
            }
          };

          mediaRecorderRef.current = recorder;
          recorder.start(250);
        }
      } catch {
        setPermissionDenied(true);
        setVoiceError('Microphone permission denied or unavailable. Please type your complaint directly in the text box.');
        setIsRecording(false);
        cleanupMedia();
      }
    }
  }, [cleanupMedia, consentVerified, language, startWaveformMeter]);

  const clearTranscript = useCallback(() => {
    finalTranscriptRef.current = '';
    setLiveTranscript('');
    setEditedTranscript('');
    setVoiceError(null);
  }, []);

  const retryRecording = useCallback(async () => {
    stopRecording();
    clearTranscript();
    await startRecording();
  }, [clearTranscript, startRecording, stopRecording]);

  return {
    isRecording,
    isTranscribing,
    permissionDenied,
    liveTranscript,
    editedTranscript,
    setEditedTranscript,
    waveformLevels,
    voiceError,
    speechSupported: isSpeechRecognitionSupported(),
    startRecording,
    stopRecording,
    retryRecording,
    clearTranscript,
  };
}

export function useTextToSpeech(initialAutoSpeak = true) {
  const [autoSpeak, setAutoSpeak] = useState(initialAutoSpeak);
  const [muted, setMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [lastSpoken, setLastSpoken] = useState<{ text: string; language: ChatbotLanguage } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setIsPaused(false);
  }, []);

  useEffect(() => {
    return () => stop();
  }, [stop]);

  const speakWithBrowser = useCallback(
    (text: string, lang: ChatbotLanguage) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setIsSpeaking(false);
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        const resolved = detectSpokenLanguage(text, lang);
        const targetLang = resolved === 'hi' ? 'hi-IN' : 'en-IN';
        utterance.lang = targetLang;
        utterance.rate = 0.98;

        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find((v) => v.lang.toLowerCase().startsWith(resolved === 'hi' ? 'hi' : 'en-in')) ??
          voices.find((v) => v.lang.toLowerCase().startsWith(resolved === 'hi' ? 'hi' : 'en'));
        if (preferred) {
          utterance.voice = preferred;
        }

        utterance.onstart = () => {
          setIsSpeaking(true);
          setIsPaused(false);
        };
        utterance.onend = () => {
          setIsSpeaking(false);
          setIsPaused(false);
        };
        utterance.onerror = () => {
          setIsSpeaking(false);
          setIsPaused(false);
        };
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
      }
    },
    [],
  );

  const speak = useCallback(
    async (text: string, lang: ChatbotLanguage) => {
      const cleanText = text.trim();
      if (!cleanText) return;
      setLastSpoken({ text: cleanText, language: lang });
      if (muted) return;

      stop();
      setIsSpeaking(true);

      // Try server Gemini TTS first; seamlessly fall back to browser Web Speech Synthesis
      try {
        const res = await apiFetch<{ audioBase64: string; mimeType: string }>('/chatbot/tts', {
          method: 'POST',
          body: JSON.stringify({
            text: cleanText.slice(0, 1200),
            language: detectSpokenLanguage(cleanText, lang),
          }),
        });
        if (res.audioBase64) {
          const audio = new Audio(`data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`);
          audioRef.current = audio;
          audio.onended = () => {
            setIsSpeaking(false);
            setIsPaused(false);
          };
          audio.onerror = () => {
            speakWithBrowser(cleanText, lang);
          };
          await audio.play();
          return;
        }
      } catch {
        // Fallback to browser synthesis cleanly
      }

      speakWithBrowser(cleanText, lang);
    },
    [muted, speakWithBrowser, stop],
  );

  const pause = useCallback(() => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setIsPaused(true);
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.speaking) {
      window.speechSynthesis.pause();
      setIsPaused(true);
    }
  }, []);

  const resume = useCallback(() => {
    if (audioRef.current && audioRef.current.paused) {
      void audioRef.current.play();
      setIsPaused(false);
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
    }
  }, []);

  const replay = useCallback(() => {
    if (lastSpoken) {
      void speak(lastSpoken.text, lastSpoken.language);
    }
  }, [lastSpoken, speak]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (next) stop();
      return next;
    });
  }, [stop]);

  return {
    autoSpeak,
    setAutoSpeak,
    muted,
    toggleMute,
    isSpeaking,
    isPaused,
    hasReplayable: Boolean(lastSpoken),
    speak,
    pause,
    resume,
    replay,
    stop,
  };
}
