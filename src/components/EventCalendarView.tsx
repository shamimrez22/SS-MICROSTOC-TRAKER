import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  Heart,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  AssetType,
  EventCategory,
  EventStatus,
  MarketplaceName,
  MicrostockEvent,
  NavSectionId,
  UserPreferences,
} from '../types';
import {
  calculateEventMilestones,
  detectEventOverlaps,
  formatDisplayDate,
  formatISODate,
  formatShortDate,
  getTodayISO,
} from '../utils/dateUtils';
import { exportToCSV } from '../utils/exportUtils';
import { checkContentCompliance } from '../utils/contentGuard';
import { buildAllTopSellingLinks } from '../utils/marketplaces';

type CalendarViewMode = 'monthly' | 'list' | '90-day' | 'country' | 'heatmap' | 'saved';

interface LiveTopItem {
  id: string;
  title: string;
  thumbnailUrl: string;
  sourceUrl: string;
  creator: string;
  provider: string;
  assetType: 'image' | 'vector' | 'illustration';
  downloads: number | null;
  views: number | null;
  likes: number | null;
  tags: string[];
  rank: number;
}

interface TopDesignsModalState {
  event: MicrostockEvent;
  site: MarketplaceName;
}

interface EventCalendarViewProps {
  events: MicrostockEvent[];
  countries: string[];
  preferences: UserPreferences;
  selectedEventId: string | null;
  onSelectEvent: (eventId: string | null) => void;
  onSaveEvent: (event: MicrostockEvent) => void;
  onDeleteEvent: (eventId: string) => void;
  onToggleSave: (eventId: string) => void;
  onToggleIgnore: (eventId: string) => void;
  onAddEventTasks: (event: MicrostockEvent) => void;
  onNavigateWithContext: (section: NavSectionId, topic: string, assetType: AssetType) => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

const CATEGORIES: EventCategory[] = [
  'National & Cultural',
  'Seasonal',
  'Religious',
  'Shopping & Commercial',
  'Awareness',
  'Sports (Objects Only)',
  'Food & Beverage',
  'Business & Technology',
  'Education',
  'Environmental',
  'Travel & Architecture',
  'Creative & Lifestyle',
  'Niche & Unusual',
];

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];

const CATEGORY_COLOR_MAP: Record<string, { bg: string; text: string; border: string }> = {
  'National & Cultural': { bg: 'bg-indigo-500/20', text: 'text-indigo-200', border: 'border-indigo-500/40' },
  Seasonal: { bg: 'bg-emerald-500/20', text: 'text-emerald-200', border: 'border-emerald-500/40' },
  Religious: { bg: 'bg-purple-500/20', text: 'text-purple-200', border: 'border-purple-500/40' },
  'Shopping & Commercial': { bg: 'bg-rose-500/20', text: 'text-rose-200', border: 'border-rose-500/40' },
  Awareness: { bg: 'bg-sky-500/20', text: 'text-sky-200', border: 'border-sky-500/40' },
  'Sports (Objects Only)': { bg: 'bg-orange-500/25', text: 'text-orange-200', border: 'border-orange-500/50' },
  'Food & Beverage': { bg: 'bg-amber-500/20', text: 'text-amber-200', border: 'border-amber-500/40' },
  'Business & Technology': { bg: 'bg-blue-500/20', text: 'text-blue-200', border: 'border-blue-500/40' },
  Education: { bg: 'bg-cyan-500/20', text: 'text-cyan-200', border: 'border-cyan-500/40' },
  Environmental: { bg: 'bg-teal-500/20', text: 'text-teal-200', border: 'border-teal-500/40' },
  'Travel & Architecture': { bg: 'bg-stone-700/60', text: 'text-stone-200', border: 'border-stone-600' },
  'Creative & Lifestyle': { bg: 'bg-pink-500/20', text: 'text-pink-200', border: 'border-pink-500/40' },
  'Niche & Unusual': { bg: 'bg-violet-500/20', text: 'text-violet-200', border: 'border-violet-500/40' },
};

function getCategoryStyle(category: string) {
  return CATEGORY_COLOR_MAP[category] || { bg: 'bg-orange-500/20', text: 'text-orange-200', border: 'border-orange-500/40' };
}

function statusBadgeClass(status: EventStatus): string {
  switch (status) {
    case 'CRITICAL':
    case 'START TODAY':
    case 'START IMMEDIATELY':
      return 'bg-rose-500/20 text-rose-300 border border-rose-500/35';
    case 'HIGH OPPORTUNITY':
      return 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35';
    case 'IN PRODUCTION':
      return 'bg-orange-500/20 text-orange-300 border border-orange-500/40';
    case 'COMPLETED':
      return 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30';
    case 'MEDIUM OPPORTUNITY':
    case 'UPCOMING':
      return 'bg-amber-500/20 text-amber-300 border border-amber-500/35';
    default:
      return 'bg-stone-800 text-stone-400 border border-stone-700';
  }
}

