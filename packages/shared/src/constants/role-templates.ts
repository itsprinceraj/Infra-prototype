import type { TaskCategory, UserRole } from '../schemas/task.js';

export interface RoleWorkflowTemplate {
  role: UserRole;
  label: string;
  stages: string[];
  defaultCategories: TaskCategory[];
}

export const ROLE_WORKFLOW_TEMPLATES: Record<UserRole, RoleWorkflowTemplate> = {
  CONTENT_STRATEGIST: {
    role: 'CONTENT_STRATEGIST',
    label: 'Content Strategist',
    stages: ['Client Brief', 'Hook & Script Draft', 'Content Calendar', 'Client Approval'],
    defaultCategories: ['SCRIPT', 'CALENDAR'],
  },
  VIDEO_EDITOR: {
    role: 'VIDEO_EDITOR',
    label: 'Video Editor',
    stages: ['Raw Footage Ingest', 'A-Roll / B-Roll Cut', 'Motion & SFX', 'V1 Review', 'Revisions', 'Final Render'],
    defaultCategories: ['VIDEO_EDIT', 'REVISION'],
  },
  ACCOUNT_LEAD: {
    role: 'ACCOUNT_LEAD',
    label: 'Account Lead',
    stages: ['Client Handoff', 'QA Sign-off', 'Client Escalation'],
    defaultCategories: ['OTHER'],
  },
  ADMIN: {
    role: 'ADMIN',
    label: 'Operations Admin',
    stages: ['Operations Oversight'],
    defaultCategories: ['OTHER'],
  },
};

export const QUEUE_NAMES = {
  INGEST_LOGS: 'ingest-logs',
  SLA_SCANNER: 'sla-scanner',
  SHEETS_SYNC: 'sheets-sync',
  AI_SYNTHESIS: 'ai-synthesis',
  NOTIFICATIONS: 'notifications',
} as const;
