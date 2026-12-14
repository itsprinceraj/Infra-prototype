import {
  Client,
  GatewayIntentBits,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  EmbedBuilder,
  Events,
  type TextChannel,
} from 'discord.js';
import pino from 'pino';
import { apiRequest } from './api-client.js';
import { registerSlashCommands } from './register-commands.js';

const logger = pino({ name: 'socialvert-bot' });
const token = process.env.DISCORD_TOKEN;

if (!token) {
  logger.warn('DISCORD_TOKEN is not configured. Bot standing by cleanly in offline mode.');
  setInterval(() => {}, 60_000);
} else {
  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages],
  });

  client.once(Events.ClientReady, async (c) => {
    logger.info({ tag: c.user.tag }, 'Socialvert Discord bot online');
    await registerSlashCommands();
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      if (interaction.isChatInputCommand()) {
        if (interaction.commandName === 'sod') {
          const modal = new ModalBuilder()
            .setCustomId('modal:sod')
            .setTitle('Start of Day (SOD) Plan');

          modal.addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder()
                .setCustomId('clientCode')
                .setLabel('Client Code (e.g. VELOX_FIT, NOVA_SKIN)')
                .setStyle(TextInputStyle.Short)
                .setRequired(true)
            ),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder()
                .setCustomId('taskTitle')
                .setLabel('Primary Deliverable / Task Today')
                .setStyle(TextInputStyle.Short)
                .setRequired(true)
            ),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder()
                .setCustomId('expectedEta')
                .setLabel('Expected EOD ETA (e.g. 18:30 IST)')
                .setStyle(TextInputStyle.Short)
                .setRequired(false)
            ),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder()
                .setCustomId('summary')
                .setLabel('Today Focus Summary & Early Notes')
                .setStyle(TextInputStyle.Paragraph)
                .setRequired(true)
            )
          );
          await interaction.showModal(modal);
          return;
        }

        if (interaction.commandName === 'eod') {
          const modal = new ModalBuilder()
            .setCustomId('modal:eod')
            .setTitle('End of Day (EOD) Update');

          modal.addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder()
                .setCustomId('clientCode')
                .setLabel('Client Code (e.g. VELOX_FIT)')
                .setStyle(TextInputStyle.Short)
                .setRequired(true)
            ),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder()
                .setCustomId('taskTitle')
                .setLabel('Task Worked On')
                .setStyle(TextInputStyle.Short)
                .setRequired(true)
            ),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder()
                .setCustomId('statusProgress')
                .setLabel('Status & % (e.g. COMPLETED 100 or BLOCKED 40)')
                .setStyle(TextInputStyle.Short)
                .setRequired(true)
            ),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder()
                .setCustomId('hoursSpent')
                .setLabel('Hours Spent Today (e.g. 4.5)')
                .setStyle(TextInputStyle.Short)
                .setRequired(true)
            ),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder()
                .setCustomId('blockerReason')
                .setLabel('Summary / Blocker Details (prefix CLIENT: if client wait)')
                .setStyle(TextInputStyle.Paragraph)
                .setRequired(true)
            )
          );
          await interaction.showModal(modal);
          return;
        }

        if (interaction.commandName === 'blocker') {
          const modal = new ModalBuilder()
            .setCustomId('modal:blocker')
            .setTitle('Escalate Task Blocker');

          modal.addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder()
                .setCustomId('clientCode')
                .setLabel('Client Code')
                .setStyle(TextInputStyle.Short)
                .setRequired(true)
            ),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder()
                .setCustomId('taskTitle')
                .setLabel('Blocked Task Title')
                .setStyle(TextInputStyle.Short)
                .setRequired(true)
            ),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder()
                .setCustomId('attribution')
                .setLabel('Attribution: CLIENT_DEPENDENCY | INTERNAL | TOOLING')
                .setStyle(TextInputStyle.Short)
                .setValue('CLIENT_DEPENDENCY')
                .setRequired(true)
            ),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder()
                .setCustomId('reason')
                .setLabel('What is blocking progress?')
                .setStyle(TextInputStyle.Paragraph)
                .setRequired(true)
            )
          );
          await interaction.showModal(modal);
          return;
        }

        if (interaction.commandName === 'task-new') {
          await interaction.deferReply({ ephemeral: true });
          const clientCode = interaction.options.getString('client', true).toUpperCase();
          const title = interaction.options.getString('title', true);
          const category = interaction.options.getString('category', true);
          const dueHoursFromNow = interaction.options.getInteger('due_hours') ?? 24;

          await apiRequest('/api/v1/tasks', {
            method: 'POST',
            body: JSON.stringify({
              clientCode,
              assigneeDiscordId: interaction.user.id,
              title,
              category,
              dueHoursFromNow,
            }),
          });
          await interaction.editReply(`Created task **${title}** for **${clientCode}** (due in ${dueHoursFromNow}h).`);
          return;
        }

        if (interaction.commandName === 'client-status') {
          await interaction.deferReply({ ephemeral: true });
          const code = interaction.options.getString('client', true).toUpperCase();
          const data = await apiRequest<{
            clients: Array<{
              code: string;
              name: string;
              healthScore: number;
              metrics: { totalTasks: number; completed: number; delayed: number; avgProgressPct: number };
            }>;
          }>('/api/v1/clients/overview');

          const target = data.clients.find((c) => c.code === code);
          if (!target) {
            await interaction.editReply(`Client \`${code}\` not found.`);
            return;
          }

          const embed = new EmbedBuilder()
            .setTitle(`${target.name} (${target.code})`)
            .setColor(target.healthScore >= 85 ? 0x16a34a : target.healthScore >= 70 ? 0xd97706 : 0xe11d48)
            .addFields(
              { name: 'Health Score', value: `${target.healthScore}/100`, inline: true },
              { name: 'Avg Progress', value: `${target.metrics.avgProgressPct}%`, inline: true },
              { name: 'Completed', value: `${target.metrics.completed}/${target.metrics.totalTasks}`, inline: true },
              { name: 'Delayed / Blocked', value: `${target.metrics.delayed}`, inline: true }
            );
          await interaction.editReply({ embeds: [embed] });
          return;
        }

        if (interaction.commandName === 'weekly-report') {
          await interaction.deferReply({ ephemeral: true });
          const res = await apiRequest<{ jobId: string }>('/api/v1/reports/weekly/generate', {
            method: 'POST',
            body: JSON.stringify({ forceRefresh: false }),
          });
          await interaction.editReply(`Weekly Map-Reduce AI Report queued (Job ID: \`${res.jobId}\`).`);
          return;
        }
      }

      if (interaction.isModalSubmit()) {
        await interaction.deferReply({ ephemeral: true });

        if (interaction.customId === 'modal:sod') {
          const clientCode = interaction.fields.getTextInputValue('clientCode').toUpperCase();
          const title = interaction.fields.getTextInputValue('taskTitle');
          const expectedEta = interaction.fields.getTextInputValue('expectedEta');
          const summary = interaction.fields.getTextInputValue('summary');

          await apiRequest('/api/v1/logs/sod', {
            method: 'POST',
            body: JSON.stringify({
              idempotencyKey: interaction.id,
              discordId: interaction.user.id,
              displayName: interaction.user.username,
              summary,
              tasks: [{ clientCode, title, expectedEta }],
            }),
          });

          const standupId = process.env.DISCORD_STANDUP_CHANNEL_ID;
          if (standupId) {
            const ch = (await client.channels.fetch(standupId)) as TextChannel | null;
            await ch?.send(`☀️ **SOD** | **${interaction.user.username}** → **${clientCode}**: *${title}*\n> ${summary}`);
          }

          await interaction.editReply(`SOD logged and synced for **${clientCode}**!`);
          return;
        }

        if (interaction.customId === 'modal:eod') {
          const clientCode = interaction.fields.getTextInputValue('clientCode').toUpperCase();
          const title = interaction.fields.getTextInputValue('taskTitle');
          const statusRaw = interaction.fields.getTextInputValue('statusProgress').trim().toUpperCase();
          const hoursSpent = Number.parseFloat(interaction.fields.getTextInputValue('hoursSpent')) || 0;
          const blockerInput = interaction.fields.getTextInputValue('blockerReason');

          const parts = statusRaw.split(/\s+/);
          const status = ['PLANNED', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'DELAYED', 'COMPLETED'].includes(parts[0])
            ? parts[0]
            : 'IN_PROGRESS';
          const progressPct = Math.min(100, Math.max(0, Number.parseInt(parts[1] ?? (status === 'COMPLETED' ? '100' : '50'), 10) || 50));
          const isClientDep = blockerInput.toUpperCase().startsWith('CLIENT:');
          const blockerType = status === 'BLOCKED' ? (isClientDep ? 'CLIENT_DEPENDENCY' : 'INTERNAL') : 'NONE';

          await apiRequest('/api/v1/logs/eod', {
            method: 'POST',
            body: JSON.stringify({
              idempotencyKey: interaction.id,
              discordId: interaction.user.id,
              displayName: interaction.user.username,
              summary: blockerInput,
              tasks: [
                {
                  clientCode,
                  title,
                  status,
                  progressPct,
                  hoursSpent,
                  blockerType,
                  blockerReason: status === 'BLOCKED' ? blockerInput : undefined,
                },
              ],
            }),
          });

          await interaction.editReply(`EOD synced (**${status}**, ${progressPct}%, ${hoursSpent}h) for **${clientCode}**!`);
          return;
        }

        if (interaction.customId === 'modal:blocker') {
          const clientCode = interaction.fields.getTextInputValue('clientCode').toUpperCase();
          const taskTitle = interaction.fields.getTextInputValue('taskTitle');
          const attrRaw = interaction.fields.getTextInputValue('attribution').trim().toUpperCase();
          const attribution = ['CLIENT_DEPENDENCY', 'INTERNAL', 'TOOLING'].includes(attrRaw)
            ? attrRaw
            : 'INTERNAL';
          const reason = interaction.fields.getTextInputValue('reason');

          await apiRequest('/api/v1/logs/blocker', {
            method: 'POST',
            body: JSON.stringify({
              idempotencyKey: interaction.id,
              discordId: interaction.user.id,
              clientCode,
              taskTitle,
              attribution,
              urgency: 'HIGH',
              reason,
            }),
          });

          await interaction.editReply(`Blocker escalated (${attribution}) for **${clientCode}**.`);
        }
      }
    } catch (err) {
      logger.error({ err }, 'Error handling Discord interaction');
      if (interaction.isRepliable() && !interaction.replied) {
        const msg = err instanceof Error ? err.message : 'Unexpected error';
        if (interaction.deferred) await interaction.editReply(`Error: ${msg}`);
        else await interaction.reply({ content: `Error: ${msg}`, ephemeral: true });
      }
    }
  });

  await client.login(token);
}
