const IGNORAR = ["socket.io"];

const CONVITES = [
  { host: "chat.whatsapp.com" },
  { host: "whatsapp.com", caminho: "/channel" },
  { host: "wa.me", caminho: "/channel" },
  { host: "t.me", caminho: "/" },
  { host: "telegram.me", caminho: "/" },
  { host: "telegram.dog", caminho: "/" },
  { host: "discord.gg" },
  { host: "dsc.gg" },
  { host: "discord.com", caminho: "/invite" },
  { host: "discordapp.com", caminho: "/invite" },
];

const FORTES = new Set(
  (
    "com net org edu gov mil biz co us uk br pt ar mx cl pe uy bo ve ec cr gt pa " +
    "de fr ru cn jp kr au ca nz za tv me gg ly io app dev xyz shop site online " +
    "tech cloud link club vip fun live ws icu blog wiki news bet casino poker " +
    "bingo porn sex xxx adult sexy tk ga cf gq"
  ).split(" ")
);

const FRACOS = new Set(
  (
    "py sh md rs pl zip mov cc ml id name run info is it in to at as so do my no " +
    "be am by es ai click top store media world network space host cam pro " +
    "design art agency digital studio li im sx vc fm gl page date download"
  ).split(" ")
);

const CODIGO = new Set(
  (
    "this self window document console process module exports global globalthis " +
    "navigator location math json object array string number date promise req " +
    "res ctx app client bot socket sock bereshit conn config env state props data " +
    "item user event msg message style el element system microsoft"
  ).split(" ")
);

const INVISIVEIS =
  /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]/g;

const ESQUEMA =
  /(?:https?|ftps?|sftp|wss?|rtmp|tg|whatsapp|discord|intent|market|steam|skype|viber):\/\/[^\s<>"'`]*[\p{L}\p{N}][^\s<>"'`]*/gu;

const MAGNET = /magnet:\?xt=[^\s]+/gu;

const WWW =
  /(?<![\p{L}\p{N}@.-])www\d{0,3}\.[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*(?::\d{2,5})?(?:[/?#][^\s]*)?/gu;

const IPV4 = /(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?::\d{2,5}|\/[^\s]*)/gu;

const DOMINIO =
  /(?<![\p{L}\p{N}@.-])((?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\.)+)([a-z]{2,24})(?![\p{L}\p{N}-])(?::\d{2,5})?(?:[/?#][^\s]*)?/gu;

function normalizar(texto) {
  return String(texto || "")
    .slice(0, 8000)
    .normalize("NFKC")
    .replace(INVISIVEIS, "")
    .replace(/[。｡․﹒]/g, ".")
    .replace(/[⁄∕]/g, "/")
    .replace(/∶/g, ":")
    .toLowerCase()
    .replace(/\bhxxp(s?)/g, "http$1")
    .replace(/[[({]\s*(?:\.|dot|ponto)\s*[\])}]/g, ".")
    .replace(/\[:\]|\(:\)/g, ":");
}

function partir(candidato) {
  const semEsquema = candidato
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .replace(/^[^/?#]*@/, "");

  const fim = semEsquema.search(/[/?#]/);
  const autoridade = fim === -1 ? semEsquema : semEsquema.slice(0, fim);
  const caminho = fim === -1 ? "" : semEsquema.slice(fim);
  const host = autoridade.replace(/:\d*$/, "").replace(/\.+$/, "");

  return { host, caminho };
}

function tipoDe(host, caminho) {
  const limpo = host.replace(/^www\./, "");

  for (const convite of CONVITES) {
    if (limpo !== convite.host) {
      continue;
    }

    if (!convite.caminho) {
      return "convite";
    }

    if (caminho.startsWith(convite.caminho) && caminho.length > 1) {
      return "convite";
    }
  }

  return "link";
}

function ipValido(candidato) {
  const octetos = candidato.split(/[:/]/)[0].split(".").map(Number);

  return octetos.length === 4 && octetos.every((n) => n >= 0 && n <= 255);
}

function analisar(texto) {
  const t = normalizar(texto);
  const achados = [];

  const registrar = (candidato) => {
    const { host, caminho } = partir(candidato);

    if (host) {
      achados.push({ host, tipo: tipoDe(host, caminho) });
    }
  };

  for (const m of t.matchAll(ESQUEMA)) {
    registrar(m[0]);
  }

  for (const m of t.matchAll(MAGNET)) {
    achados.push({ host: "magnet", tipo: "link" });
  }

  for (const m of t.matchAll(WWW)) {
    registrar(m[0]);
  }

  for (const m of t.matchAll(IPV4)) {
    if (ipValido(m[0])) {
      registrar(m[0]);
    }
  }

  for (const m of t.matchAll(DOMINIO)) {
    const cadeia = `${m[1]}${m[2]}`;
    const partes = cadeia.split(".");
    const proximo = t[m.index + m[0].length];
    const temCaminho = /[/?#]/.test(m[0]);
    const temPorta = /:\d{2,5}/.test(m[0]);

    if (proximo === "(" || proximo === "@") {
      continue;
    }

    if (proximo === "_" && /[\p{L}\p{N}]/u.test(t[m.index + m[0].length + 1] || "")) {
      continue;
    }

    if (!temCaminho && !temPorta) {
      if (CODIGO.has(partes[0])) {
        continue;
      }

      if (IGNORAR.some((i) => cadeia === i || cadeia.endsWith(`.${i}`))) {
        continue;
      }
    }

    const tld = m[2];

    if (FORTES.has(tld) || (FRACOS.has(tld) && (temCaminho || temPorta))) {
      registrar(m[0]);
    }
  }

  return {
    achados,
    convite: achados.some((a) => a.tipo === "convite"),
    geral: achados.some((a) => a.tipo === "link"),
  };
}

module.exports = { analisar };
