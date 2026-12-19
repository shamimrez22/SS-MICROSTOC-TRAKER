import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardPlus,
  Clock,
  Copy,
  ExternalLink,
  Flame,
  ListChecks,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  AssetType,
  DailyTask,
  DesignOpportunity,
  KeywordRecord,
  MicrostockEvent,
  NavSectionId,
  ProductionRecord,
  SalesRecord,
  UserPreferences,
} from '../types';
import {
  calculateEventMilestones,
  diffCalendarDays,
  formatISODate,
  getTodayISO,
} from '../utils/dateUtils';
import { checkContentCompliance } from '../utils/contentGuard';
import { buildAllMarketplaceLinks, buildMarketplaceUrl } from '../utils/marketplaces';
import { DailyVideoDisplays } from './DailyVideoDisplays';

interface DashboardViewProps {
  events: MicrostockEvent[];
  designs: DesignOpportunity[];
  tasks: DailyTask[];
  production: ProductionRecord[];
  sales: SalesRecord[];
  keywords: KeywordRecord[];
  preferences: UserPreferences;
  geminiConfigured: boolean;
  onNavigate: (section: NavSectionId) => void;
  onOpenEvent: (eventId: string) => void;
  onAddEventTasks: (event: MicrostockEvent) => void;
  onAddDesignToPlan: (design: DesignOpportunity) => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
  onInspectDesign: (design: DesignOpportunity) => void;
  onSyncLiveHolidays?: () => Promise<void>;
  syncingHolidays?: boolean;
}

interface WeeklyItemState {
  doneDate: string; // ISO date when marked done (stays completed & visible in back for 7 days)
  completedAt: number; // timestamp so newest completed goes to back cleanly
}

const WEEKLY_QUEUE_KEY = 'microstock_weekly_work_queue_v1';

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = [
  'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
  'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER',
];

const APPROVAL_CUTOFF_DAYS = 14; // Marketplace approval & indexing takes ~1-2+ weeks

function getUrgencyMeta(daysUntilEvent: number, daysUntilStart: number) {
  if (daysUntilEvent <= APPROVAL_CUTOFF_DAYS) {
    return {
      label: 'PAST',
      isPast: true,
      badgeClass: 'bg-stone-800 text-stone-400 border border-stone-700',
      borderClass: 'border-l-stone-600',
      pillLabel: 'TOO LATE FOR APPROVAL',
    };
  }
  if (daysUntilStart <= 0) {
    return {
      label: 'START NOW',
      isPast: false,
      badgeClass: 'bg-amber-500/15 text-amber-300 border border-amber-500/40',
      borderClass: 'border-l-orange-500',
      pillLabel: 'PRODUCTION WINDOW OPEN',
    };
  }
  if (daysUntilStart <= 14) {
    return {
      label: 'THIS WEEK',
      isPast: false,
      badgeClass: 'bg-orange-500/20 text-orange-300 border border-orange-500/45',
      borderClass: 'border-l-orange-400',
      pillLabel: 'PREP WINDOW STARTING',
    };
  }
  return {
    label: 'PLANNED',
    isPast: false,
    badgeClass: 'bg-stone-800 text-stone-300 border border-stone-700',
    borderClass: 'border-l-stone-500',
    pillLabel: 'SCHEDULED UPCOMING',
  };
}

function buildSmartSearchTerms(topic: string, assetType: AssetType | 'all', matchedEvent?: MicrostockEvent): string[] {
  const base = topic.trim();
  if (!base) return [];

  if (matchedEvent) {
    if (assetType === 'image') return matchedEvent.imageKeywords.slice(0, 6);
    if (assetType === 'vector') return matchedEvent.vectorKeywords.slice(0, 6);
    if (assetType === 'illustration') return matchedEvent.illustrationKeywords.slice(0, 6);
    return [
      matchedEvent.imageKeywords[0],
      matchedEvent.vectorKeywords[0],
      matchedEvent.illustrationKeywords[0],
      `${base} minimalist background`,
      `${base} flat lay no people`,
      `${base} commercial banner copy space`,
    ].filter(Boolean);
  }

  if (assetType === 'image') {
    return [
      `${base} flat lay`,
      `${base} minimalist background`,
      `${base} isolated white background`,
      `${base} product photography`,
      `${base} copy space no people`,
      `${base} texture overhead`,
    ];
  }
  if (assetType === 'vector') {
    return [
      `${base} vector`,
      `${base} seamless pattern`,
      `${base} geometric border eps`,
      `${base} icon set svg`,
      `${base} greeting card template`,
      `${base} minimalist frame`,
    ];
  }
  if (assetType === 'illustration') {
    return [
      `${base} illustration`,
      `${base} botanical artwork`,
      `${base} watercolor editorial`,
      `${base} minimalist poster art`,
      `${base} architectural scene no people`,
      `${base} gouache texture art`,
    ];
  }

  return [
    `${base} minimalist background`,
    `${base} flat lay no people`,
    `${base} vector seamless pattern`,
    `${base} icon set`,
    `${base} greeting frame copy space`,
    `${base} editorial illustration`,
  ];
}

