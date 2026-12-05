// duelo.js - Sistema completo de !duelo con economía, armas, tienda, apuestas y turnos

const ARMAS_TIENDA = {
  cuchillo: {
    id: 'cuchillo',
    nombre: 'Cuchillo Oxidado',
    emoji: '🗡️',
    precio: 250,
    danoMin: 18,
    danoMax: 28,
    critChance: 0.12,
    esquivaBonus: 0.05
  },
  pistola: {
    id: 'pistola',
    nombre: 'Pistola 9mm',
    emoji: '🔫',
    precio: 600,
    danoMin: 26,
    danoMax: 38,
    critChance: 0.18,
    esquivaBonus: 0.03
  },
  escopeta: {
    id: 'escopeta',
    nombre: 'Escopeta Recortada',
    emoji: '💥',
    precio: 1200,
    danoMin: 34,
    danoMax: 52,
    critChance: 0.22,
    esquivaBonus: 0.0
  },
  rifle: {
    id: 'rifle',
    nombre: 'Rifle de Asalto',
    emoji: '🎯',
    precio: 2400,
    danoMin: 42,
    danoMax: 60,
    critChance: 0.28,
    esquivaBonus: 0.04
  },
  chaleco: {
    id: 'chaleco',
    nombre: 'Chaleco Táctico',
    emoji: '🦺',
    precio: 800,
    tipo: 'defensa',
    reduccion: 0.22,
    descripcion: 'Reduce el daño recibido un 22% en duelos.'
  },
  botiquin: {
    id: 'botiquin',
    nombre: 'Botiquín Rápido',
    emoji: '🩹',
    precio: 350,
    tipo: 'consumible',
    curacion: 35,
    descripcion: 'Cura 35 HP durante tu turno (se consume al usarse).'
  }
};

const ARMA_BASE = {
  id: 'punos',
  nombre: 'Puños Limpios',
  emoji: '🥊',
  precio: 0,
  danoMin: 14,
  danoMax: 22,
  critChance: 0.10,
  esquivaBonus: 0.05
};

const DUELO_TIMEOUT_MS = 2 * 60 * 1000; // 2 min para aceptar o jugar turno
const COOLDOWN_DUELO_MS = 20 * 1000;   // 20s entre duelos por usuario

