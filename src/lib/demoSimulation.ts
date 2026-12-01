import type { NlpAnalysisResponse, SessionUser } from '../types';

export const DEMO_GUEST_USER: SessionUser = {
  id: 'DEMO-GUEST',
  email: 'demo-guest@sandbox.samadhanlens.local',
  name: 'Guest Reviewer (Demo Mode)',
  role: 'analyst',
  department: 'PHE Sandbox · Sample Data Only',
  district: null,
};

const PHONE_REGEX = /(?:\+91[\s-]?)?(?<!\d)[6-9]\d{4}[\s-]?\d{5}(?!\d)/g;
const AADHAAR_REGEX = /(?<!\d)\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)/g;
const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const EN_NAME_REGEX =
  /\b(?:my name is|name\s*[:\-]|complainant\s*[:\-]|s\/o|w\/o|d\/o)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})/gi;
const HI_NAME_REGEX =
  /(?:मेरा नाम|नाम\s*[:\-]|प्रार्थी\s*[:\-]|शिकायतकर्ता\s*[:\-])\s*([^\s,।|\n]+(?:\s+[^\s,।|\n]+){0,2})/g;

export function redactDemoPii(rawText: string): {
  redactedText: string;
  redactionCount: number;
  redactedTypes: string[];
} {
  let text = rawText.trim();
  let count = 0;
  const types = new Set<string>();

  text = text.replace(PHONE_REGEX, () => {
    count += 1;
    types.add('phone');
    return '[REDACTED_PHONE]';
  });
  text = text.replace(AADHAAR_REGEX, () => {
    count += 1;
    types.add('id_number');
    return '[REDACTED_ID]';
  });
  text = text.replace(EMAIL_REGEX, () => {
    count += 1;
    types.add('email');
    return '[REDACTED_EMAIL]';
  });
  text = text.replace(EN_NAME_REGEX, (match, part: string) => {
    count += 1;
    types.add('person_name');
    return match.replace(part, '[REDACTED_NAME]');
  });
  text = text.replace(HI_NAME_REGEX, (match, part: string) => {
    count += 1;
    types.add('person_name');
    return match.replace(part, '[REDACTED_NAME]');
  });

  return { redactedText: text, redactionCount: count, redactedTypes: Array.from(types) };
}

