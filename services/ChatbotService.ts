import { ADDRESS, CERTIFICATIONS, COMPANY_NAME, DIVISIONS } from '../constants';
import { INITIAL_CONTENT } from './ContentService';

export interface ChatbotHistoryItem {
  sender: 'user' | 'bot';
  text: string;
}

export interface ChatbotRequest {
  userMessage: string;
  history: ChatbotHistoryItem[];
  content?: typeof INITIAL_CONTENT;
}

const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'] as const;
const MAX_HISTORY_MESSAGES = 6;
const REQUEST_TIMEOUT_MS = 12000;
const FALLBACK_MODEL_STATUSES = new Set([404, 429, 503]);

/**
 * Generates a concise local response from site data when Gemini is busy or offline.
 */
function buildLocalFallbackReply(
  userMessage: string,
  content: typeof INITIAL_CONTENT = INITIAL_CONTENT
): string {
  const q = userMessage.toLowerCase();
  const contact = content.contactInfo || INITIAL_CONTENT.contactInfo;
  const products = content.products || [];
  const certs = (content.quality?.certifications?.length ? content.quality.certifications : CERTIFICATIONS)
    .filter((c) => c.status === 'active')
    .map((c) => c.name);

  if (/(vendor|supplier|rfq|quotation|register|procurement)/.test(q)) {
    return 'You can apply as a new supplier at /vendor/register, or access existing RFQ invitations and submit quotations at /vendor/rfqs.';
  }

  if (/(certif|quality|gmp|fssai|iso|halal|factory|facility|audit)/.test(q)) {
    return `Our Siddipet facility (${contact.address || ADDRESS}) operates under QMS with active certifications including ${certs.slice(0, 6).join(', ')}. Explore details at /quality and /certificates.`;
  }

  if (/(immun|wellness|supplement|capsule|tablet)/.test(q)) {
    const matches = products
      .filter((p) => /nutra|ganocelium|reishi|spirulina|cordyceps|tulasi|giloy|amalaki/i.test(`${p.name} ${p.category} ${p.description}`))
      .slice(0, 5)
      .map((p) => p.name);
    const listText = matches.length ? ` Popular wellness & immunity supplements include ${matches.join(', ')}.` : '';
    return `DXN India manufactures a wide range of Nutraceuticals and Ayurveda wellness supplements.${listText} Browse them at /nutra-products and /products/.`;
  }

  if (/(ganoderma|lingzhi|reishi|ganocelium|mushroom)/.test(q)) {
    return 'Ganoderma lucidum (Lingzhi) is DXN’s signature bioactive mushroom used across our Nutraceuticals (Reishi Gano, Ganocelium) and Coffee divisions (Lingzhi Coffee). Explore Ganoderma-based products at /products/ and /nutra-products.';
  }

  if (/(job|career|hiring|vacancy|opening|apply)/.test(q)) {
    const sampleRoles = (content.jobs || []).slice(0, 4).map((j) => j.role).join(', ');
    return `We currently list ${(content.jobs || []).length} openings at our Siddipet plant${sampleRoles ? ` (including ${sampleRoles})` : ''}. View and apply at /careers.`;
  }

  if (/(contact|address|location|phone|email|visit|hours)/.test(q)) {
    return `DXN Manufacturing (India) Pvt. Ltd. is at ${contact.address || ADDRESS}. Reach us at ${contact.email} or ${contact.phone} (${contact.hours}, ${contact.workDays}), or via /contact.`;
  }

  const tokens = q.split(/\s+/).filter((t) => t.length > 2);
  const matchedProducts = tokens.length
    ? products.filter((p) => {
        const hay = `${p.name} ${p.category} ${p.description}`.toLowerCase();
        return tokens.some((t) => hay.includes(t));
      })
    : [];

  if (matchedProducts.length > 0) {
    const top = matchedProducts.slice(0, 5).map((p) => `${p.name} (${p.category})`).join(', ');
    return `Matching DXN products: ${top}. Explore the full catalog at /products/ or /nutra-products.`;
  }

  return `${COMPANY_NAME} operates 6 manufacturing divisions (Nutraceuticals, Coffee, Cosmetics, Kombucha, Wet Food, and Agro) at Siddipet. Explore /products/, /divisions, /quality, /vendor/register, or reach us at /contact.`;
}

