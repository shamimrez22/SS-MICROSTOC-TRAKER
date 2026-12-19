import { useMemo, useState } from 'react';
import {
  Bookmark,
  ClipboardPlus,
  Copy,
  ExternalLink,
  Search,
  Sparkles,
  Tag,
  TrendingUp,
} from 'lucide-react';
import {
  AssetType,
  DesignOpportunity,
  MarketplaceName,
  NavSectionId,
} from '../types';
import { ALL_MARKETPLACES, buildMarketplaceUrl } from '../utils/marketplaces';

interface GalleryViewProps {
  assetType: AssetType;
  designs: DesignOpportunity[];
  onToggleSave: (designId: string) => void;
  onAddToPlan: (design: DesignOpportunity) => void;
  onInspect: (design: DesignOpportunity) => void;
  onNavigateWithContext: (section: NavSectionId, topic: string, assetType: AssetType) => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

const META_BY_TYPE: Record<
  AssetType,
  { heading: string; subtitle: string; formatNote: string }
> = {
  image: {
    heading: 'IMAGE MARKET CONCEPTS',
    subtitle: 'COMMERCIAL PHOTOGRAPHY, FLAT LAYS, PRODUCT SETUPS, ISOLATED OBJECTS, AND 3D RENDERS.',
    formatNote: 'JPG · PNG · MOCKUP READY',
  },
  vector: {
    heading: 'VECTOR MARKET CONCEPTS',
    subtitle: 'SCALABLE EPS & SVG COLLECTIONS, BORDERS, SEAMLESS PATTERNS, ICONS, AND INFOGRAPHICS.',
    formatNote: 'EPS · SVG · AI · PNG',
  },
  illustration: {
    heading: 'ILLUSTRATION MARKET CONCEPTS',
    subtitle: 'EDITORIAL, BOTANICAL, ARCHITECTURAL, SEASONAL, AND CONCEPTUAL ARTWORK.',
    formatNote: 'AI · EPS · SVG · PNG · JPG',
  },
};

export function GalleryView({
  assetType,
  designs,
  onToggleSave,
  onAddToPlan,
  onInspect,
  onNavigateWithContext,
  onNotify,
}: GalleryViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [marketplaceFilter, setMarketplaceFilter] = useState<MarketplaceName | 'All'>('All');
  const [savedOnly, setSavedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'score' | 'demand' | 'competition' | 'recent'>('score');

  const meta = META_BY_TYPE[assetType];
  const scoped = useMemo(() => designs.filter((d) => d.assetType === assetType), [designs, assetType]);
  const categories = useMemo(
    () => ['All', ...Array.from(new Set(scoped.map((d) => d.category)))],
    [scoped]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = scoped.filter((d) => {
      if (savedOnly && !d.saved) return false;
      if (categoryFilter !== 'All' && d.category !== categoryFilter) return false;
      if (marketplaceFilter !== 'All' && !d.targetMarketplaces.includes(marketplaceFilter)) return false;
      if (
        q &&
        !`${d.title} ${d.category} ${d.eventName} ${d.keywords.join(' ')} ${d.countryRelevance.join(' ')}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'score') sorted.sort((a, b) => b.opportunityScore - a.opportunityScore);
    if (sortBy === 'demand') sorted.sort((a, b) => b.scoreBreakdown.demandEvidence - a.scoreBreakdown.demandEvidence);
    if (sortBy === 'competition') sorted.sort((a, b) => b.scoreBreakdown.competitionSafety - a.scoreBreakdown.competitionSafety);
    if (sortBy === 'recent') sorted.sort((a, b) => b.researchDate.localeCompare(a.researchDate));
    return sorted;
  }, [scoped, search, categoryFilter, marketplaceFilter, savedOnly, sortBy]);

  const handleCopyKeywords = (d: DesignOpportunity) => {
    const text = [...d.keywords, ...d.longTailKeywords].join(', ');
    navigator.clipboard?.writeText(text);
    onNotify(`COPIED ${d.keywords.length + d.longTailKeywords.length} BUYER KEYWORDS.`, 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <div className="text-xs font-bold text-blue-600">{meta.formatNote}</div>
          <h1 className="text-2xl font-extrabold text-slate-900">{meta.heading}</h1>
          <p className="text-xs font-medium text-slate-500 max-w-3xl">{meta.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateWithContext('idea-generator', `${meta.heading}`, assetType)}
          className="px-4 py-2.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl inline-flex items-center gap-2 whitespace-nowrap shrink-0 shadow-xs"
        >
          <Sparkles className="w-4 h-4" />
          GENERATE NEW CONCEPTS
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col xl:flex-row gap-3 xl:items-center xl:justify-between shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`SEARCH ${assetType.toUpperCase()} CONCEPTS...`}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white outline-none"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'ALL CATEGORIES' : c.toUpperCase()}
              </option>
            ))}
          </select>
          <select
            value={marketplaceFilter}
            onChange={(e) => setMarketplaceFilter(e.target.value as MarketplaceName | 'All')}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800"
          >
            <option value="All">ALL MARKETPLACES</option>
            {ALL_MARKETPLACES.map((mp) => (
              <option key={mp} value={mp}>{mp.toUpperCase()}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800"
          >
            <option value="score">SORT: HIGHEST SCORE</option>
            <option value="demand">SORT: DEMAND EVIDENCE</option>
            <option value="competition">SORT: LOW SATURATION</option>
            <option value="recent">SORT: LATEST RESEARCH</option>
          </select>
          <button
            type="button"
            onClick={() => setSavedOnly((v) => !v)}
            className={`px-3 py-2 text-xs font-bold rounded-xl border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              savedOnly
                ? 'bg-blue-50 border-blue-300 text-blue-700'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            SAVED ONLY
          </button>
        </div>
      </div>

      <div className="text-xs font-bold text-slate-500">
        SHOWING <span className="font-mono text-slate-900">{filtered.length}</span> OF{' '}
        <span className="font-mono">{scoped.length}</span> CONCEPTS
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3 shadow-xs">
          <p className="text-xs font-bold text-slate-600">NO CONCEPTS MATCH THE SELECTED FILTERS.</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategoryFilter('All');
              setMarketplaceFilter('All');
              setSavedOnly(false);
            }}
            className="px-4 py-2 text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded-xl"
          >
            RESET FILTERS
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-5">
          {filtered.map((design) => {
            const primaryQuery = design.keywords[0] || design.title;
            const targetMp = design.targetMarketplaces[0] || 'Adobe Stock';
            return (
              <article
                key={design.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col gap-3 shadow-xs hover:border-blue-300 transition-all"
              >
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-blue-600 truncate">{design.category}</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-mono tabular-nums shrink-0 ml-2">
                    SCORE {design.opportunityScore}
                  </span>
                </div>

                <h3 className="text-sm font-extrabold text-slate-900 leading-snug">
                  {design.title}
                </h3>

                <div className="text-[11px] font-semibold text-slate-500">
                  {design.eventName} · {design.countryRelevance.slice(0, 3).join(', ')}
                </div>

                <p className="text-xs font-medium text-slate-600 line-clamp-2 leading-relaxed">
                  {design.description}
                </p>

                <div className="grid grid-cols-2 gap-2 pt-2 text-[11px] border-t border-slate-100">
                  <div>
                    <div className="text-slate-400 font-bold">DEMAND</div>
                    <div className="text-slate-800 font-semibold mt-0.5">{design.demandIndicator}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-bold">COMPETITION</div>
                    <div className="text-slate-800 font-semibold mt-0.5">{design.competitionIndicator}</div>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono font-bold text-slate-700 truncate">
                    {design.keywords.slice(0, 3).join(', ')}
                  </span>
                  <a
                    href={buildMarketplaceUrl(targetMp, primaryQuery)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-blue-600 text-white text-[10px] font-bold inline-flex items-center gap-1 shrink-0 transition-colors"
                  >
                    SEARCH <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </div>

                <div className="mt-auto pt-3 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onInspect(design)}
                    className="px-2.5 py-1.5 text-[11px] font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                  >
                    DETAILS
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleSave(design.id)}
                    className={`px-2.5 py-1.5 text-[11px] font-bold rounded-lg border transition-colors inline-flex items-center gap-1 ${
                      design.saved
                        ? 'bg-blue-50 border-blue-300 text-blue-700'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Bookmark className="w-3 h-3" />
                    {design.saved ? 'SAVED' : 'SAVE'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddToPlan(design)}
                    className="px-2.5 py-1.5 text-[11px] font-bold bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg inline-flex items-center gap-1"
                  >
                    <ClipboardPlus className="w-3 h-3 text-blue-600" />
                    PLAN
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyKeywords(design)}
                    className="px-2.5 py-1.5 text-[11px] font-bold bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg inline-flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" />
                    COPY
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateWithContext('keywords', design.title, assetType)}
                    className="px-2.5 py-1.5 text-[11px] font-bold bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg inline-flex items-center gap-1"
                  >
                    <Tag className="w-3 h-3" />
                    KEYWORDS
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateWithContext('market-intel', design.category, assetType)}
                    className="px-2.5 py-1.5 text-[11px] font-bold bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg inline-flex items-center gap-1"
                  >
                    <TrendingUp className="w-3 h-3" />
                    RESEARCH
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
