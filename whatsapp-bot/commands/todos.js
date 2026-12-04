export default {
  name: 'todos',
  aliases: ['tagall'],
  description: 'Menciona a todos (solo grupos, (Evite spam masivo.)',
  groupOnly: true,
  async run({ sock, from, msg, text }) {
    const meta = await sock.groupMetadata(from);
    const ids = meta.participants.map((p) => p.id);
    const list = ids.map((id) => `@${id.split('@')[0]}`).join(' ');
    await sock.sendMessage(from, { text: `📢 ${text || 'Atención usuarios ! '}\n\n${list}`, mentions: ids }, { quoted: msg });
  }
};
