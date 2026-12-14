'use client';

import { useEffect, useState, useCallback } from 'react';
import { API_BASE, fetchApi } from '@/lib/api';
import { AlertTriangle, CheckCircle2, Clock, Radio, Send } from 'lucide-react';

interface ClientOverview {
  id: string;
  code: string;
  name: string;
  healthScore: number;
  metrics: {
    totalTasks: number;
    completed: number;
    inProgress: number;
    delayed: number;
    clientSideDelays: number;
    internalDelays: number;
    avgProgressPct: number;
  };
}

interface DelayedTask {
  id: string;
  title: string;
  clientCode: string;
  assigneeName: string;
  assigneeRole: string;
  status: string;
  blockerType: string;
  blockerReason: string | null;
  slaEscalationLevel: number;
}

interface RecentLog {
  id: string;
  logDate: string;
  type: 'SOD' | 'EOD';
  summary: string;
  userName: string;
  userRole: string;
  blockersRaw: string | null;
  createdAt: string;
}

export default function AgencyPulsePage() {
  const [clients, setClients] = useState<ClientOverview[]>([]);
  const [delayed, setDelayed] = useState<DelayedTask[]>([]);
  const [logs, setLogs] = useState<RecentLog[]>([]);
  const [sseStatus, setSseStatus] = useState<'connecting' | 'live' | 'offline'>('connecting');
  const [simType, setSimType] = useState<'SOD' | 'EOD'>('SOD');
  const [simClient, setSimClient] = useState('VELOX_FIT');
  const [simTitle, setSimTitle] = useState('Reel #18 Color & Captions Pass');
  const [simSummary, setSimSummary] = useState('Completing final motion pass and exporting V1.');
  const [simSubmitting, setSimSubmitting] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [cRes, dRes, lRes] = await Promise.all([
        fetchApi<{ clients: ClientOverview[] }>('/api/v1/clients/overview'),
        fetchApi<{ tasks: DelayedTask[] }>('/api/v1/tasks/delayed'),
        fetchApi<{ logs: RecentLog[] }>('/api/v1/logs/recent'),
      ]);
      setClients(cRes.clients);
      setDelayed(dRes.tasks);
      setLogs(lRes.logs);
    } catch {
      // Backend might still be starting
    }
  }, []);

  useEffect(() => {
    loadAll();
    const es = new EventSource(`${API_BASE}/api/v1/stream/events`);
    es.addEventListener('connected', () => setSseStatus('live'));
    es.addEventListener('ops-event', () => {
      loadAll();
    });
    es.onerror = () => setSseStatus('offline');
    return () => es.close();
  }, [loadAll]);

  const totalTasks = clients.reduce((a, c) => a + c.metrics.totalTasks, 0);
  const completedTasks = clients.reduce((a, c) => a + c.metrics.completed, 0);
  const clientSideBlockers = delayed.filter((t) => t.blockerType === 'CLIENT_DEPENDENCY').length;
  const internalBlockers = delayed.length - clientSideBlockers;

  async function handleSimulateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSimSubmitting(true);
    try {
      const idempotencyKey = `web-sim-${Date.now()}`;
      if (simType === 'SOD') {
        await fetchApi('/api/v1/logs/sod', {
          method: 'POST',
          body: JSON.stringify({
            idempotencyKey,
            discordId: '100000000000000004',
            displayName: 'Kabir Verma',
            summary: simSummary,
            tasks: [{ clientCode: simClient, title: simTitle, expectedEta: '18:30 IST' }],
          }),
        });
      } else {
        await fetchApi('/api/v1/logs/eod', {
          method: 'POST',
          body: JSON.stringify({
            idempotencyKey,
            discordId: '100000000000000004',
            displayName: 'Kabir Verma',
            summary: simSummary,
            tasks: [
              {
                clientCode: simClient,
                title: simTitle,
                status: 'IN_REVIEW',
                progressPct: 90,
                hoursSpent: 4,
              },
            ],
          }),
        });
      }
      await loadAll();
    } finally {
      setSimSubmitting(false);
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Agency Pulse Cockpit</h1>
          <p className="text-sm text-slate-400">
            Real-time Discord SOD/EOD ingestion, SLA bottleneck detection &amp; live client tracking.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900 border border-slate-800 text-xs">
          <Radio
            className={`w-3.5 h-3.5 ${
              sseStatus === 'live' ? 'text-emerald-400 animate-pulse' : 'text-amber-400'
            }`}
          />
          <span className="text-slate-300">
            SSE Stream: <strong className="uppercase">{sseStatus}</strong>
          </span>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4">
          <div className="text-xs uppercase tracking-wider text-slate-400">Active Clients</div>
          <div className="text-2xl font-bold text-white mt-1">{clients.length}</div>
          <div className="text-xs text-slate-400 mt-1">{totalTasks} active sprint deliverables</div>
        </div>

        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4">
          <div className="text-xs uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Completed Deliverables
          </div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">
            {completedTasks} / {totalTasks}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {totalTasks ? Math.round((completedTasks / totalTasks) * 100) : 0}% sprint completion
          </div>
        </div>

        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4">
          <div className="text-xs uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400" /> Internal SLA Delays
          </div>
          <div className="text-2xl font-bold text-rose-400 mt-1">{internalBlockers}</div>
          <div className="text-xs text-slate-400 mt-1">Requires internal team unblock</div>
        </div>

        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4">
          <div className="text-xs uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-400" /> Client-Side Dependencies
          </div>
          <div className="text-2xl font-bold text-amber-400 mt-1">{clientSideBlockers}</div>
          <div className="text-xs text-slate-400 mt-1">Waiting on client footage / approval</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Delayed & Blocked Tasks */}
        <div className="lg:col-span-2 rounded-xl bg-slate-900/80 border border-slate-800 p-5">
          <h2 className="text-base font-semibold text-white mb-4">Delayed &amp; Blocked Deliverables</h2>
          {delayed.length === 0 ? (
            <p className="text-sm text-slate-400">Zero delayed tasks right now.</p>
          ) : (
            <div className="space-y-3">
              {delayed.map((t) => (
                <div
                  key={t.id}
                  className="p-3.5 rounded-lg bg-slate-950/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300">
                        {t.clientCode}
                      </span>
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded ${
                          t.blockerType === 'CLIENT_DEPENDENCY'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {t.blockerType}
                      </span>
                      <span className="text-xs text-slate-400">Tier {t.slaEscalationLevel}</span>
                    </div>
                    <div className="font-medium text-slate-100 mt-1">{t.title}</div>
                    {t.blockerReason && (
                      <div className="text-xs text-slate-400 mt-0.5">{t.blockerReason}</div>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-medium text-slate-200">{t.assigneeName}</div>
                    <div className="text-[11px] text-slate-500">{t.assigneeRole}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Interactive Discord Simulator */}
        <div className="rounded-xl bg-slate-900/80 border border-indigo-500/30 p-5">
          <h2 className="text-base font-semibold text-white mb-1">Live Pipeline Simulator</h2>
          <p className="text-xs text-slate-400 mb-4">
            Simulates a Discord <code>/sod</code> or <code>/eod</code> submission into Fastify + BullMQ + SSE.
          </p>
          <form onSubmit={handleSimulateSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {(['SOD', 'EOD'] as const).map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => setSimType(t)}
                  className={`py-1.5 rounded-lg text-xs font-semibold border ${
                    simType === t
                      ? 'bg-indigo-600 border-indigo-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  /{t.toLowerCase()} Update
                </button>
              ))}
            </div>
            <div>
              <label className="text-xs text-slate-400">Client Code</label>
              <select
                value={simClient}
                onChange={(e) => setSimClient(e.target.value)}
                className="w-full mt-1 rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-slate-100"
              >
                <option value="VELOX_FIT">VELOX_FIT</option>
                <option value="NOVA_SKIN">NOVA_SKIN</option>
                <option value="FINSTACK_AI">FINSTACK_AI</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400">Deliverable Title</label>
              <input
                value={simTitle}
                onChange={(e) => setSimTitle(e.target.value)}
                className="w-full mt-1 rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-slate-100"
                required
              />
            </div>
            <div>
              <label className="text-xs text-slate-400">Summary</label>
              <textarea
                rows={2}
                value={simSummary}
                onChange={(e) => setSimSummary(e.target.value)}
                className="w-full mt-1 rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-slate-100"
                required
              />
            </div>
            <button
              type="submit"
              disabled={simSubmitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-semibold text-white transition disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {simSubmitting ? 'Dispatching...' : `Dispatch /${simType.toLowerCase()} Event`}
            </button>
          </form>
        </div>
      </div>

      {/* Recent SOD/EOD Feed */}
      <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-5">
        <h2 className="text-base font-semibold text-white mb-4">Recent SOD &amp; EOD Feed</h2>
        <div className="space-y-2.5">
          {logs.map((log) => (
            <div
              key={log.id}
              className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 flex items-start justify-between gap-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                      log.type === 'SOD'
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'bg-purple-500/20 text-purple-300'
                    }`}
                  >
                    {log.type}
                  </span>
                  <span className="text-sm font-semibold text-slate-100">{log.userName}</span>
                  <span className="text-xs text-slate-500">{log.userRole}</span>
                </div>
                <p className="text-sm text-slate-300 mt-1">{log.summary}</p>
              </div>
              <span className="text-xs text-slate-500 shrink-0">{log.logDate}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
