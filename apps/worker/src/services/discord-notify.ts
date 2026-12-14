import pino from 'pino';

const logger = pino({ name: 'discord-notifier' });

export async function sendDiscordChannelMessage(channelId: string | undefined, content: string) {
  const token = process.env.DISCORD_TOKEN;
  if (!token || !channelId) {
    logger.info({ channelId: channelId ?? 'unset', preview: content.slice(0, 140) }, 'Discord notification (dev/offline mode)');
    return;
  }

  const res = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bot ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ content }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Discord API error ${res.status}: ${body}`);
  }
}

export async function sendDiscordDirectMessage(discordUserId: string, content: string) {
  const token = process.env.DISCORD_TOKEN;
  if (!token) {
    logger.info({ discordUserId, preview: content.slice(0, 140) }, 'Discord DM (dev/offline mode)');
    return;
  }

  const dmRes = await fetch('https://discord.com/api/v10/users/@me/channels', {
    method: 'POST',
    headers: {
      Authorization: `Bot ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ recipient_id: discordUserId }),
  });

  if (!dmRes.ok) return;
  const dmChannel = (await dmRes.json()) as { id: string };
  await sendDiscordChannelMessage(dmChannel.id, content);
}
