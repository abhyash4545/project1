import React, { useEffect, useState } from 'react';
import { Plus, TrendingDown } from 'lucide-react';
import { AnimatedCounter } from '../components/AnimatedCounter';
import { getDefaultDueDate, PILOT_DISTRICT_BLOCKS } from '../data/mpDistricts';
import { apiFetch, ApiError } from '../lib/api';
import type { InterventionRecord, RootCauseCluster, SessionUser } from '../types';

interface InterventionsPageProps {
  selectedDistrict: string;
  user: SessionUser | null;
  onRequireAuth: () => void;
  onDataMutated: () => void;
}

export const InterventionsPage: React.FC<InterventionsPageProps> = ({
  selectedDistrict,
  user,
  onRequireAuth,
  onDataMutated,
}) => {
  const [interventions, setInterventions] = useState<InterventionRecord[]>([]);
  const [clusters, setClusters] = useState<RootCauseCluster[]>([]);
  const [summary, setSummary] = useState({ total: 0, closed: 0, closureRatePct: 0 });
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [clusterId, setClusterId] = useState('');
  const [district, setDistrict] = useState('Sehore');
  const [block, setBlock] = useState('Nasrullaganj');
  const [title, setTitle] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [dueDate, setDueDate] = useState(() => getDefaultDueDate(14));
  const [actionPlan, setActionPlan] = useState('');
  const [creating, setCreating] = useState(false);

  const canWrite = Boolean(user && user.id !== 'DEMO-GUEST');

  const loadClusters = async () => {
    try {
      const clRes = await apiFetch<{ clusters: RootCauseCluster[] }>('/clusters');
      setClusters(clRes.clusters);
      if (!clusterId && clRes.clusters.length > 0) {
        setClusterId(clRes.clusters[0].id);
      }
    } catch {
      // Cluster dropdown failure surfaces when loading interventions or creating one
    }
  };

  const loadInterventions = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (selectedDistrict !== 'ALL') params.set('district', selectedDistrict);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);

      const intRes = await apiFetch<{
        interventions: InterventionRecord[];
        summary: { total: number; closed: number; closureRatePct: number };
      }>(`/interventions?${params.toString()}`);

      setInterventions(intRes.interventions);
      setSummary(intRes.summary);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load preventive interventions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadClusters();
  }, []);

  useEffect(() => {
    void loadInterventions();
  }, [selectedDistrict, statusFilter]);

  const handleStatusChange = async (
    id: string,
    status: InterventionRecord['status'],
    currentRepeatRate: number,
  ) => {
    if (!canWrite) {
      onRequireAuth();
      return;
    }
    setBusyId(id);
    setError(null);
    try {
      await apiFetch(`/interventions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, currentRepeatRate }),
      });
      await loadInterventions();
      onDataMutated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update intervention.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) {
      onRequireAuth();
      return;
    }
    setCreating(true);
    setError(null);
    try {
      await apiFetch('/interventions', {
        method: 'POST',
        body: JSON.stringify({
          clusterId,
          title,
          actionPlan,
          district,
          block,
          ownerName,
          dueDate,
        }),
      });
      setShowCreate(false);
      setTitle('');
      setOwnerName('');
      setActionPlan('');
      await loadInterventions();
      onDataMutated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create preventive intervention.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="civic-surface flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Tracked Preventive Actions</div>
            <div className="mt-0.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              <AnimatedCounter target={summary.total} />
            </div>
          </div>
          <div className="h-8 w-px bg-slate-200 dark:bg-white/10 hidden sm:block" />
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Completed / Verified Closure Rate</div>
            <div className="mt-0.5 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              <AnimatedCounter target={summary.closureRatePct} decimals={summary.closureRatePct % 1 !== 0 ? 1 : 0} suffix="%" />{' '}
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                ({summary.closed}/{summary.total})
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#06110e] p-1" role="group" aria-label="Filter interventions by status">
            {(['ALL', 'planned', 'in_progress', 'completed', 'verified'] as const).map((st) => (
              <button
                key={st}
                type="button"
                aria-pressed={statusFilter === st}
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-[#1F7A4D] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {st === 'ALL' ? 'All' : st.replace('_', ' ')}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (!canWrite) onRequireAuth();
              else setShowCreate((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F7A4D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#19663F] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New Intervention</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-200" role="alert">
          {error}
        </div>
      )}

      {showCreate && (
        <form onSubmit={handleCreate} className="civic-surface rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Create Preventive Field Intervention</h2>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="int-cluster" className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Linked Root-Cause Cluster
              </label>
              <select
                id="int-cluster"
                value={clusterId}
                onChange={(e) => setClusterId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none"
              >
                {clusters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id} — {c.category}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="int-district" className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                District
              </label>
              <select
                id="int-district"
                value={district}
                onChange={(e) => {
                  setDistrict(e.target.value);
                  setBlock((PILOT_DISTRICT_BLOCKS[e.target.value] ?? [])[0] ?? '');
                }}
                className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
              >
                {Object.keys(PILOT_DISTRICT_BLOCKS).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="int-block" className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Block
              </label>
              <select
                id="int-block"
                value={block}
                onChange={(e) => setBlock(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
              >
                {(PILOT_DISTRICT_BLOCKS[district] ?? []).map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="int-title" className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Intervention Title
              </label>
              <input
                id="int-title"
                type="text"
                required
                minLength={5}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Lockable valve box installation on Basoda Feeder Line B"
                className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="int-due" className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Target Due Date
              </label>
              <input
                id="int-due"
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="int-owner" className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Responsible Role / Engineer
              </label>
              <input
                id="int-owner"
                type="text"
                required
                minLength={3}
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="e.g., Assistant Engineer (PHE Basoda)"
                className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="int-plan" className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Preventive SOP / Field Execution Steps
              </label>
              <input
                id="int-plan"
                type="text"
                required
                minLength={10}
                value={actionPlan}
                onChange={(e) => setActionPlan(e.target.value)}
                placeholder="Describe technical fix and post-fix verification step..."
                className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-[#1F7A4D] px-5 py-2 text-xs font-semibold text-white hover:bg-[#19663F] disabled:opacity-50"
            >
              {creating ? 'Creating...' : 'Save Preventive Intervention'}
            </button>
          </div>
        </form>
      )}

      <section className="civic-surface overflow-hidden rounded-2xl">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100 dark:bg-white/5" />
            ))}
          </div>
        ) : interventions.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-300">No preventive interventions match the selected filters.</p>
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className="mt-3 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500/50"
            >
              Show All Interventions
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] text-xs font-medium text-slate-600 dark:text-slate-300">
                  <th className="px-6 py-3">Intervention &amp; Action Plan</th>
                  <th className="px-4 py-3">Location &amp; Owner</th>
                  <th className="px-4 py-3 text-right">Baseline Repeat</th>
                  <th className="px-4 py-3 text-right">Current Repeat</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-6 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                {interventions.map((item) => {
                  const delta = Number((item.current_repeat_rate - item.baseline_repeat_rate).toFixed(1));
                  return (
                    <tr key={item.id} className="align-top transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.04]">
                      <td className="px-6 py-4 max-w-md">
                        <div className="font-mono text-xs text-emerald-700 dark:text-emerald-300 tabular-nums">
                          {item.id} · {item.cluster_id}
                        </div>
                        <div className="mt-0.5 font-medium text-slate-900 dark:text-white">{item.title}</div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{item.action_plan}</p>
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-600 dark:text-slate-300">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {item.district} / {item.block}
                        </div>
                        <div className="mt-0.5 text-slate-500 dark:text-slate-400">{item.owner_name}</div>
                      </td>
                      <td className="px-4 py-4 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                        {item.baseline_repeat_rate}%
                      </td>
                      <td className="px-4 py-4 text-right font-mono tabular-nums">
                        <span className="font-semibold text-slate-900 dark:text-white">{item.current_repeat_rate}%</span>
                        {delta < 0 && (
                          <div className="mt-0.5 inline-flex items-center justify-end gap-0.5 text-xs text-emerald-700 dark:text-emerald-300">
                            <TrendingDown className="h-3 w-3" aria-hidden="true" />
                            <span>{delta}%</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-4 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {item.due_date}
                      </td>
                      <td className="px-6 py-4">
                        <select
                          aria-label={`Update status for ${item.id}`}
                          disabled={busyId === item.id}
                          value={item.status}
                          onChange={(e) =>
                            void handleStatusChange(
                              item.id,
                              e.target.value as InterventionRecord['status'],
                              item.current_repeat_rate,
                            )
                          }
                          className="rounded-lg border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none"
                        >
                          <option value="planned">Planned</option>
                          <option value="in_progress">In Progress</option>
                          <option value="completed">Completed</option>
                          <option value="verified">Verified</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
