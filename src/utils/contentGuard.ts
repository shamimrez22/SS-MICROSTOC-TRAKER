/**
 * Permanent Global Content Exclusion Engine
 * Enforces NO humans, NO animals, and NO idols/statues across every module.
 */

export interface ContentCheckResult {
  compliant: boolean;
  violationType: 'human' | 'animal' | 'idol' | null;
  matchedTerms: string[];
  reason: string | null;
  replacementSuggestion: string | null;
}

const PROHIBITED_HUMAN_TERMS = [
  'human', 'humans', 'person', 'people', 'man', 'men', 'woman', 'women',
  'boy', 'boys', 'girl', 'girls', 'child', 'children', 'kid', 'kids', 'baby', 'babies',
  'portrait', 'portraits', 'face', 'faces', 'headshot', 'selfie', 'smiling person',
  'crowd', 'crowds', 'spectator', 'spectators', 'audience', 'athlete', 'athletes',
  'player', 'players', 'runner', 'runners', 'model', 'models', 'fashion model',
  'body', 'hand', 'hands', 'foot', 'feet', 'finger', 'fingers', 'arm', 'arms', 'leg', 'legs',
  'silhouette of a', 'human silhouette', 'couple', 'family', 'families', 'friend', 'friends',
  'worker', 'workers', 'doctor', 'nurse', 'teacher', 'student', 'students', 'chef',
  'celebrity', 'character', 'characters', 'avatar', 'anatomy', 'skeleton', 'skull',
  'businessman', 'businesswoman', 'entrepreneur', 'executive', 'customer', 'bride', 'groom',
  'santa', 'santa claus', 'snowman face', 'fairy', 'angel', 'mermaid', 'superhero',
  'lifestyle photo', 'group of', 'team meeting', 'handshake', 'holding'
];

const PROHIBITED_ANIMAL_TERMS = [
  'animal', 'animals', 'dog', 'dogs', 'puppy', 'puppies', 'cat', 'cats', 'kitten', 'kittens',
  'pet', 'pets', 'bird', 'birds', 'eagle', 'owl', 'dove', 'sparrow', 'flamingo', 'swan',
  'wildlife', 'lion', 'tiger', 'bear', 'wolf', 'fox', 'deer', 'reindeer', 'elk', 'moose',
  'horse', 'horses', 'cow', 'cows', 'sheep', 'lamb', 'goat', 'pig', 'chicken', 'rooster',
  'duck', 'rabbit', 'bunny', 'bunnies', 'squirrel', 'mouse', 'mice', 'rat', 'hamster',
  'fish', 'fishes', 'salmon', 'shark', 'whale', 'dolphin', 'octopus', 'jellyfish', 'crab',
  'lobster', 'marine life', 'turtle', 'tortoise', 'frog', 'snake', 'lizard', 'reptile',
  'dinosaur', 'insect', 'insects', 'bee', 'bees', 'butterfly', 'butterflies', 'ladybug',
  'dragonfly', 'beetle', 'ant', 'ants', 'spider', 'paw', 'feather', 'safari', 'zoo',
  'farm animal', 'livestock', 'elephant', 'giraffe', 'zebra', 'monkey', 'penguin', 'panda',
  'koala', 'kangaroo', 'turkey'
];

const PROHIBITED_IDOL_TERMS = [
  'idol', 'idols', 'statue', 'statues', 'sculpture of', 'figurine', 'bust of',
  'deity', 'goddess statue', 'buddha statue', 'mannequin', 'totem', 'gargoyle',
  'monument figure', 'wax figure', 'angel statue', 'god statue'
];

