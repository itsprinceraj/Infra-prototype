import OpenAI from 'openai';
import {
  BlockerClassificationSchema,
  WeeklyAIReportSchema,
  hashCanonicalPayload,
  getLocalDateString,
  type BlockerClassification,
  type WeeklyAIReport,
} from '@socialvert/shared';
import { getDb, tasks, clients, users, dailyLogs, aiReports, eq, desc } from '@socialvert/db';
import pino from 'pino';

const logger = pino({ name: 'ai-service' });

function getOpenAIClient(): OpenAI | null {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  return new OpenAI({ apiKey: key });
}

export async function classifyBlockerWithAI(params: {
  logId: string;
  userName: string;
  role: string;
  blockersRaw: string;
}): Promise<BlockerClassification> {
  const client = getOpenAIClient();
  const text = params.blockersRaw.toLowerCase();

  if (!client) {
    // Deterministic offline heuristic classifier matching BlockerClassificationSchema
    const isClientMissing = text.includes('footage') || text.includes('asset') || text.includes('drive');
    const isApproval = text.includes('approval') || text.includes('confirm') || text.includes('pricing');
    const isRender = text.includes('render') || text.includes('premiere') || text.includes('crash');

    const category = isClientMissing
      ? 'MISSING_CLIENT_ASSETS'
      : isApproval
        ? 'CLIENT_APPROVAL_DELAY'
        : isRender
          ? 'RENDER_TECH_ISSUE'
          : 'UNCLEAR_BRIEF';

    const result: BlockerClassification = {
      category,
      severity: isRender || isClientMissing ? 4 : 3,
      attribution: isClientMissing || isApproval ? 'CLIENT_DEPENDENCY' : isRender ? 'TOOLING' : 'INTERNAL',
      suggestedNextAction: isClientMissing
        ? 'Account Lead to ping client for raw asset drive link within 2 hours.'
        : isApproval
          ? 'Send 2-option approval nudge in client Slack/WhatsApp to unblock calendar.'
          : 'Switch to proxy/ProRes workflow and reassign backup render slot if needed.',
    };
    return BlockerClassificationSchema.parse(result);
  }

  const fastModel = process.env.AI_FAST_MODEL ?? 'gpt-4o-mini';
  const completion = await client.chat.completions.create({
    model: fastModel,
    temperature: 0.1,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content:
          'You are an operations AI for a social media & video production agency. Classify the blocker strictly as JSON with keys: category (MISSING_CLIENT_ASSETS|CLIENT_APPROVAL_DELAY|SCOPE_CREEP|RENDER_TECH_ISSUE|CAPACITY_OVERLOAD|UNCLEAR_BRIEF), severity (1-5 int), attribution (INTERNAL|CLIENT_DEPENDENCY|TOOLING), suggestedNextAction (concise string <=300 chars).',
      },
      {
        role: 'user',
        content: `Member: ${params.userName} (${params.role})\nBlocker: ${params.blockersRaw}`,
      },
    ],
  });

  const rawJson = JSON.parse(completion.choices[0]?.message?.content ?? '{}');
  return BlockerClassificationSchema.parse(rawJson);
}

