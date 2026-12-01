import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import type { SessionUser } from './auth.ts';
import { db } from './db.ts';
import {
  DEPARTMENT_AUTHORITY_MAP,
  deterministicClassifyGrievance,
  isValidMpDistrict,
  MP_55_DISTRICTS,
  MP_DEPARTMENTS,
  normalizeDepartment,
  type MpDepartment,
} from './mpCatalog.ts';
import { redactGrievancePii, validateNoAdverseActionText } from './pii.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface DuplicateMatchResult {
  isRepeatLocation: boolean;
  nearDuplicateCount: number;
  highestSimilarity: number;
  duplicateGroupId: string | null;
  matchedGrievanceIds: string[];
}

function buildTrigrams(input: string): Set<string> {
  const normalized = input
    .toLowerCase()
    .replace(/\[redacted_[a-z_]+\]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const grams = new Set<string>();
  if (normalized.length < 3) {
    if (normalized) grams.add(normalized);
    return grams;
  }
  for (let i = 0; i <= normalized.length - 3; i += 1) {
    grams.add(normalized.slice(i, i + 3));
  }
  return grams;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function detectNearDuplicates(
  redactedText: string,
  district: string,
  block: string,
): DuplicateMatchResult {
  const recentRows = db
    .prepare(
      `SELECT id, redacted_text, duplicate_group_id
       FROM grievances
       WHERE district = ? AND block = ?
       ORDER BY filed_at DESC
       LIMIT 40`,
    )
    .all(district, block) as Array<{
    id: string;
    redacted_text: string;
    duplicate_group_id: string | null;
  }>;

  const targetGrams = buildTrigrams(redactedText);
  const matchedIds: string[] = [];
  let maxSim = 0;
  let existingGroupId: string | null = null;

  for (const row of recentRows) {
    const sim = jaccardSimilarity(targetGrams, buildTrigrams(row.redacted_text));
    if (sim > maxSim) maxSim = sim;
    if (sim >= 0.28) {
      matchedIds.push(row.id);
      if (!existingGroupId && row.duplicate_group_id) {
        existingGroupId = row.duplicate_group_id;
      }
    }
  }

  const isRepeatLocation = recentRows.length >= 2 || matchedIds.length >= 1;
  const duplicateGroupId =
    matchedIds.length > 0
      ? existingGroupId ?? `DUP-${district.slice(0, 3).toUpperCase()}-${block.slice(0, 3).toUpperCase()}`
      : null;

  return {
    isRepeatLocation,
    nearDuplicateCount: matchedIds.length,
    highestSimilarity: Number(maxSim.toFixed(2)),
    duplicateGroupId,
    matchedGrievanceIds: matchedIds.slice(0, 5),
  };
}

export interface GrievanceNlpAnalysis {
  languageDetected: 'hi' | 'en' | 'mixed';
  category: string;
  subcategory: string;
  bilingualSummaryEn: string;
  bilingualSummaryHi: string;
  matchedClusterId: string;
  proposedRootCause: string;
  resolutionQualityFlag: 'normal' | 'premature_closure_risk' | 'cross_dept_dependency' | 'chronic_asset_failure';
  evidenceSignals: string[];
  advisorySop: string;
  guardrailNote: string;
}

export async function analyzeGrievanceWithGemini(params: {
  redactedText: string;
  district: string;
  block: string;
  reopenCount: number;
  duplicateMatch: DuplicateMatchResult;
}): Promise<{ analysis: GrievanceNlpAnalysis; modelName: string; guardrailPassed: boolean }> {
  const ai = getGeminiClient();
  const modelName = 'gemini-4-hydrogen';

  const clusters = db
    .prepare(
      `SELECT id, title, category, root_cause_summary_en
       FROM root_cause_clusters
       ORDER BY repeat_rate_pct DESC`,
    )
    .all() as Array<{
    id: string;
    title: string;
    category: string;
    root_cause_summary_en: string;
  }>;

  const clusterCatalog = clusters
    .map((c) => `- ${c.id}: ${c.title} (${c.category}) — ${c.root_cause_summary_en}`)
    .join('\n');

  const systemInstruction = [
    'You are an advisory public-service root-cause analyst for Madhya Pradesh CM Helpline 181 (Public Health Engineering — Rural Water Supply pilot).',
    'Analyze bilingual Hindi (Devanagari), Hinglish, and English de-identified citizen grievances.',
    'Focus on identifying systemic service-delivery root causes and preventive field engineering or coordination interventions.',
    'STRICT GOVERNANCE GUARDRAILS:',
    '1. Never recommend disciplinary action, salary deduction, suspension, or punitive scoring against any government officer or staff member.',
    '2. Never recommend blacklisting, penalizing, or blocking any citizen/complainant.',
    '3. Keep all recommendations strictly advisory and operational (e.g., preventive maintenance, valve audit, feeder coordination, water quality testing, verification calls).',
    '4. Cite concrete evidence phrases directly from the redacted grievance text.',
  ].join('\n');

  const prompt = [
    `District: ${params.district} | Block: ${params.block}`,
    `Prior Reopen Count: ${params.reopenCount}`,
    `Near-Duplicate Matches in Block: ${params.duplicateMatch.nearDuplicateCount} (max similarity ${params.duplicateMatch.highestSimilarity})`,
    '',
    'Existing Pilot Root-Cause Clusters:',
    clusterCatalog,
    '',
    'Redacted Citizen Grievance Text:',
    params.redactedText,
    '',
    'Map this grievance to the closest cluster ID above (or choose the best matching PHE taxonomy cluster), generate concise English and Hindi explainable summaries, identify any resolution-quality risk signal, cite evidence signals, and propose a preventive SOP action.',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: modelName,
    contents: prompt,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          languageDetected: {
            type: Type.STRING,
            enum: ['hi', 'en', 'mixed'],
          },
          category: {
            type: Type.STRING,
            description: 'CM Helpline 181 PHE taxonomy category (e.g., Handpump Repair, Nal Jal Pipeline, Motor & Power Supply, Water Quality & Chlorination, Closure Verification)',
          },
          subcategory: {
            type: Type.STRING,
          },
          bilingualSummaryEn: {
            type: Type.STRING,
            description: 'Clear 1-2 sentence English explainable summary of the grievance and service gap.',
          },
          bilingualSummaryHi: {
            type: Type.STRING,
            description: 'Clear 1-2 sentence Hindi (Devanagari) summary of the grievance and service gap.',
          },
          matchedClusterId: {
            type: Type.STRING,
            description: 'Exact ID from the provided Existing Pilot Root-Cause Clusters list.',
          },
          proposedRootCause: {
            type: Type.STRING,
            description: 'Likely systemic operational root cause.',
          },
          resolutionQualityFlag: {
            type: Type.STRING,
            enum: ['normal', 'premature_closure_risk', 'cross_dept_dependency', 'chronic_asset_failure'],
          },
          evidenceSignals: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2-3 specific phrases or indicators extracted from the grievance.',
          },
          advisorySop: {
            type: Type.STRING,
            description: 'Actionable preventive engineering or coordination step for the department officer.',
          },
          guardrailNote: {
            type: Type.STRING,
            description: 'Brief confirmation that output is advisory-only with zero adverse action.',
          },
        },
        required: [
          'languageDetected',
          'category',
          'subcategory',
          'bilingualSummaryEn',
          'bilingualSummaryHi',
          'matchedClusterId',
          'proposedRootCause',
          'resolutionQualityFlag',
          'evidenceSignals',
          'advisorySop',
          'guardrailNote',
        ],
      },
    },
  });

  const rawJson = (response.text ?? '').trim();
  if (!rawJson) {
    throw new Error('Gemini returned an empty NLP analysis response.');
  }

  const parsed = JSON.parse(rawJson) as GrievanceNlpAnalysis;
  const validCluster = clusters.find((c) => c.id === parsed.matchedClusterId);
  if (!validCluster && clusters.length > 0) {
    parsed.matchedClusterId = clusters[0].id;
  }

  const combinedText = `${parsed.proposedRootCause} ${parsed.advisorySop} ${parsed.bilingualSummaryEn}`;
  const guardrail = validateNoAdverseActionText(combinedText);
  if (!guardrail.passed) {
    parsed.advisorySop =
      'Conduct joint technical inspection at block level and verify service restoration with citizen callback before closing ticket.';
    parsed.guardrailNote = 'Filtered by non-adverse-action safety guardrail; reset to standard technical SOP.';
  }

  return {
    analysis: parsed,
    modelName,
    guardrailPassed: guardrail.passed,
  };
}

