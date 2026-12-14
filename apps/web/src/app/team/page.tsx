'use client';

import { useEffect, useState } from 'react';
import { fetchApi } from '@/lib/api';

interface TeamMember {
  id: string;
  fullName: string;
  role: string;
  timezone: string;
  hasSodToday: boolean;
  hasEodToday: boolean;
  metrics: {
    activeTasks: number;
    completedTasks: number;
    internalDelayed: number;
    clientBlocked: number;
    totalHoursLogged: number;
    onTimeRatePct: number;
  };
}

export default function TeamPage() {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [roleFilter, setRoleFilter] = useState<string>('ALL');

  useEffect(() => {
    fetchApi<{ members: TeamMember[] }>('/api/v1/team/productivity')
      .then((res) => setMembers(res.members))
      .catch(() => {});
  }, []);

  const filtered = members.filter((m) => (roleFilter === 'ALL' ? true : m.role === roleFilter));

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Team Productivity</h1>
          <p className="text-sm text-slate-400">
            Role-aware performance across Content Strategists &amp; Video Editors (excluding client-side holds).
          </p>
        </div>

        <div className="flex gap-2 flex-wrap">
          {['ALL', 'CONTENT_STRATEGIST', 'VIDEO_EDITOR', 'ACCOUNT_LEAD'].map((r) => (
            <button
              key={r}
              onClick={() => setRoleFilter(r)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                roleFilter === r
                  ? 'bg-indigo-600 border-indigo-500 text-white'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              {r.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/80">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-950 text-xs uppercase text-slate-400">
            <tr>
              <th className="px-4 py-3">Member</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Today SOD / EOD</th>
              <th className="px-4 py-3">Active / Done</th>
              <th className="px-4 py-3">Client Holds</th>
              <th className="px-4 py-3">Hours Logged</th>
              <th className="px-4 py-3">On-Time SLA</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {filtered.map((m) => (
              <tr key={m.id} className="hover:bg-slate-950/50">
                <td className="px-4 py-3 font-medium text-white">
                  {m.fullName}
                  <div className="text-xs text-slate-500">{m.timezone}</div>
                </td>
                <td className="px-4 py-3 text-xs text-slate-300">{m.role}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-1.5">
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded font-semibold ${
                        m.hasSodToday ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      SOD {m.hasSodToday ? '✓' : '—'}
                    </span>
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded font-semibold ${
                        m.hasEodToday ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      EOD {m.hasEodToday ? '✓' : '—'}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3 text-slate-200">
                  {m.metrics.activeTasks} active / {m.metrics.completedTasks} done
                </td>
                <td className="px-4 py-3 text-amber-400">{m.metrics.clientBlocked}</td>
                <td className="px-4 py-3 text-slate-200">{m.metrics.totalHoursLogged}h</td>
                <td className="px-4 py-3 font-bold text-emerald-400">{m.metrics.onTimeRatePct}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
