const { execFile } = require("node:child_process");
const { WarningError } = require("../errors");

const TIMEOUT_DOWNLOAD = 60000;

function executarYtDlpJson(url) {
  return new Promise((resolve, reject) => {
    execFile("yt-dlp", [url, "--dump-json", "--no-warnings", "--no-playlist"], { timeout: TIMEOUT_DOWNLOAD }, (erro, stdout) => {
      if (erro) return reject(new Error("Não foi possível obter os dados. O post pode ser privado."));
      const linha = String(stdout).split("\n").find(l => l.trim().startsWith("{"));
      if (!linha) return reject(new Error("Metadados não encontrados"));
      resolve(JSON.parse(linha));
    });
  });
}

function executarYtDlpBuffer(url) {
  return new Promise((resolve, reject) => {
    execFile("yt-dlp", [
      url,
      "-f", "best[ext=mp4]/best",
      "--no-warnings",
      "--no-playlist",
      "-o", "-"
    ], { encoding: "buffer", maxBuffer: 150 * 1024 * 1024, timeout: TIMEOUT_DOWNLOAD }, (erro, stdout) => {
      if (erro) return reject(new Error("Não foi possível baixar o vídeo."));
      if (!stdout || stdout.length === 0) return reject(new Error("Vídeo vazio."));
      resolve(stdout);
    });
  });
}

async function play(query) {
  const url = typeof query === "object" && query?.link ? query.link : query;
  if (!url.includes("instagram.com")) throw new WarningError("Envie um link válido do Instagram.");

  let meta;
  try {
    meta = await executarYtDlpJson(url);
  } catch (err) {
    throw new WarningError(err.message);
  }

  let buffer;
  try {
    buffer = await executarYtDlpBuffer(url);
  } catch (err) {
    throw new WarningError(err.message);
  }

  return {
    tipo: "video",
    titulo: meta.title || "Instagram",
    artista: meta.uploader || "Desconhecido",
    duracao: meta.duration || "",
    buffer,
    mimetype: "video/mp4"
  };
}

async function buscarVideo(url) {
  return { link: String(url || "").trim() };
}

module.exports = {
  buscarVideo,
  play
};