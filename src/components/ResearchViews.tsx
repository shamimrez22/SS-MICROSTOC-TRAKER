import { useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Download,
  Globe,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  AssetType,
  DesignOpportunity,
  EventCategory,
  KeywordRecord,
  MarketplaceName,
  MicrostockEvent,
  NavSectionId,
  SavedKeywordCollection,
  SavedMarketResearch,
  SEORecord,
  UserPreferences,
} from '../types';
import { checkContentCompliance } from '../utils/contentGuard';
import { exportToCSV } from '../utils/exportUtils';
import { computeOpportunityScore } from '../utils/scoring';
import { getTodayISO } from '../utils/dateUtils';

const ALL_MARKETPLACES: MarketplaceName[] = [
  'Adobe Stock',
  'Shutterstock',
  'Freepik',
  'Vecteezy',
  'iStock',
  'Alamy',
  'Creative Fabrica',
  'Envato',
];

// ============================================================
// 1. SMART EVENT DISCOVERY
// ============================================================
interface EventDiscoveryProps {
  events: MicrostockEvent[];
  countries: string[];
  preferences: UserPreferences;
  onAddDiscoveredEvent: (event: MicrostockEvent) => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

export function EventDiscoveryView({
  events,
  countries,
  preferences,
  onAddDiscoveredEvent,
  onNotify,
}: EventDiscoveryProps) {
  const [country, setCountry] = useState(countries[0] || 'USA');
  const [month, setMonth] = useState('March');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<MicrostockEvent[]>([]);
  const [evidenceNote, setEvidenceNote] = useState('');
  const [filteredSummary, setFilteredSummary] = useState('');

  const runDiscovery = async (mode: 'new' | 'niche' | 'upcoming' | 'commercial' | 'country') => {
    setLoading(true);
    setError(null);
    setFilteredSummary('');
    try {
      const res = await fetch('/api/gemini/discover-events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: preferences.selectedGeminiModel,
          mode,
          country: mode === 'country' ? country : undefined,
          month,
          year: 2027,
          existingEventNames: events.map((e) => e.name),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Discovery request failed.');

      const today = getTodayISO();
      const mapped: MicrostockEvent[] = (json.events || []).map((ev: Record<string, unknown>, idx: number) => {
        const cr = Number(ev.commercialRelevance) || 76;
        const bi = Number(ev.buyerIntent) || 72;
        const cs = Number(ev.competitionSafety) || 70;
        const dd = Number(ev.designDifferentiation) || 78;
        const score = Math.round(cr * 0.3 + bi * 0.25 + cs * 0.25 + dd * 0.2);

        return {
          id: `evt-disc-${Date.now()}-${idx}`,
          name: String(ev.name || 'Discovered Occasion'),
          description: String(ev.description || ''),
          date: String(ev.date || '2027-05-15'),
          countries: Array.isArray(ev.countries) ? (ev.countries as string[]) : [country],
          region: String(ev.region || 'Global'),
          category: (ev.category as EventCategory) || 'Niche & Unusual',
          leadTimeDays: preferences.defaultLeadTimeDays,
          commercialRelevance: cr,
          buyerIntent: bi,
          competitionSafety: cs,
          designDifferentiation: dd,
          opportunityScore: score,
          confidence: 'Low',
          demandEvidence: String(ev.demandEvidence || 'AI suggestion — verify official date and demand.'),
          competitionNote: String(ev.competitionNote || 'Unverified competition indicator.'),
          recommendationReason: String(ev.recommendationReason || ''),
          marketplaces: (Array.isArray(ev.marketplaces) ? ev.marketplaces : ALL_MARKETPLACES) as MarketplaceName[],
          sourceName: String(ev.sourceName || 'Gemini AI Discovery'),
          sourceUrl: '',
          verificationStatus: 'AI Suggestion — Verify Date',
          lastChecked: today,
          nextReviewDate: today,
          imageKeywords: Array.isArray(ev.imageKeywords) ? (ev.imageKeywords as string[]) : [],
          vectorKeywords: Array.isArray(ev.vectorKeywords) ? (ev.vectorKeywords as string[]) : [],
          illustrationKeywords: Array.isArray(ev.illustrationKeywords) ? (ev.illustrationKeywords as string[]) : [],
          imageConcepts: Array.isArray(ev.imageConcepts) ? (ev.imageConcepts as string[]) : [],
          vectorConcepts: Array.isArray(ev.vectorConcepts) ? (ev.vectorConcepts as string[]) : [],
          illustrationConcepts: Array.isArray(ev.illustrationConcepts) ? (ev.illustrationConcepts as string[]) : [],
          isDiscovered: true,
          saved: false,
          productionProgress: 0,
        };
      });

      setResults(mapped);
      setEvidenceNote(json.evidenceLabel || 'AI Suggestion — Verify official date.');
      if (json.filteredCount && (json.filteredCount.concepts > 0 || json.filteredCount.keywords > 0)) {
        setFilteredSummary(
          `Content filter removed ${json.filteredCount.concepts} concept(s) and ${json.filteredCount.keywords} keyword(s) violating the zero human/animal/idol rule.`
        );
      }
      onNotify(`Discovered ${mapped.length} commercial event candidates.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Discovery failed.';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5 space-y-1">
        <div className="text-xs font-medium text-blue-600">Gemini Event Researcher · Verify Official Dates</div>
        <h1 className="text-2xl font-bold text-slate-900">Event Discovery</h1>
        <p className="text-sm text-slate-600 max-w-3xl">
          Discover overlooked niche observances, commercial occasions, and country-specific events beyond standard holidays — automatically filtered to exclude humans, animals, and idol imagery.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs text-slate-600 mb-1">Target Country</label>
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900"
            >
              {countries.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">Target Month</label>
            <select
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900"
            >
              {['January','February','March','April','May','June','July','August','September','October','November','December'].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'new', label: 'Discover New Events' },
            { id: 'niche', label: 'Discover Niche Events' },
            { id: 'upcoming', label: 'Discover Upcoming Events' },
            { id: 'commercial', label: 'Find Commercial Occasions' },
            { id: 'country', label: `Research ${country} Events` },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              disabled={loading}
              onClick={() => runDiscovery(btn.id as 'new' | 'niche' | 'upcoming' | 'commercial' | 'country')}
              className="px-3.5 py-2 text-xs font-semibold bg-slate-100 hover:bg-blue-600 hover:text-white text-blue-800 border border-slate-300 rounded-lg transition-colors inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {btn.label}
            </button>
          ))}
        </div>
        {error && <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">{error}</div>}
        {filteredSummary && <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">{filteredSummary}</div>}
      </div>

      {loading && (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
          Researching commercial events with Gemini and verifying content policy compliance...
        </div>
      )}

      {!loading && results.length > 0 && (
        <div className="space-y-4">
          <div className="text-xs text-amber-700">{evidenceNote}</div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {results.map((ev) => {
              const alreadyAdded = events.some((x) => x.name.toLowerCase() === ev.name.toLowerCase());
              return (
                <article key={ev.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-blue-600 font-medium">
                        {ev.category} · {ev.date} · {ev.countries.join(', ')}
                      </div>
                      <h3 className="text-lg font-semibold text-slate-900 mt-0.5">{ev.name}</h3>
                    </div>
                    <span className="font-mono text-sm font-bold text-emerald-700 shrink-0">
                      Est. {ev.opportunityScore}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">{ev.description}</p>
                  <div className="grid grid-cols-3 gap-2 text-[11px] bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <div>
                      <div className="text-blue-600 font-semibold mb-1">Image</div>
                      <div className="text-slate-700">{ev.imageConcepts[0] || '—'}</div>
                    </div>
                    <div>
                      <div className="text-blue-600 font-semibold mb-1">Vector</div>
                      <div className="text-slate-700">{ev.vectorConcepts[0] || '—'}</div>
                    </div>
                    <div>
                      <div className="text-blue-600 font-semibold mb-1">Illustration</div>
                      <div className="text-slate-700">{ev.illustrationConcepts[0] || '—'}</div>
                    </div>
                  </div>
                  <div className="mt-auto pt-2 border-t border-slate-200 flex items-center justify-between gap-3">
                    <span className="text-[11px] text-slate-500">{ev.verificationStatus} · {ev.sourceName}</span>
                    <button
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() => {
                        onAddDiscoveredEvent(ev);
                        onNotify(`Added "${ev.name}" to your Event Calendar.`, 'success');
                      }}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:bg-blue-50 disabled:text-slate-600 inline-flex items-center gap-1"
                    >
                      {alreadyAdded ? <><Check className="w-3.5 h-3.5" /> In Calendar</> : <><Plus className="w-3.5 h-3.5" /> Add to Calendar</>}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// 2. MARKET INTELLIGENCE (Independent per Asset Type + Marketplace Comparison)
// ============================================================
interface MarketIntelProps {
  savedResearch: SavedMarketResearch[];
  initialTopic?: string;
  initialAssetType?: AssetType;
  preferences: UserPreferences;
  onSaveResearch: (item: SavedMarketResearch) => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

export function MarketIntelligenceView({
  savedResearch,
  initialTopic = '',
  initialAssetType = 'image',
  preferences,
  onSaveResearch,
  onNotify,
}: MarketIntelProps) {
  const [assetType, setAssetType] = useState<AssetType>(initialAssetType);
  const [topic, setTopic] = useState(initialTopic || 'Minimalist travertine product podiums');
  const [country, setCountry] = useState('Global');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<SavedMarketResearch | null>(null);

  const handleResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = checkContentCompliance(topic);
    if (!check.compliant) {
      setError(`${check.reason} ${check.replacementSuggestion ?? ''}`);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/gemini/research-market', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: preferences.selectedGeminiModel,
          topic: topic.trim(),
          assetType,
          country,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Research request failed.');

      const record: SavedMarketResearch = {
        id: `res-${Date.now()}`,
        topic: topic.trim(),
        assetType,
        country,
        summary: json.research.summary,
        buyerUseCases: json.research.buyerUseCases || [],
        trendIndicators: json.research.trendIndicators || [],
        searchPhrases: json.research.searchPhrases || [],
        demandEvidence: json.research.demandEvidence || '',
        competitionIndicators: json.research.competitionIndicators || '',
        underservedAngles: json.research.underservedAngles || [],
        differentiationIdeas: json.research.differentiationIdeas || [],
        recommendedMarketplaces: (json.research.recommendedMarketplaces || ALL_MARKETPLACES) as MarketplaceName[],
        evidenceType: 'AI Research Suggestion',
        confidence: json.research.confidence || 'Low',
        sourceName: `Gemini (${json.model})`,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      setActiveResult(record);
      onSaveResearch(record);
      onNotify(`Saved ${assetType} market research for "${topic.trim()}".`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Market research failed.';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5 space-y-1">
        <div className="text-xs font-medium text-blue-600">Independent Analysis · Honest Evidence Labels</div>
        <h1 className="text-2xl font-bold text-slate-900">Market Intelligence</h1>
        <p className="text-sm text-slate-600 max-w-3xl">
          Analyze buyer use cases, differentiation opportunities, and marketplace suitability separately for Image, Vector, and Illustration markets. Live marketplace sales volumes are never fabricated.
        </p>
      </div>

      {/* Asset Type Segmented Toggle */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-50 border border-slate-200 rounded-lg">
        {(['image', 'vector', 'illustration'] as AssetType[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setAssetType(t)}
            className={`px-4 py-1.5 text-xs font-semibold rounded-md capitalize transition-colors ${
              assetType === t ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t} Market
          </button>
        ))}
      </div>

      <form onSubmit={handleResearch} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row gap-3 items-end">
        <div className="flex-1 w-full">
          <label className="block text-xs text-slate-600 mb-1">Niche, Event, or Commercial Concept</label>
          <input
            required
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900"
            placeholder="e.g., Eco kraft packaging mockups"
          />
        </div>
        <div className="w-full md:w-44">
          <label className="block text-xs text-slate-600 mb-1">Country Focus</label>
          <input
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full md:w-auto px-5 py-2 text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Researching...' : 'Run Research'}
        </button>
      </form>

      {error && <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-xs text-rose-800">{error}</div>}

      {/* Active Result */}
      {activeResult && (
        <div className="bg-white border border-slate-300 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
            <div>
              <div className="text-xs text-amber-700">
                {activeResult.evidenceType} · Confidence: {activeResult.confidence} · {activeResult.sourceName}
              </div>
              <h2 className="text-xl font-bold text-slate-900 mt-0.5">
                {activeResult.topic} ({activeResult.assetType})
              </h2>
            </div>
            <span className="text-xs text-slate-600">{activeResult.country} · {activeResult.createdAt}</span>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">{activeResult.summary}</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
              <div className="font-semibold text-slate-900">Potential Buyer Use Cases</div>
              <ul className="list-disc pl-4 text-slate-700 space-y-1">{activeResult.buyerUseCases.map((u, i) => <li key={i}>{u}</li>)}</ul>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
              <div className="font-semibold text-slate-900">Underserved & Differentiation Angles</div>
              <ul className="list-disc pl-4 text-slate-700 space-y-1">{[...activeResult.underservedAngles, ...activeResult.differentiationIdeas].map((u, i) => <li key={i}>{u}</li>)}</ul>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1.5">
              <div className="font-semibold text-slate-900">Demand Evidence Note</div>
              <p className="text-slate-700">{activeResult.demandEvidence}</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1.5">
              <div className="font-semibold text-slate-900">Competition & Saturation Note</div>
              <p className="text-slate-700">{activeResult.competitionIndicators}</p>
            </div>
          </div>
          <div className="text-xs font-mono text-blue-700">
            Suggested Buyer Phrases: {activeResult.searchPhrases.join(', ')}
          </div>
        </div>
      )}

      {/* Marketplace Comparison Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Marketplace Comparison Guide (4 Core Stock Platforms)</h2>
          <p className="text-xs text-slate-600 mt-0.5">Public guideline summary — private sales volume & rankings are not externally exposed.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-3 px-4">Marketplace</th>
                <th className="py-3 px-4">Strongest Commercial Formats</th>
                <th className="py-3 px-4">SEO & Metadata Practice</th>
                <th className="py-3 px-4">Public Data Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-slate-700">
              <tr>
                <td className="py-3 px-4 font-semibold text-slate-900">Adobe Stock</td>
                <td className="py-3 px-4">Editorial product flats, 3D podiums, premium EPS vectors, botanical gouache</td>
                <td className="py-3 px-4">Crisp title &le; 70 chars; top 10 keywords weighted most heavily</td>
                <td className="py-3 px-4 text-slate-600">Public guidelines verified</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-semibold text-slate-900">Shutterstock</td>
                <td className="py-3 px-4">High-utility business backgrounds, seasonal food/decor photos, infographics</td>
                <td className="py-3 px-4">Descriptive sentence title; accurate non-stuffed commercial tags</td>
                <td className="py-3 px-4 text-slate-600">Public guidelines verified</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-semibold text-slate-900">Freepik</td>
                <td className="py-3 px-4">Editable holiday greeting frames, seamless patterns, PSD mockups, flat vectors</td>
                <td className="py-3 px-4">Direct asset-type terms (vector, seamless pattern, template frame)</td>
                <td className="py-3 px-4 text-slate-600">Public guidelines verified</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-semibold text-slate-900">Vecteezy</td>
                <td className="py-3 px-4">Monoline icon kits, geometric borders, SVG technical packs, clean textures</td>
                <td className="py-3 px-4">Clear format labels & broad commercial use-case descriptors</td>
                <td className="py-3 px-4 text-slate-600">Public guidelines verified</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Saved Research History */}
      {savedResearch.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Saved Research History ({savedResearch.length})</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {savedResearch.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setActiveResult(r)}
                className="text-left bg-white hover:bg-slate-100 border border-slate-200 rounded-xl p-4 space-y-1.5 transition-colors"
              >
                <div className="text-xs text-blue-600 capitalize">{r.assetType} · {r.country} · {r.createdAt}</div>
                <div className="text-sm font-semibold text-slate-900">{r.topic}</div>
                <div className="text-xs text-slate-600 line-clamp-2">{r.summary}</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// 3. COUNTRY INTELLIGENCE
// ============================================================
interface CountryIntelProps {
  countries: string[];
  events: MicrostockEvent[];
  onAddCountry: (name: string) => void;
  onOpenEvent: (eventId: string) => void;
  onNavigateWithContext: (section: NavSectionId, topic: string, assetType: AssetType) => void;
}

export function CountryIntelligenceView({
  countries,
  events,
  onAddCountry,
  onOpenEvent,
  onNavigateWithContext,
}: CountryIntelProps) {
  const [selected, setSelected] = useState(countries[0] || 'USA');
  const [newCountry, setNewCountry] = useState('');

  const countryEvents = useMemo(
    () => events.filter((e) => !e.ignored && e.countries.includes(selected)),
    [events, selected]
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newCountry.trim();
    if (!cleaned || countries.includes(cleaned)) return;
    onAddCountry(cleaned);
    setSelected(cleaned);
    setNewCountry('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <div className="text-xs font-medium text-blue-600">Regional Market Intelligence · {countries.length} Tracked Markets</div>
          <h1 className="text-2xl font-bold text-slate-900">Country Intelligence</h1>
          <p className="text-sm text-slate-600">Independent holiday timing, regional opportunities, and localized commercial concepts across target markets.</p>
        </div>
        <form onSubmit={handleAdd} className="flex gap-2">
          <input
            value={newCountry}
            onChange={(e) => setNewCountry(e.target.value)}
            placeholder="Add country..."
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900"
          />
          <button type="submit" className="px-4 py-2 text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg whitespace-nowrap">
            Add Country
          </button>
        </form>
      </div>

      <div className="flex flex-wrap gap-2">
        {countries.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setSelected(c)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors ${
              selected === c
                ? 'bg-blue-50 border-blue-300 text-blue-700'
                : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            {c}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="text-lg font-semibold text-slate-900">{selected} — Tracked Events ({countryEvents.length})</h2>
            <button
              type="button"
              onClick={() => onNavigateWithContext('event-discovery', `${selected} commercial events`, 'image')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              Discover More Events
            </button>
          </div>
          {countryEvents.length === 0 ? (
            <p className="text-sm text-slate-600 py-6">No events logged yet for {selected}. Use Event Discovery to pull verified cultural & seasonal dates.</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {countryEvents.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onOpenEvent(ev.id)}
                  className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-100 px-2 rounded transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">{ev.name}</div>
                    <div className="text-xs text-slate-600 mt-0.5">{ev.category} · {ev.date} · {ev.verificationStatus}</div>
                  </div>
                  <span className="font-mono text-xs text-emerald-700 shrink-0">Score {ev.opportunityScore}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">Localized Asset Mix for {selected}</h3>
          <div className="space-y-3 text-xs">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1">
              <div className="font-semibold text-blue-600">Image Focus</div>
              <p className="text-slate-700">{countryEvents.flatMap((e) => e.imageConcepts).slice(0, 2).join('; ') || 'Object photography, flat lays, clean architecture.'}</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1">
              <div className="font-semibold text-blue-600">Vector Focus</div>
              <p className="text-slate-700">{countryEvents.flatMap((e) => e.vectorConcepts).slice(0, 2).join('; ') || 'Geometric borders, editable greeting frames, icons.'}</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1">
              <div className="font-semibold text-blue-600">Illustration Focus</div>
              <p className="text-slate-700">{countryEvents.flatMap((e) => e.illustrationConcepts).slice(0, 2).join('; ') || 'Botanical gouache, architectural scenes, editorial still life.'}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// 4. TRENDING OPPORTUNITIES (Weighted Scoring Breakdown)
// ============================================================
export function TrendingOpportunitiesView({
  designs,
  onInspect,
}: {
  designs: DesignOpportunity[];
  onInspect: (d: DesignOpportunity) => void;
}) {
  const [filterType, setFilterType] = useState<AssetType | 'all'>('all');
  const ranked = useMemo(() => {
    return designs
      .filter((d) => filterType === 'all' || d.assetType === filterType)
      .sort((a, b) => b.opportunityScore - a.opportunityScore);
  }, [designs, filterType]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <div className="text-xs font-medium text-blue-600">Transparent Weighted Scoring · Not a Sales Guarantee</div>
          <h1 className="text-2xl font-bold text-slate-900">Trending Opportunities</h1>
          <p className="text-sm text-slate-600">Ranked by demand evidence, buyer intent, saturation safety, timing, differentiation, marketplace fit, and personal sales relevance.</p>
        </div>
        <div className="inline-flex p-1 bg-slate-50 border border-slate-200 rounded-lg">
          {(['all', 'image', 'vector', 'illustration'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilterType(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize ${filterType === t ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:text-slate-900'}`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-3 px-4">Design Concept</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-3 text-right">Demand</th>
                <th className="py-3 px-3 text-right">Intent</th>
                <th className="py-3 px-3 text-right">Low Sat.</th>
                <th className="py-3 px-3 text-right">Timing</th>
                <th className="py-3 px-3 text-right">Diff.</th>
                <th className="py-3 px-3 text-right">Sales Fit</th>
                <th className="py-3 px-4 text-right">Overall</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {ranked.map((d) => (
                <tr key={d.id} className="hover:bg-blue-50/50 transition-colors">
                  <td className="py-3 px-4">
                    <button type="button" onClick={() => onInspect(d)} className="text-left group">
                      <div className="font-medium text-slate-900 group-hover:text-blue-700">{d.title}</div>
                      <div className="text-[11px] text-slate-500">{d.eventName} · {d.confidence} confidence</div>
                    </button>
                  </td>
                  <td className="py-3 px-3 capitalize text-slate-700">{d.assetType}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">{d.scoreBreakdown.demandEvidence}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">{d.scoreBreakdown.buyerIntent}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">{d.scoreBreakdown.competitionSafety}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">{d.scoreBreakdown.seasonalTiming}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">{d.scoreBreakdown.differentiation}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">{d.scoreBreakdown.personalSalesRelevance}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-emerald-700">{d.opportunityScore}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// 5. BUYER KEYWORD INTELLIGENCE
// ============================================================
interface KeywordIntelProps {
  keywords: KeywordRecord[];
  collections: SavedKeywordCollection[];
  initialTopic?: string;
  initialAssetType?: AssetType;
  preferences: UserPreferences;
  onAddKeywords: (items: KeywordRecord[]) => void;
  onSaveCollection: (col: SavedKeywordCollection) => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

export function KeywordIntelligenceView({
  keywords,
  collections,
  initialTopic = '',
  initialAssetType = 'image',
  preferences,
  onAddKeywords,
  onSaveCollection,
  onNotify,
}: KeywordIntelProps) {
  const [assetType, setAssetType] = useState<AssetType>(initialAssetType);
  const [topic, setTopic] = useState(initialTopic || "Valentine's Day botanical stationery");
  const [marketplace, setMarketplace] = useState<MarketplaceName | 'All'>('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [evidenceNote, setEvidenceNote] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return keywords.filter((k) => {
      if (k.assetType !== assetType) return false;
      if (marketplace !== 'All' && k.marketplace !== 'All' && k.marketplace !== marketplace) return false;
      if (q && !`${k.phrase} ${k.group} ${k.eventName}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [keywords, assetType, marketplace, search]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = checkContentCompliance(topic);
    if (!check.compliant) {
      setError(`${check.reason} ${check.replacementSuggestion ?? ''}`);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/gemini/keywords', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: preferences.selectedGeminiModel,
          eventOrTopic: topic.trim(),
          assetType,
          marketplace,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Keyword research failed.');

      const today = getTodayISO();
      const newItems: KeywordRecord[] = (json.keywords || []).map((k: Record<string, unknown>, i: number) => ({
        id: `kw-ai-${Date.now()}-${i}`,
        phrase: String(k.phrase || ''),
        assetType,
        group: (k.group as KeywordRecord['group']) || 'Commercial Buyer',
        eventName: topic.trim(),
        searchIntent: (k.searchIntent as KeywordRecord['searchIntent']) || 'Commercial',
        relevanceScore: Math.min(100, Math.max(40, Number(k.relevanceScore) || 82)),
        demandIndicator: 'AI Suggestion',
        competitionIndicator: 'Unverified',
        marketplace,
        source: `Gemini (${json.model})`,
        evidenceType: 'AI Research Suggestion',
        researchDate: today,
      }));
      onAddKeywords(newItems);
      setEvidenceNote(json.evidenceLabel || 'Unverified Keyword Idea — AI research suggestion.');
      onNotify(`Added ${newItems.length} ${assetType} buyer keywords.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Keyword research error.';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyAll = () => {
    const text = filtered.map((k) => k.phrase).join(', ');
    navigator.clipboard?.writeText(text);
    onNotify(`Copied ${filtered.length} ${assetType} keywords.`, 'success');
  };

  const handleSaveSet = () => {
    if (filtered.length === 0) return;
    onSaveCollection({
      id: `kwcol-${Date.now()}`,
      name: `${topic.trim().slice(0, 32)} (${assetType})`,
      assetType,
      eventName: topic.trim(),
      marketplace,
      keywords: filtered.slice(0, 35).map((k) => k.phrase),
      createdAt: getTodayISO(),
    });
    onNotify('Saved keyword collection.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <div className="text-xs font-medium text-blue-600">Independent Keyword Studio · Never Fabricated Search Volumes</div>
          <h1 className="text-2xl font-bold text-slate-900">Buyer Keyword Intelligence</h1>
          <p className="text-sm text-slate-600">Research Primary, Long-Tail, Commercial, Seasonal, Style, Background, and Niche keywords independently per asset type.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleCopyAll} className="px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-blue-50 border border-slate-300 rounded-lg text-slate-800 inline-flex items-center gap-1.5">
            <Copy className="w-3.5 h-3.5" /> Copy All
          </button>
          <button type="button" onClick={handleSaveSet} className="px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-blue-50 border border-slate-300 rounded-lg text-slate-800 inline-flex items-center gap-1.5">
            <Bookmark className="w-3.5 h-3.5" /> Save Collection
          </button>
          <button
            type="button"
            onClick={() => exportToCSV(filtered as unknown as Record<string, unknown>[], `keywords-${assetType}.csv`)}
            className="px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-blue-50 border border-slate-300 rounded-lg text-slate-800 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
      </div>

      <div className="inline-flex p-1 bg-slate-50 border border-slate-200 rounded-lg">
        {(['image', 'vector', 'illustration'] as AssetType[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setAssetType(t)}
            className={`px-4 py-1.5 text-xs font-semibold rounded-md capitalize ${assetType === t ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:text-slate-900'}`}
          >
            {t} Keywords
          </button>
        ))}
      </div>

      <form onSubmit={handleGenerate} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row gap-3 items-end">
        <div className="flex-1 w-full">
          <label className="block text-xs text-slate-600 mb-1">Event or Commercial Topic</label>
          <input
            required
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900"
          />
        </div>
        <select
          value={marketplace}
          onChange={(e) => setMarketplace(e.target.value as MarketplaceName | 'All')}
          className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900"
        >
          <option value="All">All Marketplaces</option>
          {ALL_MARKETPLACES.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <button
          type="submit"
          disabled={loading}
          className="px-5 py-2 text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
        >
          <Sparkles className="w-4 h-4" />
          {loading ? 'Generating...' : 'Generate More'}
        </button>
      </form>

      {error && <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">{error}</div>}
      {evidenceNote && <div className="text-xs text-amber-700">{evidenceNote}</div>}

      <div className="flex items-center justify-between gap-3">
        <div className="relative max-w-xs w-full">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter saved keywords..."
            className="w-full bg-white border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-900"
          />
        </div>
        <span className="text-xs font-mono text-slate-600">{filtered.length} phrases</span>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-3 px-4">Keyword Phrase</th>
                <th className="py-3 px-3">Group</th>
                <th className="py-3 px-3">Intent</th>
                <th className="py-3 px-3 text-right">Rel.</th>
                <th className="py-3 px-3">Demand Signal</th>
                <th className="py-3 px-3">Competition</th>
                <th className="py-3 px-3">Source</th>
                <th className="py-3 px-4 text-right">Copy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((k) => (
                <tr key={k.id} className="hover:bg-blue-50/50">
                  <td className="py-2.5 px-4 font-mono text-slate-900">{k.phrase}</td>
                  <td className="py-2.5 px-3 text-slate-700">{k.group}</td>
                  <td className="py-2.5 px-3 text-slate-700">{k.searchIntent}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-blue-700">{k.relevanceScore}</td>
                  <td className="py-2.5 px-3 text-slate-700">{k.demandIndicator}</td>
                  <td className="py-2.5 px-3 text-slate-600">{k.competitionIndicator}</td>
                  <td className="py-2.5 px-3 text-slate-500">{k.source}</td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(k.phrase);
                        onNotify(`Copied "${k.phrase}"`, 'info');
                      }}
                      className="text-blue-600 hover:text-blue-700"
                    >
                      Copy
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {collections.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Saved Keyword Collections</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {collections.map((c) => (
              <div key={c.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-blue-600">
                  <span className="font-semibold text-slate-900">{c.name}</span>
                  <span>{c.keywords.length} tags</span>
                </div>
                <p className="text-xs font-mono text-slate-600 line-clamp-2">{c.keywords.join(', ')}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// 6. AI DESIGN IDEA GENERATOR
// ============================================================
interface GeneratedIdea {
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
}

interface IdeaGeneratorProps {
  events: MicrostockEvent[];
  countries: string[];
  initialTopic?: string;
  initialAssetType?: AssetType;
  preferences: UserPreferences;
  onSaveDesignToGallery: (d: DesignOpportunity) => void;
  onAddIdeaToPlan: (idea: GeneratedIdea, assetType: AssetType, eventName: string) => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

export function IdeaGeneratorView({
  events,
  countries,
  initialTopic = '',
  initialAssetType = 'image',
  preferences,
  onSaveDesignToGallery,
  onAddIdeaToPlan,
  onNotify,
}: IdeaGeneratorProps) {
  const [eventName, setEventName] = useState(initialTopic || events[1]?.name || 'Evergreen Commercial');
  const [country, setCountry] = useState(countries[0] || 'USA');
  const [assetType, setAssetType] = useState<AssetType>(initialAssetType);
  const [category, setCategory] = useState('Flat Lay Photography');
  const [style, setStyle] = useState('Minimalist Editorial');
  const [colorPalette, setColorPalette] = useState('Deep Navy, Warm Gold, Soft Ivory');
  const [backgroundType, setBackgroundType] = useState('Matte Travertine Stone');
  const [commercialUseCase, setCommercialUseCase] = useState('E-commerce campaign headers & packaging');
  const [marketplace, setMarketplace] = useState<MarketplaceName>('Adobe Stock');
  const [count, setCount] = useState(3);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ideas, setIdeas] = useState<GeneratedIdea[]>([]);
  const [rejectedNote, setRejectedNote] = useState<string | null>(null);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setRejectedNote(null);
    try {
      const res = await fetch('/api/gemini/ideas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: preferences.selectedGeminiModel,
          eventName,
          country,
          assetType,
          category,
          style,
          colorPalette,
          backgroundType,
          commercialUseCase,
          marketplace,
          count,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Idea generation failed.');

      setIdeas(json.ideas || []);
      if (json.rejectedItems?.length > 0) {
        setRejectedNote(`Content Guard rejected ${json.rejectedItems.length} non-compliant idea(s): ${json.rejectedItems.join('; ')}`);
      }
      onNotify(`Generated ${(json.ideas || []).length} compliant design concepts.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Generation error.';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = (idea: GeneratedIdea) => {
    const score = computeOpportunityScore({
      demandEvidence: 72,
      buyerIntent: 76,
      competitionSafety: 74,
      seasonalTiming: 78,
      countryRelevance: 80,
      differentiation: 82,
      marketplaceFit: 85,
      confidence: 'Medium',
    });
    onSaveDesignToGallery({
      id: `idea-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: idea.title,
      assetType,
      category,
      visualStyle: idea.style,
      eventName,
      countryRelevance: [country],
      description: idea.visualDescription,
      composition: idea.composition,
      colorPalette: idea.colorPalette,
      backgroundType: idea.backgroundSuggestion,
      buyerUseCase: idea.buyerUseCase,
      formats: assetType === 'vector' ? ['EPS', 'SVG', 'AI'] : assetType === 'illustration' ? ['AI', 'EPS', 'PNG', 'JPG'] : ['JPG', 'PNG'],
      keywords: idea.primaryKeywords,
      longTailKeywords: idea.longTailKeywords,
      demandIndicator: 'Emerging Signal',
      competitionIndicator: 'Unverified',
      opportunityScore: score.overall,
      scoreBreakdown: score,
      targetMarketplaces: [marketplace],
      researchSource: `Gemini AI Studio (${preferences.selectedGeminiModel})`,
      evidenceType: 'AI Research Suggestion',
      researchDate: getTodayISO(),
      confidence: 'Medium',
      previewVariant: assetType === 'image' ? 'photo-podium' : assetType === 'vector' ? 'vec-esg' : 'ill-ceramics',
      previewLabel: 'AI-Generated Concept',
      saved: true,
      isUserCreated: true,
    });
    onNotify(`Saved "${idea.title}" to ${assetType} gallery.`, 'success');
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5 space-y-1">
        <div className="text-xs font-medium text-blue-600">Structured Commercial Concept Studio · Zero Humans / Animals / Idols</div>
        <h1 className="text-2xl font-bold text-slate-900">AI Design Idea Generator</h1>
        <p className="text-sm text-slate-600">Generate original, trademark-free, commercial design briefs complete with composition, palettes, buyer use cases, SEO metadata, and image/vector prompts.</p>
      </div>

      <form onSubmit={handleGenerate} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs text-slate-600 mb-1">Event / Niche</label>
          <input value={eventName} onChange={(e) => setEventName(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900" />
        </div>
        <div>
          <label className="block text-xs text-slate-600 mb-1">Country Focus</label>
          <select value={country} onChange={(e) => setCountry(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900">
            {countries.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-slate-600 mb-1">Asset Type</label>
          <select value={assetType} onChange={(e) => setAssetType(e.target.value as AssetType)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900">
            <option value="image">Image / Photography / 3D</option>
            <option value="vector">Vector / EPS / Icons</option>
            <option value="illustration">Illustration Artwork</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-slate-600 mb-1">Design Category</label>
          <input value={category} onChange={(e) => setCategory(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900" />
        </div>
        <div>
          <label className="block text-xs text-slate-600 mb-1">Design Style</label>
          <input value={style} onChange={(e) => setStyle(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900" />
        </div>
        <div>
          <label className="block text-xs text-slate-600 mb-1">Color Palette</label>
          <input value={colorPalette} onChange={(e) => setColorPalette(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900" />
        </div>
        <div>
          <label className="block text-xs text-slate-600 mb-1">Background Type</label>
          <input value={backgroundType} onChange={(e) => setBackgroundType(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900" />
        </div>
        <div>
          <label className="block text-xs text-slate-600 mb-1">Commercial Use Case</label>
          <input value={commercialUseCase} onChange={(e) => setCommercialUseCase(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900" />
        </div>
        <div className="flex gap-3">
          <div className="flex-1">
            <label className="block text-xs text-slate-600 mb-1">Marketplace</label>
            <select value={marketplace} onChange={(e) => setMarketplace(e.target.value as MarketplaceName)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900">
              {ALL_MARKETPLACES.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div className="w-20">
            <label className="block text-xs text-slate-600 mb-1">Count</label>
            <input type="number" min={1} max={6} value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-2 text-sm text-slate-900 font-mono" />
          </div>
        </div>
        <div className="md:col-span-2 lg:col-span-3 flex justify-end pt-1">
          <button type="submit" disabled={loading} className="px-5 py-2.5 text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg inline-flex items-center gap-2 disabled:opacity-60">
            <Sparkles className="w-4 h-4" />
            {loading ? 'Generating Concepts...' : 'Generate Ideas'}
          </button>
        </div>
      </form>

      {error && <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">{error}</div>}
      {rejectedNote && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">{rejectedNote}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {ideas.map((idea, idx) => (
          <article key={idx} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 flex flex-col">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs text-blue-600 font-medium">{idea.targetMarketplace} · {idea.priority} Priority · {idea.style}</div>
                <h3 className="text-lg font-semibold text-slate-900 mt-0.5">{idea.title}</h3>
              </div>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">{idea.visualDescription}</p>
            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div><span className="text-slate-500 block">Composition</span><span className="text-slate-800">{idea.composition}</span></div>
              <div><span className="text-slate-500 block">Background</span><span className="text-slate-800">{idea.backgroundSuggestion}</span></div>
              <div className="col-span-2"><span className="text-slate-500 block">Buyer Use Case</span><span className="text-slate-800">{idea.buyerUseCase}</span></div>
              <div className="col-span-2"><span className="text-slate-500 block">SEO Title</span><span className="text-blue-700">{idea.seoTitle}</span></div>
            </div>
            <div className="text-[11px] font-mono text-slate-600">
              {idea.primaryKeywords.concat(idea.longTailKeywords).join(', ')}
            </div>
            <div className="mt-auto pt-3 border-t border-slate-200 flex flex-wrap gap-2">
              <button type="button" onClick={() => handleSave(idea)} className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-md">
                Save to Gallery
              </button>
              <button type="button" onClick={() => onAddIdeaToPlan(idea, assetType, eventName)} className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-blue-50 text-slate-900 rounded-md">
                Add to Daily Plan
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(idea.generationPrompt);
                  onNotify('Copied production prompt.', 'info');
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-md"
              >
                Copy Prompt
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText([...idea.primaryKeywords, ...idea.longTailKeywords].join(', '));
                  onNotify('Copied keywords.', 'info');
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-md"
              >
                Copy Keywords
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// 7. MARKETPLACE SEO GENERATOR
// ============================================================
interface SEOGeneratorProps {
  records: SEORecord[];
  preferences: UserPreferences;
  onSaveRecord: (rec: SEORecord) => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

export function SEOGeneratorView({
  records,
  preferences,
  onSaveRecord,
  onNotify,
}: SEOGeneratorProps) {
  const [marketplace, setMarketplace] = useState<MarketplaceName>('Adobe Stock');
  const [assetType, setAssetType] = useState<AssetType>('image');
  const [concept, setConcept] = useState('Overhead flat lay of red roses, ivory cotton envelope, and brass scissors on travertine stone');
  const [buyerIntent, setBuyerIntent] = useState('Seasonal retail advertising & greeting card mockup');
  const [language, setLanguage] = useState('English');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState<SEORecord | null>(null);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = checkContentCompliance(concept);
    if (!check.compliant) {
      setError(`${check.reason} ${check.replacementSuggestion ?? ''}`);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/gemini/seo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: preferences.selectedGeminiModel,
          marketplace,
          assetType,
          concept,
          buyerIntent,
          language,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'SEO generation failed.');
      const rec: SEORecord = {
        id: `seo-${Date.now()}`,
        marketplace,
        assetType,
        concept,
        language,
        title: json.seo.title,
        description: json.seo.description,
        keywords: json.seo.keywords || [],
        longTailKeywords: json.seo.longTailKeywords || [],
        relatedPhrases: json.seo.relatedPhrases || [],
        complianceNote: json.seo.complianceNote || 'No trademarks or prohibited terms detected.',
        createdAt: getTodayISO(),
      };
      setCurrent(rec);
      onSaveRecord(rec);
      onNotify(`Generated ${marketplace} SEO metadata.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SEO generator error.';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5 space-y-1">
        <div className="text-xs font-medium text-blue-600">Marketplace-Compliant Metadata · Anti-Stuffing Rules</div>
        <h1 className="text-2xl font-bold text-slate-900">Marketplace SEO Generator</h1>
        <p className="text-sm text-slate-600">Generate tailored titles, descriptions, and ordered keyword blocks following Adobe Stock, Shutterstock, Freepik, and Vecteezy guidelines.</p>
      </div>

      <form onSubmit={handleGenerate} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-slate-600 mb-1">Marketplace</label>
            <select value={marketplace} onChange={(e) => setMarketplace(e.target.value as MarketplaceName)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900">
              {ALL_MARKETPLACES.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">Asset Type</label>
            <select value={assetType} onChange={(e) => setAssetType(e.target.value as AssetType)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900">
              <option value="image">Image</option>
              <option value="vector">Vector</option>
              <option value="illustration">Illustration</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">Language</label>
            <input value={language} onChange={(e) => setLanguage(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900" />
          </div>
        </div>
        <div>
          <label className="block text-xs text-slate-600 mb-1">Design Concept Description</label>
          <textarea rows={2} required value={concept} onChange={(e) => setConcept(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900" />
        </div>
        <div>
          <label className="block text-xs text-slate-600 mb-1">Buyer Intent</label>
          <input value={buyerIntent} onChange={(e) => setBuyerIntent(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900" />
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={loading} className="px-5 py-2 text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg inline-flex items-center gap-2 disabled:opacity-60">
            <Sparkles className="w-4 h-4" />
            {loading ? 'Generating Metadata...' : 'Generate SEO Metadata'}
          </button>
        </div>
      </form>

      {error && <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">{error}</div>}

      {current && (
        <div className="bg-white border border-slate-300 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="text-base font-semibold text-slate-900">{current.marketplace} Metadata ({current.assetType})</h2>
            <button
              type="button"
              onClick={() => exportToCSV([{ Marketplace: current.marketplace, Title: current.title, Description: current.description, Keywords: current.keywords.join(', ') }], `seo-${current.marketplace.toLowerCase().replace(/\s+/g, '-')}.csv`)}
              className="px-3 py-1.5 text-xs bg-slate-100 text-slate-800 rounded-md inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
          <div className="space-y-3 text-sm">
            <div>
              <div className="text-xs text-slate-600 flex justify-between">
                <span>SEO Title ({current.title.length} chars)</span>
                <button type="button" onClick={() => { navigator.clipboard?.writeText(current.title); onNotify('Copied title.', 'info'); }} className="text-blue-600">Copy</button>
              </div>
              <div className="mt-1 bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-900 font-medium">{current.title}</div>
            </div>
            <div>
              <div className="text-xs text-slate-600 flex justify-between">
                <span>Description</span>
                <button type="button" onClick={() => { navigator.clipboard?.writeText(current.description); onNotify('Copied description.', 'info'); }} className="text-blue-600">Copy</button>
              </div>
              <div className="mt-1 bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-800 text-xs leading-relaxed">{current.description}</div>
            </div>
            <div>
              <div className="text-xs text-slate-600 flex justify-between">
                <span>Ordered Keywords ({current.keywords.length})</span>
                <button type="button" onClick={() => { navigator.clipboard?.writeText(current.keywords.join(', ')); onNotify('Copied keywords.', 'info'); }} className="text-blue-600">Copy All</button>
              </div>
              <div className="mt-1 bg-slate-50 border border-slate-200 rounded-lg p-3 font-mono text-xs text-blue-800 leading-relaxed">
                {current.keywords.join(', ')}
              </div>
            </div>
            <div className="text-xs text-slate-600">
              <strong className="text-emerald-700">Compliance Check:</strong> {current.complianceNote}
            </div>
          </div>
        </div>
      )}

      {records.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Saved SEO Records ({records.length})</h2>
          <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-xl overflow-hidden">
            {records.map((r) => (
              <button key={r.id} type="button" onClick={() => setCurrent(r)} className="w-full p-4 text-left hover:bg-blue-50/50 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">{r.title}</div>
                  <div className="text-xs text-slate-600">{r.marketplace} · {r.assetType} · {r.keywords.length} keywords · {r.createdAt}</div>
                </div>
                <span className="text-xs text-blue-600 shrink-0">Load</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
