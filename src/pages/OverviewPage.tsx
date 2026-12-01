import React, { Suspense, lazy, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Layers,
  Sparkles,
} from 'lucide-react';
import { AnimatedCounter } from '../components/AnimatedCounter';
import { MpHeroSection } from '../components/MpHeroSection';
import {
  DEMO_CITIZEN_GRIEVANCES,
  MP_55_DISTRICTS,
  MP_DEPARTMENTS,
} from '../data/mpDistricts';
import { apiFetch, ApiError } from '../lib/api';
import type { CitizenGrievanceRecord, OverviewResponse, SessionUser } from '../types';

const PilotSpatial3D = lazy(() =>
  import('../components/PilotSpatial3D').then((m) => ({ default: m.PilotSpatial3D })),
);

interface OverviewPageProps {
  data: OverviewResponse | null;
  loading: boolean;
  error: string | null;
  user: SessionUser | null;
  language: 'en' | 'hi';
  selectedDistrict: string;
  liveSubmissions: CitizenGrievanceRecord[];
  onSelectDistrict: (district: string) => void;
  onRetry: () => void;
  onSelectCluster: (clusterId: string) => void;
  onNavigateInterventions: () => void;
  onOpenAnalyzer: () => void;
  onRequireAuth: () => void;
  onRefresh: () => void;
  onNavigateRegister: () => void;
  onNavigateTrack: (trackingId?: string) => void;
  onNavigateDistricts: () => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  data,
  loading,
  error,
  user,
  language,
  selectedDistrict,
  liveSubmissions,
  onSelectDistrict,
  onRetry,
  onSelectCluster,
  onNavigateInterventions,
  onOpenAnalyzer,
  onRequireAuth,
  onRefresh,
  onNavigateRegister,
  onNavigateTrack,
  onNavigateDistricts,
}) => {
  const [hoveredWeek, setHoveredWeek] = useState<number | null>(null);
  const [alertBusyId, setAlertBusyId] = useState<string | null>(null);
  const [alertError, setAlertError] = useState<string | null>(null);
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<string>('ALL');

  // Aggregate Statewide 55-District Demo Baseline + Live SQLite Submissions
  const statewideSummary = useMemo(() => {
    let demoTotal = 0;
    let demoPending = 0;
    let demoInProgress = 0;
    let demoResolved = 0;

    for (const d of MP_55_DISTRICTS) {
      demoTotal += d.demoStats.total;
      demoPending += d.demoStats.pending;
      demoInProgress += d.demoStats.inProgress;
      demoResolved += d.demoStats.resolved;
    }

    const livePending = liveSubmissions.filter(
      (g) => g.status === 'Submitted' || g.status === 'Pending Review',
    ).length;
    const liveInProgress = liveSubmissions.filter((g) => g.status === 'In Progress').length;
    const liveResolved = liveSubmissions.filter((g) => g.status === 'Resolved').length;

    return {
      demoTotal,
      total: demoTotal + liveSubmissions.length,
      pending: demoPending + livePending,
      inProgress: demoInProgress + liveInProgress,
      resolved: demoResolved + liveResolved,
    };
  }, [liveSubmissions]);

  const departmentStats = useMemo(() => {
    const baseWeights = [1420, 1280, 1690, 940, 1110, 780, 1190, 860, 1050, 920, 990, 610, 540, 480];
    return MP_DEPARTMENTS.map((dept, idx) => {
      const liveCount = liveSubmissions.filter((g) => g.department === dept.name).length;
      const demoCount = baseWeights[idx] ?? 500;
      return {
        name: dept.name,
        nameHi: dept.nameHi,
        demoCount,
        liveCount,
        total: demoCount + liveCount,
      };
    });
  }, [liveSubmissions]);

  const maxDeptCount = useMemo(
    () => Math.max(...departmentStats.map((d) => d.total), 100),
    [departmentStats],
  );

  const combinedActivityFeed = useMemo(() => {
    const combined = [...liveSubmissions, ...DEMO_CITIZEN_GRIEVANCES];
    if (selectedDeptFilter === 'ALL') return combined.slice(0, 7);
    return combined.filter((item) => item.department === selectedDeptFilter).slice(0, 7);
  }, [liveSubmissions, selectedDeptFilter]);

  const topDistrictsDemo = useMemo(
    () =>
      [...MP_55_DISTRICTS]
        .sort((a, b) => b.demoStats.total - a.demoStats.total)
        .slice(0, 6),
    [],
  );

  const handleAlertAction = async (alertId: string, status: 'acknowledged' | 'resolved') => {
    if (!user || user.id === 'DEMO-GUEST') {
      onRequireAuth();
      return;
    }
    setAlertError(null);
    setAlertBusyId(alertId);
    try {
      await apiFetch(`/alerts/${alertId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onRefresh();
    } catch (err) {
      setAlertError(err instanceof ApiError ? err.message : 'Unable to update alert.');
    } finally {
      setAlertBusyId(null);
    }
  };

  const maxTotal = data ? Math.max(...data.weeklyTrend.map((w) => w.total), 4) : 10;
  const activePoint = data && hoveredWeek !== null ? data.weeklyTrend[hoveredWeek] : null;

  return (
    <div className="space-y-6">
      {/* 1. MP Vidhan Sabha Visual Hero with Bilingual Headline & 3 CTAs */}
      <MpHeroSection
        language={language}
        liveCitizenCount={liveSubmissions.length}
        demoTotalCount={statewideSummary.demoTotal}
        onRegisterClick={onNavigateRegister}
        onTrackClick={() => onNavigateTrack()}
        onExploreDistrictsClick={onNavigateDistricts}
      />

      {/* 2. Statewide 55-District AI Grievance Dashboard (Explicitly Separated DEMO DATA + Live) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F294A] dark:text-white">
              {language === 'hi'
                ? 'मध्य प्रदेश 55-जिला एआई शिकायत डैशबोर्ड'
                : 'Madhya Pradesh 55-District AI Grievance Dashboard'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Combined overview across all 55 districts &amp; 14 departments ·{' '}
              <strong className="text-[#EA580C] dark:text-amber-300">DEMO DATA baseline</strong> +{' '}
              <strong className="text-[#15803D] dark:text-emerald-300">{liveSubmissions.length} live submission(s)</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateDistricts}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F294A] dark:text-amber-300 hover:underline"
          >
            <span>Explore Interactive 55-District Map</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* 4 Statewide KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.03 }}
            className="civic-surface civic-surface-hover rounded-2xl p-5"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Total Grievances</span>
              <span className="font-mono text-[10px] text-[#EA580C] dark:text-amber-300">DEMO + LIVE</span>
            </div>
            <div className="mt-2 font-mono text-3xl font-bold text-[#0F294A] dark:text-white tabular-nums">
              <AnimatedCounter target={statewideSummary.total} />
            </div>
            <div className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              55 MP districts · {liveSubmissions.length} live DB tickets
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.06 }}
            className="civic-surface civic-surface-hover rounded-2xl p-5"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Pending Grievances</span>
              <span className="font-mono text-[10px] text-[#EA580C] dark:text-amber-300">DEMO + LIVE</span>
            </div>
            <div className="mt-2 font-mono text-3xl font-bold text-[#EA580C] dark:text-amber-400 tabular-nums">
              <AnimatedCounter target={statewideSummary.pending} />
            </div>
            <div className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
              Awaiting field verification &amp; triage
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.09 }}
            className="civic-surface civic-surface-hover rounded-2xl p-5"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>In-Progress Grievances</span>
              <span className="font-mono text-[10px] text-blue-700 dark:text-sky-300">DEMO DATA</span>
            </div>
            <div className="mt-2 font-mono text-3xl font-bold text-blue-700 dark:text-sky-300 tabular-nums">
              <AnimatedCounter target={statewideSummary.inProgress} />
            </div>
            <div className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
              Assigned to departmental field desks
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.12 }}
            className="civic-surface civic-surface-hover rounded-2xl p-5"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Resolved Grievances</span>
              <span className="font-mono text-[10px] text-[#15803D] dark:text-emerald-300">DEMO + LIVE</span>
            </div>
            <div className="mt-2 font-mono text-3xl font-bold text-[#15803D] dark:text-emerald-300 tabular-nums">
              <AnimatedCounter target={statewideSummary.resolved} />
            </div>
            <div className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              {Math.round((statewideSummary.resolved / Math.max(statewideSummary.total, 1)) * 100)}% closure ratio (sample)
            </div>
          </motion.div>
        </div>

        {/* 14-Department Breakdown + Recent Activity & AI Insights */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* 14 Department Chart */}
          <section className="civic-surface rounded-2xl p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3.5">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#0F294A] dark:text-amber-300" aria-hidden="true" />
                <div>
                  <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                    Department-Wise Grievance Distribution (14 Sectors)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Click any department bar to filter the recent activity feed · DEMO DATA + Live
                  </p>
                </div>
              </div>
              {selectedDeptFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedDeptFilter('ALL')}
                  className="text-xs font-semibold text-[#EA580C] hover:underline"
                >
                  Show All 14
                </button>
              )}
            </div>

            <div className="mt-4 space-y-2.5">
              {departmentStats.map((dept) => {
                const widthPct = Math.max(8, Math.round((dept.total / maxDeptCount) * 100));
                const isSelected = selectedDeptFilter === dept.name;
                return (
                  <button
                    key={dept.name}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      setSelectedDeptFilter((prev) => (prev === dept.name ? 'ALL' : dept.name))
                    }
                    className={`w-full text-left rounded-xl px-2.5 py-1.5 transition-colors ${
                      isSelected
                        ? 'bg-[#0F294A]/5 dark:bg-amber-500/10'
                        : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-[#0F294A] dark:text-slate-200">
                        {dept.name}
                      </span>
                      <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                        {dept.total}
                        {dept.liveCount > 0 ? ` (+${dept.liveCount} live)` : ''}
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isSelected
                            ? 'bg-[#EA580C]'
                            : 'bg-gradient-to-r from-[#0F294A] to-[#2563EB] dark:from-sky-500 dark:to-emerald-400'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Right Column: Recent Grievance Activity + AI Advisory Insights */}
          <div className="space-y-6 lg:col-span-5">
            <section className="civic-surface rounded-2xl p-6">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                  Recent Grievance Activity
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigateTrack()}
                  className="text-xs font-semibold text-[#15803D] dark:text-emerald-300 hover:underline"
                >
                  Track ID
                </button>
              </div>

              <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
                {combinedActivityFeed.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigateTrack(item.trackingId)}
                    className="w-full py-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03] first:pt-1 last:pb-0"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono font-bold text-[#0F294A] dark:text-amber-300">
                        {item.trackingId}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-mono font-semibold ${
                          item.isDemoData
                            ? 'text-[#EA580C] dark:text-amber-300'
                            : 'text-[#15803D] dark:text-emerald-300'
                        }`}
                      >
                        {item.status === 'Resolved' ? (
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Clock className="h-3 w-3" aria-hidden="true" />
                        )}
                        {item.isDemoData ? 'DEMO' : 'LIVE'} · {item.status}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                      {item.district} · {item.department}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {item.redactedDescription}
                    </div>
                  </button>
                ))}
              </div>
            </section>

            <section className="civic-surface rounded-2xl p-6 space-y-3">
              <div className="flex items-center gap-2 text-xs font-mono text-[#EA580C] dark:text-amber-300">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>AI ADVISORY INSIGHTS (NON-BINDING)</span>
              </div>
              <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-white/[0.03] p-3">
                  <strong className="text-[#0F294A] dark:text-white">Highest Volume Districts (Demo):</strong>{' '}
                  {topDistrictsDemo.map((d) => `${d.nameEn} (${d.demoStats.total})`).join(', ')}.
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-white/[0.03] p-3">
                  <strong className="text-[#0F294A] dark:text-white">Newly Formed Districts Coverage:</strong>{' '}
                  Maihar (मैहर), Mauganj (मऊगंज), and Pandhurna (पांढुर्ना) are fully indexed across the 55-district classifier and tracking portal.
                </div>
              </div>
            </section>
          </div>
        </div>
      </section>

      {/* 3. EXISTING PHE 4-DISTRICT PILOT ROOT-CAUSE ENGINE (PRESERVED) */}
      <section className="space-y-6 border-t border-slate-200 dark:border-slate-800 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#15803D] dark:text-emerald-400" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#0F294A] dark:text-white">
                SamadhanLens 181 — Preventive Root-Cause &amp; 3D Pilot Analytics
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Live SQLite PHE 4-district pilot clusters, 3D spatial topology, and officer intervention tracking
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!user) onRequireAuth();
                else onOpenAnalyzer();
              }}
              className="rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
            >
              Analyze PHE Grievance
            </button>
          </div>
        </div>

        {loading && !data ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-32 animate-pulse rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/40" />
            ))}
          </div>
        ) : error || !data ? (
          <div className="civic-surface rounded-2xl border border-red-500/35 p-6 text-center">
            <p className="text-sm font-medium text-red-700 dark:text-red-300">
              {error || 'Unable to load pilot overview.'}
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 rounded-xl bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white"
            >
              Retry Connection
            </button>
          </div>
        ) : (
          <>
            <Suspense
              fallback={
                <div className="h-[340px] animate-pulse rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/40" />
              }
            >
              <PilotSpatial3D
                clusters={data.topClusters}
                selectedDistrict={selectedDistrict}
                onSelectDistrict={onSelectDistrict}
                onSelectCluster={onSelectCluster}
                heightClass="h-[340px]"
              />
            </Suspense>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="civic-surface civic-surface-hover rounded-2xl p-5">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Repeat &amp; Reopened Rate</div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-bold text-[#15803D] dark:text-emerald-300 tabular-nums">
                    <AnimatedCounter target={data.kpis.repeatRatePct} decimals={data.kpis.repeatRatePct % 1 !== 0 ? 1 : 0} suffix="%" />
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    of {data.kpis.totalGrievances} pilot tickets
                  </span>
                </div>
                <div className="mt-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  {data.kpis.reopenedCount} reopened by citizens
                </div>
              </div>

              <div className="civic-surface civic-surface-hover rounded-2xl p-5">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Root-Cause Clusters</div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-bold text-[#0F294A] dark:text-sky-300 tabular-nums">
                    <AnimatedCounter target={data.kpis.activeClusters} />
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">systemic patterns</span>
                </div>
                <div className="mt-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  {data.kpis.acceptanceRatePct}% officer review acceptance
                </div>
              </div>

              <div className="civic-surface civic-surface-hover rounded-2xl p-5">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Emerging Trend Alerts</div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-bold text-[#EA580C] dark:text-amber-400 tabular-nums">
                    <AnimatedCounter target={data.kpis.openAlerts} />
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">awaiting triage</span>
                </div>
                <div className="mt-2 text-xs text-slate-600 dark:text-slate-300">14-day block-level surge window</div>
              </div>

              <div className="civic-surface civic-surface-hover rounded-2xl p-5">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Preventive Action Closure</div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-bold text-[#15803D] dark:text-emerald-300 tabular-nums">
                    <AnimatedCounter target={data.kpis.actionClosurePct} decimals={data.kpis.actionClosurePct % 1 !== 0 ? 1 : 0} suffix="%" />
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    -{data.kpis.avgRepeatDropPct}% avg repeat drop
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onNavigateInterventions}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] dark:text-emerald-300 hover:underline"
                >
                  <span>Track interventions</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <section className="civic-surface rounded-2xl p-6 lg:col-span-7">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                      12-Week Pilot Volume vs. Repeat Submissions
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      De-identified PHE grievances across selected pilot districts
                    </p>
                  </div>
                </div>

                <div className="mt-5">
                  <svg viewBox="0 0 600 210" className="w-full overflow-visible" role="img" aria-label="12-week pilot trend chart">
                    <defs>
                      <linearGradient id="civicRepeatBar" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor="#15803D" />
                        <stop offset="100%" stopColor="#0F294A" />
                      </linearGradient>
                      <linearGradient id="civicRepeatBarActive" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor="#EA580C" />
                        <stop offset="100%" stopColor="#15803D" />
                      </linearGradient>
                    </defs>

                    {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                      const y = 175 - ratio * 145;
                      const val = Math.round(ratio * maxTotal);
                      return (
                        <g key={ratio}>
                          <line x1={32} x2={590} y1={y} y2={y} stroke="currentColor" className="text-slate-200 dark:text-white/10" strokeWidth={1} />
                          <text x={24} y={y + 4} textAnchor="end" className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">
                            {val}
                          </text>
                        </g>
                      );
                    })}

                    {data.weeklyTrend.map((w, idx) => {
                      const slotWidth = 550 / 12;
                      const x = 38 + idx * slotWidth;
                      const totalHeight = (w.total / maxTotal) * 145;
                      const repeatHeight = (w.repeats / maxTotal) * 145;
                      const isActive = hoveredWeek === idx;

                      return (
                        <g
                          key={w.weekLabel}
                          tabIndex={0}
                          role="button"
                          aria-label={`${w.weekLabel}: ${w.total} total grievances, ${w.repeats} repeat or reopened (${w.repeatPct}%)`}
                          onMouseEnter={() => setHoveredWeek(idx)}
                          onMouseLeave={() => setHoveredWeek(null)}
                          onFocus={() => setHoveredWeek(idx)}
                          onBlur={() => setHoveredWeek(null)}
                          className="cursor-pointer focus-visible:outline-none"
                        >
                          <rect x={x} y={175 - totalHeight} width={16} height={Math.max(totalHeight, 2)} rx={3} fill={isActive ? 'rgba(148,163,184,0.65)' : 'rgba(148,163,184,0.35)'} />
                          <rect
                            x={x + 18}
                            y={175 - repeatHeight}
                            width={16}
                            height={Math.max(repeatHeight, w.repeats > 0 ? 2 : 0)}
                            rx={3}
                            fill={isActive ? 'url(#civicRepeatBarActive)' : 'url(#civicRepeatBar)'}
                          />
                          <text
                            x={x + 17}
                            y={195}
                            textAnchor="middle"
                            className={`font-mono text-[10px] ${isActive ? 'fill-[#EA580C] font-semibold' : 'fill-slate-500 dark:fill-slate-400'}`}
                          >
                            {w.weekLabel}
                          </text>
                        </g>
                      );
                    })}
                  </svg>

                  <div className="mt-2 flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    {activePoint ? (
                      <span>
                        <strong className="font-mono text-[#0F294A] dark:text-amber-300">{activePoint.weekLabel}:</strong>{' '}
                        {activePoint.total} total · {activePoint.repeats} repeat/reopened ({activePoint.repeatPct}%)
                      </span>
                    ) : (
                      <span className="text-slate-500 dark:text-slate-400">Hover any week column to inspect exact repeat-complaint ratio.</span>
                    )}
                    <span className="font-mono text-slate-500 dark:text-slate-400">12-Week Window</span>
                  </div>
                </div>
              </section>

              <section className="civic-surface rounded-2xl p-6 lg:col-span-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">Emerging Trend Alerts</h3>
                  <span className="font-mono text-xs text-[#15803D] dark:text-emerald-300 tabular-nums">
                    {data.recentAlerts.length} recent
                  </span>
                </div>

                {alertError && (
                  <div className="mt-3 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-200">
                    {alertError}
                  </div>
                )}

                <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
                  {data.recentAlerts.map((alert) => (
                    <div key={alert.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        {alert.status === 'resolved' ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#15803D] dark:text-emerald-400" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#EA580C] dark:text-amber-300" aria-hidden="true" />
                        )}
                        <span className="font-mono text-slate-800 dark:text-slate-200 tabular-nums">{alert.id}</span>
                        <span aria-hidden="true">·</span>
                        <span>{alert.district} / {alert.block}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-[#EA580C] dark:text-amber-300 tabular-nums">
                          +{alert.spike_pct}%
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-medium leading-snug text-[#0F294A] dark:text-slate-100">
                        {alert.title}
                      </p>
                      <div className="mt-1.5 flex items-center justify-between text-xs">
                        <span className="capitalize text-slate-500 dark:text-slate-400">Status: {alert.status}</span>
                        <div className="flex items-center gap-3">
                          {alert.status === 'open' && (
                            <button
                              type="button"
                              disabled={alertBusyId === alert.id}
                              onClick={() => handleAlertAction(alert.id, 'acknowledged')}
                              className="font-semibold text-[#0F294A] dark:text-amber-300 hover:underline disabled:opacity-50"
                            >
                              Acknowledge
                            </button>
                          )}
                          {alert.status !== 'resolved' && (
                            <button
                              type="button"
                              disabled={alertBusyId === alert.id}
                              onClick={() => handleAlertAction(alert.id, 'resolved')}
                              className="font-semibold text-[#15803D] dark:text-emerald-300 hover:underline disabled:opacity-50"
                            >
                              Mark Resolved
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* High-Impact Root-Cause Clusters Table */}
            <section className="civic-surface overflow-hidden rounded-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
                <div>
                  <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                    High-Impact Root-Cause Clusters (PHE Pilot)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Ranked by repeat-complaint rate to prioritize preventive field fixes
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-white/[0.04] text-xs font-medium text-slate-600 dark:text-slate-300">
                      <th className="px-6 py-3">Cluster</th>
                      <th className="px-4 py-3">Primary District &amp; Blocks</th>
                      <th className="px-4 py-3">Severity</th>
                      <th className="px-4 py-3 text-right">Grievances</th>
                      <th className="px-4 py-3 text-right">Repeat Rate</th>
                      <th className="px-6 py-3 text-right">Officer Review</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.topClusters.map((c) => (
                      <tr
                        key={c.id}
                        tabIndex={0}
                        role="button"
                        aria-label={`Inspect cluster ${c.id}: ${c.title}`}
                        onClick={() => onSelectCluster(c.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectCluster(c.id);
                          }
                        }}
                        className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.04]"
                      >
                        <td className="px-6 py-3.5">
                          <div className="font-medium text-[#0F294A] dark:text-white">{c.title}</div>
                          <div className="mt-0.5 font-mono text-xs text-[#15803D] dark:text-emerald-300">
                            {c.id} · {c.category}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                          <span className="font-medium text-[#0F294A] dark:text-white">{c.primary_district}</span>
                          <span className="text-slate-400"> · </span>
                          <span>{c.affected_blocks.join(', ')}</span>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-medium capitalize">
                          <span
                            className={
                              c.severity === 'critical'
                                ? 'text-red-700 dark:text-red-300'
                                : c.severity === 'elevated'
                                  ? 'text-[#EA580C] dark:text-amber-300'
                                  : 'text-[#15803D] dark:text-emerald-300'
                            }
                          >
                            {c.severity}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-[#0F294A] dark:text-slate-100 tabular-nums">
                          {c.grievance_count}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-semibold text-[#0F294A] dark:text-white tabular-nums">
                          {c.repeat_rate_pct}%
                        </td>
                        <td className="px-6 py-3.5 text-right text-xs font-medium capitalize text-slate-700 dark:text-slate-300">
                          {c.review_status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </section>
    </div>
  );
};