// False-positive allowlist for legitimate object/botanical/commercial phrases
const SAFE_COMPOUND_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bbird'?s[\s-]?eye\s+view\b/gi, 'top-down aerial view'],
  [/\bbirdhouse\b/gi, 'wooden garden shelter'],
  [/\bbusiness\s+model\b/gi, 'commercial framework'],
  [/\b3d\s+model\b/gi, '3d render'],
  [/\bcolor\s+model\b/gi, 'color scheme'],
  [/\bproduct\s+model\b/gi, 'product mockup'],
  [/\bhand[\s-]?drawn\b/gi, 'illustrated'],
  [/\bhand[\s-]?crafted\b/gi, 'artisan'],
  [/\bhandmade\b/gi, 'artisan'],
  [/\bsecond[\s-]?hand\b/gi, 'pre-owned'],
  [/\bhorse[\s-]?shoe\b/gi, 'lucky charm'],
  [/\bfoxglove\b/gi, 'botanical bloom'],
  [/\bdragonfly\s+blue\b/gi, 'teal blue'],
  [/\bcoworking\b/gi, 'modern office'],
  [/\bcathedral\b/gi, 'historic stone arch'],
  [/\bcatwalk\b/gi, 'stage'],
  [/\barmenian\b/gi, 'regional'],
  [/\bharmony\b/gi, 'balance'],
  [/\bdocumentary\b/gi, 'editorial'],
  [/\bmanagement\b/gi, 'planning'],
  [/\bpermanent\b/gi, 'lasting'],
  [/\bhumanitarian\b/gi, 'community'],
  [/\bwoman'?s\s+day\b/gi, 'march floral celebration'],
  [/\binternational\s+women'?s\s+day\b/gi, 'march floral celebration'],
  [/\bfather'?s\s+day\b/gi, 'june gift objects'],
  [/\bmother'?s\s+day\b/gi, 'may floral bouquet'],
  [/\bchildren'?s\s+day\b/gi, 'stationery and toy objects'],
  [/\bmen'?s\s+health\b/gi, 'medical equipment'],
  [/\bpeople-free\b/gi, 'empty'],
  [/\bno\s+people\b/gi, 'empty'],
  [/\bno\s+humans\b/gi, 'object-only'],
  [/\bno\s+animals\b/gi, 'object-only'],
  [/\bno\s+hands\b/gi, 'object-only'],
  [/\bno\s+statues\b/gi, 'architectural'],
  [/\bno\s+idols\b/gi, 'ornamental'],
  [/\bwithout\s+people\b/gi, 'empty'],
  [/\bwithout\s+humans\b/gi, 'object-only'],
  [/\bwithout\s+animals\b/gi, 'object-only'],
  [/\bzero\s+people\b/gi, 'empty'],
  [/\bzero\s+animals\b/gi, 'object-only'],
  [/\bzero\s+humans\b/gi, 'object-only'],
  [/\bantiviral\b/gi, 'clinical'],
  [/\bantique\b/gi, 'vintage'],
  [/\bpresentation\b/gi, 'slide'],
  [/\bmanufacturing\b/gi, 'industrial'],
  [/\barmchair\b/gi, 'lounge chair'],
  [/\bfootnote\b/gi, 'note'],
  [/\bfishbowl\b/gi, 'glass vessel'],
  [/\blegend\b/gi, 'key'],
  [/\belegance\b/gi, 'refinement'],
  [/\bminimal\b/gi, 'clean'],
  [/\bmanual\b/gi, 'guide'],
  [/\bcommand\b/gi, 'control'],
  [/\belement\b/gi, 'shape'],
  [/\bbearings\b/gi, 'mechanical parts'],
  [/\bmansard\b/gi, 'roofline'],
  [/\bmantle\b/gi, 'shelf'],
  [/\bformat\b/gi, 'file'],
  [/\bkidney\b/gi, 'bean'],
  [/\bbeauty\s+products\b/gi, 'cosmetic bottles'],
  [/\bpiggy\s+bank\b/gi, 'ceramic coin vessel'],
  [/\begg\b/gi, 'pastel sphere'],
  [/\beaster\s+egg\b/gi, 'painted oval ornament'],
];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findMatches(normalizedText: string, terms: string[]): string[] {
  const matched: string[] = [];
  for (const term of terms) {
    const regex = new RegExp(`\\b${escapeRegExp(term)}\\b`, 'i');
    if (regex.test(normalizedText)) {
      matched.push(term);
    }
  }
  return Array.from(new Set(matched));
}

export function checkContentCompliance(text: string): ContentCheckResult {
  if (!text || !text.trim()) {
    return {
      compliant: true,
      violationType: null,
      matchedTerms: [],
      reason: null,
      replacementSuggestion: null,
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
      violationType: 'human',
      matchedTerms: humanMatches,
      reason: `Blocked by permanent policy: contains prohibited human subject terms (${humanMatches.slice(0, 4).join(', ')}).`,
      replacementSuggestion: 'Reframe using commercial objects, flat lay compositions, product photography, architecture, botanical elements, or abstract backgrounds.',
    };
  }

  const animalMatches = findMatches(normalized, PROHIBITED_ANIMAL_TERMS);
  if (animalMatches.length > 0) {
    return {
      compliant: false,
      violationType: 'animal',
      matchedTerms: animalMatches,
      reason: `Blocked by permanent policy: contains prohibited animal subject terms (${animalMatches.slice(0, 4).join(', ')}).`,
      replacementSuggestion: 'Replace with botanical motifs, floral illustrations, geometric ornaments, seamless patterns, or seasonal decor objects.',
    };
  }

  const idolMatches = findMatches(normalized, PROHIBITED_IDOL_TERMS);
  if (idolMatches.length > 0) {
    return {
      compliant: false,
      violationType: 'idol',
      matchedTerms: idolMatches,
      reason: `Blocked by permanent policy: contains prohibited idol or statue terms (${idolMatches.slice(0, 4).join(', ')}).`,
      replacementSuggestion: 'Use geometric lanterns, architectural arches, abstract metallic forms, or decorative typography frames instead.',
    };
  }

  return {
    compliant: true,
    violationType: null,
    matchedTerms: [],
    reason: null,
    replacementSuggestion: null,
  };
}

export function filterCompliantKeywords(keywords: string[]): {
  accepted: string[];
  rejected: Array<{ keyword: string; check: ContentCheckResult }>;
} {
  const accepted: string[] = [];
  const rejected: Array<{ keyword: string; check: ContentCheckResult }> = [];
  const seen = new Set<string>();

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
