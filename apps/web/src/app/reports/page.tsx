'use client';

import { useEffect, useState } from 'react';
import { fetchApi } from '@/lib/api';
import { Sparkles, Download, RefreshCw } from 'lucide-react';
import type { WeeklyAIReport } from '@socialvert/shared';

interface ReportRecord {
  id: string;
  periodStart: string;
  periodEnd: string;
  modelUsed: string;
  tokensUsed: number;
  markdownSummary: string;
  reportJson: WeeklyAIReport;
  createdAt: string;
}

export default function ReportsPage() {
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [generating, setGenerating] = useState(false);

  const loadReports = () => {
    fetchApi<{ reports: ReportRecord[] }>('/api/v1/reports/weekly')
      .then((res) => setReports(res.reports))
      .catch(() => {});
  };

  useEffect(() => {
    loadReports();
  }, []);

  async function handleGenerate() {
    setGenerating(true);
    try {
      await fetchApi('/api/v1/reports/weekly/generate', {
        method: 'POST',
        body: JSON.stringify({ forceRefresh: true }),
      });
      setTimeout(() => {
        loadReports();
        setGenerating(false);
      }, 1500);
    } catch {
      setGenerating(false);
    }
  }

  function handleDownloadMarkdown(r: ReportRecord) {
    const blob = new Blob([r.markdownSummary], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `socialvert-weekly-report-${r.periodStart}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const latest = reports[0];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">AI Weekly Insights</h1>
          <p className="text-sm text-slate-400">
            Map-Reduce synthesized blocker root causes, client risk scoring &amp; operational fixes.
          </p>
        </div>

        <div className="flex gap-2">
          {latest && (
            <button
              onClick={() => handleDownloadMarkdown(latest)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              <Download className="w-4 h-4" /> Export Markdown
            </button>
          )}
          <button
            onClick={handleGenerate}
            disabled={generating}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
            {generating ? 'Synthesizing...' : 'Generate Weekly AI Report'}
          </button>
        </div>
      </div>

      {!latest ? (
        <div className="rounded-xl bg-slate-900 border border-slate-800 p-8 text-center text-slate-400">
          No reports generated yet. Click &ldquo;Generate Weekly AI Report&rdquo;.
        </div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-xl bg-slate-900/90 border border-indigo-500/30 p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 text-indigo-300 font-semibold">
                <Sparkles className="w-4 h-4" /> Executive Summary
              </span>
              <span>Model: {latest.modelUsed} • {latest.tokensUsed} tokens</span>
            </div>
            <p className="text-slate-100 leading-relaxed">{latest.reportJson.executiveSummary}</p>
            <p className="text-sm text-slate-400 pt-1">{latest.reportJson.teamMetricsNarrative}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-5 space-y-3">
              <h2 className="text-base font-semibold text-white">Top Recurring Blockers</h2>
              {latest.reportJson.topBlockers.map((b, idx) => (
                <div key={idx} className="p-3.5 rounded-lg bg-slate-950/70 border border-slate-800 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-rose-300">{b.category}</span>
                    <span className="text-xs text-slate-400">Owner: {b.ownerRole}</span>
                  </div>
                  <p className="text-xs text-slate-300">{b.rootCauseSummary}</p>
                  <p className="text-xs text-emerald-400 font-medium">Fix: {b.recommendedFix}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-5 space-y-3">
              <h2 className="text-base font-semibold text-white">Client Risk Radar</h2>
              {latest.reportJson.clientRisks.map((cr, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-lg bg-slate-950/70 border border-slate-800 flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold text-white">{cr.clientCode}</div>
                    <p className="text-xs text-slate-400 mt-0.5">{cr.reason}</p>
                  </div>
                  <span
                    className={`text-xs font-bold px-2 py-0.5 rounded shrink-0 ${
                      cr.riskLevel === 'HIGH'
                        ? 'bg-rose-500/20 text-rose-300'
                        : cr.riskLevel === 'MEDIUM'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    {cr.riskLevel}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-5">
            <h2 className="text-base font-semibold text-white mb-3">Action Items for Next Week</h2>
            <ul className="space-y-2 text-sm text-slate-200 list-disc pl-5">
              {latest.reportJson.actionItemsForNextWeek.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
