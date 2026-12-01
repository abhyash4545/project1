import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Compass,
  Filter,
  MapPin,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  MP_55_DISTRICTS,
  MP_DIVISIONS,
  projectMpCoord,
  type MpDistrictRecord,
} from '../data/mpDistricts';
import type { CitizenGrievanceRecord } from '../types';

interface MpInteractiveMapProps {
  selectedDistrict: string;
  liveSubmissions?: CitizenGrievanceRecord[];
  onSelectDistrict: (districtName: string) => void;
  onRegisterInDistrict?: (districtName: string) => void;
}

export const MpInteractiveMap: React.FC<MpInteractiveMapProps> = ({
  selectedDistrict,
  liveSubmissions = [],
  onSelectDistrict,
  onRegisterInDistrict,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [divisionFilter, setDivisionFilter] = useState<string>('ALL');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'name' | 'total' | 'pending'>('name');

  const liveCountsByDistrict = useMemo(() => {
    const map = new Map<string, number>();
    for (const g of liveSubmissions) {
      map.set(g.district, (map.get(g.district) ?? 0) + 1);
    }
    return map;
  }, [liveSubmissions]);

  const filteredDistricts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = MP_55_DISTRICTS.filter((d) => {
      if (divisionFilter !== 'ALL' && d.division !== divisionFilter) return false;
      if (!q) return true;
      return (
        d.nameEn.toLowerCase().includes(q) ||
        d.nameHi.includes(searchQuery.trim()) ||
        d.division.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'total') return b.demoStats.total - a.demoStats.total;
      if (sortBy === 'pending') return b.demoStats.pending - a.demoStats.pending;
      return a.nameEn.localeCompare(b.nameEn);
    });
  }, [searchQuery, divisionFilter, sortBy]);

  const activeDistrict: MpDistrictRecord = useMemo(() => {
    const bySelected = MP_55_DISTRICTS.find((d) => d.nameEn === selectedDistrict);
    if (bySelected) return bySelected;
    if (filteredDistricts.length > 0) return filteredDistricts[0];
    return MP_55_DISTRICTS.find((d) => d.nameEn === 'Bhopal') ?? MP_55_DISTRICTS[0];
  }, [selectedDistrict, filteredDistricts]);

  const hoveredDistrict = useMemo(
    () => MP_55_DISTRICTS.find((d) => d.id === hoveredId) ?? null,
    [hoveredId],
  );

  // Division anchor hubs for subtle spatial constellation lines
  const divisionHubs = useMemo(() => {
    const hubs = new Map<string, { x: number; y: number }>();
    const hubNames: Record<string, string> = {
      Bhopal: 'Bhopal',
      Chambal: 'Morena',
      Gwalior: 'Gwalior',
      Indore: 'Indore',
      Jabalpur: 'Jabalpur',
      Narmadapuram: 'Narmadapuram',
      Rewa: 'Rewa',
      Sagar: 'Sagar',
      Shahdol: 'Shahdol',
      Ujjain: 'Ujjain',
    };
    for (const [div, city] of Object.entries(hubNames)) {
      const rec = MP_55_DISTRICTS.find((d) => d.nameEn === city);
      if (rec) hubs.set(div, projectMpCoord(rec.lat, rec.lng));
    }
    return hubs;
  }, []);

  const inspected = hoveredDistrict ?? activeDistrict;
  const inspectedLive = liveCountsByDistrict.get(inspected.nameEn) ?? 0;

  return (
    <div className="space-y-6">
      {/* Top Search + Searchable District Dropdown + Division Filter Bar */}
      <section className="civic-surface rounded-2xl p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-amber-700 dark:text-amber-300">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>ALL 55 DISTRICTS OF MADHYA PRADESH · DEMO DATA BASELINE + LIVE SUBMISSIONS</span>
            </div>
            <h2 className="mt-1 font-display text-xl font-bold text-[#0F294A] dark:text-white">
              Interactive 55-District Spatial Map &amp; Directory
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Plotted using verified district headquarter coordinates (74.0°E–82.9°E, 21.0°N–26.9°N) including Maihar, Mauganj &amp; Pandhurna.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:w-auto">
            {/* Search by English / Hindi */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search English / हिंदी..."
                aria-label="Search 55 Madhya Pradesh districts"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1E35] py-2 pl-9 pr-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-[#0F294A] dark:focus:border-amber-400 focus-visible:ring-2 focus-visible:ring-[#0F294A] focus:outline-none"
              />
            </div>

            {/* Searchable/Quick District Dropdown */}
            <select
              value={selectedDistrict === 'ALL' ? '' : selectedDistrict}
              onChange={(e) => {
                if (e.target.value) onSelectDistrict(e.target.value);
              }}
              aria-label="Jump directly to any of 55 districts"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1E35] px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:border-[#0F294A] dark:focus:border-amber-400 focus-visible:ring-2 focus-visible:ring-[#0F294A] focus:outline-none"
            >
              <option value="">Select any of 55 Districts...</option>
              {MP_55_DISTRICTS.map((d) => (
                <option key={d.id} value={d.nameEn}>
                  {d.nameEn} ({d.nameHi}) — {d.division}
                </option>
              ))}
            </select>

            {/* Sort Selector */}
            <div className="flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'name' | 'total' | 'pending')}
                aria-label="Sort districts"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1E35] px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:border-[#0F294A] focus-visible:ring-2 focus-visible:ring-[#0F294A] focus:outline-none"
              >
                <option value="name">Sort: A–Z Name</option>
                <option value="total">Sort: Highest Grievances</option>
                <option value="pending">Sort: Pending Queue</option>
              </select>
            </div>
          </div>
        </div>

        {/* 10 Division Filter Tabs */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-200 dark:border-slate-800 pt-3.5" role="group" aria-label="Filter districts by division">
          {MP_DIVISIONS.map((div) => {
            const active = divisionFilter === div;
            return (
              <button
                key={div}
                type="button"
                aria-pressed={active}
                onClick={() => setDivisionFilter(div)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#0F294A] text-white dark:bg-amber-500 dark:text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {div === 'ALL' ? 'All 10 Divisions (55)' : `${div} Div.`}
              </button>
            );
          })}
        </div>
      </section>

      {/* Interactive 55-District Coordinate Map + Inspected District Card */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="civic-surface rounded-2xl p-5 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="text-xs font-semibold text-[#0F294A] dark:text-slate-200">
              Madhya Pradesh Verified Coordinate Map (55 District Nodes)
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#EA580C]" />
                High Volume (&ge;380 Demo)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
                Standard Volume
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-400" />
                Selected / New District
              </span>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-xl border border-[#0F294A]/20 bg-[#08172B] p-2">
            <svg
              viewBox="0 0 820 560"
              className="w-full h-auto"
              role="img"
              aria-label="Interactive coordinate map of all 55 districts of Madhya Pradesh"
            >
              {/* Subtle Coordinate Graticule (Lat/Lng Verified Grid) */}
              {[75, 77, 79, 81].map((lng) => {
                const { x } = projectMpCoord(24, lng);
                return (
                  <g key={`lng-${lng}`}>
                    <line x1={x} y1={24} x2={x} y2={536} stroke="rgba(148,163,184,0.12)" strokeDasharray="3 4" />
                    <text x={x + 4} y={548} className="fill-slate-400 font-mono text-[9px]">
                      {lng}°E
                    </text>
                  </g>
                );
              })}
              {[22, 23, 24, 25, 26].map((lat) => {
                const { y } = projectMpCoord(lat, 78);
                return (
                  <g key={`lat-${lat}`}>
                    <line x1={24} y1={y} x2={796} y2={y} stroke="rgba(148,163,184,0.12)" strokeDasharray="3 4" />
                    <text x={8} y={y - 4} className="fill-slate-400 font-mono text-[9px]">
                      {lat}°N
                    </text>
                  </g>
                );
              })}

              {/* Administrative Division Constellation Connectors */}
              {MP_55_DISTRICTS.map((d) => {
                const pos = projectMpCoord(d.lat, d.lng);
                const hub = divisionHubs.get(d.division);
                if (!hub) return null;
                const matchesFilter = filteredDistricts.some((fd) => fd.id === d.id);
                return (
                  <line
                    key={`line-${d.id}`}
                    x1={hub.x}
                    y1={hub.y}
                    x2={pos.x}
                    y2={pos.y}
                    stroke={matchesFilter ? 'rgba(56, 189, 248, 0.22)' : 'rgba(148, 163, 184, 0.06)'}
                    strokeWidth={matchesFilter ? 1.2 : 0.7}
                  />
                );
              })}

              {/* All 55 Verified District Headquarters */}
              {MP_55_DISTRICTS.map((d) => {
                const { x, y } = projectMpCoord(d.lat, d.lng);
                const isSelected = activeDistrict.id === d.id;
                const isHovered = hoveredId === d.id;
                const inFilter = filteredDistricts.some((fd) => fd.id === d.id);
                const liveCount = liveCountsByDistrict.get(d.nameEn) ?? 0;

                const fillColor = isSelected
                  ? '#34D399'
                  : d.isNewDistrict
                    ? '#FBBF24'
                    : d.demoStats.total >= 380
                      ? '#EA580C'
                      : '#38BDF8';

                const baseRadius = isSelected ? 7.5 : isHovered ? 6.5 : d.demoStats.total >= 380 ? 5.5 : 4.5;
                const showLabel =
                  isSelected ||
                  isHovered ||
                  d.isNewDistrict ||
                  ['Bhopal', 'Indore', 'Jabalpur', 'Gwalior', 'Ujjain', 'Rewa', 'Sagar', 'Morena', 'Singrauli', 'Balaghat', 'Betul', 'Neemuch', 'Alirajpur'].includes(
                    d.nameEn,
                  ) ||
                  (filteredDistricts.length <= 14 && inFilter);

                return (
                  <g
                    key={d.id}
                    tabIndex={0}
                    role="button"
                    aria-pressed={isSelected}
                    aria-label={`${d.nameEn} (${d.nameHi}), ${d.division} division, ${d.demoStats.total + liveCount} grievances`}
                    onClick={() => onSelectDistrict(d.nameEn)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectDistrict(d.nameEn);
                      }
                    }}
                    onFocus={() => setHoveredId(d.id)}
                    onBlur={() => setHoveredId(null)}
                    onMouseEnter={() => setHoveredId(d.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    className="cursor-pointer focus-visible:outline-none"
                    opacity={inFilter ? 1 : 0.2}
                  >
                    {(isSelected || liveCount > 0) && (
                      <circle
                        cx={x}
                        cy={y}
                        r={isSelected ? 14 : 10}
                        fill="none"
                        stroke={isSelected ? '#34D399' : '#F59E0B'}
                        strokeWidth={1.4}
                        strokeOpacity={0.65}
                      />
                    )}
                    <circle
                      cx={x}
                      cy={y}
                      r={baseRadius}
                      fill={fillColor}
                      stroke="#08172B"
                      strokeWidth={1.5}
                    />
                    {showLabel && (
                      <text
                        x={x}
                        y={y - baseRadius - 4}
                        textAnchor="middle"
                        className={`text-[9.5px] font-medium pointer-events-none select-none ${
                          isSelected
                            ? 'fill-emerald-300 font-bold'
                            : d.isNewDistrict
                              ? 'fill-amber-200 font-semibold'
                              : 'fill-slate-200'
                        }`}
                      >
                        {d.nameEn}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        {/* Inspected / Selected District Intelligence Card */}
        <aside className="civic-surface flex flex-col justify-between rounded-2xl p-5 lg:col-span-4">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-mono text-[#EA580C] dark:text-amber-300">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{inspected.division.toUpperCase()} DIVISION</span>
                  {inspected.isNewDistrict && <span>· NEW DISTRICT</span>}
                </div>
                <h3 className="mt-1 font-display text-2xl font-bold text-[#0F294A] dark:text-white">
                  {inspected.nameEn}
                </h3>
                <div className="text-base font-medium text-slate-700 dark:text-slate-300">
                  {inspected.nameHi}
                </div>
              </div>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {inspected.lat.toFixed(2)}°N · {inspected.lng.toFixed(2)}°E
              </span>
            </div>

            <div className="rounded-xl border border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 px-3 py-2 text-[11px] font-medium text-amber-900 dark:text-amber-200">
              DEMO DATA Baseline + {inspectedLive} Live Submission{inspectedLive === 1 ? '' : 's'}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-white/[0.03] p-3">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Total (Demo + Live)</div>
                <div className="mt-1 font-mono text-2xl font-bold text-[#0F294A] dark:text-white tabular-nums">
                  {inspected.demoStats.total + inspectedLive}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-white/[0.03] p-3">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Pending Review</div>
                <div className="mt-1 font-mono text-2xl font-bold text-[#EA580C] dark:text-amber-400 tabular-nums">
                  {inspected.demoStats.pending + inspectedLive}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-white/[0.03] p-3">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">In Progress</div>
                <div className="mt-1 font-mono text-2xl font-bold text-blue-700 dark:text-sky-300 tabular-nums">
                  {inspected.demoStats.inProgress}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-white/[0.03] p-3">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Resolved (Demo)</div>
                <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {inspected.demoStats.resolved}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-white/[0.03] p-3.5 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[#0F294A] dark:text-slate-200">
                <Building2 className="h-3.5 w-3.5 text-[#15803D] dark:text-emerald-400" />
                <span>Primary Demand Sector (Demo)</span>
              </div>
              <div className="mt-1 text-slate-700 dark:text-slate-300">
                {inspected.demoStats.topDepartment}
              </div>
            </div>
          </div>

          <div className="mt-5 space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4">
            <button
              type="button"
              onClick={() => onRegisterInDistrict?.(inspected.nameEn)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#DC4C04]"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Register Grievance in {inspected.nameEn}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </aside>
      </div>

      {/* All 55 Districts Grid of Interactive Cards */}
      <section className="civic-surface rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3.5">
          <div>
            <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
              District Cards ({filteredDistricts.length} of 55 shown)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Showing bilingual names, administrative divisions, and simulated DEMO DATA baseline counts (+ live submissions).
            </p>
          </div>
          <span className="font-mono text-[11px] text-amber-700 dark:text-amber-300">
            DEMO DATA · Click any card to inspect
          </span>
        </div>

        {filteredDistricts.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No Madhya Pradesh district matched &ldquo;{searchQuery}&rdquo;. Clear the search filter to view all 55 districts.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {filteredDistricts.map((d) => {
              const isSelected = activeDistrict.id === d.id;
              const liveCount = liveCountsByDistrict.get(d.nameEn) ?? 0;
              return (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectDistrict(d.nameEn)}
                  className={`text-left rounded-xl border p-3.5 transition-all ${
                    isSelected
                      ? 'border-[#0F294A] bg-[#0F294A]/5 dark:border-emerald-400 dark:bg-emerald-500/10 shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-white/[0.02] hover:border-[#EA580C]/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-[#0F294A] dark:text-white">
                        {d.nameEn}
                      </div>
                      <div className="truncate text-xs font-medium text-slate-600 dark:text-slate-300">
                        {d.nameHi}
                      </div>
                    </div>
                    {d.isNewDistrict && (
                      <span className="font-mono text-[10px] font-semibold text-[#C2410C] dark:text-amber-300 shrink-0">
                        NEW
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-2 text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                    <span>{d.division}</span>
                    <span className="font-mono font-semibold text-[#0F294A] dark:text-slate-200">
                      {d.demoStats.total + liveCount} total
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] tabular-nums">
                    <span className="text-[#EA580C] dark:text-amber-300">{d.demoStats.pending + liveCount} pending</span>
                    <span className="text-[#15803D] dark:text-emerald-300">{d.demoStats.resolved} resolved</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
