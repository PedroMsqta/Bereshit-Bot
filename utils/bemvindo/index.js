const { TIMEOUT_IN_MILLISECONDS_BY_ACTION } = require("../../config");
const { errorLog } = require("../terminal");
const base = require("../base");
const { criarBanco } = require("../base/db");

const FUSO = "America/Sao_Paulo";
const MAXIMO = 1500;

const PADRAO = {
  entrou: "👋 Seja bem-vindo(a) ${user} ao *${grupo}*!",
  saiu: "👋 ${user} saiu do grupo.",
};

const VARIAVEIS = [
  "${user}",
  "${numero}",
  "${grupo}",
  "${membros}",
  "${adms}",
  "${desc}",
  "${dono}",
  "${data}",
  "${hora}",
].join(" • ");

const banco = criarBanco("bemvindo");

function config(grupo, criar) {
  const d = banco.ler();

  if (!d.grupos[grupo] && criar) {
    d.grupos[grupo] = { modo: 0 };
  }

  return d.grupos[grupo];
}

function modo(grupo) {
  return config(grupo)?.modo || 0;
}

function definirModo(grupo, novoModo) {
  config(grupo, true).modo = novoModo;

  return banco.salvar();
}

function legenda(grupo, campo) {
  const personalizada = config(grupo)?.[campo];

  return { texto: personalizada || PADRAO[campo], personalizada: !!personalizada };
}

function definirLegenda(grupo, campo, texto) {
  config(grupo, true)[campo] = texto;

  return banco.salvar();
}

function removerLegenda(grupo, campo) {
  const c = config(grupo);

  if (!c?.[campo]) {
    return false;
  }

  delete c[campo];
  banco.salvar();

  return true;
}

function aplicar(modelo, variaveis) {
  return modelo.replace(/\$\{(\w+)\}/g, (todo, nome) => {
    const valor = variaveis[nome.toLowerCase()];

    return valor === undefined ? todo : String(valor);
  });
}

function agora() {
  const d = new Date();

  try {
    return {
      data: d.toLocaleDateString("pt-BR", { timeZone: FUSO }),
      hora: d.toLocaleTimeString("pt-BR", {
        timeZone: FUSO,
        hour: "2-digit",
        minute: "2-digit",
      }),
    };
  } catch (error) {
    return {
      data: d.toLocaleDateString("pt-BR"),
      hora: d.toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };
  }
}

async function enviarBv(socket, grupo, modoAtual, jid, texto, mencoes) {
  if (modoAtual === 1) {
    try {
      const { getProfileImageData } = require("../functions");
      const { buffer } = await getProfileImageData(jid, socket);

      await socket.sendMessage(grupo, {
        image: buffer,
        caption: texto,
        mentions: mencoes,
      });

      return;
    } catch (error) {
      errorLog(`Boas-vindas com imagem falhou, enviando texto: ${error.message}`);
    }
  }

  await socket.sendMessage(grupo, { text: texto, mentions: mencoes });
}

async function evento({ socket, data }) {
  try {
    const grupo = data?.id;
    const c = config(grupo);

    if (!c?.modo) {
      return;
    }

    const entrada = data.action === "add" || data.action === "invite";
    const saida = data.action === "remove";

    if (!entrada && !saida) {
      return;
    }

    if (saida && data.author && base.idsBot(socket).includes(base.norm(data.author))) {
      return;
    }

    const meta = await socket.groupMetadata(grupo);
    const modelo = (entrada ? c.entrou : c.saiu) || PADRAO[entrada ? "entrou" : "saiu"];
    const donoP = meta.participants.find((p) => p.admin === "superadmin");
    const { data: dia, hora } = agora();

    for (const item of (data.participants || []).slice(0, 10)) {
      const bruto =
        typeof item === "string" ? item : item?.phoneNumber || item?.id;

      if (!bruto) {
        continue;
      }

      const p = base.acha(meta.participants, bruto);
      const jid = p ? p.id : bruto;

      if (base.idsBot(socket).includes(base.norm(jid)) || (p && base.ehBot(socket, p))) {
        continue;
      }

      const numero = jid.split("@")[0];
      const mencoes = [jid];

      if (donoP && modelo.includes("${dono}")) {
        mencoes.push(donoP.id);
      }

      const texto = aplicar(modelo, {
        user: `@${numero}`,
        numero,
        grupo: meta.subject || "",
        membros: meta.participants.length,
        adms: meta.participants.filter((x) => x.admin).length,
        desc: meta.desc || "",
        dono: donoP ? `@${donoP.id.split("@")[0]}` : "",
        data: dia,
        hora,
      });

      if (texto.trim()) {
        await enviarBv(socket, grupo, c.modo, jid, texto, mencoes);
      }

      await base.esperar(TIMEOUT_IN_MILLISECONDS_BY_ACTION);
    }
  } catch (error) {
    errorLog(`Erro no bem-vindo: ${error.message}`);
  }
}

module.exports = {
  MAXIMO,
  VARIAVEIS,
  evento,
  modo,
  definirModo,
  legenda,
  definirLegenda,
  removerLegenda,
};
