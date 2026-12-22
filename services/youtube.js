const yts = require("yt-search");
const { Ytdl, Quality } = require("@distube/ytdl-core");
const { WarningError } = require("../errors");

const yt = new Ytdl();

const CACHE_BUSCA_MS = 10 * 60 * 1000;
const CACHE_AUDIO_MS = 15 * 60 * 1000;
const CACHE_AUDIO_MAX = 8;

const cacheBusca = new Map();
const cacheAudio = new Map();

function lerCache(cache, chave, validadeMs) {
  const item = cache.get(chave);

  if (!item) {
    return null;
  }

  if (Date.now() - item.em > validadeMs) {
    cache.delete(chave);

    return null;
  }

  return item.valor;
}

function gravarCache(cache, chave, valor, limite = 200) {
  cache.set(chave, { valor, em: Date.now() });

  while (cache.size > limite) {
    cache.delete(cache.keys().next().value);
  }
}

const LIMITE_SEGUNDOS = 1800;
const LIMITE_VIDEO_BYTES = 64 * 1024 * 1024;

function formatDuration(seconds) {
  const s = parseInt(seconds, 10) || 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, "0");
  return `${h ? `${h}:` : ""}${mm}:${String(sec).padStart(2, "0")}`;
}

function formatarTamanho(bytes) {
  const total = Number(bytes || 0);
  if (!total || total <= 0) return "0 MB";
  return `${(total / (1024 * 1024)).toFixed(2)} MB`;
}

const YT_PATTERNS = [/^(https?:\/\/)?(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\/.+$/];

function youtubeId(link) {
  const match = link.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{11})/);
  return match ? match[1] : null;
}

function normalizarVideo(v, id) {
  const videoId = v?.videoId || id;
  return {
    id: videoId,
    titulo: v?.title || "",
    autor: v?.author?.name || "",
    segundos: v?.seconds || 0,
    duracao: v?.timestamp || (v?.seconds ? formatDuration(v.seconds) : ""),
    capa: v?.thumbnail || v?.image || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    link: `https://www.youtube.com/watch?v=${videoId}`
  };
}

async function buscarVideo(entrada) {
  const texto = String(entrada || "").trim();
  if (!texto) throw new WarningError("Informe o nome ou o link.");

  const chave = texto.toLowerCase();
  const guardado = lerCache(cacheBusca, chave, CACHE_BUSCA_MS);

  if (guardado) return guardado;

  const resultadoFinal = await buscarVideoSemCache(texto);

  gravarCache(cacheBusca, chave, resultadoFinal);

  return resultadoFinal;
}

async function buscarVideoSemCache(texto) {

  if (YT_PATTERNS.some((p) => p.test(texto))) {
    const id = youtubeId(texto);
    if (!id) throw new WarningError("Não consegui identificar o vídeo desse link.");
    try {
      return normalizarVideo(await yts({ videoId: id }), id);
    } catch {
      return normalizarVideo(null, id);
    }
  }

  let resultado;
  try {
    resultado = await yts(texto);
  } catch {
    throw new WarningError("Não foi possível buscar no YouTube.");
  }

  const videos = (resultado?.videos || []).filter((v) => v.videoId && v.seconds > 0);
  if (!videos.length) throw new WarningError("Nenhuma música ou vídeo encontrado para essa busca.");

  const escolhido = videos.find((v) => v.seconds <= LIMITE_SEGUNDOS);
  if (!escolhido) throw new WarningError("Os resultados dessa busca são muito longos. Tente ser mais específico.");

  return normalizarVideo(escolhido);
}

function baixarStream(url, options) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const stream = yt.download(url, options);
    stream.on("data", (chunk) => chunks.push(chunk));
    stream.on("end", () => resolve(Buffer.concat(chunks)));
    stream.on("error", reject);
  });
}

function montarResultado(tipo, info, buffer, mimetype) {
  return {
    tipo,
    titulo: info.titulo || "Sem título",
    artista: info.autor || "Desconhecido",
    duracao: info.duracao || "",
    capa: info.capa || null,
    url: info.link,
    buffer,
    tamanhoBytes: buffer.length,
    tamanho: formatarTamanho(buffer.length),
    mimetype
  };
}

async function YtAudio(query) {
  const info = typeof query === "object" && query?.id ? query : await buscarVideo(query);

  const guardado = lerCache(cacheAudio, info.id, CACHE_AUDIO_MS);

  if (guardado) return montarResultado("audio", info, guardado, "audio/mp4");

  const buffer = await baixarStream(info.link, {
    filter: { hasAudio: true, hasVideo: false },
    quality: Quality.HighestAudio
  });

  gravarCache(cacheAudio, info.id, buffer, CACHE_AUDIO_MAX);

  return montarResultado("audio", info, buffer, "audio/mp4");
}

async function YtVideo(query) {
  const info = typeof query === "object" && query?.id ? query : await buscarVideo(query);

  if ((Number(info.segundos) || 0) > 600) {
    throw new WarningError("Esse vídeo é muito longo para enviar pelo WhatsApp.");
  }

  const buffer = await baixarStream(info.link, {
    filter: "audioandvideo",
    quality: Quality.Highest
  });

  if (buffer.length > LIMITE_VIDEO_BYTES) {
    throw new WarningError("O vídeo ultrapassou o limite de tamanho para envio.");
  }

  return montarResultado("video", info, buffer, "video/mp4");
}

module.exports = {
  buscarVideo,
  play: YtAudio,
  playvideo: YtVideo,
  YtAudio,
  YtVideo
};