import type { FastifyInstance } from 'fastify';
import { getDb, users, tasks, dailyLogs } from '@socialvert/db';
import { getLocalDateString } from '@socialvert/shared';

export async function registerTeamRoutes(app: FastifyInstance) {
  const db = getDb();

  // GET /api/v1/team/productivity
  app.get('/api/v1/team/productivity', async () => {
    const allUsers = await db.select().from(users);
    const allTasks = await db.select().from(tasks);
    const today = getLocalDateString();
    const todayLogs = await db.select().from(dailyLogs);

    const members = allUsers.map((member) => {
      const memberTasks = allTasks.filter((t) => t.assigneeId === member.id);
      const completed = memberTasks.filter((t) => t.status === 'COMPLETED').length;
      const internalDelayed = memberTasks.filter(
        (t) =>
          (t.status === 'DELAYED' || t.status === 'BLOCKED') &&
          t.blockerType !== 'CLIENT_DEPENDENCY'
      ).length;
      const clientBlocked = memberTasks.filter(
        (t) =>
          (t.status === 'DELAYED' || t.status === 'BLOCKED') &&
          t.blockerType === 'CLIENT_DEPENDENCY'
      ).length;

      const logsToday = todayLogs.filter(
        (l) => l.userId === member.id && l.logDate === today
      );
      const hasSodToday = logsToday.some((l) => l.type === 'SOD');
      const hasEodToday = logsToday.some((l) => l.type === 'EOD');

      const totalHoursLogged = memberTasks.reduce(
        (sum, t) => sum + Number(t.actualHours ?? 0),
        0
      );

      const onTimeRate =
        memberTasks.length > 0
          ? Math.max(
              0,
              Math.round(((memberTasks.length - internalDelayed) / memberTasks.length) * 100)
            )
          : 100;

      return {
        id: member.id,
        discordId: member.discordId,
        fullName: member.fullName,
        role: member.role,
        timezone: member.timezone,
        hasSodToday,
        hasEodToday,
        metrics: {
          activeTasks: memberTasks.filter((t) => t.status !== 'COMPLETED').length,
          completedTasks: completed,
          internalDelayed,
          clientBlocked,
          totalHoursLogged: Number(totalHoursLogged.toFixed(1)),
          onTimeRatePct: onTimeRate,
        },
      };
    });

    return { members };
  });
}