export function EventCalendarView({
  events,
  countries,
  preferences,
  selectedEventId,
  onSelectEvent,
  onSaveEvent,
  onDeleteEvent,
  onToggleSave,
  onToggleIgnore,
  onAddEventTasks,
  onNavigateWithContext,
  onNotify,
}: EventCalendarViewProps) {
  const todayISO = getTodayISO();
  const initialNow = new Date();

  const [viewMode, setViewMode] = useState<CalendarViewMode>('monthly');
  const [viewYear, setViewYear] = useState(initialNow.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialNow.getMonth());
  const [leadDaysOverride, setLeadDaysOverride] = useState<number>(preferences.defaultLeadTimeDays);
  const [search, setSearch] = useState('');
  const [countryFilter, setCountryFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [showHighlights, setShowHighlights] = useState(false);

  // Live Top Selling Designs modal triggered when clicking any site chip on a calendar date
  const [topModal, setTopModal] = useState<TopDesignsModalState | null>(null);
  const [topAssetType, setTopAssetType] = useState<AssetType | 'all'>('all');
  const [topLoading, setTopLoading] = useState(false);
  const [topError, setTopError] = useState<string | null>(null);
  const [topSourceLabel, setTopSourceLabel] = useState<string>('LIVE DATA');
  const [topItems, setTopItems] = useState<LiveTopItem[]>([]);
  const [copiedTag, setCopiedTag] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftDate, setDraftDate] = useState('2027-02-14');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftCategory, setDraftCategory] = useState<EventCategory>('Shopping & Commercial');
  const [draftCountries, setDraftCountries] = useState<string[]>(['USA', 'United Kingdom']);
  const [draftLead, setDraftLead] = useState(preferences.defaultLeadTimeDays);

  useEffect(() => {
    if (!topModal) return;
    let cancelled = false;
    const fetchTop = async () => {
      setTopLoading(true);
      setTopError(null);
      setTopItems([]);
      try {
        const q = topModal.event.name.replace(/\([^)]*\)/g, '').trim();
        const res = await fetch(
          `/api/live/media?q=${encodeURIComponent(q)}&assetType=${topAssetType}&order=popular`
        );
        const data = (await res.json()) as {
          source?: string;
          items?: LiveTopItem[];
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setTopError(data.error || 'Could not load live top-selling designs.');
          return;
        }
        setTopSourceLabel(
          data.source === 'pixabay_api'
            ? 'LIVE PIXABAY · REAL DOWNLOADS & VIEWS'
            : 'LIVE OPENVERSE STOCK FEED'
        );
        setTopItems(Array.isArray(data.items) ? data.items : []);
      } catch {
        if (!cancelled) setTopError('Network error while loading live top-selling designs.');
      } finally {
        if (!cancelled) setTopLoading(false);
      }
    };
    fetchTop();
    return () => {
      cancelled = true;
    };
  }, [topModal, topAssetType]);

  const enriched = useMemo(() => {
    return events.map((event) => ({
      event,
      ms: calculateEventMilestones(event, leadDaysOverride, todayISO),
    }));
  }, [events, leadDaysOverride, todayISO]);

  const overlaps = useMemo(
    () => detectEventOverlaps(events, leadDaysOverride, todayISO),
    [events, leadDaysOverride, todayISO]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched
      .filter(({ event, ms }) => {
        if (event.ignored) return false;
        if (countryFilter !== 'All' && !event.countries.includes(countryFilter)) return false;
        if (categoryFilter !== 'All' && event.category !== categoryFilter) return false;
        if (
          q &&
          !`${event.name} ${event.description} ${event.category} ${event.countries.join(' ')}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
        if (viewMode === '90-day') return ms.daysUntilEvent >= 0 && ms.daysUntilEvent <= 90;
        if (viewMode === 'saved') return Boolean(event.saved);
        return true;
      })
      .sort((a, b) => a.event.date.localeCompare(b.event.date));
  }, [enriched, countryFilter, categoryFilter, search, viewMode]);

  const monthCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const totalCells = startWeekday + daysInMonth > 35 ? 42 : 35;

    const cells: Array<{
      dateISO: string;
      dayNum: number;
      inCurrentMonth: boolean;
      isToday: boolean;
      exactEvents: Array<{ event: MicrostockEvent; ms: ReturnType<typeof calculateEventMilestones> }>;
      startMilestones: Array<{ event: MicrostockEvent; ms: ReturnType<typeof calculateEventMilestones> }>;
      uploadMilestones: Array<{ event: MicrostockEvent; ms: ReturnType<typeof calculateEventMilestones> }>;
      activeWindowCount: number;
      windowEventNames: string[];
    }> = [];

    for (let i = 0; i < totalCells; i++) {
      const dt = new Date(viewYear, viewMonth, 1 - startWeekday + i);
      const dateISO = formatISODate(dt);
      const inCurrentMonth = dt.getMonth() === viewMonth;

      const exactEvents = filtered.filter(({ event }) => event.date === dateISO);
      const startMilestones = filtered.filter(({ ms }) => ms.productionStartDate === dateISO);
      const uploadMilestones = filtered.filter(({ ms }) => ms.uploadPrep7Day === dateISO);
      const inWindow = filtered.filter(
        ({ event, ms }) => dateISO > ms.productionStartDate && dateISO < event.date
      );

      cells.push({
        dateISO,
        dayNum: dt.getDate(),
        inCurrentMonth,
        isToday: dateISO === todayISO,
        exactEvents,
        startMilestones,
        uploadMilestones,
        activeWindowCount: inWindow.length,
        windowEventNames: inWindow.map((w) => w.event.name),
      });
    }
    return cells;
  }, [viewYear, viewMonth, filtered, todayISO]);

  const monthEventsList = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
    return filtered.filter(
      ({ event, ms }) =>
        event.date.startsWith(prefix) ||
        ms.productionStartDate.startsWith(prefix) ||
        ms.uploadPrep7Day.startsWith(prefix)
    );
  }, [filtered, viewYear, viewMonth]);

  const selectedPair = enriched.find(({ event }) => event.id === selectedEventId) ?? null;

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
  };

  const handleCreateCustomEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const check = checkContentCompliance(`${draftName} ${draftDesc}`);
    if (!check.compliant) {
      onNotify(check.reason || 'Event description violates content policy.', 'error');
      return;
    }
    onSaveEvent({
      id: `evt-custom-${Date.now()}`,
      name: draftName.trim(),
      description: draftDesc.trim() || 'Custom commercial microstock event.',
      date: draftDate,
      countries: draftCountries.length > 0 ? draftCountries : ['USA'],
      region: 'Custom',
      category: draftCategory,
      leadTimeDays: draftLead,
      commercialRelevance: 75,
      buyerIntent: 72,
      competitionSafety: 70,
      designDifferentiation: 78,
      opportunityScore: 74,
      confidence: 'Medium',
      demandEvidence: 'User-added custom event.',
      competitionNote: 'Conduct keyword research before production.',
      recommendationReason: 'Scheduled via custom production rule.',
      marketplaces: ['Adobe Stock', 'Shutterstock', 'Freepik', 'Vecteezy'],
      sourceName: 'User Custom Event',
      sourceUrl: '',
      verificationStatus: 'User Custom',
      lastChecked: todayISO,
      nextReviewDate: todayISO,
      imageKeywords: [`${draftName.trim().toLowerCase()} background`],
      vectorKeywords: [`${draftName.trim().toLowerCase()} vector`],
      illustrationKeywords: [`${draftName.trim().toLowerCase()} illustration`],
      imageConcepts: [`Clean studio object flat lay for ${draftName.trim()}`],
      vectorConcepts: [`Minimalist geometric frame for ${draftName.trim()}`],
      illustrationConcepts: [`Editorial botanical artwork for ${draftName.trim()}`],
      saved: true,
      productionProgress: 0,
    });
    setEditing(false);
    setDraftName('');
    setDraftDesc('');
    onNotify(`Added "${draftName.trim()}" to calendar.`, 'success');
  };

  const handleExport = () => {
    exportToCSV(
      filtered.map(({ event, ms }) => ({
        Name: event.name,
        Date: event.date,
        ProductionStart: ms.productionStartDate,
        UploadPrep7d: ms.uploadPrep7Day,
        DaysRemaining: ms.daysUntilEvent,
        Status: ms.computedStatus,
        Score: event.opportunityScore,
        Countries: event.countries.join('; '),
      })),
      'microstock-event-calendar.csv'
    );
    onNotify('Calendar exported to CSV.', 'success');
  };

  const weekRowCount = Math.ceil(monthCells.length / 7);

  return (
    <div
      className={`h-full min-h-0 flex flex-col gap-1.5 ${
        viewMode === 'monthly' ? 'overflow-hidden' : 'overflow-y-auto pr-1'
      }`}
    >
      {/* Unified Single-Row Top Bar (Month Nav + View Tabs + Actions) */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 bg-[#14100d] border border-[#2c221b] rounded-xl px-2.5 py-1.5">
        {/* Left: Month Navigation */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={goPrevMonth}
            className="p-1.5 rounded-lg bg-[#0d0a08] border border-[#3a2d23] hover:border-orange-500/60 text-stone-100"
            aria-label="Previous Month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <select
            value={viewMonth}
            onChange={(e) => setViewMonth(Number(e.target.value))}
            className="bg-[#0d0a08] border border-[#3a2d23] rounded-lg px-2 py-1 text-sm sm:text-base font-black text-white outline-none tracking-wide"
          >
            {MONTHS.map((m, idx) => (
              <option key={m} value={idx}>{m}</option>
            ))}
          </select>
          <select
            value={viewYear}
            onChange={(e) => setViewYear(Number(e.target.value))}
            className="bg-[#0d0a08] border border-[#3a2d23] rounded-lg px-2 py-1 text-sm sm:text-base font-black text-orange-400 font-mono outline-none"
          >
            {[2026, 2027, 2028].map((yr) => (
              <option key={yr} value={yr}>{yr}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={goNextMonth}
            className="p-1.5 rounded-lg bg-[#0d0a08] border border-[#3a2d23] hover:border-orange-500/60 text-stone-100"
            aria-label="Next Month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={goToday}
            className="px-2.5 py-1 text-[11px] font-black bg-orange-500/15 hover:bg-orange-500 hover:text-stone-950 border border-orange-500/50 rounded-lg text-orange-300 transition-colors"
          >
            Today
          </button>
        </div>

        {/* Center: Compact View Tabs */}
        <div className="inline-flex items-center gap-0.5 bg-[#0d0a08] border border-[#261d17] rounded-lg p-0.5">
          {[
            { id: 'monthly', label: 'Cal' },
            { id: '90-day', label: '90D' },
            { id: 'list', label: 'All' },
            { id: 'country', label: 'Country' },
            { id: 'heatmap', label: 'Year' },
            { id: 'saved', label: 'Saved' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setViewMode(tab.id as CalendarViewMode)}
              className={`px-2 py-1 text-[11px] font-black rounded-md transition-colors whitespace-nowrap ${
                viewMode === tab.id
                  ? 'bg-orange-500 text-stone-950'
                  : 'text-stone-300 hover:text-white hover:bg-[#211914]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Right: Lead + Highlights + Add */}
        <div className="flex items-center gap-1.5">
          <select
            value={leadDaysOverride}
            onChange={(e) => setLeadDaysOverride(Number(e.target.value))}
            className="bg-[#0d0a08] border border-[#352920] rounded-lg px-1.5 py-1 text-[11px] font-bold text-orange-300 outline-none"
          >
            <option value={15}>15D</option>
            <option value={30}>30D</option>
            <option value={45}>45D</option>
            <option value={60}>60D</option>
            <option value={90}>90D</option>
          </select>
          {viewMode === 'monthly' && (monthEventsList.length > 0 || overlaps.length > 0) && (
            <button
              type="button"
              onClick={() => setShowHighlights(true)}
              className="px-2 py-1 rounded-lg bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/40 text-orange-300 text-[11px] font-black inline-flex items-center gap-1 whitespace-nowrap"
            >
              {overlaps.length > 0 && <AlertTriangle className="w-3 h-3 text-amber-400" />}
              Info ({monthEventsList.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="px-2.5 py-1 text-[11px] font-black bg-orange-500 hover:bg-orange-400 text-stone-950 rounded-lg inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>
      </div>

      {/* Slim Single-Row Legend + Inline Search */}
      <div className="shrink-0 bg-[#14100d] border border-[#2c221b] rounded-lg px-3 py-1 flex items-center justify-between gap-2 text-[11px] font-black text-stone-100 overflow-x-auto">
        <div className="flex items-center gap-x-3.5 shrink-0">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.95)]" />
            START
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-orange-400 shadow-[0_0_8px_rgba(249,115,22,0.95)]" />
            EVENT
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(245,158,11,0.9)]" />
            UPLOAD 7D
          </span>
          <span className="inline-flex items-center gap-1.5 text-stone-300 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-sm bg-stone-600 border border-stone-400" />
            PAST
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-sm bg-orange-500 ring-1 ring-orange-200" />
            TODAY
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative hidden sm:block">
            <Search className="w-3 h-3 text-stone-400 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter..."
              className="w-28 bg-[#0d0a08] border border-[#352920] focus:border-orange-500 rounded-md pl-6 pr-2 py-0.5 text-[10px] font-bold text-stone-100 outline-none"
            />
          </div>
          <select
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="hidden md:block bg-[#0d0a08] border border-[#352920] rounded-md px-1.5 py-0.5 text-[10px] font-bold text-stone-100 outline-none max-w-[110px]"
          >
            <option value="All">All Countries</option>
            {countries.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="hidden xl:block bg-[#0d0a08] border border-[#352920] rounded-md px-1.5 py-0.5 text-[10px] font-bold text-stone-100 outline-none max-w-[115px]"
          >
            <option value="All">All Categories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <button
            type="button"
            onClick={handleExport}
            className="px-2 py-0.5 rounded-md bg-[#1c1611] hover:bg-[#271e18] border border-[#352920] text-stone-200 text-[10px] font-black inline-flex items-center gap-1"
            title="Export CSV"
          >
            <Download className="w-3 h-3 text-orange-400" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => onNavigateWithContext('event-discovery', 'Upcoming commercial niche events', 'image')}
            className="text-orange-400 hover:text-orange-300 text-[10px] font-black inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Sparkles className="w-3 h-3" /> Discover
          </button>
        </div>
      </div>

      {/* UNIQUE ZERO-SCROLL EXECUTIVE WALL CALENDAR */}
      {viewMode === 'monthly' && (
        <div className="flex-1 min-h-0 flex flex-col bg-[#16110e] border border-[#3a2d23] rounded-2xl overflow-hidden shadow-[0_24px_60px_-24px_rgba(0,0,0,0.9)]">
          {/* Tactile Calendar Binder Spine with Rings */}
          <div className="shrink-0 relative bg-gradient-to-b from-[#2b1f16] via-[#1c140f] to-[#140f0c] border-b border-[#3a2d23] px-4 pt-2 pb-1.5 flex items-center justify-between gap-2">
            {/* Spiral / Binder Ring Strip */}
            <div className="pointer-events-none absolute -top-0.5 left-8 right-8 flex justify-between">
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="hidden sm:flex flex-col items-center">
                  <div className="w-2.5 h-2 rounded-b-full bg-gradient-to-b from-stone-400 to-stone-600 shadow-sm" />
                  <div className="w-3.5 h-3.5 -mt-0.5 rounded-full bg-[#090705] border-2 border-[#4d3c2e] shadow-inner" />
                </div>
              ))}
            </div>

            {/* Editorial Left Label */}
            <div className="flex items-center gap-2.5 pt-1">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-stone-950 font-black flex flex-col items-center justify-center leading-none shadow-[0_0_16px_-3px_rgba(249,115,22,0.85)]">
                <span className="text-[8px] tracking-wider">{MONTHS[viewMonth].slice(0, 3)}</span>
                <span className="text-sm font-mono">{String(viewYear).slice(2)}</span>
              </div>
              <div className="leading-tight">
                <div className="text-sm sm:text-base font-black text-white tracking-wider">
                  {MONTHS[viewMonth]} <span className="text-orange-400 font-mono">{viewYear}</span>
                </div>
                <div className="text-[10px] font-bold text-stone-400 tracking-wide">
                  CLICK ANY SITE CHIP ON A GLOWING DATE FOR TOP SELLING DESIGNS
                </div>
              </div>
            </div>

            {/* Weekday Quick Summary */}
            <div className="hidden md:flex items-center gap-2 pt-1 text-[10px] font-black">
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
                {monthCells.filter((c) => c.inCurrentMonth && c.startMilestones.some(({ ms }) => ms.daysUntilEvent > 14)).length} WORK
              </span>
              <span className="px-2 py-0.5 rounded-full bg-orange-500/15 border border-orange-500/40 text-orange-300">
                {monthCells.filter((c) => c.inCurrentMonth && c.exactEvents.some(({ ms }) => ms.daysUntilEvent > 14)).length} EVENTS
              </span>
              <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300">
                {monthCells.filter((c) => c.inCurrentMonth && c.uploadMilestones.some(({ ms }) => ms.daysUntilEvent > 14)).length} UPLOAD
              </span>
            </div>
          </div>

          {/* Weekday Header Strip (Executive Calendar Columns) */}
          <div className="shrink-0 grid grid-cols-7 border-b border-[#342921] bg-[#120e0b]">
            {WEEKDAYS.map((day, idx) => {
              const isWeekend = idx === 0 || idx === 6;
              return (
                <div
                  key={day}
                  className={`py-1.5 text-center text-xs sm:text-sm font-black tracking-widest border-r last:border-r-0 border-[#261e18] ${
                    isWeekend ? 'bg-[#1d140e] text-orange-400' : 'text-stone-100'
                  }`}
                >
                  {day}
                </div>
              );
            })}
          </div>

          {/* Hairline Real-Calendar Grid (Zero Scroll, Equal Rows) */}
          <div
            className={`flex-1 min-h-0 grid grid-cols-7 bg-[#241c16] gap-px ${
              weekRowCount === 6 ? 'grid-rows-6' : 'grid-rows-5'
            }`}
          >
            {monthCells.map((cell, idx) => {
              const colIdx = idx % 7;
              const isWeekend = colIdx === 0 || colIdx === 6;

              const actionableStarts = cell.startMilestones.filter(({ ms }) => ms.daysUntilEvent > 14);
              const actionableEvents = cell.exactEvents.filter(({ ms }) => ms.daysUntilEvent > 14);
              const actionableUploads = cell.uploadMilestones.filter(({ ms }) => ms.daysUntilEvent > 14);

              const pastStarts = cell.startMilestones.filter(({ ms }) => ms.daysUntilEvent <= 14);
              const pastEvents = cell.exactEvents.filter(({ ms }) => ms.daysUntilEvent <= 14);
              const pastUploads = cell.uploadMilestones.filter(({ ms }) => ms.daysUntilEvent <= 14);

              const hasStartGlow = actionableStarts.length > 0;
              const hasEventGlow = actionableEvents.length > 0;
              const hasUploadGlow = actionableUploads.length > 0;
              const hasAnyGlow = hasStartGlow || hasEventGlow || hasUploadGlow;

              const primaryActionEvent =
                actionableStarts[0]?.event ||
                actionableEvents[0]?.event ||
                actionableUploads[0]?.event ||
                null;

              const primaryActionType: 'WORK' | 'EVENT' | 'UPLOAD' = hasStartGlow
                ? 'WORK'
                : hasEventGlow
                  ? 'EVENT'
                  : 'UPLOAD';

              const siteLinks = primaryActionEvent
                ? buildAllTopSellingLinks(primaryActionEvent.name.replace(/\([^)]*\)/g, '').trim(), 'all')
                : [];

              let tileBg = cell.inCurrentMonth
                ? isWeekend
                  ? 'bg-[#1a130e]'
                  : 'bg-[#120f0c]'
                : 'bg-[#0b0907] opacity-55';

              let glowRing = '';
              if (hasStartGlow) {
                tileBg = 'bg-gradient-to-br from-[#0e3022] via-[#0c2118] to-[#0a1611]';
                glowRing = 'ring-2 ring-inset ring-emerald-400 animate-glow-emerald z-10';
              } else if (hasEventGlow) {
                tileBg = 'bg-gradient-to-br from-[#351a0b] via-[#201109] to-[#140b06]';
                glowRing = 'ring-2 ring-inset ring-orange-400 animate-glow-orange z-10';
              } else if (hasUploadGlow) {
                tileBg = 'bg-gradient-to-br from-[#30230a] via-[#1d1608] to-[#130e06]';
                glowRing = 'ring-2 ring-inset ring-amber-300 animate-glow-amber z-10';
              } else if (cell.isToday) {
                tileBg = 'bg-gradient-to-br from-[#2b1a0e] via-[#1a110b] to-[#120d09]';
                glowRing = 'ring-2 ring-inset ring-orange-500 shadow-[inset_0_0_24px_-6px_rgba(249,115,22,0.75)] z-10';
              }

              return (
                <div
                  key={cell.dateISO}
                  className={`relative min-h-0 min-w-0 p-1 sm:p-1.5 flex flex-col gap-1 overflow-hidden transition-all ${tileBg} ${glowRing}`}
                >
                  {/* Top Row: Clean Calendar Date Numeral + Status Stamp */}
                  <div className="shrink-0 flex items-center justify-between gap-1">
                    <span
                      className={`inline-flex items-center justify-center font-black font-mono tabular-nums leading-none ${
                        cell.isToday
                          ? 'px-1.5 py-0.5 rounded-md bg-orange-500 text-stone-950 text-sm sm:text-base shadow-[0_0_12px_rgba(249,115,22,0.95)]'
                          : hasStartGlow
                            ? 'text-emerald-200 text-sm sm:text-base xl:text-lg'
                            : hasEventGlow
                              ? 'text-orange-200 text-sm sm:text-base xl:text-lg'
                              : hasUploadGlow
                                ? 'text-amber-200 text-sm sm:text-base xl:text-lg'
                                : cell.inCurrentMonth
                                  ? isWeekend
                                    ? 'text-orange-300/90 text-sm sm:text-lg'
                                    : 'text-stone-200 text-sm sm:text-lg'
                                  : 'text-stone-600 text-xs sm:text-sm'
                      }`}
                    >
                      {cell.dayNum}
                    </span>

                    {hasAnyGlow ? (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[8px] sm:text-[9px] font-black tracking-wide bg-black/80 border border-white/20 shrink-0 leading-none">
                        <span
                          className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                            primaryActionType === 'WORK'
                              ? 'bg-emerald-400'
                              : primaryActionType === 'EVENT'
                                ? 'bg-orange-400'
                                : 'bg-amber-300'
                          }`}
                        />
                        <span
                          className={
                            primaryActionType === 'WORK'
                              ? 'text-emerald-200'
                              : primaryActionType === 'EVENT'
                                ? 'text-orange-200'
                                : 'text-amber-200'
                          }
                        >
                          {primaryActionType}
                        </span>
                      </span>
                    ) : cell.isToday ? (
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-orange-500/20 border border-orange-500/50 text-orange-300 tracking-wider leading-none">
                        TODAY
                      </span>
                    ) : null}
                  </div>

                  {/* Actionable Event Headline + ALL 8 DIRECT SITE LINKS */}
                  {primaryActionEvent ? (
                    <div className="flex-1 min-h-0 flex flex-col justify-end gap-1">
                      <div className="shrink-0 flex items-center gap-1 min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectEvent(primaryActionEvent.id)}
                          className={`flex-1 min-w-0 min-h-[20px] flex items-center text-left px-1.5 py-0.5 rounded-md text-[10px] sm:text-[11px] font-black leading-none truncate transition-transform hover:scale-[1.01] ${
                            primaryActionType === 'WORK'
                              ? 'bg-emerald-400 text-stone-950'
                              : primaryActionType === 'EVENT'
                                ? 'bg-orange-400 text-stone-950'
                                : 'bg-amber-300 text-stone-950'
                          }`}
                          title={`${primaryActionType}: ${primaryActionEvent.name}`}
                        >
                          <span className="truncate block py-[1px]">{primaryActionEvent.name}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTopAssetType('all');
                            setTopModal({ event: primaryActionEvent, site: 'Adobe Stock' });
                          }}
                          title="Preview live top-selling designs inside app"
                          className="shrink-0 min-h-[20px] flex items-center px-1.5 py-0.5 rounded-md bg-black/80 hover:bg-orange-500 hover:text-stone-950 border border-orange-400/60 text-orange-300 text-[8px] font-black leading-none transition-colors"
                        >
                          LIVE
                        </button>
                      </div>

                      {/* ALL 8 MARKETPLACE SITES — DIRECT links sorted by Top Selling / Most Downloaded */}
                      <div className="grid grid-cols-4 gap-0.5 shrink-0">
                        {siteLinks.map((site) => (
                          <a
                            key={site.name}
                            href={site.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={`Open ${site.shortLabel} TOP SELLING designs for ${primaryActionEvent.name}`}
                            className={`flex items-center justify-center rounded px-0.5 py-[3px] text-[8px] sm:text-[9px] font-black tracking-tight leading-none truncate transition-transform hover:scale-105 ${site.chipClass}`}
                          >
                            {site.compactLabel}
                          </a>
                        ))}
                      </div>
                    </div>
                  ) : (
                    /* Non-glowing Past Milestones (clean, readable, zero glow distraction) */
                    <div className="flex-1 min-h-0 flex flex-col justify-end gap-0.5 overflow-hidden">
                      {[...pastStarts, ...pastEvents, ...pastUploads].slice(0, 2).map(({ event }, pIdx) => (
                        <button
                          key={`past-${event.id}-${pIdx}`}
                          type="button"
                          onClick={() => onSelectEvent(event.id)}
                          className="shrink-0 w-full text-left px-1.5 py-0.5 rounded bg-[#241f1b] border border-stone-600/60 text-stone-300 text-[9px] sm:text-[10px] font-bold leading-snug truncate hover:border-stone-400"
                          title={`Past / <=14D window: ${event.name}`}
                        >
                          {event.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* LIVE TOP-SELLING DESIGNS MODAL (Opened when clicking ANY site chip on a calendar date!) */}
      {topModal && (() => {
        const modalSiteLinks = buildAllTopSellingLinks(
          topModal.event.name.replace(/\([^)]*\)/g, '').trim(),
          topAssetType
        );
        const activeSiteObj =
          modalSiteLinks.find((s) => s.name === topModal.site) || modalSiteLinks[0];

        return (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
            <div className="bg-[#14100d] border border-[#3a2d23] shadow-2xl rounded-2xl max-w-6xl w-full max-h-[92vh] flex flex-col overflow-hidden">
              {/* Modal Header */}
              <div className="shrink-0 bg-gradient-to-r from-[#26180f] via-[#1a130e] to-[#14100d] border-b border-[#342921] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[10px] font-black text-orange-400 tracking-wider">
                    <Flame className="w-3.5 h-3.5" />
                    <span>{topSourceLabel}</span>
                    <span>·</span>
                    <span className="text-emerald-300">{topModal.event.date}</span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-black text-white truncate">
                    {activeSiteObj.shortLabel} TOP SELLING — {topModal.event.name}
                  </h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={activeSiteObj.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 shadow-lg ${activeSiteObj.btnClass}`}
                  >
                    OPEN {activeSiteObj.shortLabel} <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setTopModal(null)}
                    className="p-2 rounded-xl bg-[#0d0a08] border border-[#352920] text-stone-300 hover:text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Site Switcher + Asset Type Bar */}
              <div className="shrink-0 px-5 py-2.5 bg-[#0f0c0a] border-b border-[#2a2019] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {modalSiteLinks.map((s) => (
                    <button
                      key={s.name}
                      type="button"
                      onClick={() => setTopModal({ event: topModal.event, site: s.name })}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition-all ${
                        s.name === topModal.site
                          ? `${s.chipClass} ring-2 ring-white/60 scale-105`
                          : 'bg-[#1c1611] text-stone-300 hover:text-white border border-[#342921]'
                      }`}
                    >
                      {s.shortLabel}
                    </button>
                  ))}
                </div>
                <div className="inline-flex items-center gap-1 bg-[#18130f] border border-[#30261f] rounded-lg p-0.5">
                  {(['all', 'image', 'vector', 'illustration'] as Array<AssetType | 'all'>).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTopAssetType(t)}
                      className={`px-2.5 py-1 rounded-md text-[10px] font-black ${
                        topAssetType === t
                          ? 'bg-orange-500 text-stone-950'
                          : 'text-stone-400 hover:text-white'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Scrollable Live Designs Grid */}
              <div className="flex-1 min-h-0 overflow-y-auto p-5">
                {topLoading ? (
                  <div className="py-20 flex flex-col items-center justify-center gap-3 text-stone-300">
                    <Loader2 className="w-8 h-8 animate-spin text-orange-400" />
                    <div className="text-xs font-black tracking-wider">
                      LOADING LIVE TOP SELLING DESIGNS FOR {topModal.event.name}...
                    </div>
                  </div>
                ) : topError ? (
                  <div className="py-16 text-center space-y-3">
                    <div className="text-sm font-bold text-rose-300">{topError}</div>
                    <a
                      href={activeSiteObj.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black ${activeSiteObj.btnClass}`}
                    >
                      OPEN {activeSiteObj.shortLabel} DIRECTLY <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                ) : topItems.length === 0 ? (
                  <div className="py-16 text-center space-y-3">
                    <div className="text-sm font-bold text-stone-300">
                      NO COMPLIANT LIVE RESULTS FOUND FOR THIS FILTER.
                    </div>
                    <a
                      href={activeSiteObj.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black ${activeSiteObj.btnClass}`}
                    >
                      SEARCH ON {activeSiteObj.shortLabel} <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {topItems.map((item) => (
                      <div
                        key={item.id}
                        className="bg-[#19130f] border border-[#30261f] hover:border-orange-500/60 rounded-xl overflow-hidden flex flex-col transition-all"
                      >
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="relative aspect-[4/3] bg-black overflow-hidden block group"
                        >
                          <img
                            src={item.thumbnailUrl}
                            alt={item.title}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/80 border border-orange-400/60 text-orange-300 text-[10px] font-black">
                            #{item.rank} TOP
                          </span>
                          <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/80 text-stone-100 text-[10px] font-black">
                            {item.assetType}
                          </span>
                        </a>
                        <div className="p-3 flex-1 flex flex-col gap-2">
                          <div className="text-[11px] font-black text-stone-100 line-clamp-2 leading-snug">
                            {item.title}
                          </div>

                          {/* Real Metrics */}
                          <div className="grid grid-cols-3 gap-1.5 text-center bg-[#100c0a] border border-[#2a2019] rounded-lg p-1.5">
                            <div>
                              <div className="text-[8px] font-bold text-stone-500">DL</div>
                              <div className="text-[11px] font-mono font-black text-orange-400">
                                {item.downloads !== null ? item.downloads.toLocaleString() : '—'}
                              </div>
                            </div>
                            <div>
                              <div className="text-[8px] font-bold text-stone-500 flex items-center justify-center gap-0.5">
                                <Eye className="w-2.5 h-2.5" /> VW
                              </div>
                              <div className="text-[11px] font-mono font-black text-sky-300">
                                {item.views !== null ? item.views.toLocaleString() : '—'}
                              </div>
                            </div>
                            <div>
                              <div className="text-[8px] font-bold text-stone-500 flex items-center justify-center gap-0.5">
                                <Heart className="w-2.5 h-2.5" /> LK
                              </div>
                              <div className="text-[11px] font-mono font-black text-rose-300">
                                {item.likes !== null ? item.likes.toLocaleString() : '—'}
                              </div>
                            </div>
                          </div>

                          {/* Clickable Copyable Keywords */}
                          <div className="flex flex-wrap gap-1 mt-auto">
                            {item.tags.slice(0, 4).map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(tag);
                                  setCopiedTag(`${item.id}-${tag}`);
                                  setTimeout(() => setCopiedTag(null), 1200);
                                  onNotify(`Copied keyword: ${tag}`, 'success');
                                }}
                                className="px-1.5 py-0.5 rounded bg-[#261e18] hover:bg-orange-500 hover:text-stone-950 text-stone-300 text-[9px] font-bold inline-flex items-center gap-0.5 transition-colors"
                              >
                                {copiedTag === `${item.id}-${tag}` ? 'COPIED' : tag}
                                <Copy className="w-2 h-2 opacity-60" />
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Highlights & Overlaps Modal (keeps calendar zero-scroll!) */}
      {showHighlights && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#16110e] border border-[#32261e] shadow-2xl rounded-2xl max-w-4xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#2a2019] pb-3">
              <h3 className="text-lg font-black text-white">
                {MONTHS[viewMonth]} {viewYear} Highlights ({monthEventsList.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowHighlights(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:bg-[#241b15] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {overlaps.length > 0 && (
              <div className="bg-amber-500/10 border border-amber-500/35 rounded-xl p-3.5 flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-200 font-bold">
                  <strong>{overlaps.length} Overlapping Window{overlaps.length === 1 ? '' : 's'}:</strong>{' '}
                  Priority between <strong>{overlaps[0].eventA.name}</strong> and <strong>{overlaps[0].eventB.name}</strong> is{' '}
                  <strong className="text-orange-300">{overlaps[0].recommendedPrimary}</strong>.
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {monthEventsList.map(({ event, ms }) => (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => {
                    setShowHighlights(false);
                    onSelectEvent(event.id);
                  }}
                  className="text-left p-4 rounded-xl border border-[#342921] hover:border-orange-500/60 bg-[#1a1410] hover:bg-orange-500/[0.08] transition-colors space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs font-extrabold">
                    <span className="text-orange-400">{event.category}</span>
                    <span className="font-mono text-emerald-400">SCORE {event.opportunityScore}</span>
                  </div>
                  <div className="text-sm font-black text-stone-50 leading-snug">{event.name}</div>
                  <div className="text-xs text-stone-300 font-mono font-bold">
                    START {formatShortDate(ms.productionStartDate)} · EVENT {formatShortDate(event.date)}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Overlap Notice on non-monthly views */}
      {viewMode !== 'monthly' && overlaps.length > 0 && (
        <div className="shrink-0 bg-amber-500/10 border border-amber-500/35 rounded-xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-200 font-semibold">
            <strong>{overlaps.length} Overlapping Production Window{overlaps.length === 1 ? '' : 's'}:</strong>{' '}
            Top priority between <strong>{overlaps[0].eventA.name}</strong> and <strong>{overlaps[0].eventB.name}</strong> is{' '}
            <strong className="text-orange-300">{overlaps[0].recommendedPrimary}</strong>.
          </div>
        </div>
      )}

      {/* Heatmap Year Overview */}
      {viewMode === 'heatmap' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {MONTHS.map((month, idx) => {
            const monthEvents = filtered.filter(({ event }) => Number(event.date.slice(5, 7)) - 1 === idx);
            const avg = monthEvents.length
              ? Math.round(monthEvents.reduce((s, x) => s + x.event.opportunityScore, 0) / monthEvents.length)
              : 0;
            const bg =
              monthEvents.length === 0
                ? 'bg-[#15110e] border-[#2c221b]'
                : avg >= 84
                  ? 'bg-emerald-500/15 border-emerald-500/35'
                  : avg >= 76
                    ? 'bg-orange-500/15 border-orange-500/40'
                    : 'bg-amber-500/10 border-amber-500/30';
            return (
              <button
                key={month}
                type="button"
                onClick={() => {
                  setViewMonth(idx);
                  setViewMode('monthly');
                }}
                className={`border rounded-2xl p-4 text-left hover:border-orange-400 transition-all ${bg}`}
              >
                <div className="flex items-center justify-between text-xs font-extrabold text-stone-200">
                  <span>{month}</span>
                  <span className="font-mono text-orange-400">{monthEvents.length}</span>
                </div>
                <div className="mt-2 text-2xl font-extrabold font-mono text-white">{avg || '—'}</div>
                <div className="text-[10px] text-stone-400 mt-1 truncate">
                  {monthEvents.length ? monthEvents.map((m) => m.event.name).join(', ') : 'No events'}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Country Grid */}
      {viewMode === 'country' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {countries.map((country) => {
            const list = filtered.filter(({ event }) => event.countries.includes(country));
            return (
              <div key={country} className="bg-[#15110e] border border-[#2c221b] rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between border-b border-[#2a2019] pb-2">
                  <h3 className="text-sm font-extrabold text-stone-100">{country}</h3>
                  <span className="text-xs font-mono font-bold text-orange-400">{list.length}</span>
                </div>
                {list.map(({ event, ms }) => (
                  <button
                    key={event.id}
                    type="button"
                    onClick={() => onSelectEvent(event.id)}
                    className="w-full py-1.5 flex items-center justify-between text-left hover:text-orange-400 text-xs"
                  >
                    <span className="truncate font-bold text-stone-200">{event.name}</span>
                    <span className="font-mono text-stone-400 shrink-0 ml-2">{formatShortDate(event.date)} · {ms.daysUntilEvent}D</span>
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {/* List / 90-Day / Saved Table */}
      {(viewMode === 'list' || viewMode === '90-day' || viewMode === 'saved') && (
        <div className="bg-[#15110e] border border-[#2c221b] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#120e0b] border-b border-[#2a2019] text-stone-400 text-[10px] font-extrabold">
                  <th className="py-3 px-4">Event</th>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Start ({leadDaysOverride}d)</th>
                  <th className="py-3 px-3 text-right">Left</th>
                  <th className="py-3 px-3 text-right">Score</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#241b15]">
                {filtered.map(({ event, ms }) => (
                  <tr key={event.id} className="hover:bg-orange-500/[0.06] transition-colors">
                    <td className="py-3 px-4">
                      <button type="button" onClick={() => onSelectEvent(event.id)} className="text-left group">
                        <div className="font-extrabold text-stone-100 group-hover:text-orange-400">{event.name}</div>
                        <div className="text-[10px] text-stone-400">{event.category} · {event.countries.slice(0, 3).join(', ')}</div>
                      </button>
                    </td>
                    <td className="py-3 px-3 font-mono text-stone-300 whitespace-nowrap">{formatDisplayDate(event.date)}</td>
                    <td className="py-3 px-3 font-mono text-emerald-400 whitespace-nowrap">{formatShortDate(ms.productionStartDate)}</td>
                    <td className="py-3 px-3 text-right font-mono text-stone-300">{ms.daysUntilEvent < 0 ? `${Math.abs(ms.daysUntilEvent)}D AGO` : `${ms.daysUntilEvent}D`}</td>
                    <td className="py-3 px-3 text-right font-mono font-extrabold text-orange-400">{event.opportunityScore}</td>
                    <td className="py-3 px-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${statusBadgeClass(ms.computedStatus)}`}>
                        {ms.computedStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => onSelectEvent(event.id)} className="px-2.5 py-1 text-[10px] font-extrabold bg-[#211914] hover:bg-orange-500 hover:text-stone-950 text-stone-200 rounded">
                          Open
                        </button>
                        <button type="button" onClick={() => onToggleSave(event.id)} className={`p-1 rounded ${event.saved ? 'text-orange-400' : 'text-stone-500 hover:text-stone-200'}`}>
                          <Bookmark className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => onToggleIgnore(event.id)} className="p-1 text-stone-500 hover:text-amber-400">
                          <EyeOff className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Event Detail Modal */}
      {selectedPair && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#16110e] border border-[#32261e] shadow-2xl rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-[#16110e] border-b border-[#2a2019] px-6 py-4 flex items-start justify-between gap-4 z-10">
              <div>
                <div className="text-[11px] font-extrabold text-orange-400">
                  {selectedPair.event.category} · {selectedPair.event.verificationStatus}
                </div>
                <h2 className="text-xl font-extrabold text-stone-50 mt-0.5">{selectedPair.event.name}</h2>
              </div>
              <button type="button" onClick={() => onSelectEvent(null)} className="p-1.5 rounded-lg text-stone-400 hover:bg-[#241b15] hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-5">
              <p className="text-xs text-stone-300 leading-relaxed">{selectedPair.event.description}</p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                {[
                  { label: `Start (${leadDaysOverride}d)`, val: formatDisplayDate(selectedPair.ms.productionStartDate), cls: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200' },
                  { label: '30-Day Check', val: formatDisplayDate(selectedPair.ms.checkpoint30Day), cls: 'bg-sky-500/15 border-sky-500/35 text-sky-200' },
                  { label: '15-Day Check', val: formatDisplayDate(selectedPair.ms.checkpoint15Day), cls: 'bg-amber-500/15 border-amber-500/35 text-amber-200' },
                  { label: '7-Day Upload', val: formatDisplayDate(selectedPair.ms.uploadPrep7Day), cls: 'bg-orange-500/15 border-orange-500/35 text-orange-200' },
                  { label: 'Event Date', val: formatDisplayDate(selectedPair.event.date), cls: 'bg-rose-500/15 border-rose-500/35 text-rose-200' },
                ].map((m) => (
                  <div key={m.label} className={`border rounded-xl p-3 ${m.cls}`}>
                    <div className="text-[10px] font-bold opacity-80">{m.label}</div>
                    <div className="font-mono font-extrabold mt-1">{m.val}</div>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  { type: 'image' as AssetType, title: 'Image Concepts', concepts: selectedPair.event.imageConcepts, kws: selectedPair.event.imageKeywords },
                  { type: 'vector' as AssetType, title: 'Vector Concepts', concepts: selectedPair.event.vectorConcepts, kws: selectedPair.event.vectorKeywords },
                  { type: 'illustration' as AssetType, title: 'Illustration Concepts', concepts: selectedPair.event.illustrationConcepts, kws: selectedPair.event.illustrationKeywords },
                ].map((track) => (
                  <div key={track.type} className="bg-[#100c0a] border border-[#2a2019] rounded-xl p-4 space-y-2">
                    <div className="text-xs font-extrabold text-orange-400">{track.title}</div>
                    <ul className="list-disc pl-4 text-[11px] text-stone-300 space-y-1">
                      {track.concepts.map((c, i) => <li key={i}>{c}</li>)}
                    </ul>
                    <div className="text-[10px] font-mono text-stone-400 pt-2 border-t border-[#241b15]">
                      {track.kws.join(', ')}
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#2a2019]">
                <button
                  type="button"
                  onClick={() => {
                    onAddEventTasks(selectedPair.event);
                    onSelectEvent(null);
                  }}
                  className="px-4 py-2 text-xs font-extrabold bg-orange-500 hover:bg-orange-400 text-stone-950 rounded-xl"
                >
                  Send All 3 Tracks to Daily Planner
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteEvent(selectedPair.event.id);
                    onSelectEvent(null);
                  }}
                  className="px-3 py-2 text-xs font-bold text-rose-400 hover:bg-rose-500/15 rounded-xl inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Event
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Custom Event Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleCreateCustomEvent} className="bg-[#16110e] border border-[#32261e] shadow-2xl rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#2a2019] pb-3">
              <div className="flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-orange-400" />
                <h2 className="text-base font-extrabold text-stone-50">Add Custom Event</h2>
              </div>
              <button type="button" onClick={() => setEditing(false)} className="text-stone-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-[11px] font-extrabold text-stone-400 mb-1">Event Name</label>
              <input required value={draftName} onChange={(e) => setDraftName(e.target.value)} placeholder="E.G., INTERNATIONAL TEA DAY" className="w-full bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl px-3 py-2 text-xs font-bold text-stone-100 outline-none" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-extrabold text-stone-400 mb-1">Official Date</label>
                <input required type="date" value={draftDate} onChange={(e) => setDraftDate(e.target.value)} className="w-full bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl px-3 py-2 text-xs font-mono text-stone-100 outline-none" />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold text-stone-400 mb-1">Lead Time (Days)</label>
                <input type="number" min={7} max={180} value={draftLead} onChange={(e) => setDraftLead(Number(e.target.value))} className="w-full bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl px-3 py-2 text-xs font-mono text-stone-100 outline-none" />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-extrabold text-stone-400 mb-1">Category</label>
              <select value={draftCategory} onChange={(e) => setDraftCategory(e.target.value as EventCategory)} className="w-full bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl px-3 py-2 text-xs font-bold text-stone-100 outline-none">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-extrabold text-stone-400 mb-1">Countries</label>
              <div className="flex flex-wrap gap-1.5">
                {countries.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setDraftCountries((prev) => prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c])}
                    className={`px-2.5 py-1 text-[10px] font-extrabold rounded border ${draftCountries.includes(c) ? 'bg-orange-500 border-orange-400 text-stone-950' : 'bg-[#0e0b09] border-[#352920] text-stone-400'}`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-extrabold text-stone-400 mb-1">Description</label>
              <textarea rows={2} value={draftDesc} onChange={(e) => setDraftDesc(e.target.value)} className="w-full bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl px-3 py-2 text-xs text-stone-100 outline-none" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(false)} className="px-4 py-2 text-xs font-bold text-stone-400 hover:bg-[#211914] rounded-xl">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-extrabold bg-orange-500 hover:bg-orange-400 text-stone-950 rounded-xl">Save Event</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
