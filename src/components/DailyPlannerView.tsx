import { useMemo, useState } from 'react';
import { Copy, ExternalLink, Plus, RefreshCw, Trash2 } from 'lucide-react';
import {
  AssetType,
  DailyTask,
  DailyTaskStatus,
  MarketplaceName,
  UserPreferences,
} from '../types';
import { formatShortDate, getTodayISO } from '../utils/dateUtils';
import { checkContentCompliance } from '../utils/contentGuard';
import { ALL_MARKETPLACES, buildMarketplaceUrl } from '../utils/marketplaces';

interface DailyPlannerViewProps {
  tasks: DailyTask[];
  preferences: UserPreferences;
  onGenerateAutoPlan: () => void;
  onUpdateStatus: (taskId: string, status: DailyTaskStatus) => void;
  onDeleteTask: (taskId: string) => void;
  onAddCustomTask: (task: DailyTask) => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

const STATUS_OPTIONS: DailyTaskStatus[] = [
  'Not Started',
  'In Progress',
  'Completed',
  'Skipped',
  'Saved for Later',
];

export function DailyPlannerView({
  tasks,
  preferences,
  onGenerateAutoPlan,
  onUpdateStatus,
  onDeleteTask,
  onAddCustomTask,
  onNotify,
}: DailyPlannerViewProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [eventName, setEventName] = useState('Evergreen Commercial');
  const [assetType, setAssetType] = useState<AssetType>('image');
  const [marketplace, setMarketplace] = useState<MarketplaceName>('Adobe Stock');
  const [qty, setQty] = useState(2);

  const grouped = useMemo(
    () => ({
      image: tasks.filter((t) => t.assetType === 'image'),
      vector: tasks.filter((t) => t.assetType === 'vector'),
      illustration: tasks.filter((t) => t.assetType === 'illustration'),
    }),
    [tasks]
  );

  const completedCount = tasks.filter((t) => t.status === 'Completed').length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = checkContentCompliance(`${title} ${eventName}`);
    if (!check.compliant) {
      onNotify(check.reason || 'Task violates global content policy.', 'error');
      return;
    }
    const today = getTodayISO();
    onAddCustomTask({
      id: `task-custom-${Date.now()}`,
      date: today,
      assetType,
      eventName: eventName.trim() || 'Evergreen Commercial',
      title: title.trim(),
      reason: 'Manually scheduled production task.',
      suggestedQuantity: qty,
      keywords: [eventName.toLowerCase(), assetType],
      marketplace,
      opportunityScore: 76,
      confidence: 'Medium',
      priority: 'Medium',
      startDate: today,
      completionDeadline: today,
      status: 'Not Started',
    });
    setTitle('');
    setShowAdd(false);
    onNotify('ADDED CUSTOM TASK TO DAILY DESIGN PLANNER.', 'success');
  };

  const sections: Array<{ key: AssetType; heading: string; capacity: number; items: DailyTask[]; badge: string }> = [
    { key: 'image', heading: 'IMAGE PRODUCTION', capacity: preferences.dailyCapacity.image, items: grouped.image, badge: 'bg-blue-50 text-blue-700 border-blue-200' },
    { key: 'vector', heading: 'VECTOR PRODUCTION', capacity: preferences.dailyCapacity.vector, items: grouped.vector, badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    { key: 'illustration', heading: 'ILLUSTRATION PRODUCTION', capacity: preferences.dailyCapacity.illustration, items: grouped.illustration, badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <div className="text-xs font-bold text-blue-600">
            DAILY EXECUTION QUEUE · {completedCount}/{tasks.length} COMPLETED
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">DAILY DESIGN PLANNER</h1>
          <p className="text-xs font-medium text-slate-500">
            CLEAN TEXT-ONLY SCHEDULE USING YOUR {preferences.defaultLeadTimeDays}-DAY CALENDAR RULE.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={onGenerateAutoPlan}
            className="px-4 py-2 text-xs font-bold bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            REFRESH AUTO-PLAN
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="px-4 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl inline-flex items-center gap-1.5 shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            ADD TASK
          </button>
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-blue-200 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-6 gap-3 items-end shadow-xs"
        >
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold text-slate-500 mb-1">DESIGN TITLE</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="MINIMALIST EMERALD GLASS BOTTLE"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">EVENT / NICHE</label>
            <input
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">ASSET TYPE</label>
            <select
              value={assetType}
              onChange={(e) => setAssetType(e.target.value as AssetType)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
            >
              <option value="image">IMAGE</option>
              <option value="vector">VECTOR</option>
              <option value="illustration">ILLUSTRATION</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">MARKETPLACE</label>
            <select
              value={marketplace}
              onChange={(e) => setMarketplace(e.target.value as MarketplaceName)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
            >
              {ALL_MARKETPLACES.map((mp) => (
                <option key={mp} value={mp}>{mp.toUpperCase()}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              max={20}
              value={qty}
              onChange={(e) => setQty(Number(e.target.value))}
              className="w-16 bg-slate-50 border border-slate-200 rounded-xl px-2 py-2 text-xs font-bold text-slate-900 font-mono"
            />
            <button
              type="submit"
              className="flex-1 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl"
            >
              ADD
            </button>
          </div>
        </form>
      )}

      {sections.map((sec) => (
        <section key={sec.key} className="space-y-3">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <span className={`px-2.5 py-1 rounded-lg border text-xs font-extrabold ${sec.badge}`}>
              {sec.heading}
            </span>
            <span className="text-[11px] font-bold font-mono text-slate-500">
              {sec.items.length} QUEUED · CAPACITY {sec.capacity}/DAY
            </span>
          </div>

          {sec.items.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 text-xs font-semibold text-slate-500">
              NO {sec.key.toUpperCase()} TASKS QUEUED. CLICK <strong className="text-slate-900">REFRESH AUTO-PLAN</strong> TO POPULATE.
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {sec.items.map((task) => {
                const searchQuery = task.keywords[0] || task.title;
                return (
                  <article
                    key={task.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col gap-3 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] text-blue-600 font-bold truncate">
                          {task.eventName} · {task.priority}
                        </div>
                        <h3 className="text-sm font-extrabold text-slate-900 leading-snug mt-0.5">
                          {task.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 shrink-0"
                        title="Remove task"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p className="text-[11px] font-medium text-slate-600">{task.reason}</p>

                    <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono font-bold text-slate-700 truncate">
                        SEARCH: {task.keywords.slice(0, 4).join(', ')}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(task.keywords.join(', '));
                            onNotify('COPIED SEARCH KEYWORDS.', 'success');
                          }}
                          className="p-1 text-slate-500 hover:text-blue-600"
                          title="Copy keywords"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <a
                          href={buildMarketplaceUrl(task.marketplace, searchQuery)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-0.5 rounded bg-slate-900 hover:bg-blue-600 text-white text-[10px] font-bold inline-flex items-center gap-1 transition-colors"
                        >
                          MARKET <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                    </div>

                    <div className="mt-auto pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-600 font-bold font-mono tabular-nums">
                        QTY {task.suggestedQuantity} · {task.marketplace} · DUE {formatShortDate(task.completionDeadline)}
                      </span>
                      <select
                        value={task.status}
                        onChange={(e) => onUpdateStatus(task.id, e.target.value as DailyTaskStatus)}
                        className={`bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                          task.status === 'Completed'
                            ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                            : task.status === 'In Progress'
                              ? 'text-blue-700 bg-blue-50 border-blue-200'
                              : task.status === 'Skipped'
                                ? 'text-slate-400'
                                : 'text-slate-800'
                        }`}
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>{opt.toUpperCase()}</option>
                        ))}
                      </select>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
