import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  GitBranch,
  Info,
  MapPin,
  Mic,
  Paperclip,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { GeoTagCameraModal } from '../components/GeoTagCameraModal';
import { VoiceRecorderBar } from '../components/VoiceRecorderBar';
import {
  DEMO_CITIZEN_GRIEVANCES,
  MP_55_DISTRICTS,
  MP_DEPARTMENTS,
} from '../data/mpDistricts';
import { apiFetch, ApiError } from '../lib/api';
import { captureLiveGpsLocation } from '../lib/geoTools';
import type {
  ChatbotDraftState,
  ChatbotLanguage,
  CitizenAiClassification,
  CitizenGrievanceRecord,
  CitizenGrievanceStatus,
  CitizenRootCauseInsight,
  GeoLocationCapture,
  GeoTagPhotoCapture,
  SessionUser,
} from '../types';

export type CitizenPortalSubTab = 'register' | 'track' | 'demo' | 'live';

interface CitizenPortalPageProps {
  initialSubTab?: CitizenPortalSubTab;
  initialDistrict?: string;
  initialTrackingId?: string;
  user: SessionUser | null;
  liveSubmissions: CitizenGrievanceRecord[];
  chatbotDraft?: ChatbotDraftState | null;
  chatbotPhotoPreview?: string | null;
  chatbotDraftTick?: number;
  onConsumeChatbotDraft?: () => void;
  onSubmissionCreated: (record: CitizenGrievanceRecord) => void;
  onStatusUpdated: () => void;
  onRequireAuth: () => void;
}

const SAMPLE_DESCRIPTIONS = [
  {
    label: 'Bhopal Road Potholes (HI)',
    district: 'Bhopal',
    department: 'Roads and Infrastructure',
    category: 'Pothole & Road Damage',
    location: 'Hoshangabad Road, Ward 52',
    text: 'मुख्य मार्ग पर बारिश के बाद गहरे गड्ढे हो गए हैं और स्ट्रीट लाइट भी खराब है जिससे रोज दुर्घटना का खतरा बना रहता है।',
  },
  {
    label: 'Maihar Nal Jal Leak (HI)',
    district: 'Maihar',
    department: 'Water Supply',
    category: 'Nal Jal Pipeline Leakage',
    location: 'Amarpatan Block, Ward 7',
    text: 'नल जल योजना की पाइपलाइन फूटने से पिछले 8 दिनों से घरों में गंदा पानी आ रहा है और अंतिम छोर पर प्रेशर शून्य है।',
  },
  {
    label: 'Indore Transformer Spark (EN)',
    district: 'Indore',
    department: 'Electricity',
    category: 'Transformer Burnout',
    location: 'Rajendra Nagar Sector B',
    text: 'Distribution transformer near primary school is sparking repeatedly with severe low voltage across 40 households.',
  },
];

