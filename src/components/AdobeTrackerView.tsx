import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Calendar,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Heart,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Plus,
  Radar,
  Search,
  Trash2,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import { AssetType } from '../types';

interface AdobeTrackerViewProps {
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

interface AdobeAssetItem {
  id: string;
  title: string;
  thumbnailUrl: string;
  assetUrl: string;
  assetType: AssetType;
  downloads: number | null;
  views?: number | null;
  uploadDate: string | null;
  category: string;
  creatorName: string;
  keywords?: string[];
  isAiGenerated?: boolean | null;
  rank: number;
}

interface AdobePortfolioLinks {
  allTopSelling: string;
  newestUploads: string;
  photosTop: string;
  vectorsTop: string;
  illustrationsTop: string;
}

interface AdobeTrackerResponse {
  contributorId: string;
  source: 'official_api' | 'apify_adobe' | 'public_portfolio' | 'unavailable';
  apiConfigured: boolean;
  apifyConfigured?: boolean;
  captchaBlocked?: boolean;
  nbResults: number;
  creatorName: string;
  filteredOutCount: number;
  assets: AdobeAssetItem[];
  links: AdobePortfolioLinks;
  notice: string;
  error?: string;
}

interface SavedContributor {
  id: string;
  label: string;
  addedAt: string;
}

interface ManualSnapshot {
  id: string;
  contributorId: string;
  title: string;
  assetId: string;
  downloads: string;
  uploadDate: string;
  thumbnailUrl?: string;
  createdAt: string;
}

interface LiveMediaItem {
  id: string;
  title: string;
  thumbnailUrl: string;
  sourceUrl: string;
  creator: string;
  creatorUrl: string;
  provider: string;
  assetType: AssetType;
  downloads: number | null;
  views: number | null;
  likes: number | null;
  indexedDate: string | null;
  tags: string[];
  rank: number;
}

interface LiveMediaResponse {
  source: 'pixabay_api' | 'openverse_api';
  pixabayConfigured: boolean;
  totalResults: number;
  filteredOutCount: number;
  items: LiveMediaItem[];
  notice: string;
  error?: string;
}

const QUICK_EXPLORER_TOPICS = [
  'minimalist background',
  'ramadan lantern',
  'coffee flat lay',
  'botanical pattern',
  'geometric texture',
  'autumn leaves',
];

const SAVED_CONTRIBUTORS_KEY = 'microstock_adobe_saved_contributors_v1';
const MANUAL_SNAPSHOTS_KEY = 'microstock_adobe_manual_snapshots_v1';

function extractContributorId(input: string): string {
  const clean = input.trim();
  const urlMatch = clean.match(/contributor\/(\d{3,15})/i);
  if (urlMatch?.[1]) return urlMatch[1];
  const digitsMatch = clean.match(/^(\d{3,15})$/);
  if (digitsMatch?.[1]) return digitsMatch[1];
  return '';
}

function buildLocalLinks(creatorId: string): AdobePortfolioLinks {
  const base = `https://stock.adobe.com/contributor/${creatorId}`;
  return {
    allTopSelling: `${base}?order=nb_downloads`,
    newestUploads: `${base}?order=creation`,
    photosTop: `${base}?order=nb_downloads&filters%5Bcontent_type%3Aphoto%5D=1`,
    vectorsTop: `${base}?order=nb_downloads&filters%5Bcontent_type%3Azip_vector%5D=1`,
    illustrationsTop: `${base}?order=nb_downloads&filters%5Bcontent_type%3Aillustration%5D=1`,
  };
}

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function splitCsvLine(line: string): string[] {
  const cols: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cols.push(current.trim());
  return cols;
}

function parseUploadedData(text: string, fallbackContributorId: string): ManualSnapshot[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const today = new Date().toISOString().slice(0, 10);

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as unknown;
    const arr = Array.isArray(parsed)
      ? parsed
      : typeof parsed === 'object' && parsed !== null
        ? ((parsed as Record<string, unknown>).files ||
            (parsed as Record<string, unknown>).items ||
            (parsed as Record<string, unknown>).assets ||
            [])
        : [];
    if (!Array.isArray(arr)) return [];
    return arr
      .map((raw, idx): ManualSnapshot | null => {
        if (typeof raw !== 'object' || raw === null) return null;
        const r = raw as Record<string, unknown>;
        const title = String(r.title ?? r.name ?? `Asset #${r.id ?? idx + 1}`).trim();
        const assetId = String(r.id ?? r.asset_id ?? r.assetId ?? r.content_id ?? '').trim();
        const downloads = r.nb_downloads ?? r.downloads ?? r.download_count ?? 'N/A';
        const uploadRaw = String(r.creation_date ?? r.upload_date ?? r.uploadDate ?? r.date ?? '').trim();
        const thumbRaw = String(r.thumbnail_url ?? r.thumbnailUrl ?? '').trim();
        return {
          id: `imp-${Date.now()}-${idx}`,
          contributorId: String(r.creator_id ?? r.contributorId ?? fallbackContributorId ?? 'IMPORTED'),
          title,
          assetId,
          downloads: String(downloads),
          uploadDate: uploadRaw ? uploadRaw.slice(0, 10) : 'N/A',
          thumbnailUrl: thumbRaw.startsWith('https://') ? thumbRaw : undefined,
          createdAt: today,
        };
      })
      .filter((x): x is ManualSnapshot => Boolean(x));
  }

  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const findIdx = (...names: string[]) =>
    headers.findIndex((h) => names.some((n) => h.includes(n)));

  const titleIdx = findIdx('title', 'name', 'filename');
  const idIdx = findIdx('asset id', 'asset_id', 'content_id', 'id');
  const dlIdx = findIdx('download', 'sales', 'nb_downloads', 'count');
  const dateIdx = findIdx('upload', 'creation', 'date');
  const thumbIdx = findIdx('thumb', 'image');

