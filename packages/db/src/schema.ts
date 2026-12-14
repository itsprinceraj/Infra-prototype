import {
  pgTable,
  pgEnum,
  uuid,
  text,
  boolean,
  integer,
  numeric,
  timestamp,
  date,
  jsonb,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const userRoleEnum = pgEnum('user_role', [
  'CONTENT_STRATEGIST',
  'VIDEO_EDITOR',
  'ACCOUNT_LEAD',
  'ADMIN',
]);

export const taskStatusEnum = pgEnum('task_status', [
  'PLANNED',
  'IN_PROGRESS',
  'IN_REVIEW',
  'BLOCKED',
  'DELAYED',
  'COMPLETED',
]);

export const blockerAttributionEnum = pgEnum('blocker_attribution', [
  'INTERNAL',
  'CLIENT_DEPENDENCY',
  'TOOLING',
  'NONE',
]);

export const logTypeEnum = pgEnum('log_type', ['SOD', 'EOD']);

export const aiScopeEnum = pgEnum('ai_scope', [
  'DAILY_BLOCKER',
  'WEEKLY_TEAM',
  'CLIENT_HEALTH',
]);

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  discordId: text('discord_id').notNull().unique(),
  fullName: text('full_name').notNull(),
  email: text('email'),
  role: userRoleEnum('role').notNull(),
  timezone: text('timezone').notNull().default('Asia/Kolkata'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const clients = pgTable('clients', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  accountLeadId: uuid('account_lead_id').references(() => users.id, { onDelete: 'set null' }),
  monthlyVideoQuota: integer('monthly_video_quota').notNull().default(12),
  monthlyScriptQuota: integer('monthly_script_quota').notNull().default(12),
  healthScore: integer('health_score').notNull().default(100),
  discordChannelId: text('discord_channel_id'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clientId: uuid('client_id')
      .notNull()
      .references(() => clients.id, { onDelete: 'cascade' }),
    assigneeId: uuid('assignee_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    category: text('category').notNull().default('OTHER'),
    status: taskStatusEnum('status').notNull().default('PLANNED'),
    blockerType: blockerAttributionEnum('blocker_type').notNull().default('NONE'),
    blockerReason: text('blocker_reason'),
    progressPct: integer('progress_pct').notNull().default(0),
    estimatedHours: numeric('estimated_hours', { precision: 5, scale: 2 }).notNull().default('4.00'),
    actualHours: numeric('actual_hours', { precision: 5, scale: 2 }).notNull().default('0.00'),
    dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
    lastProgressAt: timestamp('last_progress_at', { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    slaEscalationLevel: integer('sla_escalation_level').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_tasks_client_status').on(table.clientId, table.status),
    index('idx_tasks_assignee_due')
      .on(table.assigneeId, table.dueAt)
      .where(sql`${table.status} != 'COMPLETED'`),
  ]
);

export interface DailyLogPayloadItem {
  taskId?: string;
  clientCode: string;
  title: string;
  status?: string;
  progressPct?: number;
  hoursSpent?: number;
  expectedEta?: string;
  blockerType?: string;
  blockerReason?: string;
  note?: string;
}

export const dailyLogs = pgTable(
  'daily_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    logDate: date('log_date').notNull(),
    type: logTypeEnum('type').notNull(),
    summary: text('summary').notNull(),
    blockersRaw: text('blockers_raw'),
    moodScore: integer('mood_score'),
    structuredPayload: jsonb('structured_payload').$type<DailyLogPayloadItem[]>().notNull(),
    syncedToSheetsAt: timestamp('synced_to_sheets_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_user_date_type').on(table.userId, table.logDate, table.type),
    index('idx_daily_logs_date').on(table.logDate),
  ]
);

export const slaAlerts = pgTable('sla_alerts', {
  id: uuid('id').defaultRandom().primaryKey(),
  taskId: uuid('task_id')
    .notNull()
    .references(() => tasks.id, { onDelete: 'cascade' }),
  level: integer('level').notNull(),
  reason: text('reason').notNull(),
  notifiedChannel: text('notified_channel').notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
});

export const aiReports = pgTable(
  'ai_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    scope: aiScopeEnum('scope').notNull(),
    periodStart: date('period_start').notNull(),
    periodEnd: date('period_end').notNull(),
    clientId: uuid('client_id').references(() => clients.id, { onDelete: 'set null' }),
    inputHash: text('input_hash').notNull(),
    reportJson: jsonb('report_json').$type<Record<string, unknown>>().notNull(),
    markdownSummary: text('markdown_summary').notNull(),
    modelUsed: text('model_used').notNull(),
    tokensUsed: integer('tokens_used').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_ai_reports_hash').on(table.inputHash)]
);
