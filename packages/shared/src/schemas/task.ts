import { z } from 'zod';

export const UserRoleEnum = z.enum([
  'CONTENT_STRATEGIST',
  'VIDEO_EDITOR',
  'ACCOUNT_LEAD',
  'ADMIN',
]);
export type UserRole = z.infer<typeof UserRoleEnum>;

export const TaskStatusEnum = z.enum([
  'PLANNED',
  'IN_PROGRESS',
  'IN_REVIEW',
  'BLOCKED',
  'DELAYED',
  'COMPLETED',
]);
export type TaskStatus = z.infer<typeof TaskStatusEnum>;

export const TaskCategoryEnum = z.enum([
  'SCRIPT',
  'CALENDAR',
  'VIDEO_EDIT',
  'REVISION',
  'OTHER',
]);
export type TaskCategory = z.infer<typeof TaskCategoryEnum>;

export const BlockerAttributionEnum = z.enum([
  'INTERNAL',
  'CLIENT_DEPENDENCY',
  'TOOLING',
  'NONE',
]);
export type BlockerAttribution = z.infer<typeof BlockerAttributionEnum>;

export const CreateTaskSchema = z.object({
  clientCode: z.string().min(2).max(32),
  assigneeDiscordId: z.string().min(1),
  title: z.string().min(3).max(200),
  category: TaskCategoryEnum,
  estimatedHours: z.number().positive().max(200).default(4),
  dueHoursFromNow: z.number().positive().max(720).default(24),
});
export type CreateTaskInput = z.infer<typeof CreateTaskSchema>;
