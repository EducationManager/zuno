// Cliente directo a los servidores de Geometry Dash (boomlings.com).
// GDBrowser usa Cloudflare y bloquea bots, así que consultamos la fuente original.
import http from 'node:http';
import https from 'node:https';

const SECRET = 'Wmfd2893gb7';
const UA = 'Mozilla/5.0 (compatible; WhatsAppGDBot/1.0)';

// ---------- HTTP ----------
export async function fetchWithTimeout(url, opts = {}, ms = 20000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

// POST a boomlings SIN cabecera User-Agent (los servidores de GD la rechazan).
// Intenta http y, si falla o redirige, https.
function postOnce(mod, endpoint, body, timeout) {
  return new Promise((resolve, reject) => {
    const req = mod.request(
      {
        hostname: 'www.boomlings.com',
        path: `/database/${endpoint}.php`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(body)
        },
        timeout
      },
      (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (c) => (data += c));
        res.on('end', () => resolve({ status: res.statusCode, text: data.trim() }));
      }
    );
    req.on('timeout', () => req.destroy(new Error('Tiempo de espera agotado con los servidores de GD.')));
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

export async function gdPost(endpoint, params = {}, timeout = 20000) {
  const body = new URLSearchParams({ secret: SECRET, ...params }).toString();
  let last;
  for (const [name, mod] of [['http', http], ['https', https]]) {
    try {
      const r = await postOnce(mod, endpoint, body, timeout);
      if (process.env.GD_DEBUG) console.log(`[gd:${name}] ${endpoint} -> HTTP ${r.status}: ${r.text.slice(0, 200)}`);
      const blocked = r.text.startsWith('<') || /^error code/i.test(r.text);
      if (r.status >= 200 && r.status < 300 && !blocked) return r.text;
      last = new Error(
        blocked
          ? 'Los servidores de GD bloquearon la petición (prueba sin VPN/proxy o más tarde).'
          : `Respuesta inesperada de GD (HTTP ${r.status}).`
      );
    } catch (e) {
      if (process.env.GD_DEBUG) console.log(`[gd:${name}] ${endpoint} error: ${e.message}`);
      last = e;
    }
  }
  throw last;
}

// ---------- Parsers ----------
const parseKV = (str, sep = ':') => {
  const p = str.split(sep);
  const o = {};
  for (let i = 0; i + 1 < p.length; i += 2) o[p[i]] = p[i + 1];
  return o;
};

const b64 = (s) => {
  try {
    return Buffer.from((s || '').replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  } catch {
    return '';
  }
};

export function parseSongInfo(raw) {
  const t = (raw || '').trim();
  if (!t || t.startsWith('-')) return null;
  const o = parseKV(t, '~|~');
  if (!o[1]) return null;
  let url = null;
  try { url = o[10] ? decodeURIComponent(o[10]) : null; } catch { url = o[10] || null; }
  return { id: o[1], name: o[2], artistId: o[3], artist: o[4], sizeMB: o[5], url };
}

const OFFICIAL_SONGS = [
  'Stereo Madness', 'Back On Track', 'Polargeist', 'Dry Out', 'Base After Base', "Can't Let Go",
  'Jumper', 'Time Machine', 'Cycles', 'xStep', 'Clutterfunk', 'Theory of Everything',
  'Electroman Adventures', 'Clubstep', 'Electrodynamix', 'Hexagon Force', 'Blast Processing',
  'Theory of Everything 2', 'Geometrical Dominator', 'Deadlocked', 'Fingerdash', 'Dash'
];
const LENGTHS = ['Tiny', 'Short', 'Medium', 'Long', 'XL', 'Platformer'];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function difficultyOf(o) {
  if (o[25] === '1') return { text: 'Auto', base: 'auto' };
  if (o[17] === '1') {
    const d = { 3: 'easy', 4: 'medium', 0: 'hard', 5: 'insane', 6: 'extreme' }[o[43]] || 'hard';
    return { text: `${cap(d)} Demon`, base: `demon-${d}` };
  }
  const m = { 10: 'easy', 20: 'normal', 30: 'hard', 40: 'harder', 50: 'insane' }[o[9]];
  return m ? { text: cap(m), base: m } : { text: 'N/A (sin puntuar)', base: 'na' };
}

export function parseLevelsResponse(raw) {
  const t = (raw || '').trim();
  if (!t || t === '-1' || t.startsWith('-')) return null;
  const [lv = '', cr = '', so = ''] = t.split('#');
  if (!lv) return null;

  const creators = {};
  cr.split('|').forEach((c) => {
    const [playerID, username, accountID] = c.split(':');
    if (playerID) creators[playerID] = { username, accountID };
  });

  const songs = {};
  so.split('~:~').forEach((s) => {
    const si = parseSongInfo(s);
    if (si) songs[si.id] = si;
  });

  return lv.split('|').filter(Boolean).map((str) => {
    const o = parseKV(str);
    const diff = difficultyOf(o);
    const custom = o[35] && o[35] !== '0';
    const song = custom ? songs[o[35]] : null;
    const gv = Number(o[13]);
    return {
      id: o[1],
      name: o[2],
      description: b64(o[3]),
      version: o[5],
      playerID: o[6],
      author: creators[o[6]]?.username || 'Desconocido',
      accountID: creators[o[6]]?.accountID,
      difficulty: diff.text,
      diffBase: diff.base,
      downloads: o[10],
      likes: o[14],
      length: LENGTHS[Number(o[15])] ?? '—',
      stars: Number(o[18]) || 0,
      featured: Number(o[19]) > 0,
      epicLevel: Number(o[42]) || 0, // 1 epic, 2 legendary, 3 mythic
      copiedID: o[30],
      twoPlayer: o[31] === '1',
      coins: Number(o[37]) || 0,
      verifiedCoins: o[38] === '1',
      starsRequested: Number(o[39]) || 0,
      objects: Number(o[45]) || 0,
      gameVersion: gv >= 20 ? (gv / 10).toFixed(1) : null,
      customSong: !!custom,
      songID: custom ? o[35] : String(Number(o[12]) + 1 || ''),
      songName: custom ? song?.name : OFFICIAL_SONGS[Number(o[12])] || 'Canción oficial',
      songAuthor: custom ? song?.artist : null,
      songSize: custom && song?.sizeMB ? `${song.sizeMB}MB` : null
    };
  });
}

// ---------- API pública del módulo ----------
export async function searchLevels(query, count = 10) {
  const raw = await gdPost('getGJLevels21', {
    str: query, type: '0', page: '0', total: '0', diff: '-', len: '-',
    gameVersion: '21', binaryVersion: '35'
  });
  const list = parseLevelsResponse(raw);
  return list && list.length ? list.slice(0, count) : null;
}

export async function getLevel(id) {
  const list = await searchLevels(String(id), 1); // str numérico = búsqueda por ID
  return list ? list[0] : null;
}

export async function getProfile(username) {
  const raw = await gdPost('getGJUsers20', { str: username, page: '0', total: '0' });
  if (!raw || raw.startsWith('-')) return null;
  const users = raw.split('#')[0].split('|').filter(Boolean).map((s) => parseKV(s));
  if (!users.length) return null;
  const u = users.find((x) => x[1]?.toLowerCase() === username.toLowerCase()) || users[0];

  const p = {
    username: u[1], playerID: u[2], accountID: u[16],
    stars: u[3], demons: u[4], cp: u[8], coins: u[13], userCoins: u[17], diamonds: u[46]
  };

  // Datos extra (ranking, redes) del perfil completo
  try {
    const info = await gdPost('getGJUserInfo20', { targetAccountID: p.accountID });
    if (info && !info.startsWith('-')) {
      const i = parseKV(info);
      p.rank = Number(i[30]) || null;
      p.moderator = Number(i[49]) || 0;
      p.youtube = i[20];
      p.twitter = i[44];
      p.twitch = i[45];
    }
  } catch { /* opcional */ }
  return p;
}

export async function getSongInfo(id) {
  return parseSongInfo(await gdPost('getGJSongInfo', { songID: String(id) }));
}

export async function downloadBuffer(url, maxBytes = 90 * 1024 * 1024) {
  const res = await fetchWithTimeout(url, { headers: { 'User-Agent': UA }, redirect: 'follow' }, 120000);
  if (!res.ok) throw new Error(`Descarga falló (HTTP ${res.status})`);
  const len = Number(res.headers.get('content-length') || 0);
  if (len > maxBytes) throw new Error('El archivo es demasiado grande para enviarlo por WhatsApp.');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) throw new Error('El archivo es demasiado grande para enviarlo por WhatsApp.');
  return buf;
}

// ---------- Imagen de dificultad ----------
const IMG_BASE = 'https://raw.githubusercontent.com/GDColon/GDBrowser/master/assets/difficulties';
const imgCache = new Map();

export async function getDifficultyImage(level) {
  const names = [];
  if (level.epicLevel > 0) names.push(`${level.diffBase}-epic`);
  if (level.featured) names.push(`${level.diffBase}-featured`);
  names.push(level.diffBase);

  for (const name of [...new Set(names)]) {
    if (imgCache.has(name)) return imgCache.get(name);
    try {
      const res = await fetchWithTimeout(`${IMG_BASE}/${name}.png`, {}, 10000);
      if (res.ok && (res.headers.get('content-type') || '').includes('image')) {
        const buf = Buffer.from(await res.arrayBuffer());
        imgCache.set(name, buf);
        return buf;
      }
    } catch { /* probar siguiente */ }
  }
  return null;
}

// ---------- Formato de mensajes ----------
const n = (v) => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? '—' : Number(v).toLocaleString('es'));

export function formatLevel(l) {
  const lines = [];
  lines.push(`🎮 *${l.name}*  (ID: ${l.id})`);
  lines.push(`👤 Creador: *${l.author}*  (playerID: ${l.playerID ?? '—'} | accountID: ${l.accountID ?? '—'})`);
  lines.push(`🔥 Dificultad: ${l.difficulty}${l.stars ? `  |  ⭐ ${l.stars}` : ''}`);
  const status = [];
  if (l.epicLevel === 3) status.push('Mythic');
  else if (l.epicLevel === 2) status.push('Legendary');
  else if (l.epicLevel === 1) status.push('Epic');
  if (l.featured) status.push('Featured');
  if (status.length) lines.push(`🏅 ${status.join(' + ')}`);
  lines.push(`⬇️ Descargas: ${n(l.downloads)}  |  👍 Likes: ${n(l.likes)}`);
  lines.push(`⏱️ Duración: ${l.length}${l.twoPlayer ? '  |  👥 2 jugadores' : ''}`);
  lines.push(`🪙 Monedas: ${l.coins}${l.coins ? (l.verifiedCoins ? ' (verificadas)' : ' (sin verificar)') : ''}`);
  if (l.objects) lines.push(`🧱 Objetos: ${n(l.objects)}`);

  lines.push(`🎵 Canción: ${song}`);
  const meta = [];
  if (l.version) meta.push(`v${l.version}`);
  if (l.gameVersion) meta.push(`GD ${l.gameVersion}`);
  if (meta.length) lines.push(`🛠️ Versión: ${meta.join(' | ')}`);
  if (l.copiedID && l.copiedID !== '0') lines.push(`📋 Copiado de: ${l.copiedID}`);
  if (l.description) lines.push(`\n📝 ${l.description.slice(0, 300)}`);
  if (l.customSong) lines.push(`\n📥 /download soundtrack:${l.songID}`);
  lines.push(`@2026 Leon Studio.`);
  return lines.join('\n');
}

export function formatProfile(p) {
  const lines = [];
  lines.push(`👤 *${p.username}*`);
  lines.push(`🆔 playerID: ${p.playerID ?? '—'}  |  accountID: ${p.accountID ?? '—'}`);
  if (p.rank) lines.push(`🌍 Ranking global: #${n(p.rank)}`);
  lines.push(`⭐ Estrellas: ${n(p.stars)}  |  💎 Diamantes: ${n(p.diamonds)}`);
  lines.push(`🪙 Monedas secretas: ${n(p.coins)}  |  🥈 Monedas de usuario: ${n(p.userCoins)}`);
  lines.push(`😈 Demons: ${n(p.demons)}  |  🏆 Creator Points: ${n(p.cp)}`);
  if (p.moderator) lines.push(`🛡️ Moderador${p.moderator === 2 ? ' (Elder)' : ''}`);
  const social = [];
  if (p.youtube) social.push(`YouTube: https://youtube.com/channel/${p.youtube}`);
  if (p.twitter) social.push(`Twitter: https://twitter.com/${p.twitter}`);
  if (p.twitch) social.push(`Twitch: https://twitch.tv/${p.twitch}`);
  if (social.length) lines.push(`\n🔗 ${social.join('\n🔗 ')}`);
  return lines.join('\n');
}
