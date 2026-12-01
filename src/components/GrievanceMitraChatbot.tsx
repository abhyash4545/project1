import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Camera,
  CheckCircle2,
  FileCheck2,
  GitBranch,
  Lock,
  MapPin,
  Mic,
  Paperclip,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { MP_DEPARTMENTS } from '../data/mpDistricts';
import { apiFetch, ApiError } from '../lib/api';
import { captureLiveGpsLocation } from '../lib/geoTools';
import { useTextToSpeech } from '../lib/voiceEngine';
import type {
  ChatbotDraftState,
  ChatbotLanguage,
  ChatbotMessageResponse,
  ChatbotTrackedSummary,
  CitizenAiClassification,
  CitizenGrievanceRecord,
  CitizenRootCauseInsight,
  GeoLocationCapture,
  GeoTagPhotoCapture,
  SessionUser,
} from '../types';
import { GeoTagCameraModal } from './GeoTagCameraModal';
import { VoiceRecorderBar } from './VoiceRecorderBar';

interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  language: ChatbotLanguage;
  piiRedactedCount?: number;
  modelName?: string;
}

interface GrievanceMitraChatbotProps {
  user: SessionUser | null;
  onRequireAuth: () => void;
  onAutoFillForm: (draft: ChatbotDraftState, photoPreviewUrl?: string | null) => void;
  onSubmissionCreated: (record: CitizenGrievanceRecord) => void;
  onNavigateTrack?: (trackingId: string) => void;
}

const INITIAL_GREETINGS: Record<ChatbotLanguage, string> = {
  en: 'Namaste! I am Grievance Mitra AI for SamadhanLens 181. Speak or type your problem in Hindi, English, or Hinglish—I will structure your complaint, attach GPS/photos, and help submit or track it.',
  hi: 'नमस्ते! मैं शिकायत मित्र एआई हूँ (समाधान लेंस 181)। आप हिंदी, अंग्रेजी या हिंग्लिश में बोलकर या लिखकर अपनी समस्या बता सकते हैं—मैं आपकी शिकायत तैयार करने और दर्ज करने में मदद करूंगा।',
  hinglish: 'Namaste! Main Grievance Mitra AI hoon. Aap Hindi, English ya Hinglish mein bolkar ya likhkar apni complaint bata sakte hain—main details extract karke form fill ya submit kar dunga.',
};

