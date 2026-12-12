import { ClaimValidationResult, ClaimWarning } from '../types';

interface ClaimRule {
  regex: RegExp;
  severity: 'high' | 'medium';
  reason: string;
  suggestion: string;
}

const UNSUPPORTED_PATTERNS: ClaimRule[] = [
  {
    regex: /\b(#1|number\s*one|world'?s\s+best|best\s+in\s+the\s+world|industry[- ]leading)\b/gi,
    severity: 'high',
    reason: 'Superlative ranking claim is not stated in verified business details.',
    suggestion: 'Replace with a grounded benefit or add verified proof to business details.',
  },
  {
    regex: /\b(100%|guaranteed|risk[- ]free|money[- ]back\s+guarantee|never\s+fails?)\b/gi,
    severity: 'high',
    reason: 'Absolute guarantee claim must be explicitly supported by business details.',
    suggestion: 'Soften the wording or document the exact guarantee terms in business details.',
  },
  {
    regex: /\b(clinically\s+proven|scientifically\s+proven|fda\s+approved|doctor\s+recommended|award[- ]winning)\b/gi,
    severity: 'high',
    reason: 'Certification, clinical, or award claim requires explicit evidence in business details.',
    suggestion: 'Remove the certification/award claim unless it appears in verified business details.',
  },
  {
    regex: /\b(free\s+forever|lifetime\s+free|unlimited\s+free)\b/gi,
    severity: 'medium',
    reason: 'Pricing/free-tier promise is not verified in business details.',
    suggestion: 'State the exact verified offer instead of an open-ended free promise.',
  },
  {
    regex: /\b\d{1,3}%\s*(off|discount|faster|better|more|savings?)\b/gi,
    severity: 'high',
    reason: 'Specific percentage claim does not appear in verified business details.',
    suggestion: 'Only use discount or performance numbers explicitly listed in business details.',
  },
];

export function validateBusinessClaims(
  caption: string,
  cta: string,
  businessDetails: string
): ClaimValidationResult {
  const combinedText = `${caption} ${cta}`;
  const normalizedFacts = businessDetails.toLowerCase();
  const warnings: ClaimWarning[] = [];
  const seenPhrases = new Set<string>();

  for (const rule of UNSUPPORTED_PATTERNS) {
    const matches = combinedText.match(rule.regex);
    if (!matches) continue;

    for (const rawMatch of matches) {
      const normalizedMatch = rawMatch.toLowerCase().trim();
      if (seenPhrases.has(normalizedMatch)) continue;

      // Supported if the exact phrase or number is present in businessDetails
      if (!normalizedFacts.includes(normalizedMatch)) {
        seenPhrases.add(normalizedMatch);
        warnings.push({
          phrase: rawMatch.trim(),
          severity: rule.severity,
          reason: rule.reason,
          suggestion: rule.suggestion,
        });
      }
    }
  }

  return {
    isValid: warnings.length === 0,
    warnings,
    checkedAt: new Date().toISOString(),
  };
}

export function sanitizeUnsupportedClaims(
  caption: string,
  cta: string,
  businessDetails: string
): { caption: string; cta: string; validation: ClaimValidationResult } {
  const validation = validateBusinessClaims(caption, cta, businessDetails);
  let cleanCaption = caption;
  let cleanCta = cta;

  const replacements: Array<[RegExp, string]> = [
    [/\b(#1|number\s*one|world'?s\s+best|best\s+in\s+the\s+world|industry[- ]leading)\b/gi, 'trusted'],
    [/\b(100%|guaranteed|risk[- ]free|money[- ]back\s+guarantee|never\s+fails?)\b/gi, 'reliable'],
    [/\b(clinically\s+proven|scientifically\s+proven|fda\s+approved|doctor\s+recommended|award[- ]winning)\b/gi, 'carefully crafted'],
    [/\b(free\s+forever|lifetime\s+free|unlimited\s+free)\b/gi, 'accessible'],
    [/\b\d{1,3}%\s*(off|discount|faster|better|more|savings?)\b/gi, 'great value'],
  ];

  const normalizedFacts = businessDetails.toLowerCase();
  for (const [regex, replacement] of replacements) {
    cleanCaption = cleanCaption.replace(regex, (m) =>
      normalizedFacts.includes(m.toLowerCase().trim()) ? m : replacement
    );
    cleanCta = cleanCta.replace(regex, (m) =>
      normalizedFacts.includes(m.toLowerCase().trim()) ? m : replacement
    );
  }

  return {
    caption: cleanCaption.replace(/\s{2,}/g, ' ').trim(),
    cta: cleanCta.replace(/\s{2,}/g, ' ').trim(),
    validation: validateBusinessClaims(cleanCaption, cleanCta, businessDetails),
  };
}
