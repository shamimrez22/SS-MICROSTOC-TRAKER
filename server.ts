import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { checkContentCompliance, filterCompliantKeywords } from './src/utils/contentGuard.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_MODELS = ['gemini-helium', 'gemini-3.5-flash-lite'] as const;
type AllowedModel = (typeof ALLOWED_MODELS)[number];

const SYSTEM_CONTENT_POLICY = `
PERMANENT GLOBAL CONTENT POLICY (STRICT, ZERO EXCEPTIONS):
The contributor NEVER creates or sells designs featuring:
1. Humans, people, faces, portraits, models, hands, feet, body parts, silhouettes, crowds, athletes, characters, or celebrities.
2. Animals, pets, dogs, cats, birds, wildlife, farm animals, fish, marine life, insects, butterflies, bees, reptiles, or animal characters.
3. Idols, statues, figurines, busts, or deity sculptures.

ALWAYS recommend commercial stock subjects ONLY from:
abstract backgrounds, gradients, textures, product photography, flat lays, isolated objects, white-background objects, office/business objects, technology/electronics, food & beverages, architecture, interiors, empty landscapes, botanical plants & flowers, holiday decorations, seasonal ornaments, typography frames, geometric vectors, seamless patterns, icon sets, infographics, 3D objects, medical equipment, industrial objects, packaging mockups, and sports equipment/empty venues (NO players/crowds).

CRITICAL DATA INTEGRITY RULE:
You do NOT have access to private Adobe Stock, Shutterstock, Freepik, or Vecteezy sales databases or keyword search volumes.
Never fabricate download counts, sales counts, revenue, exact search volumes, or marketplace rankings.
Label insights accurately as AI Research Suggestions or Public Trend Signals.
`;

// Shared server-side Gemini client helper
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// In-memory session telemetry for API Settings (no sensitive keys stored)
interface UsageLogEntry {
  id: string;
  timestamp: string;
  endpoint: string;
  model: string;
  durationMs: number;
  status: 'success' | 'error';
  message: string;
}

const usageStats = {
  totalRequests: 0,
  successfulRequests: 0,
  failedRequests: 0,
  lastLatencyMs: 0,
  lastModel: 'gemini-helium' as AllowedModel,
  lastError: null as string | null,
  logs: [] as UsageLogEntry[],
};

function recordUsage(entry: Omit<UsageLogEntry, 'id' | 'timestamp'>) {
  usageStats.totalRequests += 1;
  usageStats.lastLatencyMs = entry.durationMs;
  usageStats.lastModel = (ALLOWED_MODELS.includes(entry.model as AllowedModel)
    ? entry.model
    : 'gemini-helium') as AllowedModel;
  if (entry.status === 'success') {
    usageStats.successfulRequests += 1;
  } else {
    usageStats.failedRequests += 1;
    usageStats.lastError = entry.message;
  }
  usageStats.logs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (usageStats.logs.length > 25) usageStats.logs.pop();
}

// Lightweight per-IP rate limiter for AI endpoints (30 req/min)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimitAI(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return next();
  }
  if (bucket.count >= 30) {
    return res.status(429).json({
      error: 'Rate limit reached (30 requests per minute). Please wait briefly and try again.',
    });
  }
  bucket.count += 1;
  return next();
}

// Helper for structured JSON calls with single retry on transient 5xx/429
async function callGeminiJSON<T>(opts: {
  endpoint: string;
  model: AllowedModel;
  systemInstruction: string;
  input: string;
  schema: Record<string, unknown>;
}): Promise<{ data: T; model: AllowedModel; durationMs: number }> {
  const ai = getGeminiClient();
  if (!ai) {
    const err = new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
    recordUsage({
      endpoint: opts.endpoint,
      model: opts.model,
      durationMs: 0,
      status: 'error',
      message: err.message,
    });
    throw err;
  }

  const started = Date.now();
  let lastErr: unknown;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: opts.model,
        input: opts.input,
        system_instruction: `${SYSTEM_CONTENT_POLICY}\n\n${opts.systemInstruction}`,
        generation_config: {
          thinking_level: opts.model === 'gemini-helium' ? 'low' : 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: opts.schema,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error('Model returned an empty structured response.');
      }

      const parsed = JSON.parse(rawText) as T;
      const durationMs = Date.now() - started;
      recordUsage({
        endpoint: opts.endpoint,
        model: opts.model,
        durationMs,
        status: 'success',
        message: 'OK',
      });
      return { data: parsed, model: opts.model, durationMs };
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('503') || msg.includes('500') || msg.includes('overloaded');
      if (attempt === 0 && isTransient) {
        await new Promise((r) => setTimeout(r, 900));
        continue;
      }
      break;
    }
  }

  const durationMs = Date.now() - started;
  const errMsg = lastErr instanceof Error ? lastErr.message : String(lastErr);
  recordUsage({
    endpoint: opts.endpoint,
    model: opts.model,
    durationMs,
    status: 'error',
    message: errMsg.slice(0, 220),
  });
  throw lastErr;
}

