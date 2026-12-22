const { TIMEZONE } = require("./config");

function parseTime(input) {
  const text = String(input || "")
    .trim()
    .toLowerCase();

  let match = /^(\d{1,2})[:h.](\d{2})$/.exec(text);

  if (!match) {
    match = /^(\d{1,2})h$/.exec(text);

    if (match) {
      match = [match[0], match[1], "00"];
    }
  }

  if (!match) {
    match = /^(\d{2})(\d{2})$/.exec(text);
  }

  if (!match) {
    return null;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);

  if (hours > 23 || minutes > 59) {
    return null;
  }

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function toMinutes(time) {
  const [hours, minutes] = time.split(":").map(Number);

  return hours * 60 + minutes;
}

function getNow() {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date());

    const values = {};

    for (const { type, value } of parts) {
      values[type] = value;
    }

    return {
      date: `${values.year}-${values.month}-${values.day}`,
      minutes: (Number(values.hour) % 24) * 60 + Number(values.minute),
    };
  } catch (error) {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    return {
      date: `${now.getFullYear()}-${month}-${day}`,
      minutes: now.getHours() * 60 + now.getMinutes(),
    };
  }
}

module.exports = { parseTime, toMinutes, getNow };
