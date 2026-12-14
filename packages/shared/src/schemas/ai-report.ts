import { z } from 'zod';
import { BlockerCategoryEnum } from './blocker.js';

export const WeeklyAIReportSchema = z.object({
  executiveSummary: z.string().max(600),
  teamMetricsNarrative: z.string(),
  topBlockers: z.array(
    z.object({
      category: BlockerCategoryEnum,
      affectedClients: z.array(z.string()),
      occurrenceCount: z.number().int().nonnegative(),
      rootCauseSummary: z.string(),
      recommendedFix: z.string(),
      ownerRole: z.enum(['CONTENT_STRATEGIST', 'VIDEO_EDITOR', 'ACCOUNT_LEAD']),
    })
  ),
  clientRisks: z.array(
    z.object({
      clientCode: z.string(),
      riskLevel: z.enum(['LOW', 'MEDIUM', 'HIGH']),
      reason: z.string(),
    })
  ),
  actionItemsForNextWeek: z.array(z.string()).min(3).max(7),
});

export type WeeklyAIReport = z.infer<typeof WeeklyAIReportSchema>;
