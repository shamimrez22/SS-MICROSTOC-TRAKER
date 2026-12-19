import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardPlus,
  Copy,
  Flame,
  Image as ImageIcon,
  Pause,
  PenTool,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
} from 'lucide-react';
import { MicrostockEvent } from '../types';

export interface EvergreenNiche {
  id: string;
  title: string;
  subtitle: string;
  demandTag: string;
  imageConcept: string;
  vectorConcept: string;
  illustrationConcept: string;
  keywords: string[];
  useCases: string;
  searchQuery: string;
}

const EVERGREEN_NICHES: EvergreenNiche[] = [
  {
    id: 'minimalist-backgrounds',
    title: 'MINIMALIST ABSTRACT BACKGROUNDS',
    subtitle: 'CLEAN GEOMETRIC & SOFT SHADOW COMPOSITIONS',
    demandTag: '365D HIGH VOLUME',
    imageConcept: 'SOFT SUNLIT ARCH SHADOWS ON WARM SAND PLASTER WALL WITH WIDE COPY SPACE',
    vectorConcept: 'SCALABLE ORGANIC CURVE & ARCH GRADIENT BACKDROPS IN EARTHY TONES',
    illustrationConcept: 'TACTILE GOUACHE & PAPER-GRAIN ABSTRACT EDITORIAL POSTER SET',
    keywords: [
      'minimalist background',
      'abstract texture',
      'copy space',
      'warm beige',
      'modern backdrop',
      'shadow overlay',
      'editorial design',
      'clean aesthetic',
    ],
    useCases: 'WEBSITES · ADS · PACKAGING',
    searchQuery: 'minimalist abstract background no people',
  },
  {
    id: 'botanical-flat-lay',
    title: 'BOTANICAL FLAT LAY TEXTURES',
    subtitle: 'DRIED LEAVES, STEMS & NATURAL LINEN STAGING',
    demandTag: 'YEAR-ROUND BUYERS',
    imageConcept: 'OVERHEAD EUCALYPTUS & OLIVE BRANCHES ON IVORY LINEN WITH NATURAL LIGHT',
    vectorConcept: 'SEAMLESS BOTANICAL LINE-ART LEAF & WREATH PATTERN COLLECTION',
    illustrationConcept: 'WATERCOLOR HERBARIUM STEMS ON TEXTURED COTTON PAPER',
    keywords: [
      'botanical flat lay',
      'eucalyptus leaves',
      'natural linen',
      'organic background',
      'spa aesthetic',
      'eco packaging',
      'minimal plant',
      'herbal texture',
    ],
    useCases: 'SKINCARE · ECO BRANDS · PRINT',
    searchQuery: 'botanical flat lay linen background',
  },
  {
    id: 'luxury-marble-gold',
    title: 'LUXURY MARBLE & GOLD FOIL',
    subtitle: 'PREMIUM STONE, METALLIC VEINS & TEXTURES',
    demandTag: 'HIGH ROYALTY NICHE',
    imageConcept: 'DARK OBSIDIAN SLATE WITH FINE BRUSHED GOLD VEINS MACRO LIGHTING',
    vectorConcept: 'SEAMLESS LIQUID MARBLE & METALLIC FOIL SWATCH BACKGROUNDS',
    illustrationConcept: 'ART-DECO GOLD LINEWORK OVER EMERALD & CHARCOAL STONE',
    keywords: [
      'marble texture',
      'gold foil',
      'luxury background',
      'dark slate',
      'metallic veins',
      'premium banner',
      'elegant abstract',
      'packaging texture',
    ],
    useCases: 'COSMETICS · INVITATIONS · LUXURY',
    searchQuery: 'luxury marble gold foil background',
  },
  {
    id: 'coffee-cafe-still-life',
    title: 'COFFEE & CAFE STILL LIFE',
    subtitle: 'CERAMIC CUPS, BEANS & WARM TABLETOPS',
    demandTag: 'TOP COMMERCIAL',
    imageConcept: 'ESPRESSO CUP, ROASTED BEANS & LINEN NAPKIN ON WALNUT TABLE TOP VIEW',
    vectorConcept: 'CAFE MENU ICON SET: POUR-OVER, BEANS, CROISSANT & MUG',
    illustrationConcept: 'WARM EDITORIAL COFFEE SHOP STILL LIFE WITH STEAM LINES',
    keywords: [
      'coffee flat lay',
      'ceramic mug',
      'roasted beans',
      'cafe menu',
      'morning aesthetic',
      'warm wood',
      'no people',
      'artisan coffee',
    ],
    useCases: 'CAFES · MENUS · FOOD BLOGS',
    searchQuery: 'coffee flat lay wooden table no people',
  },
  {
    id: 'clean-3d-podiums',
    title: 'MINIMALIST 3D PODIUM STAGES',
    subtitle: 'PRODUCT DISPLAY PEDESTALS & STUDIO LIGHT',
    demandTag: 'RISING AD DEMAND',
    imageConcept: 'GEOMETRIC TERRACOTTA & STONE CYLINDER PODIUM WITH SOFT STUDIO SHADOWS',
    vectorConcept: 'LAYERED ISOMETRIC DISPLAY STAGE TEMPLATES WITH SPOTLIGHTS',
    illustrationConcept: 'PASTEL ARCHITECTURAL ARCHWAY PRODUCT SHOWCASE SCENE',
    keywords: [
      'product podium',
      '3d pedestal',
      'display stage',
      'cosmetic mockup',
      'studio lighting',
      'minimal arch',
      'shadow background',
      'ecommerce stage',
    ],
    useCases: 'E-COMMERCE · SKINCARE · MOCKUPS',
    searchQuery: 'minimalist podium display background',
  },
  {
    id: 'eco-packaging-sustainable',
    title: 'SUSTAINABLE ECO PACKAGING',
    subtitle: 'KRAFT PAPER, GLASS JARS & ZERO-WASTE PROPS',
    demandTag: 'EVERGREEN ESG',
    imageConcept: 'UNBRANDED KRAFT BOXES, AMBER GLASS BOTTLE & BAMBOO TRAY ON STONE',
    vectorConcept: 'RECYCLING, LEAF BADGE & ZERO-WASTE MINIMAL ICON PACK',
    illustrationConcept: 'FLAT EDITORIAL SUSTAINABLE PACKAGING & GREEN ENERGY SET',
    keywords: [
      'eco packaging',
      'kraft paper',
      'zero waste',
      'amber bottle',
      'sustainable brand',
      'organic mockup',
      'recyclable icon',
      'green design',
    ],
    useCases: 'ESG · PACKAGING · RETAIL',
    searchQuery: 'eco packaging kraft paper flat lay',
  },
  {
    id: 'geometric-tech-patterns',
    title: 'GEOMETRIC TECH PATTERNS',
    subtitle: 'ABSTRACT DATA GRIDS, WAVES & NEON LINES',
    demandTag: 'B2B TECH STAPLE',
    imageConcept: 'DARK GLASS PRISM REFRACTING AMBER & CYAN LIGHT RAYS ABSTRACT MACRO',
    vectorConcept: 'SEAMLESS CIRCUIT, ISOMETRIC MESH & GLOWING WAVE BACKGROUNDS',
    illustrationConcept: 'FUTURISTIC ARCHITECTURAL WIREFRAME HORIZON COMPOSITION',
    keywords: [
      'tech background',
      'abstract wave',
      'geometric grid',
      'digital banner',
      'cyber texture',
      'modern gradient',
      'saas backdrop',
      'futuristic lines',
    ],
    useCases: 'SAAS · FINTECH · KEYNOTES',
    searchQuery: 'abstract geometric technology background',
  },
];