export const GrievanceMitraChatbot: React.FC<GrievanceMitraChatbotProps> = ({
  user,
  onRequireAuth,
  onAutoFillForm,
  onSubmissionCreated,
  onNavigateTrack,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [language, setLanguage] = useState<ChatbotLanguage>('en');
  const [messages, setMessages] = useState<ChatMessageItem[]>([
    {
      id: 'init-greeting',
      role: 'assistant',
      text: INITIAL_GREETINGS.en,
      language: 'en',
      modelName: 'grievance-mitra',
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [locating, setLocating] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [usedVoiceInSession, setUsedVoiceInSession] = useState(false);

  const [draft, setDraft] = useState<ChatbotDraftState>({});
  const [missingFields, setMissingFields] = useState<string[]>([
    'district',
    'locationDetails',
    'description',
    'durationText',
    'citizenName',
    'mobileNumber',
  ]);
  const [readyForConfirmation, setReadyForConfirmation] = useState(false);
  const [rootCauseInsight, setRootCauseInsight] = useState<CitizenRootCauseInsight | null>(null);
  const [trackedSummary, setTrackedSummary] = useState<ChatbotTrackedSummary | null>(null);
  const [requiresAuthForTracking, setRequiresAuthForTracking] = useState(false);
  const [submittedConfirmation, setSubmittedConfirmation] = useState<{
    grievance: CitizenGrievanceRecord;
    rootCauseInsight?: CitizenRootCauseInsight;
  } | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const tts = useTextToSpeech(true);

  useEffect(() => {
    if (typeof messagesEndRef.current?.scrollIntoView === 'function') {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, readyForConfirmation, submittedConfirmation, voiceOpen]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !cameraOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, cameraOpen]);

  const handleLanguageSwitch = (nextLang: ChatbotLanguage) => {
    setLanguage(nextLang);
    if (messages.length === 1 && messages[0].id === 'init-greeting') {
      setMessages([
        {
          id: 'init-greeting',
          role: 'assistant',
          text: INITIAL_GREETINGS[nextLang],
          language: nextLang,
          modelName: 'grievance-mitra',
        },
      ]);
    }
  };

  const sendChatMessage = async (textToSend: string, viaVoice = false) => {
    const clean = textToSend.trim();
    if (!clean || sending) return;
    if (viaVoice) setUsedVoiceInSession(true);

    setChatError(null);
    setSubmittedConfirmation(null);
    const userMsg: ChatMessageItem = {
      id: `usr-${Date.now()}`,
      role: 'user',
      text: clean,
      language,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInputText('');
    setSending(true);

    try {
      const res = await apiFetch<ChatbotMessageResponse>('/chatbot/message', {
        method: 'POST',
        body: JSON.stringify({
          message: clean,
          language,
          history: messages.slice(-10).map((m) => ({ role: m.role, text: m.text })),
          draft,
        }),
      });

      setDraft(res.draft);
      setMissingFields(res.missingFields);
      setReadyForConfirmation(res.readyForConfirmation);
      setRootCauseInsight(res.rootCauseInsight);
      setTrackedSummary(res.trackedGrievance);
      setRequiresAuthForTracking(res.requiresAuthForTracking);

      const botMsg: ChatMessageItem = {
        id: `bot-${Date.now()}`,
        role: 'assistant',
        text: res.replyText,
        language: res.detectedLanguage,
        piiRedactedCount: res.piiRedactedCount,
        modelName: res.modelName,
      };
      setMessages((prev) => [...prev, botMsg]);

      if (tts.autoSpeak && !tts.muted) {
        void tts.speak(res.replyText, res.detectedLanguage);
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to reach Grievance Mitra AI.';
      setChatError(msg);
    } finally {
      setSending(false);
    }
  };

  const handleShareGps = async () => {
    setLocating(true);
    setChatError(null);
    try {
      const gps: GeoLocationCapture = await captureLiveGpsLocation();
      const updatedDraft: ChatbotDraftState = {
        ...draft,
        geoLat: gps.lat,
        geoLng: gps.lng,
        geoAccuracy: gps.accuracy,
        district: draft.district || gps.nearestDistrict,
      };
      setDraft(updatedDraft);
      const gpsMsgText =
        language === 'hi'
          ? `GPS लोकेशन कैप्चर हो गई: ${gps.lat.toFixed(5)}°N, ${gps.lng.toFixed(5)}°E (नजदीकी जिला: ${gps.nearestDistrict}, लगभग ${gps.distanceKm} किमी)।`
          : `Live GPS captured: ${gps.lat.toFixed(5)}°N, ${gps.lng.toFixed(5)}°E (±${gps.accuracy}m) · Nearest MP District: ${gps.nearestDistrict}.`;

      setMessages((prev) => [
        ...prev,
        {
          id: `gps-${Date.now()}`,
          role: 'assistant',
          text: gpsMsgText,
          language,
          modelName: 'gps-locator',
        },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'GPS location failed.');
    } finally {
      setLocating(false);
    }
  };

  const handleAttachGeoTagPhoto = (photo: GeoTagPhotoCapture, gps?: GeoLocationCapture | null) => {
    setPhotoPreviewUrl(photo.previewUrl);
    setDraft((prev) => ({
      ...prev,
      attachmentName: photo.fileName,
      attachmentMime: photo.mimeType,
      geoLat: photo.geoLat ?? prev.geoLat,
      geoLng: photo.geoLng ?? prev.geoLng,
      geoAccuracy: photo.geoAccuracy ?? prev.geoAccuracy,
      district: prev.district || gps?.nearestDistrict,
    }));

    const note =
      language === 'hi'
        ? `जियो-टैग फोटो संलग्न की गई: ${photo.fileName}`
        : `Geo-tagged photographic evidence attached: ${photo.fileName}`;
    setMessages((prev) => [
      ...prev,
      {
        id: `photo-${Date.now()}`,
        role: 'assistant',
        text: note,
        language,
        modelName: 'geotag-camera',
      },
    ]);
  };

  const handleDirectFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed: Array<'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf'> = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
    ];
    if (!allowed.includes(file.type as (typeof allowed)[number])) {
      setChatError('Supported files: JPG, PNG, WEBP, or PDF.');
      return;
    }
    if (file.size > 10_000_000) {
      setChatError('File exceeds 10 MB maximum size.');
      return;
    }
    setChatError(null);
    const safeName = file.name.slice(0, 100);
    setDraft((prev) => ({
      ...prev,
      attachmentName: safeName,
      attachmentMime: file.type as (typeof allowed)[number],
    }));

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') setPhotoPreviewUrl(reader.result);
      };
      reader.readAsDataURL(file);
    }

    setMessages((prev) => [
      ...prev,
      {
        id: `upload-${Date.now()}`,
        role: 'assistant',
        text: `Evidence file attached to draft: ${safeName}`,
        language,
        modelName: 'evidence-upload',
      },
    ]);
  };

  const handleExplicitConfirmSubmit = async () => {
    if (!readyForConfirmation || submitting) return;
    setChatError(null);
    setSubmitting(true);

    const safeDepartment =
      MP_DEPARTMENTS.find((d) => d.name === draft.department)?.name ?? MP_DEPARTMENTS[0].name;

    try {
      const res = await apiFetch<{
        grievance: CitizenGrievanceRecord;
        classification: CitizenAiClassification;
        rootCauseInsight?: CitizenRootCauseInsight;
      }>('/grievances/register', {
        method: 'POST',
        body: JSON.stringify({
          citizenName: draft.citizenName,
          mobileNumber: draft.mobileNumber,
          district: draft.district,
          department: safeDepartment,
          category: draft.category || 'General Grievance',
          title: draft.title,
          durationText: draft.durationText,
          locationDetails: draft.locationDetails,
          geoLat: draft.geoLat,
          geoLng: draft.geoLng,
          geoAccuracy: draft.geoAccuracy,
          description: draft.description,
          attachmentName: draft.attachmentName,
          attachmentMime: draft.attachmentMime,
          sourceChannel: usedVoiceInSession ? 'chatbot_voice' : 'chatbot_text',
        }),
      });

      setSubmittedConfirmation({
        grievance: res.grievance,
        rootCauseInsight: res.rootCauseInsight,
      });
      setReadyForConfirmation(false);
      onSubmissionCreated(res.grievance);

      const confirmVoiceText =
        language === 'hi'
          ? `आपकी शिकायत सफलतापूर्वक दर्ज हो गई है। आपका ट्रैकिंग आईडी ${res.grievance.trackingId} है। यह ${res.grievance.district} जिले के ${res.grievance.department} विभाग को भेजी गई है।`
          : language === 'hinglish'
            ? `Aapki complaint register ho gayi hai. Aapka unique Tracking ID ${res.grievance.trackingId} hai (${res.grievance.district} · ${res.grievance.department}).`
            : `Your complaint has been registered successfully. Your unique Tracking ID is ${res.grievance.trackingId} for ${res.grievance.district}, ${res.grievance.department}.`;

      setMessages((prev) => [
        ...prev,
        {
          id: `confirm-${Date.now()}`,
          role: 'assistant',
          text: confirmVoiceText,
          language,
          modelName: 'sqlite-registry',
        },
      ]);

      if (tts.autoSpeak && !tts.muted) {
        void tts.speak(confirmVoiceText, language);
      }
    } catch (err) {
      setChatError(
        err instanceof ApiError ? err.details?.join(' · ') || err.message : 'Complaint submission failed.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const hasDraftDetails = Boolean(
    draft.description || draft.district || draft.locationDetails || draft.department || draft.title,
  );

  return (
    <>
      {/* Floating Bottom-Right Launcher */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open Grievance Mitra AI Assistant"
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 rounded-2xl bg-[#0F294A] dark:bg-[#EA580C] px-4 py-3 text-sm font-semibold text-white shadow-xl border border-white/15 hover:scale-[1.02] transition-transform whitespace-nowrap shrink-0"
        >
          <Bot className="h-5 w-5 text-amber-300 dark:text-white" aria-hidden="true" />
          <span>Grievance Mitra AI</span>
        </button>
      )}

      {/* Expandable Chatbot Drawer/Card */}
      {isOpen && (
        <section
          role="dialog"
          aria-label="Grievance Mitra AI Assistant"
          className="fixed bottom-4 right-4 z-40 flex max-h-[85vh] w-[calc(100vw-2rem)] sm:w-[440px] flex-col overflow-hidden rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0A1628] shadow-2xl"
        >
          {/* Header */}
          <header className="border-b border-slate-200 dark:border-slate-800 bg-[#0F294A] px-4 py-3 text-white">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Bot className="h-5 w-5 text-amber-300 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold">
                    {language === 'hi' ? 'शिकायत मित्र एआई · Grievance Mitra AI' : 'Grievance Mitra AI'}
                  </div>
                  <div className="text-[11px] text-slate-300 truncate">
                    Multilingual Voice &amp; Complaint Assistant · MP 181
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  tts.stop();
                  setIsOpen(false);
                }}
                aria-label="Close Grievance Mitra AI"
                className="rounded-lg p-1.5 text-slate-200 hover:bg-white/15 shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Language Switcher + TTS Playback Bar */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-2">
              <div role="group" aria-label="Chatbot language" className="flex items-center gap-1">
                {(
                  [
                    { id: 'en', label: 'English' },
                    { id: 'hi', label: 'हिंदी' },
                    { id: 'hinglish', label: 'Hinglish' },
                  ] as const
                ).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    aria-pressed={language === l.id}
                    onClick={() => handleLanguageSwitch(l.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      language === l.id
                        ? 'bg-[#EA580C] text-white'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>

              {/* TTS Controls: Auto-Speak, Mute, Pause/Resume, Replay, Stop */}
              <div className="flex items-center gap-1" aria-label="Voice response playback controls">
                <button
                  type="button"
                  onClick={() => tts.setAutoSpeak((v) => !v)}
                  aria-pressed={tts.autoSpeak}
                  title="Toggle automatic voice responses"
                  className={`rounded-md px-2 py-1 text-[10px] font-semibold whitespace-nowrap shrink-0 ${
                    tts.autoSpeak ? 'bg-[#15803D] text-white' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {tts.autoSpeak ? 'Auto-Voice On' : 'Auto-Voice Off'}
                </button>

                <button
                  type="button"
                  onClick={tts.toggleMute}
                  aria-label={tts.muted ? 'Unmute speaker' : 'Mute speaker'}
                  title={tts.muted ? 'Unmute speaker' : 'Mute speaker'}
                  className="rounded-md bg-white/10 p-1.5 text-slate-200 hover:bg-white/20"
                >
                  {tts.muted ? <VolumeX className="h-3.5 w-3.5 text-amber-300" /> : <Volume2 className="h-3.5 w-3.5" />}
                </button>

                {tts.isSpeaking && (
                  <button
                    type="button"
                    onClick={tts.isPaused ? tts.resume : tts.pause}
                    aria-label={tts.isPaused ? 'Resume voice' : 'Pause voice'}
                    title={tts.isPaused ? 'Resume voice' : 'Pause voice'}
                    className="rounded-md bg-white/10 p-1.5 text-slate-200 hover:bg-white/20"
                  >
                    {tts.isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  </button>
                )}

                <button
                  type="button"
                  onClick={tts.replay}
                  disabled={!tts.hasReplayable}
                  aria-label="Replay last voice response"
                  title="Replay last response"
                  className="rounded-md bg-white/10 p-1.5 text-slate-200 hover:bg-white/20 disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={tts.stop}
                  disabled={!tts.isSpeaking}
                  aria-label="Stop voice playback"
                  title="Stop voice playback"
                  className="rounded-md bg-white/10 p-1.5 text-slate-200 hover:bg-white/20 disabled:opacity-40"
                >
                  <Square className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </header>

          {/* Messages & Cards Viewport */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
            {/* Quick Starter Chips */}
            {messages.length <= 2 && (
              <div className="flex flex-wrap gap-1.5 pb-1">
                <button
                  type="button"
                  onClick={() =>
                    void sendChatMessage(
                      'Handpump is broken since 8 days in Ward 4, Nasrullaganj, Sehore. My name is Rajesh Verma, mobile 9826012345.',
                    )
                  }
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-[#EA580C]"
                >
                  Sample Water Issue (EN)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void sendChatMessage(
                      'हमारे वार्ड 7 में नल जल पाइपलाइन 6 दिन से टूटी है, जिला मैहर। मेरा नाम सुनीता पटेल है।',
                    )
                  }
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-[#EA580C]"
                >
                  नल जल शिकायत (हिंदी)
                </button>
                <button
                  type="button"
                  onClick={() => void sendChatMessage('Track status of CM181-DEMO-8401')}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-[#0F294A]"
                >
                  Track Complaint Status
                </button>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[#0F294A] text-white dark:bg-[#EA580C]'
                      : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#10233f] text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.text}</p>
                </div>
                {m.role === 'assistant' && (
                  <div className="mt-1 flex items-center gap-2 px-1 text-[10px] text-slate-500 dark:text-slate-400">
                    <button
                      type="button"
                      onClick={() => void tts.speak(m.text, m.language)}
                      className="inline-flex items-center gap-1 hover:text-[#EA580C]"
                    >
                      <Volume2 className="h-3 w-3" aria-hidden="true" />
                      <span>Listen</span>
                    </button>
                    {m.modelName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{m.modelName}</span>
                      </>
                    )}
                    {Boolean(m.piiRedactedCount) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#15803D] dark:text-emerald-300">
                          {m.piiRedactedCount} PII masked
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}

            {sending && (
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Grievance Mitra AI is analyzing...
              </div>
            )}

            {/* Auth Gate Prompt for Protected Tracking Lookup */}
            {requiresAuthForTracking && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-50 dark:bg-amber-950/25 p-3 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200">
                  <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Citizen / Officer Sign-In Required for Chatbot Tracking</span>
                </div>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="rounded-lg bg-[#0F294A] px-3 py-1.5 text-[11px] font-semibold text-white hover:opacity-90"
                >
                  Sign In to Track Status
                </button>
              </div>
            )}

            {/* Authenticated Live Tracked Status Card */}
            {trackedSummary && (
              <div className="rounded-xl border border-[#15803D]/40 bg-emerald-50/70 dark:bg-emerald-950/25 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#0F294A] dark:text-amber-300 tabular-nums">
                    {trackedSummary.trackingId}
                  </span>
                  <span className="font-mono font-semibold text-[#15803D] dark:text-emerald-300">
                    {trackedSummary.status}
                  </span>
                </div>
                <div className="text-slate-700 dark:text-slate-200">
                  {trackedSummary.district} · {trackedSummary.department} · {trackedSummary.category}
                </div>
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      void tts.speak(
                        `Complaint ${trackedSummary.trackingId} in ${trackedSummary.district} is currently ${trackedSummary.status}.`,
                        language,
                      )
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D] dark:text-emerald-300 hover:underline"
                  >
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Read Status Aloud</span>
                  </button>
                  {onNavigateTrack && (
                    <button
                      type="button"
                      onClick={() => onNavigateTrack(trackedSummary.trackingId)}
                      className="text-[11px] font-semibold text-[#0F294A] dark:text-amber-300 hover:underline"
                    >
                      Open Timeline
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Root-Cause Intelligence Signal */}
            {rootCauseInsight && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E1F38] p-3 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-[#0F294A] dark:text-amber-300">
                  <GitBranch className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Root-Cause Intelligence Signal</span>
                </div>
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                  {rootCauseInsight.likelyRootCause}
                </p>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {rootCauseInsight.geographicalProximityNote}
                </div>
              </div>
            )}

            {/* Structured Complaint Summary & Auto-Fill / Confirm Submission Card */}
            {hasDraftDetails && !submittedConfirmation && (
              <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1E35] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                  <div className="flex items-center gap-1.5 font-semibold text-[#0F294A] dark:text-white">
                    <Sparkles className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
                    <span>Structured Complaint Draft</span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {readyForConfirmation ? 'Ready for Review' : `${missingFields.length} field(s) needed`}
                  </span>
                </div>

                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">District</dt>
                    <dd className="font-semibold text-[#0F294A] dark:text-white">{draft.district || 'Pending'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Department</dt>
                    <dd className="font-semibold text-[#0F294A] dark:text-white truncate">
                      {draft.department || 'Auto-detecting'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Category</dt>
                    <dd className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {draft.category || 'Pending'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Duration</dt>
                    <dd className="font-medium text-slate-800 dark:text-slate-200">
                      {draft.durationText || 'Pending'}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-slate-500 dark:text-slate-400">Incident Location</dt>
                    <dd className="font-medium text-slate-800 dark:text-slate-200">
                      {draft.locationDetails || 'Pending'}
                      {typeof draft.geoLat === 'number' && typeof draft.geoLng === 'number' && (
                        <span className="ml-1 font-mono text-[10px] text-[#15803D] dark:text-emerald-300 tabular-nums">
                          · GPS {draft.geoLat.toFixed(4)}°N, {draft.geoLng.toFixed(4)}°E
                        </span>
                      )}
                    </dd>
                  </div>
                  {draft.title && (
                    <div className="col-span-2">
                      <dt className="text-slate-500 dark:text-slate-400">Extracted Title</dt>
                      <dd className="font-medium text-slate-800 dark:text-slate-200">{draft.title}</dd>
                    </div>
                  )}
                  {draft.description && (
                    <div className="col-span-2">
                      <dt className="text-slate-500 dark:text-slate-400">Description (PII Masked)</dt>
                      <dd className="text-slate-700 dark:text-slate-300 line-clamp-3">{draft.description}</dd>
                    </div>
                  )}
                  {draft.attachmentName && (
                    <div className="col-span-2 flex items-center gap-2 pt-1">
                      <Paperclip className="h-3 w-3 text-[#EA580C]" aria-hidden="true" />
                      <span className="truncate font-mono">{draft.attachmentName}</span>
                    </div>
                  )}
                </dl>

                {photoPreviewUrl && (
                  <img
                    src={photoPreviewUrl}
                    alt="Attached complaint photo"
                    className="h-24 w-full rounded-lg border border-slate-200 dark:border-slate-700 object-cover"
                  />
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onAutoFillForm(draft, photoPreviewUrl);
                      setIsOpen(false);
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#0F294A] dark:border-slate-600 px-3 py-2 text-[11px] font-semibold text-[#0F294A] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/5 whitespace-nowrap shrink-0"
                  >
                    <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Auto-Fill Registration Form</span>
                  </button>

                  {readyForConfirmation && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleExplicitConfirmSubmit()}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#166534] disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{submitting ? 'Submitting...' : 'Confirm & Submit Complaint'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Submitted Confirmation Card */}
            {submittedConfirmation && (
              <div className="rounded-xl border-2 border-[#15803D]/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 space-y-2">
                <div className="flex items-center gap-2 font-bold text-[#15803D] dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Registered in SQLite &amp; Root-Cause Engine</span>
                </div>
                <div className="rounded-lg bg-[#0F294A] px-3 py-2 text-white">
                  <div className="text-[10px] text-slate-300">Unique Tracking ID</div>
                  <div className="font-mono text-base font-bold text-amber-300 tabular-nums">
                    {submittedConfirmation.grievance.trackingId}
                  </div>
                </div>
                {onNavigateTrack && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateTrack(submittedConfirmation.grievance.trackingId);
                      setIsOpen(false);
                    }}
                    className="w-full rounded-lg bg-[#15803D] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#166534]"
                  >
                    View Live Tracking Timeline
                  </button>
                )}
              </div>
            )}

            {chatError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-[11px] text-red-700 dark:text-red-200"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{chatError}</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Voice Recorder Expandable Panel */}
          {voiceOpen && (
            <div className="border-t border-slate-200 dark:border-slate-800 px-3 pt-2.5 bg-white dark:bg-[#0A1628]">
              <VoiceRecorderBar
                language={language}
                compact
                applyButtonLabel="Send Voice Message"
                onApplyTranscript={(spoken) => {
                  setVoiceOpen(false);
                  void sendChatMessage(spoken, true);
                }}
              />
            </div>
          )}

          {/* Bottom Composer + Geo/Camera/Voice Tools */}
          <footer className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#081322] p-3 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setVoiceOpen((v) => !v)}
                aria-pressed={voiceOpen}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  voiceOpen
                    ? 'bg-[#EA580C] text-white'
                    : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1E35] text-slate-700 dark:text-slate-200'
                }`}
              >
                <Mic className="h-3 w-3" aria-hidden="true" />
                <span>Voice Mic</span>
              </button>

              <button
                type="button"
                disabled={locating}
                onClick={() => void handleShareGps()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1E35] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#15803D] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <MapPin className="h-3 w-3 text-[#15803D] dark:text-emerald-400" aria-hidden="true" />
                <span>{locating ? 'Locating...' : 'Live GPS'}</span>
              </button>

              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1E35] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#EA580C] whitespace-nowrap shrink-0"
              >
                <Camera className="h-3 w-3 text-[#EA580C]" aria-hidden="true" />
                <span>Geo-Tag Camera</span>
              </button>

              <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1E35] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0F294A] whitespace-nowrap shrink-0">
                <Paperclip className="h-3 w-3" aria-hidden="true" />
                <span>Photo</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={handleDirectFileUpload}
                  className="sr-only"
                />
              </label>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendChatMessage(inputText, false);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                aria-label="Message Grievance Mitra AI"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  language === 'hi'
                    ? 'अपनी शिकायत या ट्रैकिंग आईडी लिखें...'
                    : language === 'hinglish'
                      ? 'Apni samasya ya Tracking ID likhein...'
                      : 'Describe your issue or enter Tracking ID...'
                }
                className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1E35] px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-[#0F294A] focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !inputText.trim()}
                aria-label="Send message"
                className="inline-flex items-center justify-center rounded-xl bg-[#0F294A] dark:bg-[#EA580C] p-2.5 text-white hover:opacity-90 disabled:opacity-40 shrink-0"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </footer>
        </section>
      )}

      <GeoTagCameraModal
        isOpen={cameraOpen}
        district={draft.district}
        locationDetails={draft.locationDetails}
        initialCoords={
          typeof draft.geoLat === 'number' && typeof draft.geoLng === 'number'
            ? { lat: draft.geoLat, lng: draft.geoLng, accuracy: draft.geoAccuracy }
            : null
        }
        onClose={() => setCameraOpen(false)}
        onAttachPhoto={handleAttachGeoTagPhoto}
      />
    </>
  );
};