function loadWeeklyQueue(): Record<string, WeeklyItemState> {
  try {
    const raw = localStorage.getItem(WEEKLY_QUEUE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, WeeklyItemState>;
  } catch {
    return {};
  }
}

export function DashboardView({
  events,
  designs,
  sales,
  preferences,
  onNavigate,
  onOpenEvent,
  onAddEventTasks,
  onAddDesignToPlan,
  onNotify,
  onInspectDesign,
  onSyncLiveHolidays,
  syncingHolidays = false,
}: DashboardViewProps) {
  const todayISO = getTodayISO();
  const initialDate = new Date(`${todayISO}T00:00:00`);
  const [calYear, setCalYear] = useState(initialDate.getFullYear());
  const [calMonth, setCalMonth] = useState(initialDate.getMonth());
  const [activeTab, setActiveTab] = useState<'today' | 'queue' | 'search' | 'top' | 'calendar'>('today');

  // 7-day completed/worked state persisted in localStorage
  const [weeklyState, setWeeklyState] = useState<Record<string, WeeklyItemState>>(() => {
    const stored = loadWeeklyQueue();
    const cleaned: Record<string, WeeklyItemState> = {};
    for (const [id, info] of Object.entries(stored)) {
      if (diffCalendarDays(info.doneDate, todayISO) < 7) {
        cleaned[id] = info;
      }
    }
    return cleaned;
  });

  useEffect(() => {
    try {
      localStorage.setItem(WEEKLY_QUEUE_KEY, JSON.stringify(weeklyState));
    } catch {
      // ignore storage errors
    }
  }, [weeklyState]);

  const todayDisplay = useMemo(() => {
    const d = new Date(`${todayISO}T00:00:00`);
    return {
      weekday: d.toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase(),
      dayNum: d.toLocaleDateString('en-US', { day: '2-digit' }),
      monthYear: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase(),
    };
  }, [todayISO]);

  // All upcoming events + 7-day rotating queue (actionable FIRST, done SECOND, PAST at the very BACK)
  const eventStats = useMemo(() => {
    const active = events
      .filter((e) => !e.ignored)
      .map((e) => ({
        event: e,
        ms: calculateEventMilestones(e, preferences.defaultLeadTimeDays, todayISO),
      }))
      .sort((a, b) => a.ms.daysUntilEvent - b.ms.daysUntilEvent);

    const upcoming90 = active.filter((a) => a.ms.daysUntilEvent >= 0 && a.ms.daysUntilEvent <= 90);
    const actionable = upcoming90.filter((a) => a.ms.daysUntilEvent > APPROVAL_CUTOFF_DAYS);
    const pastWindow = upcoming90.filter((a) => a.ms.daysUntilEvent <= APPROVAL_CUTOFF_DAYS);

    const activeItems = actionable.filter((item) => !weeklyState[item.event.id]).slice(0, 6);
    const doneItems = actionable
      .filter((item) => Boolean(weeklyState[item.event.id]))
      .sort((a, b) => (weeklyState[a.event.id]?.completedAt || 0) - (weeklyState[b.event.id]?.completedAt || 0));

    return {
      allActive: active,
      upcoming90,
      actionable,
      pastWindow,
      weeklyQueue: [...activeItems, ...doneItems, ...pastWindow],
      activeCount: activeItems.length,
      doneCount: doneItems.length,
      pastCount: pastWindow.length,
      todayFocus: activeItems[0] ?? doneItems[0] ?? actionable[0] ?? null,
    };
  }, [events, preferences.defaultLeadTimeDays, todayISO, weeklyState]);

  const markWeeklyDone = (eventId: string, eventName: string) => {
    setWeeklyState((prev) => ({
      ...prev,
      [eventId]: { doneDate: todayISO, completedAt: Date.now() },
    }));
    onNotify(`"${eventName.toUpperCase()}" MARKED DONE & MOVED TO BACK (7-DAY TRACKER).`, 'success');
  };

  const restoreWeeklyItem = (eventId: string, eventName: string) => {
    setWeeklyState((prev) => {
      const next = { ...prev };
      delete next[eventId];
      return next;
    });
    onNotify(`"${eventName.toUpperCase()}" BROUGHT BACK TO FRONT.`, 'info');
  };

  // Market Search Builder State (defaults to #1 actionable event, skipping PAST)
  const [searchTopic, setSearchTopic] = useState<string>(eventStats.todayFocus?.event.name || 'Australia Day');
  const [selectedTerm, setSelectedTerm] = useState<string | null>(null);
  const [searchType, setSearchType] = useState<AssetType | 'all'>('all');
  const [copiedTerm, setCopiedTerm] = useState<string | null>(null);
  const [topSellerFilter, setTopSellerFilter] = useState<AssetType | 'all'>('all');

  const matchedEvent = useMemo(
    () =>
      eventStats.allActive.find(
        (a) => a.event.name.toLowerCase() === searchTopic.trim().toLowerCase()
      )?.event,
    [eventStats.allActive, searchTopic]
  );

  const complianceCheck = useMemo(() => checkContentCompliance(searchTopic), [searchTopic]);

  const suggestedQueries = useMemo(
    () => (complianceCheck.compliant ? buildSmartSearchTerms(searchTopic, searchType, matchedEvent) : []),
    [searchTopic, searchType, matchedEvent, complianceCheck.compliant]
  );

  // Live buyer keyword suggestions from /api/live/keywords (Google Suggest, zero key)
  const [liveKeywords, setLiveKeywords] = useState<string[]>([]);
  const [liveKeywordsLoading, setLiveKeywordsLoading] = useState(false);
  const [liveKeywordsError, setLiveKeywordsError] = useState<string | null>(null);
  const [liveKwTick, setLiveKwTick] = useState(0);

  useEffect(() => {
    if (activeTab !== 'search') return;
    const q = searchTopic.trim();
    if (q.length < 2 || !complianceCheck.compliant) {
      setLiveKeywords([]);
      setLiveKeywordsError(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLiveKeywordsLoading(true);
      setLiveKeywordsError(null);
      try {
        const params = new URLSearchParams({ q, assetType: searchType });
        const res = await fetch(`/api/live/keywords?${params.toString()}`, {
          signal: controller.signal,
        });
        const json = (await res.json()) as { keywords?: string[]; error?: string };
        if (!res.ok) {
          setLiveKeywords([]);
          setLiveKeywordsError(json.error || 'LIVE KEYWORD SOURCE UNAVAILABLE.');
        } else {
          setLiveKeywords(Array.isArray(json.keywords) ? json.keywords : []);
        }
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setLiveKeywordsError('COULD NOT REACH LIVE KEYWORD FEED.');
        }
      } finally {
        setLiveKeywordsLoading(false);
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activeTab, searchTopic, searchType, complianceCheck.compliant, liveKwTick]);

  const activeSearchQuery = useMemo(() => {
    if (!complianceCheck.compliant) return '';
    if (selectedTerm && (liveKeywords.includes(selectedTerm) || suggestedQueries.includes(selectedTerm))) {
      return selectedTerm;
    }
    return liveKeywords[0] || suggestedQueries[0] || searchTopic.trim();
  }, [selectedTerm, liveKeywords, suggestedQueries, searchTopic, complianceCheck.compliant]);

  const marketplaceUrls = useMemo(
    () => (activeSearchQuery ? buildAllMarketplaceLinks(activeSearchQuery, searchType) : []),
    [activeSearchQuery, searchType]
  );

  const handleCopy = (term: string) => {
    navigator.clipboard?.writeText(term);
    setCopiedTerm(term);
    onNotify(`COPIED: "${term.toUpperCase()}"`, 'success');
    setTimeout(() => setCopiedTerm((c) => (c === term ? null : c)), 1800);
  };

  // Top-selling / highest-demand updated commercial concepts (honest source labeling)
  const hasRealSales = useMemo(() => sales.length > 0, [sales]);
  const topSellingItems = useMemo(() => {
    if (hasRealSales && topSellerFilter !== 'all') {
      const filteredSales = sales
        .filter((s) => s.status === 'Sold' && s.assetType === topSellerFilter)
        .sort((a, b) => b.downloads - a.downloads || b.revenue - a.revenue)
        .slice(0, 6);
      if (filteredSales.length > 0) {
        return filteredSales.map((s) => ({
          id: s.id,
          title: s.title,
          assetType: s.assetType,
          subtitle: `${s.marketplace} · ${s.downloads} DOWNLOADS · $${s.revenue.toFixed(2)}`,
          badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
          query: s.keywords[0] || s.title,
          design: null as DesignOpportunity | null,
          scoreText: `$${s.revenue.toFixed(2)}`,
        }));
      }
    }

    return [...designs]
      .filter((d) => topSellerFilter === 'all' || d.assetType === topSellerFilter)
      .sort((a, b) => b.opportunityScore - a.opportunityScore || b.scoreBreakdown.demandEvidence - a.scoreBreakdown.demandEvidence)
      .slice(0, 8)
      .map((d) => ({
        id: d.id,
        title: d.title,
        assetType: d.assetType,
        subtitle: `${d.eventName} · ${d.category}`,
        badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
        query: d.keywords[0] || d.title,
        design: d,
        scoreText: `SCORE ${d.opportunityScore}`,
      }));
  }, [designs, sales, hasRealSales, topSellerFilter]);

  // Full-month color-coded grid
  const monthGrid = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;

    const cells: Array<{
      iso: string | null;
      day: number | null;
      hasEvent: boolean;
      hasStart: boolean;
      hasPrep: boolean;
      inWindow: boolean;
      label: string;
      primaryEventId: string | null;
      count: number;
    }> = [];

    for (let i = 0; i < totalCells; i++) {
      const dayNum = i - firstDay + 1;
      if (dayNum < 1 || dayNum > daysInMonth) {
        cells.push({
          iso: null,
          day: null,
          hasEvent: false,
          hasStart: false,
          hasPrep: false,
          inWindow: false,
          label: '',
          primaryEventId: null,
          count: 0,
        });
        continue;
      }

      const iso = formatISODate(new Date(calYear, calMonth, dayNum));
      const matchedEvents = eventStats.allActive.filter((a) => a.event.date === iso);
      const matchedStarts = eventStats.allActive.filter((a) => a.ms.productionStartDate === iso);
      const matchedPreps = eventStats.allActive.filter((a) => a.ms.uploadPrep7Day === iso);
      const matchedWindows = eventStats.allActive.filter(
        (a) => iso > a.ms.productionStartDate && iso < a.event.date && iso !== a.ms.uploadPrep7Day
      );

      let label = '';
      let primaryEventId: string | null = null;
      if (matchedEvents.length > 0) {
        label = matchedEvents[0].event.name;
        primaryEventId = matchedEvents[0].event.id;
      } else if (matchedStarts.length > 0) {
        label = `START: ${matchedStarts[0].event.name}`;
        primaryEventId = matchedStarts[0].event.id;
      } else if (matchedPreps.length > 0) {
        label = `PREP: ${matchedPreps[0].event.name}`;
        primaryEventId = matchedPreps[0].event.id;
      } else if (matchedWindows.length > 0) {
        primaryEventId = matchedWindows[0].event.id;
      }

      cells.push({
        iso,
        day: dayNum,
        hasEvent: matchedEvents.length > 0,
        hasStart: matchedStarts.length > 0,
        hasPrep: matchedPreps.length > 0,
        inWindow: matchedWindows.length > 0,
        label,
        primaryEventId,
        count: matchedEvents.length + matchedStarts.length + matchedPreps.length,
      });
    }
    return cells;
  }, [calYear, calMonth, eventStats.allActive]);

  const shiftMonth = (delta: number) => {
    const d = new Date(calYear, calMonth + delta, 1);
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth());
  };

  const focusEv = eventStats.todayFocus;
  const focusUrgency = focusEv ? getUrgencyMeta(focusEv.ms.daysUntilEvent, focusEv.ms.daysUntilStart) : null;

  return (
    <div className="space-y-4">
      {/* COMMAND HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="space-y-0.5">
          <div className="text-[10px] font-extrabold tracking-widest text-orange-400">
            MICROSTOCK INTELLIGENCE
          </div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-stone-50 tracking-tight leading-tight">
            YOUR DESIGN COMMAND CENTER
          </h1>
          <p className="text-[11px] font-semibold text-stone-400">
            DAILY EVENT BRIEFING, EVERGREEN NICHE VIDEO &amp; 7-DAY WORK QUEUE.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onSyncLiveHolidays && (
            <button
              type="button"
              onClick={() => void onSyncLiveHolidays()}
              disabled={syncingHolidays}
              className="px-4 py-2.5 rounded-xl bg-[#18130f] hover:bg-[#231b15] border border-emerald-500/40 text-emerald-300 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingHolidays ? 'animate-spin' : ''}`} />
              {syncingHolidays ? 'SYNCING...' : 'SYNC LIVE HOLIDAYS'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('calendar')}
            className="px-4 py-2.5 rounded-xl bg-[#18130f] hover:bg-[#231b15] border border-[#352920] text-stone-100 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
          >
            OPEN EVENT CALENDAR
            <ArrowUpRight className="w-3.5 h-3.5 text-orange-400" />
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('search')}
            className="px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-stone-950 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-[0_0_24px_-6px_rgba(249,115,22,0.75)] transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            RESEARCH OPPORTUNITIES
          </button>
        </div>
      </div>

      {/* SEPARATE TOP DASHBOARD OPTION BUTTONS */}
      <nav aria-label="Dashboard sections" className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => setActiveTab('today')}
          className={`rounded-xl border px-4 py-2.5 text-xs font-extrabold inline-flex items-center gap-2 whitespace-nowrap transition-all ${
            activeTab === 'today'
              ? 'bg-orange-500 text-stone-950 border-orange-400 shadow-[0_0_20px_-6px_rgba(249,115,22,0.7)]'
              : 'bg-[#15110e] text-stone-300 border-[#2e231b] hover:border-orange-500/45 hover:text-white'
          }`}
        >
          <Clock className="w-4 h-4" />
          TODAY
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('queue')}
          className={`rounded-xl border px-4 py-2.5 text-xs font-extrabold inline-flex items-center gap-2 whitespace-nowrap transition-all ${
            activeTab === 'queue'
              ? 'bg-orange-500 text-stone-950 border-orange-400 shadow-[0_0_20px_-6px_rgba(249,115,22,0.7)]'
              : 'bg-[#15110e] text-stone-300 border-[#2e231b] hover:border-orange-500/45 hover:text-white'
          }`}
        >
          <ListChecks className="w-4 h-4" />
          7-DAY QUEUE
          <span
            className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold leading-none ${
              activeTab === 'queue'
                ? 'bg-stone-950/20 text-stone-950'
                : 'bg-orange-500/20 text-orange-300'
            }`}
          >
            {eventStats.activeCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('search')}
          className={`rounded-xl border px-4 py-2.5 text-xs font-extrabold inline-flex items-center gap-2 whitespace-nowrap transition-all ${
            activeTab === 'search'
              ? 'bg-orange-500 text-stone-950 border-orange-400 shadow-[0_0_20px_-6px_rgba(249,115,22,0.7)]'
              : 'bg-[#15110e] text-stone-300 border-[#2e231b] hover:border-orange-500/45 hover:text-white'
          }`}
        >
          <Search className="w-4 h-4" />
          MARKET SEARCH
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('top')}
          className={`rounded-xl border px-4 py-2.5 text-xs font-extrabold inline-flex items-center gap-2 whitespace-nowrap transition-all ${
            activeTab === 'top'
              ? 'bg-orange-500 text-stone-950 border-orange-400 shadow-[0_0_20px_-6px_rgba(249,115,22,0.7)]'
              : 'bg-[#15110e] text-stone-300 border-[#2e231b] hover:border-orange-500/45 hover:text-white'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          TOP SELLING
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('calendar')}
          className={`rounded-xl border px-4 py-2.5 text-xs font-extrabold inline-flex items-center gap-2 whitespace-nowrap transition-all ${
            activeTab === 'calendar'
              ? 'bg-orange-500 text-stone-950 border-orange-400 shadow-[0_0_20px_-6px_rgba(249,115,22,0.7)]'
              : 'bg-[#15110e] text-stone-300 border-[#2e231b] hover:border-orange-500/45 hover:text-white'
          }`}
        >
          <CalendarDays className="w-4 h-4" />
          CALENDAR
        </button>
      </nav>

      {/* 1. TODAY TAB — ZERO-SCROLL COMPACT DATE STRIP + DUAL VIDEO DISPLAYS + 4 KPI CARDS */}
      {activeTab === 'today' && (
        <div className="space-y-4">
          {/* Compact Single-Row Today's Date & Next Actionable Event Strip */}
          <section className="relative overflow-hidden bg-gradient-to-r from-[#1c140e] via-[#15100c] to-[#19130f] border border-[#32261d] rounded-2xl px-5 py-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 min-w-0">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-500/15 border border-orange-500/35 text-[10px] font-extrabold text-orange-300 shrink-0">
                <Flame className="w-3 h-3 text-orange-400" />
                {todayDisplay.weekday}
              </div>
              <div className="text-xl sm:text-2xl font-extrabold text-white tracking-tight leading-none shrink-0">
                {todayDisplay.dayNum} {todayDisplay.monthYear}
              </div>
              {focusEv && focusUrgency && (
                <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
                  <span className="text-stone-600">·</span>
                  <span className="text-stone-400">FOCUS:</span>
                  <span className="text-orange-400">{focusEv.event.name}</span>
                  <span className="px-2 py-0.5 rounded-md bg-orange-500/15 border border-orange-500/40 text-orange-300 text-[10px] font-mono tabular-nums">
                    {focusEv.ms.daysUntilEvent}D LEFT ({focusEv.event.date})
                  </span>
                </div>
              )}
            </div>

            {focusEv && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onAddEventTasks(focusEv.event)}
                  className="px-3.5 py-2 text-[11px] font-extrabold bg-orange-500 hover:bg-orange-400 text-stone-950 rounded-xl inline-flex items-center gap-1.5 shadow-[0_0_18px_-6px_rgba(249,115,22,0.75)] transition-colors"
                >
                  <ClipboardPlus className="w-3.5 h-3.5" />
                  ADD TO PLAN
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchTopic(focusEv.event.name);
                    setActiveTab('search');
                  }}
                  className="px-3 py-2 text-[11px] font-extrabold bg-[#1e1712] hover:bg-[#2a2019] border border-[#3d2f24] text-stone-100 rounded-xl transition-colors"
                >
                  SEARCH
                </button>
                {!weeklyState[focusEv.event.id] && (
                  <button
                    type="button"
                    onClick={() => markWeeklyDone(focusEv.event.id, focusEv.event.name)}
                    className="px-3 py-2 text-[11px] font-extrabold bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 rounded-xl inline-flex items-center gap-1 transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    DONE
                  </button>
                )}
              </div>
            )}
          </section>

          {/* 7-DAY E-COMMERCE STYLE HERO SLIDER — EVENT + EVERGREEN NICHE & KEYWORDS */}
          <DailyVideoDisplays
            todayISO={todayISO}
            focusEvent={focusEv?.event ?? null}
            daysUntilFocus={focusEv?.ms.daysUntilEvent ?? 0}
            queueEvents={eventStats.actionable.slice(0, 7).map((a) => ({
              event: a.event,
              daysUntil: a.ms.daysUntilEvent,
            }))}
            onAddEventTasks={onAddEventTasks}
            onSearchTopic={(topic) => {
              setSearchTopic(topic);
              setSelectedTerm(null);
              setActiveTab('search');
            }}
            onNotify={onNotify}
          />

          {/* Compact 4-Column KPI Stat Row */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('queue')}
              className="text-left bg-[#15110e] hover:bg-[#1c1611] border border-[#2c221b] hover:border-orange-500/40 rounded-xl px-4 py-3 flex items-center justify-between gap-2 transition-all"
            >
              <div>
                <div className="text-[10px] font-extrabold text-stone-400">7-DAY QUEUE</div>
                <div className="text-2xl font-extrabold text-white tabular-nums leading-tight">
                  {eventStats.activeCount}
                </div>
              </div>
              <div className="w-9 h-9 rounded-lg bg-orange-500/15 border border-orange-500/30 flex items-center justify-center shrink-0">
                <ListChecks className="w-4 h-4 text-orange-400" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('queue')}
              className="text-left bg-[#15110e] hover:bg-[#1c1611] border border-[#2c221b] hover:border-emerald-500/40 rounded-xl px-4 py-3 flex items-center justify-between gap-2 transition-all"
            >
              <div>
                <div className="text-[10px] font-extrabold text-stone-400">DONE (7D)</div>
                <div className="text-2xl font-extrabold text-white tabular-nums leading-tight">
                  {eventStats.doneCount}
                </div>
              </div>
              <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('queue')}
              className="text-left bg-[#15110e] hover:bg-[#1c1611] border border-[#2c221b] hover:border-stone-500/40 rounded-xl px-4 py-3 flex items-center justify-between gap-2 transition-all"
            >
              <div>
                <div className="text-[10px] font-extrabold text-stone-400">PAST (≤14D)</div>
                <div className="text-2xl font-extrabold text-stone-300 tabular-nums leading-tight">
                  {eventStats.pastCount}
                </div>
              </div>
              <div className="w-9 h-9 rounded-lg bg-stone-800 border border-stone-700 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4 text-stone-400" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('calendar')}
              className="text-left bg-[#15110e] hover:bg-[#1c1611] border border-[#2c221b] hover:border-orange-500/40 rounded-xl px-4 py-3 flex items-center justify-between gap-2 transition-all"
            >
              <div>
                <div className="text-[10px] font-extrabold text-stone-400">UPCOMING (90D)</div>
                <div className="text-2xl font-extrabold text-white tabular-nums leading-tight">
                  {eventStats.upcoming90.length}
                </div>
              </div>
              <div className="w-9 h-9 rounded-lg bg-orange-500/15 border border-orange-500/30 flex items-center justify-center shrink-0">
                <CalendarDays className="w-4 h-4 text-orange-400" />
              </div>
            </button>
          </div>
        </div>
      )}

      {/* 2. 7-DAY (1 WEEK) WORK QUEUE */}
      {activeTab === 'queue' && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-white">
                7-DAY WEEKLY WORK QUEUE
              </h2>
              <p className="text-[11px] font-semibold text-stone-400">
                STAYS FOR 1 WEEK · CLICK DONE TO CHANGE COLOR &amp; SEND TO BACK · CLICK WORK AGAIN ANYTIME
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="text-[11px] font-extrabold text-orange-400 hover:text-orange-300 inline-flex items-center gap-1 self-start sm:self-auto"
            >
              ALL EVENTS <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {eventStats.weeklyQueue.map(({ event, ms }, idx) => {
              const doneInfo = weeklyState[event.id];
              const isDone = Boolean(doneInfo);
              const u = getUrgencyMeta(ms.daysUntilEvent, ms.daysUntilStart);
              const isPast = u.isPast;
              const daysLeftInWeek = doneInfo ? Math.max(0, 7 - diffCalendarDays(doneInfo.doneDate, todayISO)) : 7;

              return (
                <article
                  key={event.id}
                  className={`rounded-2xl border p-4 flex flex-col gap-3 transition-all ${
                    isPast
                      ? 'bg-[#120f0d] border-stone-800 border-dashed text-stone-500 opacity-75'
                      : isDone
                        ? 'bg-[#101c16] border-emerald-500/30 text-stone-400 opacity-90'
                        : `bg-[#16110e] border-[#2e231b] border-l-4 ${u.borderClass} hover:border-orange-500/45`
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                        isPast
                          ? 'bg-stone-800 text-stone-400'
                          : isDone
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : u.badgeClass
                      }`}
                    >
                      {isPast ? 'PAST' : isDone ? `DONE · ${daysLeftInWeek}D` : idx === 0 ? 'NEXT #1' : u.label}
                    </span>
                    <span className="text-[10px] font-mono font-bold text-stone-400">
                      {isPast ? `${ms.daysUntilEvent}D · TOO LATE` : `${ms.daysUntilEvent}D LEFT`}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenEvent(event.id)}
                    className="text-left"
                  >
                    <h3
                      className={`text-sm font-extrabold leading-snug ${
                        isPast
                          ? 'text-stone-500 line-through'
                          : isDone
                            ? 'text-emerald-200/70 line-through'
                            : 'text-stone-50'
                      }`}
                    >
                      {event.name}
                    </h3>
                    <div className="text-[10px] font-mono font-semibold text-stone-400 mt-1">
                      {isPast
                        ? `PAST · APPROVAL NEEDS 14D+ (${event.date})`
                        : `EVENT ${event.date} · START ${ms.productionStartDate}`}
                    </div>
                  </button>

                  <div className="mt-auto pt-3 border-t border-[#2a2019] flex items-center justify-between gap-2">
                    {isPast ? (
                      <span className="flex-1 px-2.5 py-1.5 rounded-lg text-[10px] font-extrabold bg-stone-800/80 text-stone-400 text-center">
                        PAST · SKIP FOR SALES
                      </span>
                    ) : isDone ? (
                      <button
                        type="button"
                        onClick={() => restoreWeeklyItem(event.id, event.name)}
                        className="flex-1 px-2.5 py-1.5 rounded-lg text-[10px] font-extrabold bg-[#162920] hover:bg-orange-500 hover:text-stone-950 text-emerald-300 border border-emerald-500/35 inline-flex items-center justify-center gap-1 transition-colors"
                      >
                        <RotateCcw className="w-3 h-3" />
                        WORK AGAIN
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => markWeeklyDone(event.id, event.name)}
                        className="flex-1 px-2.5 py-1.5 rounded-lg text-[10px] font-extrabold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center justify-center gap-1 transition-colors"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        MARK DONE
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setSearchTopic(event.name);
                        setActiveTab('search');
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-[10px] font-extrabold border transition-colors ${
                        isPast
                          ? 'bg-[#1a1511] border-stone-700 text-stone-400 hover:bg-stone-800'
                          : isDone
                            ? 'bg-[#13221a] border-emerald-500/30 text-emerald-300 hover:bg-emerald-900/40'
                            : 'bg-[#211914] border-[#3a2c22] text-orange-300 hover:bg-orange-500 hover:text-stone-950'
                      }`}
                    >
                      SEARCH
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. MARKET SEARCH GUIDE — ALL 8 MARKETPLACES */}
      {activeTab === 'search' && (
        <section className="bg-[#15110e] border border-[#2c221b] rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-[#2a2019] pb-4">
            <div className="space-y-0.5">
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                MARKET SEARCH GUIDE (8 MARKETPLACES)
              </h2>
              <p className="text-[11px] font-semibold text-stone-400">
                ADOBE STOCK · SHUTTERSTOCK · FREEPIK · VECTEEZY · ISTOCK · ALAMY · CREATIVE FABRICA · ENVATO
              </p>
            </div>

            <div className="inline-flex bg-[#0f0c0a] border border-[#2a2019] p-1 rounded-xl gap-1 self-start">
              {(['all', 'image', 'vector', 'illustration'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setSearchType(t)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors ${
                    searchType === t
                      ? 'bg-orange-500 text-stone-950'
                      : 'text-stone-400 hover:text-white'
                  }`}
                >
                  {t.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-orange-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTopic}
                onChange={(e) => {
                  setSearchTopic(e.target.value);
                  setSelectedTerm(null);
                }}
                placeholder="TYPE EVENT OR NICHE (E.G. AUSTRALIA DAY, RAMADAN, COFFEE FLAT LAY)..."
                className="w-full bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl pl-10 pr-4 py-3 text-xs sm:text-sm font-bold text-stone-100 outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {eventStats.actionable.slice(0, 6).map(({ event }) => (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => {
                    setSearchTopic(event.name);
                    setSelectedTerm(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                    searchTopic.toLowerCase() === event.name.toLowerCase()
                      ? 'bg-orange-500 border-orange-400 text-stone-950'
                      : 'bg-[#1c1611] border-[#33271e] text-stone-300 hover:border-orange-500/45 hover:text-white'
                  }`}
                >
                  {event.name}
                </button>
              ))}
            </div>
          </div>

          {!complianceCheck.compliant ? (
            <div className="bg-rose-500/10 border border-rose-500/35 rounded-xl p-3.5 text-xs font-bold text-rose-300">
              BLOCKED: {complianceCheck.reason}
            </div>
          ) : (
            <div className="space-y-5">
              {/* LIVE GOOGLE SUGGEST BUYER SEARCHES */}
              <div className="space-y-2.5 bg-[#100c0a] border border-emerald-500/30 rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 text-[11px] font-extrabold text-emerald-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    LIVE BUYER SEARCHES (GOOGLE SUGGEST · FREE REAL DATA)
                  </div>
                  <button
                    type="button"
                    onClick={() => setLiveKwTick((v) => v + 1)}
                    disabled={liveKeywordsLoading}
                    className="px-2.5 py-1 rounded-lg bg-[#1a1410] hover:bg-[#251d17] border border-[#3a2c22] text-[10px] font-extrabold text-stone-200 inline-flex items-center gap-1 disabled:opacity-60"
                  >
                    {liveKeywordsLoading ? (
                      <Loader2 className="w-3 h-3 animate-spin text-emerald-400" />
                    ) : (
                      <RefreshCw className="w-3 h-3 text-emerald-400" />
                    )}
                    FETCH LIVE
                  </button>
                </div>

                {liveKeywordsLoading ? (
                  <div className="flex items-center gap-2 py-2 text-[11px] font-bold text-stone-400">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                    FETCHING REAL-TIME BUYER QUERIES...
                  </div>
                ) : liveKeywordsError ? (
                  <div className="text-[11px] font-bold text-amber-300">
                    {liveKeywordsError}
                  </div>
                ) : liveKeywords.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {liveKeywords.map((term) => {
                      const isCopied = copiedTerm === term;
                      const isSelected = activeSearchQuery === term;
                      return (
                        <button
                          key={`live-${term}`}
                          type="button"
                          onClick={() => {
                            setSelectedTerm(term);
                            handleCopy(term);
                          }}
                          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-left text-[11px] font-bold transition-all ${
                            isCopied
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                              : isSelected
                                ? 'bg-orange-500/20 border-orange-500/70 text-orange-100'
                                : 'bg-[#17120e] hover:bg-emerald-500/10 border-[#2f241c] hover:border-emerald-500/45 text-stone-100'
                          }`}
                        >
                          <span className="truncate">{term}</span>
                          {isCopied ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : (
                            <Copy className="w-3 h-3 text-emerald-400 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-[11px] font-semibold text-stone-500">
                    TYPE A TOPIC OR CLICK AN EVENT ABOVE TO PULL LIVE BUYER SEARCHES.
                  </div>
                )}
              </div>

              {suggestedQueries.length > 0 && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="text-[11px] font-extrabold text-stone-400">
                      READY STOCK ANGLES (CLICK TO SELECT &amp; COPY):
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {suggestedQueries.map((term) => {
                        const isCopied = copiedTerm === term;
                        const isSelected = activeSearchQuery === term;
                        return (
                          <button
                            key={term}
                            type="button"
                            onClick={() => {
                              setSelectedTerm(term);
                              handleCopy(term);
                            }}
                            className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left text-xs font-bold transition-all ${
                              isCopied
                                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                : isSelected
                                  ? 'bg-orange-500/15 border-orange-500/70 text-orange-100'
                                  : 'bg-[#1a1410] hover:bg-orange-500/10 border-[#2f241c] hover:border-orange-500/45 text-stone-100'
                            }`}
                          >
                            <span className="truncate">{term}</span>
                            {isCopied ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            ) : (
                              <Copy className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {activeSearchQuery && (
                <div className="pt-3 border-t border-[#2a2019] space-y-2.5">
                  <div className="text-[11px] font-extrabold text-stone-400">
                    OPEN &ldquo;{activeSearchQuery}&rdquo; DIRECTLY ON:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {marketplaceUrls.map((m) => (
                      <a
                        key={m.name}
                        href={m.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`px-3.5 py-2 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-colors ${m.btnClass}`}
                      >
                        {m.shortLabel}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 4. UPDATED TOP-SELLING / HIGH-DEMAND CONCEPTS */}
      {activeTab === 'top' && (
        <section className="bg-[#15110e] border border-[#2c221b] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#2a2019] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[#1a1410]">
            <div className="flex items-center gap-2.5">
              <TrendingUp className="w-5 h-5 text-orange-400 shrink-0" />
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-white">
                  TOP-SELLING CONCEPTS UPDATE
                </h2>
                <p className="text-[10px] font-bold text-stone-400">
                  {hasRealSales
                    ? 'SORTED FROM YOUR UPLOADED SALES & HIGHEST DEMAND RESEARCH ESTIMATES'
                    : 'RANKED BY HIGHEST DEMAND SCORE ESTIMATE · PRIVATE LIVE API VOLUMES ARE NOT PUBLIC'}
                </p>
              </div>
            </div>
            <div className="inline-flex bg-[#0f0c0a] border border-[#2c221b] p-1 rounded-xl gap-1 self-start sm:self-auto">
              {(['all', 'image', 'vector', 'illustration'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTopSellerFilter(t)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold transition-colors ${
                    topSellerFilter === t
                      ? 'bg-orange-500 text-stone-950'
                      : 'text-stone-400 hover:text-white'
                  }`}
                >
                  {t.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#2a2019] text-[10px] font-extrabold text-stone-500 bg-[#120e0b]">
                  <th className="py-2.5 px-4 w-12">#</th>
                  <th className="py-2.5 px-3">CONCEPT</th>
                  <th className="py-2.5 px-3">TYPE</th>
                  <th className="py-2.5 px-3">SIGNAL</th>
                  <th className="py-2.5 px-4 text-right">QUICK SEARCH &amp; PLAN</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#241b15]">
                {topSellingItems.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-orange-500/[0.06] transition-colors">
                    <td className="py-3 px-4 font-mono font-extrabold text-orange-400">
                      {String(idx + 1).padStart(2, '0')}
                    </td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => item.design && onInspectDesign(item.design)}
                        className="text-left group"
                      >
                        <div className="font-extrabold text-stone-100 group-hover:text-orange-400 leading-snug">
                          {item.title}
                        </div>
                        <div className="text-[10px] font-semibold text-stone-400">
                          {item.subtitle}
                        </div>
                      </button>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded bg-[#221a14] border border-[#352920] text-stone-300 text-[10px] font-extrabold">
                        {item.assetType.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-extrabold ${item.badgeClass}`}>
                        {item.scoreText}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex flex-wrap justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopy(item.query)}
                          className="px-2 py-1 rounded bg-[#221a14] hover:bg-[#2f241c] text-stone-200 text-[10px] font-extrabold inline-flex items-center gap-1"
                        >
                          <Copy className="w-2.5 h-2.5" /> COPY
                        </button>
                        <a
                          href={buildMarketplaceUrl('Adobe Stock', item.query, item.assetType)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-1 rounded bg-orange-500 hover:bg-orange-400 text-stone-950 text-[10px] font-extrabold"
                        >
                          ADOBE
                        </a>
                        <a
                          href={buildMarketplaceUrl('iStock', item.query, item.assetType)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-1 rounded bg-teal-600 hover:bg-teal-500 text-white text-[10px] font-extrabold"
                        >
                          ISTOCK
                        </a>
                        <a
                          href={buildMarketplaceUrl('Creative Fabrica', item.query, item.assetType)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-1 rounded bg-purple-600 hover:bg-purple-500 text-white text-[10px] font-extrabold"
                        >
                          CF
                        </a>
                        <a
                          href={buildMarketplaceUrl('Envato', item.query, item.assetType)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-1 rounded bg-lime-500 hover:bg-lime-400 text-stone-950 text-[10px] font-extrabold"
                        >
                          ENVATO
                        </a>
                        {item.design && (
                          <button
                            type="button"
                            onClick={() => onAddDesignToPlan(item.design!)}
                            className="px-2 py-1 rounded bg-orange-500/15 hover:bg-orange-500 hover:text-stone-950 text-orange-300 border border-orange-500/35 text-[10px] font-extrabold transition-colors"
                          >
                            + PLAN
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 5. FULL-MONTH COLOR-CODED CALENDAR */}
      {activeTab === 'calendar' && (
        <section className="bg-[#15110e] border border-[#2c221b] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#2a2019] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[#1a1410]">
            <div className="flex items-center gap-2.5">
              <CalendarDays className="w-5 h-5 text-orange-400 shrink-0" />
              <h2 className="text-base font-extrabold text-white">
                {MONTHS[calMonth]} {calYear} CALENDAR
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold text-stone-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" /> EVENT
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> START
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" /> PREP 7D
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-orange-500/35 border border-orange-400/60" /> WINDOW
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  className="p-1.5 rounded-lg bg-[#0f0c0a] border border-[#352920] hover:border-orange-500/50 text-stone-200"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date(`${todayISO}T00:00:00`);
                    setCalYear(d.getFullYear());
                    setCalMonth(d.getMonth());
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#0f0c0a] border border-[#352920] hover:border-orange-500/50 text-[11px] font-bold text-stone-200"
                >
                  TODAY
                </button>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  className="p-1.5 rounded-lg bg-[#0f0c0a] border border-[#352920] hover:border-orange-500/50 text-stone-200"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                {onSyncLiveHolidays && (
                  <button
                    type="button"
                    onClick={() => void onSyncLiveHolidays()}
                    disabled={syncingHolidays}
                    className="ml-1 px-2.5 py-1.5 rounded-lg bg-[#0f0c0a] border border-emerald-500/40 hover:border-emerald-400 text-[11px] font-extrabold text-emerald-300 inline-flex items-center gap-1 disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3 h-3 ${syncingHolidays ? 'animate-spin' : ''}`} />
                    {syncingHolidays ? 'SYNCING...' : 'SYNC LIVE'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('calendar')}
                  className="ml-1 px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-[11px] font-extrabold text-stone-950 inline-flex items-center gap-1"
                >
                  FULL VIEW <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-7 border-b border-[#2a2019] bg-[#110d0a] text-center">
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-2 text-[11px] font-extrabold text-stone-400 border-r last:border-r-0 border-[#241b15]">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {monthGrid.map((cell, idx) => {
              if (!cell.iso || cell.day === null) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="min-h-[64px] sm:min-h-[76px] bg-[#0e0b09] border-r border-b border-[#211913]"
                  />
                );
              }

              const isToday = cell.iso === todayISO;
              let bgClass = 'bg-[#15110e] hover:bg-[#1e1712]';
              let badgeClass = '';

              if (cell.hasEvent) {
                bgClass = 'bg-rose-500/15 hover:bg-rose-500/25';
                badgeClass = 'bg-rose-500 text-white';
              } else if (cell.hasStart) {
                bgClass = 'bg-emerald-500/15 hover:bg-emerald-500/25';
                badgeClass = 'bg-emerald-500 text-stone-950';
              } else if (cell.hasPrep) {
                bgClass = 'bg-amber-500/15 hover:bg-amber-500/25';
                badgeClass = 'bg-amber-400 text-stone-950';
              } else if (cell.inWindow) {
                bgClass = 'bg-orange-500/[0.08] hover:bg-orange-500/15';
              }

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    if (cell.primaryEventId) onOpenEvent(cell.primaryEventId);
                    else onNavigate('calendar');
                  }}
                  className={`min-h-[64px] sm:min-h-[76px] p-1.5 sm:p-2 border-r border-b border-[#241b15] text-left flex flex-col justify-between transition-colors ${bgClass} ${
                    isToday ? 'ring-2 ring-inset ring-orange-500' : ''
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-extrabold tabular-nums w-6 h-6 rounded-full flex items-center justify-center ${
                        isToday ? 'bg-orange-500 text-stone-950' : 'text-stone-200'
                      }`}
                    >
                      {cell.day}
                    </span>
                    {cell.count > 1 && (
                      <span className="text-[10px] font-bold text-orange-400">
                        +{cell.count - 1}
                      </span>
                    )}
                  </div>

                  {cell.label ? (
                    <div className={`mt-1 px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-extrabold truncate w-full ${badgeClass}`}>
                      {cell.label}
                    </div>
                  ) : cell.inWindow ? (
                    <div className="mt-1 h-1.5 w-full rounded-full bg-orange-500/45" />
                  ) : null}
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