export interface QueueEventEntry {
  event: MicrostockEvent;
  daysUntil: number;
}

interface DailyVideoDisplaysProps {
  todayISO: string;
  focusEvent: MicrostockEvent | null;
  daysUntilFocus: number;
  queueEvents?: QueueEventEntry[];
  onAddEventTasks: (event: MicrostockEvent) => void;
  onSearchTopic: (topic: string) => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

interface SlideItem {
  id: string;
  label: string;
  headline: string;
  body: string;
  subline?: string;
  icon: 'event' | 'evergreen' | 'image' | 'vector' | 'keywords';
  keywords?: string[];
}

function getDayOfYear(iso: string): number {
  const parts = iso.split('-').map(Number);
  const d = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
  const start = new Date(d.getFullYear(), 0, 0);
  return Math.floor((d.getTime() - start.getTime()) / 86_400_000);
}

function formatLocalDateLabel(iso: string): string {
  const parts = iso.split('-').map(Number);
  const d = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
  return d
    .toLocaleDateString('en-US', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })
    .toUpperCase();
}

interface IndependentWhiteSliderProps {
  accent: 'orange' | 'emerald';
  headerTitle: string;
  dateBadge: string;
  slides: SlideItem[];
  intervalMs: number;
  primaryButton?: { label: string; onClick: () => void; icon: 'plan' | 'niche' };
  searchButton: { label: string; onClick: () => void };
  onCopyKeyword: (kw: string) => void;
  onCopyAllKeywords: (label: string, kws: string[]) => void;
}