function resolveModel(raw?: unknown): AllowedModel {
  if (typeof raw === 'string' && (ALLOWED_MODELS as readonly string[]).includes(raw)) {
    return raw as AllowedModel;
  }
  return 'gemini-helium';
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('GEMINI_API_KEY is not configured')) {
    return { status: 503, message: 'Live AI research is unavailable because GEMINI_API_KEY is not set. Add it in Settings > Secrets to enable Gemini intelligence.' };
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('401') || msg.includes('403') || msg.includes('PERMISSION_DENIED')) {
    return { status: 403, message: 'Gemini API authorization failed. Please verify the API key configured in Settings > Secrets.' };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return { status: 429, message: 'Gemini API rate or quota limit reached. Try again shortly or switch to a lighter model.' };
  }
  return { status: 500, message: `Gemini request failed: ${msg.slice(0, 240)}` };
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// --- Health & Status Routes ---
app.get('/api/health', (_req, res) => {
  const configured = Boolean(process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY');
  const adobeConfigured = Boolean(process.env.ADOBE_STOCK_API_KEY?.trim() && process.env.ADOBE_STOCK_API_KEY.trim() !== 'MY_ADOBE_STOCK_API_KEY');
  const pixabayConfigured = Boolean(process.env.PIXABAY_API_KEY?.trim() && process.env.PIXABAY_API_KEY.trim() !== 'MY_PIXABAY_API_KEY');
  const apifyConfigured = Boolean(process.env.APIFY_API_TOKEN?.trim() && process.env.APIFY_API_TOKEN.trim() !== 'MY_APIFY_API_TOKEN');
  res.json({
    ok: true,
    geminiConfigured: configured,
    adobeConfigured,
    pixabayConfigured,
    apifyConfigured,
    liveApisReady: {
      holidays: true,
      keywords: true,
      openverse: true,
    },
    availableModels: ALLOWED_MODELS,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/gemini/status', (_req, res) => {
  const configured = Boolean(process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY');
  res.json({
    configured,
    availableModels: [
      { id: 'gemini-helium', label: 'Gemini Helium', description: 'Balanced reasoning and fast structured research' },
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite', description: 'Ultra-low latency for keyword & SEO bursts' },
    ],
    usage: usageStats,
  });
});

// --- Test Connection ---
app.post('/api/gemini/test', rateLimitAI, async (req, res) => {
  const model = resolveModel(req.body?.model);
  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      connected: false,
      error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
    });
  }
  const started = Date.now();
  try {
    const interaction = await ai.interactions.create({
      model,
      input: 'Reply with exactly: "MICROSTOCK_INTELLIGENCE_READY"',
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });
    const durationMs = Date.now() - started;
    recordUsage({
      endpoint: '/api/gemini/test',
      model,
      durationMs,
      status: 'success',
      message: 'Connection verified',
    });
    res.json({
      connected: true,
      model,
      durationMs,
      responsePreview: (interaction.output_text ?? '').trim().slice(0, 80),
    });
  } catch (err) {
    const durationMs = Date.now() - started;
    const mapped = mapGeminiError(err);
    recordUsage({
      endpoint: '/api/gemini/test',
      model,
      durationMs,
      status: 'error',
      message: mapped.message,
    });
    res.status(mapped.status).json({ connected: false, error: mapped.message });
  }
});

// --- Daily AI Briefing ---
const briefingSchema = z.object({
  model: z.string().optional(),
  todayISO: z.string().max(20),
  upcomingEvents: z.array(z.object({
    name: z.string().max(120),
    date: z.string().max(20),
    daysRemaining: z.number(),
    opportunityScore: z.number(),
    countries: z.array(z.string()).max(10),
  })).max(12),
  countries: z.array(z.string()).max(15),
  dailyCapacity: z.object({
    image: z.number().min(0).max(50),
    vector: z.number().min(0).max(50),
    illustration: z.number().min(0).max(50),
  }),
  salesSummary: z.string().max(600).optional(),
  pendingTaskCount: z.number().min(0).max(500).optional(),
});

app.post('/api/gemini/daily-briefing', rateLimitAI, async (req, res) => {
  const parsed = briefingSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid briefing request payload.' });

  try {
    const model = resolveModel(parsed.data.model);
    const { data, durationMs } = await callGeminiJSON<{
      headline: string;
      rationale: string;
      imagePriority: { title: string; event: string; marketplace: string; why: string; keywords: string[] };
      vectorPriority: { title: string; event: string; marketplace: string; why: string; keywords: string[] };
      illustrationPriority: { title: string; event: string; marketplace: string; why: string; keywords: string[] };
      watchOutNotes: string[];
    }>({
      endpoint: '/api/gemini/daily-briefing',
      model,
      systemInstruction: 'You are a senior microstock market research analyst preparing a morning production briefing for a commercial contributor.',
      input: JSON.stringify(parsed.data),
      schema: {
        type: 'object',
        properties: {
          headline: { type: 'string' },
          rationale: { type: 'string' },
          imagePriority: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              event: { type: 'string' },
              marketplace: { type: 'string' },
              why: { type: 'string' },
              keywords: { type: 'array', items: { type: 'string' } },
            },
            required: ['title', 'event', 'marketplace', 'why', 'keywords'],
          },
          vectorPriority: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              event: { type: 'string' },
              marketplace: { type: 'string' },
              why: { type: 'string' },
              keywords: { type: 'array', items: { type: 'string' } },
            },
            required: ['title', 'event', 'marketplace', 'why', 'keywords'],
          },
          illustrationPriority: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              event: { type: 'string' },
              marketplace: { type: 'string' },
              why: { type: 'string' },
              keywords: { type: 'array', items: { type: 'string' } },
            },
            required: ['title', 'event', 'marketplace', 'why', 'keywords'],
          },
          watchOutNotes: { type: 'array', items: { type: 'string' } },
        },
        required: ['headline', 'rationale', 'imagePriority', 'vectorPriority', 'illustrationPriority', 'watchOutNotes'],
      },
    });

    const filtered: string[] = [];
    const sanitizePriority = (p: { title: string; event: string; marketplace: string; why: string; keywords: string[] }) => {
      const kw = filterCompliantKeywords(p.keywords || []);
      kw.rejected.forEach((r) => filtered.push(r.keyword));
      const check = checkContentCompliance(`${p.title} ${p.why}`);
      return {
        ...p,
        title: check.compliant ? p.title : `Commercial Object & Background Concept for ${p.event}`,
        keywords: kw.accepted.slice(0, 8),
      };
    };

    res.json({
      briefing: {
        ...data,
        imagePriority: sanitizePriority(data.imagePriority),
        vectorPriority: sanitizePriority(data.vectorPriority),
        illustrationPriority: sanitizePriority(data.illustrationPriority),
      },
      filteredTerms: filtered,
      evidenceLabel: 'AI Research Suggestion — verify dates and marketplace trends independently.',
      model,
      durationMs,
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// --- Smart Event Discovery ---
const discoverSchema = z.object({
  model: z.string().optional(),
  mode: z.enum(['new', 'niche', 'upcoming', 'commercial', 'country']),
  country: z.string().max(80).optional(),
  month: z.string().max(24).optional(),
  existingEventNames: z.array(z.string()).max(80).optional(),
  year: z.number().min(2025).max(2032).optional(),
});

app.post('/api/gemini/discover-events', rateLimitAI, async (req, res) => {
  const parsed = discoverSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid discovery request.' });

  try {
    const model = resolveModel(parsed.data.model);
    const { data, durationMs } = await callGeminiJSON<{
      events: Array<{
        name: string;
        description: string;
        date: string;
        countries: string[];
        region: string;
        category: string;
        commercialRelevance: number;
        buyerIntent: number;
        competitionSafety: number;
        designDifferentiation: number;
        demandEvidence: string;
        competitionNote: string;
        recommendationReason: string;
        marketplaces: string[];
        sourceName: string;
        imageConcepts: string[];
        vectorConcepts: string[];
        illustrationConcepts: string[];
        imageKeywords: string[];
        vectorKeywords: string[];
        illustrationKeywords: string[];
      }>;
    }>({
      endpoint: '/api/gemini/discover-events',
      model,
      systemInstruction:
        'Discover 4 real, verifiable international/commercial/niche observances or seasonal events suitable for microstock contributors. Do NOT invent fictional events. Exclude any existing event names provided. For dates, use accurate YYYY-MM-DD dates for the requested year. Every concept and keyword MUST be strictly object/botanical/architecture/abstract/food/decor ONLY (zero humans, zero animals, zero idols).',
      input: JSON.stringify(parsed.data),
      schema: {
        type: 'object',
        properties: {
          events: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                description: { type: 'string' },
                date: { type: 'string' },
                countries: { type: 'array', items: { type: 'string' } },
                region: { type: 'string' },
                category: { type: 'string' },
                commercialRelevance: { type: 'integer' },
                buyerIntent: { type: 'integer' },
                competitionSafety: { type: 'integer' },
                designDifferentiation: { type: 'integer' },
                demandEvidence: { type: 'string' },
                competitionNote: { type: 'string' },
                recommendationReason: { type: 'string' },
                marketplaces: { type: 'array', items: { type: 'string' } },
                sourceName: { type: 'string' },
                imageConcepts: { type: 'array', items: { type: 'string' } },
                vectorConcepts: { type: 'array', items: { type: 'string' } },
                illustrationConcepts: { type: 'array', items: { type: 'string' } },
                imageKeywords: { type: 'array', items: { type: 'string' } },
                vectorKeywords: { type: 'array', items: { type: 'string' } },
                illustrationKeywords: { type: 'array', items: { type: 'string' } },
              },
              required: [
                'name', 'description', 'date', 'countries', 'region', 'category',
                'commercialRelevance', 'buyerIntent', 'competitionSafety', 'designDifferentiation',
                'demandEvidence', 'competitionNote', 'recommendationReason', 'marketplaces',
                'sourceName', 'imageConcepts', 'vectorConcepts', 'illustrationConcepts',
                'imageKeywords', 'vectorKeywords', 'illustrationKeywords',
              ],
            },
          },
        },
        required: ['events'],
      },
    });

    const filteredCount = { concepts: 0, keywords: 0 };
    const cleanEvents = (data.events || []).map((ev) => {
      const imgKw = filterCompliantKeywords(ev.imageKeywords || []);
      const vecKw = filterCompliantKeywords(ev.vectorKeywords || []);
      const illKw = filterCompliantKeywords(ev.illustrationKeywords || []);
      filteredCount.keywords += imgKw.rejected.length + vecKw.rejected.length + illKw.rejected.length;

      const filterLines = (arr: string[]) =>
        arr.filter((line) => {
          const ok = checkContentCompliance(line).compliant;
          if (!ok) filteredCount.concepts += 1;
          return ok;
        });

      return {
        ...ev,
        imageConcepts: filterLines(ev.imageConcepts || []).slice(0, 4),
        vectorConcepts: filterLines(ev.vectorConcepts || []).slice(0, 4),
        illustrationConcepts: filterLines(ev.illustrationConcepts || []).slice(0, 4),
        imageKeywords: imgKw.accepted.slice(0, 10),
        vectorKeywords: vecKw.accepted.slice(0, 10),
        illustrationKeywords: illKw.accepted.slice(0, 10),
      };
    });

    res.json({
      events: cleanEvents,
      filteredCount,
      evidenceLabel: 'AI Suggestion — Verify official date before locking production.',
      model,
      durationMs,
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// --- Market Intelligence ---
const marketSchema = z.object({
  model: z.string().optional(),
  topic: z.string().min(2).max(160),
  assetType: z.enum(['image', 'vector', 'illustration']),
  country: z.string().max(80).default('Global'),
});

app.post('/api/gemini/research-market', rateLimitAI, async (req, res) => {
  const parsed = marketSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid market research request.' });

  const topicCheck = checkContentCompliance(parsed.data.topic);
  if (!topicCheck.compliant) {
    return res.status(422).json({
      error: topicCheck.reason,
      suggestion: topicCheck.replacementSuggestion,
      violationType: topicCheck.violationType,
    });
  }

  try {
    const model = resolveModel(parsed.data.model);
    const { data, durationMs } = await callGeminiJSON<{
      summary: string;
      buyerUseCases: string[];
      trendIndicators: string[];
      searchPhrases: string[];
      demandEvidence: string;
      competitionIndicators: string;
      underservedAngles: string[];
      differentiationIdeas: string[];
      recommendedMarketplaces: string[];
      confidence: 'Medium' | 'Low' | 'Insufficient Data';
    }>({
      endpoint: '/api/gemini/research-market',
      model,
      systemInstruction:
        'Provide structured commercial microstock market research specifically for the requested asset type (image, vector, or illustration). Clearly state that exact marketplace sales volumes and private rankings are not directly accessible.',
      input: JSON.stringify(parsed.data),
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          buyerUseCases: { type: 'array', items: { type: 'string' } },
          trendIndicators: { type: 'array', items: { type: 'string' } },
          searchPhrases: { type: 'array', items: { type: 'string' } },
          demandEvidence: { type: 'string' },
          competitionIndicators: { type: 'string' },
          underservedAngles: { type: 'array', items: { type: 'string' } },
          differentiationIdeas: { type: 'array', items: { type: 'string' } },
          recommendedMarketplaces: { type: 'array', items: { type: 'string' } },
          confidence: { type: 'string', enum: ['Medium', 'Low', 'Insufficient Data'] },
        },
        required: [
          'summary', 'buyerUseCases', 'trendIndicators', 'searchPhrases',
          'demandEvidence', 'competitionIndicators', 'underservedAngles',
          'differentiationIdeas', 'recommendedMarketplaces', 'confidence',
        ],
      },
    });

    const kw = filterCompliantKeywords(data.searchPhrases || []);
    res.json({
      research: {
        ...data,
        searchPhrases: kw.accepted,
        underservedAngles: (data.underservedAngles || []).filter((u) => checkContentCompliance(u).compliant),
        differentiationIdeas: (data.differentiationIdeas || []).filter((u) => checkContentCompliance(u).compliant),
      },
      rejectedKeywords: kw.rejected.map((r) => r.keyword),
      evidenceLabel: 'AI Research Suggestion — live marketplace sales data is unavailable.',
      model,
      durationMs,
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// --- Buyer Keyword Intelligence ---
const keywordsSchema = z.object({
  model: z.string().optional(),
  eventOrTopic: z.string().min(2).max(160),
  assetType: z.enum(['image', 'vector', 'illustration']),
  marketplace: z.string().max(40).default('All'),
  country: z.string().max(80).default('Global'),
});

app.post('/api/gemini/keywords', rateLimitAI, async (req, res) => {
  const parsed = keywordsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid keyword request.' });

  const topicCheck = checkContentCompliance(parsed.data.eventOrTopic);
  if (!topicCheck.compliant) {
    return res.status(422).json({
      error: topicCheck.reason,
      suggestion: topicCheck.replacementSuggestion,
    });
  }

  try {
    const model = resolveModel(parsed.data.model);
    const { data, durationMs } = await callGeminiJSON<{
      keywords: Array<{
        phrase: string;
        group: string;
        searchIntent: 'Commercial' | 'Transactional' | 'Informational' | 'Editorial';
        relevanceScore: number;
      }>;
    }>({
      endpoint: '/api/gemini/keywords',
      model,
      systemInstruction:
        'Generate 18 high-relevance commercial microstock buyer keywords grouped into Primary, Long-Tail, Commercial Buyer, Seasonal, Style, Background, Niche, and Design-Specific (plus Photography/Vector/Illustration matching assetType). Never invent search volume numbers. Zero humans, animals, or idols.',
      input: JSON.stringify(parsed.data),
      schema: {
        type: 'object',
        properties: {
          keywords: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                phrase: { type: 'string' },
                group: { type: 'string' },
                searchIntent: { type: 'string', enum: ['Commercial', 'Transactional', 'Informational', 'Editorial'] },
                relevanceScore: { type: 'integer' },
              },
              required: ['phrase', 'group', 'searchIntent', 'relevanceScore'],
            },
          },
        },
        required: ['keywords'],
      },
    });

    const rejected: string[] = [];
    const clean = (data.keywords || []).filter((item) => {
      const check = checkContentCompliance(item.phrase);
      if (!check.compliant) {
        rejected.push(item.phrase);
        return false;
      }
      return true;
    });

    res.json({
      keywords: clean,
      rejectedKeywords: rejected,
      evidenceLabel: 'Unverified Keyword Idea — AI research suggestion (no live search volume API connected).',
      model,
      durationMs,
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// --- AI Design Idea Generator ---
const ideaSchema = z.object({
  model: z.string().optional(),
  eventName: z.string().max(120).default('Evergreen Commercial'),
  country: z.string().max(80).default('Global'),
  assetType: z.enum(['image', 'vector', 'illustration']),
  category: z.string().max(100),
  style: z.string().max(100),
  colorPalette: z.string().max(100),
  backgroundType: z.string().max(100),
  commercialUseCase: z.string().max(160),
  marketplace: z.string().max(40),
  count: z.number().min(1).max(6).default(3),
});

app.post('/api/gemini/ideas', rateLimitAI, async (req, res) => {
  const parsed = ideaSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid idea generator input.' });

  const combinedInput = `${parsed.data.eventName} ${parsed.data.category} ${parsed.data.style} ${parsed.data.commercialUseCase}`;
  const check = checkContentCompliance(combinedInput);
  if (!check.compliant) {
    return res.status(422).json({
      error: check.reason,
      suggestion: check.replacementSuggestion,
    });
  }

  try {
    const model = resolveModel(parsed.data.model);
    const { data, durationMs } = await callGeminiJSON<{
      ideas: Array<{
        title: string;
        visualDescription: string;
        composition: string;
        colorPalette: string[];
        backgroundSuggestion: string;
        style: string;
        buyerUseCase: string;
        targetMarketplace: string;
        primaryKeywords: string[];
        longTailKeywords: string[];
        seoTitle: string;
        suggestedDescription: string;
        priority: 'High' | 'Medium' | 'Low';
        generationPrompt: string;
      }>;
    }>({
      endpoint: '/api/gemini/ideas',
      model,
      systemInstruction:
        'Generate distinct, commercially viable microstock design concepts with zero trademarks, brand logos, celebrities, copyrighted characters, humans, animals, or idol/statue subjects.',
      input: JSON.stringify(parsed.data),
      schema: {
        type: 'object',
        properties: {
          ideas: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                visualDescription: { type: 'string' },
                composition: { type: 'string' },
                colorPalette: { type: 'array', items: { type: 'string' } },
                backgroundSuggestion: { type: 'string' },
                style: { type: 'string' },
                buyerUseCase: { type: 'string' },
                targetMarketplace: { type: 'string' },
                primaryKeywords: { type: 'array', items: { type: 'string' } },
                longTailKeywords: { type: 'array', items: { type: 'string' } },
                seoTitle: { type: 'string' },
                suggestedDescription: { type: 'string' },
                priority: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                generationPrompt: { type: 'string' },
              },
              required: [
                'title', 'visualDescription', 'composition', 'colorPalette',
                'backgroundSuggestion', 'style', 'buyerUseCase', 'targetMarketplace',
                'primaryKeywords', 'longTailKeywords', 'seoTitle', 'suggestedDescription',
                'priority', 'generationPrompt',
              ],
            },
          },
        },
        required: ['ideas'],
      },
    });

    const rejectedItems: string[] = [];
    const safeIdeas = (data.ideas || []).filter((idea) => {
      const compliance = checkContentCompliance(`${idea.title} ${idea.visualDescription} ${idea.seoTitle}`);
      if (!compliance.compliant) {
        rejectedItems.push(`${idea.title} (${compliance.matchedTerms.join(', ')})`);
        return false;
      }
      return true;
    }).map((idea) => ({
      ...idea,
      primaryKeywords: filterCompliantKeywords(idea.primaryKeywords || []).accepted,
      longTailKeywords: filterCompliantKeywords(idea.longTailKeywords || []).accepted,
    }));

    res.json({
      ideas: safeIdeas,
      rejectedItems,
      model,
      durationMs,
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// --- Marketplace SEO Generator ---
const seoSchema = z.object({
  model: z.string().optional(),
  marketplace: z.enum(['Adobe Stock', 'Shutterstock', 'Freepik', 'Vecteezy']),
  assetType: z.enum(['image', 'vector', 'illustration']),
  concept: z.string().min(4).max(400),
  buyerIntent: z.string().max(160).default('Commercial advertising & editorial design'),
  language: z.string().max(40).default('English'),
});

app.post('/api/gemini/seo', rateLimitAI, async (req, res) => {
  const parsed = seoSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid SEO generator input.' });

  const check = checkContentCompliance(parsed.data.concept);
  if (!check.compliant) {
    return res.status(422).json({
      error: check.reason,
      suggestion: check.replacementSuggestion,
    });
  }

  try {
    const model = resolveModel(parsed.data.model);
    const { data, durationMs } = await callGeminiJSON<{
      title: string;
      description: string;
      keywords: string[];
      longTailKeywords: string[];
      relatedPhrases: string[];
      commercialKeywords: string[];
      complianceNote: string;
    }>({
      endpoint: '/api/gemini/seo',
      model,
      systemInstruction:
        'Generate accurate, marketplace-compliant microstock metadata for the specified marketplace (Adobe Stock: crisp title <=70 chars, 25-35 ordered keywords; Shutterstock: descriptive title <=200 chars, clean tags; Freepik/Vecteezy: concise commercial title & style tags). Avoid keyword stuffing, trademarks, brand names, humans, animals, or idols.',
      input: JSON.stringify(parsed.data),
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          keywords: { type: 'array', items: { type: 'string' } },
          longTailKeywords: { type: 'array', items: { type: 'string' } },
          relatedPhrases: { type: 'array', items: { type: 'string' } },
          commercialKeywords: { type: 'array', items: { type: 'string' } },
          complianceNote: { type: 'string' },
        },
        required: ['title', 'description', 'keywords', 'longTailKeywords', 'relatedPhrases', 'commercialKeywords', 'complianceNote'],
      },
    });

    const kw = filterCompliantKeywords(data.keywords || []);
    const lt = filterCompliantKeywords(data.longTailKeywords || []);
    const rel = filterCompliantKeywords(data.relatedPhrases || []);
    const com = filterCompliantKeywords(data.commercialKeywords || []);

    res.json({
      seo: {
        ...data,
        keywords: kw.accepted,
        longTailKeywords: lt.accepted,
        relatedPhrases: rel.accepted,
        commercialKeywords: com.accepted,
      },
      rejectedKeywords: [...kw.rejected, ...lt.rejected, ...rel.rejected, ...com.rejected].map((r) => r.keyword),
      model,
      durationMs,
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// --- Adobe Stock Contributor Tracker Proxy ---
const adobeTrackerRateBuckets = new Map<string, { count: number; resetAt: number }>();

function mapAdobeMediaType(mediaTypeId?: number, assetTypeHint?: string): 'image' | 'vector' | 'illustration' {
  if (mediaTypeId === 3) return 'vector';
  if (mediaTypeId === 2) return 'illustration';
  if (mediaTypeId === 1) return 'image';
  if (assetTypeHint === 'vector' || assetTypeHint === 'illustration') return assetTypeHint;
  return 'image';
}

function buildAdobePortfolioLinks(creatorId: string) {
  const base = `https://stock.adobe.com/contributor/${creatorId}`;
  return {
    allTopSelling: `${base}?order=nb_downloads`,
    newestUploads: `${base}?order=creation`,
    photosTop: `${base}?order=nb_downloads&filters%5Bcontent_type%3Aphoto%5D=1`,
    vectorsTop: `${base}?order=nb_downloads&filters%5Bcontent_type%3Azip_vector%5D=1`,
    illustrationsTop: `${base}?order=nb_downloads&filters%5Bcontent_type%3Aillustration%5D=1`,
  };
}

interface NormalizedAdobeAsset {
  id: string;
  title: string;
  thumbnailUrl: string;
  assetUrl: string;
  assetType: 'image' | 'vector' | 'illustration';
  downloads: number | null;
  views?: number | null;
  uploadDate: string | null;
  category: string;
  creatorName: string;
  keywords?: string[];
  isAiGenerated?: boolean | null;
  rank: number;
}

const apifyContributorCache = new Map<string, { ts: number; data: unknown }>();

app.get('/api/adobe/contributor', async (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const bucket = adobeTrackerRateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    adobeTrackerRateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
  } else if (bucket.count >= 25) {
    return res.status(429).json({
      error: 'Too many tracker requests. Please wait a minute and try again.',
    });
  } else {
    bucket.count += 1;
  }

  const rawId = String(req.query.id ?? '').trim();
  const extracted = rawId.match(/contributor\/(\d{3,15})/i)?.[1] ?? rawId;
  if (!/^\d{3,15}$/.test(extracted)) {
    return res.status(400).json({
      error: 'Invalid Adobe Stock Contributor ID. Paste a numeric ID (e.g. 206123456) or contributor profile URL.',
    });
  }

  const order = req.query.order === 'creation' ? 'creation' : 'nb_downloads';
  const assetType = ['image', 'vector', 'illustration'].includes(String(req.query.assetType))
    ? (String(req.query.assetType) as 'image' | 'vector' | 'illustration')
    : 'all';
  const limitRaw = Number(req.query.limit ?? 24);
  const limit = Number.isFinite(limitRaw) ? Math.min(40, Math.max(6, Math.round(limitRaw))) : 24;
  const links = buildAdobePortfolioLinks(extracted);

  const apiKey = process.env.ADOBE_STOCK_API_KEY?.trim();
  const hasOfficialKey = Boolean(apiKey && apiKey !== 'MY_ADOBE_STOCK_API_KEY');
  const productHeader = process.env.ADOBE_STOCK_PRODUCT?.trim() || 'MicrostockIntelligence/1.0';
  const apifyToken = process.env.APIFY_API_TOKEN?.trim();
  const hasApifyToken = Boolean(apifyToken && apifyToken !== 'MY_APIFY_API_TOKEN');

  // 0) Live Apify integration (automly/adobe-stock-analyzer) — bypasses Adobe DataDome CAPTCHA!
  if (hasApifyToken && apifyToken && !hasOfficialKey) {
    const cacheKey = `${extracted}:${order}:${assetType}:${limit}`;
    const cached = apifyContributorCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 10 * 60 * 1000) {
      return res.json(cached.data);
    }

    try {
      const actorInput = {
        contributors: [extracted],
        maxItems: limit,
        sortBy: order === 'creation' ? 'newest' : 'downloads',
        contentType:
          assetType === 'image'
            ? 'photos'
            : assetType === 'vector'
              ? 'vectors'
              : assetType === 'illustration'
                ? 'illustrations'
                : 'all',
      };

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 95_000);
      const apifyUrl = 'https://api.apify.com/v2/acts/automly~adobe-stock-analyzer/run-sync-get-dataset-items?timeout=90&memory=512';
      const apifyRes = await fetch(apifyUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apifyToken}`,
        },
        body: JSON.stringify(actorInput),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!apifyRes.ok) {
        const errText = await apifyRes.text().catch(() => '');
        return res.status(apifyRes.status === 401 || apifyRes.status === 403 ? 403 : 502).json({
          contributorId: extracted,
          source: 'unavailable',
          apiConfigured: true,
          apifyConfigured: true,
          nbResults: 0,
          creatorName: '',
          filteredOutCount: 0,
          assets: [],
          links,
          notice: `Apify returned HTTP ${apifyRes.status}. Check APIFY_API_TOKEN and Apify free credit balance in Settings > Secrets.${errText ? ` (${errText.slice(0, 140)})` : ''}`,
        });
      }

      const rawRows = (await apifyRes.json()) as unknown;
      const rows = Array.isArray(rawRows) ? rawRows : [];
      let filteredOutCount = 0;
      let totalFromSummary = 0;
      const assets: Array<NormalizedAdobeAsset & { views?: number | null }> = [];

      for (const raw of rows) {
        if (!raw || typeof raw !== 'object') continue;
        const r = raw as Record<string, unknown>;
        const recType = String(r.recordType ?? r.record_type ?? r.rowType ?? '').toLowerCase();
        if (recType === 'summary' || r.isSummary === true || r.totalAssets !== undefined && r.id === undefined && r.assetId === undefined) {
          const sr = Number(r.totalResults ?? r.nbResults ?? r.totalAssets ?? r.resultsCount ?? 0);
          if (Number.isFinite(sr) && sr > totalFromSummary) totalFromSummary = sr;
          continue;
        }

        const rawIdVal = r.id ?? r.assetId ?? r.asset_id ?? r.contentId ?? r.content_id ?? '';
        const idStr = String(rawIdVal).trim();
        if (!idStr || idStr === 'undefined') continue;

        const title = String(r.title ?? r.name ?? `Adobe Stock Asset #${idStr}`).trim();
        if (!checkContentCompliance(title).compliant) {
          filteredOutCount += 1;
          continue;
        }

        const thumbCandidate =
          r.thumbnailUrl ?? r.thumbnail_url ?? r.thumbnail ?? r.previewUrl ?? r.preview_url ?? r.thumbUrl ?? '';
        const safeThumb =
          typeof thumbCandidate === 'string' && thumbCandidate.startsWith('https://') ? thumbCandidate : '';

        const urlCandidate =
          r.assetUrl ?? r.asset_url ?? r.url ?? r.detailsUrl ?? r.details_url ?? r.link ?? r.pageUrl ?? '';
        const safeUrl =
          typeof urlCandidate === 'string' && urlCandidate.startsWith('https://')
            ? urlCandidate
            : `https://stock.adobe.com/images/asset/${idStr}`;

        const dlCandidate = r.downloads ?? r.downloadCount ?? r.download_count ?? r.nb_downloads ?? r.nbDownloads;
        const dlNum = typeof dlCandidate === 'number' ? dlCandidate : typeof dlCandidate === 'string' && /^\d+$/.test(dlCandidate.trim()) ? Number(dlCandidate.trim()) : null;
        const viewsCandidate = r.views ?? r.viewCount ?? r.view_count ?? r.nb_views;
        const viewsNum = typeof viewsCandidate === 'number' ? viewsCandidate : typeof viewsCandidate === 'string' && /^\d+$/.test(viewsCandidate.trim()) ? Number(viewsCandidate.trim()) : null;

        const dateCandidate =
          r.uploadDate ?? r.upload_date ?? r.creationDate ?? r.creation_date ?? r.createdAt ?? r.created_at ?? r.date ?? '';
        const rawDate = typeof dateCandidate === 'string' ? dateCandidate.trim() : '';
        const normalizedDate = rawDate ? rawDate.slice(0, 10) : null;

        const ct = String(r.contentType ?? r.content_type ?? r.mediaType ?? r.media_type ?? r.type ?? '').toLowerCase();
        const mappedType: 'image' | 'vector' | 'illustration' = ct.includes('vector')
          ? 'vector'
          : ct.includes('illust')
            ? 'illustration'
            : assetType === 'all'
              ? 'image'
              : assetType;

        const catRaw = r.category;
        const catStr =
          typeof catRaw === 'string'
            ? catRaw
            : catRaw && typeof catRaw === 'object' && 'name' in (catRaw as Record<string, unknown>)
              ? String((catRaw as Record<string, unknown>).name ?? 'Commercial')
              : String(r.categoryName ?? 'Commercial');

        const creatorObj = r.contributor && typeof r.contributor === 'object' ? (r.contributor as Record<string, unknown>) : null;
        const creatorName = String(
          r.creatorName ?? r.creator_name ?? r.contributorName ?? r.contributor_name ?? r.author ?? creatorObj?.name ?? ''
        ).trim();

        const rawKw = r.keywords ?? r.tags ?? r.keywordList ?? r.keyword_list;
        let keywordsList: string[] = [];
        if (Array.isArray(rawKw)) {
          keywordsList = rawKw
            .map((item) => {
              if (typeof item === 'string') return item.trim();
              if (item && typeof item === 'object') {
                const o = item as Record<string, unknown>;
                return String(o.name ?? o.keyword ?? o.tag ?? '').trim();
              }
              return '';
            })
            .filter((k) => k.length >= 2);
        } else if (typeof rawKw === 'string') {
          keywordsList = rawKw
            .split(',')
            .map((s) => s.trim())
            .filter((k) => k.length >= 2);
        }
        keywordsList = Array.from(new Set(keywordsList)).slice(0, 50);

        const aiRaw = r.isAiGenerated ?? r.aiGenerated ?? r.is_ai_generated ?? r.gentech;
        const isAiGenerated = typeof aiRaw === 'boolean' ? aiRaw : null;

        assets.push({
          id: idStr,
          title,
          thumbnailUrl: safeThumb,
          assetUrl: safeUrl,
          assetType: mappedType,
          downloads: dlNum !== null && Number.isFinite(dlNum) ? dlNum : null,
          views: viewsNum !== null && Number.isFinite(viewsNum) ? viewsNum : null,
          uploadDate: normalizedDate,
          category: catStr || 'Commercial',
          creatorName,
          keywords: keywordsList,
          isAiGenerated,
          rank: assets.length + 1,
        });
      }

      if (order === 'nb_downloads') {
        assets.sort((a, b) => (b.downloads ?? -1) - (a.downloads ?? -1));
        assets.forEach((a, i) => { a.rank = i + 1; });
      }

      const payload = {
        contributorId: extracted,
        source: 'apify_adobe' as const,
        apiConfigured: true,
        apifyConfigured: true,
        nbResults: totalFromSummary || assets.length,
        creatorName: assets.find((a) => a.creatorName)?.creatorName || '',
        filteredOutCount,
        assets,
        links,
        notice:
          assets.length === 0
            ? 'Apify finished, but returned 0 compliant assets for this contributor ID (double-check ID or content type filter).'
            : 'LIVE DATA VIA APIFY (AUTOMLY/ADOBE-STOCK-ANALYZER) — REAL DOWNLOADS, VIEWS & UPLOAD DATES. CACHED 10 MIN TO SAVE FREE CREDITS.',
      };
      apifyContributorCache.set(cacheKey, { ts: Date.now(), data: payload });
      return res.json(payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Request failed';
      return res.status(502).json({
        contributorId: extracted,
        source: 'unavailable',
        apiConfigured: true,
        apifyConfigured: true,
        nbResults: 0,
        creatorName: '',
        filteredOutCount: 0,
        assets: [],
        links,
        notice: `Unable to reach Apify actor: ${msg.slice(0, 160)}`,
      });
    }
  }

  // 1) Official Adobe Stock Search API (when ADOBE_STOCK_API_KEY is configured in Secrets)
  if (hasOfficialKey && apiKey) {
    try {
      const params = new URLSearchParams();
      params.set('locale', 'en_US');
      params.set('search_parameters[creator_id]', extracted);
      params.set('search_parameters[order]', order);
      params.set('search_parameters[limit]', String(limit));
      params.set('search_parameters[offset]', '0');
      if (assetType === 'image') params.set('search_parameters[filters][content_type:photo]', '1');
      if (assetType === 'vector') params.set('search_parameters[filters][content_type:zip_vector]', '1');
      if (assetType === 'illustration') params.set('search_parameters[filters][content_type:illustration]', '1');

      const columns = [
        'id',
        'title',
        'thumbnail_url',
        'creation_date',
        'nb_downloads',
        'media_type_id',
        'category',
        'details_url',
        'creator_name',
      ];
      for (const col of columns) params.append('result_columns[]', col);

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(`https://stock.adobe.io/Rest/Media/1/Search/Files?${params.toString()}`, {
        headers: {
          'x-api-key': apiKey,
          'x-product': productHeader,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        return res.status(response.status === 401 || response.status === 403 ? 403 : 502).json({
          contributorId: extracted,
          source: 'unavailable',
          apiConfigured: true,
          nbResults: 0,
          creatorName: '',
          filteredOutCount: 0,
          assets: [],
          links,
          notice: `Adobe Stock API returned HTTP ${response.status}. Verify ADOBE_STOCK_API_KEY in Settings > Secrets.${text ? ` (${text.slice(0, 120)})` : ''}`,
        });
      }

      const json = (await response.json()) as {
        nb_results?: number;
        files?: Array<{
          id?: number | string;
          title?: string;
          thumbnail_url?: string;
          creation_date?: string;
          nb_downloads?: number;
          media_type_id?: number;
          category?: { name?: string };
          details_url?: string;
          creator_name?: string;
        }>;
      };

      const files = Array.isArray(json.files) ? json.files : [];
      let filteredOutCount = 0;
      const assets: NormalizedAdobeAsset[] = [];

      files.forEach((f, idx) => {
        const idStr = String(f.id ?? '');
        if (!idStr) return;
        const title = String(f.title ?? `Adobe Stock Asset #${idStr}`).trim();
        if (!checkContentCompliance(title).compliant) {
          filteredOutCount += 1;
          return;
        }
        const safeThumb =
          typeof f.thumbnail_url === 'string' && f.thumbnail_url.startsWith('https://')
            ? f.thumbnail_url
            : '';
        const safeDetails =
          typeof f.details_url === 'string' && f.details_url.startsWith('https://')
            ? f.details_url
            : `https://stock.adobe.com/images/asset/${idStr}`;
        const rawDate = typeof f.creation_date === 'string' ? f.creation_date.trim() : '';
        const normalizedDate = rawDate ? rawDate.slice(0, 10) : null;
        const dl = typeof f.nb_downloads === 'number' && Number.isFinite(f.nb_downloads) ? f.nb_downloads : null;

        assets.push({
          id: idStr,
          title,
          thumbnailUrl: safeThumb,
          assetUrl: safeDetails,
          assetType: mapAdobeMediaType(f.media_type_id, assetType === 'all' ? undefined : assetType),
          downloads: dl,
          uploadDate: normalizedDate,
          category: String(f.category?.name ?? 'Commercial'),
          creatorName: String(f.creator_name ?? ''),
          rank: idx + 1,
        });
      });

      return res.json({
        contributorId: extracted,
        source: 'official_api',
        apiConfigured: true,
        nbResults: Number(json.nb_results ?? files.length),
        creatorName: assets[0]?.creatorName || '',
        filteredOutCount,
        assets,
        links,
        notice:
          assets.length === 0
            ? 'No compliant assets returned for this contributor ID (or portfolio is empty).'
            : assets.some((a) => a.downloads === null || a.uploadDate === null)
              ? 'Sorted by Adobe Stock popularity. Adobe API restricts exact download counts or upload dates on some accounts/tiers — unavailable fields are shown honestly.'
              : 'Live data from official Adobe Stock Search API.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Request failed';
      return res.status(502).json({
        contributorId: extracted,
        source: 'unavailable',
        apiConfigured: true,
        nbResults: 0,
        creatorName: '',
        filteredOutCount: 0,
        assets: [],
        links,
        notice: `Unable to reach Adobe Stock API: ${msg.slice(0, 160)}`,
      });
    }
  }

  // 2) Best-effort public catalog attempt (without API key) — honest fallback if blocked by DataDome CAPTCHA
  let captchaBlocked = false;
  try {
    const publicParams = new URLSearchParams();
    publicParams.set('creator_id', extracted);
    publicParams.set('order', order);
    publicParams.set('limit', String(limit));
    publicParams.set('search_type', 'pagination');
    if (assetType === 'image') publicParams.set('filters[content_type:photo]', '1');
    if (assetType === 'vector') publicParams.set('filters[content_type:zip_vector]', '1');
    if (assetType === 'illustration') publicParams.set('filters[content_type:illustration]', '1');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const pubRes = await fetch(`https://stock.adobe.com/Ajax/Search?${publicParams.toString()}`, {
      headers: {
        Accept: 'application/json, text/plain, */*',
        'X-Requested-With': 'XMLHttpRequest',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (pubRes.status === 403 || pubRes.status === 429) {
      captchaBlocked = true;
    }

    const contentType = pubRes.headers.get('content-type') || '';
    if (pubRes.ok && contentType.includes('application/json')) {
      const json = (await pubRes.json()) as {
        nb_results?: number;
        items?: Record<string, {
          content_id?: number | string;
          title?: string;
          content_thumb_large_url?: string;
          content_thumb_url?: string;
          thumbnail_url?: string;
          content_url?: string;
          nb_downloads?: number;
          creation_date?: string;
          category?: { name?: string };
          author?: string;
          content_type?: string;
        }>;
      };

      const rawItems = json.items && typeof json.items === 'object' ? Object.values(json.items) : [];
      if (rawItems.length > 0) {
        let filteredOutCount = 0;
        const assets: NormalizedAdobeAsset[] = [];

        rawItems.forEach((item, idx) => {
          const idStr = String(item.content_id ?? '');
          if (!idStr) return;
          const title = String(item.title ?? `Adobe Stock Asset #${idStr}`).trim();
          if (!checkContentCompliance(title).compliant) {
            filteredOutCount += 1;
            return;
          }
          const thumbRaw = item.content_thumb_large_url || item.content_thumb_url || item.thumbnail_url || '';
          const safeThumb = typeof thumbRaw === 'string' && thumbRaw.startsWith('https://') ? thumbRaw : '';
          const assetUrl =
            typeof item.content_url === 'string' && item.content_url.startsWith('https://')
              ? item.content_url
              : `https://stock.adobe.com/images/asset/${idStr}`;
          const ct = String(item.content_type ?? '').toLowerCase();
          const normalizedType: 'image' | 'vector' | 'illustration' =
            ct.includes('vector') ? 'vector' : ct.includes('illustration') ? 'illustration' : 'image';
          const dl = typeof item.nb_downloads === 'number' && Number.isFinite(item.nb_downloads) ? item.nb_downloads : null;
          const rawDate = typeof item.creation_date === 'string' ? item.creation_date.trim() : '';

          assets.push({
            id: idStr,
            title,
            thumbnailUrl: safeThumb,
            assetUrl,
            assetType: normalizedType,
            downloads: dl,
            uploadDate: rawDate ? rawDate.slice(0, 10) : null,
            category: String(item.category?.name ?? 'Commercial'),
            creatorName: String(item.author ?? ''),
            rank: idx + 1,
          });
        });

        return res.json({
          contributorId: extracted,
          source: 'public_portfolio',
          apiConfigured: false,
          captchaBlocked: false,
          nbResults: Number(json.nb_results ?? rawItems.length),
          creatorName: assets[0]?.creatorName || '',
          filteredOutCount,
          assets,
          links,
          notice:
            'Loaded from Adobe Stock public catalog (sorted by most downloaded). Exact download counts and upload dates are hidden on public pages — add ADOBE_STOCK_API_KEY in Settings > Secrets for official API access.',
        });
      }
    }
  } catch {
    // Public catalog blocked or timed out; fall through to honest unavailable response
  }

  return res.json({
    contributorId: extracted,
    source: 'unavailable',
    apiConfigured: false,
    captchaBlocked,
    nbResults: 0,
    creatorName: '',
    filteredOutCount: 0,
    assets: [],
    links,
    notice: captchaBlocked
      ? 'Adobe Stock bot protection (CAPTCHA 403) blocked the server from auto-reading this portfolio. Open the contributor directly with the portfolio buttons above, import a CSV/JSON file, or add ADOBE_STOCK_API_KEY in Settings > Secrets for live API loading.'
      : 'Adobe Stock did not return public JSON for this ID. Open the contributor directly with the portfolio buttons above, import a CSV/JSON file, or add ADOBE_STOCK_API_KEY in Settings > Secrets for live API loading.',
  });
});

// --- LIVE REAL-TIME DATA ENDPOINTS (ZERO API KEY NEEDED) ---

const COUNTRY_NAME_MAP: Record<string, string> = {
  US: 'USA',
  GB: 'United Kingdom',
  CA: 'Canada',
  AU: 'Australia',
  DE: 'Germany',
  FR: 'France',
  IT: 'Italy',
  ES: 'Spain',
  JP: 'Japan',
  BR: 'Brazil',
  NZ: 'New Zealand',
  IN: 'India',
  MX: 'Mexico',
  NL: 'Netherlands',
  SE: 'Sweden',
};

let holidayCache: { ts: number; data: unknown } | null = null;

// 1) Official live public holidays via Nager.Date (no key required)
app.get('/api/live/holidays', async (_req, res) => {
  if (holidayCache && Date.now() - holidayCache.ts < 6 * 60 * 60 * 1000) {
    return res.json(holidayCache.data);
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const resp = await fetch('https://date.nager.at/api/v3/NextPublicHolidaysWorldwide', {
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!resp.ok) {
      return res.status(502).json({ error: `Holiday API returned HTTP ${resp.status}.` });
    }

    const raw = (await resp.json()) as Array<{
      date: string;
      name: string;
      localName: string;
      countryCode: string;
      global: boolean;
    }>;

    // Group identical holidays by name + date for clean de-duplicated commercial calendar events
    const grouped = new Map<
      string,
      { name: string; date: string; countries: Set<string>; countryCodes: Set<string> }
    >();

    for (const h of raw) {
      if (!h.name || !h.date) continue;
      if (!checkContentCompliance(h.name).compliant) continue;
      const key = `${h.date}::${h.name.trim().toLowerCase()}`;
      const existing = grouped.get(key);
      const label = COUNTRY_NAME_MAP[h.countryCode] || h.countryCode;
      if (existing) {
        existing.countries.add(label);
        existing.countryCodes.add(h.countryCode);
      } else {
        grouped.set(key, {
          name: h.name.trim(),
          date: h.date,
          countries: new Set([label]),
          countryCodes: new Set([h.countryCode]),
        });
      }
    }

    const majorCodes = new Set(Object.keys(COUNTRY_NAME_MAP));
    const holidays = Array.from(grouped.values())
      .map((item) => {
        const majorHits = Array.from(item.countryCodes).filter((c) => majorCodes.has(c)).length;
        const countryCount = item.countries.size;
        return {
          name: item.name,
          date: item.date,
          countries: Array.from(item.countries).slice(0, 6),
          countryCount,
          majorHits,
        };
      })
      .sort((a, b) => a.date.localeCompare(b.date) || b.majorHits - a.majorHits || b.countryCount - a.countryCount)
      .slice(0, 35);

    const payload = {
      source: 'date.nager.at',
      fetchedAt: new Date().toISOString(),
      count: holidays.length,
      holidays,
    };
    holidayCache = { ts: Date.now(), data: payload };
    return res.json(payload);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    return res.status(502).json({ error: `Unable to fetch live holidays: ${msg.slice(0, 140)}` });
  }
});

// 2) Live real buyer keyword suggestions via Google Suggest (no key required)
app.get('/api/live/keywords', async (req, res) => {
  const q = String(req.query.q ?? '').trim().slice(0, 100);
  const assetType = String(req.query.assetType ?? 'all');
  if (q.length < 2) {
    return res.json({ source: 'google_suggest', query: q, keywords: [], filteredOut: 0 });
  }
  const check = checkContentCompliance(q);
  if (!check.compliant) {
    return res.status(422).json({ error: check.reason, keywords: [] });
  }

  const suffix =
    assetType === 'vector'
      ? ' vector'
      : assetType === 'illustration'
        ? ' illustration'
        : assetType === 'image'
          ? ' background'
          : '';

  const seedQueries = Array.from(
    new Set([
      `${q}${suffix}`,
      `${q} minimalist`,
      `${q} flat lay`,
      `${q} seamless pattern`,
    ])
  ).slice(0, 3);

  try {
    const allTerms = new Set<string>();
    await Promise.all(
      seedQueries.map(async (seed) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        try {
          const url = `https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(seed)}`;
          const r = await fetch(url, { signal: controller.signal });
          if (!r.ok) return;
          const json = (await r.json()) as [string, string[]];
          if (Array.isArray(json?.[1])) {
            json[1].forEach((s) => {
              const clean = String(s).trim();
              if (clean.length >= 3 && clean.length <= 80) allTerms.add(clean);
            });
          }
        } catch {
          // ignore individual seed timeout
        } finally {
          clearTimeout(timer);
        }
      })
    );

    const kwCheck = filterCompliantKeywords(Array.from(allTerms));
    // Prefer stock-relevant commercial phrases first
    const stockBoost = /(background|pattern|vector|illustration|flat lay|template|banner|frame|minimal|card|decor|icon|texture|isolated|no people|copy space|design|art|poster)/i;
    const sorted = kwCheck.accepted
      .sort((a, b) => Number(stockBoost.test(b)) - Number(stockBoost.test(a)))
      .slice(0, 12);

    return res.json({
      source: 'google_suggest',
      query: q,
      keywords: sorted,
      filteredOut: kwCheck.rejected.length,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    return res.status(502).json({ error: `Unable to fetch live keywords: ${msg.slice(0, 140)}`, keywords: [] });
  }
});

// 3) Live real stock media search (Pixabay API if key configured, Openverse free API always works!)
app.get('/api/live/media', async (req, res) => {
  const q = String(req.query.q ?? '').trim().slice(0, 100);
  const assetType = ['image', 'vector', 'illustration'].includes(String(req.query.assetType))
    ? (String(req.query.assetType) as 'image' | 'vector' | 'illustration')
    : 'all';
  const order = req.query.order === 'latest' ? 'latest' : 'popular';

  if (q.length < 2) {
    return res.status(400).json({ error: 'Enter at least 2 characters to search live stock media.' });
  }
  const check = checkContentCompliance(q);
  if (!check.compliant) {
    return res.status(422).json({ error: check.reason, items: [] });
  }

  const pixabayKey = process.env.PIXABAY_API_KEY?.trim();
  const hasPixabay = Boolean(pixabayKey && pixabayKey !== 'MY_PIXABAY_API_KEY');

  // Prefer Pixabay when key is configured (gives REAL downloads, views, likes, photo/vector/illustration!)
  if (hasPixabay && pixabayKey) {
    try {
      const p = new URLSearchParams();
      p.set('key', pixabayKey);
      p.set('q', q);
      p.set('image_type', assetType === 'image' ? 'photo' : assetType === 'vector' ? 'vector' : assetType === 'illustration' ? 'illustration' : 'all');
      p.set('order', order);
      p.set('safesearch', 'true');
      p.set('per_page', '24');

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const pr = await fetch(`https://pixabay.com/api/?${p.toString()}`, { signal: controller.signal });
      clearTimeout(timer);

      if (pr.ok) {
        const json = (await pr.json()) as {
          totalHits?: number;
          hits?: Array<{
            id: number;
            pageURL: string;
            type: string;
            tags: string;
            webformatURL: string;
            downloads: number;
            views: number;
            likes: number;
            user: string;
            user_id: number;
          }>;
        };

        let filteredOutCount = 0;
        const items = (json.hits || [])
          .filter((h) => {
            const ok = checkContentCompliance(h.tags || '').compliant;
            if (!ok) filteredOutCount += 1;
            return ok;
          })
          .map((h, idx) => ({
            id: String(h.id),
            title: (h.tags || `Pixabay Asset #${h.id}`).toUpperCase(),
            thumbnailUrl: h.webformatURL,
            sourceUrl: h.pageURL,
            creator: h.user,
            creatorUrl: `https://pixabay.com/users/${encodeURIComponent(h.user)}-${h.user_id}/`,
            provider: 'PIXABAY',
            assetType: h.type.includes('vector') ? 'vector' : h.type.includes('illustration') ? 'illustration' : 'image',
            downloads: typeof h.downloads === 'number' ? h.downloads : null,
            views: typeof h.views === 'number' ? h.views : null,
            likes: typeof h.likes === 'number' ? h.likes : null,
            indexedDate: null as string | null,
            tags: (h.tags || '').split(',').map((t) => t.trim()).filter(Boolean).slice(0, 6),
            rank: idx + 1,
          }));

        return res.json({
          source: 'pixabay_api',
          pixabayConfigured: true,
          totalResults: Number(json.totalHits ?? items.length),
          filteredOutCount,
          items,
          notice: 'LIVE DATA FROM PIXABAY API — REAL DOWNLOADS, VIEWS, LIKES & CREATORS.',
        });
      }
    } catch {
      // Fall through to Openverse
    }
  }

  // Zero-key live fallback: Openverse official public API
  try {
    const ovParams = new URLSearchParams();
    ovParams.set('q', q);
    ovParams.set('page_size', '20');
    ovParams.set('mature', 'false');
    if (assetType === 'image') ovParams.set('category', 'photograph');
    if (assetType === 'illustration' || assetType === 'vector') ovParams.set('category', 'illustration');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const ovRes = await fetch(`https://api.openverse.org/v1/images/?${ovParams.toString()}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'MicrostockIntelligence/1.0' },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!ovRes.ok) {
      return res.status(502).json({ error: `Openverse returned HTTP ${ovRes.status}.`, items: [] });
    }

    const json = (await ovRes.json()) as {
      result_count?: number;
      results?: Array<{
        id: string;
        title?: string;
        thumbnail?: string;
        url?: string;
        foreign_landing_url?: string;
        creator?: string;
        creator_url?: string;
        source?: string;
        provider?: string;
        indexed_on?: string;
        category?: string;
        tags?: Array<{ name?: string }>;
      }>;
    };

    let filteredOutCount = 0;
    const items = (json.results || [])
      .filter((r) => {
        const tagText = (r.tags || []).map((t) => t.name || '').join(' ');
        const ok = checkContentCompliance(`${r.title || ''} ${tagText}`).compliant;
        if (!ok) filteredOutCount += 1;
        return ok;
      })
      .map((r, idx) => ({
        id: r.id,
        title: String(r.title || 'UNTITLED COMMERCIAL ASSET').trim(),
        thumbnailUrl: (r.thumbnail || r.url || '').startsWith('https://') ? (r.thumbnail || r.url || '') : '',
        sourceUrl: (r.foreign_landing_url || r.url || '').startsWith('https://') ? (r.foreign_landing_url || r.url || '') : '',
        creator: r.creator || 'UNKNOWN CREATOR',
        creatorUrl: (r.creator_url || '').startsWith('https://') ? r.creator_url || '' : '',
        provider: String(r.source || r.provider || 'OPENVERSE').toUpperCase(),
        assetType: String(r.category || '').includes('illustration') ? 'illustration' : 'image',
        downloads: null as number | null,
        views: null as number | null,
        likes: null as number | null,
        indexedDate: r.indexed_on ? String(r.indexed_on).slice(0, 10) : null,
        tags: (r.tags || []).map((t) => String(t.name || '').trim()).filter(Boolean).slice(0, 6),
        rank: idx + 1,
      }));

    return res.json({
      source: 'openverse_api',
      pixabayConfigured: hasPixabay,
      totalResults: Number(json.result_count ?? items.length),
      filteredOutCount,
      items,
      notice:
        'LIVE DATA FROM OPENVERSE PUBLIC API (REAL IMAGES, CREATORS & INDEX DATES). ADD FREE PIXABAY_API_KEY IN SETTINGS > SECRETS TO ALSO SEE REAL DOWNLOAD COUNTS, VIEWS & LIKES.',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    return res.status(502).json({ error: `Unable to load live stock media: ${msg.slice(0, 140)}`, items: [] });
  }
});

// Mount Vite middleware in development or serve built dist in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SS Microstock Intelligence server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
