import React, { Suspense, lazy } from 'react';
import type { CitizenGrievanceRecord, RootCauseCluster } from '../types';

const MpInteractiveMap = lazy(() =>
  import('../components/MpInteractiveMap').then((m) => ({ default: m.MpInteractiveMap })),
);

interface GeoHotspotsPageProps {
  selectedDistrict: string;
  clusters: RootCauseCluster[];
  liveSubmissions: CitizenGrievanceRecord[];
  onChangeDistrict: (district: string) => void;
  onSelectCluster: (clusterId: string) => void;
  onRegisterInDistrict: (districtName: string) => void;
}

export const GeoHotspotsPage: React.FC<GeoHotspotsPageProps> = ({
  selectedDistrict,
  liveSubmissions,
  onChangeDistrict,
  onRegisterInDistrict,
}) => {
  return (
    <div className="space-y-6">
      <section className="civic-surface rounded-2xl p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-lg font-bold text-[#0F294A] dark:text-white">
            Madhya Pradesh Geospatial Intelligence
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Interactive coordinate mapping across all 55 districts and block-level repeat hotspots
          </p>
        </div>
      </section>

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
    </div>
  );
};