export async function transcribeConsentedAudioWithGemini(params: {
  audioBase64: string;
  mimeType: string;
}): Promise<{ redactedTranscript: string; redactionCount: number; modelName: string }> {
  const ai = getGeminiClient();
  const modelName = 'gemini-3.5-transcribe';

  const response = await ai.models.generateContent({
    model: modelName,
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: params.mimeType,
            data: params.audioBase64,
          },
        },
        {
          text: 'Transcribe this consented CM Helpline 181 citizen grievance recording accurately in its original Hindi, Hinglish, or English words without adding commentary.',
        },
      ],
    },
  });

  const transcript = (response.text ?? '').trim();
  if (!transcript) {
    throw new Error('Audio transcription produced empty text.');
  }

  const piiResult = redactGrievancePii(transcript);
  return {
    redactedTranscript: piiResult.redactedText,
    redactionCount: piiResult.redactionCount,
    modelName,
  };
}

export async function synthesizeClusterBriefWithGemini(clusterId: string): Promise<{
  rootCauseSummaryEn: string;
  rootCauseSummaryHi: string;
  recommendedSop: string;
  evidenceSignals: string[];
  modelName: string;
  guardrailPassed: boolean;
}> {
  const ai = getGeminiClient();
  const modelName = 'gemini-4-hydrogen';

  const cluster = db
    .prepare('SELECT * FROM root_cause_clusters WHERE id = ?')
    .get(clusterId) as
    | {
        id: string;
        title: string;
        department: string;
        category: string;
        primary_district: string;
      }
    | undefined;

  if (!cluster) {
    throw new Error('Cluster not found.');
  }

  const grievances = db
    .prepare(
      `SELECT id, district, block, reopen_count, status, resolution_quality_flag, redacted_text
       FROM grievances
       WHERE cluster_id = ?
       ORDER BY filed_at DESC
       LIMIT 12`,
    )
    .all(clusterId) as Array<{
    id: string;
    district: string;
    block: string;
    reopen_count: number;
    status: string;
    resolution_quality_flag: string;
    redacted_text: string;
  }>;

  const feedback = db
    .prepare(
      `SELECT verdict, notes, officer_name
       FROM officer_feedback
       WHERE cluster_id = ?
       ORDER BY created_at DESC
       LIMIT 5`,
    )
    .all(clusterId) as Array<{
    verdict: string;
    notes: string;
    officer_name: string;
  }>;

  const prompt = [
    `Cluster: ${cluster.id} — ${cluster.title} (${cluster.category}, Primary District: ${cluster.primary_district})`,
    '',
    'Recent Redacted Grievances:',
    ...grievances.map(
      (g) => `- [${g.id} | ${g.block} | reopens=${g.reopen_count} | flag=${g.resolution_quality_flag}]: ${g.redacted_text}`,
    ),
    '',
    'Officer Feedback Notes:',
    ...(feedback.length > 0
      ? feedback.map((f) => `- (${f.verdict} by ${f.officer_name}): ${f.notes}`)
      : ['- No prior officer feedback yet.']),
    '',
    'Synthesize an updated, explainable bilingual (English + Hindi) root-cause summary, 3 concrete evidence signals, and an advisory preventive SOP for field engineers. Never recommend punitive action against officers or citizens.',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: modelName,
    contents: prompt,
    config: {
      systemInstruction:
        'You are a civic service-delivery analyst for CM Helpline 181. Provide factual, explainable, non-punitive preventive engineering insights.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          rootCauseSummaryEn: { type: Type.STRING },
          rootCauseSummaryHi: { type: Type.STRING },
          recommendedSop: { type: Type.STRING },
          evidenceSignals: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['rootCauseSummaryEn', 'rootCauseSummaryHi', 'recommendedSop', 'evidenceSignals'],
      },
    },
  });

  const rawJson = (response.text ?? '').trim();
  if (!rawJson) {
    throw new Error('Gemini returned empty cluster synthesis.');
  }

  const parsed = JSON.parse(rawJson) as {
    rootCauseSummaryEn: string;
    rootCauseSummaryHi: string;
    recommendedSop: string;
    evidenceSignals: string[];
  };

  const guardrail = validateNoAdverseActionText(`${parsed.rootCauseSummaryEn} ${parsed.recommendedSop}`);
  if (!guardrail.passed) {
    parsed.recommendedSop =
      'Schedule preventive technical inspection at affected blocks and require citizen confirmation before ticket closure.';
  }

  return {
    ...parsed,
    modelName,
    guardrailPassed: guardrail.passed,
  };
}

