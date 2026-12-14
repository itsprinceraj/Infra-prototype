'use client';

import { useEffect, useState } from 'react';
import { fetchApi } from '@/lib/api';

interface ClientOverview {
  id: string;
  code: string;
  name: string;
  accountLead: string;
  healthScore: number;
  monthlyVideoQuota: number;
  monthlyScriptQuota: number;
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

export default function ClientsPage() {
  const [clients, setClients] = useState<ClientOverview[]>([]);

  useEffect(() => {
    fetchApi<{ clients: ClientOverview[] }>('/api/v1/clients/overview')
      .then((res) => setClients(res.clients))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-white">Client Progress Matrix</h1>
        <p className="text-sm text-slate-400">
          Client-wise deliverable completion, health scorecards, and bottleneck attribution.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {clients.map((c) => (
          <div key={c.id} className="rounded-xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300">
                  {c.code}
                </span>
                <h2 className="text-lg font-bold text-white mt-1.5">{c.name}</h2>
                <div className="text-xs text-slate-400">Lead: {c.accountLead}</div>
              </div>
              <div
                className={`text-lg font-extrabold px-2.5 py-1 rounded-lg ${
                  c.healthScore >= 85
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : c.healthScore >= 75
                      ? 'bg-amber-500/15 text-amber-400'
                      : 'bg-rose-500/15 text-rose-400'
                }`}
              >
                {c.healthScore}%
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Sprint Progress</span>
                <span>{c.metrics.avgProgressPct}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-indigo-500 rounded-full"
                  style={{ width: `${c.metrics.avgProgressPct}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center pt-2 border-t border-slate-800">
              <div>
                <div className="text-base font-bold text-emerald-400">{c.metrics.completed}</div>
                <div className="text-[11px] text-slate-400">Done</div>
              </div>
              <div>
                <div className="text-base font-bold text-sky-400">{c.metrics.inProgress}</div>
                <div className="text-[11px] text-slate-400">Active</div>
              </div>
              <div>
                <div className="text-base font-bold text-rose-400">{c.metrics.delayed}</div>
                <div className="text-[11px] text-slate-400">Delayed</div>
              </div>
            </div>

            <div className="text-xs text-slate-400 flex justify-between pt-2 border-t border-slate-800">
              <span>Monthly Quota: {c.monthlyVideoQuota} Videos / {c.monthlyScriptQuota} Scripts</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
