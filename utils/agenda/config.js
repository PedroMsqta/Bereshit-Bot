const path = require("node:path");

exports.TIMEZONE = "America/Sao_Paulo";

exports.TICK_INTERVAL_MS = 30_000;

exports.GRACE_MINUTES = 15;

exports.MAX_ATTEMPTS = 3;

exports.MAX_SCHEDULES_PER_GROUP = 20;

exports.MAX_TIMES_PER_COMMAND = 10;

exports.ACTION_DELAY_MS = 1000;

exports.DATA_FILE = path.resolve(
  __dirname,
  "..",
  "..",
  "database",
  "agenda.json"
);