export interface CitizenAiClassification {
  department: MpDepartment;
  category: string;
  urgency: 'low' | 'medium' | 'high' | 'critical';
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

export async function classifyCitizenGrievanceWithGemini(params: {
  description: string;
  district: string;
  preferredDepartment?: string;
  locationDetails?: string;
}): Promise<CitizenAiClassification> {
  const pii = redactGrievancePii(params.description);

  const recentCitizenRows = db
    .prepare(
      `SELECT id, redacted_description
       FROM citizen_grievances
       WHERE district = ?
       ORDER BY created_at DESC
       LIMIT 25`,
    )
    .all(params.district) as Array<{ id: string; redacted_description: string }>;

  const targetGrams = buildTrigrams(pii.redactedText);
  let dupCount = 0;
  for (const row of recentCitizenRows) {
    if (jaccardSimilarity(targetGrams, buildTrigrams(row.redacted_description)) >= 0.3) {
      dupCount += 1;
    }
  }

  try {
    const ai = getGeminiClient();
    const modelName = 'gemini-4-hydrogen';

    const prompt = [
      `District: ${params.district}`,
      params.locationDetails ? `Location: ${params.locationDetails}` : '',
      params.preferredDepartment ? `Citizen Selected Department: ${params.preferredDepartment}` : '',
      '',
      'Allowed Departments (select exact string):',
      MP_DEPARTMENTS.join(', '),
      '',
      'De-identified Grievance Description:',
      pii.redactedText,
    ]
      .filter(Boolean)
      .join('\n');

    const response = await ai.models.generateContent({
      model: modelName,
      contents: prompt,
      config: {
        systemInstruction: [
          'You are an advisory public-service triage classifier for Madhya Pradesh citizen grievances.',
          'Classify bilingual Hindi, Hinglish, or English complaints into exactly one of the 14 allowed departments.',
          'Return concise English and Hindi summaries, urgency level, category, and suggested administrative authority desk.',
          'STRICT RULES: Never recommend disciplinary, punitive, or blacklisting actions against any officer or citizen. Output is strictly advisory.',
        ].join('\n'),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            department: { type: Type.STRING, enum: [...MP_DEPARTMENTS] },
            category: { type: Type.STRING },
            urgency: { type: Type.STRING, enum: ['low', 'medium', 'high', 'critical'] },
            summaryEn: { type: Type.STRING },
            summaryHi: { type: Type.STRING },
            suggestedAuthority: { type: Type.STRING },
          },
          required: ['department', 'category', 'urgency', 'summaryEn', 'summaryHi', 'suggestedAuthority'],
        },
      },
    });

    const raw = (response.text ?? '').trim();
    if (!raw) throw new Error('Empty Gemini response');
    const parsed = JSON.parse(raw) as {
      department: string;
      category: string;
      urgency: 'low' | 'medium' | 'high' | 'critical';
      summaryEn: string;
      summaryHi: string;
      suggestedAuthority: string;
    };

    const normalizedDept = normalizeDepartment(parsed.department);
    const guardrail = validateNoAdverseActionText(
      `${parsed.summaryEn} ${parsed.suggestedAuthority} ${parsed.category}`,
    );

