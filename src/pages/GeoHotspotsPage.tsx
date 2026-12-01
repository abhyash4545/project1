import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Compass, Layers, MapPin } from 'lucide-react';
import { PILOT_DISTRICT_NAMES } from '../data/mpDistricts';
import { apiFetch, ApiError } from '../lib/api';
import type { CitizenGrievanceRecord, GeoResponse, RootCauseCluster } from '../types';

const MpInteractiveMap = lazy(() =>
  import('../components/MpInteractiveMap').then((m) => ({ default: m.MpInteractiveMap })),
);
const PilotSpatial3D = lazy(() =>
  import('../components/PilotSpatial3D').then((m) => ({ default: m.PilotSpatial3D })),
);

interface GeoHotspotsPageProps {
  selectedDistrict: string;
  clusters: RootCauseCluster[];
  liveSubmissions: CitizenGrievanceRecord[];
  onChangeDistrict: (district: string) => void;
  onSelectCluster: (clusterId: string) => void;
  onRegisterInDistrict: (districtName: string) => void;
}

const DISTRICT_POSITIONS: Record<string, { x: number; y: number; path: string }> = {
  Sehore: {
    x: 135,
    y: 215,
    path: 'M 65 160 L 185 145 L 205 245 L 155 295 L 70 250 Z',
  },
  'Bhopal Rural': {
    x: 245,
    y: 165,
    path: 'M 185 145 L 295 110 L 310 190 L 205 245 Z',
  },
  Vidisha: {
    x: 345,
    y: 95,
    path: 'M 255 45 L 430 40 L 445 145 L 310 190 L 295 110 Z',
  },
  Raisen: {
    x: 350,
    y: 230,
    path: 'M 205 245 L 310 190 L 445 145 L 470 265 L 315 310 Z',
  },
};

const BLOCK_OFFSETS: Record<string, { dx: number; dy: number }> = {
  Nasrullaganj: { dx: -24, dy: 34 },
  Ichhawar: { dx: -26, dy: -16 },
  Ashta: { dx: -44, dy: 8 },
  Budhni: { dx: 26, dy: 38 },
  Berasia: { dx: -18, dy: -26 },
  Phanda: { dx: 14, dy: 14 },
  Basoda: { dx: 18, dy: 12 },
  Sironj: { dx: -28, dy: -18 },
  Gyaraspur: { dx: 38, dy: -12 },
  Kurwai: { dx: 16, dy: -36 },
  Goharganj: { dx: -48, dy: -8 },
  Bareli: { dx: 34, dy: 24 },
  Begamganj: { dx: 38, dy: -22 },
  Udaipura: { dx: 64, dy: 18 },
};

