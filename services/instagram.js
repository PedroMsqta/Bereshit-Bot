const { execFile } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const axios = require("axios");
const { WarningError } = require("../errors");

const TIMEOUT = 120000;

async function resolverUrl(url) {
  try {
    const res = await axios.get(url, {
      maxRedirects: 5,
      validateStatus: () => true,
      timeout: 15000,
      headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36" },
    });
    return res.request?.res?.responseUrl || url;
  } catch {
    return url;
  }
}

function ytDlpJson(url) {
  return new Promise((resolve, reject) => {
    execFile("yt-dlp", [url, "--dump-json", "--no-warnings", "--no-playlist"], { timeout: TIMEOUT }, (err, stdout) => {
      if (err) return reject(new Error("Não foi possível obter os dados. O post pode ser privado."));
      const line = String(stdout).split("\n").find(l => l.trim().startsWith("{"));
      if (!line) return reject(new Error("Metadados não encontrados"));
      resolve(JSON.parse(line));
    });
  });
}

async function ytDlpBuffer(url) {
  const tmp = path.join(os.tmpdir(), `instagram-${Date.now()}.mp4`);
  try {
    await new Promise((resolve, reject) => {
      execFile("yt-dlp", [
        url,
        "-f", "best[ext=mp4]/best",
        "--no-warnings",
        "--no-playlist",
        "--no-part",
        "--merge-output-format", "mp4",
        "-o", tmp,
      ], { timeout: TIMEOUT, maxBuffer: 50 * 1024 * 1024 }, (err) => {
        if (err) return reject(new Error("Não foi possível baixar o vídeo do Instagram."));
        resolve();
      });
    });
    const buf = await fs.readFile(tmp);
    if (!buf || buf.length === 0) throw new Error("Vídeo vazio.");
    return buf;
  } finally {
    await fs.unlink(tmp).catch(() => {});
  }
}

async function play(query) {
  let url = typeof query === "object" && query?.link ? query.link : query;
  if (!url.includes("instagram.com")) throw new WarningError("Envie um link válido do Instagram.");
  url = await resolverUrl(url);
  const meta = await ytDlpJson(url);
  const buffer = await ytDlpBuffer(url);
  return {
    tipo: "video",
    titulo: meta.title || "Instagram",
    artista: meta.uploader || "Desconhecido",
    duracao: meta.duration || "",
    buffer,
    mimetype: "video/mp4",
  };
}

async function buscarVideo(url) {
  return { link: String(url || "").trim() };
}

module.exports = { buscarVideo, play };
