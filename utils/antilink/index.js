const fs = require("node:fs");
const path = require("node:path");
const { PREFIX } = require("../../config");
const { isActiveGroup } = require("../../database/db");
const { errorLog } = require("../terminal");
const base = require("../base");
const { criarBanco } = require("../base/db");
const { analisar } = require("../base/links");
const adv = require("../advertencia");

const ANTIGO = path.resolve(
  __dirname,
  "..",
  "..",
  "database",
  "anti-link-groups.json"
);

const COMANDOS_LIVRES = new Set([
  "p",
  "play",
  "playvideo",
  "pv",
  "video",
  "instagram",
  "insta",
  "ig",
  "tiktok",
  "ttk",
]);

const banco = criarBanco("antilink");
const recentes = new Map();

function dados() {
  const d = banco.ler();

  if (!d.migrado) {
    d.migrado = true;

    try {
      const lista = JSON.parse(fs.readFileSync(ANTIGO, "utf8"));

      for (const grupo of Array.isArray(lista) ? lista : Object.keys(lista)) {
        if (typeof grupo === "string" && grupo.endsWith("@g.us")) {
          d.grupos[grupo] = "hard";
        }
      }
    } catch (error) {
      d.migrado = true;
    }

    banco.salvar();
  }

  return d;
}

function modo(grupo) {
  return dados().grupos[grupo] || null;
}

function definir(grupo, novoModo) {
  const d = dados();

  if (novoModo) {
    d.grupos[grupo] = novoModo;
  } else {
    delete d.grupos[grupo];
  }

  return banco.salvar();
}

function comandoLivre(conteudo) {
  if (IA.test(conteudo)) {
    return true;
  }

  const primeiro = conteudo.trim().split(/\s+/)[0] || "";

  if (!primeiro.startsWith(PREFIX)) {
    return false;
  }

  const nome = primeiro
    .slice(PREFIX.length)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/gi, "")
    .toLowerCase();

  return COMANDOS_LIVRES.has(nome);
}

async function msg({ socket, data }) {
  try {
    const info = data?.messages?.[0];
    const grupo = info?.key?.remoteJid;

    if (!info?.message || !grupo?.endsWith("@g.us")) {
      return false;
    }

    if (data.type && data.type !== "notify") {
      return false;
    }

    if (base.ehMeu(socket, info)) {
      return false;
    }

    const modoAtual = modo(grupo);

    if (!modoAtual) {
      return false;
    }

    const conteudo = base.texto(info);

    if (!conteudo || comandoLivre(conteudo)) {
      return false;
    }

    if (!analisar(conteudo).geral || !isActiveGroup(grupo)) {
      return false;
    }

    const papel = await base.papel(socket, grupo, base.remetente(info));

    if (!papel.ok || papel.isento) {
      return false;
    }

    if (!(await base.apagar(socket, info))) {
      return false;
    }

    const p = papel.participante;

    if (!p || base.ehBot(socket, p)) {
      return true;
    }

    const rotulo = base.rotulo(p);
    const mencoes = [base.mencao(p)];

    if (modoAtual === "soft") {
      const r = await adv.advertir({ socket, grupo, participante: p });

      if (r.ignorado) {
        return true;
      }

      if (r.banido) {
        await base.enviar(
          socket,
          grupo,
          `⛔ *Link apagado e membro removido!*\n\n👤 ${rotulo}\n⚠️ Advertência: *${adv.LIMITE}/${adv.LIMITE}*\n\nLimite de advertências atingido.`,
          mencoes
        );
      } else if (r.erro) {
        await base.enviar(
          socket,
          grupo,
          `🚫 *Link apagado!*\n\n👤 ${rotulo}\n⚠️ Advertência: *${adv.LIMITE}/${adv.LIMITE}*\n\nNão consegui remover. Preciso ser administrador!`,
          mencoes
        );
      } else {
        await base.enviar(
          socket,
          grupo,
          `🚫 *Link apagado!*\n\n👤 ${rotulo}\n⚠️ Advertência: *${r.total}/${adv.LIMITE}*\n\nLinks não são permitidos neste grupo.`,
          mencoes
        );
      }

      return true;
    }

    const id = `${grupo}|${p.id}`;

    if (recentes.has(id) && Date.now() - recentes.get(id) < 60000) {
      return true;
    }

    recentes.set(id, Date.now());

    try {
      await socket.groupParticipantsUpdate(grupo, [p.id], "remove");

      await base.enviar(
        socket,
        grupo,
        `⛔ *Link apagado e membro removido!*\n\n👤 ${rotulo}\n\nEnviar links não é permitido (antilink hard).`,
        mencoes
      );
    } catch (error) {
      recentes.delete(id);

      await base.enviar(
        socket,
        grupo,
        `🚫 *Link apagado!*\n\n👤 ${rotulo}\n\nNão consegui remover. Preciso ser administrador!`,
        mencoes
      );
    }

    return true;
  } catch (error) {
    errorLog(`Erro no antilink: ${error.message}`);

    return false;
  }
}

module.exports = { msg, modo, definir };
