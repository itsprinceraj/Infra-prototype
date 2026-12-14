import { REST, Routes, SlashCommandBuilder } from 'discord.js';

export const commands = [
  new SlashCommandBuilder()
    .setName('sod')
    .setDescription('Submit your Start of Day (SOD) plan via structured modal'),

  new SlashCommandBuilder()
    .setName('eod')
    .setDescription('Submit your End of Day (EOD) progress, hours & blockers'),

  new SlashCommandBuilder()
    .setName('blocker')
    .setDescription('Flag an immediate blocker (Internal vs Client Dependency)'),

  new SlashCommandBuilder()
    .setName('task-new')
    .setDescription('Create a new client deliverable task')
    .addStringOption((opt) =>
      opt.setName('client').setDescription('Client code (e.g. VELOX_FIT)').setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName('title').setDescription('Deliverable title').setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('category')
        .setDescription('Deliverable category')
        .setRequired(true)
        .addChoices(
          { name: 'Script', value: 'SCRIPT' },
          { name: 'Content Calendar', value: 'CALENDAR' },
          { name: 'Video Edit', value: 'VIDEO_EDIT' },
          { name: 'Revision', value: 'REVISION' }
        )
    )
    .addIntegerOption((opt) =>
      opt.setName('due_hours').setDescription('Due in how many hours (default 24)').setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName('client-status')
    .setDescription('View live client health, progress & delayed tasks')
    .addStringOption((opt) =>
      opt.setName('client').setDescription('Client code (e.g. NOVA_SKIN)').setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('weekly-report')
    .setDescription('Trigger AI Map-Reduce Weekly Productivity Report'),
].map((c) => c.toJSON());

export async function registerSlashCommands() {
  const token = process.env.DISCORD_TOKEN;
  const clientId = process.env.DISCORD_CLIENT_ID;
  const guildId = process.env.DISCORD_GUILD_ID;

  if (!token || !clientId) {
    console.log('Skipping Discord slash command registration (DISCORD_TOKEN or DISCORD_CLIENT_ID unset).');
    return;
  }

  const rest = new REST({ version: '10' }).setToken(token);
  if (guildId) {
    await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body: commands });
    console.log(`Registered ${commands.length} guild slash commands for ${guildId}.`);
  } else {
    await rest.put(Routes.applicationCommands(clientId), { body: commands });
    console.log(`Registered ${commands.length} global slash commands.`);
  }
}

if (process.argv[1]?.endsWith('register-commands.ts') || process.argv[1]?.endsWith('register-commands.js')) {
  registerSlashCommands().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
