import { z } from 'zod';
import { BlockerAttributionEnum } from './task.js';

export const BlockerCategoryEnum = z.enum([
  'MISSING_CLIENT_ASSETS',
  'CLIENT_APPROVAL_DELAY',
  'SCOPE_CREEP',
  'RENDER_TECH_ISSUE',
  'CAPACITY_OVERLOAD',
  'UNCLEAR_BRIEF',
]);
export type BlockerCategory = z.infer<typeof BlockerCategoryEnum>;

export const BlockerUrgencyEnum = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
export type BlockerUrgency = z.infer<typeof BlockerUrgencyEnum>;

export const BlockerReportSchema = z.object({
  idempotencyKey: z.string().min(4).max(128),
  discordId: z.string().min(1),
  taskId: z.string().uuid().optional(),
  clientCode: z.string().min(2).max(32),
  taskTitle: z.string().min(2).max(200),
  attribution: BlockerAttributionEnum.exclude(['NONE']),
  urgency: BlockerUrgencyEnum.default('MEDIUM'),
  reason: z.string().min(5).max(1500),
});

export const BlockerClassificationSchema = z.object({
  category: BlockerCategoryEnum,
  severity: z.number().int().min(1).max(5),
  attribution: BlockerAttributionEnum.exclude(['NONE']),
  suggestedNextAction: z.string().min(5).max(300),
});

export type BlockerReportInput = z.infer<typeof BlockerReportSchema>;
export type BlockerClassification = z.infer<typeof BlockerClassificationSchema>;
