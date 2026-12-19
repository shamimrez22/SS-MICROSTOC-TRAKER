import { useEffect, useMemo, useRef, useState } from 'react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Bell,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AppNotification,
  AssetType,
  ContentAuditEntry,
  DailyTask,
  DesignCollection,
  DesignOpportunity,
  KeywordRecord,
  MarketplaceName,
  MicrostockEvent,
  NavSectionId,
  ProductionRecord,
  ProductionStatus,
  ResearchSource,
  SalesRecord,
  UserPreferences,
} from '../types';
import { exportJSONBackup, exportToCSV, exportToPDF, exportToXLSX } from '../utils/exportUtils';
import { getTodayISO } from '../utils/dateUtils';
import { checkContentCompliance } from '../utils/contentGuard';

const CHART_COLORS = ['#06b6d4', '#3b82f6', '#8b5cf6', '#10b981', '#f59e0b'];

// ============================================================
// 1. DESIGN COLLECTION PLANNER
// ============================================================
export function CollectionPlannerView({
  collections,
  events,
  onSaveCollection,
  onDeleteCollection,
  onNotify,
}: {
  collections: DesignCollection[];
  events: MicrostockEvent[];
  onSaveCollection: (c: DesignCollection) => void;
  onDeleteCollection: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}) {
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [eventName, setEventName] = useState(events[1]?.name || 'Evergreen Commercial');
  const [desc, setDesc] = useState('');
  const [pImg, setPImg] = useState(5);
  const [pVec, setPVec] = useState(8);
  const [pIll, setPIll] = useState(4);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const check = checkContentCompliance(`${name} ${desc}`);
    if (!check.compliant) {
      onNotify(check.reason || 'Violates content exclusion rules.', 'error');
      return;
    }
    onSaveCollection({
      id: `col-${Date.now()}`,
      name: name.trim(),
      eventName,
      description: desc.trim() || 'Coordinated multi-format commercial pack.',
      plannedImageCount: pImg,
      completedImageCount: 0,
      plannedVectorCount: pVec,
      completedVectorCount: 0,
      plannedIllustrationCount: pIll,
      completedIllustrationCount: 0,
      keywords: [eventName.toLowerCase(), 'commercial bundle'],
      targetMarketplaces: ['Adobe Stock', 'Shutterstock', 'Freepik'],
      uploadStatus: 'Planning',
      updatedAt: getTodayISO(),
    });
    setName('');
    setDesc('');
    setShowAdd(false);
    onNotify('Created new design collection.', 'success');
  };

  const bumpCount = (c: DesignCollection, field: 'completedImageCount' | 'completedVectorCount' | 'completedIllustrationCount', delta: number) => {
    const maxField =
      field === 'completedImageCount'
        ? c.plannedImageCount
        : field === 'completedVectorCount'
          ? c.plannedVectorCount
          : c.plannedIllustrationCount;
    const next = Math.max(0, Math.min(maxField, c[field] + delta));
    const totalCompleted =
      (field === 'completedImageCount' ? next : c.completedImageCount) +
      (field === 'completedVectorCount' ? next : c.completedVectorCount) +
      (field === 'completedIllustrationCount' ? next : c.completedIllustrationCount);
    const totalPlanned = c.plannedImageCount + c.plannedVectorCount + c.plannedIllustrationCount;

    onSaveCollection({
      ...c,
      [field]: next,
      uploadStatus: totalCompleted >= totalPlanned ? 'Ready to Upload' : totalCompleted > 0 ? 'In Progress' : 'Planning',
      updatedAt: getTodayISO(),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <div className="text-xs font-medium text-blue-600">Multi-Asset Suites · Anti-Repetition Planning</div>
          <h1 className="text-2xl font-bold text-slate-900">Design Collection Planner</h1>
          <p className="text-sm text-slate-600">Plan distinct Image, Vector, and Illustration asset families around each seasonal or evergreen niche.</p>
        </div>
        <button type="button" onClick={() => setShowAdd((v) => !v)} className="px-4 py-2 text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> New Collection
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="bg-white border border-slate-300 rounded-xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Collection name (e.g., St. Patrick's Luxury Emerald Pack)" className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900" />
          <input value={eventName} onChange={(e) => setEventName(e.target.value)} placeholder="Linked event" className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900" />
          <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Short differentiation note" className="md:col-span-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900" />
          <div className="grid grid-cols-3 gap-2">
            <label className="text-xs text-slate-600">Images <input type="number" min={0} value={pImg} onChange={(e) => setPImg(Number(e.target.value))} className="mt-1 w-full bg-slate-50 border border-slate-200 rounded px-2 py-1.5 text-slate-900 font-mono" /></label>
            <label className="text-xs text-slate-600">Vectors <input type="number" min={0} value={pVec} onChange={(e) => setPVec(Number(e.target.value))} className="mt-1 w-full bg-slate-50 border border-slate-200 rounded px-2 py-1.5 text-slate-900 font-mono" /></label>
            <label className="text-xs text-slate-600">Illust. <input type="number" min={0} value={pIll} onChange={(e) => setPIll(Number(e.target.value))} className="mt-1 w-full bg-slate-50 border border-slate-200 rounded px-2 py-1.5 text-slate-900 font-mono" /></label>
          </div>
          <div className="flex items-end justify-end">
            <button type="submit" className="px-5 py-2 text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg">Create Suite</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {collections.map((c) => {
          const totalPlanned = c.plannedImageCount + c.plannedVectorCount + c.plannedIllustrationCount;
          const totalDone = c.completedImageCount + c.completedVectorCount + c.completedIllustrationCount;
          const pct = totalPlanned > 0 ? Math.round((totalDone / totalPlanned) * 100) : 0;

          return (
            <article key={c.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-blue-600 font-medium">{c.eventName} · {c.uploadStatus}</div>
                  <h3 className="text-lg font-semibold text-slate-900 mt-0.5">{c.name}</h3>
                </div>
                <button type="button" onClick={() => onDeleteCollection(c.id)} className="text-slate-500 hover:text-rose-600 p-1"><Trash2 className="w-4 h-4" /></button>
              </div>
              <p className="text-xs text-slate-700">{c.description}</p>
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-slate-600 font-mono tabular-nums">
                  <span>Progress: {totalDone} / {totalPlanned} assets</span>
                  <span className="text-emerald-700">{pct}%</span>
                </div>
                <div className="h-2 bg-slate-50 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-600 transition-all" style={{ width: `${pct}%` }} />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 text-xs">
                {[
                  { label: 'Image', done: c.completedImageCount, plan: c.plannedImageCount, field: 'completedImageCount' as const },
                  { label: 'Vector', done: c.completedVectorCount, plan: c.plannedVectorCount, field: 'completedVectorCount' as const },
                  { label: 'Illustration', done: c.completedIllustrationCount, plan: c.plannedIllustrationCount, field: 'completedIllustrationCount' as const },
                ].map((track) => (
                  <div key={track.label} className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                    <div className="text-slate-600">{track.label}</div>
                    <div className="font-mono font-bold text-slate-900 tabular-nums">{track.done} / {track.plan}</div>
                    <div className="flex gap-1">
                      <button type="button" onClick={() => bumpCount(c, track.field, -1)} className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded">-</button>
                      <button type="button" onClick={() => bumpCount(c, track.field, 1)} className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded">+</button>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================
// 2. PRODUCTION TRACKER
// ============================================================
const PROD_STATUSES: ProductionStatus[] = [
  'Planned', 'Not Started', 'In Progress', 'Completed', 'Ready for Upload', 'Uploaded', 'Accepted', 'Rejected', 'Sold',
];

export function ProductionTrackerView({
  records,
  onSaveRecord,
  onDeleteRecord,
  onNotify,
}: {
  records: ProductionRecord[];
  onSaveRecord: (r: ProductionRecord) => void;
  onDeleteRecord: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}) {
  const [statusFilter, setStatusFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [eventName, setEventName] = useState('');
  const [assetType, setAssetType] = useState<AssetType>('image');
  const [marketplace, setMarketplace] = useState<MarketplaceName>('Adobe Stock');

  const filtered = useMemo(() => {
    return records.filter((r) => {
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (typeFilter !== 'All' && r.assetType !== typeFilter) return false;
      return true;
    });
  }, [records, statusFilter, typeFilter]);

  const chartData = useMemo(() => {
    return PROD_STATUSES.map((s) => ({
      status: s,
      count: records.filter((r) => r.status === s).length,
    })).filter((d) => d.count > 0);
  }, [records]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const check = checkContentCompliance(`${title} ${eventName}`);
    if (!check.compliant) {
      onNotify(check.reason || 'Violates content exclusion rules.', 'error');
      return;
    }
    onSaveRecord({
      id: `prod-${Date.now()}`,
      title: title.trim(),
      eventName: eventName.trim() || 'Evergreen',
      country: 'Global',
      assetType,
      category: assetType === 'image' ? 'Commercial Photography' : assetType === 'vector' ? 'Vector Graphics' : 'Editorial Illustration',
      concept: title.trim(),
      marketplace,
      creationDate: getTodayISO(),
      status: 'Planned',
    });
    setTitle('');
    setEventName('');
    setShowAdd(false);
    onNotify('Added asset to Production Tracker.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="text-xs font-medium text-blue-600">End-to-End Lifecycle Tracking</div>
          <h1 className="text-2xl font-bold text-slate-900">Production Tracker</h1>
          <p className="text-sm text-slate-600">Monitor every commercial asset from concept planning through submission, acceptance, and sales.</p>
        </div>
        <button type="button" onClick={() => setShowAdd((v) => !v)} className="px-4 py-2 text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Log Asset
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="bg-white border border-slate-300 rounded-xl p-4 grid grid-cols-1 md:grid-cols-5 gap-3">
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Asset title" className="md:col-span-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900" />
          <input value={eventName} onChange={(e) => setEventName(e.target.value)} placeholder="Event / Niche" className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900" />
          <select value={assetType} onChange={(e) => setAssetType(e.target.value as AssetType)} className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900">
            <option value="image">Image</option>
            <option value="vector">Vector</option>
            <option value="illustration">Illustration</option>
          </select>
          <div className="flex gap-2">
            <select value={marketplace} onChange={(e) => setMarketplace(e.target.value as MarketplaceName)} className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-2 text-xs text-slate-900">
              <option value="Adobe Stock">Adobe Stock</option>
              <option value="Shutterstock">Shutterstock</option>
              <option value="Freepik">Freepik</option>
              <option value="Vecteezy">Vecteezy</option>
            </select>
            <button type="submit" className="px-4 py-2 text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg">Add</button>
          </div>
        </form>
      )}

      {chartData.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">Assets by Production Status</h2>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="status" tick={{ fill: '#475569', fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: '#475569', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#cbd5e1', color: '#0f172a' }} />
                <Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900">
          <option value="All">All Statuses</option>
          {PROD_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900">
          <option value="All">All Asset Types</option>
          <option value="image">Image</option>
          <option value="vector">Vector</option>
          <option value="illustration">Illustration</option>
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-3 px-4">Asset Title</th>
                <th className="py-3 px-3">Event</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-3">Marketplace</th>
                <th className="py-3 px-3">Created</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-slate-100">
                  <td className="py-3 px-4 font-medium text-slate-900">{r.title}</td>
                  <td className="py-3 px-3 text-slate-700">{r.eventName}</td>
                  <td className="py-3 px-3 capitalize text-slate-700">{r.assetType}</td>
                  <td className="py-3 px-3 text-slate-700">{r.marketplace}</td>
                  <td className="py-3 px-3 font-mono tabular-nums text-slate-600">{r.creationDate}</td>
                  <td className="py-3 px-3">
                    <select
                      value={r.status}
                      onChange={(e) => onSaveRecord({ ...r, status: e.target.value as ProductionStatus })}
                      className="bg-slate-50 border border-slate-300 rounded px-2 py-1 text-xs text-blue-700"
                    >
                      {PROD_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button type="button" onClick={() => onDeleteRecord(r.id)} className="text-slate-500 hover:text-rose-600"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                  </td>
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
// 3. MY SALES ANALYTICS (Real CSV/XLSX Import + Manual Entry + Charts)
// ============================================================
export function SalesAnalyticsView({
  sales,
  onImportSales,
  onAddSale,
  onClearSales,
  onLoadSampleSales,
  onNotify,
}: {
  sales: SalesRecord[];
  onImportSales: (rows: SalesRecord[]) => void;
  onAddSale: (row: SalesRecord) => void;
  onClearSales: () => void;
  onLoadSampleSales: () => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState('');
  const [marketplace, setMarketplace] = useState<MarketplaceName>('Adobe Stock');
  const [assetType, setAssetType] = useState<AssetType>('image');
  const [category, setCategory] = useState('Abstract Backgrounds');
  const [revenue, setRevenue] = useState('1.45');
  const [downloads, setDownloads] = useState('1');

  const isDemoOnly = sales.length > 0 && sales.every((s) => s.isDemoSample);

  const normalizeRow = (raw: Record<string, unknown>, idx: number): SalesRecord | null => {
    const pick = (keys: string[]) => {
      for (const k of keys) {
        const match = Object.keys(raw).find((rk) => rk.toLowerCase().trim() === k.toLowerCase());
        if (match && raw[match] !== undefined && String(raw[match]).trim() !== '') return String(raw[match]).trim();
      }
      return '';
    };
    const rowTitle = pick(['title', 'asset', 'filename', 'description', 'name']);
    const revStr = pick(['revenue', 'royalty', 'earnings', 'commission', 'amount']);
    const rev = Number(revStr.replace(/[^0-9.-]/g, ''));
    if (!rowTitle && !Number.isFinite(rev)) return null;

    const rawMp = pick(['marketplace', 'platform', 'agency']).toLowerCase();
    const mp: MarketplaceName = rawMp.includes('shutter')
      ? 'Shutterstock'
      : rawMp.includes('free')
        ? 'Freepik'
        : rawMp.includes('vect')
          ? 'Vecteezy'
          : 'Adobe Stock';

    const rawType = pick(['type', 'assettype', 'asset type', 'media']).toLowerCase();
    const at: AssetType = rawType.includes('vec') || rawType.includes('eps') ? 'vector' : rawType.includes('ill') ? 'illustration' : 'image';

    return {
      id: `sale-imp-${Date.now()}-${idx}`,
      date: pick(['date', 'sale date', 'month']) || getTodayISO(),
      marketplace: mp,
      assetType: at,
      title: rowTitle || `Asset ${idx + 1}`,
      category: pick(['category', 'niche']) || 'Uncategorized',
      eventName: pick(['event', 'season']) || undefined,
      keywords: pick(['keywords', 'tags']).split(/[,;]/).map((x) => x.trim()).filter(Boolean),
      downloads: Math.max(0, Number(pick(['downloads', 'sales', 'qty']).replace(/[^0-9]/g, '')) || 1),
      revenue: Number.isFinite(rev) ? Math.max(0, rev) : 0,
      status: pick(['status']).toLowerCase().includes('reject') ? 'Rejected' : 'Sold',
    };
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      onNotify('File exceeds 5MB limit.', 'error');
      return;
    }

    try {
      let rawRows: Record<string, unknown>[] = [];
      if (file.name.toLowerCase().endsWith('.csv')) {
        const text = await file.text();
        const parsed = Papa.parse<Record<string, unknown>>(text, { header: true, skipEmptyLines: true });
        rawRows = parsed.data;
      } else if (file.name.toLowerCase().endsWith('.xlsx') || file.name.toLowerCase().endsWith('.xls')) {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
      } else {
        onNotify('Unsupported format. Upload a .csv or .xlsx sales report.', 'error');
        return;
      }

      const valid = rawRows.map((r, i) => normalizeRow(r, i)).filter((x): x is SalesRecord => x !== null);
      if (valid.length === 0) {
        onNotify('No valid rows found. Include columns like Title, Marketplace, Revenue, Downloads.', 'error');
        return;
      }
      onImportSales(valid);
      onNotify(`Imported ${valid.length} sales records from ${file.name}.`, 'success');
    } catch {
      onNotify('Failed to parse sales report file.', 'error');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const analytics = useMemo(() => {
    const sold = sales.filter((s) => s.status === 'Sold');
    const rejected = sales.filter((s) => s.status === 'Rejected');
    const totalRevenue = sold.reduce((s, r) => s + r.revenue, 0);
    const totalDownloads = sold.reduce((s, r) => s + r.downloads, 0);

    const byMap = (fn: (r: SalesRecord) => string) => {
      const m = new Map<string, { name: string; revenue: number; downloads: number }>();
      for (const r of sold) {
        const key = fn(r);
        const prev = m.get(key) || { name: key, revenue: 0, downloads: 0 };
        prev.revenue = Number((prev.revenue + r.revenue).toFixed(2));
        prev.downloads += r.downloads;
        m.set(key, prev);
      }
      return Array.from(m.values()).sort((a, b) => b.revenue - a.revenue);
    };

    const kwCounts = new Map<string, number>();
    for (const r of sold) {
      for (const kw of r.keywords) {
        const key = kw.toLowerCase();
        kwCounts.set(key, (kwCounts.get(key) || 0) + r.revenue);
      }
    }

    return {
      totalRevenue,
      totalDownloads,
      rejectedCount: rejected.length,
      byMarketplace: byMap((r) => r.marketplace),
      byAssetType: byMap((r) => r.assetType),
      byMonth: byMap((r) => r.date.slice(0, 7)).sort((a, b) => a.name.localeCompare(b.name)),
      byCategory: byMap((r) => r.category).slice(0, 6),
      topKeywords: Array.from(kwCounts.entries())
        .map(([keyword, rev]) => ({ keyword, revenue: Number(rev.toFixed(2)) }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 8),
    };
  }, [sales]);

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    onAddSale({
      id: `sale-man-${Date.now()}`,
      date: getTodayISO(),
      marketplace,
      assetType,
      title: title.trim(),
      category: category.trim() || 'Uncategorized',
      keywords: title.trim().toLowerCase().split(/\s+/).slice(0, 4),
      downloads: Math.max(1, Number(downloads) || 1),
      revenue: Math.max(0, Number(revenue) || 0),
      status: 'Sold',
    });
    setTitle('');
    onNotify('Added manual sales entry.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="text-xs font-medium text-blue-600">
            Personal Contributor Analytics {isDemoOnly ? '· Currently Viewing Sample Demo Data' : ''}
          </div>
          <h1 className="text-2xl font-bold text-slate-900">My Sales Analytics</h1>
          <p className="text-sm text-slate-600">Import CSV/XLSX marketplace reports or log real sales to guide future opportunity scoring.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" onChange={handleFileUpload} className="hidden" />
          <button type="button" onClick={() => fileRef.current?.click()} className="px-4 py-2 text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg inline-flex items-center gap-1.5">
            <Upload className="w-4 h-4" /> Import CSV / XLSX
          </button>
          {sales.length > 0 && (
            <button type="button" onClick={() => exportToCSV(sales as unknown as Record<string, unknown>[], 'my-sales-analytics.csv')} className="px-3 py-2 text-sm bg-slate-100 border border-slate-300 rounded-lg text-slate-800 inline-flex items-center gap-1.5">
              <Download className="w-4 h-4" /> Export
            </button>
          )}
          {sales.length === 0 ? (
            <button type="button" onClick={onLoadSampleSales} className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-blue-700">
              Load Sample Demo Preview
            </button>
          ) : (
            <button type="button" onClick={onClearSales} className="px-3 py-2 text-xs bg-rose-50 border border-rose-200 rounded-lg text-rose-700">
              Clear Data
            </button>
          )}
        </div>
      </div>

      {/* Manual Sales Entry */}
      <form onSubmit={handleManualAdd} className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
        <div className="md:col-span-2">
          <label className="block text-xs text-slate-600 mb-1">Asset Title</label>
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Dark Slate Pour-Over Coffee" className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900" />
        </div>
        <div>
          <label className="block text-xs text-slate-600 mb-1">Marketplace</label>
          <select value={marketplace} onChange={(e) => setMarketplace(e.target.value as MarketplaceName)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-2 text-xs text-slate-900">
            <option value="Adobe Stock">Adobe Stock</option>
            <option value="Shutterstock">Shutterstock</option>
            <option value="Freepik">Freepik</option>
            <option value="Vecteezy">Vecteezy</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-slate-600 mb-1">Type</label>
          <select value={assetType} onChange={(e) => setAssetType(e.target.value as AssetType)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-2 text-xs text-slate-900">
            <option value="image">Image</option>
            <option value="vector">Vector</option>
            <option value="illustration">Illustration</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs text-slate-600 mb-1">Downloads</label>
            <input type="number" min={0} value={downloads} onChange={(e) => setDownloads(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-2 text-xs text-slate-900 font-mono" />
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">Rev ($)</label>
            <input type="number" step="0.01" min={0} value={revenue} onChange={(e) => setRevenue(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-2 text-xs text-slate-900 font-mono" />
          </div>
        </div>
        <button type="submit" className="py-2 text-xs font-semibold bg-slate-100 hover:bg-blue-50 border border-slate-300 text-blue-700 rounded-lg">
          Log Sale
        </button>
      </form>

      {sales.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <FileSpreadsheet className="w-10 h-10 text-slate-500 mx-auto" />
          <h2 className="text-lg font-semibold text-slate-900">No sales reports uploaded yet</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Upload your real Adobe Stock, Shutterstock, Freepik, or Vecteezy CSV/XLSX earnings report to visualize category performance and feed personal history into Opportunity Scores.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-600">Total Revenue</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">${analytics.totalRevenue.toFixed(2)}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-600">Total Downloads</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">{analytics.totalDownloads}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-600">Avg. Per Download</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-blue-700">
                ${analytics.totalDownloads > 0 ? (analytics.totalRevenue / analytics.totalDownloads).toFixed(2) : '0.00'}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-600">Rejected Assets</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-rose-600">{analytics.rejectedCount}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Revenue by Marketplace</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.byMarketplace}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#475569', fontSize: 11 }} />
                    <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#cbd5e1', color: '#0f172a' }} />
                    <Bar dataKey="revenue" radius={[4, 4, 0, 0]}>
                      {analytics.byMarketplace.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Revenue by Asset Type</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.byAssetType}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#475569', fontSize: 11 }} />
                    <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#cbd5e1', color: '#0f172a' }} />
                    <Bar dataKey="revenue" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Monthly Revenue Trend</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={analytics.byMonth}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#475569', fontSize: 11 }} />
                    <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#cbd5e1', color: '#0f172a' }} />
                    <Legend />
                    <Line type="monotone" dataKey="revenue" stroke="#10b981" strokeWidth={2.5} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Best Performing Categories</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.byCategory} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" tick={{ fill: '#475569', fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" width={125} tick={{ fill: '#475569', fontSize: 10 }} />
                    <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#cbd5e1', color: '#0f172a' }} />
                    <Bar dataKey="revenue" fill="#8b5cf6" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {analytics.topKeywords.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Best Performing Keywords (Historical)</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {analytics.topKeywords.map((k) => (
                  <div key={k.keyword} className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex justify-between items-center">
                    <span className="font-mono text-slate-800 truncate">{k.keyword}</span>
                    <span className="font-mono text-emerald-700 ml-2">${k.revenue.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ============================================================
// 4. REPORTS & EXPORTS (CSV, XLSX, PDF)
// ============================================================
export function ReportsView({
  events,
  designs,
  tasks,
  keywords,
  production,
  sales,
  onNotify,
}: {
  events: MicrostockEvent[];
  designs: DesignOpportunity[];
  tasks: DailyTask[];
  keywords: KeywordRecord[];
  production: ProductionRecord[];
  sales: SalesRecord[];
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}) {
  const reports = [
    {
      title: 'Upcoming Event Intelligence Report',
      desc: `${events.length} events with calculated 45-day production signals & opportunities.`,
      csv: () => exportToCSV(events.map((e) => ({ Name: e.name, Date: e.date, Category: e.category, Score: e.opportunityScore, Countries: e.countries.join('; ') })), 'events-report.csv'),
      xlsx: () => exportToXLSX(events.map((e) => ({ Name: e.name, Date: e.date, Category: e.category, Score: e.opportunityScore, Countries: e.countries.join('; ') })), 'Events', 'events-report.xlsx'),
      pdf: () => exportToPDF('Upcoming Events Report', 'Global Microstock Event Intelligence', ['Event', 'Date', 'Category', 'Score', 'Verification'], events.map((e) => [e.name, e.date, e.category, e.opportunityScore, e.verificationStatus]), 'events-report.pdf'),
    },
    {
      title: 'Daily Design Plan Export',
      desc: `${tasks.length} queued tasks across Image, Vector, and Illustration.`,
      csv: () => exportToCSV(tasks.map((t) => ({ Type: t.assetType, Title: t.title, Event: t.eventName, Marketplace: t.marketplace, Status: t.status, Score: t.opportunityScore })), 'daily-plan.csv'),
      xlsx: () => exportToXLSX(tasks.map((t) => ({ Type: t.assetType, Title: t.title, Event: t.eventName, Marketplace: t.marketplace, Status: t.status, Score: t.opportunityScore })), 'Daily Plan', 'daily-plan.xlsx'),
      pdf: () => exportToPDF('Daily Design Plan', 'Execution Schedule by Asset Type', ['Type', 'Title', 'Event', 'Marketplace', 'Status', 'Score'], tasks.map((t) => [t.assetType, t.title, t.eventName, t.marketplace, t.status, t.opportunityScore]), 'daily-plan.pdf'),
    },
    {
      title: 'Image, Vector & Illustration Market Report',
      desc: `${designs.length} policy-compliant opportunities with weighted scoring.`,
      csv: () => exportToCSV(designs.map((d) => ({ Type: d.assetType, Title: d.title, Category: d.category, Event: d.eventName, Score: d.opportunityScore, Confidence: d.confidence })), 'market-opportunities.csv'),
      xlsx: () => exportToXLSX(designs.map((d) => ({ Type: d.assetType, Title: d.title, Category: d.category, Event: d.eventName, Score: d.opportunityScore, Confidence: d.confidence })), 'Opportunities', 'market-opportunities.xlsx'),
      pdf: () => exportToPDF('Market Opportunities', 'Image, Vector & Illustration Research', ['Type', 'Title', 'Category', 'Event', 'Score', 'Confidence'], designs.map((d) => [d.assetType, d.title, d.category, d.eventName, d.opportunityScore, d.confidence]), 'market-opportunities.pdf'),
    },
    {
      title: 'Buyer Keyword Research Report',
      desc: `${keywords.length} filtered buyer keywords across marketplaces.`,
      csv: () => exportToCSV(keywords.map((k) => ({ Phrase: k.phrase, Type: k.assetType, Group: k.group, Intent: k.searchIntent, Relevance: k.relevanceScore, Source: k.source })), 'buyer-keywords.csv'),
      xlsx: () => exportToXLSX(keywords.map((k) => ({ Phrase: k.phrase, Type: k.assetType, Group: k.group, Intent: k.searchIntent, Relevance: k.relevanceScore, Source: k.source })), 'Keywords', 'buyer-keywords.xlsx'),
      pdf: () => exportToPDF('Buyer Keyword Report', 'Filtered Microstock SEO Keywords', ['Phrase', 'Type', 'Group', 'Intent', 'Rel.', 'Source'], keywords.map((k) => [k.phrase, k.assetType, k.group, k.searchIntent, k.relevanceScore, k.source]), 'buyer-keywords.pdf'),
    },
    {
      title: 'Production Completion & Sales Summary',
      desc: `${production.length} production records · ${sales.length} sales entries.`,
      csv: () => exportToCSV(production.map((p) => ({ Title: p.title, Type: p.assetType, Event: p.eventName, Marketplace: p.marketplace, Status: p.status, Created: p.creationDate })), 'production-report.csv'),
      xlsx: () => exportToXLSX(production.map((p) => ({ Title: p.title, Type: p.assetType, Event: p.eventName, Marketplace: p.marketplace, Status: p.status, Created: p.creationDate })), 'Production', 'production-report.xlsx'),
      pdf: () => exportToPDF('Production Progress Report', 'Asset Lifecycle Summary', ['Title', 'Type', 'Event', 'Marketplace', 'Status', 'Created'], production.map((p) => [p.title, p.assetType, p.eventName, p.marketplace, p.status, p.creationDate]), 'production-report.pdf'),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <div className="text-xs font-medium text-blue-600">Multi-Format Export Center</div>
        <h1 className="text-2xl font-bold text-slate-900">Reports & Analytics</h1>
        <p className="text-sm text-slate-600">Download real spreadsheet and PDF reports generated directly from your workspace data.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {reports.map((r) => (
          <article key={r.title} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">{r.title}</h3>
              <p className="text-xs text-slate-600 mt-1">{r.desc}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => { r.csv(); onNotify(`Exported ${r.title} (CSV).`, 'success'); }} className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-blue-50 border border-slate-300 rounded-lg text-slate-800 inline-flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button type="button" onClick={() => { r.xlsx(); onNotify(`Exported ${r.title} (XLSX).`, 'success'); }} className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-blue-50 border border-slate-300 rounded-lg text-emerald-700 inline-flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5" /> XLSX
              </button>
              <button type="button" onClick={() => { r.pdf(); onNotify(`Exported ${r.title} (PDF).`, 'success'); }} className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-blue-50 border border-slate-300 rounded-lg text-blue-700 inline-flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" /> PDF
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// 5. NOTIFICATIONS
// ============================================================
export function NotificationsView({
  notifications,
  onMarkAllRead,
  onMarkRead,
  onNavigate,
}: {
  notifications: AppNotification[];
  onMarkAllRead: () => void;
  onMarkRead: (id: string) => void;
  onNavigate: (section: NavSectionId) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between border-b border-slate-200 pb-5">
        <div>
          <div className="text-xs font-medium text-blue-600">Smart Production & Research Alerts</div>
          <h1 className="text-2xl font-bold text-slate-900">Notifications</h1>
        </div>
        <button type="button" onClick={onMarkAllRead} className="px-3 py-2 text-xs font-medium bg-slate-100 border border-slate-300 rounded-lg text-slate-800">
          Mark All Read
        </button>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        {notifications.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-600">No active alerts.</div>
        ) : (
          notifications.map((n) => (
            <div key={n.id} className={`p-4 flex items-start justify-between gap-4 ${n.read ? 'opacity-65' : ''}`}>
              <div className="flex gap-3">
                <Bell className={`w-4 h-4 mt-0.5 shrink-0 ${n.severity === 'critical' ? 'text-rose-600' : n.severity === 'warning' ? 'text-amber-700' : n.severity === 'success' ? 'text-emerald-700' : 'text-blue-600'}`} />
                <div>
                  <div className="text-sm font-semibold text-slate-900">{n.title}</div>
                  <p className="text-xs text-slate-700 mt-0.5">{n.message}</p>
                  <div className="text-[11px] text-slate-500 mt-1">{n.createdAt}</div>
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                {n.targetSection && (
                  <button type="button" onClick={() => { onMarkRead(n.id); onNavigate(n.targetSection!); }} className="px-2.5 py-1 text-xs bg-blue-50 text-blue-700 rounded">
                    Open
                  </button>
                )}
                {!n.read && (
                  <button type="button" onClick={() => onMarkRead(n.id)} className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900">
                    Dismiss
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ============================================================
// 6. RESEARCH SOURCES MANAGEMENT
// ============================================================
export function ResearchSourcesView({
  sources,
  onAddSource,
  onDeleteSource,
  onNotify,
}: {
  sources: ResearchSource[];
  onAddSource: (s: ResearchSource) => void;
  onDeleteSource: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [notes, setNotes] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      onNotify('Enter a valid http:// or https:// URL.', 'error');
      return;
    }
    const today = getTodayISO();
    onAddSource({
      id: `src-${Date.now()}`,
      name: name.trim(),
      category: 'User Upload',
      url: url.trim(),
      verificationStatus: 'User Provided',
      evidenceType: 'User Uploaded Research',
      lastChecked: today,
      nextReviewDate: today,
      confidence: 'Medium',
      notes: notes.trim() || 'Custom user reference source.',
    });
    setName('');
    setUrl('');
    setNotes('');
    onNotify('Added custom research source.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <div className="text-xs font-medium text-blue-600">Source Provenance & Verification Status</div>
        <h1 className="text-2xl font-bold text-slate-900">Research Sources</h1>
        <p className="text-sm text-slate-600">Transparent ledger distinguishing active public calendars from unavailable private APIs.</p>
      </div>

      <form onSubmit={handleAdd} className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
        <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Source name" className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900" />
        <input required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900" />
        <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900" />
        <button type="submit" className="py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg">Add Source</button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sources.map((s) => (
          <article key={s.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className={`text-xs font-medium ${s.verificationStatus === 'Live API Unavailable' ? 'text-amber-700' : 'text-emerald-700'}`}>
                  {s.verificationStatus} · {s.category}
                </div>
                <h3 className="text-sm font-semibold text-slate-900 mt-0.5">{s.name}</h3>
              </div>
              <button type="button" onClick={() => onDeleteSource(s.id)} className="text-slate-500 hover:text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
            <p className="text-xs text-slate-600">{s.notes}</p>
            <div className="text-[11px] font-mono text-slate-500 flex items-center justify-between pt-2 border-t border-slate-200">
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline truncate max-w-[260px]">{s.url}</a>
              <span>Checked {s.lastChecked}</span>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// 7. API SETTINGS (Server-Side Managed — ZERO Raw Key Input Fields!)
// ============================================================
interface GeminiStatusResponse {
  configured: boolean;
  availableModels: Array<{ id: string; label: string; description: string }>;
  usage: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    lastLatencyMs: number;
    lastModel: string;
    lastError: string | null;
    logs: Array<{ id: string; timestamp: string; endpoint: string; model: string; durationMs: number; status: string; message: string }>;
  };
}

export function APISettingsView({
  preferences,
  onUpdatePreferences,
  onNotify,
}: {
  preferences: UserPreferences;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}) {
  const [status, setStatus] = useState<GeminiStatusResponse | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const loadStatus = async () => {
    try {
      const res = await fetch('/api/gemini/status');
      const json = await res.json();
      setStatus(json);
    } catch {
      // handled silently
    }
  };

  useEffect(() => {
    void loadStatus();
  }, []);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/gemini/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: preferences.selectedGeminiModel }),
      });
      const json = await res.json();
      if (json.connected) {
        setTestResult({ ok: true, msg: `Connected to ${json.model} in ${json.durationMs}ms.` });
        onNotify(`Gemini connection verified (${json.model}).`, 'success');
      } else {
        setTestResult({ ok: false, msg: json.error || 'Connection failed.' });
        onNotify(json.error || 'Connection test failed.', 'error');
      }
      await loadStatus();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Request failed.';
      setTestResult({ ok: false, msg });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#2a2019] pb-5">
        <div className="text-xs font-extrabold text-orange-400 tracking-wider">Server-Side AI Configuration</div>
        <h1 className="text-2xl font-extrabold text-stone-50 mt-0.5">API Settings</h1>
        <p className="text-xs font-semibold text-stone-400 mt-1">Manage model selection, verify live Gemini connectivity, and review session usage logs. Your API key is managed securely in <strong className="text-orange-300">Settings &gt; Secrets</strong>.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#15110e] border border-[#2c221b] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-orange-400" />
              <h2 className="text-base font-extrabold text-stone-50">Gemini Connection Status</h2>
            </div>
            <span className={`text-xs font-extrabold ${status?.configured ? 'text-emerald-400' : 'text-orange-400'}`}>
              {status?.configured ? 'Key Configured (Server)' : 'Not Configured'}
            </span>
          </div>
          <p className="text-xs text-stone-300 leading-relaxed">
            All Gemini requests run through protected backend endpoints using the Interactions API. Configure or rotate <code className="font-mono text-orange-300">GEMINI_API_KEY</code> via the AI Studio <strong className="text-stone-100">Settings &gt; Secrets</strong> panel.
          </p>

          <div>
            <label className="block text-xs font-bold text-stone-400 mb-1.5">Active Gemini Model</label>
            <select
              value={preferences.selectedGeminiModel}
              onChange={(e) => onUpdatePreferences({ selectedGeminiModel: e.target.value as UserPreferences['selectedGeminiModel'] })}
              className="w-full bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl px-3 py-2.5 text-xs font-bold text-stone-100 outline-none"
            >
              <option value="gemini-helium">Gemini Helium (Balanced Reasoning & Research)</option>
              <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite (Fast Keywords & SEO)</option>
            </select>
          </div>

          <div className="flex items-center gap-3">
            <button type="button" onClick={handleTest} disabled={testing} className="px-4 py-2 text-xs font-extrabold bg-orange-500 hover:bg-orange-400 text-stone-950 rounded-xl inline-flex items-center gap-2 disabled:opacity-60">
              <RefreshCw className={`w-4 h-4 ${testing ? 'animate-spin' : ''}`} />
              {testing ? 'Testing...' : 'Test Connection'}
            </button>
            <button type="button" onClick={loadStatus} className="px-3.5 py-2 text-xs font-bold text-stone-200 bg-[#211914] hover:bg-[#2e231b] border border-[#3a2c22] rounded-xl">Refresh Stats</button>
          </div>

          {testResult && (
            <div className={`text-xs font-bold rounded-xl p-3 border ${testResult.ok ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300' : 'bg-rose-500/15 border-rose-500/35 text-rose-300'}`}>
              {testResult.msg}
            </div>
          )}
        </div>

        <div className="bg-[#15110e] border border-[#2c221b] rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-extrabold text-stone-50">Session Usage Metrics</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="bg-[#100c0a] border border-[#2a2019] rounded-xl p-3.5">
              <div className="text-stone-400 font-bold text-[10px]">Total Requests</div>
              <div className="text-2xl font-extrabold font-mono text-white mt-1 tabular-nums">{status?.usage.totalRequests ?? 0}</div>
            </div>
            <div className="bg-[#100c0a] border border-[#2a2019] rounded-xl p-3.5">
              <div className="text-stone-400 font-bold text-[10px]">Successful</div>
              <div className="text-2xl font-extrabold font-mono text-emerald-400 mt-1 tabular-nums">{status?.usage.successfulRequests ?? 0}</div>
            </div>
            <div className="bg-[#100c0a] border border-[#2a2019] rounded-xl p-3.5">
              <div className="text-stone-400 font-bold text-[10px]">Failed</div>
              <div className="text-2xl font-extrabold font-mono text-rose-400 mt-1 tabular-nums">{status?.usage.failedRequests ?? 0}</div>
            </div>
            <div className="bg-[#100c0a] border border-[#2a2019] rounded-xl p-3.5">
              <div className="text-stone-400 font-bold text-[10px]">Last Latency</div>
              <div className="text-2xl font-extrabold font-mono text-orange-400 mt-1 tabular-nums">{status?.usage.lastLatencyMs ?? 0}ms</div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-[#15110e] border border-[#2c221b] rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#2a2019] bg-[#1a1410] text-sm font-extrabold text-stone-100">Recent Request Logs</div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#120e0b] border-b border-[#2a2019] text-stone-400 text-[10px] font-extrabold">
                <th className="py-2.5 px-4">Endpoint</th>
                <th className="py-2.5 px-3">Model</th>
                <th className="py-2.5 px-3 text-right">Latency</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-4">Message</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#241b15]">
              {(status?.usage.logs ?? []).length === 0 ? (
                <tr><td colSpan={5} className="py-6 text-center text-stone-500 font-semibold">No AI requests logged in this server session yet.</td></tr>
              ) : (
                status!.usage.logs.map((l) => (
                  <tr key={l.id} className="hover:bg-orange-500/[0.05]">
                    <td className="py-2.5 px-4 font-mono text-stone-200">{l.endpoint}</td>
                    <td className="py-2.5 px-3 font-mono text-stone-400">{l.model}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-300">{l.durationMs}ms</td>
                    <td className={`py-2.5 px-3 font-extrabold ${l.status === 'success' ? 'text-emerald-400' : 'text-rose-400'}`}>{l.status}</td>
                    <td className="py-2.5 px-4 text-stone-400 truncate max-w-xs">{l.message}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// 8. APPLICATION SETTINGS & BACKUP
// ============================================================
export function AppSettingsView({
  preferences,
  auditLog,
  onUpdatePreferences,
  onExportBackup,
  onSyncCloud,
  cloudStatus,
}: {
  preferences: UserPreferences;
  auditLog: ContentAuditEntry[];
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onExportBackup: () => void;
  onSyncCloud: () => void;
  cloudStatus: string;
}) {
  return (
    <div className="space-y-6">
      <div className="border-b border-[#2a2019] pb-5">
        <div className="text-xs font-extrabold text-orange-400 tracking-wider">Workspace Preferences & Data Management</div>
        <h1 className="text-2xl font-extrabold text-stone-50 mt-0.5">Application Settings</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#15110e] border border-[#2c221b] rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-extrabold text-stone-50">Scheduling & Daily Capacity</h2>
          <div className="grid grid-cols-2 gap-4">
            <label className="text-xs font-bold text-stone-400">
              Default Lead Time (Days)
              <input
                type="number"
                min={7}
                max={180}
                value={preferences.defaultLeadTimeDays}
                onChange={(e) => onUpdatePreferences({ defaultLeadTimeDays: Math.min(180, Math.max(7, Number(e.target.value) || 45)) })}
                className="mt-1.5 w-full bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl px-3 py-2 text-sm text-stone-100 font-mono outline-none"
              />
            </label>
            <label className="text-xs font-bold text-stone-400">
              Timezone
              <input
                value={preferences.timezone}
                onChange={(e) => onUpdatePreferences({ timezone: e.target.value })}
                className="mt-1.5 w-full bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl px-3 py-2 text-sm text-stone-100 outline-none"
              />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="text-xs font-bold text-stone-400">
              Daily Images
              <input
                type="number"
                min={0}
                max={20}
                value={preferences.dailyCapacity.image}
                onChange={(e) => onUpdatePreferences({ dailyCapacity: { ...preferences.dailyCapacity, image: Number(e.target.value) || 0 } })}
                className="mt-1.5 w-full bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl px-2.5 py-2 text-sm text-stone-100 font-mono outline-none"
              />
            </label>
            <label className="text-xs font-bold text-stone-400">
              Daily Vectors
              <input
                type="number"
                min={0}
                max={20}
                value={preferences.dailyCapacity.vector}
                onChange={(e) => onUpdatePreferences({ dailyCapacity: { ...preferences.dailyCapacity, vector: Number(e.target.value) || 0 } })}
                className="mt-1.5 w-full bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl px-2.5 py-2 text-sm text-stone-100 font-mono outline-none"
              />
            </label>
            <label className="text-xs font-bold text-stone-400">
              Daily Illust.
              <input
                type="number"
                min={0}
                max={20}
                value={preferences.dailyCapacity.illustration}
                onChange={(e) => onUpdatePreferences({ dailyCapacity: { ...preferences.dailyCapacity, illustration: Number(e.target.value) || 0 } })}
                className="mt-1.5 w-full bg-[#0e0b09] border border-[#352920] focus:border-orange-500 rounded-xl px-2.5 py-2 text-sm text-stone-100 font-mono outline-none"
              />
            </label>
          </div>
        </div>

        <div className="bg-[#15110e] border border-[#2c221b] rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-extrabold text-stone-50">Cloud Sync & Database Backup</h2>
          <p className="text-xs text-stone-400 font-semibold">
            Status: <span className="text-orange-300 font-bold">{cloudStatus}</span>
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={onSyncCloud} className="px-4 py-2 text-xs font-extrabold bg-orange-500 hover:bg-orange-400 text-stone-950 rounded-xl">
              Sync Workspace to Cloud
            </button>
            <button type="button" onClick={onExportBackup} className="px-4 py-2 text-xs font-bold bg-[#211914] hover:bg-[#2e231b] border border-[#3a2c22] text-stone-100 rounded-xl inline-flex items-center gap-1.5">
              <Download className="w-4 h-4 text-orange-400" /> Export JSON Backup
            </button>
          </div>
          <div className="pt-3 border-t border-[#2a2019] flex items-center gap-2 text-xs font-bold text-emerald-400">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Global Exclusion Policy Locked: Zero Humans, Animals, Idols, or Statues.</span>
          </div>
        </div>
      </div>

      {/* Content Audit Log */}
      <div className="bg-[#15110e] border border-[#2c221b] rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-stone-50">Content Exclusion Audit Log</h2>
          <span className="text-xs font-mono font-bold text-stone-400">{auditLog.length} filtered entries</span>
        </div>
        {auditLog.length === 0 ? (
          <p className="text-xs text-stone-300 font-semibold flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> All workspace records pass the permanent zero human / animal / idol restriction.</p>
        ) : (
          <div className="divide-y divide-[#241b15] text-xs">
            {auditLog.slice(0, 12).map((entry) => (
              <div key={entry.id} className="py-2 flex justify-between gap-4">
                <div className="text-stone-300">
                  <span className="text-orange-400 font-bold">{entry.module}</span>: rejected &quot;{entry.rejectedText}&quot; ({entry.matchedTerms.join(', ')})
                </div>
                <span className="font-mono text-stone-500 shrink-0">{entry.timestamp.slice(0, 10)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export { exportJSONBackup };
