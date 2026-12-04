export default {
  name: 'eco',
  aliases: ['say'],
  description: 'Repite lo que escribas',
  async run({ text, reply }) {
    if (!text) return reply('Uso: !eco <texto>');
    await reply(text);
  }
};