export async function generateWeeklyReportWithMapReduce(forceRefresh = false) {
  const db = getDb();
  const [allClients, allTasks, allUsers, recentLogs] = await Promise.all([
    db.select().from(clients),
    db.select().from(tasks),
    db.select().from(users),
    db.select().from(dailyLogs).orderBy(desc(dailyLogs.createdAt)).limit(150),
  ]);

  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const clientMap = new Map(allClients.map((c) => [c.id, c]));

  // MAP PHASE: Compress raw tasks & logs into minimal canonical statistics
  const compressedStats = allClients.map((c) => {
    const cTasks = allTasks.filter((t) => t.clientId === c.id);
    const blocked = cTasks.filter((t) => t.status === 'DELAYED' || t.status === 'BLOCKED');
    return {
      clientCode: c.code,
      healthScore: c.healthScore,
      total: cTasks.length,
      completed: cTasks.filter((t) => t.status === 'COMPLETED').length,
      delayedCount: blocked.length,
      clientSideDelays: blocked.filter((t) => t.blockerType === 'CLIENT_DEPENDENCY').length,
      internalDelays: blocked.filter((t) => t.blockerType !== 'CLIENT_DEPENDENCY').length,
      blockers: blocked.map((b) => ({
        title: b.title,
        attribution: b.blockerType,
        reason: b.blockerReason ?? 'Unspecified',
        assigneeRole: userMap.get(b.assigneeId)?.role ?? 'UNKNOWN',
      })),
    };
  });

  const strategistTasks = allTasks.filter((t) => userMap.get(t.assigneeId)?.role === 'CONTENT_STRATEGIST');
  const editorTasks = allTasks.filter((t) => userMap.get(t.assigneeId)?.role === 'VIDEO_EDITOR');

  const mapPayload = {
    clients: compressedStats,
    roleStats: {
      strategists: {
        total: strategistTasks.length,
        completed: strategistTasks.filter((t) => t.status === 'COMPLETED').length,
      },
      editors: {
        total: editorTasks.length,
        completed: editorTasks.filter((t) => t.status === 'COMPLETED').length,
      },
    },
    logsCount: recentLogs.length,
  };

  const inputHash = hashCanonicalPayload(mapPayload, 'weekly-v2');

  if (!forceRefresh) {
    const [cached] = await db
      .select()
      .from(aiReports)
      .where(eq(aiReports.inputHash, inputHash))
      .limit(1);
    if (cached) {
      logger.info({ inputHash }, 'Returning cached Weekly AI Report ($0 LLM cost)');
      return { cached: true, report: cached };
    }
  }

  let reportData: WeeklyAIReport;
  let modelUsed = 'deterministic-map-reduce-fallback';
  let tokensUsed = 0;

  const client = getOpenAIClient();
  if (client) {
    const execModel = process.env.AI_EXEC_MODEL ?? 'gpt-4o';
    const completion = await client.chat.completions.create({
      model: execModel,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You are an Agency Operations Director AI. Given compressed Map-Phase JSON metrics for Socialvert (Content Strategists + Video Editors), output STRICT JSON matching: { executiveSummary (<=600 chars), teamMetricsNarrative, topBlockers: [{ category, affectedClients, occurrenceCount, rootCauseSummary, recommendedFix, ownerRole }], clientRisks: [{ clientCode, riskLevel (LOW|MEDIUM|HIGH), reason }], actionItemsForNextWeek (3-7 items) }.',
        },
        {
          role: 'user',
          content: JSON.stringify(mapPayload),
        },
      ],
    });
    const parsed = JSON.parse(completion.choices[0]?.message?.content ?? '{}');
    reportData = WeeklyAIReportSchema.parse(parsed);
    modelUsed = execModel;
    tokensUsed = completion.usage?.total_tokens ?? 0;
  } else {
    // Deterministic local synthesis when no API key is configured
    const totalTasks = allTasks.length || 1;
    const completedTotal = allTasks.filter((t) => t.status === 'COMPLETED').length;
    const delayedTotal = allTasks.filter((t) => t.status === 'DELAYED' || t.status === 'BLOCKED').length;
    const clientDepTotal = allTasks.filter(
      (t) => (t.status === 'DELAYED' || t.status === 'BLOCKED') && t.blockerType === 'CLIENT_DEPENDENCY'
    ).length;

    const topClientWithIssues = [...compressedStats].sort((a, b) => b.delayedCount - a.delayedCount)[0];

    reportData = WeeklyAIReportSchema.parse({
      executiveSummary: `Tracked ${allTasks.length} deliverables across ${allClients.length} clients (${Math.round((completedTotal / totalTasks) * 100)}% completed, ${delayedTotal} delayed/blocked). ${clientDepTotal} blockers stem from client asset/approval dependencies.`,
      teamMetricsNarrative: `Content Strategists completed ${mapPayload.roleStats.strategists.completed}/${mapPayload.roleStats.strategists.total} tasks while Video Editors completed ${mapPayload.roleStats.editors.completed}/${mapPayload.roleStats.editors.total} cuts across ${recentLogs.length} logged SOD/EOD entries.`,
      topBlockers: [
        {
          category: clientDepTotal > 0 ? 'MISSING_CLIENT_ASSETS' : 'CAPACITY_OVERLOAD',
          affectedClients: topClientWithIssues ? [topClientWithIssues.clientCode] : ['GENERAL'],
          occurrenceCount: Math.max(1, delayedTotal),
          rootCauseSummary:
            topClientWithIssues && topClientWithIssues.blockers[0]
              ? topClientWithIssues.blockers[0].reason
              : 'Delayed handoffs between scripting and editing stages.',
          recommendedFix:
            'Enforce T-48h client footage/approval cutoff and pre-assign backup editing capacity for critical deadlines.',
          ownerRole: clientDepTotal > 0 ? 'ACCOUNT_LEAD' : 'VIDEO_EDITOR',
        },
      ],
      clientRisks: compressedStats.map((c) => ({
        clientCode: c.clientCode,
        riskLevel: c.delayedCount >= 2 ? 'HIGH' : c.delayedCount === 1 ? 'MEDIUM' : 'LOW',
        reason:
          c.delayedCount > 0
            ? `${c.delayedCount} task(s) delayed/blocked (${c.clientSideDelays} client-side, ${c.internalDelays} internal).`
            : 'All deliverables tracking on schedule.',
      })),
      actionItemsForNextWeek: [
        'Run automated T-48h asset checklist ping for clients with pending raw footage.',
        'Review internal render/revision SLA bottlenecks during Monday morning standup.',
        'Target >=95% SOD/EOD compliance across both Content Strategists and Video Editors.',
      ],
    });
  }

  const today = getLocalDateString();
  const markdownSummary = [
    `## Weekly Operations Brief (${today})`,
    reportData.executiveSummary,
    `\n### Team Velocity\n${reportData.teamMetricsNarrative}`,
    `\n### Next Week Action Items\n${reportData.actionItemsForNextWeek.map((a) => `- ${a}`).join('\n')}`,
  ].join('\n');

  const [saved] = await db
    .insert(aiReports)
    .values({
      scope: 'WEEKLY_TEAM',
      periodStart: today,
      periodEnd: today,
      clientId: clientMap.size === 1 ? allClients[0]?.id ?? null : null,
      inputHash,
      reportJson: reportData,
      markdownSummary,
      modelUsed,
      tokensUsed,
    })
    .returning();

  return { cached: false, report: saved };
}
