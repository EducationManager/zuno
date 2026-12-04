import {
  searchLevels, getLevel, getProfile, getSongInfo,
  formatLevel, formatProfile, getDifficultyImage
} from '../lib/gd.js';

const HELP = (p) =>
  `🔎 *Buscar en Geometry Dash*\n\n` +
  `• ${p}search gd-level: NOMBRE → busca un nivel especifico de Geometry Dash.\n` +
  `• ${p}search gd-levels: NOMBRE → lista de resultados(IDs)\n` +
  `• ${p}search gd-id: ID → nivel por ID\n` +
  `• ${p}search gd-creator: USUARIO → perfil del creador\n` +
  `• ${p}search gd-song: ID → info de una canción\n\n` +
  `📥 Descargar canción: ${p}download soundtrack:ID`;

async function sendLevel(ctx, level) {
  const { sock, from, msg, reply } = ctx;
  const caption = formatLevel(level);
  const img = await getDifficultyImage(level);
  if (img) {
    try {
      await sock.sendMessage(from, { image: img, caption }, { quoted: msg });
      return;
    } catch { /* si falla la imagen, mandamos solo texto */ }
  }
  await reply(caption);
}

export default {
  name: 'search',
  aliases: ['buscar'],
  description: 'Busca niveles, creadores y canciones de Geometry Dash',
  async run(ctx) {
    const { text, reply, config } = ctx;
    const m = text.match(/^(gd-[\w]+)\s*:\s*(.+)$/i);
    if (!m) return reply(HELP(config.prefix));

    const type = m[1].toLowerCase();
    const query = m[2].trim();

    try {
      // ---- Nivel por nombre ----
      if (type === 'gd-level') {
        const results = await searchLevels(query, 5);
        if (!results) return reply(`❌ No encontré ningún nivel con: *${query}*`);

        await sendLevel(ctx, results[0]);

        if (results.length > 1) {
          const others = results.slice(1).map((l) => `• ${l.name} — ${l.author} (ID: ${l.id})`).join('\n');
          await reply(`📚 *Otros resultados:*\n${others}\n\nUsa ${config.prefix}search gd-id: ID para ver uno.`);
        }
        return;
      }

      // ---- Lista de niveles ----
      if (type === 'gd-levels') {
        const results = await searchLevels(query, 10);
        if (!results) return reply(`❌ No encontré niveles con: *${query}*`);
        const list = results
          .map((l, i) => `${i + 1}. *${l.name}* — ${l.author}\n    🆔 ${l.id} | ${l.difficulty}${l.stars ? ` ⭐${l.stars}` : ''} | ⬇️ ${Number(l.downloads).toLocaleString('es')}`)
          .join('\n');
        return reply(`🔎 Resultados para *${query}*:\n\n${list}`);
      }

      // ---- Nivel por ID ----
      if (type === 'gd-id') {
        if (!/^\d+$/.test(query)) return reply('⚠️ El ID debe ser un número.');
        const level = await getLevel(query);
        if (!level) return reply(`❌ No existe un nivel con ID *${query}*`);
        return sendLevel(ctx, level);
      }

      // ---- Creador / jugador ----
      if (['gd-creator', 'gd-user', 'gd-player'].includes(type)) {
        const p = await getProfile(query);
        if (!p) return reply(`❌ No encontré al usuario *${query}*`);
        return reply(formatProfile(p));
      }

      // ---- Canción ----
      if (type === 'gd-song') {
        if (!/^\d+$/.test(query)) return reply('⚠️ El ID de la canción debe ser un número.');
        const s = await getSongInfo(query);
        if (!s) return reply(`❌ No encontré la canción con ID *${query}*`);
        return reply(
          `🎵 *${s.name}*\n👤 Artista: ${s.artist} (ID: ${s.artistId})\n🆔 Song ID: ${s.id}\n📦 Tamaño: ${s.sizeMB} MB\n\n` +
          `📥 Descargar: ${config.prefix}download soundtrack:${s.id}`
        );
      }

      return reply(HELP(config.prefix));
    } catch (err) {
      console.error('[search]', err);
      return reply(`⚠️ Error consultando los servidores de GD: ${err.message}`);
    }
  }
};