export function runDemoGrievanceAnalysis(params: {
  rawText: string;
  district: string;
  block: string;
  reopenCount: number;
}): NlpAnalysisResponse {
  const pii = redactDemoPii(params.rawText);
  const lower = pii.redactedText.toLowerCase();
  const hasDevanagari = /[\u0900-\u097F]/.test(pii.redactedText);
  const hasLatin = /[a-zA-Z]{3,}/.test(pii.redactedText);
  const languageDetected: 'hi' | 'en' | 'mixed' =
    hasDevanagari && hasLatin ? 'mixed' : hasDevanagari ? 'hi' : 'en';

  let matchedClusterId = 'RC-PHE-001';
  let category = 'Handpump Repair';
  let subcategory = 'Cylinder/Washer Failure';
  let flag: NlpAnalysisResponse['analysis']['resolutionQualityFlag'] = 'chronic_asset_failure';
  let sop =
    'Mandate full cylinder-and-riser extraction checklist with photo-verified washer replacement before closing repeat tickets.';
  let summaryEn =
    'Simulated Demo Analysis: Pattern matches recurring mechanical cylinder/washer wear in India Mark II handpump units requiring sub-surface extraction.';
  let summaryHi =
    'डेमो सिमुलेशन विश्लेषण: यह शिकायत बार-बार होने वाली हैंडपंप सिलेंडर/वॉशर खराबी पैटर्न से मेल खाती है जिसके लिए पूर्ण राइजर जांच आवश्यक है।';

  if (lower.includes('voltage') || lower.includes('motor') || lower.includes('मोटर') || lower.includes('वोल्टेज')) {
    matchedClusterId = 'RC-PHE-003';
    category = 'Motor & Power Supply';
    subcategory = 'Transformer Voltage Drop';
    flag = 'cross_dept_dependency';
    sop =
      'Tag joint PHE–Power Discom weekly review desk and verify phase-failure auto-cut starter calibration before ticket closure.';
    summaryEn =
      'Simulated Demo Analysis: Voltage instability / single-phasing burnout indicates cross-department PHE–Power Discom coordination dependency.';
    summaryHi =
      'डेमो सिमुलेशन विश्लेषण: कम वोल्टेज और मोटर जलने का यह मामला पीएचई एवं विद्युत विभाग के संयुक्त समन्वय से जुड़ा है।';
  } else if (
    lower.includes('pressure') ||
    lower.includes('nal jal') ||
    lower.includes('नल जल') ||
    lower.includes('नल-जल') ||
    lower.includes('valve') ||
    lower.includes('टंकी') ||
    lower.includes('वाल्व')
  ) {
    matchedClusterId = 'RC-PHE-002';
    category = 'Nal Jal Pipeline';
    subcategory = 'Tail-End Zero Pressure';
    flag = 'chronic_asset_failure';
    sop =
      'Inspect mid-line gate valve chambers for tampering, deploy lockable valve covers, and monitor tail-end pressure gauges.';
    summaryEn =
      'Simulated Demo Analysis: Tail-end zero-pressure report aligns with mid-line gate-valve tampering and bypass bleeding along Nal Jal feeders.';
    summaryHi =
      'डेमो सिमुलेशन विश्लेषण: अंतिम छोर पर कम दबाव की यह समस्या बीच के गेट-वाल्व खुले रहने और अनधिकृत बायपास से जुड़ी है।';
  } else if (lower.includes('dirty') || lower.includes('turbid') || lower.includes('गंदा') || lower.includes('बदबू') || lower.includes('chlorin')) {
    matchedClusterId = 'RC-PHE-004';
    category = 'Water Quality & Chlorination';
    subcategory = 'Post-Rain Turbidity';
    flag = 'normal';
    sop =
      'Perform immediate OT residual chlorine field check at overhead tank standposts and record bleaching-powder dosage.';
    summaryEn =
      'Simulated Demo Analysis: Turbidity and odor indicators map to post-rainfall chlorination schedule lapse requiring OT field testing.';
    summaryHi =
      'डेमो सिमुलेशन विश्लेषण: मटमैले व बदबूदार पानी की शिकायत साप्ताहिक क्लोरीन जांच और ओएचटी सफाई से जुड़ी है।';
  } else if (lower.includes('बिना') || lower.includes('closed') || lower.includes('reopen') || params.reopenCount >= 2) {
    matchedClusterId = 'RC-PHE-005';
    category = 'Closure Verification';
    subcategory = 'Unverified Field Closure';
    flag = 'premature_closure_risk';
    sop =
      'Require habitation standpost restoration confirmation and citizen callback verification prior to final ticket closure.';
    summaryEn =
      'Simulated Demo Analysis: Multiple reopens / unverified closure claim signals premature ticket closure risk requiring restoration proof.';
    summaryHi =
      'डेमो सिमुलेशन विश्लेषण: बिना भौतिक सत्यापन के शिकायत बंद होने से बार-बार पुनः खुलने का जोखिम दिख रहा है।';
  }

  return {
    redactedText: pii.redactedText,
    piiRedactedCount: pii.redactionCount,
    redactedTypes: pii.redactedTypes,
    duplicateMatch: {
      isRepeatLocation: true,
      nearDuplicateCount: 2,
      highestSimilarity: 0.44,
      duplicateGroupId: `DEMO-${params.district.slice(0, 3).toUpperCase()}-${params.block.slice(0, 3).toUpperCase()}`,
      matchedGrievanceIds: ['SAMPLE-181-01', 'SAMPLE-181-02'],
    },
    analysis: {
      languageDetected,
      category,
      subcategory,
      bilingualSummaryEn: summaryEn,
      bilingualSummaryHi: summaryHi,
      matchedClusterId,
      proposedRootCause: `${category} systemic pattern detected in ${params.block} (${params.district})`,
      resolutionQualityFlag: flag,
      evidenceSignals: [
        `Client-side Demo PII Scrubber masked ${pii.redactionCount} sensitive token(s)`,
        `Matched sample pattern in ${params.district} / ${params.block} (reopens=${params.reopenCount})`,
        'Demo Mode Sandbox — no database write or live Gemini API call executed',
      ],
      advisorySop: sop,
      guardrailNote:
        'DEMO MODE SIMULATION: Advisory-only sample output. Sign in as a verified pilot officer for live Gemini AI analysis and database persistence.',
    },
    modelName: 'demo-sandbox-simulator',
    guardrailPassed: true,
    savedGrievanceId: null,
  };
}
