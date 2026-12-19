import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  BarChart3,
  Bell,
  Bookmark,
  Calendar,
  CalendarCheck2,
  ClipboardCopy,
  ClipboardPlus,
  Compass,
  Database,
  ExternalLink,
  FileText,
  FolderKanban,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  PenTool,
  Radar,
  Search,
  Settings,
  Shapes,
  Sparkles,
  Tag,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  auth,
  ensureUserWorkspace,
  loadCloudWorkspaceRecords,
  RecordDomainKey,
  saveCloudDomainRecord,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import {
  AppNotification,
  AssetType,
  ContentAuditEntry,
  DailyTask,
  DailyTaskStatus,
  DesignCollection,
  DesignOpportunity,
  GlobalSearchResult,
  KeywordRecord,
  MarketplaceName,
  MicrostockEvent,
  NavSectionId,
  ProductionRecord,
  ResearchSource,
  SalesRecord,
  SavedKeywordCollection,
  SavedMarketResearch,
  SEORecord,
  UserPreferences,
} from './types';
import {
  DEFAULT_COUNTRIES,
  DEFAULT_PREFERENCES,
  INITIAL_COLLECTIONS,
  INITIAL_DESIGNS,
  INITIAL_EVENTS,
  INITIAL_KEYWORDS,
  INITIAL_PRODUCTION,
  INITIAL_RESEARCH_SOURCES,
  SAMPLE_DEMO_SALES,
} from './data/seedData';
import { calculateEventMilestones, getTodayISO } from './utils/dateUtils';
import { computeOpportunityScore } from './utils/scoring';
import { exportJSONBackup } from './utils/exportUtils';
import { buildAllMarketplaceLinks } from './utils/marketplaces';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DashboardView } from './components/DashboardView';
import { GalleryView } from './components/GalleryView';
import { EventCalendarView } from './components/EventCalendarView';
import { AdobeTrackerView } from './components/AdobeTrackerView';
import { DailyPlannerView } from './components/DailyPlannerView';
import {
  CountryIntelligenceView,
  EventDiscoveryView,
  IdeaGeneratorView,
  KeywordIntelligenceView,
  MarketIntelligenceView,
  SEOGeneratorView,
  TrendingOpportunitiesView,
} from './components/ResearchViews';
import {
  APISettingsView,
  AppSettingsView,
  CollectionPlannerView,
  NotificationsView,
  ProductionTrackerView,
  ReportsView,
  ResearchSourcesView,
  SalesAnalyticsView,
} from './components/OperationsViews';

const STORAGE_KEY = 'microstock_intelligence_workspace_v1';

interface SidebarGroup {
  label: string;
  items: Array<{ id: NavSectionId; label: string; icon: React.ComponentType<{ className?: string }> }>;
}

const SIDEBAR_GROUPS: SidebarGroup[] = [
  {
    label: 'MENU',
    items: [
      { id: 'dashboard', label: 'DASHBOARD', icon: LayoutDashboard },
      { id: 'calendar', label: 'CALENDAR', icon: Calendar },
      { id: 'adobe-tracker', label: 'ADOBE TRACKER', icon: Radar },
      { id: 'settings', label: 'SETTINGS', icon: Settings },
    ],
  },
];

