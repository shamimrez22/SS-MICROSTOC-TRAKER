// server.ts
import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

// src/utils/contentGuard.ts
var PROHIBITED_HUMAN_TERMS = [
  "human",
  "humans",
  "person",
  "people",
  "man",
  "men",
  "woman",
  "women",
  "boy",
  "boys",
  "girl",
  "girls",
  "child",
  "children",
  "kid",
  "kids",
  "baby",
  "babies",
  "portrait",
  "portraits",
  "face",
  "faces",
  "headshot",
  "selfie",
  "smiling person",
  "crowd",
  "crowds",
  "spectator",
  "spectators",
  "audience",
  "athlete",
  "athletes",
  "player",
  "players",
  "runner",
  "runners",
  "model",
  "models",
  "fashion model",
  "body",
  "hand",
  "hands",
  "foot",
  "feet",
  "finger",
  "fingers",
  "arm",
  "arms",
  "leg",
  "legs",
  "silhouette of a",
  "human silhouette",
  "couple",
  "family",
  "families",
  "friend",
  "friends",
  "worker",
  "workers",
  "doctor",
  "nurse",
  "teacher",
  "student",
  "students",
  "chef",
  "celebrity",
  "character",
  "characters",
  "avatar",
  "anatomy",
  "skeleton",
  "skull",
  "businessman",
  "businesswoman",
  "entrepreneur",
  "executive",
  "customer",
  "bride",
  "groom",
  "santa",
  "santa claus",
  "snowman face",
  "fairy",
  "angel",
  "mermaid",
  "superhero",
  "lifestyle photo",
  "group of",
  "team meeting",
  "handshake",
  "holding"
];
var PROHIBITED_ANIMAL_TERMS = [
  "animal",
  "animals",
  "dog",
  "dogs",
  "puppy",
  "puppies",
  "cat",
  "cats",
  "kitten",
  "kittens",
  "pet",
  "pets",
  "bird",
  "birds",
  "eagle",
  "owl",
  "dove",
  "sparrow",
  "flamingo",
  "swan",
  "wildlife",
  "lion",
  "tiger",
  "bear",
  "wolf",
  "fox",
  "deer",
  "reindeer",
  "elk",
  "moose",
  "horse",
  "horses",
  "cow",
  "cows",
  "sheep",
  "lamb",
  "goat",
  "pig",
  "chicken",
  "rooster",
  "duck",
  "rabbit",
  "bunny",
  "bunnies",
  "squirrel",
  "mouse",
  "mice",
  "rat",
  "hamster",
  "fish",
  "fishes",
  "salmon",
  "shark",
  "whale",
  "dolphin",
  "octopus",
  "jellyfish",
  "crab",
  "lobster",
  "marine life",
  "turtle",
  "tortoise",
  "frog",
  "snake",
  "lizard",
  "reptile",
  "dinosaur",
  "insect",
  "insects",
  "bee",
  "bees",
  "butterfly",
  "butterflies",
  "ladybug",
  "dragonfly",
  "beetle",
  "ant",
  "ants",
  "spider",
  "paw",
  "feather",
  "safari",
  "zoo",
  "farm animal",
  "livestock",
  "elephant",
  "giraffe",
  "zebra",
  "monkey",
  "penguin",
  "panda",
  "koala",
  "kangaroo",
  "turkey"
];
var PROHIBITED_IDOL_TERMS = [
  "idol",
  "idols",
  "statue",
  "statues",
  "sculpture of",
  "figurine",
  "bust of",
  "deity",
  "goddess statue",
  "buddha statue",
  "mannequin",
  "totem",
  "gargoyle",
  "monument figure",
  "wax figure",
  "angel statue",
  "god statue"
];
var SAFE_COMPOUND_REPLACEMENTS = [
  [/\bbird'?s[\s-]?eye\s+view\b/gi, "top-down aerial view"],
  [/\bbirdhouse\b/gi, "wooden garden shelter"],
  [/\bbusiness\s+model\b/gi, "commercial framework"],
  [/\b3d\s+model\b/gi, "3d render"],
  [/\bcolor\s+model\b/gi, "color scheme"],
  [/\bproduct\s+model\b/gi, "product mockup"],
  [/\bhand[\s-]?drawn\b/gi, "illustrated"],
  [/\bhand[\s-]?crafted\b/gi, "artisan"],
  [/\bhandmade\b/gi, "artisan"],
  [/\bsecond[\s-]?hand\b/gi, "pre-owned"],
  [/\bhorse[\s-]?shoe\b/gi, "lucky charm"],
  [/\bfoxglove\b/gi, "botanical bloom"],
  [/\bdragonfly\s+blue\b/gi, "teal blue"],
  [/\bcoworking\b/gi, "modern office"],
  [/\bcathedral\b/gi, "historic stone arch"],
  [/\bcatwalk\b/gi, "stage"],
  [/\barmenian\b/gi, "regional"],
  [/\bharmony\b/gi, "balance"],
  [/\bdocumentary\b/gi, "editorial"],
  [/\bmanagement\b/gi, "planning"],
  [/\bpermanent\b/gi, "lasting"],
  [/\bhumanitarian\b/gi, "community"],
  [/\bwoman'?s\s+day\b/gi, "march floral celebration"],
  [/\binternational\s+women'?s\s+day\b/gi, "march floral celebration"],
  [/\bfather'?s\s+day\b/gi, "june gift objects"],
  [/\bmother'?s\s+day\b/gi, "may floral bouquet"],
  [/\bchildren'?s\s+day\b/gi, "stationery and toy objects"],
  [/\bmen'?s\s+health\b/gi, "medical equipment"],
  [/\bpeople-free\b/gi, "empty"],
  [/\bno\s+people\b/gi, "empty"],
  [/\bno\s+humans\b/gi, "object-only"],
  [/\bno\s+animals\b/gi, "object-only"],
  [/\bno\s+hands\b/gi, "object-only"],
  [/\bno\s+statues\b/gi, "architectural"],
  [/\bno\s+idols\b/gi, "ornamental"],
  [/\bwithout\s+people\b/gi, "empty"],
  [/\bwithout\s+humans\b/gi, "object-only"],
  [/\bwithout\s+animals\b/gi, "object-only"],
  [/\bzero\s+people\b/gi, "empty"],
  [/\bzero\s+animals\b/gi, "object-only"],
  [/\bzero\s+humans\b/gi, "object-only"],
  [/\bantiviral\b/gi, "clinical"],
  [/\bantique\b/gi, "vintage"],
  [/\bpresentation\b/gi, "slide"],
  [/\bmanufacturing\b/gi, "industrial"],
  [/\barmchair\b/gi, "lounge chair"],
  [/\bfootnote\b/gi, "note"],
  [/\bfishbowl\b/gi, "glass vessel"],
  [/\blegend\b/gi, "key"],
  [/\belegance\b/gi, "refinement"],
  [/\bminimal\b/gi, "clean"],
  [/\bmanual\b/gi, "guide"],
  [/\bcommand\b/gi, "control"],
  [/\belement\b/gi, "shape"],
  [/\bbearings\b/gi, "mechanical parts"],
  [/\bmansard\b/gi, "roofline"],
  [/\bmantle\b/gi, "shelf"],
  [/\bformat\b/gi, "file"],
  [/\bkidney\b/gi, "bean"],
  [/\bbeauty\s+products\b/gi, "cosmetic bottles"],
  [/\bpiggy\s+bank\b/gi, "ceramic coin vessel"],
  [/\begg\b/gi, "pastel sphere"],
  [/\beaster\s+egg\b/gi, "painted oval ornament"]
];
function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function findMatches(normalizedText, terms) {
  const matched = [];
  for (const term of terms) {
    const regex = new RegExp(`\\b${escapeRegExp(term)}\\b`, "i");
    if (regex.test(normalizedText)) {
      matched.push(term);
    }
  }
  return Array.from(new Set(matched));
}
function checkContentCompliance(text) {
  if (!text || !text.trim()) {
    return {
      compliant: true,
      violationType: null,
      matchedTerms: [],
      reason: null,
      replacementSuggestion: null
    };
  }
  let normalized = text.toLowerCase();
  for (const [pattern, replacement] of SAFE_COMPOUND_REPLACEMENTS) {
    normalized = normalized.replace(pattern, replacement);
  }
  const humanMatches = findMatches(normalized, PROHIBITED_HUMAN_TERMS);
  if (humanMatches.length > 0) {
    return {
      compliant: false,
      violationType: "human",
      matchedTerms: humanMatches,
      reason: `Blocked by permanent policy: contains prohibited human subject terms (${humanMatches.slice(0, 4).join(", ")}).`,
      replacementSuggestion: "Reframe using commercial objects, flat lay compositions, product photography, architecture, botanical elements, or abstract backgrounds."
    };
  }
  const animalMatches = findMatches(normalized, PROHIBITED_ANIMAL_TERMS);
  if (animalMatches.length > 0) {
    return {
      compliant: false,
      violationType: "animal",
      matchedTerms: animalMatches,
      reason: `Blocked by permanent policy: contains prohibited animal subject terms (${animalMatches.slice(0, 4).join(", ")}).`,
      replacementSuggestion: "Replace with botanical motifs, floral illustrations, geometric ornaments, seamless patterns, or seasonal decor objects."
    };
  }
  const idolMatches = findMatches(normalized, PROHIBITED_IDOL_TERMS);
  if (idolMatches.length > 0) {
    return {
      compliant: false,
      violationType: "idol",
      matchedTerms: idolMatches,
      reason: `Blocked by permanent policy: contains prohibited idol or statue terms (${idolMatches.slice(0, 4).join(", ")}).`,
      replacementSuggestion: "Use geometric lanterns, architectural arches, abstract metallic forms, or decorative typography frames instead."
    };
  }
  return {
    compliant: true,
    violationType: null,
    matchedTerms: [],
    reason: null,
    replacementSuggestion: null
  };
}
function filterCompliantKeywords(keywords) {
  const accepted = [];
  const rejected = [];
  const seen = /* @__PURE__ */ new Set();
  for (const raw of keywords) {
    const kw = raw.trim();
    if (!kw) continue;
    const key = kw.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const check = checkContentCompliance(kw);
    if (check.compliant) {
      accepted.push(kw);
    } else {
      rejected.push({ keyword: kw, check });
    }
  }
  return { accepted, rejected };
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT) || 3e3;
var ALLOWED_MODELS = ["gemini-helium", "gemini-3.5-flash-lite"];
var SYSTEM_CONTENT_POLICY = `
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
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
}
var usageStats = {
  totalRequests: 0,
  successfulRequests: 0,
  failedRequests: 0,
  lastLatencyMs: 0,
  lastModel: "gemini-helium",
  lastError: null,
  logs: []
};
function recordUsage(entry) {
  usageStats.totalRequests += 1;
  usageStats.lastLatencyMs = entry.durationMs;
  usageStats.lastModel = ALLOWED_MODELS.includes(entry.model) ? entry.model : "gemini-helium";
  if (entry.status === "success") {
    usageStats.successfulRequests += 1;
  } else {
    usageStats.failedRequests += 1;
    usageStats.lastError = entry.message;
  }
  usageStats.logs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    ...entry
  });
  if (usageStats.logs.length > 25) usageStats.logs.pop();
}
var rateBuckets = /* @__PURE__ */ new Map();
function rateLimitAI(req, res, next) {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 6e4 });
    return next();
  }
  if (bucket.count >= 30) {
    return res.status(429).json({
      error: "Rate limit reached (30 requests per minute). Please wait briefly and try again."
    });
  }
  bucket.count += 1;
  return next();
}
async function callGeminiJSON(opts) {
  const ai = getGeminiClient();
  if (!ai) {
    const err = new Error("GEMINI_API_KEY is not configured in Settings > Secrets.");
    recordUsage({
      endpoint: opts.endpoint,
      model: opts.model,
      durationMs: 0,
      status: "error",
      message: err.message
    });
    throw err;
  }
  const started = Date.now();
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: opts.model,
        input: opts.input,
        system_instruction: `${SYSTEM_CONTENT_POLICY}

${opts.systemInstruction}`,
        generation_config: {
          thinking_level: opts.model === "gemini-helium" ? "low" : "minimal"
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: opts.schema
        },
        store: false
      });
      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error("Model returned an empty structured response.");
      }
      const parsed = JSON.parse(rawText);
      const durationMs2 = Date.now() - started;
      recordUsage({
        endpoint: opts.endpoint,
        model: opts.model,
        durationMs: durationMs2,
        status: "success",
        message: "OK"
      });
      return { data: parsed, model: opts.model, durationMs: durationMs2 };
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes("503") || msg.includes("500") || msg.includes("overloaded");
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
    status: "error",
    message: errMsg.slice(0, 220)
  });
  throw lastErr;
}
function resolveModel(raw) {
  if (typeof raw === "string" && ALLOWED_MODELS.includes(raw)) {
    return raw;
  }
  return "gemini-helium";
}
function mapGeminiError(err) {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("GEMINI_API_KEY is not configured")) {
    return { status: 503, message: "Live AI research is unavailable because GEMINI_API_KEY is not set. Add it in Settings > Secrets to enable Gemini intelligence." };
  }
  if (msg.includes("API_KEY_INVALID") || msg.includes("401") || msg.includes("403") || msg.includes("PERMISSION_DENIED")) {
    return { status: 403, message: "Gemini API authorization failed. Please verify the API key configured in Settings > Secrets." };
  }
  if (msg.includes("RESOURCE_EXHAUSTED") || msg.includes("429")) {
    return { status: 429, message: "Gemini API rate or quota limit reached. Try again shortly or switch to a lighter model." };
  }
  return { status: 500, message: `Gemini request failed: ${msg.slice(0, 240)}` };
}
var app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "2mb" }));
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});
app.get("/api/health", (_req, res) => {
  const configured = Boolean(process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== "MY_GEMINI_API_KEY");
  res.json({
    ok: true,
    geminiConfigured: configured,
    availableModels: ALLOWED_MODELS,
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  });
});
app.get("/api/gemini/status", (_req, res) => {
  const configured = Boolean(process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== "MY_GEMINI_API_KEY");
  res.json({
    configured,
    availableModels: [
      { id: "gemini-helium", label: "Gemini Helium", description: "Balanced reasoning and fast structured research" },
      { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite", description: "Ultra-low latency for keyword & SEO bursts" }
    ],
    usage: usageStats
  });
});
app.post("/api/gemini/test", rateLimitAI, async (req, res) => {
  const model = resolveModel(req.body?.model);
  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      connected: false,
      error: "GEMINI_API_KEY is not configured in Settings > Secrets."
    });
  }
  const started = Date.now();
  try {
    const interaction = await ai.interactions.create({
      model,
      input: 'Reply with exactly: "MICROSTOCK_INTELLIGENCE_READY"',
      generation_config: { thinking_level: "minimal" },
      store: false
    });
    const durationMs = Date.now() - started;
    recordUsage({
      endpoint: "/api/gemini/test",
      model,
      durationMs,
      status: "success",
      message: "Connection verified"
    });
    res.json({
      connected: true,
      model,
      durationMs,
      responsePreview: (interaction.output_text ?? "").trim().slice(0, 80)
    });
  } catch (err) {
    const durationMs = Date.now() - started;
    const mapped = mapGeminiError(err);
    recordUsage({
      endpoint: "/api/gemini/test",
      model,
      durationMs,
      status: "error",
      message: mapped.message
    });
    res.status(mapped.status).json({ connected: false, error: mapped.message });
  }
});
var briefingSchema = z.object({
  model: z.string().optional(),
  todayISO: z.string().max(20),
  upcomingEvents: z.array(z.object({
    name: z.string().max(120),
    date: z.string().max(20),
    daysRemaining: z.number(),
    opportunityScore: z.number(),
    countries: z.array(z.string()).max(10)
  })).max(12),
  countries: z.array(z.string()).max(15),
  dailyCapacity: z.object({
    image: z.number().min(0).max(50),
    vector: z.number().min(0).max(50),
    illustration: z.number().min(0).max(50)
  }),
  salesSummary: z.string().max(600).optional(),
  pendingTaskCount: z.number().min(0).max(500).optional()
});
app.post("/api/gemini/daily-briefing", rateLimitAI, async (req, res) => {
  const parsed = briefingSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid briefing request payload." });
  try {
    const model = resolveModel(parsed.data.model);
    const { data, durationMs } = await callGeminiJSON({
      endpoint: "/api/gemini/daily-briefing",
      model,
      systemInstruction: "You are a senior microstock market research analyst preparing a morning production briefing for a commercial contributor.",
      input: JSON.stringify(parsed.data),
      schema: {
        type: "object",
        properties: {
          headline: { type: "string" },
          rationale: { type: "string" },
          imagePriority: {
            type: "object",
            properties: {
              title: { type: "string" },
              event: { type: "string" },
              marketplace: { type: "string" },
              why: { type: "string" },
              keywords: { type: "array", items: { type: "string" } }
            },
            required: ["title", "event", "marketplace", "why", "keywords"]
          },
          vectorPriority: {
            type: "object",
            properties: {
              title: { type: "string" },
              event: { type: "string" },
              marketplace: { type: "string" },
              why: { type: "string" },
              keywords: { type: "array", items: { type: "string" } }
            },
            required: ["title", "event", "marketplace", "why", "keywords"]
          },
          illustrationPriority: {
            type: "object",
            properties: {
              title: { type: "string" },
              event: { type: "string" },
              marketplace: { type: "string" },
              why: { type: "string" },
              keywords: { type: "array", items: { type: "string" } }
            },
            required: ["title", "event", "marketplace", "why", "keywords"]
          },
          watchOutNotes: { type: "array", items: { type: "string" } }
        },
        required: ["headline", "rationale", "imagePriority", "vectorPriority", "illustrationPriority", "watchOutNotes"]
      }
    });
    const filtered = [];
    const sanitizePriority = (p) => {
      const kw = filterCompliantKeywords(p.keywords || []);
      kw.rejected.forEach((r) => filtered.push(r.keyword));
      const check = checkContentCompliance(`${p.title} ${p.why}`);
      return {
        ...p,
        title: check.compliant ? p.title : `Commercial Object & Background Concept for ${p.event}`,
        keywords: kw.accepted.slice(0, 8)
      };
    };
    res.json({
      briefing: {
        ...data,
        imagePriority: sanitizePriority(data.imagePriority),
        vectorPriority: sanitizePriority(data.vectorPriority),
        illustrationPriority: sanitizePriority(data.illustrationPriority)
      },
      filteredTerms: filtered,
      evidenceLabel: "AI Research Suggestion \u2014 verify dates and marketplace trends independently.",
      model,
      durationMs
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
var discoverSchema = z.object({
  model: z.string().optional(),
  mode: z.enum(["new", "niche", "upcoming", "commercial", "country"]),
  country: z.string().max(80).optional(),
  month: z.string().max(24).optional(),
  existingEventNames: z.array(z.string()).max(80).optional(),
  year: z.number().min(2025).max(2032).optional()
});
app.post("/api/gemini/discover-events", rateLimitAI, async (req, res) => {
  const parsed = discoverSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid discovery request." });
  try {
    const model = resolveModel(parsed.data.model);
    const { data, durationMs } = await callGeminiJSON({
      endpoint: "/api/gemini/discover-events",
      model,
      systemInstruction: "Discover 4 real, verifiable international/commercial/niche observances or seasonal events suitable for microstock contributors. Do NOT invent fictional events. Exclude any existing event names provided. For dates, use accurate YYYY-MM-DD dates for the requested year. Every concept and keyword MUST be strictly object/botanical/architecture/abstract/food/decor ONLY (zero humans, zero animals, zero idols).",
      input: JSON.stringify(parsed.data),
      schema: {
        type: "object",
        properties: {
          events: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                description: { type: "string" },
                date: { type: "string" },
                countries: { type: "array", items: { type: "string" } },
                region: { type: "string" },
                category: { type: "string" },
                commercialRelevance: { type: "integer" },
                buyerIntent: { type: "integer" },
                competitionSafety: { type: "integer" },
                designDifferentiation: { type: "integer" },
                demandEvidence: { type: "string" },
                competitionNote: { type: "string" },
                recommendationReason: { type: "string" },
                marketplaces: { type: "array", items: { type: "string" } },
                sourceName: { type: "string" },
                imageConcepts: { type: "array", items: { type: "string" } },
                vectorConcepts: { type: "array", items: { type: "string" } },
                illustrationConcepts: { type: "array", items: { type: "string" } },
                imageKeywords: { type: "array", items: { type: "string" } },
                vectorKeywords: { type: "array", items: { type: "string" } },
                illustrationKeywords: { type: "array", items: { type: "string" } }
              },
              required: [
                "name",
                "description",
                "date",
                "countries",
                "region",
                "category",
                "commercialRelevance",
                "buyerIntent",
                "competitionSafety",
                "designDifferentiation",
                "demandEvidence",
                "competitionNote",
                "recommendationReason",
                "marketplaces",
                "sourceName",
                "imageConcepts",
                "vectorConcepts",
                "illustrationConcepts",
                "imageKeywords",
                "vectorKeywords",
                "illustrationKeywords"
              ]
            }
          }
        },
        required: ["events"]
      }
    });
    const filteredCount = { concepts: 0, keywords: 0 };
    const cleanEvents = (data.events || []).map((ev) => {
      const imgKw = filterCompliantKeywords(ev.imageKeywords || []);
      const vecKw = filterCompliantKeywords(ev.vectorKeywords || []);
      const illKw = filterCompliantKeywords(ev.illustrationKeywords || []);
      filteredCount.keywords += imgKw.rejected.length + vecKw.rejected.length + illKw.rejected.length;
      const filterLines = (arr) => arr.filter((line) => {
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
        illustrationKeywords: illKw.accepted.slice(0, 10)
      };
    });
    res.json({
      events: cleanEvents,
      filteredCount,
      evidenceLabel: "AI Suggestion \u2014 Verify official date before locking production.",
      model,
      durationMs
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
var marketSchema = z.object({
  model: z.string().optional(),
  topic: z.string().min(2).max(160),
  assetType: z.enum(["image", "vector", "illustration"]),
  country: z.string().max(80).default("Global")
});
app.post("/api/gemini/research-market", rateLimitAI, async (req, res) => {
  const parsed = marketSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid market research request." });
  const topicCheck = checkContentCompliance(parsed.data.topic);
  if (!topicCheck.compliant) {
    return res.status(422).json({
      error: topicCheck.reason,
      suggestion: topicCheck.replacementSuggestion,
      violationType: topicCheck.violationType
    });
  }
  try {
    const model = resolveModel(parsed.data.model);
    const { data, durationMs } = await callGeminiJSON({
      endpoint: "/api/gemini/research-market",
      model,
      systemInstruction: "Provide structured commercial microstock market research specifically for the requested asset type (image, vector, or illustration). Clearly state that exact marketplace sales volumes and private rankings are not directly accessible.",
      input: JSON.stringify(parsed.data),
      schema: {
        type: "object",
        properties: {
          summary: { type: "string" },
          buyerUseCases: { type: "array", items: { type: "string" } },
          trendIndicators: { type: "array", items: { type: "string" } },
          searchPhrases: { type: "array", items: { type: "string" } },
          demandEvidence: { type: "string" },
          competitionIndicators: { type: "string" },
          underservedAngles: { type: "array", items: { type: "string" } },
          differentiationIdeas: { type: "array", items: { type: "string" } },
          recommendedMarketplaces: { type: "array", items: { type: "string" } },
          confidence: { type: "string", enum: ["Medium", "Low", "Insufficient Data"] }
        },
        required: [
          "summary",
          "buyerUseCases",
          "trendIndicators",
          "searchPhrases",
          "demandEvidence",
          "competitionIndicators",
          "underservedAngles",
          "differentiationIdeas",
          "recommendedMarketplaces",
          "confidence"
        ]
      }
    });
    const kw = filterCompliantKeywords(data.searchPhrases || []);
    res.json({
      research: {
        ...data,
        searchPhrases: kw.accepted,
        underservedAngles: (data.underservedAngles || []).filter((u) => checkContentCompliance(u).compliant),
        differentiationIdeas: (data.differentiationIdeas || []).filter((u) => checkContentCompliance(u).compliant)
      },
      rejectedKeywords: kw.rejected.map((r) => r.keyword),
      evidenceLabel: "AI Research Suggestion \u2014 live marketplace sales data is unavailable.",
      model,
      durationMs
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
var keywordsSchema = z.object({
  model: z.string().optional(),
  eventOrTopic: z.string().min(2).max(160),
  assetType: z.enum(["image", "vector", "illustration"]),
  marketplace: z.string().max(40).default("All"),
  country: z.string().max(80).default("Global")
});
app.post("/api/gemini/keywords", rateLimitAI, async (req, res) => {
  const parsed = keywordsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid keyword request." });
  const topicCheck = checkContentCompliance(parsed.data.eventOrTopic);
  if (!topicCheck.compliant) {
    return res.status(422).json({
      error: topicCheck.reason,
      suggestion: topicCheck.replacementSuggestion
    });
  }
  try {
    const model = resolveModel(parsed.data.model);
    const { data, durationMs } = await callGeminiJSON({
      endpoint: "/api/gemini/keywords",
      model,
      systemInstruction: "Generate 18 high-relevance commercial microstock buyer keywords grouped into Primary, Long-Tail, Commercial Buyer, Seasonal, Style, Background, Niche, and Design-Specific (plus Photography/Vector/Illustration matching assetType). Never invent search volume numbers. Zero humans, animals, or idols.",
      input: JSON.stringify(parsed.data),
      schema: {
        type: "object",
        properties: {
          keywords: {
            type: "array",
            items: {
              type: "object",
              properties: {
                phrase: { type: "string" },
                group: { type: "string" },
                searchIntent: { type: "string", enum: ["Commercial", "Transactional", "Informational", "Editorial"] },
                relevanceScore: { type: "integer" }
              },
              required: ["phrase", "group", "searchIntent", "relevanceScore"]
            }
          }
        },
        required: ["keywords"]
      }
    });
    const rejected = [];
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
      evidenceLabel: "Unverified Keyword Idea \u2014 AI research suggestion (no live search volume API connected).",
      model,
      durationMs
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
var ideaSchema = z.object({
  model: z.string().optional(),
  eventName: z.string().max(120).default("Evergreen Commercial"),
  country: z.string().max(80).default("Global"),
  assetType: z.enum(["image", "vector", "illustration"]),
  category: z.string().max(100),
  style: z.string().max(100),
  colorPalette: z.string().max(100),
  backgroundType: z.string().max(100),
  commercialUseCase: z.string().max(160),
  marketplace: z.string().max(40),
  count: z.number().min(1).max(6).default(3)
});
app.post("/api/gemini/ideas", rateLimitAI, async (req, res) => {
  const parsed = ideaSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid idea generator input." });
  const combinedInput = `${parsed.data.eventName} ${parsed.data.category} ${parsed.data.style} ${parsed.data.commercialUseCase}`;
  const check = checkContentCompliance(combinedInput);
  if (!check.compliant) {
    return res.status(422).json({
      error: check.reason,
      suggestion: check.replacementSuggestion
    });
  }
  try {
    const model = resolveModel(parsed.data.model);
    const { data, durationMs } = await callGeminiJSON({
      endpoint: "/api/gemini/ideas",
      model,
      systemInstruction: "Generate distinct, commercially viable microstock design concepts with zero trademarks, brand logos, celebrities, copyrighted characters, humans, animals, or idol/statue subjects.",
      input: JSON.stringify(parsed.data),
      schema: {
        type: "object",
        properties: {
          ideas: {
            type: "array",
            items: {
              type: "object",
              properties: {
                title: { type: "string" },
                visualDescription: { type: "string" },
                composition: { type: "string" },
                colorPalette: { type: "array", items: { type: "string" } },
                backgroundSuggestion: { type: "string" },
                style: { type: "string" },
                buyerUseCase: { type: "string" },
                targetMarketplace: { type: "string" },
                primaryKeywords: { type: "array", items: { type: "string" } },
                longTailKeywords: { type: "array", items: { type: "string" } },
                seoTitle: { type: "string" },
                suggestedDescription: { type: "string" },
                priority: { type: "string", enum: ["High", "Medium", "Low"] },
                generationPrompt: { type: "string" }
              },
              required: [
                "title",
                "visualDescription",
                "composition",
                "colorPalette",
                "backgroundSuggestion",
                "style",
                "buyerUseCase",
                "targetMarketplace",
                "primaryKeywords",
                "longTailKeywords",
                "seoTitle",
                "suggestedDescription",
                "priority",
                "generationPrompt"
              ]
            }
          }
        },
        required: ["ideas"]
      }
    });
    const rejectedItems = [];
    const safeIdeas = (data.ideas || []).filter((idea) => {
      const compliance = checkContentCompliance(`${idea.title} ${idea.visualDescription} ${idea.seoTitle}`);
      if (!compliance.compliant) {
        rejectedItems.push(`${idea.title} (${compliance.matchedTerms.join(", ")})`);
        return false;
      }
      return true;
    }).map((idea) => ({
      ...idea,
      primaryKeywords: filterCompliantKeywords(idea.primaryKeywords || []).accepted,
      longTailKeywords: filterCompliantKeywords(idea.longTailKeywords || []).accepted
    }));
    res.json({
      ideas: safeIdeas,
      rejectedItems,
      model,
      durationMs
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
var seoSchema = z.object({
  model: z.string().optional(),
  marketplace: z.enum(["Adobe Stock", "Shutterstock", "Freepik", "Vecteezy"]),
  assetType: z.enum(["image", "vector", "illustration"]),
  concept: z.string().min(4).max(400),
  buyerIntent: z.string().max(160).default("Commercial advertising & editorial design"),
  language: z.string().max(40).default("English")
});
app.post("/api/gemini/seo", rateLimitAI, async (req, res) => {
  const parsed = seoSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid SEO generator input." });
  const check = checkContentCompliance(parsed.data.concept);
  if (!check.compliant) {
    return res.status(422).json({
      error: check.reason,
      suggestion: check.replacementSuggestion
    });
  }
  try {
    const model = resolveModel(parsed.data.model);
    const { data, durationMs } = await callGeminiJSON({
      endpoint: "/api/gemini/seo",
      model,
      systemInstruction: "Generate accurate, marketplace-compliant microstock metadata for the specified marketplace (Adobe Stock: crisp title <=70 chars, 25-35 ordered keywords; Shutterstock: descriptive title <=200 chars, clean tags; Freepik/Vecteezy: concise commercial title & style tags). Avoid keyword stuffing, trademarks, brand names, humans, animals, or idols.",
      input: JSON.stringify(parsed.data),
      schema: {
        type: "object",
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          keywords: { type: "array", items: { type: "string" } },
          longTailKeywords: { type: "array", items: { type: "string" } },
          relatedPhrases: { type: "array", items: { type: "string" } },
          commercialKeywords: { type: "array", items: { type: "string" } },
          complianceNote: { type: "string" }
        },
        required: ["title", "description", "keywords", "longTailKeywords", "relatedPhrases", "commercialKeywords", "complianceNote"]
      }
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
        commercialKeywords: com.accepted
      },
      rejectedKeywords: [...kw.rejected, ...lt.rejected, ...rel.rejected, ...com.rejected].map((r) => r.keyword),
      model,
      durationMs
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Microstock Intelligence server running on http://localhost:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
