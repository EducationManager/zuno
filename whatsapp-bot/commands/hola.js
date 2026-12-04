export default {
  name: 'hola',
  description: 'Saluda al usuario',
  async run({ sock, from, msg, senderNumber }) {
    await sock.sendMessage(
      from,
      { text: `¡Hola @${senderNumber}! 👋`, mentions: [`${senderNumber}@s.whatsapp.net`] },
      { quoted: msg }
    );
  }
};
