/**
 * Funções comuns que são exportadas
 * para facilitar o uso no index.js.
 * Não suje seu index.js com
 * muitas linhas de código,
 * separe as funções em arquivos separados.
 *
 * @author Dev Pedro </>
 */
const path = require("node:path");
const fs = require("node:fs");
const { writeFile } = require("node:fs/promises");

const { downloadContentFromMessage, delay } = require("baileys");
const {
  TEMP_DIR,
  PREFIX,
  BOT_EMOJI,
  OWNER_NUMBER,
  ASSETS_DIR,
  TIMEOUT_IN_MILLISECONDS_BY_ACTION,
} = require("../config");
const axios = require("axios");
const { errorLog } = require("./terminal");
const { exec } = require("node:child_process");
const { DangerError } = require("../errors");

function loadBereshitFunctions({ socket: bereshit, data }) {
  if (!data?.messages?.length) {
    return null;
  }

  const info = data.messages[0];

  const {
    args,
    body,
    command,
    from,
    fullArgs,
    isReply,
    prefix,
    replyJid,
    userJid: senderJid,
  } = extractDataFromInfo(info);

  if (!from) {
    return null;
  }

  const userJid = info.key?.fromMe ? normalizeJid(bereshit.user?.id) : senderJid;

  const isImage = baileysIs(info, "image");
  const isVideo = baileysIs(info, "video");
  const isSticker = baileysIs(info, "sticker");

  const downloadImage = async (info, fileName) => {
    return await download(info, fileName, "image", "png");
  };

  const downloadSticker = async (info, fileName) => {
    return await download(info, fileName, "sticker", "webp");
  };

  const downloadVideo = async (info, fileName) => {
    return await download(info, fileName, "video", "mp4");
  };

  const typingState = async () => {
    bereshit.sendPresenceUpdate("composing", from).catch(() => {});
    await delay(Math.min(TIMEOUT_IN_MILLISECONDS_BY_ACTION, 120));
  };

  const recordState = async () => {
    bereshit.sendPresenceUpdate("recording", from).catch(() => {});
    await delay(Math.min(TIMEOUT_IN_MILLISECONDS_BY_ACTION, 120));
  };

  const sendText = async (text, mentions) => {
    let optionalParams = {};

    if (mentions?.length) {
      optionalParams = { mentions };
    }

    await typingState();

    return await bereshit.sendMessage(from, {
      text: `${BOT_EMOJI} ${text}`,
      ...optionalParams,
    });
  };

  const reply = async (text) => {
    await typingState();

    return await bereshit.sendMessage(
      from,
      { text: `${BOT_EMOJI} ${text}` },
      { quoted: info }
    );
  };

  const react = async (emoji) => {
    return await bereshit.sendMessage(from, {
      react: {
        text: emoji,
        key: info.key,
      },
    });
  };

  const successReact = async () => {
    return await react("✅");
  };

  const waitReact = async () => {
    return await react("⏳");
  };

  const warningReact = async () => {
    return await react("⚠️");
  };

  const errorReact = async () => {
    return await react("❌");
  };

  const successReply = async (text) => {
    await successReact();
    return await reply(`✅ ${text}`);
  };

  const waitReply = async (text) => {
    await waitReact();
    return await reply(`⏳ Aguarde! ${text || waitMessage}`);
  };

  const warningReply = async (text) => {
    await warningReact();
    return await reply(`⚠️ Atenção! ${text}`);
  };

  const errorReply = async (text) => {
    await errorReact();
    return await reply(`❌ Erro! ${text}`);
  };

  const stickerFromFile = async (file) => {
    return await bereshit.sendMessage(
      from,
      {
        sticker: fs.readFileSync(file),
      },
      { quoted: info }
    );
  };

  const stickerFromURL = async (url) => {
    return await bereshit.sendMessage(
      from,
      {
        sticker: { url },
      },
      { url, quoted: info }
    );
  };

  const imageFromFile = async (file, caption = "") => {
    return await bereshit.sendMessage(
      from,
      {
        image: fs.readFileSync(file),
        caption: caption ? `${BOT_EMOJI} ${caption}` : "",
      },
      { quoted: info }
    );
  };

  const stickerFromInfo = async (info) => {
    const outputPath = path.resolve(TEMP_DIR, getRandomName("webp"));

    if (isImage) {
      const inputPath = await downloadImage(info, "input");

      exec(
        `ffmpeg -i ${inputPath} -vf scale=512:512 ${outputPath}`,
        async (error) => {
          if (error) {
            deleteTempFile(inputPath);
            throw new DangerError(
              "Erro ao converter imagem para sticker!\n\n",
              JSON.stringify(error, null, 2)
            );
          }

          await successReact();
          await stickerFromFile(outputPath);

          deleteTempFile(inputPath);
        }
      );
    } else {
      const inputPath = await downloadVideo(info, "input");

      const sizeInSeconds = 10;

      const seconds =
        info.message?.videoMessage?.seconds ||
        info.message?.extendedTextMessage?.contextInfo?.quotedMessage
          ?.videoMessage?.seconds;

      const haveSecondsRule = seconds <= sizeInSeconds;

      if (!haveSecondsRule) {
        deleteTempFile(inputPath);

        throw new DangerError(
          `O vídeo que você enviou tem mais de ${sizeInSeconds} segundos!

Envie um vídeo menor!`
        );
      }

      exec(
        `ffmpeg -i ${inputPath} -y -vcodec libwebp -fs 0.99M -filter_complex "[0:v] scale=512:512,fps=12,pad=512:512:-1:-1:color=white@0.0,split[a][b];[a]palettegen=reserve_transparent=on:transparency_color=ffffff[p];[b][p]paletteuse" -f webp ${outputPath}`,
        async (error) => {
          if (error) {
            deleteTempFile(inputPath);
            throw new DangerError(
              "Erro ao converter vídeo para sticker!\n\n",
              JSON.stringify(error, null, 2)
            );
          }

          await successReact();
          await stickerFromFile(outputPath);

          fs.unlinkSync(inputPath);
          fs.unlinkSync(outputPath);
        }
      );
    }
  };

  const imageFromURL = async (url, caption = "") => {
    return await bereshit.sendMessage(
      from,
      {
        image: { url },
        caption: caption ? `${BOT_EMOJI} ${caption}` : "",
      },
      { url, quoted: info }
    );
  };

  const audioFromURL = async (url) => {
    if (!url || typeof url !== "string") {
      await bereshit.sendMessage(from, { text: `${BOT_EMOJI} URL inválida.` }, { quoted: info });
      return null;
    }
    const { exec } = require("node:child_process");
    const fs = require("node:fs");
    const os = require("node:os");
    const path = require("node:path");
    const ua = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";
    let lastErr;
    for (let i = 0; i < 3; i++) {
      try {
        const r = await axios.get(url, {
          responseType: "arraybuffer",
          timeout: 30000,
          maxRedirects: 5,
          validateStatus: (s) => s >= 200 && s < 400,
          headers: {
            "User-Agent": ua,
            "Accept": "audio/*,video/*,application/octet-stream,*/*",
            "Accept-Language": "pt-BR,pt;q=0.9",
            "Referer": "https://www.google.com/",
          },
        });
        const rawBuf = Buffer.from(r.data);
        if (rawBuf.length < 512) throw new Error("resposta vazia");

        const tmpIn = path.join(os.tmpdir(), `in_${Date.now()}`);
        const tmpOut = path.join(os.tmpdir(), `out_${Date.now()}.ogg`);
        fs.writeFileSync(tmpIn, rawBuf);

        await new Promise((resolve, reject) => {
          exec(`ffmpeg -y -i "${tmpIn}" -vn -ar 48000 -ac 1 -c:a libopus -b:a 32k -avoid_negative_ts make_zero "${tmpOut}"`, (err) => {
            if (err) reject(err); else resolve();
          });
        });

        const outBuf = fs.readFileSync(tmpOut);
        fs.unlinkSync(tmpIn);
        fs.unlinkSync(tmpOut);

        if (outBuf.length < 512) throw new Error("conversão falhou");

        return await bereshit.sendMessage(from, {
          audio: outBuf,
          mimetype: "audio/ogg; codecs=opus",
          ptt: false,
        }, { quoted: info });
      } catch (e) {
        lastErr = e;
        await new Promise((r) => setTimeout(r, 500));
      }
    }
    await bereshit.sendMessage(from, {
      text: `${BOT_EMOJI} Não consegui baixar ou converter o áudio. Tente novamente.`,
    }, { quoted: info });
    return null;
  };

  const videoFromURL = async (url) => {
    return await bereshit.sendMessage(
      from,
      {
        video: { url },
      },
      { url, quoted: info }
    );
  };

  const getSenderIds = () =>
    new Set(
      [
        userJid,
        senderJid,
        info.key?.participant,
        info.key?.participantAlt,
        ...(info.key?.fromMe ? [bereshit.user?.id, bereshit.user?.lid] : []),
      ]
        .filter(Boolean)
        .map(normalizeJid)
    );

  const checkUserRole = async (jid, type) => {
    try {
      const { participants, owner, ownerPn } = await bereshit.groupMetadata(from);

      const identities =
        jid === userJid ? getSenderIds() : new Set([normalizeJid(jid)]);

      const participant = participants.find((participant) =>
        [participant.id, participant.phoneNumber, participant.lid]
          .filter(Boolean)
          .some((id) => identities.has(normalizeJid(id)))
      );

      if (!participant) {
        return false;
      }

      const participantIds = [
        participant.id,
        participant.phoneNumber,
        participant.lid,
      ]
        .filter(Boolean)
        .map(normalizeJid);

      const groupOwnerIds = [owner, ownerPn].filter(Boolean).map(normalizeJid);

      const isOwner =
        participantIds.some((id) => groupOwnerIds.includes(id)) ||
        participant.admin === "superadmin";

      const isAdmin = participant.admin === "admin";

      const ownerNumber = onlyNumbers(OWNER_NUMBER);

      const isBotOwner =
        !!info.key?.fromMe ||
        [...participantIds, ...identities]
          .filter((id) => id.endsWith("@s.whatsapp.net"))
          .some((id) => onlyNumbers(id) === ownerNumber);

      if (type === "owner") {
        return isOwner || isBotOwner;
      }

      if (type === "admin") {
        return isOwner || isBotOwner || isAdmin;
      }

      return false;
    } catch (error) {
      return false;
    }
  };

  const isAdmin = async (jid) => checkUserRole(jid, "admin");
  const isOwner = async (jid) => checkUserRole(jid, "owner");

  const ban = async (from, userJid) => {
    await bereshit.groupParticipantsUpdate(from, [userJid], "remove");
  };

  return {
    args,
    body,
    command,
    from,
    fullArgs,
    info,
    isImage,
    isReply,
    isSticker,
    isVideo,
    bereshit,
    prefix,
    replyJid,
    userJid,
    audioFromURL,
    ban,
    downloadImage,
    downloadSticker,
    downloadVideo,
    errorReact,
    errorReply,
    imageFromFile,
    imageFromURL,
    stickerFromInfo,
    isAdmin,
    isOwner,
    react,
    recordState,
    reply,
    sendText,
    stickerFromFile,
    stickerFromURL,
    successReact,
    successReply,
    typingState,
    videoFromURL,
    waitReact,
    waitReply,
    warningReact,
    warningReply,
  };
}

