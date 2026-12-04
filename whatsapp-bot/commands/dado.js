export default {
  name: 'dado',
  aliases: ['dice'],
  description: 'Lanza un dado (1-6)',
  async run({ reply }) {
    await reply(`🎲 Salió: *${Math.floor(Math.random() * 6) + 1}*`);
  }
};
