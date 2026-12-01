import React, { useEffect, useState } from 'react';
import { ShieldCheck, Lock, UserPlus, ShieldAlert } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { CybersecurityAuditDashboard } from '../components/CybersecurityAuditDashboard';
import type { AuditLogEntry, OverviewResponse, SessionUser, UserRole } from '../types';

interface GovernancePageProps {
  overview: OverviewResponse | null;
  user: SessionUser | null;
  onRequireAuth: () => void;
}

interface PilotUserRow {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  department: string;
  district: string | null;
  created_at: string;
}

export const GovernancePage: React.FC<GovernancePageProps> = ({
  overview,
  user,
  onRequireAuth,
}) => {
  const [activeTab, setActiveTab] = useState<'governance' | 'cybersecurity'>('governance');
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [eventFilter, setEventFilter] = useState('ALL');
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);

  const [pilotUsers, setPilotUsers] = useState<PilotUserRow[]>([]);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('district_officer');
  const [newDistrict, setNewDistrict] = useState('Sehore');
  const [newPassword, setNewPassword] = useState('');
  const [userMessage, setUserMessage] = useState<string | null>(null);
  const [userError, setUserError] = useState<string | null>(null);

  const isAuthenticatedOfficer = Boolean(user && user.id !== 'DEMO-GUEST');

  const loadGovernanceData = async () => {
    if (!isAuthenticatedOfficer || !user || user.role === 'analyst') return;
    setLoadingLogs(true);
    setLogError(null);
    try {
      const q = eventFilter !== 'ALL' ? `?eventType=${encodeURIComponent(eventFilter)}` : '';
      const logRes = await apiFetch<{ logs: AuditLogEntry[] }>(`/audit-logs${q}`);
      setLogs(logRes.logs);

      if (user.role === 'psmd_admin') {
        const usersRes = await apiFetch<{ users: PilotUserRow[] }>('/users');
        setPilotUsers(usersRes.users);
      }
    } catch (err) {
      setLogError(err instanceof ApiError ? err.message : 'Unable to load audit logs.');
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    void loadGovernanceData();
  }, [user, eventFilter]);

  const handleProvisionUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError(null);
    setUserMessage(null);
    try {
      await apiFetch('/users', {
        method: 'POST',
        body: JSON.stringify({
          email: newEmail,
          name: newName,
          role: newRole,
          department: 'PHE (Rural Water Supply)',
          district: newRole === 'district_officer' ? newDistrict : null,
          password: newPassword,
        }),
      });
      setNewEmail('');
      setNewName('');
      setNewPassword('');
      setUserMessage('Pilot officer account provisioned.');
      await loadGovernanceData();
    } catch (err) {
      setUserError(err instanceof ApiError ? err.details?.join(' · ') || err.message : 'Failed to create user.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Governance & Security Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-white/10 pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Governance, Compliance &amp; Cybersecurity
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Madhya Pradesh CM Helpline 181 AI Grievance Management System · Security Posture &amp; Audit Trail
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#06110e] p-1" role="tablist" aria-label="Governance view selector">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'governance'}
            onClick={() => setActiveTab('governance')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'governance'
                ? 'bg-[#1F7A4D] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pilot Governance &amp; Trail</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cybersecurity'}
            onClick={() => setActiveTab('cybersecurity')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'cybersecurity'
                ? 'bg-[#1F7A4D] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
            <span>Cybersecurity &amp; OWASP Audit</span>
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] text-emerald-800 dark:text-emerald-300">
              96.0
            </span>
          </button>
        </div>
      </div>

      {activeTab === 'cybersecurity' ? (
        <CybersecurityAuditDashboard />
      ) : (
        <>
          {/* Pilot Success Measures */}
          <section className="civic-surface rounded-2xl p-6">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Pilot Success Measures &amp; Evaluation Rubric
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              8–12 week shadow-mode trial benchmarks for Public Health Engineering (4 Districts)
            </p>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Classification F1</div>
            <div className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums">Target &ge; 0.82</div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">Pending labeled validation export from PSMD</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Root-Cause Acceptance</div>
            <div className="mt-1 font-mono text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {overview ? `${overview.kpis.acceptanceRatePct}%` : '—'}
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">Target &ge; 75% accepted or refined</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Pilot Repeat Rate</div>
            <div className="mt-1 font-mono text-xl font-bold text-teal-700 dark:text-teal-300 tabular-nums">
              {overview ? `${overview.kpis.repeatRatePct}%` : '—'}
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">Tracked across 4 pilot districts</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Issue Detection Speed</div>
            <div className="mt-1 font-mono text-xl font-bold text-amber-700 dark:text-[#E69F4C] tabular-nums">&lt; 72 hrs</div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">14-day rolling block surge window</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Action Closure Rate</div>
            <div className="mt-1 font-mono text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {overview ? `${overview.kpis.actionClosurePct}%` : '—'}
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">Target &ge; 80% within SLA</div>
          </div>
        </div>
      </section>

      {/* Safety, Legal & Governance Guardrails */}
      <section className="civic-surface rounded-2xl p-6">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Safety, Legal &amp; Governance Guardrails
          </h2>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-4">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">No Automated Adverse Action</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Model prompts and post-inference validators strictly prohibit punitive officer scoring, salary deductions, disciplinary recommendations, or citizen blacklisting. All outputs remain advisory until verified by an officer.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-4">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">Pre-Storage &amp; Pre-LLM PII Redaction</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              10-digit mobile numbers, 12-digit IDs, email addresses, and personal names are deterministically scrubbed on the server before database persistence or Gemini NLP inference. Locations aggregate at Block level only.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-4">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">Consent-Gated Speech-to-Text</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Voice recordings cannot be submitted to transcription unless an explicit citizen consent verification flag is asserted and audited on the server.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-4">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">Model &amp; Officer Audit Trail</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Every PII masking event, Gemini inference call, officer feedback decision, and preventive intervention state change is recorded chronologically below.
            </p>
          </div>
        </div>
      </section>

      {/* Audit Log & Role Provisioning */}
      <section className="civic-surface overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-white/10 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Governance &amp; Model Audit Log</h2>

          {isAuthenticatedOfficer && (
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#06110e] p-1" role="group" aria-label="Filter audit events by type">
              {(['ALL', 'pii_redaction', 'ai_inference', 'officer_feedback', 'intervention_update'] as const).map((ev) => (
                <button
                  key={ev}
                  type="button"
                  aria-pressed={eventFilter === ev}
                  onClick={() => setEventFilter(ev)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    eventFilter === ev
                      ? 'bg-[#1F7A4D] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {ev === 'ALL' ? 'All Events' : ev.replace('_', ' ')}
                </button>
              ))}
            </div>
          )}
        </div>

        {!isAuthenticatedOfficer ? (
          <div className="flex flex-col items-center justify-center p-10 text-center">
            <Lock className="h-6 w-6 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-200">
              Verified officer authentication required to inspect audit logs and role controls.
            </p>
            <button
              type="button"
              onClick={onRequireAuth}
              className="mt-3 rounded-xl bg-[#1F7A4D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#19663F]"
            >
              Officer Sign In
            </button>
          </div>
        ) : user?.role === 'analyst' ? (
          <div className="p-8 text-center text-sm text-slate-600 dark:text-slate-300">
            Audit logs require District Officer, Department Nodal, or PSMD Admin role permissions.
          </div>
        ) : logError ? (
          <div className="p-6 text-sm text-red-700 dark:text-red-300">{logError}</div>
        ) : loadingLogs ? (
          <div className="p-6 text-sm text-slate-500 dark:text-slate-400">Loading audit log entries...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] font-medium text-slate-600 dark:text-slate-300">
                  <th className="px-6 py-3">Timestamp</th>
                  <th className="px-4 py-3">Event Type</th>
                  <th className="px-4 py-3">Actor / Model</th>
                  <th className="px-4 py-3">Summary</th>
                  <th className="px-6 py-3 text-right">Guardrail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                {logs.map((log) => (
                  <tr key={log.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.04]">
                    <td className="px-6 py-3 font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {log.created_at.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="px-4 py-3 font-mono font-medium text-emerald-700 dark:text-emerald-300">
                      {log.event_type}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      {log.actor}
                      {log.model_name ? ` · ${log.model_name}` : ''}
                    </td>
                    <td className="px-4 py-3 text-slate-800 dark:text-slate-200">{log.summary}</td>
                    <td className="px-6 py-3 text-right font-medium">
                      <span className={log.guardrail_passed ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}>
                        {log.guardrail_passed ? 'Passed' : 'Filtered'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* PSMD Admin User Provisioning */}
      {isAuthenticatedOfficer && user?.role === 'psmd_admin' && (
        <section className="civic-surface rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Pilot Officer Role Provisioning (PSMD Admin)
            </h2>
          </div>

          <form onSubmit={handleProvisionUser} className="grid grid-cols-1 gap-3 sm:grid-cols-6">
            <input
              type="text"
              aria-label="Officer Name"
              required
              minLength={2}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Officer Name"
              className="rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
            />
            <input
              type="email"
              aria-label="Official Officer Email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="officer@mp.gov.in"
              className="rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
            />
            <select
              aria-label="Officer Role"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as UserRole)}
              className="rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
            >
              <option value="district_officer">District Officer</option>
              <option value="dept_nodal">Dept Nodal</option>
              <option value="analyst">Analyst (Read-Only)</option>
              <option value="psmd_admin">PSMD Admin</option>
            </select>
            <select
              aria-label="Assigned Pilot District"
              disabled={newRole !== 'district_officer'}
              value={newDistrict}
              onChange={(e) => setNewDistrict(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-3 py-2 text-sm text-slate-900 dark:text-white disabled:opacity-40 focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
            >
              <option value="Sehore">Sehore</option>
              <option value="Vidisha">Vidisha</option>
              <option value="Raisen">Raisen</option>
              <option value="Bhopal Rural">Bhopal Rural</option>
            </select>
            <input
              type="password"
              aria-label="Initial Officer Password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Password (8+ chars)"
              className="rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#1F7A4D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#19663F]"
            >
              Add Officer
            </button>
          </form>

          {userMessage && <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">{userMessage}</p>}
          {userError && <p className="text-xs font-medium text-red-700 dark:text-red-300">{userError}</p>}

          <div className="divide-y divide-slate-200 dark:divide-white/10 border-t border-slate-200 dark:border-white/10 pt-2">
            {pilotUsers.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">{u.name}</span>
                  <span className="text-slate-400 dark:text-slate-500"> · </span>
                  <span className="font-mono text-slate-600 dark:text-slate-300">{u.email}</span>
                </div>
                <div className="font-mono text-emerald-700 dark:text-emerald-300">
                  {u.role} {u.district ? `· ${u.district}` : '· State / All Districts'}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
        </>
      )}
    </div>
  );
};
