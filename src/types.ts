export type UserRole = 'psmd_admin' | 'dept_nodal' | 'district_officer' | 'analyst';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  department: string;
  district: string | null;
}

export interface AuthStatusResponse {
  adminClaimed: boolean;
  passcodeConfigured: boolean;
  user: SessionUser | null;
}

export interface RootCauseCluster {
  id: string;
  title: string;
  department: string;
  category: string;
  primary_district: string;
  affected_blocks: string[];
  root_cause_summary_en: string;
  root_cause_summary_hi: string;
  evidence_signals: string[];
  recommended_sop: string;
  severity: 'critical' | 'elevated' | 'moderate';
  status: 'active' | 'monitoring' | 'resolved';
  review_status: 'pending' | 'accepted' | 'refined' | 'rejected';
  grievance_count: number;
  repeat_rate_pct: number;
  created_at: string;
  updated_at: string;
}

export interface GrievanceRecord {
  id: string;
  external_ref: string;
  department: string;
  category: string;
  subcategory: string;
  district: string;
  block: string;
  language: 'hi' | 'en' | 'mixed';
  redacted_text: string;
  pii_redacted_count: number;
  audio_consent_verified: number;
  status: 'open' | 'in_progress' | 'closed' | 'reopened';
  reopen_count: number;
  is_repeat_location: number;
  duplicate_group_id: string | null;
  resolution_quality_flag: string;
  cluster_id: string | null;
  filed_at: string;
  closed_at: string | null;
}

export interface InterventionRecord {
  id: string;
  cluster_id: string;
  cluster_title?: string;
  title: string;
  action_plan: string;
  department: string;
  district: string;
  block: string;
  owner_name: string;
  status: 'planned' | 'in_progress' | 'completed' | 'verified';
  due_date: string;
  baseline_repeat_rate: number;
  current_repeat_rate: number;
  created_at: string;
  updated_at: string;
}

export interface TrendAlert {
  id: string;
  cluster_id: string | null;
  district: string;
  block: string;
  title: string;
  spike_pct: number;
  window_days: number;
  status: 'open' | 'acknowledged' | 'resolved';
  detected_at: string;
}

export interface OfficerFeedback {
  id: string;
  cluster_id: string;
  officer_name: string;
  verdict: 'accepted' | 'refined' | 'rejected';
  notes: string;
  created_at: string;
}

export interface AuditLogEntry {
  id: string;
  event_type: string;
  actor: string;
  model_name: string | null;
  summary: string;
  guardrail_passed: number;
  created_at: string;
}

export interface OverviewResponse {
  pilotContext: {
    department: string;
    mode: string;
    baselineNotice: string;
  };
  kpis: {
    totalGrievances: number;
    repeatRatePct: number;
    reopenedCount: number;
    activeClusters: number;
    openAlerts: number;
    actionClosurePct: number;
    avgRepeatDropPct: number;
    acceptanceRatePct: number;
    piiMaskedCount: number;
  };
  weeklyTrend: Array<{
    weekLabel: string;
    total: number;
    repeats: number;
    repeatPct: number;
  }>;
  topClusters: RootCauseCluster[];
  recentAlerts: TrendAlert[];
}

export interface GeoResponse {
  districts: Array<{
    district: string;
    total_grievances: number;
    repeat_grievances: number;
    repeat_pct: number;
    block_count: number;
  }>;
  blocks: Array<{
    district: string;
    block: string;
    total_grievances: number;
    repeat_grievances: number;
    repeat_pct: number;
    total_reopens: number;
    cross_dept_count: number;
    premature_closure_count: number;
    top_cluster_id: string | null;
    top_cluster_title: string;
  }>;
  districtBlocksCatalog: Record<string, string[]>;
}

export interface NlpAnalysisResponse {
  redactedText: string;
  piiRedactedCount: number;
  redactedTypes: string[];
  duplicateMatch: {
    isRepeatLocation: boolean;
    nearDuplicateCount: number;
    highestSimilarity: number;
    duplicateGroupId: string | null;
    matchedGrievanceIds: string[];
  };
  analysis: {
    languageDetected: 'hi' | 'en' | 'mixed';
    category: string;
    subcategory: string;
    bilingualSummaryEn: string;
    bilingualSummaryHi: string;
    matchedClusterId: string;
    proposedRootCause: string;
    resolutionQualityFlag: string;
    evidenceSignals: string[];
    advisorySop: string;
    guardrailNote: string;
  };
  modelName: string;
  guardrailPassed: boolean;
  savedGrievanceId: string | null;
}