    return {
      department: normalizedDept,
      category: parsed.category.trim() || 'General Service Request',
      urgency: parsed.urgency,
      summaryEn: parsed.summaryEn.trim(),
      summaryHi: parsed.summaryHi.trim(),
      suggestedAuthority: guardrail.passed
        ? parsed.suggestedAuthority.trim() || DEPARTMENT_AUTHORITY_MAP[normalizedDept]
        : DEPARTMENT_AUTHORITY_MAP[normalizedDept],
      possibleDuplicate: dupCount > 0,
      duplicateCountInDistrict: dupCount,
      advisoryDisclaimer: 'AI-generated advisory classification only — not an official government decision.',
      modelName,
      guardrailPassed: guardrail.passed,
      piiRedactedCount: pii.redactionCount,
      redactedDescription: pii.redactedText,
    };
  } catch {
    const fallback = deterministicClassifyGrievance({
      redactedText: pii.redactedText,
      district: params.district,
      preferredDepartment: params.preferredDepartment,
    });
    return {
      department: fallback.department,
      category: fallback.category,
      urgency: fallback.urgency,
      summaryEn: fallback.summaryEn,
      summaryHi: fallback.summaryHi,
      suggestedAuthority: fallback.suggestedAuthority,
      possibleDuplicate: dupCount > 0,
      duplicateCountInDistrict: dupCount,
      advisoryDisclaimer: fallback.advisoryNote,
      modelName: 'advisory-taxonomy-fallback',
      guardrailPassed: true,
      piiRedactedCount: pii.redactionCount,
      redactedDescription: pii.redactedText,
    };
  }
}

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

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function analyzeRootCauseForCitizenGrievance(params: {
  redactedDescription: string;
  district: string;
  department?: string;
  geoLat?: number | null;
  geoLng?: number | null;
}): CitizenRootCauseInsight {
  const targetGrams = buildTrigrams(params.redactedDescription);

  const recentCitizenRows = db
    .prepare(
      `SELECT tracking_id, district, department, location_details, redacted_description, geo_lat, geo_lng
       FROM citizen_grievances
       WHERE district = ?
       ORDER BY created_at DESC
       LIMIT 40`,
    )
    .all(params.district) as Array<{
    tracking_id: string;
    district: string;
    department: string;
    location_details: string;
    redacted_description: string;
    geo_lat: number | null;
    geo_lng: number | null;
  }>;

  const matchedIds: string[] = [];
  let nearbyCount = 0;

  for (const row of recentCitizenRows) {
    const sim = jaccardSimilarity(targetGrams, buildTrigrams(row.redacted_description));
    const isNear =
      typeof params.geoLat === 'number' &&
      typeof params.geoLng === 'number' &&
      typeof row.geo_lat === 'number' &&
      typeof row.geo_lng === 'number' &&
      haversineKm(params.geoLat, params.geoLng, row.geo_lat, row.geo_lng) <= 5.0;

    if (isNear) nearbyCount += 1;
    if (sim >= 0.24 || (isNear && (!params.department || row.department === params.department))) {
      matchedIds.push(row.tracking_id);
    }
  }

  // Match against existing root-cause clusters in SQLite
  const clusters = db
    .prepare(
      `SELECT id, title, category, primary_district, root_cause_summary_en, repeat_rate_pct
       FROM root_cause_clusters
       ORDER BY repeat_rate_pct DESC`,
    )
    .all() as Array<{
    id: string;
    title: string;
    category: string;
    primary_district: string;
    root_cause_summary_en: string;
    repeat_rate_pct: number;
  }>;

  let bestCluster: (typeof clusters)[number] | null = null;
  let bestScore = 0;

  for (const c of clusters) {
    const clusterGrams = buildTrigrams(`${c.title} ${c.category} ${c.root_cause_summary_en}`);
    let score = jaccardSimilarity(targetGrams, clusterGrams);
    if (c.primary_district.toLowerCase() === params.district.toLowerCase()) {
      score += 0.08;
    }
    if (score > bestScore) {
      bestScore = score;
      bestCluster = c;
    }
  }

  const matchedCluster = bestCluster && bestScore >= 0.14 ? bestCluster : null;
  const recurringIssueDetected = matchedIds.length > 0 || matchedCluster !== null;

  const likelyRootCause = matchedCluster
    ? `${matchedCluster.title} — ${matchedCluster.root_cause_summary_en}`
    : matchedIds.length > 0
      ? `Multiple similar citizen reports (${matchedIds.length}) detected in ${params.district}, indicating a recurring localized service gap.`
      : `First recorded pattern of this type in ${params.district} recent submissions; forwarded for baseline root-cause clustering.`;

  const geographicalProximityNote =
    typeof params.geoLat === 'number' && typeof params.geoLng === 'number'
      ? `GPS coordinates (${params.geoLat.toFixed(4)}°N, ${params.geoLng.toFixed(4)}°E) checked within 5 km radius in ${params.district}: ${nearbyCount} nearby submission(s).`
      : `Checked district-level records in ${params.district}: ${matchedIds.length} semantically similar report(s).`;

  return {
    similarCount: matchedIds.length,
    nearbyCount,
    matchedTrackingIds: matchedIds.slice(0, 5),
    matchedClusterId: matchedCluster?.id ?? null,
    matchedClusterTitle: matchedCluster?.title ?? null,
    recurringIssueDetected,
    likelyRootCause,
    geographicalProximityNote,
  };
}

export interface ChatbotDraftState {
  title?: string;
  description?: string;
  department?: string;
  category?: string;
  district?: string;
  locationDetails?: string;
  durationText?: string;
  urgency?: 'low' | 'medium' | 'high' | 'critical';
  citizenName?: string;
  mobileNumber?: string;
  geoLat?: number;
  geoLng?: number;
  geoAccuracy?: number;
  attachmentName?: string;
  attachmentMime?: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
}

export interface ChatbotMessageResponse {
  replyText: string;
  detectedLanguage: 'hi' | 'en' | 'hinglish';
  stage: 'collecting' | 'ready_for_confirmation' | 'tracking_lookup' | 'general_help';
  draft: ChatbotDraftState;
  missingFields: string[];
  readyForConfirmation: boolean;
  piiRedactedCount: number;
  redactedUserMessage: string;
  rootCauseInsight: CitizenRootCauseInsight | null;
  trackedGrievance: Record<string, unknown> | null;
  requiresAuthForTracking: boolean;
  modelName: string;
  guardrailPassed: boolean;
}

function extractMobileFromText(raw: string): string | undefined {
  const match = raw.match(/(?:\+91[\s-]?)?([6-9]\d{9})\b/);
  return match ? match[1] : undefined;
}

function extractDistrictFromText(raw: string): string | undefined {
  const lower = raw.toLowerCase();
  for (const d of MP_55_DISTRICTS) {
    if (lower.includes(d.nameEn.toLowerCase()) || raw.includes(d.nameHi)) {
      return d.nameEn;
    }
  }
  return undefined;
}

function extractDurationFromText(raw: string): string | undefined {
  const match = raw.match(
    /\b(\d{1,3}\s*(?:day|days|week|weeks|month|months|year|years|hour|hours)|(?:since|from)\s+(?:yesterday|last\s+\w+))\b/i,
  );
  if (match) return match[1].trim();
  const hiMatch = raw.match(/(\d{1,3}\s*(?:दिन|दिनों|सप्ताह|हफ्ते|हफ्तों|महीने|महीनों|माह|घंटे|घंटों)|कल से|पिछले\s+\S+\s+(?:सप्ताह|महीने|हफ्ते))/);
  return hiMatch ? hiMatch[1].trim() : undefined;
}

