import { describe, it, expect } from 'vitest';
import {
  SodSubmissionSchema,
  EodSubmissionSchema,
  WeeklyAIReportSchema,
  evaluateTaskEscalation,
  hashCanonicalPayload,
  isWithinQuietHours,
} from '../packages/shared/src/index.js';

describe('@socialvert/shared schemas & SLA rules', () => {
  it('validates SOD and EOD payloads with Zod', () => {
    const sod = SodSubmissionSchema.parse({
      idempotencyKey: 'discord-int-001',
      discordId: '100000000000000002',
      summary: 'Working on Velox Fit hooks and script calendar.',
      tasks: [{ clientCode: 'VELOX_FIT', title: 'Write 5 Hook Variants', expectedEta: '17:00 IST' }],
    });
    expect(sod.tasks).toHaveLength(1);

    const eod = EodSubmissionSchema.parse({
      idempotencyKey: 'discord-int-002',
      discordId: '100000000000000004',
      summary: 'Blocked waiting on raw footage from Nova Skincare.',
      tasks: [
        {
          clientCode: 'NOVA_SKIN',
          title: 'Glow Serum UGC #08',
          status: 'BLOCKED',
          progressPct: 35,
          hoursSpent: 2,
          blockerType: 'CLIENT_DEPENDENCY',
          blockerReason: 'Missing 4K B-roll drive link',
        },
      ],
    });
    expect(eod.tasks[0]?.blockerType).toBe('CLIENT_DEPENDENCY');
  });

  it('produces deterministic SHA-256 hashes regardless of object key ordering', () => {
    const h1 = hashCanonicalPayload({ b: 2, a: { y: 1, x: 0 } }, 'v1');
    const h2 = hashCanonicalPayload({ a: { x: 0, y: 1 }, b: 2 }, 'v1');
    expect(h1).toBe(h2);
  });

  it('evaluates 3-tier SLA escalation and distinguishes CLIENT_DEPENDENCY from INTERNAL', () => {
    const now = new Date('2026-12-14T15:00:00Z');
    const due6HoursAgo = new Date('2026-12-14T09:00:00Z');

    const internalDecision = evaluateTaskEscalation({
      now,
      dueAt: due6HoursAgo,
      lastProgressAt: due6HoursAgo,
      currentLevel: 0,
      category: 'VIDEO_EDIT',
      blockerType: 'INTERNAL',
      inQuietHours: false,
    });
    expect(internalDecision.shouldEscalate).toBe(true);
    expect(internalDecision.targetLevel).toBe(2);
    expect(internalDecision.penalizeInternalScore).toBe(true);

    const clientDecision = evaluateTaskEscalation({
      now,
      dueAt: due6HoursAgo,
      lastProgressAt: due6HoursAgo,
      currentLevel: 0,
      category: 'VIDEO_EDIT',
      blockerType: 'CLIENT_DEPENDENCY',
      inQuietHours: false,
    });
    expect(clientDecision.shouldEscalate).toBe(true);
    expect(clientDecision.penalizeInternalScore).toBe(false);
  });

  it('suppresses Tier 1-2 alerts during quiet hours while allowing critical Tier 3', () => {
    const now = new Date('2026-12-14T15:00:00Z');
    const due5HoursAgo = new Date('2026-12-14T10:00:00Z');
    const due30HoursAgo = new Date('2026-12-13T09:00:00Z');

    const tier2Quiet = evaluateTaskEscalation({
      now,
      dueAt: due5HoursAgo,
      lastProgressAt: due5HoursAgo,
      currentLevel: 0,
      category: 'SCRIPT',
      blockerType: 'INTERNAL',
      inQuietHours: true,
    });
    expect(tier2Quiet.shouldEscalate).toBe(false);

    const tier3Quiet = evaluateTaskEscalation({
      now,
      dueAt: due30HoursAgo,
      lastProgressAt: due30HoursAgo,
      currentLevel: 2,
      category: 'SCRIPT',
      blockerType: 'INTERNAL',
      inQuietHours: true,
    });
    expect(tier3Quiet.shouldEscalate).toBe(true);
    expect(tier3Quiet.targetLevel).toBe(3);
  });

  it('correctly wraps quiet hours overnight', () => {
    const lateNightUTC = new Date('2026-12-14T18:30:00Z'); // 00:00 IST
    expect(isWithinQuietHours(lateNightUTC, 'Asia/Kolkata', 22, 8)).toBe(true);
  });

  it('validates WeeklyAIReportSchema bounds', () => {
    const valid = WeeklyAIReportSchema.parse({
      executiveSummary: 'Strong week with 85% on-time delivery.',
      teamMetricsNarrative: 'Strategists 95% compliant; Editors delivered 12 cuts.',
      topBlockers: [],
      clientRisks: [{ clientCode: 'VELOX_FIT', riskLevel: 'LOW', reason: 'On track' }],
      actionItemsForNextWeek: ['Item 1', 'Item 2', 'Item 3'],
    });
    expect(valid.actionItemsForNextWeek).toHaveLength(3);
  });
});
