/**
 * Script de
 * inicialização do bot.
 *
 * Este script é
 * responsável por
 * iniciar a conexão
 * com o WhatsApp.
 *
 * Não é recomendado alterar
 * este arquivo,
 * a menos que você saiba
 * o que está fazendo.
 *
 * @author Dev Pedro
 */
const _originalLog = console.log;
const _originalError = console.error;
const _suppressed = ["Closing session: SessionEntry", "Bad MAC"];

const _shouldSuppress = (args) =>
  typeof args[0] === "string" &&
  _suppressed.some((pattern) => args[0].includes(pattern));

console.log = (...args) => {
  if (_shouldSuppress(args)) return;
  _originalLog.apply(console, args);
};

console.error = (...args) => {
  if (_shouldSuppress(args)) return;
  _originalError.apply(console, args);
};

const fs = require("node:fs");
const path = require("node:path");

const DATA_ROOT = "/data";

function mergeIntoData(local, target) {
  for (const name of fs.readdirSync(local)) {
    const source = path.join(local, name);
    const destination = path.join(target, name);

    if (!fs.existsSync(destination) || name.endsWith(".js")) {
      fs.cpSync(source, destination, { recursive: true, force: true });
    }
  }
}

function persistFolder(name) {
  try {
    fs.accessSync(DATA_ROOT, fs.constants.W_OK);
  } catch {
    return;
  }

  const target = path.join(DATA_ROOT, name);
  const local = path.join(__dirname, name);

  try {
    fs.mkdirSync(target, { recursive: true });

    const stat = fs.lstatSync(local, { throwIfNoEntry: false });

    if (stat?.isSymbolicLink()) {
      return;
    }

    if (stat) {
      mergeIntoData(local, target);

      fs.rmSync(local, { recursive: true, force: true });
    }

    fs.symlinkSync(target, local, "dir");
  } catch (error) {
    _originalLog(
      `[persistência] Não foi possível manter a pasta ${name} em ${DATA_ROOT}: ${error.message}`
    );
  }
}

persistFolder("baileys");
persistFolder("database");

const {
  default: makeWASocket,
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestWaWebVersion,
  isJidBroadcast,
  isJidStatusBroadcast,
  isJidNewsletter,
  delay,
  Browsers,
  makeCacheableSignalKeyStore,
} = require("baileys");
const pino = require("pino");
const { BAILEYS_CREDS_DIR } = require("./config");
const { runBereshit } = require("./index");
const { onlyNumbers } = require("./utils/functions");
const {
  textInput,
  infoLog,
  warningLog,
  errorLog,
  successLog,
  tutorLog,
  bannerLog,
} = require("./utils/terminal");
const { evento } = require("./utils/bemvindo");
const { agendaSocket } = require("./utils/agenda/timer");

process.on("unhandledRejection", (reason) => {
  errorLog(`Erro não tratado: ${reason?.message || reason}`);
});

process.on("uncaughtException", (error) => {
  errorLog(`Exceção não tratada: ${error?.message || error}`);
});

const MAX_CONCURRENT_HANDLERS = 40;
const MAX_MESSAGE_AGE_SECONDS = 120;
const GROUP_CACHE_TTL_MS = 10 * 60 * 1000;
const STABLE_CONNECTION_MS = 60_000;
const BAD_SESSION_STREAK_LIMIT = 6;
const MAX_RECONNECT_DELAY_MS = 60_000;
const FALLBACK_WA_VERSION = [2, 3000, 1056616254];

const logger = pino({ level: "silent" });

const retryCounters = new Map();

const msgRetryCounterCache = {
  get: (key) => retryCounters.get(key),
  set: (key, value) => {
    retryCounters.set(key, value);

    setTimeout(() => retryCounters.delete(key), 5 * 60 * 1000).unref();
  },
  del: (key) => retryCounters.delete(key),
  flushAll: () => retryCounters.clear(),
};

function clearAuthFolder(keepCreds = false) {
  if (!fs.existsSync(BAILEYS_CREDS_DIR)) {
    return;
  }

  for (const file of fs.readdirSync(BAILEYS_CREDS_DIR)) {
    if (file !== ".gitignore") {
      if (keepCreds && file === "creds.json") {
        continue;
      }
      fs.rmSync(`${BAILEYS_CREDS_DIR}/${file}`, { recursive: true, force: true });
    }
  }
}

function getReconnectDelay(attempts, code) {
  if (code === DisconnectReason.restartRequired) {
    return 1000;
  }

  if (attempts === 0) {
    return 2000 + Math.random() * 1000;
  }

  const exponentialDelay = Math.min(MAX_RECONNECT_DELAY_MS, 3000 * 2 ** attempts);

  return exponentialDelay + Math.random() * 2000;
}

function disposeSocket(socket) {
  try {
    socket.ev.removeAllListeners();
  } catch {}

  try {
    socket.end(undefined);
  } catch {}
}

let runningHandlers = 0;
const waitingHandlers = [];

