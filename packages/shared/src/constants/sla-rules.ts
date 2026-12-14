import type { BlockerAttribution, TaskCategory } from '../schemas/task.js';

export interface SlaThresholdConfig {
  graceMinutes: number;
  channelAlertHours: number;
  execAlertHours: number;
  staleProgressHours: number;
}

export const DEFAULT_SLA_RULES: Record<TaskCategory, SlaThresholdConfig> = {
  SCRIPT: {
    graceMinutes: 15,
    channelAlertHours: 4,
    execAlertHours: 24,
    staleProgressHours: 24,
  },
  CALENDAR: {
    graceMinutes: 30,
    channelAlertHours: 6,
    execAlertHours: 24,
    staleProgressHours: 24,
  },
  VIDEO_EDIT: {
    graceMinutes: 15,
    channelAlertHours: 4,
    execAlertHours: 24,
    staleProgressHours: 24,
  },
  REVISION: {
    graceMinutes: 15,
    channelAlertHours: 3,
    execAlertHours: 12,
    staleProgressHours: 12,
  },
  OTHER: {
    graceMinutes: 30,
    channelAlertHours: 4,
    execAlertHours: 24,
    staleProgressHours: 24,
  },
};

export interface EscalationDecision {
  shouldEscalate: boolean;
  targetLevel: 0 | 1 | 2 | 3;
  reason: string;
  penalizeInternalScore: boolean;
}

export function evaluateTaskEscalation(params: {
  now: Date;
  dueAt: Date;
  lastProgressAt: Date;
  currentLevel: number;
  category: TaskCategory;
  blockerType: BlockerAttribution;
  inQuietHours: boolean;
}): EscalationDecision {
  const { now, dueAt, lastProgressAt, currentLevel, category, blockerType, inQuietHours } = params;
  const rules = DEFAULT_SLA_RULES[category] ?? DEFAULT_SLA_RULES.OTHER;
  const overdueMs = now.getTime() - dueAt.getTime();
  const overdueHours = overdueMs / (1000 * 60 * 60);
  const staleHours = (now.getTime() - lastProgressAt.getTime()) / (1000 * 60 * 60);

  let targetLevel: 0 | 1 | 2 | 3 = 0;
  let reason = '';

  if (overdueHours >= rules.execAlertHours) {
    targetLevel = 3;
    reason = `Critical SLA breach (+${Math.round(overdueHours)}h overdue)`;
  } else if (overdueHours >= rules.channelAlertHours) {
    targetLevel = 2;
    reason = `Task overdue by +${Math.round(overdueHours)}h`;
  } else if (overdueMs >= rules.graceMinutes * 60 * 1000 || staleHours >= rules.staleProgressHours) {
    targetLevel = 1;
    reason =
      overdueMs >= rules.graceMinutes * 60 * 1000
        ? `Past due grace window (+${Math.round(overdueMs / 60000)}m)`
        : `No progress logged in ${Math.round(staleHours)}h`;
  }

  // Client dependencies escalate to Account Lead visibility (Tier 2+) without penalizing assignee internal SLA score
  const penalizeInternalScore = blockerType !== 'CLIENT_DEPENDENCY';

  if (inQuietHours && targetLevel < 3) {
    return {
      shouldEscalate: false,
      targetLevel: currentLevel as 0 | 1 | 2 | 3,
      reason: 'Suppressed during quiet hours',
      penalizeInternalScore,
    };
  }

  return {
    shouldEscalate: targetLevel > currentLevel,
    targetLevel,
    reason,
    penalizeInternalScore,
  };
}