async function fetchGeminiWithTimeout(
  endpoint: string,
  apiKey: string,
  payload: unknown
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    return await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Builds a compact, grounded knowledge summary from live site content
 * so Gemini can answer visitor and vendor questions accurately.
 */
export function buildSiteContext(content: typeof INITIAL_CONTENT = INITIAL_CONTENT): string {
  const divisions = (content.divisions?.length ? content.divisions : DIVISIONS)
    .map((d) => `- ${d.name}: ${d.description} (Categories: ${d.categories.join(', ')})`)
    .join('\n');

  const certifications = (content.quality?.certifications?.length ? content.quality.certifications : CERTIFICATIONS)
    .filter((c) => c.status === 'active')
    .map((c) => `${c.name}${c.certificateNumber ? ` (${c.certificateNumber})` : ''}`)
    .join(', ');

  const productsByCategory = (content.products || []).reduce<Record<string, string[]>>((acc, p) => {
    const category = p.category || 'Other';
    if (!acc[category]) acc[category] = [];
    acc[category].push(`${p.name} [${p.status}]`);
    return acc;
  }, {});

  const productsSummary = Object.entries(productsByCategory)
    .map(([cat, names]) => `- ${cat}: ${names.join(', ')}`)
    .join('\n');

  const jobsSummary = (content.jobs || [])
    .map((j) => `${j.role} (${j.dept}, ${j.loc}, ${j.exp})`)
    .join('; ');

  const contact = content.contactInfo || INITIAL_CONTENT.contactInfo;

  return [
    `Company: ${COMPANY_NAME}`,
    `Facility Address: ${contact.address || ADDRESS}`,
    `Contact: Email ${contact.email}, Phone ${contact.phone}, Hours ${contact.hours} (${contact.workDays})`,
    '',
    'Manufacturing Divisions:',
    divisions,
    '',
    `Active Certifications: ${certifications}`,
    '',
    'Products Catalog:',
    productsSummary,
    '',
    `Current Job Openings: ${jobsSummary || 'Check /careers for current openings.'}`,
    '',
    'Key Website Routes (suggest exact paths when helpful):',
    '- Home: /',
    '- About & Team: /about, /team',
    '- Manufacturing Divisions: /divisions',
    '- Products Catalog: /products/ and Nutraceuticals: /nutra-products',
    '- Quality & Certificates: /quality, /certificates',
    '- Sustainability & Roadmap: /future',
    '- Careers: /careers',
    '- Contact & Factory Visit: /contact',
    '- Vendor Registration: /vendor/register',
    '- Vendor RFQ & Quotation Portal: /vendor/rfqs',
  ].join('\n');
}

/**
 * Sends a user message and recent chat history to Gemini with timeout, retry, and local fallback.
 */
export async function askChatbot({
  userMessage,
  history,
  content = INITIAL_CONTENT,
}: ChatbotRequest): Promise<string> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim();
  if (!apiKey) {
    console.warn('VITE_GEMINI_API_KEY is missing; using local site fallback.');
    return buildLocalFallbackReply(userMessage, content);
  }

  const systemPrompt = [
    `You are the official AI assistant for ${COMPANY_NAME}.`,
    'Answer concisely (2-4 sentences or short bullet points) in a helpful, professional tone.',
    'Reply in the same language the user writes in.',
    'Use ONLY the verified DXN Manufacturing India context below. Do not invent prices, unpublished certifications, order statuses, or medical claims.',
    'When a user asks about becoming a supplier/vendor, direct them to /vendor/register (and /vendor/rfqs for existing RFQs).',
    `If something is outside the provided data, clearly say so and suggest contacting ${content.contactInfo?.email || 'info@dxn2u.com'} or visiting /contact.`,
    '',
    '--- SITE CONTEXT ---',
    buildSiteContext(content),
  ].join('\n');

  const recentHistory = history
    .slice(-MAX_HISTORY_MESSAGES)
    .filter((m) => m.text.trim().length > 0)
    .map((m) => ({
      role: m.sender === 'user' ? 'user' : 'model',
      parts: [{ text: m.text }],
    }));

  const payload = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [...recentHistory, { role: 'user', parts: [{ text: userMessage }] }],
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: 400,
    },
  };

  for (const model of GEMINI_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    try {
      const response = await fetchGeminiWithTimeout(endpoint, apiKey, payload);

      if (response.ok) {
        const data = await response.json();
        const reply = data?.candidates?.[0]?.content?.parts
          ?.map((part: { text?: string }) => part.text || '')
          .join('')
          .trim();

        if (reply) return reply;
        continue;
      }

      const errorDetail = await response.text().catch(() => '');
      console.warn(`Gemini model ${model} returned ${response.status}: ${errorDetail}`);

      if (!FALLBACK_MODEL_STATUSES.has(response.status)) {
        break;
      }
    } catch (err) {
      console.warn(`Gemini model ${model} request failed or timed out.`, err);
    }
  }

  return buildLocalFallbackReply(userMessage, content);
}
