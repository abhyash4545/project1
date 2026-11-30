import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { db } from './db.ts';
import {
  DEPARTMENT_AUTHORITY_MAP,
  deterministicClassifyGrievance,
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