function drainHandlers() {
  while (runningHandlers < MAX_CONCURRENT_HANDLERS && waitingHandlers.length) {
    const task = waitingHandlers.shift();

    runningHandlers += 1;

    Promise.resolve()
      .then(task)
      .catch((error) => {
        errorLog(`Erro ao processar mensagem: ${error?.message || error}`);
      })
      .finally(() => {
        runningHandlers -= 1;
        drainHandlers();
      });
  }
}

function enqueueHandler(task) {
  waitingHandlers.push(task);
  drainHandlers();
}

function messageAgeSeconds(message) {
  const stamp = message?.messageTimestamp;
  const value =
    stamp && typeof stamp === "object" && typeof stamp.toNumber === "function"
      ? stamp.toNumber()
      : Number(stamp);

  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }

  return Math.floor(Date.now() / 1000) - value;
}

let pairingPhone = null;
let reconnectAttempts = 0;
let badSessionStreak = 0;
let activeSocket = null;
let reconnecting = false;
let waVersion = FALLBACK_WA_VERSION;

bannerLog();

async function askPairingPhone() {
  warningLog("Credenciais ainda não configuradas!");

  let enableTutor = "s";

  do {
    if (!["s", "n"].includes(enableTutor)) {
      errorLog("Opção inválida! Tente novamente.");
    }

    enableTutor = await textInput(
      "Deseja ativar o tutor com explicações detalhadas para instalação no termux? (s/n): "
    );
  } while (!["s", "n"].includes(enableTutor));

  infoLog(
    'Informe o número do Bot assim como está no WhatsApp, somente números (exemplo: "5511920202020")'
  );

  const phoneNumber = onlyNumbers(
    await textInput("Informe o seu número de telefone: ")
  );

  if (!phoneNumber) {
    errorLog(
      'Número de telefone inválido! Tente novamente com o comando "yarn start" ou "npm start".'
    );

    process.exit(1);
  }

    if (enableTutor === "s") {
      await delay(1000);

      tutorLog("Estamos gerando seu código... lembre-se:\n");

      await delay(5000);

      tutorLog(
        `1. Depois que colar o código no WhatsApp, aguarde 10 segundos e depois pare o bot com CTRL + C.
        
⌛ Gerando código, aguarde.. 25% concluído.\n`
      );

      await delay(10_000);

      tutorLog(
        `2. Depois de parar o bot, 
abra o MT Manager ou ZArchiver na pasta:

📁 Bereshit Bot ☁︎  
    
Abra o arquivo config.js e configure:

- Seu prefixo ( o padrão é: / )
- Número do bot
- Número do dono do bot

⌛ Gerando código, aguarde... 50% concluído.\n`,
        "cyan"
      );

      await delay(10_000);

      tutorLog(
        `3. Depois, abra o termux e digite:
      
cd /sdcard/Bereshit Bot ☁︎

⌛ Gerando código, aguarde... 75% concluído.\n`
      );

      await delay(10_000);

      tutorLog(
        `4. Por último, inicie o bot com:
  
yarn start

ou

npm start

✅ Geração concluída! Enviando código...\n`,
        "green"
      );

      await delay(5_000);
    }

  return phoneNumber;
}

function scheduleStart(delayMs = 0) {
  setTimeout(() => {
    startConnection().catch((error) => {
      errorLog(`Falha ao iniciar a conexão: ${error.message}`);

      scheduleStart(5000);
    });
  }, delayMs);
}

