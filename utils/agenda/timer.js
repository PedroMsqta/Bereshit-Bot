const { GRACE_MINUTES, MAX_ATTEMPTS, ACTION_DELAY_MS } = require("./config");
const { BOT_EMOJI } = require("../../config");
const { errorLog, warningLog, infoLog } = require("../terminal");
const banco = require("./banco");
const { getNow, toMinutes } = require("./hora");

const STATE_KEY = Symbol.for("bereshit.agenda");
const RETRY_MS = 5000;

const MESSAGES = {
  open: "🔓 *Grupo aberto automaticamente!* Todos podem enviar mensagens.",
  close:
    "🔒 *Grupo fechado automaticamente!* Só administradores podem enviar mensagens.",
};

function getState() {
  if (!globalThis[STATE_KEY]) {
    globalThis[STATE_KEY] = {
      socket: null,
      timer: null,
      running: false,
      lastDate: null,
      attempts: new Map(),
    };
  }

  return globalThis[STATE_KEY];
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isConnected(socket) {
  if (!socket) {
    return false;
  }

  const ws = socket.ws;

  if (!ws || typeof ws.isOpen !== "boolean") {
    return true;
  }

  return ws.isOpen;
}

function msToNextMinute() {
  return 60_000 - (Date.now() % 60_000) + 200;
}

async function applyAction(socket, groupId, action) {
  await socket.groupSettingUpdate(
    groupId,
    action === "open" ? "not_announcement" : "announcement"
  );

  await sleep(700);

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      await socket.sendMessage(groupId, {
        text: `${BOT_EMOJI} ${MESSAGES[action]}`,
      });

      return;
    } catch (error) {
      if (attempt === 3) {
        warningLog(
          `Agendamento aplicado, mas o aviso não foi enviado no grupo ${groupId}: ${error.message}`
        );

        return;
      }

      await sleep(800);
    }
  }
}

async function runTick(nowOverride) {
  const state = getState();

  if (state.running || !state.socket) {
    return false;
  }

  state.running = true;

  let pending = false;

  try {
    const now = nowOverride || getNow();

    if (state.lastDate !== now.date) {
      state.attempts.clear();
      state.lastDate = now.date;
    }

    for (const [groupId, schedules] of banco.getAllGroups()) {
      const due = schedules
        .filter((item) => {
          const scheduled = toMinutes(item.time);

          return (
            item.lastRun !== now.date &&
            scheduled <= now.minutes &&
            now.minutes - scheduled <= GRACE_MINUTES
          );
        })
        .sort((a, b) => toMinutes(a.time) - toMinutes(b.time));

      if (!due.length) {
        continue;
      }

      if (!isConnected(state.socket)) {
        pending = true;

        continue;
      }

      const target = due[due.length - 1];
      const times = due.map((item) => item.time);
      const key = `${groupId}|${now.date}|${target.time}`;

      try {
        await applyAction(state.socket, groupId, target.action);

        state.attempts.delete(key);
        banco.markRun(groupId, times, now.date);

        infoLog(
          `Agenda: grupo ${groupId} ${target.action === "open" ? "aberto" : "fechado"} (horário ${target.time}).`
        );
      } catch (error) {
        const attempts = (state.attempts.get(key) || 0) + 1;

        if (attempts >= MAX_ATTEMPTS) {
          state.attempts.delete(key);
          banco.markRun(groupId, times, now.date);

          errorLog(
            `Agendamento (${target.action} ${target.time}) falhou no grupo ${groupId}: ${error.message}`
          );
        } else {
          state.attempts.set(key, attempts);

          pending = true;

          warningLog(
            `Agendamento (${target.action} ${target.time}) falhou no grupo ${groupId}, nova tentativa em breve: ${error.message}`
          );
        }
      }

      await sleep(ACTION_DELAY_MS);
    }
  } catch (error) {
    errorLog(`Erro na agenda: ${error.message}`);
  } finally {
    state.running = false;
  }

  return pending;
}

function schedule(delay) {
  const state = getState();

  clearTimeout(state.timer);

  state.timer = setTimeout(async () => {
    let pending = false;

    try {
      pending = await runTick();
    } catch (error) {
      errorLog(`Erro na agenda: ${error.message}`);
    }

    schedule(pending ? RETRY_MS : msToNextMinute());
  }, delay);

  if (typeof state.timer.unref === "function") {
    state.timer.unref();
  }
}

function start() {
  const state = getState();

  if (state.timer) {
    return;
  }

  schedule(2000);
}

function agendaSocket(socket) {
  try {
    if (!socket) {
      return;
    }

    getState().socket = socket;

    start();
  } catch (error) {
    errorLog(`Erro ao iniciar a agenda: ${error.message}`);
  }
}

module.exports = { agendaSocket, runTick };
