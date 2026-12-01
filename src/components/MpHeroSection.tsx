import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Compass,
  FilePlus2,
  MapPin,
  SearchCheck,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AnimatedCounter } from './AnimatedCounter';

interface MpHeroSectionProps {
  language: 'en' | 'hi';
  liveCitizenCount: number;
  demoTotalCount: number;
  onRegisterClick: () => void;
  onTrackClick: () => void;
  onExploreDistrictsClick: () => void;
}

export const MpHeroSection: React.FC<MpHeroSectionProps> = ({
  language,
  liveCitizenCount,
  demoTotalCount,
  onRegisterClick,
  onTrackClick,
  onExploreDistrictsClick,
}) => {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 2;
    setTilt({ x: nx * 6, y: ny * 4 });
  };

  return (
    <section
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
      className="relative overflow-hidden rounded-3xl border border-[#0F294A]/15 dark:border-slate-700/60 bg-gradient-to-br from-[#0F294A] via-[#13345E] to-[#0B1F3A] text-white shadow-2xl"
    >
      {/* Subtle MP Vidhan Sabha Architectural Watermark with Parallax Depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={{
          transform: `translate3d(${-tilt.x}px, ${-tilt.y}px, 0) scale(1.04)`,
          transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        <img
          src="/src/assets/images/mp_vidhan_sabha_hero_1796070107420.jpg"
          alt=""
          className="h-full w-full object-cover object-center opacity-25 mix-blend-luminosity"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#091A32]/95 via-[#0F294A]/82 to-[#0A1D36]/70" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#08162B] via-transparent to-[#08162B]/60" />
      </div>

      {/* Subtle Ambient Floating Geometric Depth Elements */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#EA580C]/20 blur-[90px]" />
        <div className="absolute bottom-[-20%] left-[25%] h-72 w-72 rounded-full bg-emerald-500/15 blur-[95px]" />
        <motion.div
          animate={{ y: [0, -10, 0], rotate: [0, 6, 0] }}
          transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute right-12 top-10 hidden h-20 w-20 rounded-2xl border border-white/15 bg-white/[0.04] backdrop-blur-xs lg:block"
        />
        <motion.div
          animate={{ y: [0, 12, 0], rotate: [0, -8, 0] }}
          transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute bottom-14 right-44 hidden h-12 w-12 rounded-xl border border-amber-400/25 bg-amber-400/10 lg:block"
        />
      </div>

      <div className="relative z-10 grid grid-cols-1 gap-8 px-6 py-8 sm:px-10 sm:py-11 lg:grid-cols-12 lg:items-center">
        {/* Left Content Column */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-7 space-y-5"
        >
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tracking-wide text-amber-300">
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>INDEPENDENT PROTOTYPE · MADHYA PRADESH CIVIC AI PLATFORM</span>
          </div>

          <div className="space-y-2.5">
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl leading-[1.12]">
              आपकी समस्या,{' '}
              <span className="bg-gradient-to-r from-amber-300 via-orange-400 to-emerald-300 bg-clip-text text-transparent">
                हमारा समाधान
              </span>
            </h1>
            <p className="font-display text-base font-semibold text-slate-200 sm:text-xl">
              {language === 'hi'
                ? 'एआई आधारित जन शिकायत निवारण एवं निवारक विश्लेषण प्रणाली — मध्य प्रदेश (सभी 55 जिले)'
                : 'AI Powered Public Grievance Management System – Madhya Pradesh'}
            </p>
          </div>

          <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
            {language === 'hi'
              ? 'मध्य प्रदेश के सभी 55 जिलों और 14 विभागों के लिए द्विभाषी शिकायत पंजीकरण, ट्रैकिंग, एआई परामर्श वर्गीकरण और पुनरावृत्ति रोकथाम डैशबोर्ड।'
              : 'Register bilingual Hindi or English citizen grievances across all 55 districts of Madhya Pradesh, inspect advisory AI triage across 14 public departments, track live complaint timelines, and uncover recurring root causes.'}
          </p>

          {/* 3 Requested Primary CTAs */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onRegisterClick}
              className="inline-flex items-center gap-2 rounded-xl bg-[#EA580C] px-5 py-3 text-xs font-semibold text-white shadow-lg shadow-orange-950/30 transition-all hover:-translate-y-0.5 hover:bg-[#DC4C04] whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              <span>{language === 'hi' ? 'शिकायत दर्ज करें' : 'Register Grievance'}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onTrackClick}
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-xs font-semibold text-white backdrop-blur-xs transition-all hover:-translate-y-0.5 hover:bg-white/20 whitespace-nowrap shrink-0"
            >
              <SearchCheck className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <span>{language === 'hi' ? 'शिकायत ट्रैक करें' : 'Track Your Complaint'}</span>
            </button>

            <button
              type="button"
              onClick={onExploreDistrictsClick}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-xs font-semibold text-emerald-100 backdrop-blur-xs transition-all hover:-translate-y-0.5 hover:bg-emerald-500/25 whitespace-nowrap shrink-0"
            >
              <Compass className="h-4 w-4 text-emerald-300" aria-hidden="true" />
              <span>{language === 'hi' ? '55 जिले देखें' : 'Explore Districts'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/10 pt-3 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              PII masked prior to AI &amp; storage
            </span>
            <span aria-hidden="true">·</span>
            <span>AI classification is advisory only (not an official government decision)</span>
          </div>
        </motion.div>

        {/* Right Architectural Frame + 3D Depth Metrics Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-5"
        >
          <div
            className="rounded-2xl border border-white/20 bg-[#0A1E38]/80 p-3.5 shadow-2xl backdrop-blur-md"
            style={{
              transform: `perspective(900px) rotateY(${tilt.x * 0.45}deg) rotateX(${-tilt.y * 0.45}deg)`,
              transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            <div className="relative overflow-hidden rounded-xl border border-white/15">
              <img
                src="/src/assets/images/mp_vidhan_sabha_hero_1796070107420.jpg"
                alt="Indira Gandhi Vidhan Bhavan — Madhya Pradesh Vidhan Sabha building in Bhopal"
                loading="eager"
                decoding="async"
                fetchPriority="high"
                className="h-44 w-full object-cover sm:h-48"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#071528]/95 via-[#071528]/60 to-transparent px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-white">
                    <MapPin className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                    MP Vidhan Sabha · Bhopal
                  </span>
                  <span className="font-mono text-[10px] text-slate-300">23.25°N · 77.41°E</span>
                </div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-2.5">
                <div className="font-mono text-xl font-bold text-amber-300 tabular-nums">
                  <AnimatedCounter target={55} />
                </div>
                <div className="mt-0.5 text-[11px] text-slate-300">MP Districts</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-2.5">
                <div className="font-mono text-xl font-bold text-emerald-300 tabular-nums">
                  <AnimatedCounter target={14} />
                </div>
                <div className="mt-0.5 text-[11px] text-slate-300">Departments</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-2.5">
                <div className="font-mono text-xl font-bold text-white tabular-nums">
                  <AnimatedCounter target={demoTotalCount + liveCitizenCount} />
                </div>
                <div className="mt-0.5 text-[10px] text-amber-200">Demo + Live</div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};
