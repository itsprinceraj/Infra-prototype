'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity, Briefcase, Users, Sparkles } from 'lucide-react';

const navItems = [
  { href: '/', label: 'Agency Pulse', icon: Activity },
  { href: '/clients', label: 'Client Progress', icon: Briefcase },
  { href: '/team', label: 'Team Productivity', icon: Users },
  { href: '/reports', label: 'AI Weekly Insights', icon: Sparkles },
];

export function SidebarNav() {
  const pathname = usePathname();

  return (
    <aside className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-slate-800 bg-slate-950/90 p-5 flex flex-col justify-between">
      <div>
        <div className="flex items-center gap-2.5 mb-8">
          <div className="h-9 w-9 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-white shadow-lg shadow-indigo-500/30">
            SV
          </div>
          <div>
            <div className="font-bold text-slate-100 leading-tight">Socialvert Ops</div>
            <div className="text-xs text-slate-400">Productivity &amp; AI Cockpit</div>
          </div>
        </div>

        <nav className="space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition ${
                  active
                    ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/40'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="hidden md:block pt-6 border-t border-slate-800/80 text-xs text-slate-500 space-y-1">
        <div className="flex items-center gap-2 text-emerald-400">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          Event-Driven Pipeline Ready
        </div>
        <div>Postgres • Redis • BullMQ • AI</div>
      </div>
    </aside>
  );
}
