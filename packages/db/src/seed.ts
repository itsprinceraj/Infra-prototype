import { getDb, closeDb, users, clients, tasks, dailyLogs, aiReports } from './index.js';
import { getLocalDateString, hashCanonicalPayload } from '@socialvert/shared';
import { eq } from 'drizzle-orm';

async function seed() {
  const db = getDb();
  console.log('Seeding Socialvert Ops database...');

  const seedUsers = [
    {
      discordId: '100000000000000001',
      fullName: 'Aarav Mehta',
      email: 'aarav@socialvert.io',
      role: 'ACCOUNT_LEAD' as const,
      timezone: 'Asia/Kolkata',
    },
    {
      discordId: '100000000000000002',
      fullName: 'Priya Sharma',
      email: 'priya@socialvert.io',
      role: 'CONTENT_STRATEGIST' as const,
      timezone: 'Asia/Kolkata',
    },
    {
      discordId: '100000000000000003',
      fullName: 'Rohan Nair',
      email: 'rohan@socialvert.io',
      role: 'CONTENT_STRATEGIST' as const,
      timezone: 'America/New_York',
    },
    {
      discordId: '100000000000000004',
      fullName: 'Kabir Verma',
      email: 'kabir@socialvert.io',
      role: 'VIDEO_EDITOR' as const,
      timezone: 'Asia/Kolkata',
    },
    {
      discordId: '100000000000000005',
      fullName: 'Ananya Roy',
      email: 'ananya@socialvert.io',
      role: 'VIDEO_EDITOR' as const,
      timezone: 'Asia/Kolkata',
    },
  ];

  for (const u of seedUsers) {
    await db
      .insert(users)
      .values(u)
      .onConflictDoUpdate({
        target: users.discordId,
        set: { fullName: u.fullName, role: u.role, timezone: u.timezone },
      });
  }

  const allUsers = await db.select().from(users);
  const byDiscord = new Map(allUsers.map((u) => [u.discordId, u]));
  const lead = byDiscord.get('100000000000000001')!;
  const priya = byDiscord.get('100000000000000002')!;
  const rohan = byDiscord.get('100000000000000003')!;
  const kabir = byDiscord.get('100000000000000004')!;
  const ananya = byDiscord.get('100000000000000005')!;

  const seedClients = [
    {
      code: 'VELOX_FIT',
      name: 'Velox Fitness Co.',
      accountLeadId: lead.id,
      monthlyVideoQuota: 20,
      monthlyScriptQuota: 20,
      healthScore: 92,
    },
    {
      code: 'NOVA_SKIN',
      name: 'Nova Skincare Lab',
      accountLeadId: lead.id,
      monthlyVideoQuota: 16,
      monthlyScriptQuota: 16,
      healthScore: 76,
    },
    {
      code: 'FINSTACK_AI',
      name: 'FinStack SaaS',
      accountLeadId: lead.id,
      monthlyVideoQuota: 12,
      monthlyScriptQuota: 15,
      healthScore: 84,
    },
  ];

  for (const c of seedClients) {
    await db
      .insert(clients)
      .values(c)
      .onConflictDoUpdate({
        target: clients.code,
        set: { name: c.name, healthScore: c.healthScore },
      });
  }

  const allClients = await db.select().from(clients);
  const byCode = new Map(allClients.map((c) => [c.code, c]));
  const velox = byCode.get('VELOX_FIT')!;
  const nova = byCode.get('NOVA_SKIN')!;
  const finstack = byCode.get('FINSTACK_AI')!;

  const existingTasks = await db.select().from(tasks);
  if (existingTasks.length === 0) {
    const now = Date.now();
    const h = (hrs: number) => new Date(now + hrs * 3600_000);

    await db.insert(tasks).values([
      {
        clientId: velox.id,
        assigneeId: priya.id,
        title: 'Write 5 Hook Variants for Whey Launch Reels',
        category: 'SCRIPT',
        status: 'COMPLETED',
        progressPct: 100,
        estimatedHours: '4.00',
        actualHours: '3.50',
        dueAt: h(-12),
        completedAt: h(-14),
      },
      {
        clientId: velox.id,
        assigneeId: kabir.id,
        title: 'Edit Reel #14 – Pre-Workout Split-Screen Cut',
        category: 'VIDEO_EDIT',
        status: 'IN_REVIEW',
        progressPct: 90,
        estimatedHours: '5.00',
        actualHours: '4.50',
        dueAt: h(6),
      },
      {
        clientId: velox.id,
        assigneeId: kabir.id,
        title: 'Motion Graphics & Captions for Reel #15',
        category: 'VIDEO_EDIT',
        status: 'IN_PROGRESS',
        progressPct: 60,
        estimatedHours: '4.00',
        actualHours: '2.50',
        dueAt: h(14),
      },
      {
        clientId: nova.id,
        assigneeId: rohan.id,
        title: 'December Skincare Carousel & Reel Calendar',
        category: 'CALENDAR',
        status: 'DELAYED',
        blockerType: 'CLIENT_DEPENDENCY',
        blockerReason: 'Waiting on founder to confirm Q4 hero serum SKU pricing',
        progressPct: 65,
        estimatedHours: '6.00',
        actualHours: '4.00',
        dueAt: h(-8),
        lastProgressAt: h(-26),
        slaEscalationLevel: 2,
      },
      {
        clientId: nova.id,
        assigneeId: ananya.id,
        title: 'Color Grade & SFX Pass – Glow Serum UGC #08',
        category: 'VIDEO_EDIT',
        status: 'BLOCKED',
        blockerType: 'CLIENT_DEPENDENCY',
        blockerReason: 'Missing 4K B-roll raw footage link from Nova brand drive',
        progressPct: 35,
        estimatedHours: '5.00',
        actualHours: '2.00',
        dueAt: h(-5),
        lastProgressAt: h(-18),
        slaEscalationLevel: 1,
      },
      {
        clientId: nova.id,
        assigneeId: ananya.id,
        title: 'V2 Revision – Dermatologist Q&A Short',
        category: 'REVISION',
        status: 'IN_PROGRESS',
        progressPct: 50,
        estimatedHours: '2.50',
        actualHours: '1.25',
        dueAt: h(5),
      },
      {
        clientId: finstack.id,
        assigneeId: priya.id,
        title: 'SaaS Founder Podcast Clipping Script Batch (x4)',
        category: 'SCRIPT',
        status: 'COMPLETED',
        progressPct: 100,
        estimatedHours: '5.00',
        actualHours: '4.75',
        dueAt: h(-20),
        completedAt: h(-22),
      },
      {
        clientId: finstack.id,
        assigneeId: kabir.id,
        title: 'LinkedIn Product Walkthrough Cut + Kinetic Type',
        category: 'VIDEO_EDIT',
        status: 'DELAYED',
        blockerType: 'INTERNAL',
        blockerReason: 'Premiere Pro After Effects dynamic link crash during 4K export',
        progressPct: 80,
        estimatedHours: '6.00',
        actualHours: '6.50',
        dueAt: h(-6),
        lastProgressAt: h(-7),
        slaEscalationLevel: 2,
      },
      {
        clientId: finstack.id,
        assigneeId: rohan.id,
        title: 'Q1 Thought Leadership Hook Matrix',
        category: 'SCRIPT',
        status: 'PLANNED',
        progressPct: 10,
        estimatedHours: '4.00',
        actualHours: '0.50',
        dueAt: h(18),
      },
      {
        clientId: velox.id,
        assigneeId: ananya.id,
        title: 'Athlete Testimonial Reel #16 Assembly',
        category: 'VIDEO_EDIT',
        status: 'PLANNED',
        progressPct: 0,
        estimatedHours: '5.00',
        actualHours: '0.00',
        dueAt: h(28),
      },
    ]);
  }

  const today = getLocalDateString();
  const sampleLogKey = `seed-sod-${today}-priya`;
  const existingLog = await db
    .select()
    .from(dailyLogs)
    .where(eq(dailyLogs.idempotencyKey, sampleLogKey));

  if (existingLog.length === 0) {
    await db
      .insert(dailyLogs)
      .values({
        idempotencyKey: sampleLogKey,
        userId: priya.id,
        logDate: today,
        type: 'SOD',
        summary: 'Finalizing FinStack clip scripts and reviewing Velox Reel #14 captions.',
        structuredPayload: [
          {
            clientCode: 'VELOX_FIT',
            title: 'Review Reel #14 captions & CTA overlay',
            status: 'IN_PROGRESS',
            expectedEta: '17:30 IST',
          },
        ],
      })
      .onConflictDoNothing();
  }

  const existingReport = await db.select().from(aiReports);
  if (existingReport.length === 0) {
    const seededReport = {
      executiveSummary:
        'Agency delivery velocity remained strong at 82% on-time across 3 active retainers. Client-side asset handoff delays on NOVA_SKIN accounted for 60% of blocked hours, while one internal Adobe Dynamic Link render crash delayed FIN_STACK.',
      teamMetricsNarrative:
        'Content Strategists maintained 94% SOD/EOD compliance with an average script turnaround of 4.1 hours. Video Editors delivered 14 cuts in review/completed states, with revision cycles averaging 1.4 rounds.',
      topBlockers: [
        {
          category: 'MISSING_CLIENT_ASSETS',
          affectedClients: ['NOVA_SKIN'],
          occurrenceCount: 2,
          rootCauseSummary: 'Raw 4K footage and SKU pricing confirmations arrived past agreed T-48h cutoff.',
          recommendedFix: 'Enforce automated T-48h client asset checklist reminder before scheduling editor slots.',
          ownerRole: 'ACCOUNT_LEAD',
        },
        {
          category: 'RENDER_TECH_ISSUE',
          affectedClients: ['FINSTACK_AI'],
          occurrenceCount: 1,
          rootCauseSummary: 'After Effects Dynamic Link memory spike on 4K kinetic typography exports.',
          recommendedFix: 'Pre-render motion MOGRT overlays as ProRes 4444 before final timeline assembly.',
          ownerRole: 'VIDEO_EDITOR',
        },
      ],
      clientRisks: [
        {
          clientCode: 'NOVA_SKIN',
          riskLevel: 'HIGH',
          reason: 'Two deliverables stalled awaiting brand drive assets and SKU pricing approval.',
        },
        {
          clientCode: 'FINSTACK_AI',
          riskLevel: 'MEDIUM',
          reason: 'One walkthrough edit 6h overdue due to render pipeline crash (now 80% complete).',
        },
        {
          clientCode: 'VELOX_FIT',
          riskLevel: 'LOW',
          reason: 'Ahead of monthly reel quota with healthy V1 review turnaround.',
        },
      ],
      actionItemsForNextWeek: [
        'Account Lead to collect NOVA_SKIN raw footage folder 48h prior to editing sprint.',
        'Standardize ProRes 4444 pre-render workflow for heavy kinetic typography templates.',
        'Keep VELOX_FIT V1 QA window under 4 hours to hit 20/20 monthly reel target early.',
      ],
    };

    await db.insert(aiReports).values({
      scope: 'WEEKLY_TEAM',
      periodStart: today,
      periodEnd: today,
      inputHash: hashCanonicalPayload(seededReport, 'seed-v1'),
      reportJson: seededReport,
      markdownSummary: `### Weekly Operations Brief\n${seededReport.executiveSummary}`,
      modelUsed: 'seed-baseline',
      tokensUsed: 0,
    });
  }

  console.log('Seed complete.');
  await closeDb();
}

seed().catch(async (err) => {
  console.error('Seed failed:', err);
  await closeDb();
  process.exit(1);
});
