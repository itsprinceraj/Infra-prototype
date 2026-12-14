import { z } from 'zod';
import { BlockerAttributionEnum, TaskStatusEnum } from './task.js';

export const EodTaskUpdateSchema = z.object({
  taskId: z.string().uuid().optional(),
  clientCode: z.string().min(2).max(32),
  title: z.string().min(2).max(200),
  status: TaskStatusEnum,
  progressPct: z.number().int().min(0).max(100),
  hoursSpent: z.number().min(0).max(24),
  blockerType: BlockerAttributionEnum.default('NONE'),
  blockerReason: z.string().max(1000).optional(),
  note: z.string().max(500).optional(),
});

export const EodSubmissionSchema = z.object({
  idempotencyKey: z.string().min(4).max(128),
  discordId: z.string().min(1),
  displayName: z.string().min(1).max(120).optional(),
  logDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  summary: z.string().min(3).max(2000),
  tasks: z.array(EodTaskUpdateSchema).min(1).max(25),
  moodScore: z.number().int().min(1).max(5).optional(),
});

export type EodTaskUpdate = z.infer<typeof EodTaskUpdateSchema>;
export type EodSubmission = z.infer<typeof EodSubmissionSchema>;
