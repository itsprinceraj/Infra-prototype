import { z } from 'zod';

export const SodTaskPlanItemSchema = z.object({
  taskId: z.string().uuid().optional(),
  clientCode: z.string().min(2).max(32),
  title: z.string().min(2).max(200),
  expectedEta: z.string().max(64).optional(),
});

export const SodSubmissionSchema = z.object({
  idempotencyKey: z.string().min(4).max(128),
  discordId: z.string().min(1),
  displayName: z.string().min(1).max(120).optional(),
  logDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  summary: z.string().min(3).max(2000),
  tasks: z.array(SodTaskPlanItemSchema).min(1).max(25),
  earlyBlockerNote: z.string().max(1000).optional(),
});

export type SodTaskPlanItem = z.infer<typeof SodTaskPlanItemSchema>;
export type SodSubmission = z.infer<typeof SodSubmissionSchema>;