export type CitizenGrievanceStatus = 'Submitted' | 'In Progress' | 'Pending Review' | 'Resolved';
export type GrievanceUrgency = 'low' | 'medium' | 'high' | 'critical';

export interface CitizenTimelineStep {
  step: string;
  timestamp: string;
  actor: string;
  note: string;
}

export interface CitizenAiClassification {
  department: string;
  category: string;
  urgency: GrievanceUrgency;
  summaryEn: string;
  summaryHi: string;
  suggestedAuthority: string;
  possibleDuplicate: boolean;
  duplicateCountInDistrict: number;
  advisoryDisclaimer: string;
  modelName: string;
  guardrailPassed: boolean;
  piiRedactedCount: number;
  redactedDescription: string;
}

export interface CitizenGrievanceRecord {
  id: string;
  trackingId: string;
  maskedCitizenName: string;
  maskedMobile: string;
  district: string;
  department: string;
  category: string;
  title?: string | null;
  durationText?: string | null;
  locationDetails: string;
  geoLat?: number | null;
  geoLng?: number | null;
  geoAccuracy?: number | null;
  redactedDescription: string;
  piiRedactedCount: number;
  urgency: GrievanceUrgency;
  status: CitizenGrievanceStatus;
  aiDepartment: string;
  aiCategory: string;
  aiSummaryEn: string;
  aiSummaryHi: string;
  suggestedAuthority: string;
  possibleDuplicate: boolean;
  modelName: string;
  attachmentName: string | null;
  attachmentMime: string | null;
  sourceChannel?: string;
  rootCauseClusterId?: string | null;
  rootCauseNote?: string | null;
  timeline: CitizenTimelineStep[];
  createdAt: string;
  updatedAt: string;
  advisoryDisclaimer: string;
  isDemoData?: boolean;
}

export type ChatbotLanguage = 'hi' | 'en' | 'hinglish';

export interface CitizenRootCauseInsight {
  similarCount: number;
  nearbyCount: number;
  matchedTrackingIds: string[];
  matchedClusterId: string | null;
  matchedClusterTitle: string | null;
  recurringIssueDetected: boolean;
  likelyRootCause: string;
  geographicalProximityNote: string;
}

export interface ChatbotDraftState {
  title?: string;
  description?: string;
  department?: string;
  category?: string;
  district?: string;
  locationDetails?: string;
  durationText?: string;
  urgency?: GrievanceUrgency;
  citizenName?: string;
  mobileNumber?: string;
  geoLat?: number;
  geoLng?: number;
  geoAccuracy?: number;
  attachmentName?: string;
  attachmentMime?: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
}

export interface ChatbotTrackedSummary {
  trackingId: string;
  status: CitizenGrievanceStatus;
  district: string;
  department: string;
  category: string;
  updatedAt: string;
}

export interface ChatbotMessageResponse {
  replyText: string;
  detectedLanguage: ChatbotLanguage;
  stage: 'collecting' | 'ready_for_confirmation' | 'tracking_lookup' | 'general_help';
  draft: ChatbotDraftState;
  missingFields: string[];
  readyForConfirmation: boolean;
  piiRedactedCount: number;
  redactedUserMessage: string;
  rootCauseInsight: CitizenRootCauseInsight | null;
  trackedGrievance: ChatbotTrackedSummary | null;
  requiresAuthForTracking: boolean;
  modelName: string;
  guardrailPassed: boolean;
}

export interface GeoLocationCapture {
  lat: number;
  lng: number;
  accuracy: number;
  nearestDistrict: string;
  distanceKm: number;
  capturedAt: string;
}

export interface GeoTagPhotoCapture {
  fileName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  previewUrl: string;
  geoLat: number | null;
  geoLng: number | null;
  geoAccuracy: number | null;
  capturedAt: string;
}


