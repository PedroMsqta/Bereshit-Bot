const { OWNER_NUMBER, BOT_EMOJI } = require("../../config");

const ENVOLTORIOS = [
  "ephemeralMessage",
  "viewOnceMessage",
  "viewOnceMessageV2",
  "viewOnceMessageV2Extension",
  "documentWithCaptionMessage",
  "editedMessage",
];

function norm(jid) {
  return typeof jid === "string" ? jid.replace(/:\d+(?=@)/, "") : jid;
}

function digitos(valor) {
  return String(valor || "").replace(/\D/g, "");
}

function esperar(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function conteudo(message) {
  let atual = message;

  for (let i = 0; i < 6 && atual; i += 1) {
    const chave = ENVOLTORIOS.find((nome) => atual[nome]?.message);

    if (!chave) {
      break;
    }

    atual = atual[chave].message;
  }

  if (atual?.protocolMessage?.editedMessage) {
    atual = atual.protocolMessage.editedMessage;
  }

  return atual || null;
}

function texto(info) {
  const c = conteudo(info?.message);

  if (!c) {
    return "";
  }

  const ext = c.extendedTextMessage;
  const enquetes = [
    c.pollCreationMessage,
    c.pollCreationMessageV2,
    c.pollCreationMessageV3,
  ].filter(Boolean);

  const partes = [
    c.conversation,
    ext?.text,
    ext?.matchedText,
    ext?.canonicalUrl,
    c.imageMessage?.caption,
    c.videoMessage?.caption,
    c.documentMessage?.caption,
    c.buttonsMessage?.contentText,
    c.listMessage?.description,
    c.templateMessage?.hydratedTemplate?.hydratedContentText,
    c.locationMessage?.name,
    c.locationMessage?.address,
    c.locationMessage?.url,
    ...enquetes.map((enquete) => enquete.name),
    ...enquetes.flatMap((enquete) =>
      (enquete.options || []).map((opcao) => opcao.optionName)
    ),
  ];

  return partes.filter((parte) => typeof parte === "string" && parte).join("\n");
}

function remetente(info) {
  return [info?.key?.participant, info?.key?.participantAlt]
    .filter(Boolean)
    .map(norm);
}

function acha(participantes, valor) {
  const alvo = norm(valor);
  const numero = digitos(valor);

  const direto = participantes.find((p) =>
    [p.id, p.phoneNumber, p.lid].filter(Boolean).some((id) => norm(id) === alvo)
  );

  if (direto || String(valor).includes("@")) {
    return direto;
  }

  return participantes.find((p) =>
    [p.phoneNumber, p.id]
      .filter(Boolean)
      .some((id) => id.endsWith("@s.whatsapp.net") && digitos(id) === numero)
  );
}

async function papel(socket, grupo, ids) {
  try {
    const meta = await socket.groupMetadata(grupo);
    const p = ids.map((id) => acha(meta.participants, id)).find(Boolean) || null;
    const donos = [meta.owner, meta.ownerPn].filter(Boolean).map(norm);
    const numeroDono = digitos(OWNER_NUMBER);

    const admin = !!p && (p.admin === "admin" || p.admin === "superadmin");

    const ehDono =
      !!p &&
      ([p.id, p.phoneNumber, p.lid]
        .filter(Boolean)
        .map(norm)
        .some((id) => donos.includes(id)) ||
        p.admin === "superadmin");

    const donoBot =
      ids.some((id) => digitos(id) === numeroDono) ||
      (!!p &&
        [p.phoneNumber, p.id].some(
          (id) =>
            id && id.endsWith("@s.whatsapp.net") && digitos(id) === numeroDono
        ));

    return {
      ok: true,
      meta,
      participante: p,
      admin,
      isento: admin || ehDono || donoBot,
    };
  } catch (error) {
    return { ok: false, meta: null, participante: null, admin: false, isento: true };
  }
}

function alvo(info, fullArgs) {
  const ctx = conteudo(info?.message)?.extendedTextMessage?.contextInfo;
  const mencionado = ctx?.mentionedJid?.[0];

  if (mencionado) {
    return mencionado;
  }

  if (ctx?.quotedMessage && ctx.participant) {
    return ctx.participant;
  }

  const numero = String(fullArgs || "")
    .split(/\s+/)
    .map((parte) => digitos(parte))
    .find((parte) => parte.length >= 7 && parte.length <= 16);

  return numero || null;
}

async function resolverAlvo(socket, grupo, info, fullArgs) {
  const valor = alvo(info, fullArgs);
  const meta = await socket.groupMetadata(grupo);
  const participante = valor ? acha(meta.participants, valor) || null : null;

  return { valor, meta, participante };
}

function ehBot(socket, p) {
  const bot = [socket.user?.id, socket.user?.lid].filter(Boolean).map(norm);

  return [p.id, p.phoneNumber, p.lid]
    .filter(Boolean)
    .some((id) => bot.includes(norm(id)));
}

function idsBot(socket) {
  return [socket.user?.id, socket.user?.lid].filter(Boolean).map(norm);
}

function ehMeu(socket, info) {
  if (info?.key?.fromMe) {
    return true;
  }

  const bot = idsBot(socket);

  return remetente(info).some((id) => bot.includes(id));
}

async function souEu(socket, grupo, jid) {
  const bot = idsBot(socket);

  if (bot.includes(norm(jid))) {
    return true;
  }

  try {
    const meta = await socket.groupMetadata(grupo);
    const p = acha(meta.participants, jid);

    return !!p && ehBot(socket, p);
  } catch (error) {
    return false;
  }
}

function citada(info, from) {
  const ctx = conteudo(info?.message)?.extendedTextMessage?.contextInfo;

  if (!ctx?.quotedMessage) {
    return null;
  }

  return {
    key: {
      remoteJid: from,
      id: ctx.stanzaId,
      participant: ctx.participant,
      fromMe: false,
    },
    message: ctx.quotedMessage,
  };
}

function mencao(p) {
  return p.id;
}

function rotulo(p) {
  return `@${String(p.id).split("@")[0]}`;
}

async function apagar(socket, info) {
  try {
    await socket.sendMessage(info.key.remoteJid, { delete: info.key });

    return true;
  } catch (error) {
    return false;
  }
}

async function enviar(socket, grupo, conteudoTexto, mencoes = [], citada = null) {
  return socket.sendMessage(
    grupo,
    { text: `${BOT_EMOJI} ${conteudoTexto}`, mentions: mencoes },
    citada ? { quoted: citada } : undefined
  );
}

module.exports = {
  norm,
  digitos,
  esperar,
  conteudo,
  texto,
  remetente,
  acha,
  papel,
  alvo,
  resolverAlvo,
  ehBot,
  idsBot,
  ehMeu,
  souEu,
  citada,
  mencao,
  rotulo,
  apagar,
  enviar,
};