export const CitizenPortalPage: React.FC<CitizenPortalPageProps> = ({
  initialSubTab = 'register',
  initialDistrict,
  initialTrackingId,
  user,
  liveSubmissions,
  chatbotDraft = null,
  chatbotPhotoPreview = null,
  chatbotDraftTick = 0,
  onConsumeChatbotDraft,
  onSubmissionCreated,
  onStatusUpdated,
  onRequireAuth,
}) => {
  const [subTab, setSubTab] = useState<CitizenPortalSubTab>(initialSubTab);

  // Registration Form State
  const [citizenName, setCitizenName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [district, setDistrict] = useState(
    initialDistrict && MP_55_DISTRICTS.some((d) => d.nameEn === initialDistrict) ? initialDistrict : 'Bhopal',
  );
  const [districtSearch, setDistrictSearch] = useState('');
  const [department, setDepartment] = useState<string>(MP_DEPARTMENTS[0].name);
  const [category, setCategory] = useState<string>(MP_DEPARTMENTS[0].categories[0]);
  const [title, setTitle] = useState('');
  const [durationText, setDurationText] = useState('');
  const [locationDetails, setLocationDetails] = useState('');
  const [geoCoords, setGeoCoords] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [description, setDescription] = useState('');
  const [attachmentName, setAttachmentName] = useState<string | undefined>(undefined);
  const [attachmentMime, setAttachmentMime] = useState<
    'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf' | undefined
  >(undefined);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceLanguage, setVoiceLanguage] = useState<ChatbotLanguage>('en');
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [autoFilledNotice, setAutoFilledNotice] = useState(false);

  const [classifying, setClassifying] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [aiPreview, setAiPreview] = useState<CitizenAiClassification | null>(null);
  const [rootCauseInsight, setRootCauseInsight] = useState<CitizenRootCauseInsight | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<CitizenGrievanceRecord | null>(null);

  // Tracking State
  const [trackInput, setTrackInput] = useState(initialTrackingId || 'CM181-DEMO-8401');
  const [trackedRecord, setTrackedRecord] = useState<CitizenGrievanceRecord | null>(
    DEMO_CITIZEN_GRIEVANCES[0],
  );
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);

  // Officer Update State
  const [officerStatus, setOfficerStatus] = useState<CitizenGrievanceStatus>('In Progress');
  const [officerNote, setOfficerNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (initialDistrict && MP_55_DISTRICTS.some((d) => d.nameEn === initialDistrict)) {
      setDistrict(initialDistrict);
    }
  }, [initialDistrict]);

  useEffect(() => {
    if (initialTrackingId) {
      setTrackInput(initialTrackingId);
      void lookupTrackingId(initialTrackingId);
    }
  }, [initialTrackingId]);

  useEffect(() => {
    if (!chatbotDraft || chatbotDraftTick === 0) return;

    if (chatbotDraft.citizenName) setCitizenName(chatbotDraft.citizenName);
    if (chatbotDraft.mobileNumber) setMobileNumber(chatbotDraft.mobileNumber);
    if (chatbotDraft.district && MP_55_DISTRICTS.some((d) => d.nameEn === chatbotDraft.district)) {
      setDistrict(chatbotDraft.district);
    }
    if (chatbotDraft.department && MP_DEPARTMENTS.some((d) => d.name === chatbotDraft.department)) {
      setDepartment(chatbotDraft.department);
    }
    if (chatbotDraft.category) setCategory(chatbotDraft.category);
    if (chatbotDraft.title) setTitle(chatbotDraft.title);
    if (chatbotDraft.durationText) setDurationText(chatbotDraft.durationText);
    if (chatbotDraft.locationDetails) setLocationDetails(chatbotDraft.locationDetails);
    if (chatbotDraft.description) setDescription(chatbotDraft.description);
    if (typeof chatbotDraft.geoLat === 'number' && typeof chatbotDraft.geoLng === 'number') {
      setGeoCoords({
        lat: chatbotDraft.geoLat,
        lng: chatbotDraft.geoLng,
        accuracy: chatbotDraft.geoAccuracy,
      });
    }
    if (chatbotDraft.attachmentName) setAttachmentName(chatbotDraft.attachmentName);
    if (chatbotDraft.attachmentMime) setAttachmentMime(chatbotDraft.attachmentMime);
    if (chatbotPhotoPreview) setPhotoPreviewUrl(chatbotPhotoPreview);

    setSubTab('register');
    setAutoFilledNotice(true);
    onConsumeChatbotDraft?.();
  }, [chatbotDraft, chatbotDraftTick, chatbotPhotoPreview, onConsumeChatbotDraft]);

  const matchingDistrictOptions = useMemo(() => {
    const q = districtSearch.trim().toLowerCase();
    if (!q) return MP_55_DISTRICTS;
    return MP_55_DISTRICTS.filter(
      (d) =>
        d.nameEn.toLowerCase().includes(q) ||
        d.nameHi.includes(districtSearch.trim()) ||
        d.division.toLowerCase().includes(q),
    );
  }, [districtSearch]);

  const activeDepartmentMeta = useMemo(
    () => MP_DEPARTMENTS.find((m) => m.name === department) ?? MP_DEPARTMENTS[0],
    [department],
  );

  const handleDepartmentChange = (nextDept: string) => {
    setDepartment(nextDept);
    const meta = MP_DEPARTMENTS.find((m) => m.name === nextDept);
    if (meta && meta.categories.length > 0) {
      setCategory(meta.categories[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setAttachmentName(undefined);
      setAttachmentMime(undefined);
      setPhotoPreviewUrl(null);
      return;
    }
    const allowed: Array<'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf'> = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
    ];
    if (!allowed.includes(file.type as (typeof allowed)[number])) {
      e.target.value = '';
      setFormError('Supported attachments: JPG, PNG, WEBP images or PDF documents.');
      return;
    }
    if (file.size > 10_000_000) {
      e.target.value = '';
      setFormError('Attachment exceeds the 10 MB maximum file size.');
      return;
    }
    setFormError(null);
    setAttachmentName(file.name.slice(0, 100));
    setAttachmentMime(file.type as (typeof allowed)[number]);
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') setPhotoPreviewUrl(reader.result);
      };
      reader.readAsDataURL(file);
    } else {
      setPhotoPreviewUrl(null);
    }
  };

  const handleCaptureGps = async () => {
    setLocatingGps(true);
    setFormError(null);
    try {
      const gps: GeoLocationCapture = await captureLiveGpsLocation();
      setGeoCoords({ lat: gps.lat, lng: gps.lng, accuracy: gps.accuracy });
      if (MP_55_DISTRICTS.some((d) => d.nameEn === gps.nearestDistrict)) {
        setDistrict(gps.nearestDistrict);
      }
      if (!locationDetails.trim()) {
        setLocationDetails(`GPS ${gps.lat.toFixed(4)}°N, ${gps.lng.toFixed(4)}°E (${gps.nearestDistrict})`);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to fetch GPS location.');
    } finally {
      setLocatingGps(false);
    }
  };

  const handleAttachGeoTagPhoto = (photo: GeoTagPhotoCapture, gps?: GeoLocationCapture | null) => {
    setAttachmentName(photo.fileName);
    setAttachmentMime(photo.mimeType);
    setPhotoPreviewUrl(photo.previewUrl);
    if (typeof photo.geoLat === 'number' && typeof photo.geoLng === 'number') {
      setGeoCoords({
        lat: photo.geoLat,
        lng: photo.geoLng,
        accuracy: photo.geoAccuracy ?? undefined,
      });
    }
    if (gps && MP_55_DISTRICTS.some((d) => d.nameEn === gps.nearestDistrict)) {
      setDistrict(gps.nearestDistrict);
    }
  };

  const handleRunAiClassify = async () => {
    if (description.trim().length < 12) {
      setFormError('Please enter at least 12 characters in the problem description for AI triage.');
      return;
    }
    setFormError(null);
    setClassifying(true);
    try {
      const res = await apiFetch<CitizenAiClassification>('/grievances/classify', {
        method: 'POST',
        body: JSON.stringify({
          district,
          preferredDepartment: department,
          locationDetails: locationDetails.trim() || undefined,
          description: description.trim(),
        }),
      });
      setAiPreview(res);
      setDepartment(res.department);
      setCategory(res.category);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to run AI classification.');
    } finally {
      setClassifying(false);
    }
  };

  const handleSubmitGrievance = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        grievance: CitizenGrievanceRecord;
        classification: CitizenAiClassification;
        rootCauseInsight?: CitizenRootCauseInsight;
      }>('/grievances/register', {
        method: 'POST',
        body: JSON.stringify({
          citizenName,
          mobileNumber,
          district,
          department,
          category,
          title: title.trim() || undefined,
          durationText: durationText.trim() || undefined,
          locationDetails,
          geoLat: geoCoords?.lat,
          geoLng: geoCoords?.lng,
          geoAccuracy: geoCoords?.accuracy,
          description,
          attachmentName,
          attachmentMime,
          sourceChannel: 'web_form',
        }),
      });
      setSubmittedRecord(res.grievance);
      setAiPreview(res.classification);
      setRootCauseInsight(res.rootCauseInsight ?? null);
      setTrackedRecord(res.grievance);
      setTrackInput(res.grievance.trackingId);
      setAutoFilledNotice(false);
      onSubmissionCreated(res.grievance);
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.details?.join(' · ') || err.message);
      } else {
        setFormError('Submission failed. Please verify required fields.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  async function lookupTrackingId(idToFind: string) {
    const clean = idToFind.trim().toUpperCase();
    if (!clean) return;
    setTrackError(null);

    const demoMatch = DEMO_CITIZEN_GRIEVANCES.find((d) => d.trackingId === clean);
    if (demoMatch) {
      setTrackedRecord(demoMatch);
      setOfficerStatus(demoMatch.status);
      return;
    }

    setTrackLoading(true);
    try {
      const res = await apiFetch<{ grievance: CitizenGrievanceRecord }>(
        `/grievances/track/${encodeURIComponent(clean)}`,
      );
      setTrackedRecord(res.grievance);
      setOfficerStatus(res.grievance.status);
    } catch (err) {
      setTrackedRecord(null);
      setTrackError(
        err instanceof ApiError
          ? err.message
          : `No grievance record found for "${clean}".`,
      );
    } finally {
      setTrackLoading(false);
    }
  }

  const handleOfficerUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackedRecord || trackedRecord.isDemoData) return;
    if (!user || user.id === 'DEMO-GUEST') {
      onRequireAuth();
      return;
    }
    setUpdateError(null);
    setUpdatingStatus(true);
    try {
      const res = await apiFetch<{ grievance: CitizenGrievanceRecord }>(
        `/grievances/citizen/${encodeURIComponent(trackedRecord.trackingId)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: officerStatus,
            resolutionNote: officerNote,
          }),
        },
      );
      setTrackedRecord(res.grievance);
      setOfficerNote('');
      onStatusUpdated();
    } catch (err) {
      setUpdateError(err instanceof ApiError ? err.message : 'Unable to update status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const renderUrgencyLabel = (urgency: string) => {
    const color =
      urgency === 'critical'
        ? 'text-red-700 dark:text-red-300'
        : urgency === 'high'
          ? 'text-[#EA580C] dark:text-amber-300'
          : urgency === 'medium'
            ? 'text-blue-700 dark:text-sky-300'
            : 'text-emerald-700 dark:text-emerald-300';
    return (
      <span className={`inline-flex items-center gap-1 font-mono text-xs font-semibold uppercase ${color}`}>
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        {urgency}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation Header */}
      <section className="civic-surface rounded-2xl p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="text-xs font-mono text-[#EA580C] dark:text-amber-300">
              CITIZEN GRIEVANCE PORTAL · ALL 55 MP DISTRICTS &amp; 14 DEPARTMENTS
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold text-[#0F294A] dark:text-white">
              Register, Classify &amp; Track Citizen Grievances
            </h1>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Citizen names and mobile numbers are masked at ingestion. AI classification is advisory only.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Citizen grievance portal sections"
            className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0D1E35] p-1"
          >
            {(
              [
                { id: 'register', label: 'Register Grievance' },
                { id: 'track', label: 'Track Complaint' },
                { id: 'demo', label: `Demo Cases (${DEMO_CITIZEN_GRIEVANCES.length})` },
                { id: 'live', label: `Live Submissions (${liveSubmissions.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={subTab === tab.id}
                onClick={() => setSubTab(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  subTab === tab.id
                    ? 'bg-[#0F294A] text-white dark:bg-[#EA580C]'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#0F294A] dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* TAB 1: REGISTER GRIEVANCE + AI CLASSIFICATION */}
      {subTab === 'register' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={handleSubmitGrievance} className="civic-surface rounded-2xl p-6 space-y-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                Citizen Grievance Registration Form
              </h2>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#15803D] dark:text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Auto PII Masking Active
              </span>
            </div>

            {/* Quick Sample Pre-fill Chips */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Sample Complaints:</span>
              {SAMPLE_DESCRIPTIONS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setDistrict(s.district);
                    handleDepartmentChange(s.department);
                    setCategory(s.category);
                    setLocationDetails(s.location);
                    setDescription(s.text);
                  }}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-[#EA580C]"
                >
                  {s.label}
                </button>
              ))}
            </div>

            {autoFilledNotice && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#15803D]/40 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 text-xs text-[#15803D] dark:text-emerald-200">
                <span>
                  Auto-filled from <strong>Grievance Mitra AI</strong>. Please review all fields and click Submit Grievance to register.
                </span>
                <button
                  type="button"
                  onClick={() => setAutoFilledNotice(false)}
                  className="text-[11px] font-semibold underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {formError && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-200" role="alert">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cg-name" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
                  Citizen Name (Masked on Save) *
                </label>
                <input
                  id="cg-name"
                  type="text"
                  required
                  minLength={2}
                  value={citizenName}
                  onChange={(e) => setCitizenName(e.target.value)}
                  placeholder="e.g., Rajesh Sharma"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1E35] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0F294A] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="cg-mobile" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
                  Mobile Number (10 digits, Masked) *
                </label>
                <input
                  id="cg-mobile"
                  type="tel"
                  required
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  placeholder="98XXXXXXXX"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1E35] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0F294A] focus:outline-none"
                />
              </div>
            </div>

            {/* Searchable 55-District Selector */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cg-dist-search" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
                  Filter 55 MP Districts (English / हिंदी)
                </label>
                <input
                  id="cg-dist-search"
                  type="text"
                  value={districtSearch}
                  onChange={(e) => setDistrictSearch(e.target.value)}
                  placeholder="Type Maihar, मैहर, Bhopal..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1E35] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0F294A] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="cg-district" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
                  Select District ({matchingDistrictOptions.length} matches) *
                </label>
                <select
                  id="cg-district"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1E35] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0F294A] focus:outline-none"
                >
                  {matchingDistrictOptions.map((d) => (
                    <option key={d.id} value={d.nameEn}>
                      {d.nameEn} ({d.nameHi}) — {d.division}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cg-dept" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
                  Department (14 Official Sectors) *
                </label>
                <select
                  id="cg-dept"
                  value={department}
                  onChange={(e) => handleDepartmentChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1E35] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0F294A] focus:outline-none"
                >
                  {MP_DEPARTMENTS.map((dept) => (
                    <option key={dept.name} value={dept.name}>
                      {dept.name} ({dept.nameHi})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="cg-cat" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
                  Grievance Category *
                </label>
                <select
                  id="cg-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1E35] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0F294A] focus:outline-none"
                >
                  {activeDepartmentMeta.categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  {!activeDepartmentMeta.categories.includes(category) && (
                    <option value={category}>{category}</option>
                  )}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cg-title" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
                  Complaint Title (Optional)
                </label>
                <input
                  id="cg-title"
                  type="text"
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Broken Handpump in Ward 4"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1E35] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0F294A] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="cg-duration" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
                  Problem Duration (Optional)
                </label>
                <input
                  id="cg-duration"
                  type="text"
                  maxLength={80}
                  value={durationText}
                  onChange={(e) => setDurationText(e.target.value)}
                  placeholder="e.g., 8 days / 2 weeks"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1E35] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0F294A] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="cg-loc" className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Location Details (Ward / Block / Gram Panchayat / Landmark) *
                </label>
                <button
                  type="button"
                  disabled={locatingGps}
                  onClick={() => void handleCaptureGps()}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D] dark:text-emerald-300 hover:underline disabled:opacity-50"
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{locatingGps ? 'Capturing GPS...' : 'Use Live GPS Location'}</span>
                </button>
              </div>
              <input
                id="cg-loc"
                type="text"
                required
                minLength={3}
                value={locationDetails}
                onChange={(e) => setLocationDetails(e.target.value)}
                placeholder="e.g., Ward 14, Near Govt High School, Amarpatan Block"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1E35] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0F294A] focus:outline-none"
              />
              {geoCoords && (
                <div className="mt-1.5 font-mono text-[11px] text-[#15803D] dark:text-emerald-300 tabular-nums">
                  GPS Locked: {geoCoords.lat.toFixed(5)}°N, {geoCoords.lng.toFixed(5)}°E
                  {typeof geoCoords.accuracy === 'number' ? ` (±${Math.round(geoCoords.accuracy)}m)` : ''}
                </div>
              )}
            </div>

            <div>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="cg-desc" className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Problem Description (Hindi / Hinglish / English) *
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-pressed={voiceOpen}
                    onClick={() => setVoiceOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F294A] dark:text-sky-300 hover:underline"
                  >
                    <Mic className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
                    <span>{voiceOpen ? 'Hide Voice Mic' : 'Voice Input (Mic)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRunAiClassify()}
                    disabled={classifying}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#EA580C] dark:text-amber-300 hover:underline disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{classifying ? 'Analyzing...' : 'AI Suggest Dept & Priority'}</span>
                  </button>
                </div>
              </div>

              {voiceOpen && (
                <div className="mb-2.5 space-y-2">
                  <div className="flex items-center justify-end gap-1.5 text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">Speech Language:</span>
                    {(
                      [
                        { id: 'en', label: 'English' },
                        { id: 'hi', label: 'हिंदी' },
                        { id: 'hinglish', label: 'Hinglish' },
                      ] as const
                    ).map((langOpt) => (
                      <button
                        key={langOpt.id}
                        type="button"
                        aria-pressed={voiceLanguage === langOpt.id}
                        onClick={() => setVoiceLanguage(langOpt.id)}
                        className={`rounded-md px-2 py-0.5 font-medium ${
                          voiceLanguage === langOpt.id
                            ? 'bg-[#0F294A] text-white dark:bg-[#EA580C]'
                            : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {langOpt.label}
                      </button>
                    ))}
                  </div>
                  <VoiceRecorderBar
                    language={voiceLanguage}
                    applyButtonLabel="Insert into Description"
                    onApplyTranscript={(spoken) => {
                      setDescription((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
                    }}
                  />
                </div>
              )}

              <textarea
                id="cg-desc"
                rows={4}
                required
                minLength={12}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="अपनी समस्या हिंदी या अंग्रेजी में लिखें... (Do not include personal Aadhaar/bank numbers)"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1E35] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0F294A] focus:outline-none"
              />
            </div>

            {/* Optional Image / Geo-Tag Camera / Document Upload */}
            <div className="space-y-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-white/[0.02] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="cg-file" className="flex flex-1 cursor-pointer items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                    <Upload className="h-4 w-4 text-[#0F294A] dark:text-amber-300" aria-hidden="true" />
                    <span>
                      {attachmentName
                        ? `Attached: ${attachmentName}`
                        : 'Optional photo or PDF evidence (JPG, PNG, WEBP, PDF)'}
                    </span>
                  </div>
                  <span className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1E35] px-3 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0">
                    Browse
                  </span>
                  <input
                    id="cg-file"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setCameraModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] dark:bg-[#EA580C] px-3 py-1.5 text-[11px] font-semibold text-white hover:opacity-90 whitespace-nowrap shrink-0"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Geo-Tag Camera</span>
                </button>
              </div>

              {photoPreviewUrl && (
                <img
                  src={photoPreviewUrl}
                  alt="Geo-tagged grievance attachment preview"
                  className="h-32 w-full rounded-lg border border-slate-200 dark:border-slate-700 object-cover"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Generates a live Tracking ID (`MP181-2026-...`) stored in local SQLite.
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-[#EA580C] px-5 py-2.5 text-xs font-semibold text-white shadow-md transition-colors hover:bg-[#DC4C04] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{submitting ? 'Submitting & Classifying...' : 'Submit Grievance'}</span>
              </button>
            </div>
          </form>

          {/* Right Panel: Live AI Advisory Classification & Instant Confirmation */}
          <div className="space-y-6 lg:col-span-5">
            {submittedRecord && (
              <section className="civic-surface rounded-2xl border-2 border-[#15803D]/50 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#15803D] dark:text-emerald-300">
                    <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                    <span>Grievance Registered Successfully</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">LIVE RECORD</span>
                </div>

                <div className="rounded-xl bg-[#0F294A] px-4 py-3 text-white">
                  <div className="text-[11px] text-slate-300">Your Unique Grievance Tracking ID</div>
                  <div className="mt-0.5 font-mono text-xl font-bold tracking-wide text-amber-300 tabular-nums">
                    {submittedRecord.trackingId}
                  </div>
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                  <div>
                    <strong>District:</strong> {submittedRecord.district} · <strong>Status:</strong> {submittedRecord.status}
                  </div>
                  <div>
                    <strong>Masked Contact:</strong> {submittedRecord.maskedCitizenName} ({submittedRecord.maskedMobile})
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setTrackInput(submittedRecord.trackingId);
                    setTrackedRecord(submittedRecord);
                    setSubTab('track');
                  }}
                  className="w-full rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                >
                  Open Live Tracking Timeline
                </button>
              </section>
            )}

            <section className="civic-surface rounded-2xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                    AI Advisory Classification
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Gemini triage &amp; duplicate detection across MP departments
                  </p>
                </div>
                <Sparkles className="h-4 w-4 text-[#EA580C] dark:text-amber-300 shrink-0" aria-hidden="true" />
              </div>

              {!aiPreview ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-white/[0.02] p-5 text-xs leading-relaxed text-slate-600 dark:text-slate-300 space-y-2">
                  <p>
                    Enter your problem description and click <strong>&ldquo;AI Suggest Dept &amp; Priority&rdquo;</strong> or submit the form to inspect:
                  </p>
                  <ul className="list-disc pl-4 space-y-1">
                    <li>Recommended Department (across all 14 MP sectors)</li>
                    <li>Advisory Urgency Level &amp; Suggested Authority Desk</li>
                    <li>Bilingual Hindi &amp; English Problem Summary</li>
                    <li>Duplicate complaint indicator within the district</li>
                  </ul>
                </div>
              ) : (
                <div className="space-y-3.5 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-white/[0.03] p-3">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">AI Department</div>
                      <div className="mt-1 font-semibold text-[#0F294A] dark:text-white">{aiPreview.department}</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-white/[0.03] p-3">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Urgency Level</div>
                      <div className="mt-1">{renderUrgencyLabel(aiPreview.urgency)}</div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-white/[0.03] p-3 space-y-1">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Category &amp; Suggested Authority</div>
                    <div className="font-semibold text-[#0F294A] dark:text-white">{aiPreview.category}</div>
                    <div className="text-slate-600 dark:text-slate-300">{aiPreview.suggestedAuthority}</div>
                  </div>

                  <div className="chat-bubble-in rounded-xl p-3 space-y-1.5">
                    <div className="font-semibold text-[#0F294A] dark:text-white">English Summary</div>
                    <p className="leading-relaxed text-slate-700 dark:text-slate-200">{aiPreview.summaryEn}</p>
                    <div className="pt-1 font-semibold text-[#0F294A] dark:text-white">हिंदी सारांश</div>
                    <p className="leading-relaxed text-slate-700 dark:text-slate-200">{aiPreview.summaryHi}</p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      Possible Duplicates in {district}:{' '}
                      <strong className="font-mono text-[#0F294A] dark:text-white">
                        {aiPreview.duplicateCountInDistrict}
                      </strong>
                    </span>
                    <span className="font-mono">Model: {aiPreview.modelName}</span>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-50/80 dark:bg-amber-950/20 px-3.5 py-2.5 text-[11px] text-amber-900 dark:text-amber-200">
                <Info className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  AI-generated advisory classification only — not an official government decision or final administrative order.
                </span>
              </div>
            </section>

            {rootCauseInsight && (
              <section className="civic-surface rounded-2xl p-5 space-y-2.5 text-xs">
                <div className="flex items-center gap-2 font-semibold text-[#0F294A] dark:text-white">
                  <GitBranch className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
                  <span>Root-Cause Intelligence Engine Signal</span>
                </div>
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                  {rootCauseInsight.likelyRootCause}
                </p>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {rootCauseInsight.geographicalProximityNote}
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: TRACK COMPLAINT BY TRACKING ID */}
      {subTab === 'track' && (
        <div className="space-y-6">
          <section className="civic-surface rounded-2xl p-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void lookupTrackingId(trackInput);
              }}
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
            >
              <div className="flex-1">
                <label htmlFor="track-id-input" className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                  Enter Grievance Tracking ID (Live `MP181-2026-...` or Demo `CM181-DEMO-8401`)
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                  <input
                    id="track-id-input"
                    type="text"
                    value={trackInput}
                    onChange={(e) => setTrackInput(e.target.value)}
                    placeholder="e.g., CM181-DEMO-8401 or MP181-2026-A1B2C3"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1E35] py-2.5 pl-10 pr-4 font-mono text-sm text-slate-900 dark:text-white focus:border-[#0F294A] focus-visible:ring-2 focus-visible:ring-[#0F294A] focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={trackLoading}
                className="rounded-xl bg-[#0F294A] dark:bg-[#EA580C] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {trackLoading ? 'Searching...' : 'Track Status'}
              </button>
            </form>

            {/* Quick Tracking ID Pills */}
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400">Sample Demo IDs:</span>
              {DEMO_CITIZEN_GRIEVANCES.slice(0, 5).map((d) => (
                <button
                  key={d.trackingId}
                  type="button"
                  onClick={() => {
                    setTrackInput(d.trackingId);
                    void lookupTrackingId(d.trackingId);
                  }}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] text-[#0F294A] dark:text-amber-300 hover:border-[#EA580C]"
                >
                  {d.trackingId} ({d.district})
                </button>
              ))}
              {liveSubmissions.slice(0, 3).map((l) => (
                <button
                  key={l.trackingId}
                  type="button"
                  onClick={() => {
                    setTrackInput(l.trackingId);
                    void lookupTrackingId(l.trackingId);
                  }}
                  className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#15803D] dark:text-emerald-300"
                >
                  {l.trackingId} (LIVE)
                </button>
              ))}
            </div>

            {trackError && (
              <div role="alert" className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-200">
                {trackError}
              </div>
            )}
          </section>

          {trackedRecord && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <section className="civic-surface rounded-2xl p-6 space-y-4 lg:col-span-7">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-[#0F294A] dark:text-amber-300">
                        {trackedRecord.trackingId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-mono text-[11px] font-semibold ${
                          trackedRecord.isDemoData
                            ? 'text-[#EA580C] dark:text-amber-300'
                            : 'text-[#15803D] dark:text-emerald-300'
                        }`}
                      >
                        {trackedRecord.isDemoData ? 'DEMO DATA (SIMULATED)' : 'LIVE SUBMISSION'}
                      </span>
                    </div>
                    <h2 className="mt-1 font-display text-xl font-bold text-[#0F294A] dark:text-white">
                      {trackedRecord.department} — {trackedRecord.category}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {trackedRecord.district} · {trackedRecord.locationDetails} · Filed{' '}
                      <span className="font-mono tabular-nums">
                        {new Date(trackedRecord.createdAt).toLocaleDateString()}
                      </span>
                    </p>
                  </div>

                  <div className="text-right">
                    <div className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#15803D] dark:text-emerald-300">
                      {trackedRecord.status === 'Resolved' ? (
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Clock className="h-4 w-4 text-[#EA580C] dark:text-amber-300" aria-hidden="true" />
                      )}
                      <span>{trackedRecord.status}</span>
                    </div>
                    <div className="mt-1">{renderUrgencyLabel(trackedRecord.urgency)}</div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-white/[0.03] p-4 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                  {trackedRecord.redactedDescription}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                    <div className="text-slate-500 dark:text-slate-400">Masked Citizen Ref</div>
                    <div className="mt-0.5 font-mono font-semibold text-[#0F294A] dark:text-white">
                      {trackedRecord.maskedCitizenName} · {trackedRecord.maskedMobile}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                    <div className="text-slate-500 dark:text-slate-400">Suggested Advisory Desk</div>
                    <div className="mt-0.5 font-medium text-[#0F294A] dark:text-white">
                      {trackedRecord.suggestedAuthority}
                    </div>
                  </div>
                </div>

                {trackedRecord.attachmentName && (
                  <div className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Attachment metadata: {trackedRecord.attachmentName}</span>
                  </div>
                )}

                <div className="chat-bubble-out rounded-xl p-3.5 text-xs space-y-1">
                  <div className="font-semibold text-[#15803D] dark:text-emerald-300">
                    Bilingual Advisory Summary ({trackedRecord.modelName})
                  </div>
                  <p className="text-slate-700 dark:text-slate-200">{trackedRecord.aiSummaryEn}</p>
                  <p className="text-slate-700 dark:text-slate-200">{trackedRecord.aiSummaryHi}</p>
                </div>
              </section>

              {/* Visual Status Timeline & Officer Action Panel */}
              <section className="civic-surface rounded-2xl p-6 space-y-5 lg:col-span-5">
                <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                  Status Timeline &amp; Resolution Updates
                </h3>

                <ol className="relative border-l-2 border-slate-200 dark:border-slate-700 ml-2.5 space-y-5 pl-5">
                  {trackedRecord.timeline.map((t, idx) => (
                    <li key={`${t.step}-${idx}`} className="relative">
                      <span
                        className={`absolute -left-[27px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-white dark:border-[#0A1628] ${
                          t.step === 'Resolved'
                            ? 'bg-[#15803D]'
                            : idx === trackedRecord.timeline.length - 1
                              ? 'bg-[#EA580C]'
                              : 'bg-[#0F294A] dark:bg-sky-400'
                        }`}
                      />
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#0F294A] dark:text-white">{t.step}</span>
                        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {new Date(t.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {t.actor}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                        {t.note}
                      </p>
                    </li>
                  ))}
                </ol>

                {!trackedRecord.isDemoData && (
                  <form onSubmit={handleOfficerUpdate} className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
                    <div className="text-xs font-semibold text-[#0F294A] dark:text-white">
                      Officer Resolution Update (Sign-In Required)
                    </div>
                    {updateError && (
                      <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-200">
                        {updateError}
                      </div>
                    )}
                    <select
                      aria-label="Updated grievance resolution status"
                      value={officerStatus}
                      onChange={(e) => setOfficerStatus(e.target.value as CitizenGrievanceStatus)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1E35] px-3 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="Submitted">Submitted</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Pending Review">Pending Review</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                    <input
                      type="text"
                      aria-label="Officer field verification or action note"
                      required
                      minLength={4}
                      value={officerNote}
                      onChange={(e) => setOfficerNote(e.target.value)}
                      placeholder="Field verification or action note..."
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1E35] px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={updatingStatus}
                      className="w-full rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                    >
                      {updatingStatus ? 'Updating...' : user && user.id !== 'DEMO-GUEST' ? 'Post Status Update' : 'Officer Sign In to Update'}
                    </button>
                  </form>
                )}
              </section>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DEMO GRIEVANCES (DEMO DATA) */}
      {subTab === 'demo' && (
        <section className="civic-surface overflow-hidden rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                Pre-Populated Sample Citizen Grievances (DEMO DATA)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Simulated complaints across MP districts (including Maihar, Mauganj, Pandhurna) and departments. Click any row to inspect full timeline.
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-[#EA580C] dark:text-amber-300">
              DEMO DATA ONLY
            </span>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {DEMO_CITIZEN_GRIEVANCES.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setTrackInput(g.trackingId);
                  setTrackedRecord(g);
                  setOfficerStatus(g.status);
                  setSubTab('track');
                }}
                className="flex w-full flex-col gap-2 px-6 py-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-[#0F294A] dark:text-amber-300">
                      {g.trackingId}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{g.district}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-600 dark:text-slate-300">{g.department}</span>
                  </div>
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                    {g.redactedDescription}
                  </p>
                </div>

                <div className="flex items-center gap-4 shrink-0 text-xs">
                  {renderUrgencyLabel(g.urgency)}
                  <span className="font-mono font-semibold text-[#15803D] dark:text-emerald-300">
                    {g.status}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* TAB 4: LIVE REGISTERED GRIEVANCES (SQLITE) */}
      {subTab === 'live' && (
        <section className="civic-surface overflow-hidden rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-6 py-4">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#15803D] dark:text-emerald-400" aria-hidden="true" />
              <div>
                <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                  Live Citizen Submissions (SQLite Persisted)
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Real complaints submitted via the registration form with PII automatically masked.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSubTab('register')}
              className="rounded-xl bg-[#EA580C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#DC4C04]"
            >
              + Register New
            </button>
          </div>

          {liveSubmissions.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-600 dark:text-slate-400">
              No live citizen grievances submitted yet. Use the &ldquo;Register Grievance&rdquo; tab to file a new grievance and receive a live tracking ID.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {liveSubmissions.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setTrackInput(g.trackingId);
                    setTrackedRecord(g);
                    setOfficerStatus(g.status);
                    setSubTab('track');
                  }}
                  className="flex w-full flex-col gap-2 px-6 py-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-[#15803D] dark:text-emerald-300">
                        {g.trackingId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{g.district}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-600 dark:text-slate-300">{g.department}</span>
                    </div>
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                      {g.redactedDescription}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 shrink-0 text-xs">
                    {renderUrgencyLabel(g.urgency)}
                    <span className="font-mono font-semibold text-[#0F294A] dark:text-slate-200">
                      {g.status}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
      <GeoTagCameraModal
        isOpen={cameraModalOpen}
        district={district}
        locationDetails={locationDetails}
        initialCoords={geoCoords}
        onClose={() => setCameraModalOpen(false)}
        onAttachPhoto={handleAttachGeoTagPhoto}
      />
    </div>
  );
};
