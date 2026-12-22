const config = require("./config");
const banco = require("./banco");
const { parseTime } = require("./hora");
const { agendaSocket } = require("./timer");

const ACOES = {
  open: { label: "abrir", icon: "🔓" },
  close: { label: "fechar", icon: "🔒" },
};

module.exports = {
  config,
  ACOES,
  socket: agendaSocket,
  hora: parseTime,
  adicionar: banco.addSchedule,
  listar: banco.listSchedules,
  remover: banco.removeSchedule,
  limpar: banco.clearSchedules,
};