function extractNameFromText(raw: string): string | undefined {
  const en = raw.match(/\b(?:my name is|name\s*[:\-]|i am)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})/i);
  if (en && en[1]) return en[1].trim();
  const hi = raw.match(/(?:मेरा नाम|नाम\s*[:\-])\s*([^\s,।|\n]+(?:\s+[^\s,।|\n]+){0,2})/);
  if (hi && hi[1]) return hi[1].replace(/है$/u, '').trim();
  return undefined;
}

function computeMissingFields(draft: ChatbotDraftState): string[] {
  const missing: string[] = [];
  if (!draft.district || !isValidMpDistrict(draft.district)) missing.push('district');
  if (!draft.locationDetails || draft.locationDetails.trim().length < 3) missing.push('locationDetails');
  if (!draft.description || draft.description.trim().length < 12) missing.push('description');
  if (!draft.durationText || draft.durationText.trim().length < 2) missing.push('durationText');
  if (!draft.citizenName || draft.citizenName.trim().length < 2) missing.push('citizenName');
  if (!draft.mobileNumber || !/^(?:\+91[\s-]?)?[6-9]\d{9}$/.test(draft.mobileNumber.trim())) {
    missing.push('mobileNumber');
  }
  return missing;
}

function buildFallbackAssistantReply(params: {
  language: 'hi' | 'en' | 'hinglish';
  draft: ChatbotDraftState;
  missingFields: string[];
  rootCauseInsight: CitizenRootCauseInsight | null;
}): string {
  const { language, draft, missingFields, rootCauseInsight } = params;

  if (missingFields.length === 0) {
    if (language === 'hi') {
      return `धन्यवाद! मैंने आपकी शिकायत का सारांश तैयार कर लिया है (${draft.district} · ${draft.department ?? 'संबंधित विभाग'} · अवधि: ${draft.durationText})। कृपया नीचे दिए गए विवरण की जांच करें और सबमिट करने के लिए "Confirm & Submit Complaint" पर क्लिक करें।`;
    }
    if (language === 'hinglish') {
      return `Dhanyawad! Aapki complaint ka summary ready hai (${draft.district} · ${draft.department ?? 'Department'} · Duration: ${draft.durationText}). Kripya neeche summary check karein aur "Confirm & Submit Complaint" par click karein.`;
    }
    return `Thank you! Your structured complaint summary is ready (${draft.district} · ${draft.department ?? 'Assigned Department'} · Duration: ${draft.durationText}). Please review the summary card below and click "Confirm & Submit Complaint" to register it.`;
  }

  const next = missingFields[0];
  const deptNote =
    draft.department && draft.category
      ? language === 'hi'
        ? `मैंने इसे ${draft.department} (${draft.category}) में वर्गीकृत किया है। `
        : `I have classified this under ${draft.department} (${draft.category}). `
      : '';
  const rootHint =
    rootCauseInsight && rootCauseInsight.similarCount > 0
      ? language === 'hi'
        ? `इस क्षेत्र में ${rootCauseInsight.similarCount} समान शिकायतें भी दर्ज हैं। `
        : `Note: ${rootCauseInsight.similarCount} similar complaint(s) were also found in ${draft.district}. `
      : '';

  const prompts: Record<string, { hi: string; en: string; hinglish: string }> = {
    description: {
      hi: 'कृपया अपनी समस्या का विस्तार से वर्णन करें (क्या समस्या है और कब से हो रही है)।',
      en: 'Please describe the issue you are facing in detail.',
      hinglish: 'Kripya apni samasya ke baare mein detail mein batayein.',
    },
    district: {
      hi: `${deptNote}कृपया मध्य प्रदेश का जिला चुनें या बताएं (जैसे भोपाल, सीहोर, इंदौर, मैहर)। आप GPS लोकेशन भी साझा कर सकते हैं।`,
      en: `${deptNote}Which Madhya Pradesh district is this issue in? You can also click Share GPS Location.`,
      hinglish: `${deptNote}Yeh samasya Madhya Pradesh ke kis jile (district) mein hai? Aap GPS location bhi share kar sakte hain.`,
    },
    locationDetails: {
      hi: `${deptNote}${rootHint}कृपया सटीक स्थान बताएं (वार्ड, मोहल्ला, ग्राम पंचायत या ब्लॉक)।`,
      en: `${deptNote}${rootHint}Please share the exact incident location (Ward, Block, Gram Panchayat, or nearest landmark).`,
      hinglish: `${deptNote}${rootHint}Kripya exact location batayein (Ward, Block, Gram Panchayat ya landmark).`,
    },
    durationText: {
      hi: `${deptNote}यह समस्या कितने समय से हो रही है (जैसे 5 दिन, 2 सप्ताह)?`,
      en: `${deptNote}How long has this problem been occurring (e.g., 5 days, 2 weeks)?`,
      hinglish: `${deptNote}Yeh samasya kitne din ya hafton se chal rahi hai?`,
    },
    citizenName: {
      hi: 'शिकायत दर्ज करने के लिए कृपया अपना नाम बताएं (सुरक्षा हेतु नाम को मास्क किया जाएगा)।',
      en: 'Please provide your name for the complaint record (your name will be masked before storage).',
      hinglish: 'Complaint register karne ke liye kripya apna naam batayein (storage se pehle mask kar diya jayega).',
    },
    mobileNumber: {
      hi: 'अंतिम चरण के लिए कृपया अपना 10 अंकों का मोबाइल नंबर बताएं (संपर्क नंबर मास्क रहेगा)।',
      en: 'Lastly, please provide your 10-digit Indian mobile number (masked for privacy).',
      hinglish: 'Aakhiri step: kripya apna 10-digit mobile number batayein (privacy ke liye mask rahega).',
    },
  };

  return (prompts[next] ?? prompts.description)[language];
}