function normalizeJid(jid) {
  if (!jid || typeof jid !== "string") {
    return jid;
  }

  return jid.replace(/:\d+(?=@)/, "");
}

function extractDataFromInfo(info) {
  const textMessage = info.message?.conversation;
  const extendedTextMessage = info.message?.extendedTextMessage;
  const extendedTextMessageText = extendedTextMessage?.text;
  const imageTextMessage = info.message?.imageMessage?.caption;
  const videoTextMessage = info.message?.videoMessage?.caption;

  const body =
    textMessage ||
    extendedTextMessageText ||
    imageTextMessage ||
    videoTextMessage;

  if (!body) {
    return {
      args: [],
      body: "",
      command: "",
      from: "",
      fullArgs: "",
      isReply: false,
      prefix: "",
      replyJid: "",
      userJid: "",
    };
  }

  const isReply =
    !!extendedTextMessage && !!extendedTextMessage.contextInfo?.quotedMessage;

  const replyJid =
    !!extendedTextMessage && !!extendedTextMessage.contextInfo?.participant
      ? extendedTextMessage.contextInfo.participant
      : null;

  const sender = info?.key?.participant?.endsWith("@lid")
    ? info.key.participantAlt || info.key.participant
    : info?.key?.participant;

  const userJid = normalizeJid(sender);

  const [command, ...args] = body.split(" ");

  const prefix = command.charAt(0);

  const commandWithoutPrefix = command.replace(new RegExp(`^[${PREFIX}]+`), "");

  return {
    args: splitByCharacters(args.join(" "), ["\\", "|", "/"]),
    body,
    command: formatCommand(commandWithoutPrefix),
    from: info?.key?.remoteJid,
    fullArgs: args.join(" "),
    isReply,
    prefix,
    replyJid,
    userJid,
  };
}