async function startConnection() {
  const { state, saveCreds } = await useMultiFileAuthState(BAILEYS_CREDS_DIR);

  const isRegistered = () => Boolean(state.creds.registered || state.creds.me);

  if (!isRegistered() && !pairingPhone) {
    pairingPhone = await askPairingPhone();
  }

  try {
    const { version } = await fetchLatestWaWebVersion();

    waVersion = version;
  } catch (error) {
    warningLog("Não foi possível buscar a versão do WhatsApp. Usando a última conhecida.");
  }

  const groupCache = new Map();
  let rawGroupMetadata = null;

  const cachedMetadata = async (jid) => {
    const hit = groupCache.get(jid);

    if (hit && Date.now() - hit.at < GROUP_CACHE_TTL_MS) {
      return hit.data;
    }

    const data = await rawGroupMetadata(jid);

    groupCache.set(jid, { data, at: Date.now() });

    return data;
  };

  const socket = makeWASocket({
    version: waVersion,
    browser: Browsers.macOS("Chrome"),
    logger,
    printQRInTerminal: false,
    connectTimeoutMs: 60_000,
    defaultQueryTimeoutMs: 60_000,
    keepAliveIntervalMs: 25_000,
    retryRequestDelayMs: 350,
    maxMsgRetryCount: 5,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger),
    },
    msgRetryCounterCache,
    cachedGroupMetadata: (jid) => cachedMetadata(jid),
    shouldIgnoreJid: (jid) =>
      isJidBroadcast(jid) || isJidStatusBroadcast(jid) || isJidNewsletter(jid),
    markOnlineOnConnect: true,
    shouldSyncHistoryMessage: () => false,
    getMessage: async () => undefined,
  });

  rawGroupMetadata = socket.groupMetadata.bind(socket);
  socket.groupMetadata = cachedMetadata;

  activeSocket = socket;
  reconnecting = false;

  agendaSocket(socket);

  let pairingRequested = false;
  let openedAt = 0;

  socket.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (socket !== activeSocket) {
      return;
    }

    if (qr && pairingPhone && !isRegistered() && !pairingRequested) {
      pairingRequested = true;

      try {
        const code = await socket.requestPairingCode(pairingPhone);

        infoLog(`Código de pareamento: ${code}`);
      } catch (error) {
        pairingRequested = false;
        errorLog(`Falha ao solicitar o código de pareamento: ${error.message}`);
      }
    }

    if (connection === "open") {
      openedAt = Date.now();
      successLog("Fui conectado com sucesso!");
      return;
    }

    if (connection !== "close" || reconnecting) {
      return;
    }

    reconnecting = true;

    const statusCode = lastDisconnect?.error?.output?.statusCode;
    const uptime = openedAt ? Date.now() - openedAt : 0;

    openedAt = 0;

    if (uptime >= STABLE_CONNECTION_MS) {
      reconnectAttempts = 0;
      badSessionStreak = 0;
    }

    warningLog(
      `Motivo da desconexão: ${statusCode} - ${lastDisconnect?.error?.message} (conectado por ${Math.round(uptime / 1000)}s)`
    );

    disposeSocket(socket);

    const neverPaired = !isRegistered();

    if (neverPaired) {
      clearAuthFolder(false);
      warningLog("Pareamento não concluído. Vou gerar um novo código.");
    }

    if (!neverPaired && statusCode === DisconnectReason.loggedOut) {
      errorLog("O WhatsApp encerrou esta sessão. Apagando o login e reiniciando para parear de novo...");

      clearAuthFolder(false);

      process.exit(1);
    }

    if (
      !neverPaired &&
      (statusCode === DisconnectReason.connectionReplaced ||
        statusCode === DisconnectReason.forbidden)
    ) {
      errorLog(
        'Desconexão definitiva! Apague a pasta "baileys" e inicie o bot novamente para parear.'
      );

      return;
    }

    if (statusCode === DisconnectReason.badSession) {
      badSessionStreak += 1;

      if (badSessionStreak >= BAD_SESSION_STREAK_LIMIT) {
        warningLog(
          "Sessão realmente corrompida. Limpando chaves e mantendo o login..."
        );

        clearAuthFolder(true);

        badSessionStreak = 0;
      }
    } else {
      badSessionStreak = 0;
    }

    switch (statusCode) {
      case DisconnectReason.badSession:
        warningLog("Erro temporário na conexão.");
        break;
      case DisconnectReason.connectionClosed:
        warningLog("Conexão fechada!");
        break;
      case DisconnectReason.connectionLost:
        warningLog("Conexão perdida!");
        break;
      case DisconnectReason.multideviceMismatch:
        warningLog("Dispositivo incompatível!");
        break;
      case DisconnectReason.restartRequired:
        infoLog("Reiniciando a conexão...");
        break;
      case DisconnectReason.unavailableService:
        warningLog("Serviço indisponível!");
        break;
    }

    const delayMs = getReconnectDelay(reconnectAttempts, statusCode);

    if (statusCode !== DisconnectReason.restartRequired) {
      reconnectAttempts += 1;
    }

    infoLog(`Reconectando em ${Math.round(delayMs / 1000)}s...`);

    scheduleStart(delayMs);
  });

  socket.ev.on("creds.update", () => {
    Promise.resolve(saveCreds()).catch((error) => {
      errorLog(`Falha ao salvar as credenciais: ${error.message}`);
    });
  });

  socket.ev.on("messages.upsert", (data) => {
    for (const message of data?.messages ?? []) {
      if (messageAgeSeconds(message) > MAX_MESSAGE_AGE_SECONDS) {
        continue;
      }

      enqueueHandler(() =>
        runBereshit({ socket, data: { ...data, messages: [message] } })
      );
    }
  });

  socket.ev.on("groups.update", (updates) => {
    for (const update of updates ?? []) {
      if (update?.id) {
        groupCache.delete(update.id);
      }
    }
  });

  socket.ev.on("group-participants.update", (data) => {
    if (data?.id) {
      groupCache.delete(data.id);
    }
  });

  socket.ev.on("group-participants.update", (data) => {
    Promise.resolve(evento({ socket, data })).catch((error) => {
      errorLog(`Erro no evento de grupo: ${error.message}`);
    });
  });

  return socket;
}

startConnection().catch((error) => {
  errorLog(`Falha ao iniciar a conexão: ${error.message}`);

  scheduleStart(5000);
});
