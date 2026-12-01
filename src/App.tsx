/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useEffect, useState } from 'react';
import { motion, MotionConfig } from 'motion/react';
import {
  Activity,
  FilePlus2,
  GitBranch,
  Globe2,
  LogIn,
  LogOut,
  MapPinned,
  Menu,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Wrench,
  X,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { GrievanceAnalyzerDrawer } from './components/GrievanceAnalyzerDrawer';
import { GrievanceMitraChatbot } from './components/GrievanceMitraChatbot';
import { PILOT_DISTRICTS, PILOT_DISTRICT_NAMES } from './data/mpDistricts';
import { apiFetch, ApiError, setAuthToken } from './lib/api';
import type { CitizenPortalSubTab } from './pages/CitizenPortalPage';
import { OverviewPage } from './pages/OverviewPage';
import type {
  AuthStatusResponse,
  ChatbotDraftState,
  CitizenGrievanceRecord,
  OverviewResponse,
  SessionUser,
} from './types';

const CitizenPortalPage = lazy(() =>
  import('./pages/CitizenPortalPage').then((m) => ({ default: m.CitizenPortalPage })),
);
const GeoHotspotsPage = lazy(() =>
  import('./pages/GeoHotspotsPage').then((m) => ({ default: m.GeoHotspotsPage })),
);
const GovernancePage = lazy(() =>
  import('./pages/GovernancePage').then((m) => ({ default: m.GovernancePage })),
);
const InterventionsPage = lazy(() =>
  import('./pages/InterventionsPage').then((m) => ({ default: m.InterventionsPage })),
);
const RootCausesPage = lazy(() =>
  import('./pages/RootCausesPage').then((m) => ({ default: m.RootCausesPage })),
);

type ActiveTab = 'overview' | 'citizen' | 'geo' | 'root-causes' | 'interventions' | 'governance';

const TOP_NAV_ITEMS: Array<{ id: ActiveTab; label: string; labelHi: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'overview', label: 'Dashboard', labelHi: 'डैशबोर्ड', icon: Activity },
  { id: 'citizen', label: 'Register & Track', labelHi: 'शिकायत पोर्टल', icon: FilePlus2 },
  { id: 'geo', label: '55 Districts', labelHi: '55 जिले', icon: MapPinned },
  { id: 'root-causes', label: 'Root Causes', labelHi: 'मूल कारण', icon: GitBranch },
  { id: 'governance', label: 'Governance', labelHi: 'गवर्नेंस', icon: ShieldCheck },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [citizenSubTab, setCitizenSubTab] = useState<CitizenPortalSubTab>('register');
  const [citizenInitialDistrict, setCitizenInitialDistrict] = useState<string | undefined>(undefined);
  const [citizenInitialTrackingId, setCitizenInitialTrackingId] = useState<string | undefined>(undefined);

  const [selectedDistrict, setSelectedDistrict] = useState<string>('ALL');
  const [focusedClusterId, setFocusedClusterId] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [language, setLanguage] = useState<'en' | 'hi'>('en');

  const [authStatus, setAuthStatus] = useState<AuthStatusResponse>({
    adminClaimed: false,
    passcodeConfigured: false,
    user: null,
  });
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [analyzerOpen, setAnalyzerOpen] = useState(false);

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [liveSubmissions, setLiveSubmissions] = useState<CitizenGrievanceRecord[]>([]);
  const [refreshTick, setRefreshTick] = useState(0);
  const [chatbotDraft, setChatbotDraft] = useState<ChatbotDraftState | null>(null);
  const [chatbotPhotoPreview, setChatbotPhotoPreview] = useState<string | null>(null);
  const [chatbotDraftTick, setChatbotDraftTick] = useState(0);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const loadAuthStatus = async () => {
    try {
      const status = await apiFetch<AuthStatusResponse>('/auth/status');
      setAuthStatus(status);
      if (status.user) {
        setUser(status.user);
      }
    } catch {
      // Keep current session state
    }
  };

  const loadOverview = async () => {
    setLoadingOverview(true);
    setOverviewError(null);
    try {
      const pilotSet = new Set<string>(PILOT_DISTRICT_NAMES);
      const q =
        selectedDistrict !== 'ALL' && pilotSet.has(selectedDistrict)
          ? `?district=${encodeURIComponent(selectedDistrict)}`
          : '';
      const res = await apiFetch<OverviewResponse>(`/overview${q}`);
      setOverview(res);
    } catch (err) {
      setOverviewError(err instanceof ApiError ? err.message : 'Unable to reach analytics server.');
    } finally {
      setLoadingOverview(false);
    }
  };

  const loadCitizenSubmissions = async () => {
    try {
      const res = await apiFetch<{ grievances: CitizenGrievanceRecord[] }>('/grievances/citizen');
      setLiveSubmissions(res.grievances);
    } catch {
      // Ignore background list failure
    }
  };

  useEffect(() => {
    void loadAuthStatus();
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [selectedDistrict, refreshTick]);

  useEffect(() => {
    void loadCitizenSubmissions();
  }, [refreshTick]);

  const handleLogout = async () => {
    if (user?.id !== 'DEMO-GUEST') {
      try {
        await apiFetch('/auth/logout', { method: 'POST' });
      } catch {
        // ignore logout error
      }
    }
    setAuthToken(null);
    setUser(null);
    await loadAuthStatus();
  };

  const handleSelectCluster = (clusterId: string) => {
    setFocusedClusterId(clusterId);
    setActiveTab('root-causes');
  };

  const triggerGlobalRefresh = () => {
    setRefreshTick((t) => t + 1);
  };

  const navigateToCitizenRegister = (districtName?: string) => {
    if (districtName) setCitizenInitialDistrict(districtName);
    setCitizenSubTab('register');
    setActiveTab('citizen');
  };

  const navigateToCitizenTrack = (trackingId?: string) => {
    if (trackingId) setCitizenInitialTrackingId(trackingId);
    setCitizenSubTab('track');
    setActiveTab('citizen');
  };

  const lockedToDistrict = user?.role === 'district_officer' && user.district ? user.district : null;
  const pilotSafeDistrict =
    selectedDistrict === 'ALL' || PILOT_DISTRICTS.includes(selectedDistrict as (typeof PILOT_DISTRICTS)[number])
      ? selectedDistrict
      : 'ALL';

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#f4f6fa] dark:bg-[#07111e] text-[#0F294A] dark:text-slate-100 selection:bg-[#EA580C]/25 overflow-x-hidden flex flex-col transition-colors duration-200">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-[#EA580C] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
        >
          Skip to main content
        </a>
        {/* Ambient Navy & Saffron Radial Glow (Dark Mode) */}
        <div className="pointer-events-none fixed inset-0 z-0 hidden dark:block overflow-hidden" aria-hidden="true">
          <div className="absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-blue-700/15 blur-[130px]" />
          <div className="absolute right-[-10%] top-[18%] h-[460px] w-[460px] rounded-full bg-amber-600/10 blur-[140px]" />
          <div className="absolute bottom-[-10%] left-[20%] h-[420px] w-[420px] rounded-full bg-emerald-600/10 blur-[140px]" />
        </div>

        {/* Strict 3-Zone Top Bar Contract */}
        <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#081526]/95 backdrop-blur-sm">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
            {/* Zone 1: Single-line Brand Wordmark */}
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="flex items-center gap-2 font-display text-lg font-bold tracking-tight text-[#0F294A] dark:text-white whitespace-nowrap shrink-0"
            >
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#EA580C]" aria-hidden="true" />
              <span>
                SamadhanLens <span className="text-[#EA580C] dark:text-amber-400">MP 181</span>
              </span>
            </button>

            {/* Zone 2: 5 Concise Single-Line Nav Links */}
            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
              {TOP_NAV_ITEMS.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`border-b-2 py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'border-[#EA580C] text-[#0F294A] dark:text-amber-300 font-semibold'
                        : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-[#0F294A] dark:hover:text-white'
                    }`}
                  >
                    {language === 'hi' ? item.labelHi : item.label}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: 1 Primary Action + Mobile Menu Trigger */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigateToCitizenRegister()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#DC4C04] whitespace-nowrap shrink-0"
              >
                <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{language === 'hi' ? 'शिकायत दर्ज करें' : 'Register Grievance'}</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileNavOpen((v) => !v)}
                aria-label="Toggle navigation menu"
                aria-expanded={mobileNavOpen}
                className="inline-flex md:hidden items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {mobileNavOpen && (
            <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#09182c] px-4 py-3 md:hidden">
              <div className="flex flex-col gap-1">
                {TOP_NAV_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={activeTab === item.id ? 'page' : undefined}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`rounded-xl px-3 py-2.5 text-left text-sm font-medium ${
                      activeTab === item.id
                        ? 'bg-[#0F294A] text-white dark:bg-[#EA580C]'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {language === 'hi' ? item.labelHi : item.label}
                  </button>
                ))}
                <button
                  type="button"
                  aria-current={activeTab === 'interventions' ? 'page' : undefined}
                  onClick={() => {
                    setActiveTab('interventions');
                    setMobileNavOpen(false);
                  }}
                  className={`rounded-xl px-3 py-2.5 text-left text-sm font-medium ${
                    activeTab === 'interventions'
                      ? 'bg-[#0F294A] text-white dark:bg-[#EA580C]'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Interventions Ledger
                </button>
                <div className="mt-2 flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLanguage((l) => (l === 'en' ? 'hi' : 'en'))}
                      className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium"
                    >
                      {language === 'en' ? 'हिंदी' : 'English'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsDark((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium"
                    >
                      {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                      <span>{isDark ? 'Light' : 'Dark'}</span>
                    </button>
                  </div>

                  {user ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileNavOpen(false);
                        void handleLogout();
                      }}
                      className="text-xs font-medium text-slate-600 dark:text-slate-300"
                    >
                      Sign Out ({user.name})
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileNavOpen(false);
                        setAuthModalOpen(true);
                      }}
                      className="text-xs font-semibold text-[#15803D] dark:text-emerald-300"
                    >
                      {authStatus.adminClaimed ? 'Officer Sign In' : 'Claim Admin'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </header>

        {/* Compact Workspace Toolbar for Mobile/Tablet/Laptop (< xl) */}
        <div className="relative z-10 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-[#0A182B]/80 xl:hidden">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTab('interventions')}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  activeTab === 'interventions'
                    ? 'bg-[#0F294A] text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
                }`}
              >
                Interventions
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!user) setAuthModalOpen(true);
                  else setAnalyzerOpen(true);
                }}
                className="rounded-lg bg-[#15803D]/10 px-2.5 py-1 text-xs font-semibold text-[#15803D] dark:text-emerald-300 whitespace-nowrap"
              >
                PHE NLP Triage
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLanguage((l) => (l === 'en' ? 'hi' : 'en'))}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-white/5 px-2.5 py-1.5 text-xs font-medium"
              >
                <Globe2 className="h-3.5 w-3.5 text-[#0F294A] dark:text-amber-300" />
                <span>{language === 'en' ? 'EN / हिं' : 'हिं / EN'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsDark((v) => !v)}
                aria-label="Toggle Light or Dark theme"
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-white/5 px-2.5 py-1.5 text-xs font-medium"
              >
                {isDark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-[#0F294A]" />}
              </button>

              {user ? (
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-white/5 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap"
                >
                  <span>{user.name}</span>
                  <LogOut className="h-3 w-3" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-white/5 px-3 py-1.5 text-xs font-medium whitespace-nowrap"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{authStatus.adminClaimed ? 'Officer Sign In' : 'Claim Admin'}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Desktop Workspace Split (Sidebar + Main Content) */}
        <div className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-1 gap-6 px-4 py-6 sm:px-6 lg:px-8">
          <aside className="hidden xl:flex w-64 shrink-0 flex-col justify-between gap-6 civic-surface rounded-2xl p-4 self-start sticky top-22">
            <div className="space-y-5">
              <div>
                <div className="px-2 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  MP Grievance Workspace
                </div>
                <nav aria-label="Workspace sections" className="mt-2 space-y-1">
                  {TOP_NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-current={active ? 'page' : undefined}
                        onClick={() => setActiveTab(item.id)}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors ${
                          active
                            ? 'bg-[#0F294A] text-white dark:bg-[#EA580C]'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{language === 'hi' ? item.labelHi : item.label}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    aria-current={activeTab === 'interventions' ? 'page' : undefined}
                    onClick={() => setActiveTab('interventions')}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors ${
                      activeTab === 'interventions'
                        ? 'bg-[#0F294A] text-white dark:bg-[#EA580C]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <Wrench className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">Interventions</span>
                  </button>
                </nav>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
                <div className="px-2 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  PHE Pilot District Filter
                </div>
                <div className="mt-2 space-y-1">
                  {PILOT_DISTRICTS.map((d) => {
                    const active = (lockedToDistrict ?? pilotSafeDistrict) === d;
                    const disabled = Boolean(lockedToDistrict && lockedToDistrict !== d);
                    return (
                      <button
                        key={d}
                        type="button"
                        disabled={disabled}
                        aria-pressed={active}
                        onClick={() => setSelectedDistrict(d)}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left text-xs font-medium transition-colors ${
                          active
                            ? 'bg-[#15803D]/12 text-[#15803D] dark:text-emerald-300 font-semibold'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05] disabled:opacity-35'
                        }`}
                      >
                        <span>{d === 'ALL' ? 'All 4 Pilot Districts' : d}</span>
                        {active && <span className="font-mono text-[10px]">Active</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    if (!user) setAuthModalOpen(true);
                    else setAnalyzerOpen(true);
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#15803D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>PHE Root-Cause Triage</span>
                </button>
              </div>
            </div>

            <div className="space-y-2.5 border-t border-slate-200 dark:border-slate-800 pt-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setLanguage((l) => (l === 'en' ? 'hi' : 'en'))}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-white/[0.04] px-2.5 py-2 text-xs font-medium"
                >
                  <Globe2 className="h-3.5 w-3.5 text-[#EA580C]" />
                  <span>{language === 'en' ? 'हिंदी' : 'English'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsDark((v) => !v)}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-white/[0.04] px-2.5 py-2 text-xs font-medium"
                >
                  {isDark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-[#0F294A]" />}
                  <span>{isDark ? 'Light' : 'Dark'}</span>
                </button>
              </div>

              {user ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-white/[0.03] p-3 space-y-2">
                  <div className="truncate text-xs font-semibold text-[#0F294A] dark:text-white">{user.name}</div>
                  <div className="font-mono text-[11px] text-[#15803D] dark:text-emerald-300">
                    {user.role} {user.district ? `· ${user.district}` : ''}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#0F294A] dark:hover:text-white"
                  >
                    <LogOut className="h-3 w-3" aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#0F294A]/25 dark:border-slate-700 bg-[#0F294A]/5 dark:bg-white/[0.04] px-3 py-2 text-xs font-semibold text-[#0F294A] dark:text-slate-200 hover:bg-[#0F294A]/10"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{authStatus.adminClaimed ? 'Officer Sign In' : 'Claim Pilot Admin'}</span>
                </button>
              )}
            </div>
          </aside>

          {/* Main Content Viewport */}
          <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === 'overview' && (
                <OverviewPage
                  data={overview}
                  loading={loadingOverview}
                  error={overviewError}
                  user={user}
                  language={language}
                  selectedDistrict={lockedToDistrict ?? pilotSafeDistrict}
                  liveSubmissions={liveSubmissions}
                  onSelectDistrict={(d) => {
                    if (!lockedToDistrict) setSelectedDistrict(d);
                  }}
                  onRetry={() => void loadOverview()}
                  onSelectCluster={handleSelectCluster}
                  onNavigateInterventions={() => setActiveTab('interventions')}
                  onOpenAnalyzer={() => setAnalyzerOpen(true)}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onRefresh={triggerGlobalRefresh}
                  onNavigateRegister={() => navigateToCitizenRegister()}
                  onNavigateTrack={(tid) => navigateToCitizenTrack(tid)}
                  onNavigateDistricts={() => setActiveTab('geo')}
                />
              )}

              <Suspense
                fallback={
                  <div className="space-y-4">
                    <div className="h-32 animate-pulse rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/40" />
                    <div className="h-64 animate-pulse rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/40" />
                  </div>
                }
              >
                {activeTab === 'citizen' && (
                  <CitizenPortalPage
                    initialSubTab={citizenSubTab}
                    initialDistrict={citizenInitialDistrict}
                    initialTrackingId={citizenInitialTrackingId}
                    user={user}
                    liveSubmissions={liveSubmissions}
                    chatbotDraft={chatbotDraft}
                    chatbotPhotoPreview={chatbotPhotoPreview}
                    chatbotDraftTick={chatbotDraftTick}
                    onConsumeChatbotDraft={() => setChatbotDraftTick(0)}
                    onSubmissionCreated={() => triggerGlobalRefresh()}
                    onStatusUpdated={() => triggerGlobalRefresh()}
                    onRequireAuth={() => setAuthModalOpen(true)}
                  />
                )}

                {activeTab === 'geo' && (
                  <GeoHotspotsPage
                    selectedDistrict={lockedToDistrict ?? selectedDistrict}
                    clusters={overview?.topClusters ?? []}
                    liveSubmissions={liveSubmissions}
                    onChangeDistrict={(d) => {
                      if (!lockedToDistrict) setSelectedDistrict(d);
                    }}
                    onSelectCluster={handleSelectCluster}
                    onRegisterInDistrict={(d) => navigateToCitizenRegister(d)}
                  />
                )}

                {activeTab === 'root-causes' && (
                  <RootCausesPage
                    selectedDistrict={lockedToDistrict ?? pilotSafeDistrict}
                    initialClusterId={focusedClusterId}
                    user={user}
                    onRequireAuth={() => setAuthModalOpen(true)}
                    onOpenAnalyzer={() => setAnalyzerOpen(true)}
                    onDataMutated={triggerGlobalRefresh}
                  />
                )}

                {activeTab === 'interventions' && (
                  <InterventionsPage
                    selectedDistrict={lockedToDistrict ?? pilotSafeDistrict}
                    user={user}
                    onRequireAuth={() => setAuthModalOpen(true)}
                    onDataMutated={triggerGlobalRefresh}
                  />
                )}

                {activeTab === 'governance' && (
                  <GovernancePage
                    overview={overview}
                    user={user}
                    onRequireAuth={() => setAuthModalOpen(true)}
                  />
                )}
              </Suspense>
            </motion.div>
          </main>
        </div>

        {/* Clean Institutional Footer */}
        <footer className="relative z-10 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#060f1c] py-5">
          <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-2 px-4 text-xs text-slate-600 dark:text-slate-400 sm:flex-row sm:items-center sm:px-6 lg:px-8">
            <span>
              SamadhanLens MP 181 · Independent AI Grievance Management Prototype (55 Districts · 14 Departments)
            </span>
            <span>
              AI classification is advisory only · Citizen PII masked prior to storage &amp; AI processing
            </span>
          </div>
        </footer>

        <AuthModal
          isOpen={authModalOpen}
          authStatus={authStatus}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={(u) => {
            setUser(u);
            if (u.role === 'district_officer' && u.district) {
              setSelectedDistrict(u.district);
            }
            if (u.id !== 'DEMO-GUEST') {
              void loadAuthStatus();
            }
            triggerGlobalRefresh();
          }}
        />

        <GrievanceAnalyzerDrawer
          isOpen={analyzerOpen}
          user={user}
          onClose={() => setAnalyzerOpen(false)}
          onAnalyzedAndSaved={triggerGlobalRefresh}
        />

        <GrievanceMitraChatbot
          user={user}
          onRequireAuth={() => setAuthModalOpen(true)}
          onAutoFillForm={(draftData, photoPreview) => {
            setChatbotDraft(draftData);
            setChatbotPhotoPreview(photoPreview ?? null);
            setChatbotDraftTick((t) => t + 1);
            setCitizenSubTab('register');
            setActiveTab('citizen');
          }}
          onSubmissionCreated={() => triggerGlobalRefresh()}
          onNavigateTrack={(tid) => navigateToCitizenTrack(tid)}
        />
      </div>
    </MotionConfig>
  );
}
