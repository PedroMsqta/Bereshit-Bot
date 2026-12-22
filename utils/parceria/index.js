const { isActiveGroup } = require("../../database/db");
const { errorLog } = require("../terminal");
const base = require("../base");
const { criarBanco } = require("../base/db");
const { analisar } = require("../base/links");

const MAXIMO = 1000;

const banco = criarBanco("parceria");

function chave(p) {
  return base.digitos(p.phoneNumber || p.id) || String(p.id);
}

function config(grupo, criar) {
  const d = banco.ler();

  if (!d.grupos[grupo] && criar) {
    d.grupos[grupo] = { ativo: false, parceiros: {} };
  }

  return d.grupos[grupo];
}

function limpar(grupo) {
  const d = banco.ler();
  const c = d.grupos[grupo];

  if (c && !c.ativo && !Object.keys(c.parceiros).length) {
    delete d.grupos[grupo];
  }
}

function ativo(grupo) {
  return !!config(grupo)?.ativo;
}

function ligar(grupo, estado) {
  config(grupo, true).ativo = estado;
  limpar(grupo);

  return banco.salvar();
}

function adicionar(grupo, participante, limite) {
  const c = config(grupo, true);
  const existia = !!c.parceiros[chave(participante)];

  c.parceiros[chave(participante)] = {
    total: limite,
    restante: limite,
    jid: base.mencao(participante),
  };

  return banco.salvar() ? { existia, ativo: c.ativo } : null;
}

function remover(grupo, participante, numero) {
  const c = config(grupo);
  const k = participante ? chave(participante) : numero;

  if (!c?.parceiros[k]) {
    return false;
  }

  delete c.parceiros[k];
  limpar(grupo);
  banco.salvar();

  return true;
}

function listar(grupo) {
  const c = config(grupo);

  return {
    ativo: !!c?.ativo,
    itens: Object.values(c?.parceiros || {}).map((item) => ({ ...item })),
  };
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

    const c = config(grupo);

    if (!c?.ativo) {
      return false;
    }

    const conteudo = base.texto(info);

    if (!conteudo || !analisar(conteudo).convite || !isActiveGroup(grupo)) {
      return false;
    }

    const papel = await base.papel(socket, grupo, base.remetente(info));

    if (!papel.ok || papel.isento) {
      return false;
    }

    const p = papel.participante;
    const parceiro = p ? c.parceiros[chave(p)] : null;

    if (parceiro && parceiro.restante > 0) {
      parceiro.restante -= 1;
      banco.salvar();

      const fim =
        parceiro.restante === 0
          ? "\n\n⚠️ Seu limite de divulgações acabou."
          : "";

      await base.enviar(
        socket,
        grupo,
        `✅ *Divulgação registrada!*\n\n👤 ${base.rotulo(p)}\n📊 Restam *${parceiro.restante}* de *${parceiro.total}*${fim}`,
        [base.mencao(p)]
      );

      return false;
    }

    if (!(await base.apagar(socket, info))) {
      return false;
    }

    if (!p) {
      return true;
    }

    const aviso = parceiro
      ? `🚫 *Limite de divulgações esgotado!*\n\n👤 ${base.rotulo(p)}\n\nSuas *${parceiro.total}* divulgações acabaram. Fale com um admin.`
      : `🚫 *Divulgação não autorizada!*\n\n👤 ${base.rotulo(p)}\n\nSó parceiros podem divulgar grupos, canais e comunidades. Fale com um admin.`;

    await base.enviar(socket, grupo, aviso, [base.mencao(p)]);

    return true;
  } catch (error) {
    errorLog(`Erro na parceria: ${error.message}`);

    return false;
  }
}

module.exports = { MAXIMO, msg, ativo, ligar, adicionar, remover, listar };