export const GeoHotspotsPage: React.FC<GeoHotspotsPageProps> = ({
  selectedDistrict,
  clusters,
  liveSubmissions,
  onChangeDistrict,
  onSelectCluster,
  onRegisterInDistrict,
}) => {
  const [viewMode, setViewMode] = useState<'mp55' | 'pilot4'>('mp55');
  const [data, setData] = useState<GeoResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredBlock, setHoveredBlock] = useState<string | null>(null);

  const loadGeo = async () => {
    setLoading(true);
    setError(null);
    try {
      const pilotSet = new Set<string>(PILOT_DISTRICT_NAMES);
      const q =
        selectedDistrict !== 'ALL' && pilotSet.has(selectedDistrict)
          ? `?district=${encodeURIComponent(selectedDistrict)}`
          : '';
      const res = await apiFetch<GeoResponse>(`/geo${q}`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load geospatial hotspot data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadGeo();
  }, [selectedDistrict]);

  const districtFill = (repeatPct: number, isSelected: boolean) => {
    if (isSelected) return 'rgba(52, 211, 153, 0.25)';
    if (repeatPct >= 65) return 'rgba(248, 113, 113, 0.20)';
    if (repeatPct >= 50) return 'rgba(230, 159, 76, 0.20)';
    return 'rgba(16, 185, 129, 0.14)';
  };

  const hoveredBlockData = data && hoveredBlock ? data.blocks.find((b) => b.block === hoveredBlock) : null;

  return (
    <div className="space-y-6">
      {/* Mode Switcher: 55-District MP Map vs 4-District PHE Block Hotspots */}
      <section className="civic-surface rounded-2xl p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-lg font-bold text-[#0F294A] dark:text-white">
            Madhya Pradesh Geospatial Intelligence
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Switch between all 55 MP districts and detailed block-level 3D PHE pilot hotspots
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Geospatial view mode"
          className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0D1E35] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'mp55'}
            onClick={() => setViewMode('mp55')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'mp55'
                ? 'bg-[#0F294A] text-white dark:bg-[#EA580C]'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#0F294A] dark:hover:text-white'
            }`}
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>All 55 MP Districts</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'pilot4'}
            onClick={() => setViewMode('pilot4')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'pilot4'
                ? 'bg-[#0F294A] text-white dark:bg-[#EA580C]'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#0F294A] dark:hover:text-white'
            }`}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>4-District 3D PHE Hotspots</span>
          </button>
        </div>
      </section>

      {viewMode === 'mp55' ? (
        <Suspense
          fallback={
            <div className="h-[520px] animate-pulse rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/40" />
          }
        >
          <MpInteractiveMap
            selectedDistrict={selectedDistrict}
            liveSubmissions={liveSubmissions}
            onSelectDistrict={onChangeDistrict}
            onRegisterInDistrict={onRegisterInDistrict}
          />
        </Suspense>
      ) : loading && !data ? (
        <div className="space-y-6">
          <div className="h-[340px] animate-pulse rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/40" />
        </div>
      ) : error || !data ? (
        <div className="civic-surface rounded-2xl border border-red-500/35 p-6 text-center">
          <p className="text-sm text-red-700 dark:text-red-300">{error || 'Geospatial data unavailable.'}</p>
          <button
            type="button"
            onClick={() => void loadGeo()}
            className="mt-3 rounded-xl bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white"
          >
            Retry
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
              clusters={clusters}
              selectedDistrict={selectedDistrict}
              onSelectDistrict={onChangeDistrict}
              onSelectCluster={onSelectCluster}
              heightClass="h-[340px]"
            />
          </Suspense>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="civic-surface rounded-2xl p-6 lg:col-span-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                    4-District Pilot Spatial Aggregation
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Block-level repeat density (no household coordinates stored). Click a district to filter.
                  </p>
                </div>
                {selectedDistrict !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => onChangeDistrict('ALL')}
                    className="text-xs font-semibold text-[#15803D] dark:text-emerald-300 hover:underline whitespace-nowrap shrink-0"
                  >
                    Reset Map
                  </button>
                )}
              </div>

              <div className="mt-4 rounded-xl border border-[#0F294A]/20 bg-[#08172B] p-3">
                <svg viewBox="0 0 530 350" className="w-full" role="img" aria-label="Madhya Pradesh 4-district pilot repeat hotspot map">
                  {data.districts.map((d) => {
                    const pos = DISTRICT_POSITIONS[d.district];
                    if (!pos) return null;
                    const isSelected = selectedDistrict === d.district;
                    return (
                      <g
                        key={d.district}
                        tabIndex={0}
                        role="button"
                        aria-pressed={isSelected}
                        aria-label={`${d.district} district: ${d.repeat_pct}% repeat rate across ${d.total_grievances} grievances`}
                        onClick={() => onChangeDistrict(isSelected ? 'ALL' : d.district)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onChangeDistrict(isSelected ? 'ALL' : d.district);
                          }
                        }}
                        className="cursor-pointer focus-visible:outline-none"
                      >
                        <path
                          d={pos.path}
                          fill={districtFill(d.repeat_pct, isSelected)}
                          stroke={isSelected ? '#34d399' : 'rgba(148,163,184,0.35)'}
                          strokeWidth={isSelected ? 2.5 : 1.2}
                        />
                        <text x={pos.x} y={pos.y - 4} textAnchor="middle" className="fill-white text-[12px] font-semibold">
                          {d.district}
                        </text>
                        <text x={pos.x} y={pos.y + 11} textAnchor="middle" className="fill-emerald-300 font-mono text-[10px]">
                          {d.repeat_pct}% repeat ({d.total_grievances})
                        </text>
                      </g>
                    );
                  })}

                  {data.blocks.map((b) => {
                    const dPos = DISTRICT_POSITIONS[b.district];
                    const offset = BLOCK_OFFSETS[b.block];
                    if (!dPos || !offset) return null;
                    const cx = dPos.x + offset.dx;
                    const cy = dPos.y + offset.dy;
                    const radius = Math.min(13, 5 + b.repeat_grievances * 1.4);
                    const color = b.repeat_pct >= 65 ? '#f87171' : b.repeat_pct >= 45 ? '#e69f4c' : '#34d399';

                    return (
                      <g
                        key={`${b.district}-${b.block}`}
                        tabIndex={0}
                        role="button"
                        aria-label={`${b.block} block (${b.district}): ${b.repeat_grievances} of ${b.total_grievances} repeat grievances (${b.repeat_pct}%)`}
                        onMouseEnter={() => setHoveredBlock(b.block)}
                        onMouseLeave={() => setHoveredBlock(null)}
                        onFocus={() => setHoveredBlock(b.block)}
                        onBlur={() => setHoveredBlock(null)}
                        className="cursor-pointer focus-visible:outline-none"
                      >
                        <circle cx={cx} cy={cy} r={radius} fill={color} fillOpacity={0.85} stroke="#08172B" strokeWidth={1.5} />
                        <text x={cx} y={cy + radius + 10} textAnchor="middle" className="fill-slate-200 text-[9px] font-medium">
                          {b.block}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="mt-3 border-t border-slate-200 dark:border-slate-800 pt-3 text-xs text-slate-600 dark:text-slate-300">
                {hoveredBlockData ? (
                  <div className="tabular-nums">
                    <strong className="text-[#15803D] dark:text-emerald-300">
                      {hoveredBlockData.block} ({hoveredBlockData.district}):
                    </strong>{' '}
                    {hoveredBlockData.repeat_grievances}/{hoveredBlockData.total_grievances} repeats ({hoveredBlockData.repeat_pct}%)
                  </div>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">
                    Hover any block node to inspect repeat-location counts and reopen totals.
                  </span>
                )}
              </div>
            </section>

            <section className="civic-surface overflow-hidden rounded-2xl lg:col-span-7">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-[#15803D] dark:text-emerald-400" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">Block-Level Repeat Hotspot Ledger</h2>
                </div>
                <span className="font-mono text-xs text-[#15803D] dark:text-emerald-300 tabular-nums">
                  {data.blocks.length} blocks
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-white/[0.04] text-xs font-medium text-slate-600 dark:text-slate-300">
                      <th className="px-5 py-3">Block / District</th>
                      <th className="px-3 py-3 text-right">Total</th>
                      <th className="px-3 py-3 text-right">Repeat %</th>
                      <th className="px-3 py-3 text-right">Reopens</th>
                      <th className="px-5 py-3">Dominant Root Cause</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.blocks.map((b) => (
                      <tr key={`${b.district}-${b.block}`} className="transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.04]">
                        <td className="px-5 py-3">
                          <div className="font-medium text-[#0F294A] dark:text-white">{b.block}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">{b.district}</div>
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-[#0F294A] dark:text-slate-100 tabular-nums">
                          {b.total_grievances}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold text-[#EA580C] dark:text-amber-300 tabular-nums">
                          {b.repeat_pct}%
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                          {b.total_reopens}
                        </td>
                        <td className="px-5 py-3 text-xs">
                          {b.top_cluster_id ? (
                            <button
                              type="button"
                              onClick={() => onSelectCluster(b.top_cluster_id!)}
                              className="text-left font-medium text-[#15803D] dark:text-emerald-300 hover:underline"
                            >
                              {b.top_cluster_id} · {b.top_cluster_title}
                            </button>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400">{b.top_cluster_title}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
};
