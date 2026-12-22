/**
 * Menus
 *
 * @author Dev Pedro </>
 */
const { BOT_NAME, PREFIX } = require("../config");

exports.menu = () => {
  const date = new Date();

  return `╭━━⪩ BEM VINDO! ⪨━━
▢
▢ • ${BOT_NAME}
▢ • Data: ${date.toLocaleDateString("pt-br")}
▢ • Hora: ${date.toLocaleTimeString("pt-br")}
▢ • Prefixo: ${PREFIX}
▢
╰━━─「🪐」─━━

╭━━⪩ DONO ⪨━━
▢
▢ • ${PREFIX}off
▢ • ${PREFIX}on
▢
╰━━─「🌌」─━━

╭━━⪩ MENU ⪨━━
▢
▢ • ${PREFIX}ping
▢ • ${PREFIX}play
▢ • ${PREFIX}playvideo
▢ • ${PREFIX}tiktok
▢ • ${PREFIX}instagram
▢
╰━━─「🚀」─━━

╭━━⪩ ADMINS ⪨━━
▢
▢ • ${PREFIX}ban
▢ • ${PREFIX}marcar
▢ • ${PREFIX}hidetag
▢ • ${PREFIX}tagall
▢ • ${PREFIX}citar
▢ • ${PREFIX}marcaradm
▢ • ${PREFIX}madm
▢   ↳ Marcação de membros e administradores.
▢
▢ • ${PREFIX}antilink [soft on/off | hard on/off]
▢
▢ • ${PREFIX}bemvindo [on/off]
▢   ↳ Boas-vindas com imagem de perfil.
▢ • ${PREFIX}bemvindo2 [on/off]
▢   ↳ Boas-vindas só com texto (legenda).
▢ • ${PREFIX}legendabv
▢ • ${PREFIX}legendasaiu
▢
▢ • ${PREFIX}abrir
▢   ↳ Abre o grupo imediatamente.
▢
▢ • ${PREFIX}fechar
▢   ↳ Fecha o grupo imediatamente.
▢
▢ • ${PREFIX}open 07:00
▢ • ${PREFIX}close 21:00
▢   ↳ Agenda abertura e fechamento automáticos.
▢
▢ • ${PREFIX}agenda
▢   ↳ Lista os horários agendados.
▢
▢ • ${PREFIX}delagenda 07:00
▢   ↳ Remove um horário específico.
▢
▢ • ${PREFIX}delagenda todos
▢   ↳ Remove todos os horários.
▢
╰━━─「⭐」─━━`;
};