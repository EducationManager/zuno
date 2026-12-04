export default {
  name: 'ping',
  aliases: ['p'],
  description: 'Comprueba si el bot responde',
  async run({ msg, reply }) {
    const t = Date.now() - (Number(msg.messageTimestamp) * 1000);
    await reply(`🏓 Pong! (${Math.max(t, 0)} ms)`);
  }
};
