import { getSongInfo, downloadBuffer } from '../lib/gd.js';

export default {
  name: 'download',
  aliases: ['descargar', 'dl'],
  description: 'Descarga una canción de GD: download soundtrack:ID',
  async run({ sock, from, msg, text, reply, config }) {
    const m = text.match(/^soundtrack\s*:\s*(\d+)$/i);
    if (!m) {
      return reply(`📥 Uso: ${config.prefix}download soundtrack:ID\nEjemplo: ${config.prefix}download soundtrack:467339`);
    }
    const id = m[1];

    try {
      await reply('⏳ Buscando canción...');
      const song = await getSongInfo(id);
      if (!song) return reply(`❌ No encontré la canción con ID *${id}*`);

      // Link directo del servidor de GD; si no viene, probamos Newgrounds
      const url = song.url || `https://www.newgrounds.com/audio/download/${id}`;
      await reply(`🎵 *${song.name}* — ${song.artist}\n📦 ${song.sizeMB} MB\n⬇️ Descargando...`);

      const buffer = await downloadBuffer(url);
      const fileName = `${song.artist} - ${song.name}`.replace(/[\\/:*?"<>|]/g, '').slice(0, 100) + '.mp3';

      // Archivos grandes se envían como documento para evitar fallos
      if (buffer.length > 16 * 1024 * 1024) {
        await sock.sendMessage(from, { document: buffer, mimetype: 'audio/mpeg', fileName }, { quoted: msg });
      } else {
        await sock.sendMessage(from, { audio: buffer, mimetype: 'audio/mpeg', fileName }, { quoted: msg });
      }
    } catch (err) {
      console.error('[download]', err);
      await reply(`⚠️ No pude descargar la canción: ${err.message}`);
    }
  }
};
