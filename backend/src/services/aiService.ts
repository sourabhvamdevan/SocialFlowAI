import { config } from '../config';
import { Platform, Tone } from '../types';

export interface GenerateContentInput {
  businessName: string;
  businessDetails: string;
  topic: string;
  targetAudience: string;
  tone: Tone;
  platforms: Platform[];
}

export interface GeneratedContent {
  caption: string;
  hashtags: string[];
  cta: string;
  aiProvider: string;
}

function buildPrompt(input: GenerateContentInput): string {
  return `You are a social media copywriter. Create a social media post based ONLY on the verified business details provided below. Do NOT invent discounts, awards, guarantees, or statistics not present in the business details.

Business Name: ${input.businessName}
Verified Business Details: ${input.businessDetails}
Topic: ${input.topic}
Target Audience: ${input.targetAudience}
Preferred Tone: ${input.tone}
Platforms: ${input.platforms.join(', ')}

Respond with valid JSON ONLY using this exact schema:
{
  "caption": "2-4 engaging sentences grounded strictly in the verified business details",
  "hashtags": ["#Tag1", "#Tag2", "#Tag3", "#Tag4", "#Tag5"],
  "cta": "One clear call-to-action sentence"
}`;
}

function parseJsonResponse(raw: string): { caption: string; hashtags: string[]; cta: string } | null {
  try {
    const cleaned = raw.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
    const parsed = JSON.parse(cleaned);
    if (
      typeof parsed.caption === 'string' &&
      Array.isArray(parsed.hashtags) &&
      typeof parsed.cta === 'string'
    ) {
      return {
        caption: parsed.caption.trim(),
        hashtags: parsed.hashtags
          .map((h: unknown) => String(h).trim())
          .filter(Boolean)
          .map((h: string) => (h.startsWith('#') ? h : `#${h}`)),
        cta: parsed.cta.trim(),
      };
    }
  } catch {
    // Fall through to null
  }
  return null;
}

async function callGemini(prompt: string): Promise<GeneratedContent | null> {
  if (!config.geminiApiKey) return null;
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
      config.geminiApiKey
    )}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.7, responseMimeType: 'application/json' },
      }),
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    const parsed = text ? parseJsonResponse(text) : null;
    return parsed ? { ...parsed, aiProvider: 'Google Gemini (gemini-2.0-flash)' } : null;
  } catch {
    return null;
  }
}

async function callOpenAI(prompt: string): Promise<GeneratedContent | null> {
  if (!config.openaiApiKey) return null;
  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.openaiApiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.7,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: 'Return valid JSON only.' },
          { role: 'user', content: prompt },
        ],
      }),
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    const parsed = text ? parseJsonResponse(text) : null;
    return parsed ? { ...parsed, aiProvider: 'OpenAI (gpt-4o-mini)' } : null;
  } catch {
    return null;
  }
}

function generateLocalFallback(input: GenerateContentInput): GeneratedContent {
  const toneOpeners: Record<Tone, string> = {
    Professional: `At ${input.businessName}, we are focused on delivering real value around ${input.topic}.`,
    Friendly: `Hey ${input.targetAudience}! We are excited to share our latest update on ${input.topic} from ${input.businessName}.`,
    Witty: `Good news for ${input.targetAudience}: ${input.businessName} just made ${input.topic} a whole lot easier to enjoy.`,
    Bold: `Ready to level up ${input.topic}? ${input.businessName} is built specifically for ${input.targetAudience}.`,
    Inspirational: `Every great step forward starts with intention. At ${input.businessName}, ${input.topic} is all about supporting ${input.targetAudience}.`,
  };

  const detailSnippet =
    input.businessDetails.length > 180
      ? `${input.businessDetails.slice(0, 177).trim()}...`
      : input.businessDetails.trim();

  const caption = `${toneOpeners[input.tone]} ${detailSnippet} Designed with ${input.targetAudience} in mind, ready for your ${input.platforms
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join(' & ')} feed.`;

  const slug = (str: string) =>
    str
      .replace(/[^a-zA-Z0-9\s]/g, '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
      .join('');

  const hashtags = Array.from(
    new Set([
      `#${slug(input.businessName) || 'BrandUpdate'}`,
      `#${slug(input.topic) || 'SocialPost'}`,
      `#${input.tone}Vibes`,
      '#SmallBusiness',
      ...input.platforms.map((p) => (p === 'instagram' ? '#InstagramMarketing' : '#FacebookCommunity')),
    ])
  ).slice(0, 5);

  const ctaByTone: Record<Tone, string> = {
    Professional: `Visit ${input.businessName} today to learn more and get started.`,
    Friendly: `Drop a comment below or tap our link in bio to check it out!`,
    Witty: `Tap the link and see what the buzz is about—your future self will thank you.`,
    Bold: `Don't wait—explore ${input.businessName} now and take the next step.`,
    Inspirational: `Start your journey with ${input.businessName} today—click the link to explore.`,
  };

  return {
    caption,
    hashtags,
    cta: ctaByTone[input.tone],
    aiProvider: 'Built-in Template AI (Set GEMINI_API_KEY or OPENAI_API_KEY for live LLM)',
  };
}

export async function generateSocialContent(input: GenerateContentInput): Promise<GeneratedContent> {
  const prompt = buildPrompt(input);

  const geminiResult = await callGemini(prompt);
  if (geminiResult) return geminiResult;

  const openaiResult = await callOpenAI(prompt);
  if (openaiResult) return openaiResult;

  return generateLocalFallback(input);
}