  return lines
    .slice(1)
    .map((line, idx): ManualSnapshot | null => {
      const cols = splitCsvLine(line);
      const title = (titleIdx >= 0 ? cols[titleIdx] : cols[0])?.trim();
      if (!title) return null;
      const thumb = thumbIdx >= 0 ? cols[thumbIdx]?.trim() : '';
      return {
        id: `csv-${Date.now()}-${idx}`,
        contributorId: fallbackContributorId || 'IMPORTED',
        title,
        assetId: idIdx >= 0 ? cols[idIdx]?.trim() || '' : '',
        downloads: dlIdx >= 0 ? cols[dlIdx]?.trim() || 'N/A' : 'N/A',
        uploadDate: dateIdx >= 0 ? (cols[dateIdx]?.trim() || '').slice(0, 10) || 'N/A' : 'N/A',
        thumbnailUrl: thumb && thumb.startsWith('https://') ? thumb : undefined,
        createdAt: today,
      };
    })
    .filter((x): x is ManualSnapshot => Boolean(x));
}

export function AdobeTrackerView({ onNotify }: AdobeTrackerViewProps) {
  const [activeTab, setActiveTab] = useState<'adobe' | 'explorer'>('adobe');
  const [inputValue, setInputValue] = useState('');
  const [order, setOrder] = useState<'nb_downloads' | 'creation'>('nb_downloads');
  const [assetType, setAssetType] = useState<AssetType | 'all'>('all');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AdobeTrackerResponse | null>(null);
  const [activeId, setActiveId] = useState('');
  const [adobeApiReady, setAdobeApiReady] = useState<boolean | null>(null);
  const [apifyApiReady, setApifyApiReady] = useState<boolean | null>(null);
  const [pixabayApiReady, setPixabayApiReady] = useState<boolean | null>(null);
  const [expandedKeywordIds, setExpandedKeywordIds] = useState<Record<string, boolean>>({});

  // Live Stock Explorer (Zero-key Openverse + auto-upgrade to Pixabay when key is set)
  const [explorerQuery, setExplorerQuery] = useState('minimalist background');
  const [explorerType, setExplorerType] = useState<AssetType | 'all'>('all');
  const [explorerOrder, setExplorerOrder] = useState<'popular' | 'latest'>('popular');
  const [explorerLoading, setExplorerLoading] = useState(false);
  const [explorerError, setExplorerError] = useState<string | null>(null);
  const [explorerResult, setExplorerResult] = useState<LiveMediaResponse | null>(null);
  const [explorerBooted, setExplorerBooted] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [savedContributors, setSavedContributors] = useState<SavedContributor[]>(() =>
    loadJSON<SavedContributor[]>(SAVED_CONTRIBUTORS_KEY, [])
  );
  const [snapshots, setSnapshots] = useState<ManualSnapshot[]>(() =>
    loadJSON<ManualSnapshot[]>(MANUAL_SNAPSHOTS_KEY, [])
  );

  // Manual snapshot form
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [snapTitle, setSnapTitle] = useState('');
  const [snapAssetId, setSnapAssetId] = useState('');
  const [snapDownloads, setSnapDownloads] = useState('');
  const [snapUploadDate, setSnapUploadDate] = useState('');

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => {
        setAdobeApiReady(Boolean(d?.adobeConfigured));
        setApifyApiReady(Boolean(d?.apifyConfigured));
        setPixabayApiReady(Boolean(d?.pixabayConfigured));
      })
      .catch(() => {
        setAdobeApiReady(false);
        setApifyApiReady(false);
        setPixabayApiReady(false);
      });
  }, []);

  const fetchLiveMedia = async (
    targetQuery: string = explorerQuery,
    targetType: AssetType | 'all' = explorerType,
    targetOrder: 'popular' | 'latest' = explorerOrder
  ) => {
    const clean = targetQuery.trim();
    if (clean.length < 2) {
      setExplorerError('ENTER AT LEAST 2 CHARACTERS TO SEARCH LIVE STOCK MEDIA.');
      return;
    }
    setExplorerError(null);
    setExplorerLoading(true);
    try {
      const params = new URLSearchParams({
        q: clean,
        assetType: targetType,
        order: targetOrder,
      });
      const res = await fetch(`/api/live/media?${params.toString()}`);
      const json = (await res.json()) as LiveMediaResponse;
      if (!res.ok) {
        setExplorerError(json.error || 'LIVE STOCK FEED UNAVAILABLE.');
        setExplorerResult(null);
      } else {
        setExplorerResult(json);
        setPixabayApiReady(Boolean(json.pixabayConfigured));
      }
    } catch {
      setExplorerError('NETWORK ERROR WHILE CONTACTING LIVE STOCK SERVER.');
      setExplorerResult(null);
    } finally {
      setExplorerLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'explorer' && !explorerBooted) {
      setExplorerBooted(true);
      void fetchLiveMedia('minimalist background', explorerType, explorerOrder);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, explorerBooted]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_CONTRIBUTORS_KEY, JSON.stringify(savedContributors));
    } catch {
      // ignore storage errors
    }
  }, [savedContributors]);

  useEffect(() => {
    try {
      localStorage.setItem(MANUAL_SNAPSHOTS_KEY, JSON.stringify(snapshots));
    } catch {
      // ignore storage errors
    }
  }, [snapshots]);

  const parsedInputId = useMemo(() => extractContributorId(inputValue), [inputValue]);
  const displayId = activeId || parsedInputId;
  const quickLinks = useMemo(
    () => (result?.links ? result.links : displayId ? buildLocalLinks(displayId) : null),
    [result, displayId]
  );

  const fetchContributor = async (
    targetId: string,
    nextOrder: 'nb_downloads' | 'creation' = order,
    nextType: AssetType | 'all' = assetType
  ) => {
    const cleanId = extractContributorId(targetId);
    if (!cleanId) {
      setErrorMsg('PASTE A VALID NUMERIC CONTRIBUTOR ID (E.G. 213432146) OR FULL ADOBE STOCK CONTRIBUTOR URL.');
      return;
    }

    setErrorMsg(null);
    setActiveId(cleanId);
    setLoading(true);
    try {
      const params = new URLSearchParams({
        id: cleanId,
        order: nextOrder,
        assetType: nextType,
        limit: '24',
      });
      const res = await fetch(`/api/adobe/contributor?${params.toString()}`);
      const json = (await res.json()) as AdobeTrackerResponse;
      if (!res.ok && json.error) {
        setErrorMsg(json.error);
        setResult(null);
      } else {
        setResult(json);
        setAdobeApiReady(Boolean(json.apiConfigured));
      }
    } catch {
      setErrorMsg('NETWORK ERROR WHILE CONTACTING TRACKER SERVER.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveContributor = () => {
    const cleanId = parsedInputId || activeId;
    if (!cleanId) {
      onNotify('ENTER A VALID CONTRIBUTOR ID FIRST.', 'error');
      return;
    }
    if (savedContributors.some((c) => c.id === cleanId)) {
      onNotify('CONTRIBUTOR ID ALREADY SAVED.', 'info');
      return;
    }
    const label = result?.contributorId === cleanId && result.creatorName
      ? result.creatorName
      : `CONTRIBUTOR #${cleanId}`;
    setSavedContributors((prev) => [
      { id: cleanId, label, addedAt: new Date().toISOString().slice(0, 10) },
      ...prev,
    ]);
    onNotify(`SAVED ${label.toUpperCase()}.`, 'success');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseUploadedData(text, displayId || 'IMPORTED');
      if (imported.length === 0) {
        onNotify('NO VALID ROWS FOUND IN CSV/JSON FILE.', 'error');
      } else {
        setSnapshots((prev) => [...imported, ...prev]);
        onNotify(`IMPORTED ${imported.length} TRACKING RECORD(S).`, 'success');
      }
    } catch {
      onNotify('COULD NOT PARSE FILE. USE VALID CSV OR JSON.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddSnapshot = (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = activeId || parsedInputId;
    if (!targetId) {
      onNotify('ENTER OR TRACK A CONTRIBUTOR ID FIRST.', 'error');
      return;
    }
    const entry: ManualSnapshot = {
      id: `snap-${Date.now()}`,
      contributorId: targetId,
      title: snapTitle.trim(),
      assetId: snapAssetId.trim(),
      downloads: snapDownloads.trim() || 'N/A',
      uploadDate: snapUploadDate.trim() || 'N/A',
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setSnapshots((prev) => [entry, ...prev]);
    setSnapTitle('');
    setSnapAssetId('');
    setSnapDownloads('');
    setSnapUploadDate('');
    setShowNoteForm(false);
    onNotify('SAVED ASSET SNAPSHOT LOCALLY.', 'success');
  };

  const filteredSnapshots = useMemo(() => {
    const list = displayId ? snapshots.filter((s) => s.contributorId === displayId) : snapshots;
    return [...list].sort((a, b) => {
      const na = Number(String(a.downloads).replace(/[^0-9.]/g, '')) || 0;
      const nb = Number(String(b.downloads).replace(/[^0-9.]/g, '')) || 0;
      return nb - na;
    });
  }, [snapshots, displayId]);

  return (
    <div className="space-y-6">
      {/* Command Header */}
      <div className="border-b border-[#2a2019] pb-5 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold tracking-widest text-orange-400">
            <Radar className="w-3.5 h-3.5" />
            ADOBE STOCK INTELLIGENCE
            {adobeApiReady !== null && (
              <span
                className={`ml-1 px-2 py-0.5 rounded-full text-[9px] font-extrabold border ${
                  apifyApiReady || adobeApiReady
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-orange-500/15 border-orange-500/40 text-orange-300'
                }`}
              >
                {apifyApiReady ? 'APIFY LIVE' : adobeApiReady ? 'API CONNECTED' : 'BROWSER + CSV MODE'}
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-50">
            ADOBE CONTRIBUTOR TRACKER
          </h1>
          <p className="text-xs font-semibold text-stone-400">
            PASTE ANY CONTRIBUTOR ID OR PROFILE URL TO CHECK TOP-SELLING DESIGNS, DOWNLOAD COUNTS &amp; UPLOAD DATES.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          {activeTab === 'adobe' && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.json,text/csv,application/json"
                onChange={handleImportFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2.5 rounded-xl bg-[#1a1410] hover:bg-[#251d17] border border-[#3a2c22] text-stone-200 text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5 text-orange-400" />
                IMPORT CSV / JSON
              </button>
              <button
                type="button"
                onClick={() => setShowNoteForm((v) => !v)}
                className="px-3.5 py-2.5 rounded-xl bg-[#1a1410] hover:bg-[#251d17] border border-[#3a2c22] text-stone-200 text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5 text-orange-400" />
                LOG MANUAL NOTE
              </button>
            </>
          )}
        </div>
      </div>

      {/* 2-Tab Mode Switcher: ADOBE CONTRIBUTOR | LIVE STOCK EXPLORER (FREE) */}
      <nav aria-label="Tracker modes" className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => setActiveTab('adobe')}
          className={`px-4 py-2.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-2 transition-all ${
            activeTab === 'adobe'
              ? 'bg-orange-500 text-stone-950 border-orange-400 shadow-[0_0_20px_-6px_rgba(249,115,22,0.7)]'
              : 'bg-[#15110e] text-stone-300 border-[#2e231b] hover:border-orange-500/45 hover:text-white'
          }`}
        >
          <Radar className="w-4 h-4" />
          ADOBE CONTRIBUTOR
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('explorer')}
          className={`px-4 py-2.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-2 transition-all ${
            activeTab === 'explorer'
              ? 'bg-orange-500 text-stone-950 border-orange-400 shadow-[0_0_20px_-6px_rgba(249,115,22,0.7)]'
              : 'bg-[#15110e] text-stone-300 border-[#2e231b] hover:border-orange-500/45 hover:text-white'
          }`}
        >
          <ImageIcon className="w-4 h-4" />
          LIVE STOCK EXPLORER
          <span
            className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold leading-none ${
              activeTab === 'explorer'
                ? 'bg-stone-950/20 text-stone-950'
                : 'bg-emerald-500/20 text-emerald-300'
            }`}
          >
            {pixabayApiReady ? 'PIXABAY LIVE' : 'FREE LIVE'}
          </span>
        </button>
      </nav>

      {/* TAB 2: LIVE STOCK EXPLORER (FREE — WORKS IMMEDIATELY) */}
      {activeTab === 'explorer' && (
        <div className="space-y-5">
          <section className="bg-[#15110e] border border-[#2c221b] rounded-2xl p-5 sm:p-6 space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void fetchLiveMedia(explorerQuery, explorerType, explorerOrder);
              }}
              className="flex flex-col lg:flex-row gap-3"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-orange-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={explorerQuery}
                  onChange={(e) => setExplorerQuery(e.target.value)}
                  placeholder="SEARCH LIVE STOCK IMAGES (E.G. MINIMALIST BACKGROUND, RAMADAN LANTERN)..."
                  className="w-full bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl pl-10 pr-4 py-3 text-xs sm:text-sm font-bold text-stone-100 outline-none"
                />
              </div>

              <select
                value={explorerOrder}
                onChange={(e) => {
                  const nextOrder = e.target.value as 'popular' | 'latest';
                  setExplorerOrder(nextOrder);
                  void fetchLiveMedia(explorerQuery, explorerType, nextOrder);
                }}
                className="bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl px-3.5 py-3 text-xs font-extrabold text-stone-200 outline-none"
              >
                <option value="popular">MOST POPULAR</option>
                <option value="latest">NEWEST FIRST</option>
              </select>

              <button
                type="submit"
                disabled={explorerLoading}
                className="px-5 py-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-stone-950 text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_0_24px_-6px_rgba(249,115,22,0.7)] disabled:opacity-60"
              >
                {explorerLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                {explorerLoading ? 'LOADING...' : 'SEARCH LIVE'}
              </button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex bg-[#0f0c0a] border border-[#2a2019] p-1 rounded-xl gap-1">
                {(['all', 'image', 'vector', 'illustration'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setExplorerType(t);
                      void fetchLiveMedia(explorerQuery, t, explorerOrder);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors ${
                      explorerType === t
                        ? 'bg-orange-500 text-stone-950'
                        : 'text-stone-400 hover:text-white'
                    }`}
                  >
                    {t.toUpperCase()}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_EXPLORER_TOPICS.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => {
                      setExplorerQuery(topic);
                      void fetchLiveMedia(topic, explorerType, explorerOrder);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-[10px] font-extrabold border transition-colors ${
                      explorerQuery.toLowerCase() === topic
                        ? 'bg-orange-500/20 border-orange-500/60 text-orange-200'
                        : 'bg-[#1b1510] border-[#31261e] text-stone-300 hover:border-orange-500/40 hover:text-white'
                    }`}
                  >
                    {topic.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {explorerError && (
            <div className="bg-rose-500/10 border border-rose-500/35 rounded-xl p-4 flex items-start gap-2.5 text-xs font-bold text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{explorerError}</span>
            </div>
          )}

          {explorerResult && (
            <div
              className={`rounded-2xl border p-4 text-xs font-bold flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                explorerResult.source === 'pixabay_api'
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                  : 'bg-[#15110e] border-emerald-500/30 text-stone-200'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div>
                    SOURCE:{' '}
                    {explorerResult.source === 'pixabay_api'
                      ? 'LIVE PIXABAY API'
                      : 'LIVE OPENVERSE PUBLIC API (ZERO KEY)'}
                    {explorerResult.filteredOutCount > 0 &&
                      ` · ${explorerResult.filteredOutCount} FILTERED BY CONTENT POLICY`}
                  </div>
                  <p className="text-[11px] font-semibold text-stone-400 leading-relaxed">
                    {explorerResult.notice}
                  </p>
                </div>
              </div>
              {!explorerResult.pixabayConfigured && (
                <a
                  href="https://pixabay.com/api/docs/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-stone-950 text-[10px] font-extrabold inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  FREE PIXABAY KEY
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          {explorerLoading ? (
            <div className="bg-[#15110e] border border-[#2c221b] rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-xs font-extrabold text-stone-400">
              <Loader2 className="w-6 h-6 animate-spin text-orange-400" />
              LOADING REAL LIVE STOCK ASSETS...
            </div>
          ) : explorerResult && explorerResult.items.length > 0 ? (
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {explorerResult.items.map((item) => (
                <article
                  key={`${item.provider}-${item.id}`}
                  className="bg-[#15110e] border border-[#2c221b] hover:border-orange-500/50 rounded-2xl overflow-hidden flex flex-col transition-all"
                >
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="relative aspect-[4/3] bg-[#0e0b09] block overflow-hidden"
                  >
                    {item.thumbnailUrl ? (
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        loading="lazy"
                        className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[11px] font-bold text-stone-500">
                        NO PREVIEW
                      </div>
                    )}
                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-stone-950/85 border border-emerald-500/40 text-[9px] font-extrabold text-emerald-300">
                      #{item.rank} · {item.provider}
                    </span>
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-stone-950/85 text-[9px] font-extrabold text-stone-200">
                      {item.assetType.toUpperCase()}
                    </span>
                  </a>

                  <div className="p-3.5 flex flex-col gap-3 flex-1">
                    <div className="space-y-1">
                      <h3 className="text-xs font-extrabold text-stone-100 line-clamp-2 leading-snug">
                        {item.title}
                      </h3>
                      <div className="inline-flex items-center gap-1 text-[10px] font-bold text-orange-400 truncate max-w-full">
                        <UserIcon className="w-3 h-3 shrink-0" />
                        <span className="truncate">{item.creator}</span>
                      </div>
                    </div>

                    {/* HONEST REAL METRICS UNDER EVERY IMAGE */}
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#2a2019]">
                      <div className="bg-[#100c0a] border border-[#2a2019] rounded-lg px-2.5 py-2">
                        <div className="inline-flex items-center gap-1 text-[9px] font-extrabold text-stone-500">
                          <Download className="w-3 h-3 text-orange-400" />
                          DOWNLOADS
                        </div>
                        <div className="mt-0.5 text-xs font-mono font-extrabold text-orange-400 truncate">
                          {item.downloads !== null ? item.downloads.toLocaleString() : 'KEY NEEDED'}
                        </div>
                      </div>

                      <div className="bg-[#100c0a] border border-[#2a2019] rounded-lg px-2.5 py-2">
                        <div className="inline-flex items-center gap-1 text-[9px] font-extrabold text-stone-500">
                          <Calendar className="w-3 h-3 text-orange-400" />
                          {item.views !== null ? 'VIEWS' : 'INDEXED'}
                        </div>
                        <div className="mt-0.5 text-xs font-mono font-extrabold text-stone-200 truncate">
                          {item.views !== null
                            ? item.views.toLocaleString()
                            : item.indexedDate || 'N/A'}
                        </div>
                      </div>
                    </div>

                    {item.likes !== null && (
                      <div className="flex items-center gap-3 text-[10px] font-mono font-bold text-stone-400">
                        <span className="inline-flex items-center gap-1">
                          <Heart className="w-3 h-3 text-rose-400" /> {item.likes.toLocaleString()} LIKES
                        </span>
                        {item.views !== null && (
                          <span className="inline-flex items-center gap-1">
                            <Eye className="w-3 h-3 text-sky-400" /> {item.views.toLocaleString()}
                          </span>
                        )}
                      </div>
                    )}

                    {item.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {item.tags.slice(0, 4).map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => {
                              setExplorerQuery(tag);
                              void fetchLiveMedia(tag, explorerType, explorerOrder);
                            }}
                            className="px-1.5 py-0.5 rounded bg-[#1d1611] hover:bg-orange-500/20 border border-[#2f241c] text-[9px] font-bold text-stone-300 hover:text-orange-300"
                          >
                            {tag}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="mt-auto flex items-center gap-1.5">
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-stone-950 text-[10px] font-extrabold text-center inline-flex items-center justify-center gap-1"
                      >
                        OPEN SOURCE <ExternalLink className="w-3 h-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(item.title);
                          onNotify('COPIED ASSET TITLE.', 'success');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#211914] hover:bg-[#2d221b] border border-[#3a2c22] text-stone-200 text-[10px] font-extrabold inline-flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </section>
          ) : (
            explorerResult && (
              <div className="bg-[#15110e] border border-[#2c221b] rounded-2xl p-10 text-center text-xs font-bold text-stone-400">
                NO COMPLIANT ASSETS FOUND FOR &ldquo;{explorerQuery}&rdquo;. TRY ANOTHER TOPIC.
              </div>
            )
          )}
        </div>
      )}

      {/* TAB 1: ADOBE CONTRIBUTOR TRACKER */}
      {activeTab === 'adobe' && (
      <div className="space-y-6">
      {/* Paste Contributor ID Control Panel */}
      <section className="bg-[#15110e] border border-[#2c221b] rounded-2xl p-5 sm:p-6 space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void fetchContributor(inputValue, order, assetType);
          }}
          className="flex flex-col lg:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-orange-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="PASTE CONTRIBUTOR ID (E.G. 213432146) OR STOCK.ADOBE.COM/CONTRIBUTOR/..."
              className="w-full bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl pl-10 pr-4 py-3 text-xs sm:text-sm font-bold text-stone-100 outline-none"
            />
          </div>

          <select
            value={order}
            onChange={(e) => {
              const nextOrder = e.target.value as 'nb_downloads' | 'creation';
              setOrder(nextOrder);
              if (activeId) void fetchContributor(activeId, nextOrder, assetType);
            }}
            className="bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl px-3.5 py-3 text-xs font-extrabold text-stone-200 outline-none"
          >
            <option value="nb_downloads">MOST DOWNLOADED</option>
            <option value="creation">NEWEST UPLOADS</option>
          </select>

          <button
            type="submit"
            disabled={loading}
            className="px-5 py-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-stone-950 text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_0_24px_-6px_rgba(249,115,22,0.7)] disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Radar className="w-4 h-4" />}
            {loading ? 'TRACKING...' : 'TRACK CONTRIBUTOR'}
          </button>

          <button
            type="button"
            onClick={handleSaveContributor}
            className="px-4 py-3 rounded-xl bg-[#1f1813] hover:bg-[#2a2019] border border-[#3a2c22] text-stone-200 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
          >
            <Bookmark className="w-4 h-4 text-orange-400" />
            SAVE ID
          </button>
        </form>

        {/* Asset Type Filter Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="inline-flex bg-[#0f0c0a] border border-[#2a2019] p-1 rounded-xl gap-1">
            {(['all', 'image', 'vector', 'illustration'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setAssetType(t);
                  if (activeId) void fetchContributor(activeId, order, t);
                }}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors ${
                  assetType === t
                    ? 'bg-orange-500 text-stone-950'
                    : 'text-stone-400 hover:text-white'
                }`}
              >
                {t.toUpperCase()}
              </button>
            ))}
          </div>

          {parsedInputId && (
            <span className="text-[11px] font-mono font-bold text-orange-400">
              DETECTED ID: #{parsedInputId}
            </span>
          )}
        </div>

        {/* Saved Contributors Chips */}
        {savedContributors.length > 0 && (
          <div className="pt-3 border-t border-[#2a2019] flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-extrabold text-stone-500 mr-1">SAVED:</span>
            {savedContributors.map((c) => (
              <div
                key={c.id}
                className="inline-flex items-center rounded-lg bg-[#1d1611] border border-[#34281f] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => {
                    setInputValue(c.id);
                    void fetchContributor(c.id, order, assetType);
                  }}
                  className="px-2.5 py-1.5 text-[11px] font-bold text-stone-200 hover:text-orange-400 transition-colors"
                >
                  {c.label}
                </button>
                <button
                  type="button"
                  onClick={() => setSavedContributors((prev) => prev.filter((x) => x.id !== c.id))}
                  className="px-1.5 py-1.5 text-stone-500 hover:text-rose-400 border-l border-[#2d221b]"
                  aria-label={`Remove ${c.label}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Validation Error */}
      {errorMsg && (
        <div className="bg-rose-500/10 border border-rose-500/35 rounded-xl p-4 flex items-start gap-2.5 text-xs font-bold text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Quick Portfolio Mode Buttons (Loads LIVE inside app + Direct Adobe Stock link) */}
      {quickLinks && displayId && (
        <section className="bg-[#15110e] border border-[#2c221b] rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-stone-100">
              ADOBE STOCK PORTFOLIO — CONTRIBUTOR #{displayId}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={
                  order === 'creation'
                    ? quickLinks.newestUploads
                    : assetType === 'image'
                      ? quickLinks.photosTop
                      : assetType === 'vector'
                        ? quickLinks.vectorsTop
                        : assetType === 'illustration'
                          ? quickLinks.illustrationsTop
                          : quickLinks.allTopSelling
                }
                target="_blank"
                rel="noopener noreferrer"
                className="text-[10px] font-extrabold text-sky-400 hover:text-sky-300 inline-flex items-center gap-1"
              >
                OPEN ON ADOBE <ExternalLink className="w-3 h-3" />
              </a>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(quickLinks.allTopSelling);
                  onNotify('COPIED TOP-SELLING PORTFOLIO URL.', 'success');
                }}
                className="text-[10px] font-extrabold text-orange-400 hover:text-orange-300 inline-flex items-center gap-1"
              >
                <Copy className="w-3 h-3" /> COPY URL
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setOrder('nb_downloads');
                setAssetType('all');
                void fetchContributor(displayId, 'nb_downloads', 'all');
              }}
              className={`px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-stone-950 text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-all ${
                order === 'nb_downloads' && assetType === 'all' ? 'ring-2 ring-white/80 shadow-[0_0_16px_-3px_rgba(249,115,22,0.9)]' : ''
              }`}
            >
              TOP SELLING (ALL)
            </button>
            <button
              type="button"
              onClick={() => {
                setOrder('creation');
                setAssetType('all');
                void fetchContributor(displayId, 'creation', 'all');
              }}
              className={`px-3.5 py-2 rounded-xl bg-[#211914] hover:bg-[#2d221b] border border-[#3a2c22] text-stone-100 text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-all ${
                order === 'creation' ? 'ring-2 ring-orange-400/90 border-orange-400' : ''
              }`}
            >
              NEWEST UPLOADS
            </button>
            <button
              type="button"
              onClick={() => {
                setOrder('nb_downloads');
                setAssetType('image');
                void fetchContributor(displayId, 'nb_downloads', 'image');
              }}
              className={`px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-all ${
                order === 'nb_downloads' && assetType === 'image' ? 'ring-2 ring-white/80 shadow-[0_0_16px_-3px_rgba(14,165,233,0.9)]' : ''
              }`}
            >
              TOP PHOTOS
            </button>
            <button
              type="button"
              onClick={() => {
                setOrder('nb_downloads');
                setAssetType('vector');
                void fetchContributor(displayId, 'nb_downloads', 'vector');
              }}
              className={`px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-all ${
                order === 'nb_downloads' && assetType === 'vector' ? 'ring-2 ring-white/80 shadow-[0_0_16px_-3px_rgba(16,185,129,0.9)]' : ''
              }`}
            >
              TOP VECTORS
            </button>
            <button
              type="button"
              onClick={() => {
                setOrder('nb_downloads');
                setAssetType('illustration');
                void fetchContributor(displayId, 'nb_downloads', 'illustration');
              }}
              className={`px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-all ${
                order === 'nb_downloads' && assetType === 'illustration' ? 'ring-2 ring-white/80 shadow-[0_0_16px_-3px_rgba(168,85,247,0.9)]' : ''
              }`}
            >
              TOP ILLUSTRATIONS
            </button>
          </div>
        </section>
      )}

      {/* Clear 2-Option Solution Card when Adobe CAPTCHA blocks unauthenticated server fetch */}
      {result && result.source === 'unavailable' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-[#15110e] border border-orange-500/35 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-extrabold text-orange-400">
              <KeyRound className="w-4 h-4" />
              OPTION 1 · LIVE AUTO-LOAD INSIDE APP (API KEY)
            </div>
            <p className="text-[11px] font-semibold text-stone-300 leading-relaxed">
              {result.captchaBlocked
                ? 'ADOBE STOCK USES DATADOME CAPTCHA (HTTP 403), SO NO SERVER CAN AUTO-SCRAPE IT WITHOUT AN OFFICIAL KEY.'
                : result.notice}
            </p>
            <ol className="text-[11px] font-semibold text-stone-400 space-y-1.5 list-decimal pl-4">
              <li>OPEN ADOBE DEVELOPER CONSOLE &amp; CREATE A STOCK API PROJECT</li>
              <li>COPY YOUR <span className="text-orange-300 font-mono">API KEY</span></li>
              <li>ADD IT AS <span className="text-orange-300 font-mono">ADOBE_STOCK_API_KEY</span> IN AI STUDIO <strong className="text-stone-200">SETTINGS &gt; SECRETS</strong></li>
            </ol>
            <a
              href="https://developer.adobe.com/console"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-stone-950 text-[11px] font-extrabold"
            >
              GET ADOBE API KEY <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="bg-[#15110e] border border-[#2c221b] rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              OPTION 2 · FREE INSTANT TRACKING (NO KEY NEEDED)
            </div>
            <p className="text-[11px] font-semibold text-stone-300 leading-relaxed">
              CLICK <strong className="text-orange-300">TOP SELLING (ALL)</strong> ABOVE TO OPEN CONTRIBUTOR #{result.contributorId} DIRECTLY IN YOUR REAL BROWSER (SORTED BY MOST DOWNLOADED), OR IMPORT A CSV/JSON FILE TO DISPLAY ASSETS WITH DOWNLOADS &amp; UPLOAD DATES RIGHT HERE.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" /> IMPORT CSV / JSON
              </button>
              <button
                type="button"
                onClick={() => setShowNoteForm(true)}
                className="px-3.5 py-2 rounded-xl bg-[#211914] hover:bg-[#2d221b] border border-[#3a2c22] text-stone-100 text-[11px] font-extrabold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5 text-orange-400" /> LOG ASSET NOTE
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Honest Source Banner for Live Results */}
      {result && result.source !== 'unavailable' && (
        <div className="rounded-2xl border p-4 text-xs font-bold flex items-start gap-3 bg-emerald-500/10 border-emerald-500/35 text-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div>
              SOURCE:{' '}
              {result.source === 'apify_adobe'
                ? 'LIVE APIFY (AUTOMLY/ADOBE-STOCK-ANALYZER)'
                : result.source === 'official_api'
                  ? 'OFFICIAL ADOBE STOCK API'
                  : 'ADOBE STOCK PUBLIC CATALOG'}
              {result.filteredOutCount > 0 && ` · ${result.filteredOutCount} FILTERED BY CONTENT POLICY`}
            </div>
            <p className="font-semibold opacity-90 leading-relaxed">{result.notice}</p>
          </div>
        </div>
      )}

      {/* Live Asset Cards Grid — showing Downloads & Upload Date underneath EVERY image */}
      {result && result.assets.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-white">
              {order === 'nb_downloads' ? 'TOP-SELLING DESIGNS' : 'NEWEST UPLOADS'} ({result.assets.length} SHOWN
              {result.nbResults > result.assets.length ? ` OF ${result.nbResults.toLocaleString()}` : ''})
            </h2>
            <span className="text-[11px] font-mono font-bold text-stone-400">
              {order === 'nb_downloads' ? 'SORTED BY MOST DOWNLOADED' : 'SORTED BY NEWEST FIRST'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {result.assets.map((asset) => (
              <article
                key={asset.id}
                className="bg-[#15110e] border border-[#2c221b] hover:border-orange-500/50 rounded-2xl overflow-hidden flex flex-col transition-all"
              >
                <a
                  href={asset.assetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="relative aspect-[4/3] bg-[#0e0b09] block overflow-hidden"
                >
                  {asset.thumbnailUrl ? (
                    <img
                      src={asset.thumbnailUrl}
                      alt={asset.title}
                      loading="lazy"
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[11px] font-bold text-stone-500">
                      NO PREVIEW
                    </div>
                  )}
                  <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-stone-950/85 border border-orange-500/45 text-[10px] font-extrabold text-orange-300">
                    #{asset.rank} {order === 'nb_downloads' ? 'TOP' : 'NEW'}
                  </span>
                  <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-stone-950/85 text-[10px] font-extrabold text-stone-200 inline-flex items-center gap-1">
                    {asset.isAiGenerated && <span className="text-amber-300">AI ·</span>}
                    {asset.assetType.toUpperCase()}
                  </span>
                </a>

                <div className="p-3.5 flex flex-col gap-3 flex-1">
                  <div className="space-y-1">
                    <h3 className="text-xs font-extrabold text-stone-100 line-clamp-2 leading-snug">
                      {asset.title}
                    </h3>
                    <div className="text-[10px] font-mono text-stone-500">
                      ID #{asset.id}
                    </div>
                  </div>

                  {/* EXACT DOWNLOAD COUNT & UPLOAD DATE UNDER EVERY IMAGE */}
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#2a2019]">
                    <div className="bg-[#100c0a] border border-[#2a2019] rounded-lg px-2.5 py-2">
                      <div className="inline-flex items-center gap-1 text-[9px] font-extrabold text-stone-500">
                        <Download className="w-3 h-3 text-orange-400" />
                        DOWNLOADS
                      </div>
                      <div className="mt-0.5 text-xs font-mono font-extrabold text-orange-400 truncate">
                        {asset.downloads !== null ? asset.downloads.toLocaleString() : 'PRIVATE'}
                      </div>
                    </div>

                    <div className="bg-[#100c0a] border border-[#2a2019] rounded-lg px-2.5 py-2">
                      <div className="inline-flex items-center gap-1 text-[9px] font-extrabold text-stone-500">
                        <Calendar className="w-3 h-3 text-orange-400" />
                        UPLOADED
                      </div>
                      <div className="mt-0.5 text-xs font-mono font-extrabold text-stone-200 truncate">
                        {asset.uploadDate ?? 'PRIVATE'}
                      </div>
                    </div>
                  </div>

                  {asset.views !== null && asset.views !== undefined && asset.views > 0 ? (
                    <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold text-sky-300">
                      <Eye className="w-3 h-3 text-sky-400" /> {asset.views.toLocaleString()} VIEWS
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-[10px] font-mono font-semibold text-stone-500">
                      <Eye className="w-3 h-3 text-stone-600" /> VIEWS NOT PUBLIC ON ADOBE
                    </div>
                  )}

                  {/* REAL KEYWORDS USED BY THIS CONTRIBUTOR */}
                  {Array.isArray(asset.keywords) && asset.keywords.length > 0 && (() => {
                    const isExpanded = Boolean(expandedKeywordIds[asset.id]);
                    const visibleKw = isExpanded ? asset.keywords : asset.keywords.slice(0, 6);
                    const remaining = asset.keywords.length - visibleKw.length;
                    return (
                      <div className="space-y-1.5 pt-2 border-t border-[#2a2019]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[9px] font-extrabold text-stone-400 tracking-wide">
                            KEYWORDS ({asset.keywords.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(asset.keywords!.join(', '));
                              onNotify(`COPIED ${asset.keywords!.length} KEYWORDS.`, 'success');
                            }}
                            className="text-[9px] font-extrabold text-orange-400 hover:text-orange-300 inline-flex items-center gap-1"
                          >
                            <Copy className="w-2.5 h-2.5" /> COPY ALL
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {visibleKw.map((kw) => (
                            <button
                              key={kw}
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(kw);
                                onNotify(`COPIED KEYWORD: "${kw.toUpperCase()}"`, 'success');
                              }}
                              title="Click to copy keyword"
                              className="px-1.5 py-0.5 rounded bg-[#1d1611] hover:bg-orange-500/20 border border-[#32261d] hover:border-orange-500/50 text-[9px] font-bold text-stone-300 hover:text-orange-200 transition-colors"
                            >
                              {kw}
                            </button>
                          ))}
                          {remaining > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedKeywordIds((prev) => ({ ...prev, [asset.id]: true }))
                              }
                              className="px-1.5 py-0.5 rounded bg-orange-500/15 border border-orange-500/40 text-[9px] font-extrabold text-orange-300 hover:bg-orange-500 hover:text-stone-950 transition-colors"
                            >
                              +{remaining} MORE
                            </button>
                          )}
                          {isExpanded && asset.keywords.length > 6 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedKeywordIds((prev) => ({ ...prev, [asset.id]: false }))
                              }
                              className="px-1.5 py-0.5 rounded bg-[#211914] border border-[#3a2c22] text-[9px] font-extrabold text-stone-400 hover:text-white"
                            >
                              LESS
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  <div className="mt-auto flex items-center gap-1.5 pt-1">
                    <a
                      href={asset.assetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-stone-950 text-[10px] font-extrabold text-center inline-flex items-center justify-center gap-1"
                    >
                      VIEW <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(asset.title);
                        onNotify('COPIED ASSET TITLE.', 'success');
                      }}
                      title="Copy title"
                      className="px-2.5 py-1.5 rounded-lg bg-[#211914] hover:bg-[#2d221b] border border-[#3a2c22] text-stone-200 text-[10px] font-extrabold inline-flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Manual Snapshot Form */}
      {showNoteForm && (
        <form
          onSubmit={handleAddSnapshot}
          className="bg-[#15110e] border border-orange-500/40 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-orange-300">
              SAVE MANUAL CONTRIBUTOR ASSET SNAPSHOT
            </h2>
            <button type="button" onClick={() => setShowNoteForm(false)} className="text-stone-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              required
              value={snapTitle}
              onChange={(e) => setSnapTitle(e.target.value)}
              placeholder="DESIGN TITLE..."
              className="bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl px-3 py-2 text-xs font-bold text-stone-100 outline-none"
            />
            <input
              value={snapAssetId}
              onChange={(e) => setSnapAssetId(e.target.value)}
              placeholder="ADOBE ASSET ID..."
              className="bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl px-3 py-2 text-xs font-mono text-stone-100 outline-none"
            />
            <input
              value={snapDownloads}
              onChange={(e) => setSnapDownloads(e.target.value)}
              placeholder="DOWNLOADS (E.G. 1240)"
              className="bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl px-3 py-2 text-xs font-mono text-stone-100 outline-none"
            />
            <input
              type="date"
              value={snapUploadDate}
              onChange={(e) => setSnapUploadDate(e.target.value)}
              className="bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl px-3 py-2 text-xs font-mono text-stone-100 outline-none"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-stone-950 text-xs font-extrabold"
          >
            SAVE SNAPSHOT
          </button>
        </form>
      )}

      {/* Saved / Imported Tracking Records Table */}
      {filteredSnapshots.length > 0 && (
        <section className="bg-[#15110e] border border-[#2c221b] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#2a2019] bg-[#1a1410] flex items-center justify-between gap-2">
            <span className="text-sm font-extrabold text-stone-100">
              SAVED / IMPORTED TRACKING RECORDS ({filteredSnapshots.length})
            </span>
            <button
              type="button"
              onClick={() => {
                setSnapshots((prev) =>
                  displayId ? prev.filter((x) => x.contributorId !== displayId) : []
                );
                onNotify('CLEARED SHOWN RECORDS.', 'info');
              }}
              className="text-[10px] font-extrabold text-rose-400 hover:text-rose-300"
            >
              CLEAR SHOWN
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#120e0b] border-b border-[#2a2019] text-stone-400 text-[10px] font-extrabold">
                  <th className="py-2.5 px-4">#</th>
                  <th className="py-2.5 px-3">CONTRIBUTOR</th>
                  <th className="py-2.5 px-3">DESIGN TITLE</th>
                  <th className="py-2.5 px-3">DOWNLOADS</th>
                  <th className="py-2.5 px-3">UPLOADED</th>
                  <th className="py-2.5 px-4 text-right">ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#241b15]">
                {filteredSnapshots.map((s, idx) => (
                  <tr key={s.id} className="hover:bg-orange-500/[0.05]">
                    <td className="py-2.5 px-4 font-mono font-bold text-stone-500">{String(idx + 1).padStart(2, '0')}</td>
                    <td className="py-2.5 px-3 font-mono font-bold text-orange-400">#{s.contributorId}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-stone-100">{s.title}</div>
                      {s.assetId && (
                        <a
                          href={`https://stock.adobe.com/images/asset/${encodeURIComponent(s.assetId)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[10px] font-mono text-orange-400 hover:underline inline-flex items-center gap-1"
                        >
                          ID #{s.assetId} <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-extrabold text-orange-300">{s.downloads}</td>
                    <td className="py-2.5 px-3 font-mono text-stone-300">{s.uploadDate}</td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSnapshots((prev) => prev.filter((x) => x.id !== s.id))}
                        className="p-1 text-stone-500 hover:text-rose-400"
                        aria-label="Delete snapshot"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      </div>
      )}
    </div>
  );
}
