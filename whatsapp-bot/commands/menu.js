import { commands } from '../handler.js';

export default {
  name: 'menu',
  aliases: ['help', 'ayuda'],
  description: 'Muestra la lista de comandos',
  async run({ reply, config }) {
    const unique = [...new Set(commands.values())];
    const lines = unique.map((c) => `• ${config.prefix}${c.name} — ${c.description || ''}`);
    await reply(`🤖 *${config.botName}*\n\n${lines.join('\n')}`);
  }
};