export async function converseWithGrievanceMitra(params: {
  message: string;
  language: 'hi' | 'en' | 'hinglish';
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  draft: ChatbotDraftState;
  authenticatedUser?: SessionUser | null;
}): Promise<ChatbotMessageResponse> {
  const rawMessage = params.message.trim();
  const nextDraft: ChatbotDraftState = { ...params.draft };

  // Extract PII contact details into local draft BEFORE redacting message for LLM
  const extractedMobile = extractMobileFromText(rawMessage);
  if (extractedMobile && !nextDraft.mobileNumber) {
    nextDraft.mobileNumber = extractedMobile;
  }
  const extractedName = extractNameFromText(rawMessage);
  if (extractedName && !nextDraft.citizenName) {
    nextDraft.citizenName = extractedName;
  }

  const pii = redactGrievancePii(rawMessage);
  const redactedMessage = pii.redactedText;

  // Check if the user wants to track an existing complaint by Tracking ID
  const trackingMatch = rawMessage.toUpperCase().match(/\b(?:MP181-\d{4}-[A-Z0-9]{4,10}|CM181-DEMO-\d{3,6})\b/);
  const wantsTracking =
    Boolean(trackingMatch) ||
    /\b(?:track|status|check complaint|where is my complaint|kahan pahunchi|स्थिति|ट्रैक|स्टेटस)\b/i.test(rawMessage);

  if (wantsTracking && (!params.authenticatedUser || params.authenticatedUser.id === 'DEMO-GUEST')) {
    const authPrompt =
      params.language === 'hi'
        ? 'शिकायत मित्र एआई में लाइव शिकायत स्थिति देखने के लिए कृपया साइन इन करें (या ऊपर "Track Complaint" टैब में अपना ट्रैकिंग आईडी दर्ज करें)।'
        : params.language === 'hinglish'
          ? 'Live complaint status chatbot mein check karne ke liye kripya Sign In karein, ya "Track Complaint" tab mein Tracking ID daalein.'
          : 'To protect citizen records, live complaint status lookup inside Grievance Mitra AI is restricted to authenticated sessions. Please sign in below or open the Track Complaint tab with your Tracking ID.';
    return {
      replyText: authPrompt,
      detectedLanguage: params.language,
      stage: 'tracking_lookup',
      draft: nextDraft,
      missingFields: computeMissingFields(nextDraft),
      readyForConfirmation: false,
      piiRedactedCount: pii.redactionCount,
      redactedUserMessage: redactedMessage,
      rootCauseInsight: null,
      trackedGrievance: null,
      requiresAuthForTracking: true,
      modelName: 'policy-auth-gate',
      guardrailPassed: true,
    };
  }

  if (wantsTracking && trackingMatch && params.authenticatedUser && params.authenticatedUser.id !== 'DEMO-GUEST') {
    const trackingId = trackingMatch[0];
    const row = db
      .prepare('SELECT * FROM citizen_grievances WHERE tracking_id = ?')
      .get(trackingId) as Record<string, unknown> | undefined;

    if (!row) {
      const notFoundText =
        params.language === 'hi'
          ? `डेटाबेस में ट्रैकिंग आईडी ${trackingId} से संबंधित कोई शिकायत नहीं मिली। कृपया आईडी पुनः जांचें।`
          : `No live complaint record was found in the database for Tracking ID ${trackingId}. Please verify the ID and try again.`;
      return {
        replyText: notFoundText,
        detectedLanguage: params.language,
        stage: 'tracking_lookup',
        draft: nextDraft,
        missingFields: computeMissingFields(nextDraft),
        readyForConfirmation: false,
        piiRedactedCount: pii.redactionCount,
        redactedUserMessage: redactedMessage,
        rootCauseInsight: null,
        trackedGrievance: null,
        requiresAuthForTracking: false,
        modelName: 'sqlite-status-lookup',
        guardrailPassed: true,
      };
    }

    const status = String(row.status);
    const district = String(row.district);
    const dept = String(row.department);
    const updated = new Date(String(row.updated_at)).toLocaleDateString();
    const replyText =
      params.language === 'hi'
        ? `शिकायत ${trackingId} (${district} · ${dept}) की वर्तमान स्थिति "${status}" है। अंतिम अपडेट: ${updated}।`
        : `Complaint ${trackingId} (${district} · ${dept}) is currently "${status}". Last updated on ${updated}.`;

    return {
      replyText,
      detectedLanguage: params.language,
      stage: 'tracking_lookup',
      draft: nextDraft,
      missingFields: computeMissingFields(nextDraft),
      readyForConfirmation: false,
      piiRedactedCount: pii.redactionCount,
      redactedUserMessage: redactedMessage,
      rootCauseInsight: null,
      trackedGrievance: {
        trackingId,
        status,
        district,
        department: dept,
        category: String(row.category),
        updatedAt: String(row.updated_at),
      },
      requiresAuthForTracking: false,
      modelName: 'sqlite-status-lookup',
      guardrailPassed: true,
    };
  }

  // Deterministic pre-extraction helpers
  const detectedDist = extractDistrictFromText(redactedMessage);
  if (detectedDist && !nextDraft.district) {
    nextDraft.district = detectedDist;
  }
  const detectedDuration = extractDurationFromText(redactedMessage);
  if (detectedDuration && !nextDraft.durationText) {
    nextDraft.durationText = detectedDuration;
  }

  // Try Gemini 4 Hydrogen for structured extraction + natural multilingual follow-up
  try {
    const ai = getGeminiClient();
    const modelName = 'gemini-4-hydrogen';

    const sanitizedDraftForLlm = {
      title: nextDraft.title ?? '',
      description: nextDraft.description ?? '',
      department: nextDraft.department ?? '',
      category: nextDraft.category ?? '',
      district: nextDraft.district ?? '',
      locationDetails: nextDraft.locationDetails ?? '',
      durationText: nextDraft.durationText ?? '',
      urgency: nextDraft.urgency ?? '',
      hasCitizenName: Boolean(nextDraft.citizenName),
      hasMobileNumber: Boolean(nextDraft.mobileNumber),
      hasGps: typeof nextDraft.geoLat === 'number',
      hasPhoto: Boolean(nextDraft.attachmentName),
    };

    const recentHistory = params.history
      .slice(-8)
      .map((h) => `${h.role.toUpperCase()}: ${redactGrievancePii(h.text).redactedText}`)
      .join('\n');

    const prompt = [
      `Preferred UI Language: ${params.language}`,
      `Current Sanitized Draft: ${JSON.stringify(sanitizedDraftForLlm)}`,
      recentHistory ? `Recent Conversation:\n${recentHistory}` : '',
      `Latest De-identified Citizen Message: ${redactedMessage}`,
      '',
      `Allowed 14 Departments: ${MP_DEPARTMENTS.join(', ')}`,
      `Valid 55 MP Districts sample (must be valid MP district if set): ${MP_55_DISTRICTS.map((d) => d.nameEn).join(', ')}`,
    ]
      .filter(Boolean)
      .join('\n');

    const response = await ai.models.generateContent({
      model: modelName,
      contents: prompt,
      config: {
        systemInstruction: [
          'You are "Grievance Mitra AI", the multilingual civic assistant for SamadhanLens 181 (Madhya Pradesh Public Grievance System).',
          'Support Hindi (Devanagari), English, and Hinglish naturally. Reply in the citizen preferred language (or match their language).',
          'Your job is to extract structured complaint details from natural conversation and politely ask for ONLY missing required fields: district (one of 55 MP districts), locationDetails (ward/block/landmark), description (problem details), durationText (how long the issue persisted), citizenName, and mobileNumber.',
          'STRICT FACTUAL GUARDRAILS:',
          '1. NEVER invent complaint details, locations, durations, government rules, or complaint status.',
          '2. NEVER ask for Aadhaar, bank account, or unnecessary private data.',
          '3. NEVER recommend disciplinary or punitive action against officers or citizens.',
          '4. Keep replyText concise (2-3 sentences), clear, and voice-friendly (easy to listen to via Text-to-Speech).',
          '5. Do NOT overwrite already-collected draft fields with empty strings; only fill or refine fields evidenced by the user message.',
        ].join('\n'),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            replyText: { type: Type.STRING },
            detectedLanguage: { type: Type.STRING, enum: ['hi', 'en', 'hinglish'] },
            extractedTitle: { type: Type.STRING },
            extractedDescription: { type: Type.STRING },
            extractedDepartment: { type: Type.STRING },
            extractedCategory: { type: Type.STRING },
            extractedDistrict: { type: Type.STRING },
            extractedLocationDetails: { type: Type.STRING },
            extractedDurationText: { type: Type.STRING },
            extractedUrgency: { type: Type.STRING, enum: ['low', 'medium', 'high', 'critical'] },
          },
          required: ['replyText', 'detectedLanguage'],
        },
      },
    });

    const rawJson = (response.text ?? '').trim();
    if (!rawJson) throw new Error('Empty Gemini response');
    const parsed = JSON.parse(rawJson) as {
      replyText: string;
      detectedLanguage: 'hi' | 'en' | 'hinglish';
      extractedTitle?: string;
      extractedDescription?: string;
      extractedDepartment?: string;
      extractedCategory?: string;
      extractedDistrict?: string;
      extractedLocationDetails?: string;
      extractedDurationText?: string;
      extractedUrgency?: 'low' | 'medium' | 'high' | 'critical';
    };

    if (parsed.extractedTitle?.trim()) nextDraft.title = parsed.extractedTitle.trim().slice(0, 140);
    if (parsed.extractedDescription?.trim() && parsed.extractedDescription.trim().length >= 12) {
      nextDraft.description = redactGrievancePii(parsed.extractedDescription.trim()).redactedText;
    } else if (!nextDraft.description && redactedMessage.length >= 12 && !extractedMobile) {
      nextDraft.description = redactedMessage;
    }
    if (parsed.extractedDepartment?.trim()) {
      nextDraft.department = normalizeDepartment(parsed.extractedDepartment.trim());
    }
    if (parsed.extractedCategory?.trim()) {
      nextDraft.category = parsed.extractedCategory.trim().slice(0, 100);
    }
    if (parsed.extractedDistrict?.trim() && isValidMpDistrict(parsed.extractedDistrict.trim())) {
      nextDraft.district = parsed.extractedDistrict.trim();
    }
    if (parsed.extractedLocationDetails?.trim() && parsed.extractedLocationDetails.trim().length >= 3) {
      nextDraft.locationDetails = parsed.extractedLocationDetails.trim().slice(0, 180);
    }
    if (parsed.extractedDurationText?.trim()) {
      nextDraft.durationText = parsed.extractedDurationText.trim().slice(0, 80);
    }
    if (parsed.extractedUrgency) {
      nextDraft.urgency = parsed.extractedUrgency;
    }

    if (nextDraft.description && (!nextDraft.department || !nextDraft.category)) {
      const det = deterministicClassifyGrievance({
        redactedText: nextDraft.description,
        district: nextDraft.district,
        preferredDepartment: nextDraft.department,
      });
      nextDraft.department = nextDraft.department || det.department;
      nextDraft.category = nextDraft.category || det.category;
      nextDraft.urgency = nextDraft.urgency || det.urgency;
    }

    const missingFields = computeMissingFields(nextDraft);
    const readyForConfirmation = missingFields.length === 0;
    const rootCauseInsight =
      nextDraft.district && nextDraft.description
        ? analyzeRootCauseForCitizenGrievance({
            redactedDescription: nextDraft.description,
            district: nextDraft.district,
            department: nextDraft.department,
            geoLat: nextDraft.geoLat,
            geoLng: nextDraft.geoLng,
          })
        : null;

    const guardrail = validateNoAdverseActionText(parsed.replyText);
    const safeReply = guardrail.passed
      ? parsed.replyText.trim()
      : buildFallbackAssistantReply({
          language: params.language,
          draft: nextDraft,
          missingFields,
          rootCauseInsight,
        });

    return {
      replyText: safeReply,
      detectedLanguage: parsed.detectedLanguage || params.language,
      stage: readyForConfirmation ? 'ready_for_confirmation' : 'collecting',
      draft: nextDraft,
      missingFields,
      readyForConfirmation,
      piiRedactedCount: pii.redactionCount,
      redactedUserMessage: redactedMessage,
      rootCauseInsight,
      trackedGrievance: null,
      requiresAuthForTracking: false,
      modelName,
      guardrailPassed: guardrail.passed,
    };
  } catch {
    // Deterministic fallback when GEMINI_API_KEY is unset (e.g. offline CI/tests)
    const strippedContact = redactedMessage
      .replace(/\b(?:my name is|name\s*[:\-]|i am)\s+\[REDACTED_NAME\]/gi, '')
      .replace(/(?:मेरा नाम|नाम\s*[:\-])\s*\[REDACTED_NAME\]\s*है?/gu, '')
      .replace(/\b(?:mobile|phone|contact|मोबाइल|नंबर)\s*[:\-]?\s*\[REDACTED_PHONE\]/gi, '')
      .replace(/\[REDACTED_PHONE\]|\[REDACTED_NAME\]/g, '')
      .trim();

    if (!nextDraft.description && strippedContact.length >= 12) {
      nextDraft.description = redactedMessage;
    }

    if (
      !nextDraft.locationDetails &&
      /\b(ward|block|gram|village|road|sector|mohalla|colony|near|वार्ड|ब्लॉक|ग्राम|मोहल्ला|रोड|पास)\b/i.test(
        redactedMessage,
      )
    ) {
      const locMatch = redactedMessage.match(
        /\b((?:ward|block|gram|village|sector|mohalla|colony|near)[^.;\n]{2,90})/i,
      );
      nextDraft.locationDetails = (locMatch ? locMatch[1] : strippedContact).trim().slice(0, 180);
    }

    if (nextDraft.description) {
      const det = deterministicClassifyGrievance({
        redactedText: nextDraft.description,
        district: nextDraft.district,
        preferredDepartment: nextDraft.department,
      });
      nextDraft.department = nextDraft.department || det.department;
      nextDraft.category = nextDraft.category || det.category;
      nextDraft.urgency = nextDraft.urgency || det.urgency;
      if (!nextDraft.title) {
        nextDraft.title = `${det.category}${nextDraft.district ? ` — ${nextDraft.district}` : ''}`;
      }
    }

    const missingFields = computeMissingFields(nextDraft);
    const readyForConfirmation = missingFields.length === 0;
    const rootCauseInsight =
      nextDraft.district && nextDraft.description
        ? analyzeRootCauseForCitizenGrievance({
            redactedDescription: nextDraft.description,
            district: nextDraft.district,
            department: nextDraft.department,
            geoLat: nextDraft.geoLat,
            geoLng: nextDraft.geoLng,
          })
        : null;

    return {
      replyText: buildFallbackAssistantReply({
        language: params.language,
        draft: nextDraft,
        missingFields,
        rootCauseInsight,
      }),
      detectedLanguage: params.language,
      stage: readyForConfirmation ? 'ready_for_confirmation' : 'collecting',
      draft: nextDraft,
      missingFields,
      readyForConfirmation,
      piiRedactedCount: pii.redactionCount,
      redactedUserMessage: redactedMessage,
      rootCauseInsight,
      trackedGrievance: null,
      requiresAuthForTracking: false,
      modelName: 'advisory-taxonomy-fallback',
      guardrailPassed: true,
    };
  }
}

