import React, { useEffect, useState } from 'react';
import {
  Search,
  Sparkles,
  CheckCircle2,
  CheckCheck,
  Edit3,
  XCircle,
  Plus,
  ShieldAlert,
  MessageSquareText,
} from 'lucide-react';
import { getDefaultDueDate } from '../data/mpDistricts';
import { apiFetch, ApiError } from '../lib/api';
import type {
  GrievanceRecord,
  InterventionRecord,
  OfficerFeedback,
  RootCauseCluster,
  SessionUser,
} from '../types';

interface RootCausesPageProps {
  selectedDistrict: string;
  initialClusterId: string | null;
  user: SessionUser | null;
  onRequireAuth: () => void;
  onOpenAnalyzer: () => void;
  onDataMutated: () => void;
}

interface ClusterDetailPayload {
  cluster: RootCauseCluster;
  grievances: GrievanceRecord[];
  feedback: OfficerFeedback[];
  interventions: InterventionRecord[];
}

export const RootCausesPage: React.FC<RootCausesPageProps> = ({
  selectedDistrict,
  initialClusterId,
  user,
  onRequireAuth,
  onOpenAnalyzer,
  onDataMutated,
}) => {
  const [clusters, setClusters] = useState<RootCauseCluster[]>([]);
  const [activeId, setActiveId] = useState<string | null>(initialClusterId);
  const [detail, setDetail] = useState<ClusterDetailPayload | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [verdict, setVerdict] = useState<'accepted' | 'refined' | 'rejected'>('accepted');
  const [feedbackNotes, setFeedbackNotes] = useState('');
  const [submittingFb, setSubmittingFb] = useState(false);
  const [fbMessage, setFbMessage] = useState<string | null>(null);

  const [synthesizing, setSynthesizing] = useState(false);

  const [showNewInt, setShowNewInt] = useState(false);
  const [intTitle, setIntTitle] = useState('');
  const [intBlock, setIntBlock] = useState('');
  const [intOwner, setIntOwner] = useState('');
  const [intDueDate, setIntDueDate] = useState(() => getDefaultDueDate(14));
  const [intActionPlan, setIntActionPlan] = useState('');
  const [savingInt, setSavingInt] = useState(false);

  const canWrite = Boolean(user && user.id !== 'DEMO-GUEST');

  const loadClusters = async () => {
    setLoadingList(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (selectedDistrict !== 'ALL') params.set('district', selectedDistrict);
      if (severityFilter !== 'ALL') params.set('severity', severityFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      const res = await apiFetch<{ clusters: RootCauseCluster[] }>(`/clusters?${params.toString()}`);
      setClusters(res.clusters);
      if (res.clusters.length > 0) {
        const target =
          initialClusterId && res.clusters.some((c) => c.id === initialClusterId)
            ? initialClusterId
            : activeId && res.clusters.some((c) => c.id === activeId)
              ? activeId
              : res.clusters[0].id;
        setActiveId(target);
      } else {
        setActiveId(null);
        setDetail(null);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load root-cause clusters.');
    } finally {
      setLoadingList(false);
    }
  };

  const loadDetail = async (id: string) => {
    setLoadingDetail(true);
    try {
      const res = await apiFetch<ClusterDetailPayload>(`/clusters/${id}`);
      setDetail(res);
      setIntBlock(res.cluster.affected_blocks[0] ?? '');
      setIntTitle(`Preventive Fix: ${res.cluster.category} (${res.cluster.primary_district})`);
      setIntActionPlan(res.cluster.recommended_sop);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load cluster details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    void loadClusters();
  }, [selectedDistrict, severityFilter]);

  useEffect(() => {
    if (initialClusterId) {
      setActiveId(initialClusterId);
    }
  }, [initialClusterId]);

  useEffect(() => {
    if (activeId) {
      void loadDetail(activeId);
    }
  }, [activeId]);

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) {
      onRequireAuth();
      return;
    }
    if (!activeId) return;
    setSubmittingFb(true);
    setFbMessage(null);
    setError(null);

    try {
      await apiFetch(`/clusters/${activeId}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ verdict, notes: feedbackNotes }),
      });
      setFeedbackNotes('');
      setFbMessage(`Review recorded as "${verdict}".`);
      await Promise.all([loadDetail(activeId), loadClusters()]);
      onDataMutated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to submit officer feedback.');
    } finally {
      setSubmittingFb(false);
    }
  };

  const handleSynthesize = async () => {
    if (!canWrite) {
      onRequireAuth();
      return;
    }
    if (!activeId) return;
    setSynthesizing(true);
    setError(null);
    try {
      await apiFetch(`/nlp/synthesize-cluster/${activeId}`, { method: 'POST' });
      await Promise.all([loadDetail(activeId), loadClusters()]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Cluster synthesis failed.');
    } finally {
      setSynthesizing(false);
    }
  };

  const handleCreateIntervention = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) {
      onRequireAuth();
      return;
    }
    if (!detail) return;
    setSavingInt(true);
    setError(null);

    try {
      await apiFetch('/interventions', {
        method: 'POST',
        body: JSON.stringify({
          clusterId: detail.cluster.id,
          title: intTitle,
          actionPlan: intActionPlan,
          district: detail.cluster.primary_district,
          block: intBlock,
          ownerName: intOwner,
          dueDate: intDueDate,
        }),
      });
      setShowNewInt(false);
      setIntOwner('');
      await loadDetail(detail.cluster.id);
      onDataMutated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create intervention.');
    } finally {
      setSavingInt(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter & Search Bar */}
      <div className="civic-surface flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadClusters();
            }}
            className="relative flex-1 min-w-[220px] max-w-sm"
          >
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
            <input
              type="text"
              aria-label="Search root-cause clusters"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search root cause, Hindi keyword, or ID..."
              className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] py-1.5 pl-9 pr-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
            />
          </form>

          <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#06110e] p-1" role="group" aria-label="Filter clusters by severity">
            {(['ALL', 'critical', 'elevated', 'moderate'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                aria-pressed={severityFilter === sev}
                onClick={() => setSeverityFilter(sev)}
                className={`rounded-lg px-3 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                  severityFilter === sev
                    ? 'bg-[#1F7A4D] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {sev === 'ALL' ? 'All Severities' : sev}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!user) onRequireAuth();
            else onOpenAnalyzer();
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F7A4D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#19663F] whitespace-nowrap shrink-0"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Analyze New Grievance</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-200" role="alert">
          {error}
        </div>
      )}

      {/* WhatsApp-Desktop Inspired Master-Detail Thread Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Thread List */}
        <div className="civic-surface overflow-hidden rounded-2xl lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <MessageSquareText className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Root-Cause Threads</h2>
            </div>
            <span className="font-mono text-xs text-emerald-700 dark:text-emerald-300 tabular-nums">
              {clusters.length} found
            </span>
          </div>

          {loadingList ? (
            <div className="space-y-3 p-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-100 dark:bg-white/5" />
              ))}
            </div>
          ) : clusters.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-300">No root-cause clusters match your active filters.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSeverityFilter('ALL');
                }}
                className="mt-3 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500/50"
              >
                Clear Filters
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-white/10">
              {clusters.map((c) => {
                const selected = c.id === activeId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setActiveId(c.id);
                      setFbMessage(null);
                    }}
                    className={`w-full px-5 py-4 text-left transition-colors ${
                      selected
                        ? 'bg-emerald-500/10 dark:bg-emerald-500/15'
                        : 'hover:bg-slate-50 dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {c.id}
                      </span>
                      <span
                        className={`font-medium capitalize tabular-nums ${
                          c.severity === 'critical'
                            ? 'text-red-700 dark:text-red-300'
                            : c.severity === 'elevated'
                              ? 'text-amber-700 dark:text-[#E69F4C]'
                              : 'text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {c.severity} · {c.repeat_rate_pct}% repeat
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-semibold leading-snug text-slate-900 dark:text-white">
                      {c.title}
                    </div>
                    <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {c.primary_district} ({c.affected_blocks.join(', ')}) · {c.grievance_count} grievances · Review: {c.review_status}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Conversation & Evidence Panel */}
        <div className="civic-surface overflow-hidden rounded-2xl lg:col-span-7">
          {loadingDetail || !detail ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {loadingDetail ? 'Loading cluster evidence...' : 'Select a root-cause cluster to inspect evidence.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-white/10">
              {/* Thread Header & Explainable Bilingual Diagnosis */}
              <div className="p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-mono text-xs text-emerald-700 dark:text-emerald-300 tabular-nums">
                      {detail.cluster.id} · {detail.cluster.category} · {detail.cluster.primary_district}
                    </div>
                    <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
                      {detail.cluster.title}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSynthesize}
                      disabled={synthesizing}
                      className="rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 hover:text-slate-900 dark:hover:text-white disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {synthesizing ? 'Re-Synthesizing...' : 'Re-Synthesize Brief'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!canWrite) onRequireAuth();
                        else setShowNewInt((v) => !v);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#1F7A4D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#19663F] whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Create Intervention</span>
                    </button>
                  </div>
                </div>

                {showNewInt && (
                  <form
                    onSubmit={handleCreateIntervention}
                    className="rounded-xl border border-emerald-500/30 bg-slate-50 dark:bg-[#0b201b] p-4 space-y-3"
                  >
                    <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      New Preventive Intervention ({detail.cluster.primary_district})
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <input
                        type="text"
                        aria-label="Intervention Title"
                        required
                        value={intTitle}
                        onChange={(e) => setIntTitle(e.target.value)}
                        placeholder="Intervention Title"
                        className="sm:col-span-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0e221e] px-3 py-1.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
                      />
                      <select
                        aria-label="Intervention Block"
                        value={intBlock}
                        onChange={(e) => setIntBlock(e.target.value)}
                        className="rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0e221e] px-3 py-1.5 text-sm text-slate-900 dark:text-white focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
                      >
                        {detail.cluster.affected_blocks.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        aria-label="Responsible owner role"
                        required
                        value={intOwner}
                        onChange={(e) => setIntOwner(e.target.value)}
                        placeholder="Owner role (e.g. AE PHE Nasrullaganj)"
                        className="rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0e221e] px-3 py-1.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
                      />
                      <input
                        type="date"
                        aria-label="Target due date"
                        required
                        value={intDueDate}
                        onChange={(e) => setIntDueDate(e.target.value)}
                        className="rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0e221e] px-3 py-1.5 text-sm font-mono text-slate-900 dark:text-white focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
                      />
                    </div>
                    <textarea
                      rows={2}
                      aria-label="Preventive field SOP"
                      required
                      value={intActionPlan}
                      onChange={(e) => setIntActionPlan(e.target.value)}
                      placeholder="Preventive field SOP..."
                      className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0e221e] px-3 py-1.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowNewInt(false)}
                        className="rounded-xl border border-slate-300 dark:border-white/15 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingInt}
                        className="rounded-xl bg-[#1F7A4D] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#19663F] disabled:opacity-50"
                      >
                        {savingInt ? 'Saving...' : 'Save Intervention'}
                      </button>
                    </div>
                  </form>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Root-Cause Diagnosis (English)
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                      {detail.cluster.root_cause_summary_en}
                    </p>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      मूल कारण सारांश (Hindi)
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                      {detail.cluster.root_cause_summary_hi}
                    </p>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Explainable Evidence Signals
                  </div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700 dark:text-slate-300">
                    {detail.cluster.evidence_signals.map((sig, idx) => (
                      <li key={idx}>{sig}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5">
                  <div className="text-xs font-semibold text-amber-800 dark:text-[#E69F4C]">
                    Recommended Preventive SOP (Advisory Only)
                  </div>
                  <p className="mt-1 text-sm text-slate-800 dark:text-slate-100">
                    {detail.cluster.recommended_sop}
                  </p>
                </div>
              </div>

              {/* Officer Feedback Conversation Replies */}
              <div className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Officer Feedback Loop</h3>
                  <span className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                    Current verdict:{' '}
                    <strong className="text-emerald-700 dark:text-emerald-300">{detail.cluster.review_status}</strong>
                  </span>
                </div>

                {detail.feedback.length > 0 && (
                  <div className="space-y-2.5">
                    {detail.feedback.map((f) => (
                      <div key={f.id} className="flex justify-end">
                        <div className="chat-bubble-out max-w-[90%] rounded-2xl rounded-tr-sm px-4 py-2.5 text-xs">
                          <div className="flex items-center justify-between gap-3 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                            <span>{f.officer_name} · {f.verdict}</span>
                            <CheckCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          </div>
                          <p className="mt-1 text-sm leading-relaxed text-slate-900 dark:text-slate-100">{f.notes}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleFeedbackSubmit} className="space-y-3 pt-1">
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Officer review verdict">
                    <button
                      type="button"
                      aria-pressed={verdict === 'accepted'}
                      onClick={() => setVerdict('accepted')}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                        verdict === 'accepted'
                          ? 'border-emerald-600/60 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                          : 'border-slate-300 dark:border-white/15 bg-white dark:bg-white/5 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Accept Root Cause</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={verdict === 'refined'}
                      onClick={() => setVerdict('refined')}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                        verdict === 'refined'
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                          : 'border-slate-300 dark:border-white/15 bg-white dark:bg-white/5 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Refine Scope</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={verdict === 'rejected'}
                      onClick={() => setVerdict('rejected')}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                        verdict === 'rejected'
                          ? 'border-red-500/60 bg-red-500/15 text-red-800 dark:text-red-200'
                          : 'border-slate-300 dark:border-white/15 bg-white dark:bg-white/5 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Mark False Positive</span>
                    </button>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      aria-label="Officer field verification note"
                      required
                      minLength={5}
                      value={feedbackNotes}
                      onChange={(e) => setFeedbackNotes(e.target.value)}
                      placeholder="Add field verification note (e.g., confirmed washer wear in 9/11 sites)..."
                      className="flex-1 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={submittingFb}
                      className="rounded-xl bg-[#1F7A4D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#19663F] disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {submittingFb ? 'Saving...' : 'Submit Feedback'}
                    </button>
                  </div>
                </form>

                {fbMessage && (
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">{fbMessage}</p>
                )}
              </div>

              {/* Linked Redacted Citizen Grievance Bubbles */}
              <div className="p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Linked De-Identified Grievances ({detail.grievances.length})
                  </h3>
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-300">
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>PII Scrubbed</span>
                  </span>
                </div>

                <div className="space-y-3">
                  {detail.grievances.map((g) => (
                    <div key={g.id} className="chat-bubble-in rounded-2xl rounded-tl-sm p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>
                          <strong className="font-mono text-emerald-700 dark:text-emerald-300">{g.id}</strong> · {g.district} / {g.block} ·{' '}
                          {g.filed_at.slice(0, 10)}
                        </span>
                        <span>
                          Reopens: <strong className="font-mono text-slate-900 dark:text-white">{g.reopen_count}</strong> · Flag:{' '}
                          <span className="font-mono text-amber-700 dark:text-[#E69F4C]">{g.resolution_quality_flag}</span>
                          {g.duplicate_group_id ? ` · ${g.duplicate_group_id}` : ''}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                        {g.redacted_text}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
