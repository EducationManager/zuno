import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import config from './config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const commands = new Map();

export async function loadCommands() {
  const dir = path.join(__dirname, 'commands');
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
    const mod = await import(pathToFileURL(path.join(dir, file)).href);
    const cmd = mod.default;
    if (!cmd?.name) continue;
    commands.set(cmd.name, cmd);
    (cmd.aliases || []).forEach((a) => commands.set(a, cmd));
  }
  console.log(`📦 ${new Set(commands.values()).size} comandos cargados`);
}

function getText(msg) {
  const m = msg.message;
  if (!m) return '';
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    ''
  );
}

export async function handleMessage(sock, msg) {
  if (!msg.message || msg.key.remoteJid === 'status@broadcast') return;

  const from = msg.key.remoteJid;
  const isGroup = from.endsWith('@g.us');
  const sender = (isGroup ? msg.key.participant : from) || '';
  const senderNumber = sender.split('@')[0].split(':')[0];
  const isOwner = msg.key.fromMe || config.owner.includes(senderNumber);

  const text = getText(msg).trim();
  if (!text.startsWith(config.prefix)) return;

  const [rawName, ...args] = text.slice(config.prefix.length).split(/\s+/);
  const cmd = commands.get(rawName.toLowerCase());
  if (!cmd) return;

  const reply = (t) => sock.sendMessage(from, { text: t }, { quoted: msg });

  if (cmd.ownerOnly && !isOwner) return reply('⛔ Solo el dueño puede usar este comando.');
  if (cmd.groupOnly && !isGroup) return reply('👥 Este comando solo funciona en grupos.');

  await cmd.run({
    sock, msg, from, args, text: args.join(' '),
    isGroup, isOwner, sender, senderNumber, reply, config
  });
}
