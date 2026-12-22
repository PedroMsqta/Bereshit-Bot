const fs = require("node:fs");
const path = require("node:path");
const { DATA_FILE, MAX_SCHEDULES_PER_GROUP } = require("./config");
const { parseTime, toMinutes, getNow } = require("./hora");

let cache = null;

function emptyData() {
  return { version: 1, groups: {} };
}

function sanitize(raw) {
  const data = emptyData();

  if (!raw || typeof raw !== "object" || typeof raw.groups !== "object") {
    return data;
  }

  for (const [groupId, schedules] of Object.entries(raw.groups || {})) {
    if (!groupId.endsWith("@g.us") || !Array.isArray(schedules)) {
      continue;
    }

    const seen = new Set();
    const valid = [];

    for (const item of schedules) {
      const time = parseTime(item?.time);

      if (
        !time ||
        seen.has(time) ||
        (item.action !== "open" && item.action !== "close")
      ) {
        continue;
      }

      seen.add(time);

      valid.push({
        time,
        action: item.action,
        lastRun: typeof item.lastRun === "string" ? item.lastRun : null,
        createdAt: typeof item.createdAt === "string" ? item.createdAt : null,
        createdBy: typeof item.createdBy === "string" ? item.createdBy : null,
      });
    }

    if (valid.length) {
      data.groups[groupId] = valid;
    }
  }

  return data;
}

function load() {
  if (cache) {
    return cache;
  }

  try {
    if (!fs.existsSync(DATA_FILE)) {
      cache = emptyData();

      return cache;
    }

    cache = sanitize(JSON.parse(fs.readFileSync(DATA_FILE, "utf8")));
  } catch (error) {
    try {
      fs.renameSync(DATA_FILE, `${DATA_FILE}.corrompido`);
    } catch (renameError) {
      cache = null;
    }

    cache = emptyData();
  }

  return cache;
}

function save() {
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });

    const tempFile = `${DATA_FILE}.tmp`;

    fs.writeFileSync(tempFile, JSON.stringify(load(), null, 2));
    fs.renameSync(tempFile, DATA_FILE);

    return true;
  } catch (error) {
    return false;
  }
}

function sortByTime(schedules) {
  return [...schedules].sort((a, b) => toMinutes(a.time) - toMinutes(b.time));
}

function listSchedules(groupId) {
  return sortByTime(load().groups[groupId] || []).map((item) => ({ ...item }));
}

function getAllGroups() {
  return Object.entries(load().groups).map(([groupId, schedules]) => [
    groupId,
    schedules.map((item) => ({ ...item })),
  ]);
}

function addSchedule(groupId, time, action, createdBy) {
  const data = load();
  const schedules = data.groups[groupId] || [];
  const existing = schedules.find((item) => item.time === time);

  if (existing) {
    return {
      status: existing.action === action ? "duplicate" : "conflict",
      existing: existing.action,
    };
  }

  if (schedules.length >= MAX_SCHEDULES_PER_GROUP) {
    return { status: "limit" };
  }

  const now = getNow();

  schedules.push({
    time,
    action,
    lastRun: toMinutes(time) <= now.minutes ? now.date : null,
    createdAt: new Date().toISOString(),
    createdBy: createdBy || null,
  });

  data.groups[groupId] = schedules;

  if (!save()) {
    schedules.pop();

    if (!schedules.length) {
      delete data.groups[groupId];
    }

    return { status: "error" };
  }

  return {
    status: "added",
    today: toMinutes(time) > now.minutes,
  };
}

function removeSchedule(groupId, time) {
  const data = load();
  const schedules = data.groups[groupId] || [];
  const index = schedules.findIndex((item) => item.time === time);

  if (index === -1) {
    return null;
  }

  const [removed] = schedules.splice(index, 1);

  if (!schedules.length) {
    delete data.groups[groupId];
  }

  if (!save()) {
    data.groups[groupId] = schedules;
    schedules.splice(index, 0, removed);

    return false;
  }

  return removed;
}

function clearSchedules(groupId) {
  const data = load();
  const schedules = data.groups[groupId] || [];

  if (!schedules.length) {
    return 0;
  }

  delete data.groups[groupId];

  if (!save()) {
    data.groups[groupId] = schedules;

    return -1;
  }

  return schedules.length;
}

function markRun(groupId, times, date) {
  const schedules = load().groups[groupId];

  if (!schedules) {
    return;
  }

  for (const item of schedules) {
    if (times.includes(item.time)) {
      item.lastRun = date;
    }
  }

  save();
}

module.exports = {
  listSchedules,
  getAllGroups,
  addSchedule,
  removeSchedule,
  clearSchedules,
  markRun,
};
