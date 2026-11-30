export interface PiiRedactionResult {
  redactedText: string;
  redactionCount: number;
  redactedTypes: string[];
}

export interface GuardrailCheckResult {
  passed: boolean;
  reason?: string;
}

const PHONE_REGEX = /(?:\+91[\s-]?)?(?<!\d)[6-9]\d{4}[\s-]?\d{5}(?!\d)/g;
const AADHAAR_REGEX = /(?<!\d)\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)/g;
const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const EN_NAME_REGEX = /\b(?:my name is|name\s*[:\-]|complainant\s*[:\-]|s\/o|w\/o|d\/o)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})/gi;
const HI_NAME_REGEX = /(?:मेरा नाम|नाम\s*[:\-]|प्रार्थी\s*[:\-]|शिकायतकर्ता\s*[:\-])\s*([^\s,।|\n]+(?:\s+[^\s,।|\n]+){0,2})/g;

export function redactGrievancePii(rawText: string): PiiRedactionResult {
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

  text = text.replace(EN_NAME_REGEX, (match, namePart: string) => {
    count += 1;
    types.add('person_name');
    return match.replace(namePart, '[REDACTED_NAME]');
  });

  text = text.replace(HI_NAME_REGEX, (match, namePart: string) => {
    count += 1;
    types.add('person_name');
    return match.replace(namePart, '[REDACTED_NAME]');
  });

  return {
    redactedText: text,
    redactionCount: count,
    redactedTypes: Array.from(types),
  };
}

const PROHIBITED_ADVERSE_PATTERNS = [
  /\bsuspend\s+(?:the\s+)?officer\b/i,
  /\bterminate\s+(?:the\s+)?(?:officer|engineer|staff)\b/i,
  /\bdeduct\s+salary\b/i,
  /\bdisciplinary\s+action\s+against\b/i,
  /\bblacklist\s+(?:the\s+)?(?:complainant|citizen|caller)\b/i,
  /\bpenalize\s+(?:the\s+)?(?:complainant|citizen|officer)\b/i,
  /\bblock\s+(?:this\s+)?citizen\b/i,
  /\bcharge\s*sheet\b/i,
];

export function validateNoAdverseActionText(text: string): GuardrailCheckResult {
  for (const pattern of PROHIBITED_ADVERSE_PATTERNS) {
    if (pattern.test(text)) {
      return {
        passed: false,
        reason: `Blocked prohibited adverse-action recommendation matching policy rule: ${pattern.source}`,
      };
    }
  }
  return { passed: true };
}