function crearSistemaDuelo({ leerDoc, guardarDoc, numDe }) {
  const retosPendientes = new Map(); // retoId -> objeto reto
  const duelosActivos = new Map();   // chatJid -> estado del duelo en curso
  const cooldowns = new Map();       // num -> timestamp último duelo

  const normNum = (jid = '') => numDe(jid);
  const tagNum = (num = '') => `@${String(num).replace(/\D/g, '')}`;

  function getEconDoc() {
    const doc = leerDoc('economia', { users: {} });
    if (!doc || typeof doc !== 'object') return { users: {} };
    if (!doc.users || typeof doc.users !== 'object') doc.users = {};
    return doc;
  }

  function asegurarUsuario(doc, num) {
    if (!doc.users[num] || typeof doc.users[num] !== 'object') {
      doc.users[num] = {
        wallet: 0,
        bank: 0,
        xp: 0,
        armas: ['punos'],
        armaEquipada: 'punos',
        chaleco: false,
        botiquines: 0,
        duelosGanados: 0,
        duelosPerdidos: 0
      };
    }
    const u = doc.users[num];
    if (typeof u.wallet !== 'number' || Number.isNaN(u.wallet)) u.wallet = 0;
    if (typeof u.bank !== 'number' || Number.isNaN(u.bank)) u.bank = 0;
    if (typeof u.xp !== 'number' || Number.isNaN(u.xp)) u.xp = 0;
    if (!Array.isArray(u.armas)) u.armas = ['punos'];
    if (!u.armas.includes('punos')) u.armas.unshift('punos');
    if (!u.armaEquipada || !u.armas.includes(u.armaEquipada)) u.armaEquipada = 'punos';
    if (typeof u.chaleco !== 'boolean') u.chaleco = false;
    if (typeof u.botiquines !== 'number' || Number.isNaN(u.botiquines)) u.botiquines = 0;
    if (typeof u.duelosGanados !== 'number') u.duelosGanados = 0;
    if (typeof u.duelosPerdidos !== 'number') u.duelosPerdidos = 0;
    return u;
  }

  function obtenerArma(userObj) {
    const id = userObj?.armaEquipada || 'punos';
    if (id === 'punos') return ARMA_BASE;
    return ARMAS_TIENDA[id] || ARMA_BASE;
  }

  function extraerObjetivoJid(msg, contenido, args) {
    const ctx =
      contenido?.extendedTextMessage?.contextInfo ||
      Object.values(contenido || {}).find((v) => v && typeof v === 'object' && v.contextInfo)?.contextInfo;

    if (Array.isArray(ctx?.mentionedJid) && ctx.mentionedJid.length > 0) {
      return ctx.mentionedJid[0];
    }
    if (ctx?.participant) {
      return ctx.participant;
    }
    const candidato = (args[0] || '').replace(/\D/g, '');
    if (candidato.length >= 7) {
      return `${candidato}@s.whatsapp.net`;
    }
    return null;
  }

  function usuarioEnDuelo(num) {
    for (const d of duelosActivos.values()) {
      if (d.p1.num === num || d.p2.num === num) return true;
    }
    for (const r of retosPendientes.values()) {
      if (r.retadorNum === num || r.objetivoNum === num) return true;
    }
    return false;
  }

  function limpiarReto(retoId) {
    const r = retosPendientes.get(retoId);
    if (r?.timer) clearTimeout(r.timer);
    retosPendientes.delete(retoId);
  }

  function limpiarDueloChat(chatJid) {
    const d = duelosActivos.get(chatJid);
    if (d?.timer) clearTimeout(d.timer);
    duelosActivos.delete(chatJid);
  }

  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function barraHp(hp, maxHp = 100) {
    const pct = Math.max(0, Math.min(1, hp / maxHp));
    const llenos = Math.round(pct * 10);
    return '🟩'.repeat(llenos) + '⬜'.repeat(10 - llenos) + ` ${Math.max(0, hp)}/${maxHp}`;
  }

  async function finalizarDuelo(sock, chatJid, duelo, ganadorKey, motivo = '') {
    limpiarDueloChat(chatJid);

    const perdedorKey = ganadorKey === 'p1' ? 'p2' : 'p1';
    const ganador = duelo[ganadorKey];
    const perdedor = duelo[perdedorKey];
    const apuesta = duelo.apuesta || 0;

    const doc = getEconDoc();
    const uGanador = asegurarUsuario(doc, ganador.num);
    const uPerdedor = asegurarUsuario(doc, perdedor.num);

    if (apuesta > 0) {
      const cobradoPerdedor = Math.min(uPerdedor.wallet, apuesta);
      uPerdedor.wallet = Math.max(0, uPerdedor.wallet - cobradoPerdedor);
      uGanador.wallet += apuesta + cobradoPerdedor; // recibe su apuesta + lo apostado por el rival
    }

    uGanador.duelosGanados += 1;
    uGanador.xp += 35 + Math.min(65, Math.floor(apuesta / 20));
    uPerdedor.duelosPerdidos += 1;
    uPerdedor.xp += 10;

    guardarDoc('economia', doc);

    cooldowns.set(ganador.num, Date.now());
    cooldowns.set(perdedor.num, Date.now());

    const premioTotal = apuesta > 0 ? apuesta * 2 : 0;
    const texto =
      `🏆 *¡DUELO TERMINADO!* 🏆\n` +
      (motivo ? `_${motivo}_\n\n` : '\n') +
      `🥇 *Ganador:* ${tagNum(ganador.num)} (${ganador.arma.emoji} ${ganador.arma.nombre})\n` +
      `💀 *Derrotado:* ${tagNum(perdedor.num)} (${perdedor.arma.emoji} ${perdedor.arma.nombre})\n` +
      (apuesta > 0
        ? `💰 *Apuesta por jugador:* $${apuesta.toLocaleString('es-PY')}\n` +
          `🤑 *Botín ganado:* *+$${premioTotal.toLocaleString('es-PY')}*`
        : `🎮 *Duelo amistoso* (sin apuesta)`) +
      `\n✨ *XP ganado:* +${35 + Math.min(65, Math.floor(apuesta / 20))} XP para el ganador`;

    await sock.sendMessage(chatJid, {
      text,
      mentions: [ganador.jid, perdedor.jid]
    });
  }

  function programarTimeoutTurno(sock, chatJid) {
    const duelo = duelosActivos.get(chatJid);
    if (!duelo) return;
    if (duelo.timer) clearTimeout(duelo.timer);

    duelo.timer = setTimeout(async () => {
      const actual = duelosActivos.get(chatJid);
      if (!actual || actual.id !== duelo.id) return;
      const turnoActualKey = actual.turno;
      const ganadorKey = turnoActualKey === 'p1' ? 'p2' : 'p1';
      const inactivo = actual[turnoActualKey];
      await finalizarDuelo(
        sock,
        chatJid,
        actual,
        ganadorKey,
        `${tagNum(inactivo.num)} tardó demasiado en actuar y perdió por inactividad.`
      );
    }, DUELO_TIMEOUT_MS);
  }

  function iniciarCombate(sock, chatJid, reto) {
    limpiarReto(reto.id);

    const doc = getEconDoc();
    const u1 = asegurarUsuario(doc, reto.retadorNum);
    const u2 = asegurarUsuario(doc, reto.objetivoNum);
    const arma1 = obtenerArma(u1);
    const arma2 = obtenerArma(u2);

    const p1 = {
      num: reto.retadorNum,
      jid: reto.retadorJid,
      hp: 100,
      maxHp: 100,
      arma: arma1,
      chaleco: !!u1.chaleco,
      botiquines: u1.botiquines || 0,
      defendiendo: false
    };

    const p2 = {
      num: reto.objetivoNum,
      jid: reto.objetivoJid,
      hp: 100,
      maxHp: 100,
      arma: arma2,
      chaleco: !!u2.chaleco,
      botiquines: u2.botiquines || 0,
      defendiendo: false
    };

    const primerTurno = Math.random() < 0.5 ? 'p1' : 'p2';
    const estado = {
      id: reto.id,
      chatJid,
      apuesta: reto.apuesta,
      turno: primerTurno,
      ronda: 1,
      p1,
      p2,
      timer: null
    };

    duelosActivos.set(chatJid, estado);
    programarTimeoutTurno(sock, chatJid);

    const activo = estado[primerTurno];
    return sock.sendMessage(chatJid, {
      text:
        `⚔️ *¡COMIENZA EL DUELO!* (Ronda 1)\n` +
        (reto.apuesta > 0 ? `💰 *Pozo en juego:* $${(reto.apuesta * 2).toLocaleString('es-PY')}\n\n` : '\n') +
        `${tagNum(p1.num)} ${p1.arma.emoji} *${p1.arma.nombre}*\n` +
        `${barraHp(p1.hp, p1.maxHp)}${p1.chaleco ? '  🦺' : ''}${p1.botiquines > 0 ? `  🩹x${p1.botiquines}` : ''}\n\n` +
        `${tagNum(p2.num)} ${p2.arma.emoji} *${p2.arma.nombre}*\n` +
        `${barraHp(p2.hp, p2.maxHp)}${p2.chaleco ? '  🦺' : ''}${p2.botiquines > 0 ? `  🩹x${p2.botiquines}` : ''}\n\n` +
        `👉 Turno de ${tagNum(activo.num)}\n` +
        `Usa: *!duelo atacar* | *!duelo cubrir* | *!duelo curar* | *!duelo rendirse*`,
      mentions: [p1.jid, p2.jid]
    });
  }

  async function manejarComando({ sock, msg, from, command, args, q, reply, contenido }) {
    if (command !== 'duelo') return false;

    const autorJid = msg.key.participant || msg.key.remoteJid;
    const autorNum = normNum(autorJid);
    if (!autorNum) {
      await reply('❌ No pude identificar tu número.');
      return true;
    }

    const sub = (args[0] || '').toLowerCase();

    // ── Subcomando: !duelo armas / !duelo tienda ────────────────────────────
    if (sub === 'armas' || sub === 'tienda') {
      const lineas = Object.values(ARMAS_TIENDA).map((item) => {
        if (item.tipo === 'defensa') {
          return `• *${item.id}* — ${item.emoji} *${item.nombre}* ($${item.precio.toLocaleString('es-PY')})\n  _${item.descripcion}_`;
        }
        if (item.tipo === 'consumible') {
          return `• *${item.id}* — ${item.emoji} *${item.nombre}* ($${item.precio.toLocaleString('es-PY')})\n  _${item.descripcion}_`;
        }
        return `• *${item.id}* — ${item.emoji} *${item.nombre}* ($${item.precio.toLocaleString('es-PY')})\n  _Daño: ${item.danoMin}-${item.danoMax} | Crítico: ${Math.round(item.critChance * 100)}%_`;
      });

      await reply(
        `🛒 *ARMERÍA Y TIENDA DE DUELOS*\n\n` +
        `${lineas.join('\n\n')}\n\n` +
        `📌 *Comprar:* \`!duelo comprar <id>\` (ej. \`!duelo comprar pistola\`)\n` +
        `📌 *Equipar arma:* \`!duelo equipar <id>\` (ej. \`!duelo equipar pistola\`)\n` +
        `📌 *Tu equipo:* \`!duelo equipo\``
      );
      return true;
    }

    // ── Subcomando: !duelo comprar <id> ────────────────────────────────────
    if (sub === 'comprar') {
      const idItem = (args[1] || '').toLowerCase();
      const item = ARMAS_TIENDA[idItem];
      if (!item) {
        await reply('❌ Ese artículo no existe. Usa `!duelo tienda` para ver los disponibles.');
        return true;
      }

      const doc = getEconDoc();
      const u = asegurarUsuario(doc, autorNum);

      if (item.tipo === 'consumible') {
        if (u.wallet < item.precio) {
          await reply(`💸 No tienes suficiente saldo en billetera. Necesitas *$${item.precio.toLocaleString('es-PY')}* (tienes $${u.wallet.toLocaleString('es-PY')}).`);
          return true;
        }
        u.wallet -= item.precio;
        u.botiquines += 1;
        guardarDoc('economia', doc);
        await reply(`✅ Compraste ${item.emoji} *${item.nombre}* por *$${item.precio.toLocaleString('es-PY')}*. (Botiquines: ${u.botiquines})`);
        return true;
      }

      if (item.tipo === 'defensa') {
        if (u.chaleco) {
          await reply('🦺 Ya tienes un *Chaleco Táctico* activo.');
          return true;
        }
        if (u.wallet < item.precio) {
          await reply(`💸 No tienes suficiente saldo en billetera. Necesitas *$${item.precio.toLocaleString('es-PY')}* (tienes $${u.wallet.toLocaleString('es-PY')}).`);
          return true;
        }
        u.wallet -= item.precio;
        u.chaleco = true;
        guardarDoc('economia', doc);
        await reply(`✅ Compraste ${item.emoji} *${item.nombre}* por *$${item.precio.toLocaleString('es-PY')}*.`);
        return true;
      }

      // Arma
      if (u.armas.includes(item.id)) {
        u.armaEquipada = item.id;
        guardarDoc('economia', doc);
        await reply(`✅ Ya tenías ${item.emoji} *${item.nombre}*. ¡La dejé equipada!`);
        return true;
      }

      if (u.wallet < item.precio) {
        await reply(`💸 No tienes suficiente saldo en billetera. Necesitas *$${item.precio.toLocaleString('es-PY')}* (tienes $${u.wallet.toLocaleString('es-PY')}).`);
        return true;
      }

      u.wallet -= item.precio;
      u.armas.push(item.id);
      u.armaEquipada = item.id;
      guardarDoc('economia', doc);

      await reply(`🎉 Compraste y equipaste ${item.emoji} *${item.nombre}* por *$${item.precio.toLocaleString('es-PY')}*!`);
      return true;
    }

    // ── Subcomando: !duelo equipar <id> ────────────────────────────────────
    if (sub === 'equipar') {
      const idArma = (args[1] || '').toLowerCase();
      if (!idArma) {
        await reply('⚔️ Usa: `!duelo equipar <id_arma>` (ej. `!duelo equipar punos` o `!duelo equipar cuchillo`).');
        return true;
      }
      const doc = getEconDoc();
      const u = asegurarUsuario(doc, autorNum);

      if (!u.armas.includes(idArma)) {
        await reply(`❌ No tienes el arma *${idArma}* en tu inventario. Revisa con \`!duelo equipo\`.`);
        return true;
      }

      u.armaEquipada = idArma;
      guardarDoc('economia', doc);
      const arma = obtenerArma(u);
      await reply(`⚔️ Arma equipada: ${arma.emoji} *${arma.nombre}*.`);
      return true;
    }

    // ── Subcomando: !duelo equipo / !duelo stats ───────────────────────────
    if (sub === 'equipo' || sub === 'stats') {
      const doc = getEconDoc();
      const u = asegurarUsuario(doc, autorNum);
      const armaAct = obtenerArma(u);
      const listaArmas = u.armas
        .map((id) => {
          const a = id === 'punos' ? ARMA_BASE : ARMAS_TIENDA[id];
          if (!a) return null;
          const marca = u.armaEquipada === a.id ? ' *(Equipada)*' : '';
          return `• ${a.emoji} *${a.nombre}* (\`${a.id}\`)${marca}`;
        })
        .filter(Boolean)
        .join('\n');

      await reply(
        `🛡️ *EQUIPO DE DUELO — ${tagNum(autorNum)}*\n\n` +
        `• *Saldo billetera:* $${u.wallet.toLocaleString('es-PY')}\n` +
        `• *Arma actual:* ${armaAct.emoji} *${armaAct.nombre}*\n` +
        `• *Chaleco táctico:* ${u.chaleco ? '🦺 Sí (-22% daño)' : 'No'}\n` +
        `• *Botiquines:* 🩹 ${u.botiquines}\n` +
        `• *Victorias / Derrotas:* ${u.duelosGanados}V / ${u.duelosPerdidos}D\n\n` +
        `🎒 *Armas disponibles:*\n${listaArmas}`
      );
      return true;
    }

    // ── Subcomando: !duelo aceptar / !duelo rechazar ────────────────────────
    if (sub === 'aceptar' || sub === 'rechazar') {
      let retoEncontrado = null;
      for (const r of retosPendientes.values()) {
        if (r.chatJid === from && r.objetivoNum === autorNum) {
          retoEncontrado = r;
          break;
        }
      }

      if (!retoEncontrado) {
        await reply('⚠️ No tienes ningún reto de duelo pendiente en este chat.');
        return true;
      }

      if (sub === 'rechazar') {
        limpiarReto(retoEncontrado.id);
        await sock.sendMessage(from, {
          text: `🏳️ ${tagNum(autorNum)} rechazó el duelo de ${tagNum(retoEncontrado.retadorNum)}.`,
          mentions: [autorJid, retoEncontrado.retadorJid]
        });
        return true;
      }

      // Aceptar: validar saldos de nuevo justo al momento de aceptar
      const doc = getEconDoc();
      const uRetador = asegurarUsuario(doc, retoEncontrado.retadorNum);
      const uObjetivo = asegurarUsuario(doc, retoEncontrado.objetivoNum);

      if (retoEncontrado.apuesta > 0) {
        if (uRetador.wallet < retoEncontrado.apuesta) {
          limpiarReto(retoEncontrado.id);
          await reply(`❌ El reto se canceló porque ${tagNum(retoEncontrado.retadorNum)} ya no tiene $${retoEncontrado.apuesta.toLocaleString('es-PY')} en billetera.`);
          return true;
        }
        if (uObjetivo.wallet < retoEncontrado.apuesta) {
          await reply(`💸 Necesitas *$${retoEncontrado.apuesta.toLocaleString('es-PY')}* en tu billetera para aceptar esta apuesta.`);
          return true;
        }
      }

      if (duelosActivos.has(from)) {
        await reply('⚠️ Ya hay un duelo activo en este chat. Espera a que termine.');
        return true;
      }

      await iniciarCombate(sock, from, retoEncontrado);
      return true;
    }

    // ── Acciones durante un duelo activo en este chat ──────────────────────
    if (['atacar', 'golpear', 'cubrir', 'defender', 'curar', 'botiquin', 'rendirse'].includes(sub)) {
      const duelo = duelosActivos.get(from);
      if (!duelo) {
        await reply('⚠️ No hay ningún duelo activo en este chat.');
        return true;
      }

      const jugadorKey = duelo.p1.num === autorNum ? 'p1' : duelo.p2.num === autorNum ? 'p2' : null;
      if (!jugadorKey) {
        await reply('⚠️ No estás participando en este duelo.');
        return true;
      }

      const rivalKey = jugadorKey === 'p1' ? 'p2' : 'p1';
      const atacante = duelo[jugadorKey];
      const defensor = duelo[rivalKey];

      if (sub === 'rendirse') {
        await finalizarDuelo(
          sock,
          from,
          duelo,
          rivalKey,
          `${tagNum(atacante.num)} se rindió cobardemente.`
        );
        return true;
      }

      if (duelo.turno !== jugadorKey) {
        await reply(`⏳ No es tu turno. Le toca a ${tagNum(defensor.num)}.`);
        return true;
      }

      let relato = '';

      if (sub === 'cubrir' || sub === 'defender') {
        atacante.defendiendo = true;
        relato = `🛡️ ${tagNum(atacante.num)} adopta postura defensiva y reducirá el próximo golpe recibido en un 55%.`;
      } else if (sub === 'curar' || sub === 'botiquin') {
        if (atacante.botiquines <= 0) {
          await reply('🩹 No tienes botiquines. Usa `!duelo comprar botiquin` en la tienda antes del duelo o elige `atacar` / `cubrir`.');
          return true;
        }
        if (atacante.hp >= atacante.maxHp) {
          await reply('❤️ Ya tienes tu salud al máximo (100/100 HP).');
          return true;
        }
        atacante.botiquines -= 1;
        const curado = Math.min(atacante.maxHp - atacante.hp, 35);
        atacante.hp += curado;
        atacante.defendiendo = false;
        relato = `🩹 ${tagNum(atacante.num)} usa un botiquín y recupera *+${curado} HP* (restan ${atacante.botiquines} botiquines).`;
      } else {
        // Atacar / golpear
        atacante.defendiendo = false;
        const probEsquiva = Math.min(0.25, (defensor.arma?.esquivaBonus || 0) + (defensor.defendiendo ? 0.12 : 0));
        if (Math.random() < probEsquiva) {
          defensor.defendiendo = false;
          relato = `💨 ¡${tagNum(defensor.num)} esquivó el ataque de ${tagNum(atacante.num)} con ${atacante.arma.emoji} *${atacante.arma.nombre}*!`;
        } else {
          let dano = randInt(atacante.arma.danoMin, atacante.arma.danoMax);
          const esCritico = Math.random() < atacante.arma.critChance;
          if (esCritico) dano = Math.round(dano * 1.45);

          if (defensor.chaleco) {
            dano = Math.round(dano * (1 - ARMAS_TIENDA.chaleco.reduccion));
          }
          if (defensor.defendiendo) {
            dano = Math.round(dano * 0.45);
            defensor.defendiendo = false;
          }

          dano = Math.max(4, dano);
          defensor.hp = Math.max(0, defensor.hp - dano);

          relato =
            `${esCritico ? '⚡ ¡GOLPE CRÍTICO! ' : ''}` +
            `${tagNum(atacante.num)} ataca con ${atacante.arma.emoji} *${atacante.arma.nombre}* e inflige *-${dano} HP* a ${tagNum(defensor.num)}.`;
        }
      }

      if (defensor.hp <= 0) {
        await sock.sendMessage(from, {
          text: `${relato}\n\n💀 *¡${tagNum(defensor.num)} ha quedado sin HP!*`,
          mentions: [atacante.jid, defensor.jid]
        });
        await finalizarDuelo(sock, from, duelo, jugadorKey);
        return true;
      }

      // Pasar turno
      duelo.turno = rivalKey;
      if (rivalKey === 'p1') duelo.ronda += 1;
      programarTimeoutTurno(sock, from);

      const siguiente = duelo[rivalKey];
      await sock.sendMessage(from, {
        text:
          `${relato}\n\n` +
          `📊 *Ronda ${duelo.ronda}*\n` +
          `${tagNum(duelo.p1.num)}: ${barraHp(duelo.p1.hp, duelo.p1.maxHp)}\n` +
          `${tagNum(duelo.p2.num)}: ${barraHp(duelo.p2.hp, duelo.p2.maxHp)}\n\n` +
          `👉 Turno de ${tagNum(siguiente.num)}\n` +
          `Usa: *!duelo atacar* | *!duelo cubrir* | *!duelo curar* | *!duelo rendirse*`,
        mentions: [duelo.p1.jid, duelo.p2.jid]
      });
      return true;
    }

    // ── Crear reto: !duelo @usuario [apuesta] ──────────────────────────────
    const objetivoJid = extraerObjetivoJid(msg, contenido, args);
    const objetivoNum = normNum(objetivoJid || '');

    if (!objetivoJid || !objetivoNum) {
      await reply(
        `⚔️ *COMANDO !DUELO*\n\n` +
        `• Retar (amistoso): \`!duelo @usuario\`\n` +
        `• Retar con apuesta: \`!duelo @usuario 500\`\n` +
        `• Aceptar / Rechazar: \`!duelo aceptar\` / \`!duelo rechazar\`\n` +
        `• Turnos: \`!duelo atacar\` | \`!duelo cubrir\` | \`!duelo curar\` | \`!duelo rendirse\`\n` +
        `• Tienda y equipo: \`!duelo tienda\` | \`!duelo comprar <id>\` | \`!duelo equipar <id>\` | \`!duelo equipo\``
      );
      return true;
    }

    if (objetivoNum === autorNum) {
      await reply('❌ No puedes retarte a ti mismo.');
      return true;
    }

    const ahora = Date.now();
    const ultCd = cooldowns.get(autorNum) || 0;
    if (ahora - ultCd < COOLDOWN_DUELO_MS) {
      const segs = Math.ceil((COOLDOWN_DUELO_MS - (ahora - ultCd)) / 1000);
      await reply(`⏳ Espera *${segs}s* antes de iniciar otro duelo.`);
      return true;
    }

    if (duelosActivos.has(from)) {
      await reply('⚠️ Ya hay un duelo en curso en este chat.');
      return true;
    }

    if (usuarioEnDuelo(autorNum)) {
      await reply('⚠️ Ya tienes un duelo o reto pendiente activo.');
      return true;
    }

    if (usuarioEnDuelo(objetivoNum)) {
      await reply(`⚠️ ${tagNum(objetivoNum)} ya está en un duelo o tiene un reto pendiente.`);
      return true;
    }

    // Parsear apuesta opcional en args[1] o q
    const posibleMonto = args[1] ?? '';
    let apuesta = 0;
    if (posibleMonto !== '') {
      if (!/^\d+$/.test(posibleMonto)) {
        await reply('❌ La apuesta debe ser un número entero positivo (ej. `!duelo @usuario 250`).');
        return true;
      }
      apuesta = Number(posibleMonto);
      if (apuesta < 0 || !Number.isSafeInteger(apuesta)) {
        await reply('❌ Monto de apuesta inválido.');
        return true;
      }
    }

    const doc = getEconDoc();
    const uRetador = asegurarUsuario(doc, autorNum);
    const uObjetivo = asegurarUsuario(doc, objetivoNum);

    if (apuesta > 0) {
      if (uRetador.wallet < apuesta) {
        await reply(`💸 No tienes suficiente saldo en billetera para apostar *$${apuesta.toLocaleString('es-PY')}* (tienes $${uRetador.wallet.toLocaleString('es-PY')}).`);
        return true;
      }
      if (uObjetivo.wallet < apuesta) {
        await reply(`💸 ${tagNum(objetivoNum)} no tiene *$${apuesta.toLocaleString('es-PY')}* en su billetera para aceptar esa apuesta.`);
        return true;
      }
    }

    guardarDoc('economia', doc);

    const retoId = `${from}:${autorNum}:${objetivoNum}:${Date.now()}`;
    const timer = setTimeout(async () => {
      if (!retosPendientes.has(retoId)) return;
      limpiarReto(retoId);
      await sock.sendMessage(from, {
        text: `⌛ El reto de duelo de ${tagNum(autorNum)} hacia ${tagNum(objetivoNum)} expiró.`,
        mentions: [autorJid, objetivoJid]
      }).catch(() => {});
    }, DUELO_TIMEOUT_MS);

    retosPendientes.set(retoId, {
      id: retoId,
      chatJid: from,
      retadorNum: autorNum,
      retadorJid: autorJid,
      objetivoNum,
      objetivoJid,
      apuesta,
      timer
    });

    const armaRetador = obtenerArma(uRetador);
    await sock.sendMessage(from, {
      text:
        `⚔️ *¡RETO DE DUELO!* ⚔️\n\n` +
        `${tagNum(autorNum)} (${armaRetador.emoji} *${armaRetador.nombre}*) ha retado a ${tagNum(objetivoNum)}\n` +
        (apuesta > 0
          ? `💰 *Apuesta:* $${apuesta.toLocaleString('es-PY')} c/u (Pozo: *$${(apuesta * 2).toLocaleString('es-PY')}*)\n`
          : `🎮 *Modalidad:* Amistoso (sin apuesta)\n`) +
        `\n${tagNum(objetivoNum)}, responde con *!duelo aceptar* o *!duelo rechazar* (tienes 2 minutos).`,
      mentions: [autorJid, objetivoJid]
    }, { quoted: msg });

    return true;
  }

  return { manejarComando };
}

module.exports = crearSistemaDuelo;