function getRandomNumber(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function onlyLettersAndNumbers(text) {
  return text.replace(/[^a-zA-Z0-9]/g, "");
}

function removeAccentsAndSpecialCharacters(text) {
  if (!text) {
    return "";
  }

  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function onlyNumbers(text) {
  if (!text) {
    return "";
  }

  return text.replace(/[^0-9]/g, "");
}

function deleteTempFile(file) {
  setTimeout(() => {
    try {
      if (file && fs.existsSync(file)) {
        fs.unlinkSync(file);
      }
    } catch (error) {
      errorLog(
        "Erro ao deletar arquivo temporário!\n\n",
        JSON.stringify(error, null, 2)
      );
    }
  }, 30_000);
}

function formatCommand(text) {
  return onlyLettersAndNumbers(
    removeAccentsAndSpecialCharacters(text.toLocaleLowerCase().trim())
  );
}

function splitByCharacters(str, characters) {
  characters = characters.map((char) => (char === "\\" ? "\\\\" : char));
  const regex = new RegExp(`[${characters.join("")}]`);

  return str
    .split(regex)
    .map((str) => str.trim())
    .filter(Boolean);
}

function baileysIs(info, context) {
  return !!getContent(info, context);
}

function getContent(info, context) {
  return (
    info.message?.[`${context}Message`] ||
    info.message?.extendedTextMessage?.contextInfo?.quotedMessage?.[
      `${context}Message`
    ]
  );
}

function checkPrefix(prefix) {
  return PREFIX === prefix;
}

async function getProfileImageData(userJid, bereshit) {
  let profileImage = "";
  let buffer = null;
  let success = true;

  try {
    profileImage = await bereshit.profilePictureUrl(userJid, "image");

    buffer = await getBuffer(profileImage);

    const tempImage = path.resolve(TEMP_DIR, getRandomName("png"));

    fs.writeFileSync(tempImage, buffer);

    profileImage = tempImage;
  } catch (error) {
    success = false;

    profileImage = path.resolve(ASSETS_DIR, "images", "default-user.png");

    buffer = fs.readFileSync(profileImage);
  } finally {
    deleteTempFile(profileImage);
  }

  return { buffer, profileImage, success };
}

async function download(info, fileName, context, extension) {
  const content = getContent(info, context);

  if (!content) {
    return null;
  }

  const stream = await downloadContentFromMessage(content, context);

  let buffer = Buffer.from([]);

  for await (const chunk of stream) {
    buffer = Buffer.concat([buffer, chunk]);
  }

  const filePath = path.resolve(TEMP_DIR, `${fileName}.${extension}`);

  await writeFile(filePath, buffer);

  return filePath;
}

function isLink(text) {
  const regex = /(https?:\/\/(?:www\.)?[a-zA-Z0-9-]+\.[a-zA-Z]{2,}(?:\/\S*)?)/g;

  return regex.test(text);
}

function toUserJid(number) {
  return `${onlyNumbers(number)}@s.whatsapp.net`;
}

function getBuffer(url, options) {
  return new Promise((resolve, reject) => {
    axios({
      method: "get",
      url,
      headers: {
        DNT: 1,
        "Upgrade-Insecure-Request": 1,
        range: "bytes=0-",
      },
      ...options,
      responseType: "arraybuffer",
      proxy: options?.proxy || false,
    })
      .then((res) => {
        resolve(res.data);
      })
      .catch(reject);
  });
}

async function getJSON(url, options) {
  try {
    const { data } = await axios.get(url, options);

    return data;
  } catch (error) {
    return null;
  }
}

function getRandomName(extension) {
  const fileName = getRandomNumber(0, 999999);

  if (!extension) {
    return fileName.toString();
  }

  return `${fileName}.${extension}`;
}

module.exports = {
  checkPrefix,
  deleteTempFile,
  download,
  formatCommand,
  getBuffer,
  getContent,
  getJSON,
  getProfileImageData,
  getRandomName,
  getRandomNumber,
  isLink,
  loadBereshitFunctions,
  onlyLettersAndNumbers,
  onlyNumbers,
  removeAccentsAndSpecialCharacters,
  splitByCharacters,
  toUserJid,
};