export async function transcribePublicVoiceWithGemini(params: {
  audioBase64: string;
  mimeType: string;
  language: 'hi' | 'en' | 'hinglish';
}): Promise<{ redactedTranscript: string; redactionCount: number; modelName: string }> {
  const ai = getGeminiClient();
  const modelName = 'gemini-3.5-transcribe';

  const langHint =
    params.language === 'hi'
      ? 'Hindi (Devanagari)'
      : params.language === 'hinglish'
        ? 'mixed Hindi/English (Hinglish)'
        : 'English or Indian English';

  const response = await ai.models.generateContent({
    model: modelName,
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: params.mimeType,
            data: params.audioBase64,
          },
        },
        {
          text: `Transcribe this consented Madhya Pradesh CM Helpline 181 citizen voice complaint accurately in ${langHint} without adding any commentary.`,
        },
      ],
    },
  });

  const transcript = (response.text ?? '').trim();
  if (!transcript) {
    throw new Error('Voice transcription produced empty text.');
  }

  const piiResult = redactGrievancePii(transcript);
  return {
    redactedTranscript: piiResult.redactedText,
    redactionCount: piiResult.redactionCount,
    modelName,
  };
}

export async function synthesizeSpeechWithGemini(params: {
  text: string;
  language: 'hi' | 'en' | 'hinglish';
}): Promise<{ audioBase64: string; mimeType: string; modelName: string }> {
  const ai = getGeminiClient();
  const modelName = 'gemini-3.8-flash-lite-tts';
  const voiceName = params.language === 'hi' ? 'Kore' : 'Zephyr';

  const response = await ai.models.generateContent({
    model: modelName,
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: params.text.slice(0, 1200),
            speechMetadata: {
              style:
                params.language === 'hi'
                  ? 'Clear, empathetic Hindi civic helpline assistant'
                  : 'Clear, helpful Indian English civic helpline assistant',
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('Gemini TTS returned no audio data.');
  }

  return {
    audioBase64: base64Audio,
    mimeType: 'audio/wav',
    modelName,
  };
}