function IndependentWhiteSlider({
  accent,
  headerTitle,
  dateBadge,
  slides,
  intervalMs,
  primaryButton,
  searchButton,
  onCopyKeyword,
  onCopyAllKeywords,
}: IndependentWhiteSliderProps) {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [hovered, setHovered] = useState(false);

  // Clamp index if slides change
  const safeIndex = active % slides.length;

  useEffect(() => {
    if (!playing || hovered || slides.length <= 1) return;
    const timer = setInterval(() => {
      setActive((prev) => (prev + 1) % slides.length);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [playing, hovered, slides.length, intervalMs]);

  const isOrange = accent === 'orange';
  const styles = isOrange
    ? {
        border: 'border-orange-200',
        topBar: 'bg-orange-50/90 border-orange-200/80',
        accentText: 'text-orange-600',
        badge: 'bg-orange-100 text-orange-700 border-orange-300',
        btnPrimary: 'bg-orange-500 hover:bg-orange-600 text-white shadow-sm',
        dotActive: 'w-7 bg-orange-500',
        tagHover: 'hover:bg-orange-500 hover:text-white hover:border-orange-500',
        iconBox: 'bg-orange-100 text-orange-600 border-orange-200',
        ring: 'border-orange-200/70',
      }
    : {
        border: 'border-emerald-200',
        topBar: 'bg-emerald-50/90 border-emerald-200/80',
        accentText: 'text-emerald-700',
        badge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
        btnPrimary: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm',
        dotActive: 'w-7 bg-emerald-600',
        tagHover: 'hover:bg-emerald-600 hover:text-white hover:border-emerald-600',
        iconBox: 'bg-emerald-100 text-emerald-700 border-emerald-200',
        ring: 'border-emerald-200/70',
      };

  const renderIcon = (kind: SlideItem['icon']) => {
    if (kind === 'image') return <ImageIcon className="w-4 h-4" />;
    if (kind === 'vector') return <PenTool className="w-4 h-4" />;
    if (kind === 'keywords') return <Tag className="w-4 h-4" />;
    if (kind === 'evergreen') return <Sparkles className="w-4 h-4" />;
    return <Flame className="w-4 h-4" />;
  };

  return (
    <article
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`bg-white text-stone-900 border-2 ${styles.border} rounded-2xl overflow-hidden flex flex-col shadow-[0_12px_32px_-12px_rgba(0,0,0,0.45)]`}
    >
      {/* Top Bar */}
      <div className={`px-4 py-2.5 border-b ${styles.topBar} flex items-center justify-between gap-2`}>
        <div className={`inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-extrabold tracking-wide min-w-0 ${styles.accentText}`}>
          {isOrange ? <Flame className="w-3.5 h-3.5 shrink-0" /> : <Sparkles className="w-3.5 h-3.5 shrink-0" />}
          <span className="truncate">{headerTitle}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className={`px-2 py-0.5 rounded-md border text-[9px] font-mono font-extrabold ${styles.badge}`}>
            {dateBadge}
          </span>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? 'Pause slider' : 'Play slider'}
            className="w-6 h-6 rounded-md bg-white border border-stone-300 hover:border-stone-500 text-stone-700 flex items-center justify-center"
          >
            {playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 ml-0.5" />}
          </button>
        </div>
      </div>

      {/* Independent White Slide Viewport */}
      <div className="relative overflow-hidden flex-1 min-h-[208px] bg-white">
        {/* Subtle decorative corner ring */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -right-12 -bottom-16 w-44 h-44 rounded-full border-2 ${styles.ring}`}
        />

        {/* Prev Arrow */}
        <button
          type="button"
          onClick={() => setActive((prev) => (prev - 1 + slides.length) % slides.length)}
          aria-label="Previous slide"
          className="absolute left-2 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white/95 hover:bg-stone-900 text-stone-700 hover:text-white border border-stone-300 flex items-center justify-center shadow-sm transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {/* Next Arrow */}
        <button
          type="button"
          onClick={() => setActive((prev) => (prev + 1) % slides.length)}
          aria-label="Next slide"
          className="absolute right-2 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white/95 hover:bg-stone-900 text-stone-700 hover:text-white border border-stone-300 flex items-center justify-center shadow-sm transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        {/* Horizontal Slide Track */}
        <div
          className="flex h-full transition-transform duration-600 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `translateX(-${safeIndex * 100}%)` }}
        >
          {slides.map((slide) => (
            <div
              key={slide.id}
              className="w-full shrink-0 px-11 py-4 flex flex-col justify-center gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2">
                  <span className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${styles.iconBox}`}>
                    {renderIcon(slide.icon)}
                  </span>
                  <span className={`text-[10px] font-extrabold tracking-widest ${styles.accentText}`}>
                    {slide.label}
                  </span>
                </div>
                {slide.keywords && slide.keywords.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onCopyAllKeywords(isOrange ? 'EVENT' : 'EVERGREEN', slide.keywords!)
                    }
                    className={`text-[9px] font-extrabold inline-flex items-center gap-1 ${styles.accentText} hover:underline`}
                  >
                    <Copy className="w-3 h-3" /> COPY ALL
                  </button>
                )}
              </div>

              <h2 className="text-lg sm:text-xl font-extrabold text-stone-900 leading-tight tracking-tight">
                {slide.headline}
              </h2>

              {slide.body && (
                <p className="text-xs font-bold text-stone-700 leading-relaxed line-clamp-3">
                  {slide.body}
                </p>
              )}

              {slide.keywords && slide.keywords.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {slide.keywords.slice(0, 8).map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => onCopyKeyword(kw)}
                      title="Click to copy keyword"
                      className={`px-2 py-1 rounded-md bg-stone-100 border border-stone-300 text-[9px] font-extrabold text-stone-800 transition-colors ${styles.tagHover}`}
                    >
                      {kw}
                    </button>
                  ))}
                </div>
              )}

              {slide.subline && (
                <div className="text-[10px] font-mono font-bold text-stone-500 pt-0.5">
                  {slide.subline}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Controls: Dots + Action Buttons */}
      <div className="px-4 py-2.5 bg-stone-50 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {slides.map((slide, idx) => (
            <button
              key={`dot-${slide.id}`}
              type="button"
              onClick={() => setActive(idx)}
              aria-label={`Slide ${idx + 1}: ${slide.label}`}
              className={`h-2 rounded-full transition-all duration-300 ${
                idx === safeIndex ? styles.dotActive : 'w-2 bg-stone-300 hover:bg-stone-400'
              }`}
            />
          ))}
          <span className="ml-1.5 text-[10px] font-mono font-bold text-stone-500">
            {String(safeIndex + 1).padStart(2, '0')}/{String(slides.length).padStart(2, '0')}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {primaryButton && (
            <button
              type="button"
              onClick={primaryButton.onClick}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 transition-colors ${styles.btnPrimary}`}
            >
              {primaryButton.icon === 'plan' ? (
                <ClipboardPlus className="w-3 h-3" />
              ) : (
                <RefreshCw className="w-3 h-3" />
              )}
              {primaryButton.label}
            </button>
          )}
          <button
            type="button"
            onClick={searchButton.onClick}
            className="px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-[10px] font-extrabold inline-flex items-center gap-1 transition-colors"
          >
            <Search className="w-3 h-3" />
            {searchButton.label}
          </button>
        </div>
      </div>
    </article>
  );
}

export function DailyVideoDisplays({
  todayISO,
  focusEvent,
  daysUntilFocus,
  onAddEventTasks,
  onSearchTopic,
  onNotify,
}: DailyVideoDisplaysProps) {
  const startIdx = useMemo(() => getDayOfYear(todayISO) % EVERGREEN_NICHES.length, [todayISO]);
  const [nicheOffset, setNicheOffset] = useState(0);
  const activeNiche = EVERGREEN_NICHES[(startIdx + nicheOffset) % EVERGREEN_NICHES.length];
  const localTodayLabel = useMemo(() => formatLocalDateLabel(todayISO), [todayISO]);

  // LEFT SLIDER: ONLY TODAY'S EVENT — loops through its overview, image, vector, illustration & keywords!
  const eventSlides: SlideItem[] = useMemo(() => {
    if (!focusEvent) {
      return [
        {
          id: 'ev-empty',
          label: '01 / 01 · TODAY EVENT BRIEF',
          headline: 'SYNC LIVE HOLIDAYS',
          body: 'NO ACTIONABLE EVENT IS LOADED FOR TODAY. CLICK SYNC LIVE HOLIDAYS AT THE TOP TO LOAD OFFICIAL UPCOMING DATES.',
          icon: 'event',
        },
      ];
    }

    const allEventKeywords = Array.from(
      new Set([
        ...focusEvent.imageKeywords,
        ...focusEvent.vectorKeywords,
        ...focusEvent.illustrationKeywords,
      ])
    ).slice(0, 8);

    return [
      {
        id: 'ev-overview',
        label: '01 · TODAY EVENT FOCUS',
        headline: focusEvent.name,
        body: focusEvent.description || `START ${focusEvent.name} ASSETS TODAY SO THEY GET APPROVED BEFORE ${focusEvent.date}.`,
        subline: `${daysUntilFocus} DAYS LEFT · EVENT DATE ${focusEvent.date}`,
        icon: 'event',
      },
      {
        id: 'ev-image',
        label: '02 · IMAGE / PHOTO TO CREATE',
        headline: `${focusEvent.name} PHOTO`,
        body: focusEvent.imageConcepts[0] || `CLEAN ${focusEvent.name} FLAT LAY WITH COPY SPACE AND ZERO PEOPLE.`,
        subline: 'RULE: ZERO HUMANS · ZERO ANIMALS · ZERO IDOLS',
        icon: 'image',
        keywords: focusEvent.imageKeywords.slice(0, 5),
      },
      {
        id: 'ev-vector',
        label: '03 · VECTOR (EPS / SVG)',
        headline: `${focusEvent.name} VECTOR`,
        body: focusEvent.vectorConcepts[0] || `SCALABLE ${focusEvent.name} SEAMLESS PATTERN & BANNER FRAME.`,
        subline: 'EXPORT EPS 10 + HIGH-RES JPG PREVIEW',
        icon: 'vector',
        keywords: focusEvent.vectorKeywords.slice(0, 5),
      },
      {
        id: 'ev-keywords',
        label: `04 · EVENT KEYWORDS (${allEventKeywords.length})`,
        headline: `${focusEvent.name} TAGS`,
        body: '',
        keywords: allEventKeywords,
        subline: 'CLICK ANY TAG TO COPY FOR ADOBE / SHUTTERSTOCK / FREEPIK',
        icon: 'keywords',
      },
    ];
  }, [focusEvent, daysUntilFocus]);

  // RIGHT SLIDER: ONLY TODAY'S EVERGREEN NICHE — loops independently through its ideas & all 8 keywords!
  const evergreenSlides: SlideItem[] = useMemo(
    () => [
      {
        id: `${activeNiche.id}-overview`,
        label: '01 · TODAY EVERGREEN NICHE',
        headline: activeNiche.title,
        body: activeNiche.subtitle,
        subline: `${activeNiche.demandTag} · ${activeNiche.useCases}`,
        icon: 'evergreen',
      },
      {
        id: `${activeNiche.id}-image`,
        label: '02 · IMAGE / PHOTO IDEA',
        headline: 'PHOTO SHOT FOR TODAY',
        body: activeNiche.imageConcept,
        subline: 'KEEP 60% CLEAN COPY SPACE · NO TEXT OR LOGOS',
        icon: 'image',
        keywords: activeNiche.keywords.slice(0, 4),
      },
      {
        id: `${activeNiche.id}-vector`,
        label: '03 · VECTOR & ILLUSTRATION',
        headline: 'VECTOR + ART ANGLES',
        body: `VECTOR: ${activeNiche.vectorConcept} — ART: ${activeNiche.illustrationConcept}`,
        subline: 'SELLS YEAR-ROUND ACROSS ALL 8 MARKETPLACES',
        icon: 'vector',
      },
      {
        id: `${activeNiche.id}-keywords`,
        label: `04 · EVERGREEN KEYWORDS (${activeNiche.keywords.length})`,
        headline: 'ALL BUYER KEYWORDS',
        body: '',
        keywords: activeNiche.keywords,
        subline: 'CLICK ANY TAG TO COPY · USE NEXT NICHE TO SWITCH',
        icon: 'keywords',
      },
    ],
    [activeNiche]
  );

  const handleCopyKeyword = (kw: string) => {
    navigator.clipboard?.writeText(kw);
    onNotify(`COPIED: "${kw.toUpperCase()}"`, 'success');
  };

  const handleCopyAllKeywords = (label: string, kws: string[]) => {
    if (kws.length === 0) return;
    navigator.clipboard?.writeText(kws.join(', '));
    onNotify(`COPIED ${kws.length} ${label} KEYWORDS.`, 'success');
  };

  return (
    <section
      aria-label="Today Event and Evergreen Independent Sliders"
      className="grid grid-cols-1 xl:grid-cols-2 gap-4"
    >
      {/* LEFT INDEPENDENT WHITE SLIDER — TODAY'S EVENT ONLY */}
      <IndependentWhiteSlider
        accent="orange"
        headerTitle={`TODAY'S EVENT · ${focusEvent?.name || 'NONE'}`}
        dateBadge={localTodayLabel}
        slides={eventSlides}
        intervalMs={4200}
        primaryButton={
          focusEvent
            ? { label: 'ADD TO PLAN', onClick: () => onAddEventTasks(focusEvent), icon: 'plan' }
            : undefined
        }
        searchButton={{
          label: 'SEARCH MARKET',
          onClick: () => onSearchTopic(focusEvent?.name || 'Australia Day'),
        }}
        onCopyKeyword={handleCopyKeyword}
        onCopyAllKeywords={handleCopyAllKeywords}
      />

      {/* RIGHT INDEPENDENT WHITE SLIDER — TODAY'S EVERGREEN NICHE ONLY */}
      <IndependentWhiteSlider
        accent="emerald"
        headerTitle={`TODAY'S EVERGREEN · ${activeNiche.title}`}
        dateBadge={localTodayLabel}
        slides={evergreenSlides}
        intervalMs={5700}
        primaryButton={{
          label: 'NEXT NICHE',
          onClick: () => setNicheOffset((n) => n + 1),
          icon: 'niche',
        }}
        searchButton={{
          label: 'SEARCH NICHE',
          onClick: () => onSearchTopic(activeNiche.searchQuery),
        }}
        onCopyKeyword={handleCopyKeyword}
        onCopyAllKeywords={handleCopyAllKeywords}
      />
    </section>
  );
}
