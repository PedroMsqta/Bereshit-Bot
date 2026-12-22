const base = require("../base");
const { criarBanco } = require("../base/db");

const LIMITE = 3;

const banco = criarBanco("advertencia");
const recentes = new Map();

function chave(p) {
  return base.digitos(p.phoneNumber || p.id) || String(p.id);
}

function grupoDe(grupo, criar) {
  const dados = banco.ler();

  if (!dados.grupos[grupo] && criar) {
    dados.grupos[grupo] = {};
  }

  return dados.grupos[grupo];
}

function limparGrupo(grupo) {
  const dados = banco.ler();

  if (dados.grupos[grupo] && !Object.keys(dados.grupos[grupo]).length) {
    delete dados.grupos[grupo];
  }
}

function limparRecentes(agora) {
  if (recentes.size < 200) {
    return;
  }

  for (const [id, momento] of recentes) {
    if (agora - momento > 60000) {
      recentes.delete(id);
    }
  }
}

async function advertir({ socket, grupo, participante }) {
  const agora = Date.now();
  const id = `${grupo}|${chave(participante)}`;

  limparRecentes(agora);

  if (base.ehBot(socket, participante)) {
    return { total: 0, banido: false, ignorado: true };
  }

  if (recentes.has(id) && agora - recentes.get(id) < 60000) {
    return { total: LIMITE, banido: false, ignorado: true };
  }

  const g = grupoDe(grupo, true);
  const k = chave(participante);
  const item = g[k] || { n: 0 };

  item.n = Math.min(item.n + 1, LIMITE);
  item.jid = base.mencao(participante);
  item.em = new Date().toISOString();
  g[k] = item;

  banco.salvar();

  if (item.n < LIMITE) {
    return { total: item.n, banido: false };
  }

  recentes.set(id, agora);

  try {
    await socket.groupParticipantsUpdate(grupo, [participante.id], "remove");

    delete g[k];
    limparGrupo(grupo);
    banco.salvar();

    return { total: LIMITE, banido: true };
  } catch (error) {
    recentes.delete(id);

    return { total: LIMITE, banido: false, erro: true };
  }
}

function remover(grupo, participante, todas) {
  const g = grupoDe(grupo);
  const k = chave(participante);
  const item = g?.[k];

  if (!item || !item.n) {
    return null;
  }

  item.n = todas ? 0 : item.n - 1;

  if (item.n <= 0) {
    delete g[k];
  }

  limparGrupo(grupo);
  banco.salvar();

  return Math.max(item.n, 0);
}

function listar(grupo) {
  return Object.values(grupoDe(grupo) || {})
    .filter((item) => item.n > 0)
    .sort((a, b) => b.n - a.n)
    .map((item) => ({ ...item }));
}

module.exports = { LIMITE, advertir, remover, listar };