function buildInitialTasks(
  events: MicrostockEvent[],
  designs: DesignOpportunity[],
  leadDays: number,
  todayISO: string
): DailyTask[] {
  const activeEvents = events
    .filter((e) => !e.ignored)
    .map((e) => ({ event: e, ms: calculateEventMilestones(e, leadDays, todayISO) }))
    .filter(({ ms }) => ms.daysUntilEvent > 0 && ms.daysUntilStart <= 21)
    .sort((a, b) => b.event.opportunityScore - a.event.opportunityScore)
    .slice(0, 4);

  const out: DailyTask[] = [];
  const seen = new Set<string>();

  for (const type of ['image', 'vector', 'illustration'] as AssetType[]) {
    const typeDesigns = designs
      .filter((d) => d.assetType === type)
      .sort((a, b) => b.opportunityScore - a.opportunityScore);

    activeEvents.slice(0, 2).forEach(({ event, ms }, idx) => {
      const matched = typeDesigns.find((d) => d.eventId === event.id) || typeDesigns[idx];
      if (!matched) return;
      const key = `${type}::${matched.title.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);

      out.push({
        id: `task-auto-${type}-${event.id}`,
        date: todayISO,
        assetType: type,
        eventId: event.id,
        eventName: event.name,
        designId: matched.id,
        title: matched.title,
        reason: `${event.name} starts in ${ms.daysUntilStart <= 0 ? 'active window now' : `${ms.daysUntilStart}d`}. Est. opportunity ${matched.opportunityScore}/100.`,
        suggestedQuantity: type === 'illustration' ? 1 : 2,
        keywords: matched.keywords.slice(0, 6),
        marketplace: matched.targetMarketplaces[0] || 'Adobe Stock',
        opportunityScore: matched.opportunityScore,
        confidence: matched.confidence,
        priority: ms.daysUntilStart <= 0 ? 'Critical' : 'High',
        startDate: ms.productionStartDate,
        completionDeadline: ms.checkpoint15Day,
        status: 'Not Started',
        previewImageUrl: matched.previewImageUrl,
        previewVariant: matched.previewVariant,
        createdAt: todayISO,
      });
    });
  }
  return out;
}

function buildSmartNotifications(
  events: MicrostockEvent[],
  tasks: DailyTask[],
  leadDays: number,
  geminiConfigured: boolean
): AppNotification[] {
  const todayISO = getTodayISO();
  const list: AppNotification[] = [];

  for (const ev of events) {
    if (ev.ignored) continue;
    const ms = calculateEventMilestones(ev, leadDays, todayISO);
    if (ms.daysUntilStart <= 0 && ms.daysUntilEvent > 7 && ms.computedStatus !== 'COMPLETED') {
      list.push({
        id: `notif-win-${ev.id}`,
        type: '45-day-window',
        title: `Production window active: ${ev.name}`,
        message: `${ms.daysUntilEvent} days until ${ev.name}. Review Image, Vector, and Illustration concepts now.`,
        createdAt: todayISO,
        read: false,
        targetSection: 'calendar',
        severity: ms.daysUntilEvent <= 20 ? 'critical' : 'warning',
      });
    }
  }

  const pending = tasks.filter((t) => t.status === 'Not Started' || t.status === 'In Progress').length;
  if (pending > 0) {
    list.push({
      id: 'notif-tasks-pending',
      type: 'unfinished-task',
      title: `${pending} daily design task${pending === 1 ? '' : 's'} awaiting completion`,
      message: 'Open your Daily Design Planner to track Image, Vector, and Illustration execution.',
      createdAt: todayISO,
      read: false,
      targetSection: 'daily-planner',
      severity: 'info',
    });
  }

  if (!geminiConfigured) {
    list.push({
      id: 'notif-gemini-config',
      type: 'api-error',
      title: 'Gemini API key not configured',
      message: 'Add GEMINI_API_KEY in Settings > Secrets to enable live AI briefings, event discovery, and SEO generation.',
      createdAt: todayISO,
      read: false,
      targetSection: 'api-settings',
      severity: 'warning',
    });
  }

  return list.slice(0, 10);
}

function loadLocal<T>(field: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return (parsed[field] as T) ?? fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSectionId>('dashboard');
  const [settingsTab, setSettingsTab] = useState<'general' | 'api'>('general');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'info' | 'error' } | null>(null);

  // Contextual navigation bridge
  const [contextTopic, setContextTopic] = useState('');
  const [contextAssetType, setContextAssetType] = useState<AssetType>('image');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [inspectedDesign, setInspectedDesign] = useState<DesignOpportunity | null>(null);

  // Server health
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [syncingHolidays, setSyncingHolidays] = useState(false);

  // Auth & Cloud Sync
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudStatus, setCloudStatus] = useState('Local browser storage (sign in with Google to sync across devices)');
  const skipNextCloudSaveRef = useRef(false);

  // Workspace State
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadLocal('preferences', DEFAULT_PREFERENCES));
  const [countries, setCountries] = useState<string[]>(() => loadLocal('countries', DEFAULT_COUNTRIES));
  const [events, setEvents] = useState<MicrostockEvent[]>(() => {
    const stored = loadLocal<MicrostockEvent[] | null>('events', null);
    if (!stored || !Array.isArray(stored)) return INITIAL_EVENTS;
    const existingIds = new Set(stored.map((e) => e.id));
    const missingSeed = INITIAL_EVENTS.filter((e) => !existingIds.has(e.id));
    return missingSeed.length > 0 ? [...missingSeed, ...stored] : stored;
  });
  const [designs, setDesigns] = useState<DesignOpportunity[]>(() => loadLocal('designs', INITIAL_DESIGNS));
  const [keywords, setKeywords] = useState<KeywordRecord[]>(() => loadLocal('keywords', INITIAL_KEYWORDS));
  const [keywordCollections, setKeywordCollections] = useState<SavedKeywordCollection[]>(() => loadLocal('keywordCollections', []));
  const [collections, setCollections] = useState<DesignCollection[]>(() => loadLocal('collections', INITIAL_COLLECTIONS));
  const [production, setProduction] = useState<ProductionRecord[]>(() => loadLocal('production', INITIAL_PRODUCTION));
  const [sales, setSales] = useState<SalesRecord[]>(() => loadLocal('sales', []));
  const [seoRecords, setSeoRecords] = useState<SEORecord[]>(() => loadLocal('seo', []));
  const [savedResearch, setSavedResearch] = useState<SavedMarketResearch[]>(() => loadLocal('research', []));
  const [sources, setSources] = useState<ResearchSource[]>(() => loadLocal('sources', INITIAL_RESEARCH_SOURCES));
  const [auditLog, setAuditLog] = useState<ContentAuditEntry[]>(() => loadLocal('audit', []));
  const [tasks, setTasks] = useState<DailyTask[]>(() => {
    const stored = loadLocal<DailyTask[] | null>('tasks', null);
    return stored ?? buildInitialTasks(INITIAL_EVENTS, INITIAL_DESIGNS, DEFAULT_PREFERENCES.defaultLeadTimeDays, getTodayISO());
  });
  const [notifications, setNotifications] = useState<AppNotification[]>(() => loadLocal('notifications', []));

  const notify = useCallback((msg: string, type: 'success' | 'info' | 'error' = 'info') => {
    setToast({ msg, type });
    setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 3600);
  }, []);

  // Recompute Opportunity Scores whenever personal sales records change
  const scoredDesigns = useMemo(() => {
    return designs.map((d) => {
      const updated = computeOpportunityScore({
        demandEvidence: d.scoreBreakdown.demandEvidence,
        buyerIntent: d.scoreBreakdown.buyerIntent,
        competitionSafety: d.scoreBreakdown.competitionSafety,
        seasonalTiming: d.scoreBreakdown.seasonalTiming,
        countryRelevance: d.scoreBreakdown.countryRelevance,
        differentiation: d.scoreBreakdown.differentiation,
        marketplaceFit: d.scoreBreakdown.marketplaceFit,
        category: d.category,
        assetType: d.assetType,
        salesRecords: sales,
        confidence: d.confidence,
      });
      return { ...d, opportunityScore: updated.overall, scoreBreakdown: updated };
    });
  }, [designs, sales]);

  // Check backend Gemini configuration
  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setGeminiConfigured(Boolean(d?.geminiConfigured)))
      .catch(() => setGeminiConfigured(false));
  }, []);

  // Generate smart notifications on initial load
  useEffect(() => {
    if (notifications.length === 0) {
      setNotifications(buildSmartNotifications(events, tasks, preferences.defaultLeadTimeDays, geminiConfigured));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geminiConfigured]);

  // Persist locally on every change (fast offline/pre-auth state)
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          preferences,
          countries,
          events,
          designs,
          tasks,
          collections,
          production,
          keywords,
          keywordCollections,
          sales,
          seo: seoRecords,
          research: savedResearch,
          sources,
          notifications,
          audit: auditLog,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    preferences,
    countries,
    events,
    designs,
    tasks,
    collections,
    production,
    keywords,
    keywordCollections,
    sales,
    seoRecords,
    savedResearch,
    sources,
    notifications,
    auditLog,
  ]);

  // Listen to Firebase Auth state & pull cloud workspace on login
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          setCloudStatus('Syncing workspace from cloud...');
          await ensureUserWorkspace(nextUser, {
            defaultLeadTimeDays: preferences.defaultLeadTimeDays,
            timezone: preferences.timezone,
            selectedGeminiModel: preferences.selectedGeminiModel,
          });
          const remote = await loadCloudWorkspaceRecords(nextUser.uid);
          if (Object.keys(remote).length > 0) {
            skipNextCloudSaveRef.current = true;
            if (remote.preferences) setPreferences(remote.preferences as UserPreferences);
            if (Array.isArray(remote.countries)) setCountries(remote.countries as string[]);
            if (Array.isArray(remote.events)) setEvents(remote.events as MicrostockEvent[]);
            if (Array.isArray(remote.designs)) setDesigns(remote.designs as DesignOpportunity[]);
            if (Array.isArray(remote.tasks)) setTasks(remote.tasks as DailyTask[]);
            if (Array.isArray(remote.collections)) setCollections(remote.collections as DesignCollection[]);
            if (Array.isArray(remote.production)) setProduction(remote.production as ProductionRecord[]);
            if (Array.isArray(remote.keywords)) setKeywords(remote.keywords as KeywordRecord[]);
            if (Array.isArray(remote.keywordCollections)) setKeywordCollections(remote.keywordCollections as SavedKeywordCollection[]);
            if (Array.isArray(remote.sales)) setSales(remote.sales as SalesRecord[]);
            if (Array.isArray(remote.seo)) setSeoRecords(remote.seo as SEORecord[]);
            if (Array.isArray(remote.research)) setSavedResearch(remote.research as SavedMarketResearch[]);
            if (Array.isArray(remote.sources)) setSources(remote.sources as ResearchSource[]);
            if (Array.isArray(remote.notifications)) setNotifications(remote.notifications as AppNotification[]);
            if (Array.isArray(remote.audit)) setAuditLog(remote.audit as ContentAuditEntry[]);
            setCloudStatus(`Synced with cloud (${nextUser.email})`);
          } else {
            setCloudStatus(`Signed in as ${nextUser.email} — click Sync Workspace to upload current data`);
          }
        } catch (err) {
          console.error('Cloud load error:', err);
          setCloudStatus('Cloud sync error — verify Firestore rules & email verification');
        }
      } else {
        setCloudStatus('Local browser storage (sign in with Google to sync across devices)');
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncAllToCloud = useCallback(async () => {
    if (!user) {
      notify('Sign in with Google first to sync to the cloud.', 'info');
      return;
    }
    try {
      setCloudStatus('Saving workspace to Firestore...');
      const entries: Array<[RecordDomainKey, unknown]> = [
        ['preferences', preferences],
        ['countries', countries],
        ['events', events],
        ['designs', designs],
        ['tasks', tasks],
        ['collections', collections],
        ['production', production],
        ['keywords', keywords],
        ['keywordCollections', keywordCollections],
        ['sales', sales],
        ['seo', seoRecords],
        ['research', savedResearch],
        ['sources', sources],
        ['notifications', notifications],
        ['audit', auditLog],
      ];
      await Promise.all(entries.map(([key, value]) => saveCloudDomainRecord(user.uid, key, value)));
      setCloudStatus(`Synced to cloud at ${new Date().toLocaleTimeString()}`);
      notify('Workspace synced across devices.', 'success');
    } catch (err) {
      console.error('Cloud sync failed:', err);
      setCloudStatus('Sync failed — check connection or Firestore rules');
      notify('Cloud sync failed.', 'error');
    }
  }, [
    user, preferences, countries, events, designs, tasks, collections, production,
    keywords, keywordCollections, sales, seoRecords, savedResearch, sources, notifications, auditLog, notify,
  ]);

  // Helper to persist a single domain record when authenticated (debounced / event-driven)
  const persistDomain = useCallback(
    (key: RecordDomainKey, val: unknown) => {
      if (!authReady || !user || skipNextCloudSaveRef.current) return;
      saveCloudDomainRecord(user.uid, key, val).catch(() => {
        // Error logged by handleFirestoreError
      });
    },
    [authReady, user]
  );

  // Release remote skip guard after initial state hydration
  useEffect(() => {
    if (skipNextCloudSaveRef.current) {
      const t = setTimeout(() => { skipNextCloudSaveRef.current = false; }, 500);
      return () => clearTimeout(t);
    }
  }, [events, designs, tasks]);

  // Global Search Results
  const searchResults = useMemo<GlobalSearchResult[]>(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    const out: GlobalSearchResult[] = [];

    events.filter((e) => e.name.toLowerCase().includes(q) || e.category.toLowerCase().includes(q)).slice(0, 4).forEach((e) => {
      out.push({ id: e.id, type: 'Event', title: e.name, subtitle: `${e.date} · ${e.category}`, section: 'calendar' });
    });
    scoredDesigns.filter((d) => d.title.toLowerCase().includes(q) || d.keywords.some((k) => k.toLowerCase().includes(q))).slice(0, 5).forEach((d) => {
      out.push({
        id: d.id,
        type: d.assetType === 'image' ? 'Image' : d.assetType === 'vector' ? 'Vector' : 'Illustration',
        title: d.title,
        subtitle: `${d.category} · Score ${d.opportunityScore}`,
        section: d.assetType === 'image' ? 'image-market' : d.assetType === 'vector' ? 'vector-market' : 'illustration-market',
      });
    });
    keywords.filter((k) => k.phrase.toLowerCase().includes(q)).slice(0, 3).forEach((k) => {
      out.push({ id: k.id, type: 'Keyword', title: k.phrase, subtitle: `${k.assetType} · ${k.group}`, section: 'keywords' });
    });
    return out.slice(0, 10);
  }, [globalSearch, events, scoredDesigns, keywords]);

  // Handlers
  const handleNavigate = (section: NavSectionId) => {
    if (section === 'api-settings') {
      setSettingsTab('api');
      setActiveSection('settings');
    } else {
      setActiveSection(section);
    }
    setMobileNavOpen(false);
    setSearchOpen(false);
  };

  const handleNavigateWithContext = (section: NavSectionId, topic: string, assetType: AssetType) => {
    setContextTopic(topic);
    setContextAssetType(assetType);
    handleNavigate(section);
  };

  const handleSyncLiveHolidays = useCallback(async () => {
    setSyncingHolidays(true);
    try {
      const res = await fetch('/api/live/holidays');
      const json = (await res.json()) as {
        source?: string;
        holidays?: Array<{
          name: string;
          date: string;
          countries: string[];
          countryCount: number;
          majorHits: number;
        }>;
        error?: string;
      };
      if (!res.ok || !Array.isArray(json.holidays)) {
        notify(json.error || 'Could not sync live official holidays.', 'error');
        return;
      }

      const today = getTodayISO();
      const existingKeys = new Set(
        events.map((e) => `${e.date}::${e.name.trim().toLowerCase()}`)
      );

      const newEvents: MicrostockEvent[] = [];
      for (const h of json.holidays) {
        if (!h.name || !h.date) continue;
        const key = `${h.date}::${h.name.trim().toLowerCase()}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);

        const safeName = h.name.trim();
        const slug = safeName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
        const relevance = Math.min(95, 68 + h.majorHits * 7 + Math.min(10, h.countryCount));
        newEvents.push({
          id: `live-hol-${h.date}-${slug}`,
          name: safeName,
          description: `Official public holiday observed in ${h.countries.join(', ')}${h.countryCount > h.countries.length ? ` (+${h.countryCount - h.countries.length} more)` : ''}. Verified live from Nager.Date.`,
          date: h.date,
          countries: h.countries.length > 0 ? h.countries : ['Global'],
          region: h.countryCount > 3 ? 'Global' : h.countries[0] || 'Global',
          category: 'National & Cultural',
          leadTimeDays: preferences.defaultLeadTimeDays || 45,
          commercialRelevance: relevance,
          buyerIntent: Math.min(92, relevance - 4),
          competitionSafety: 74,
          designDifferentiation: 78,
          opportunityScore: Math.round(relevance * 0.92),
          confidence: 'High',
          demandEvidence: `Live official calendar verification (${h.countryCount} country observation${h.countryCount === 1 ? '' : 's'}).`,
          competitionNote: 'Verify exact marketplace saturation via the 8 direct search buttons.',
          recommendationReason: 'Prepare clean, object-only commercial templates 45 days ahead of the holiday date.',
          marketplaces: ['Adobe Stock', 'Shutterstock', 'Freepik', 'Vecteezy', 'iStock'],
          sourceName: 'Nager.Date Official Holiday API',
          sourceUrl: 'https://date.nager.at',
          verificationStatus: 'Verified Official Calendar',
          lastChecked: today,
          nextReviewDate: h.date,
          imageKeywords: [
            `${safeName} minimalist background`,
            `${safeName} flat lay no people`,
            `${safeName} copy space banner`,
          ],
          vectorKeywords: [
            `${safeName} vector`,
            `${safeName} seamless pattern`,
            `${safeName} greeting frame eps`,
          ],
          illustrationKeywords: [
            `${safeName} botanical illustration`,
            `${safeName} watercolor poster`,
            `${safeName} minimalist editorial art`,
          ],
          imageConcepts: [
            `Clean overhead flat lay representing ${safeName} with copy space and zero people`,
            `Minimalist symbolic object still life for ${safeName} commercial campaigns`,
          ],
          vectorConcepts: [
            `Editable ${safeName} geometric frame and greeting card banner template`,
            `Seamless ${safeName} decorative pattern swatch with clean color palette`,
          ],
          illustrationConcepts: [
            `Editorial object-only poster illustration themed around ${safeName}`,
          ],
          isDiscovered: true,
        });
      }

      if (newEvents.length === 0) {
        notify('All live official holidays are already in your calendar.', 'info');
        return;
      }

      const next = [...newEvents, ...events].sort((a, b) => a.date.localeCompare(b.date));
      setEvents(next);
      persistDomain('events', next);
      notify(`Synced ${newEvents.length} new live official holiday(s) from Nager.Date.`, 'success');
    } catch {
      notify('Network error while syncing live holidays.', 'error');
    } finally {
      setSyncingHolidays(false);
    }
  }, [events, preferences.defaultLeadTimeDays, persistDomain, notify]);

  const handleAddDesignToPlan = (design: DesignOpportunity) => {
    const exists = tasks.some(
      (t) => t.title.toLowerCase() === design.title.toLowerCase() && t.assetType === design.assetType
    );
    if (exists) {
      notify(`"${design.title}" is already in your Daily Design Planner.`, 'info');
      return;
    }
    const today = getTodayISO();
    const next: DailyTask[] = [
      {
        id: `task-design-${Date.now()}`,
        date: today,
        assetType: design.assetType,
        eventId: design.eventId,
        eventName: design.eventName,
        designId: design.id,
        title: design.title,
        reason: `Added from ${design.assetType} gallery (Score ${design.opportunityScore}/100).`,
        suggestedQuantity: design.assetType === 'illustration' ? 1 : 2,
        keywords: design.keywords.slice(0, 6),
        marketplace: design.targetMarketplaces[0] || 'Adobe Stock',
        opportunityScore: design.opportunityScore,
        confidence: design.confidence,
        priority: design.opportunityScore >= 85 ? 'High' : 'Medium',
        startDate: today,
        completionDeadline: today,
        status: 'Not Started',
        previewImageUrl: design.previewImageUrl,
        previewVariant: design.previewVariant,
        createdAt: today,
      },
      ...tasks,
    ];
    setTasks(next);
    persistDomain('tasks', next);
    notify(`Added "${design.title}" to Daily Design Planner.`, 'success');
  };

  const handleAddEventTasks = (event: MicrostockEvent) => {
    const today = getTodayISO();
    const ms = calculateEventMilestones(event, preferences.defaultLeadTimeDays, today);
    const additions: DailyTask[] = [];
    const specs: Array<{ type: AssetType; concepts: string[]; kws: string[]; variant: string }> = [
      { type: 'image', concepts: event.imageConcepts, kws: event.imageKeywords, variant: 'photo-podium' },
      { type: 'vector', concepts: event.vectorConcepts, kws: event.vectorKeywords, variant: 'vec-esg' },
      { type: 'illustration', concepts: event.illustrationConcepts, kws: event.illustrationKeywords, variant: 'ill-botanical' },
    ];
    for (const s of specs) {
      const title = s.concepts[0] || `${event.name} ${s.type} concept`;
      if (tasks.some((t) => t.title.toLowerCase() === title.toLowerCase())) continue;
      additions.push({
        id: `task-ev-${event.id}-${s.type}-${Date.now()}`,
        date: today,
        assetType: s.type,
        eventId: event.id,
        eventName: event.name,
        title,
        reason: `Scheduled from ${event.name} (${ms.daysUntilEvent}d remaining).`,
        suggestedQuantity: s.type === 'illustration' ? 1 : 2,
        keywords: s.kws.slice(0, 6),
        marketplace: (event.marketplaces[0] || 'Adobe Stock') as MarketplaceName,
        opportunityScore: event.opportunityScore,
        confidence: event.confidence,
        priority: ms.daysUntilStart <= 0 ? 'Critical' : 'High',
        startDate: ms.productionStartDate,
        completionDeadline: ms.checkpoint15Day,
        status: 'Not Started',
        previewVariant: s.variant,
        createdAt: today,
      });
    }
    if (additions.length === 0) {
      notify('All 3 tracks for this event are already in your Daily Planner.', 'info');
      return;
    }
    const next = [...additions, ...tasks];
    setTasks(next);
    persistDomain('tasks', next);
    notify(`Added ${additions.length} event tasks to Daily Design Planner.`, 'success');
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      notify('Signed in with Google.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled or failed.';
      notify(msg, 'error');
    }
  };

  return (
    <ErrorBoundary>
      <div
        className={`bg-[#0c0a09] text-stone-100 flex ${
          activeSection === 'calendar' ? 'h-screen overflow-hidden' : 'min-h-screen'
        }`}
      >
        {/* Mobile backdrop */}
        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs lg:hidden"
            onClick={() => setMobileNavOpen(false)}
          />
        )}

        {/* Persistent Left Sidebar (3 Minimal Items matching Command Center layout) */}
        <aside
          className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[256px] shrink-0 bg-[#100c0a] border-r border-[#2a2019] flex flex-col transition-transform duration-200 ${
            mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          }`}
        >
          <div className="h-16 px-5 border-b border-[#2a2019] flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => handleNavigate('dashboard')}
              className="text-left min-w-0"
            >
              <div className="font-display font-extrabold text-[12.5px] leading-tight tracking-tight text-stone-50">
                SS Microstock Intelligence
              </div>
              <div className="text-[10px] font-bold text-orange-400 truncate">
                Research Smarter · Sell More
              </div>
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden text-stone-400 hover:text-stone-100 p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-5">
            {SIDEBAR_GROUPS.map((group) => (
              <div key={group.label} className="space-y-1.5">
                <div className="px-3 text-[11px] font-extrabold tracking-widest text-stone-500 mb-2">
                  {group.label}
                </div>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      className={`relative w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-xs font-extrabold transition-all text-left overflow-hidden ${
                        active
                          ? 'bg-gradient-to-r from-orange-500/20 via-orange-500/10 to-transparent text-white border border-orange-500/45 shadow-[0_0_24px_-8px_rgba(249,115,22,0.65)]'
                          : 'text-stone-400 hover:text-stone-100 hover:bg-[#1a1410] border border-transparent'
                      }`}
                    >
                      {active && (
                        <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-orange-400" />
                      )}
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-orange-400' : 'text-stone-500'}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="m-3 p-3 rounded-xl bg-[#16110e] border border-[#2c221b] text-[10px] font-bold text-stone-400 shrink-0 text-center">
            Zero Humans · Animals · Idols
          </div>
        </aside>

        {/* Main Content Column */}
        <div
          className={`flex-1 min-w-0 flex flex-col ${
            activeSection === 'calendar' ? 'h-screen overflow-hidden' : ''
          }`}
        >
          {/* Clean Dark Top Bar */}
          <header
            className={`sticky top-0 z-30 bg-[#0f0c0a]/95 backdrop-blur border-b border-[#2a2019] px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0 ${
              activeSection === 'calendar' ? 'h-13' : 'h-16'
            }`}
          >
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden p-2 rounded-lg text-stone-300 hover:bg-[#1e1712]"
              >
                <Menu className="w-5 h-5" />
              </button>

              {/* Global Search */}
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={globalSearch}
                  onFocus={() => setSearchOpen(true)}
                  onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                  onChange={(e) => {
                    setGlobalSearch(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder="Search events, keywords, concepts..."
                  className="w-full bg-[#17120e] border border-[#2f241c] focus:border-orange-500 rounded-xl pl-9 pr-3 py-2 text-xs font-bold text-stone-100 placeholder:text-stone-500 outline-none"
                />
                {searchOpen && searchResults.length > 0 && (
                  <div className="absolute left-0 right-0 top-11 bg-[#18130f] border border-[#3a2c22] rounded-xl shadow-2xl overflow-hidden z-50">
                    {searchResults.map((res) => (
                      <button
                        key={`${res.type}-${res.id}`}
                        type="button"
                        onMouseDown={() => {
                          if (res.type === 'Event') setSelectedEventId(res.id);
                          handleNavigate(res.section);
                          setGlobalSearch('');
                        }}
                        className="w-full px-4 py-2.5 text-left hover:bg-orange-500/10 flex items-center justify-between gap-3 border-b border-[#2a2019] last:border-b-0"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-stone-100 truncate">{res.title}</div>
                          <div className="text-[11px] text-stone-400 truncate">{res.subtitle}</div>
                        </div>
                        <span className="text-[10px] font-mono font-bold text-orange-400 shrink-0">{res.type}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-4 shrink-0 text-xs">
              <div className="hidden xl:flex items-center gap-2 text-stone-400 whitespace-nowrap font-bold">
                <span>{todayFormatted}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[140px]">{preferences.timezone}</span>
              </div>

              <button
                type="button"
                onClick={() => handleNavigate('api-settings')}
                className={`hidden md:inline-flex whitespace-nowrap shrink-0 font-bold ${
                  geminiConfigured ? 'text-emerald-400' : 'text-orange-400 hover:text-orange-300'
                }`}
              >
                {geminiConfigured ? 'Gemini Ready' : 'Gemini Setup'}
              </button>

              <button
                type="button"
                onClick={() => handleNavigate('notifications')}
                className="relative p-2 rounded-lg text-stone-300 hover:bg-[#1e1712] hover:text-white shrink-0"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 px-1 min-w-[16px] h-4 rounded-full bg-orange-500 text-stone-950 text-[10px] font-extrabold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {user ? (
                <div className="flex items-center gap-2 shrink-0">
                  <span className="hidden sm:inline text-stone-200 max-w-[120px] truncate font-bold">{user.displayName || user.email}</span>
                  <button
                    type="button"
                    onClick={() => signOutUser().then(() => notify('Signed out.', 'info'))}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1b1510] hover:bg-orange-500/15 border border-[#352920] rounded-lg text-stone-200 font-bold whitespace-nowrap shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-orange-500 hover:bg-orange-400 text-stone-950 font-extrabold rounded-xl whitespace-nowrap shrink-0 shadow-[0_0_20px_-6px_rgba(249,115,22,0.7)]"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign In
                </button>
              )}
            </div>
          </header>

          {/* Main Workspace Viewport */}
          <main
            className={`flex-1 w-full mx-auto ${
              activeSection === 'calendar'
                ? 'p-2 sm:p-2.5 max-w-full flex flex-col min-h-0 overflow-hidden'
                : 'p-4 sm:p-6 lg:p-8 max-w-[1520px]'
            }`}
          >
            {activeSection === 'dashboard' && (
              <DashboardView
                events={events}
                designs={scoredDesigns}
                tasks={tasks}
                production={production}
                sales={sales}
                keywords={keywords}
                preferences={preferences}
                geminiConfigured={geminiConfigured}
                onNavigate={handleNavigate}
                onOpenEvent={(id) => {
                  setSelectedEventId(id);
                  handleNavigate('calendar');
                }}
                onAddEventTasks={handleAddEventTasks}
                onAddDesignToPlan={handleAddDesignToPlan}
                onNotify={notify}
                onInspectDesign={setInspectedDesign}
                onSyncLiveHolidays={handleSyncLiveHolidays}
                syncingHolidays={syncingHolidays}
              />
            )}

            {activeSection === 'daily-planner' && (
              <DailyPlannerView
                tasks={tasks}
                preferences={preferences}
                onGenerateAutoPlan={() => {
                  const auto = buildInitialTasks(events, scoredDesigns, preferences.defaultLeadTimeDays, getTodayISO());
                  const existingTitles = new Set(tasks.map((t) => `${t.assetType}::${t.title.toLowerCase()}`));
                  const fresh = auto.filter((t) => !existingTitles.has(`${t.assetType}::${t.title.toLowerCase()}`));
                  if (fresh.length === 0) {
                    notify('Daily plan is already up to date with no duplicates.', 'info');
                    return;
                  }
                  const next = [...fresh, ...tasks];
                  setTasks(next);
                  persistDomain('tasks', next);
                  notify(`Added ${fresh.length} new task(s) from upcoming event windows.`, 'success');
                }}
                onUpdateStatus={(taskId, status: DailyTaskStatus) => {
                  const next = tasks.map((t) => (t.id === taskId ? { ...t, status } : t));
                  setTasks(next);
                  persistDomain('tasks', next);
                }}
                onDeleteTask={(taskId) => {
                  const next = tasks.filter((t) => t.id !== taskId);
                  setTasks(next);
                  persistDomain('tasks', next);
                }}
                onAddCustomTask={(task) => {
                  const next = [task, ...tasks];
                  setTasks(next);
                  persistDomain('tasks', next);
                }}
                onNotify={notify}
              />
            )}

            {activeSection === 'calendar' && (
              <EventCalendarView
                events={events}
                countries={countries}
                preferences={preferences}
                selectedEventId={selectedEventId}
                onSelectEvent={setSelectedEventId}
                onSaveEvent={(ev) => {
                  const next = events.some((x) => x.id === ev.id)
                    ? events.map((x) => (x.id === ev.id ? ev : x))
                    : [ev, ...events];
                  setEvents(next);
                  persistDomain('events', next);
                }}
                onDeleteEvent={(id) => {
                  const next = events.filter((x) => x.id !== id);
                  setEvents(next);
                  persistDomain('events', next);
                  notify('Event removed.', 'info');
                }}
                onToggleSave={(id) => {
                  const next = events.map((x) => (x.id === id ? { ...x, saved: !x.saved } : x));
                  setEvents(next);
                  persistDomain('events', next);
                }}
                onToggleIgnore={(id) => {
                  const next = events.map((x) => (x.id === id ? { ...x, ignored: !x.ignored } : x));
                  setEvents(next);
                  persistDomain('events', next);
                }}
                onAddEventTasks={handleAddEventTasks}
                onNavigateWithContext={handleNavigateWithContext}
                onNotify={notify}
              />
            )}

            {activeSection === 'event-discovery' && (
              <EventDiscoveryView
                events={events}
                countries={countries}
                preferences={preferences}
                onAddDiscoveredEvent={(ev) => {
                  const next = [ev, ...events];
                  setEvents(next);
                  persistDomain('events', next);
                }}
                onNotify={notify}
              />
            )}

            {activeSection === 'market-intel' && (
              <MarketIntelligenceView
                savedResearch={savedResearch}
                initialTopic={contextTopic}
                initialAssetType={contextAssetType}
                preferences={preferences}
                onSaveResearch={(item) => {
                  const next = [item, ...savedResearch];
                  setSavedResearch(next);
                  persistDomain('research', next);
                }}
                onNotify={notify}
              />
            )}

            {activeSection === 'countries' && (
              <CountryIntelligenceView
                countries={countries}
                events={events}
                onAddCountry={(name) => {
                  const next = [...countries, name];
                  setCountries(next);
                  persistDomain('countries', next);
                  notify(`Added ${name} to tracked countries.`, 'success');
                }}
                onOpenEvent={(id) => {
                  setSelectedEventId(id);
                  handleNavigate('calendar');
                }}
                onNavigateWithContext={handleNavigateWithContext}
              />
            )}

            {activeSection === 'image-market' && (
              <GalleryView
                assetType="image"
                designs={scoredDesigns}
                onToggleSave={(id) => {
                  const next = designs.map((d) => (d.id === id ? { ...d, saved: !d.saved } : d));
                  setDesigns(next);
                  persistDomain('designs', next);
                }}
                onAddToPlan={handleAddDesignToPlan}
                onInspect={setInspectedDesign}
                onNavigateWithContext={handleNavigateWithContext}
                onNotify={notify}
              />
            )}

            {activeSection === 'vector-market' && (
              <GalleryView
                assetType="vector"
                designs={scoredDesigns}
                onToggleSave={(id) => {
                  const next = designs.map((d) => (d.id === id ? { ...d, saved: !d.saved } : d));
                  setDesigns(next);
                  persistDomain('designs', next);
                }}
                onAddToPlan={handleAddDesignToPlan}
                onInspect={setInspectedDesign}
                onNavigateWithContext={handleNavigateWithContext}
                onNotify={notify}
              />
            )}

            {activeSection === 'illustration-market' && (
              <GalleryView
                assetType="illustration"
                designs={scoredDesigns}
                onToggleSave={(id) => {
                  const next = designs.map((d) => (d.id === id ? { ...d, saved: !d.saved } : d));
                  setDesigns(next);
                  persistDomain('designs', next);
                }}
                onAddToPlan={handleAddDesignToPlan}
                onInspect={setInspectedDesign}
                onNavigateWithContext={handleNavigateWithContext}
                onNotify={notify}
              />
            )}

            {activeSection === 'keywords' && (
              <KeywordIntelligenceView
                keywords={keywords}
                collections={keywordCollections}
                initialTopic={contextTopic}
                initialAssetType={contextAssetType}
                preferences={preferences}
                onAddKeywords={(items) => {
                  const next = [...items, ...keywords];
                  setKeywords(next);
                  persistDomain('keywords', next);
                }}
                onSaveCollection={(col) => {
                  const next = [col, ...keywordCollections];
                  setKeywordCollections(next);
                  persistDomain('keywordCollections', next);
                }}
                onNotify={notify}
              />
            )}

            {activeSection === 'trending' && (
              <TrendingOpportunitiesView
                designs={scoredDesigns}
                onInspect={setInspectedDesign}
              />
            )}

            {activeSection === 'idea-generator' && (
              <IdeaGeneratorView
                events={events}
                countries={countries}
                initialTopic={contextTopic}
                initialAssetType={contextAssetType}
                preferences={preferences}
                onSaveDesignToGallery={(d) => {
                  const next = [d, ...designs];
                  setDesigns(next);
                  persistDomain('designs', next);
                }}
                onAddIdeaToPlan={(idea, assetType, eventName) => {
                  const today = getTodayISO();
                  const next: DailyTask[] = [
                    {
                      id: `task-idea-${Date.now()}`,
                      date: today,
                      assetType,
                      eventName,
                      title: idea.title,
                      reason: idea.buyerUseCase,
                      suggestedQuantity: 1,
                      keywords: idea.primaryKeywords.slice(0, 6),
                      marketplace: (idea.targetMarketplace as MarketplaceName) || 'Adobe Stock',
                      opportunityScore: 78,
                      confidence: 'Medium',
                      priority: idea.priority === 'High' ? 'High' : 'Medium',
                      startDate: today,
                      completionDeadline: today,
                      status: 'Not Started',
                      previewVariant: assetType === 'image' ? 'photo-podium' : assetType === 'vector' ? 'vec-esg' : 'ill-ceramics',
                      createdAt: today,
                    },
                    ...tasks,
                  ];
                  setTasks(next);
                  persistDomain('tasks', next);
                  notify(`Added "${idea.title}" to Daily Design Planner.`, 'success');
                }}
                onNotify={notify}
              />
            )}

            {activeSection === 'seo-generator' && (
              <SEOGeneratorView
                records={seoRecords}
                preferences={preferences}
                onSaveRecord={(rec) => {
                  const next = [rec, ...seoRecords];
                  setSeoRecords(next);
                  persistDomain('seo', next);
                }}
                onNotify={notify}
              />
            )}

            {activeSection === 'collections' && (
              <CollectionPlannerView
                collections={collections}
                events={events}
                onSaveCollection={(c) => {
                  const next = collections.some((x) => x.id === c.id)
                    ? collections.map((x) => (x.id === c.id ? c : x))
                    : [c, ...collections];
                  setCollections(next);
                  persistDomain('collections', next);
                }}
                onDeleteCollection={(id) => {
                  const next = collections.filter((x) => x.id !== id);
                  setCollections(next);
                  persistDomain('collections', next);
                }}
                onNotify={notify}
              />
            )}

            {activeSection === 'production' && (
              <ProductionTrackerView
                records={production}
                onSaveRecord={(r) => {
                  const next = production.some((x) => x.id === r.id)
                    ? production.map((x) => (x.id === r.id ? r : x))
                    : [r, ...production];
                  setProduction(next);
                  persistDomain('production', next);
                }}
                onDeleteRecord={(id) => {
                  const next = production.filter((x) => x.id !== id);
                  setProduction(next);
                  persistDomain('production', next);
                }}
                onNotify={notify}
              />
            )}

            {activeSection === 'sales' && (
              <SalesAnalyticsView
                sales={sales}
                onImportSales={(rows) => {
                  const next = [...rows, ...sales];
                  setSales(next);
                  persistDomain('sales', next);
                }}
                onAddSale={(row) => {
                  const next = [row, ...sales];
                  setSales(next);
                  persistDomain('sales', next);
                }}
                onClearSales={() => {
                  setSales([]);
                  persistDomain('sales', []);
                  notify('Cleared sales analytics dataset.', 'info');
                }}
                onLoadSampleSales={() => {
                  setSales(SAMPLE_DEMO_SALES);
                  notify('Loaded clearly labeled sample demo sales data.', 'info');
                }}
                onNotify={notify}
              />
            )}

            {activeSection === 'reports' && (
              <ReportsView
                events={events}
                designs={scoredDesigns}
                tasks={tasks}
                keywords={keywords}
                production={production}
                sales={sales}
                onNotify={notify}
              />
            )}

            {activeSection === 'notifications' && (
              <NotificationsView
                notifications={notifications}
                onMarkAllRead={() => {
                  const next = notifications.map((n) => ({ ...n, read: true }));
                  setNotifications(next);
                  persistDomain('notifications', next);
                }}
                onMarkRead={(id) => {
                  const next = notifications.map((n) => (n.id === id ? { ...n, read: true } : n));
                  setNotifications(next);
                  persistDomain('notifications', next);
                }}
                onNavigate={handleNavigate}
              />
            )}

            {activeSection === 'sources' && (
              <ResearchSourcesView
                sources={sources}
                onAddSource={(s) => {
                  const next = [s, ...sources];
                  setSources(next);
                  persistDomain('sources', next);
                }}
                onDeleteSource={(id) => {
                  const next = sources.filter((s) => s.id !== id);
                  setSources(next);
                  persistDomain('sources', next);
                }}
                onNotify={notify}
              />
            )}

            {activeSection === 'adobe-tracker' && (
              <AdobeTrackerView onNotify={notify} />
            )}

            {(activeSection === 'settings' || activeSection === 'api-settings') && (
              <div className="space-y-6">
                <div className="bg-[#16110e] border border-[#2c221b] rounded-2xl p-2 inline-flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSettingsTab('general')}
                    className={`px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition-all ${
                      settingsTab === 'general'
                        ? 'bg-orange-500 text-stone-950 shadow-[0_0_20px_-6px_rgba(249,115,22,0.65)]'
                        : 'text-stone-400 hover:bg-[#221a14] hover:text-stone-100'
                    }`}
                  >
                    <Settings className="w-3.5 h-3.5" />
                    SETTINGS
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettingsTab('api')}
                    className={`px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition-all ${
                      settingsTab === 'api'
                        ? 'bg-orange-500 text-stone-950 shadow-[0_0_20px_-6px_rgba(249,115,22,0.65)]'
                        : 'text-stone-400 hover:bg-[#221a14] hover:text-stone-100'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    API SETTINGS
                  </button>
                </div>

                {settingsTab === 'api' ? (
                  <APISettingsView
                    preferences={preferences}
                    onUpdatePreferences={(patch) => {
                      const next = { ...preferences, ...patch };
                      setPreferences(next);
                      persistDomain('preferences', next);
                    }}
                    onNotify={notify}
                  />
                ) : (
                  <AppSettingsView
                    preferences={preferences}
                    auditLog={auditLog}
                    onUpdatePreferences={(patch) => {
                      const next = { ...preferences, ...patch };
                      setPreferences(next);
                      persistDomain('preferences', next);
                    }}
                    onExportBackup={() => {
                      exportJSONBackup(
                        { exportedAt: new Date().toISOString(), preferences, countries, events, designs, tasks, collections, production, keywords, sales, seoRecords, sources },
                        `microstock-intelligence-backup-${getTodayISO()}.json`
                      );
                      notify('Exported full JSON workspace backup.', 'success');
                    }}
                    onSyncCloud={syncAllToCloud}
                    cloudStatus={cloudStatus}
                  />
                )}
              </div>
            )}
          </main>
        </div>

        {/* Concept Detail & Direct Market Search Modal */}
        {inspectedDesign && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-[#16110e] border border-[#32261e] rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 flex flex-col gap-5 shadow-2xl">
              <div className="flex items-start justify-between gap-3 border-b border-[#2a2019] pb-4">
                <div>
                  <div className="text-xs font-extrabold text-orange-400">
                    {inspectedDesign.assetType} · {inspectedDesign.category}
                  </div>
                  <h2 className="text-xl font-extrabold text-stone-50 mt-1 leading-snug">
                    {inspectedDesign.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedDesign(null)}
                  className="text-stone-400 hover:text-white p-1.5 rounded-lg hover:bg-[#241b15]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-xs font-medium text-stone-300 leading-relaxed">
                {inspectedDesign.description}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-[#100c0a] border border-[#2a2019] rounded-xl p-4">
                <div><span className="text-stone-500 font-bold block text-[10px]">SCORE</span><span className="font-mono font-extrabold text-orange-400 text-sm">{inspectedDesign.opportunityScore}/100</span></div>
                <div><span className="text-stone-500 font-bold block text-[10px]">CONFIDENCE</span><span className="font-bold text-stone-200">{inspectedDesign.confidence}</span></div>
                <div><span className="text-stone-500 font-bold block text-[10px]">DEMAND</span><span className="font-bold text-stone-200">{inspectedDesign.demandIndicator}</span></div>
                <div><span className="text-stone-500 font-bold block text-[10px]">COMPETITION</span><span className="font-bold text-stone-200">{inspectedDesign.competitionIndicator}</span></div>
              </div>

              <div className="text-xs text-stone-300 space-y-1.5">
                <div><strong className="text-stone-100">FORMATS:</strong> {inspectedDesign.formats.join(', ')}</div>
                <div><strong className="text-stone-100">BUYER USE CASE:</strong> {inspectedDesign.buyerUseCase}</div>
                <div><strong className="text-stone-100">MARKETPLACES:</strong> {inspectedDesign.targetMarketplaces.join(', ')}</div>
                <div><strong className="text-stone-100">COMPOSITION:</strong> {inspectedDesign.composition}</div>
              </div>

              <div className="bg-orange-500/10 border border-orange-500/30 rounded-xl p-4 space-y-2.5">
                <div className="text-[11px] font-extrabold text-orange-300">
                  SEARCH THIS CONCEPT IN MARKET:
                </div>
                <div className="text-xs font-mono font-bold text-stone-200">
                  {inspectedDesign.keywords.concat(inspectedDesign.longTailKeywords).join(', ')}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {buildAllMarketplaceLinks(
                    inspectedDesign.keywords[0] || inspectedDesign.title,
                    inspectedDesign.assetType
                  ).map((m) => (
                    <a
                      key={m.name}
                      href={m.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`px-3 py-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 ${m.btnClass}`}
                    >
                      {m.shortLabel} <ExternalLink className="w-3 h-3" />
                    </a>
                  ))}
                </div>
              </div>

              <div className="mt-auto pt-3 border-t border-[#2a2019] flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleAddDesignToPlan(inspectedDesign)}
                  className="px-3.5 py-2 text-xs font-extrabold bg-orange-500 hover:bg-orange-400 text-stone-950 rounded-xl inline-flex items-center gap-1.5"
                >
                  <ClipboardPlus className="w-3.5 h-3.5" /> ADD TO PLAN
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = designs.map((d) => (d.id === inspectedDesign.id ? { ...d, saved: !d.saved } : d));
                    setDesigns(next);
                    setInspectedDesign({ ...inspectedDesign, saved: !inspectedDesign.saved });
                    persistDomain('designs', next);
                  }}
                  className="px-3.5 py-2 text-xs font-bold bg-[#211914] hover:bg-[#2d221b] border border-[#3a2c22] text-stone-100 rounded-xl inline-flex items-center gap-1.5"
                >
                  <Bookmark className="w-3.5 h-3.5" /> {inspectedDesign.saved ? 'SAVED' : 'SAVE'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(inspectedDesign.keywords.concat(inspectedDesign.longTailKeywords).join(', '));
                    notify('COPIED BUYER KEYWORDS.', 'success');
                  }}
                  className="px-3.5 py-2 text-xs font-bold bg-[#120e0b] border border-[#2c221b] hover:bg-[#1e1712] text-stone-300 rounded-xl inline-flex items-center gap-1.5"
                >
                  <ClipboardCopy className="w-3.5 h-3.5" /> COPY KEYWORDS
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Toast Notification */}
        {toast && (
          <div
            className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl border text-xs font-bold shadow-2xl max-w-sm ${
              toast.type === 'success'
                ? 'bg-[#121f18] border-emerald-500/40 text-emerald-200'
                : toast.type === 'error'
                  ? 'bg-[#241214] border-rose-500/40 text-rose-200'
                  : 'bg-[#1c1510] border-orange-500/40 text-orange-100'
            }`}
          >
            {toast.msg}
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
