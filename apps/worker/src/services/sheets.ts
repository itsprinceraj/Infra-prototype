import { google } from 'googleapis';
import { getDb, dailyLogs, tasks, clients, users, aiReports, eq, desc } from '@socialvert/db';
import { withExponentialRetry } from '@socialvert/shared';
import pino from 'pino';

const logger = pino({ name: 'sheets-sync' });

export interface SheetBatchPayload {
  spreadsheetId: string;
  tabs: {
    Daily_SOD_EOD: (string | number)[][];
    Client_Progress: (string | number)[][];
    Delayed_Tasks: (string | number)[][];
    Weekly_KPIs: (string | number)[][];
  };
}

export async function buildSheetsProjectionPayload(
  spreadsheetId = process.env.GOOGLE_SPREADSHEET_ID ?? 'offline-mock-sheet'
): Promise<SheetBatchPayload> {
  const db = getDb();

  const [allUsers, allClients, allTasks, recentLogs, latestReports] = await Promise.all([
    db.select().from(users),
    db.select().from(clients),
    db.select().from(tasks),
    db.select().from(dailyLogs).orderBy(desc(dailyLogs.createdAt)).limit(200),
    db.select().from(aiReports).orderBy(desc(aiReports.createdAt)).limit(5),
  ]);

  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const clientMap = new Map(allClients.map((c) => [c.id, c]));

  // Tab 1: Daily_SOD_EOD
  const dailyRows: (string | number)[][] = [
    ['Date', 'Employee', 'Role', 'Log Type', 'Client', 'Tasks', 'Summary', 'Blockers', 'Synced At'],
  ];
  for (const log of recentLogs) {
    const u = userMap.get(log.userId);
    const items = log.structuredPayload ?? [];
    const clientCodes = [...new Set(items.map((i) => i.clientCode))].join(', ') || '-';
    const taskTitles = items.map((i) => `${i.title} (${i.status ?? 'PLANNED'})`).join(' | ');
    dailyRows.push([
      log.logDate,
      u?.fullName ?? log.userId,
      u?.role ?? 'UNKNOWN',
      log.type,
      clientCodes,
      taskTitles,
      log.summary,
      log.blockersRaw ?? 'None',
      new Date().toISOString(),
    ]);
  }

  // Tab 2: Client_Progress
  const clientRows: (string | number)[][] = [
    ['Client Code', 'Client Name', 'Task Title', 'Category', 'Assignee', 'Status', 'Progress %', 'Due At', 'Blocker Attribution'],
  ];
  for (const t of allTasks) {
    const c = clientMap.get(t.clientId);
    const u = userMap.get(t.assigneeId);
    clientRows.push([
      c?.code ?? 'N/A',
      c?.name ?? 'N/A',
      t.title,
      t.category,
      u?.fullName ?? 'Unassigned',
      t.status,
      `${t.progressPct}%`,
      t.dueAt.toISOString(),
      t.blockerType,
    ]);
  }

  // Tab 3: Delayed_Tasks
  const delayedRows: (string | number)[][] = [
    ['Client Code', 'Task Title', 'Assignee', 'Role', 'Status', 'Attribution', 'Blocker Reason', 'Escalation Level', 'Due At'],
  ];
  for (const t of allTasks.filter((item) => item.status === 'DELAYED' || item.status === 'BLOCKED')) {
    const c = clientMap.get(t.clientId);
    const u = userMap.get(t.assigneeId);
    delayedRows.push([
      c?.code ?? 'N/A',
      t.title,
      u?.fullName ?? 'Unassigned',
      u?.role ?? 'UNKNOWN',
      t.status,
      t.blockerType,
      t.blockerReason ?? 'No reason logged',
      `Tier ${t.slaEscalationLevel}`,
      t.dueAt.toISOString(),
    ]);
  }

  // Tab 4: Weekly_KPIs
  const weeklyRows: (string | number)[][] = [
    ['Client Code', 'Health Score', 'Total Tasks', 'Completed', 'Delayed/Blocked', 'Video Quota', 'Script Quota', 'Latest AI Summary'],
  ];
  const latestSummary =
    (latestReports[0]?.reportJson as { executiveSummary?: string } | undefined)?.executiveSummary ??
    'Pending weekly synthesis';
  for (const c of allClients) {
    const cTasks = allTasks.filter((t) => t.clientId === c.id);
    const completed = cTasks.filter((t) => t.status === 'COMPLETED').length;
    const delayed = cTasks.filter((t) => t.status === 'DELAYED' || t.status === 'BLOCKED').length;
    weeklyRows.push([
      c.code,
      c.healthScore,
      cTasks.length,
      completed,
      delayed,
      c.monthlyVideoQuota,
      c.monthlyScriptQuota,
      latestSummary,
    ]);
  }

  return {
    spreadsheetId,
    tabs: {
      Daily_SOD_EOD: dailyRows,
      Client_Progress: clientRows,
      Delayed_Tasks: delayedRows,
      Weekly_KPIs: weeklyRows,
    },
  };
}

export async function syncToGoogleSheets() {
  const payload = await buildSheetsProjectionPayload();
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  const spreadsheetId = process.env.GOOGLE_SPREADSHEET_ID;

  if (!email || !privateKey || !spreadsheetId) {
    logger.info(
      {
        mode: 'offline-projection-mock',
        rowsPrepared: {
          Daily_SOD_EOD: payload.tabs.Daily_SOD_EOD.length,
          Client_Progress: payload.tabs.Client_Progress.length,
          Delayed_Tasks: payload.tabs.Delayed_Tasks.length,
          Weekly_KPIs: payload.tabs.Weekly_KPIs.length,
        },
      },
      'Google Sheets credentials not configured; verified coalesced batch payload locally'
    );
    return { mode: 'mock', payload };
  }

  const auth = new google.auth.JWT({
    email,
    key: privateKey,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });

  const sheets = google.sheets({ version: 'v4', auth });

  await withExponentialRetry(
    async () => {
      await sheets.spreadsheets.values.batchUpdate({
        spreadsheetId,
        requestBody: {
          valueInputOption: 'USER_ENTERED',
          data: [
            { range: 'Daily_SOD_EOD!A1', values: payload.tabs.Daily_SOD_EOD },
            { range: 'Client_Progress!A1', values: payload.tabs.Client_Progress },
            { range: 'Delayed_Tasks!A1', values: payload.tabs.Delayed_Tasks },
            { range: 'Weekly_KPIs!A1', values: payload.tabs.Weekly_KPIs },
          ],
        },
      });
    },
    { maxAttempts: 4, baseDelayMs: 1500 }
  );

  const db = getDb();
  await db
    .update(dailyLogs)
    .set({ syncedToSheetsAt: new Date() })
    .where(eq(dailyLogs.syncedToSheetsAt, null as unknown as Date));

  logger.info({ spreadsheetId }, 'Synced all 4 projection tabs via coalesced batchUpdate');
  return { mode: 'live', payload };
}
