/**
 * Este script é responsável
 * pelas funções que
 * serão executadas
 * no Bereshit Bot ☁︎.
 *
 * Aqui é onde você
 * vai definir
 * o que o seu bot
 * vai fazer.
 *
 * @author Dev Pedro
 */
const path = require("node:path");
const { menu } = require("./utils/menu");
const {
  PREFIX,
  BOT_EMOJI,
  BOT_NAME,
  OWNER_NAME,
  BOT_NUMBER,
  OWNER_NUMBER,
  TEMP_DIR,
  ASSETS_DIR,
  TIMEOUT_IN_MILLISECONDS_BY_ACTION,
} = require("./config");
const { errorLog } = require("./utils/terminal");
const { image } = require("./services/hercai");
const systems = {
  base: require("./utils/base"),
  agenda: require("./utils/agenda"),
  antilink: require("./utils/antilink"),
  parceria: require("./utils/parceria"),
  advertencia: require("./utils/advertencia"),
  bemvindo: require("./utils/bemvindo"),
};
const services = {
  youtube: require("./services/youtube.js"),
  tiktok: require("./services/tiktok.js"),
  instagram: require("./services/instagram.js"),
};

const {
  InvalidParameterError,
  WarningError,
  DangerError,
} = require("./errors");

const {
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
} = require("./utils/functions");

const {
  activateAntiLinkGroup,
  deactivateAntiLinkGroup,
  isActiveAntiLinkGroup,
  activateWelcomeGroup,
  isActiveGroup,
  deactivateWelcomeGroup,
  activateGroup,
  deactivateGroup,
} = require("./database/db");

const aguardar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function comTentativas(tarefa, tentativas = 3) {
  for (let tentativa = 1; ; tentativa += 1) {
    try {
      return await tarefa();
    } catch (error) {
      if (tentativa >= tentativas) {
        throw error;
      }

      await aguardar(800);
    }
  }
}

async function runBereshit({ socket, data }) {
  systems.agenda.socket(socket);

  if (
    (await systems.antilink.msg({ socket, data })) ||
    (await systems.parceria.msg({ socket, data }))
  ) {
    return;
  }
  const functions = loadBereshitFunctions({ socket, data });

  if (!functions) {
    return;
  }

  const {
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
    isAdmin,
    isOwner,
    react,
    recordState,
    reply,
    sendText,
    stickerFromFile,
    stickerFromInfo,
    stickerFromURL,
    successReact,
    successReply,
    typingState,
    videoFromURL,
    waitReact,
    waitReply,
    warningReact,
    warningReply,
  } = functions;

  if (!isActiveGroup(from) && !(await isOwner(userJid))) {
    return;
  }


  if (!checkPrefix(prefix)) {
    /**
     * ⏩ Um auto responder simples ⏪
     *
     * Se a mensagem incluir a palavra
     * (ignora maiúsculas e minúsculas) use:
     * body.toLowerCase().includes("palavra")
     *
     * Se a mensagem for exatamente igual a
     * palavra (ignora maiúsculas e minúsculas) use:
     * body.toLowerCase().trim() === "palavra"
     */

    const messageBody =
      typeof body === "string" ? body.toLowerCase().trim() : "";

    if (messageBody === "gado") {
      await reply("Você é o gadão guerreiro!");
      return;
    }

    if (messageBody === "salve") {
      await reply("Salve, salve!");
      return;
    }
    
    if (messageBody === "prefixo") {
      await reply(`Meu prefixo atual é: *${PREFIX}*`);
      return;
    }   

    // ⬇ Coloque mais respostas do auto-responder abaixo ⬇
    const textoSemPrefixo = typeof body === "string" ? body.trim() : "";

    // ⬆ Coloque mais respostas do auto-responder acima ⬆
  }

  /**
   * Se não houver um prefixo, não faça nada.
   */
  if (!checkPrefix(prefix)) {
    return;
  }

  /**
   * Resposta quando o usuário envia somente o prefixo.
   */
  if (body.trim() === prefix && checkPrefix(prefix)) {
    await reply(
      `👋 Olá! Eu sou o ${require("./config").BOT_NAME}!\n\n` +
      `🤖 Para utilizar meus comandos, digite:\n\n` +
      `➮ *${prefix}menu*\n\n` +
      `📌 Exemplos de utilização:\n` +
      `➮ *${prefix}ping*\n` +
      `➮ *${prefix}menu*\n` +
      `➮ *${prefix}sticker*\n\n` +
      `💡 Meu prefixo atual é: *${prefix}*\n` +
      `Digite *${prefix}menu* para conhecer meus comandos.`
    );

    return;
  }
  
  try {
    /**
     * Aqui você vai definir
     * as funções que
     * o seu bot vai executar via "cases".
     *
     * ⚠ ATENÇÃO ⚠: Não traga funções
     * ou "cases" de
     * outros bots para cá
     * sem saber o que está fazendo.
     *
     * Cada bot tem suas
     * particularidades e,
     * por isso, é importante
     * tomar cuidado.
     * Não nos responsabilizamos
     * por problemas
     * que possam ocorrer ao
     * trazer códigos de outros
     * bots pra cá,
     * na tentativa de adaptação.
     *
     * Toda ajuda será *COBRADA*
     * caso sua intenção
     * seja adaptar os códigos
     * de outro bot para este.
     *
     * ✅ CASES ✅
     */
    const cmd = removeAccentsAndSpecialCharacters(command?.toLowerCase());

    const exigirAdmin = async () => {
      if (!from.endsWith("@g.us")) {
        throw new WarningError("Este comando só pode ser executado em grupos!");
      }

      if (!(await isAdmin(userJid))) {
        throw new DangerError(
          "Você não tem permissão para executar este comando!"
        );
      }
    };

    const pegarAlvo = async () => {
      const alvo = await systems.base.resolverAlvo(bereshit, from, info, fullArgs);

      if (!alvo.valor) {
        throw new InvalidParameterError(
          `Marque o membro, responda a mensagem dele ou informe o número!\n\nExemplo: *${PREFIX}${cmd} @membro*`
        );
      }

      return alvo;
    };

    const alvoMembro = async () => {
      const alvo = await pegarAlvo();

      if (!alvo.participante) {
        throw new WarningError("Esse membro não está no grupo!");
      }

      if (systems.base.ehBot(bereshit, alvo.participante)) {
        throw new DangerError("Você não pode fazer isso comigo!");
      }

      return alvo.participante;
    };

    const ctx = {
      command: removeAccentsAndSpecialCharacters(command?.toLowerCase()),
      socket: bereshit,
      bereshit,
      info,
      from,
      userJid,
      args,
      body,
      prefix,
      fullArgs,
      isReply,
      replyJid,
      isAdmin,
      isOwner,
      react,
      reply,
      successReact,
    };
    switch (removeAccentsAndSpecialCharacters(command?.toLowerCase())) {
      case "on":
        if (!from.endsWith("@g.us")) {
          throw new WarningError(
            "Este comando só pode ser executado em grupos!"
          );
        }

        if (!(await isOwner(userJid))) {
          throw new DangerError(
            "Você não tem permissão para executar este comando!"
          );
        }

        activateGroup(from);

        await successReply("Bot ativado no grupo!");
        break;
      case "off":
        if (!from.endsWith("@g.us")) {
          throw new WarningError(
            "Este comando só pode ser executado em grupos!"
          );
        }

        if (!(await isOwner(userJid))) {
          throw new DangerError(
            "Você não tem permissão para executar este comando!"
          );
        }

        deactivateGroup(from);

        await successReply("Bot desativado no grupo!");
        break;  
      case "deletar":
      case "d":
        await exigirAdmin();

        const contextoMensagemMarcada = info.message?.extendedTextMessage?.contextInfo;

        if (!contextoMensagemMarcada?.stanzaId) {
          throw new WarningError("Responda à mensagem que deseja apagar!");
        }

        const participanteMensagemMarcada = contextoMensagemMarcada.participant;
        const jidBotAtual = bereshit.user?.id?.replace(/:\d+(?=@)/, "");
        const jidAutorMarcado = participanteMensagemMarcada?.replace(/:\d+(?=@)/, "");

        await bereshit.sendMessage(from, {
          delete: {
            remoteJid: from,
            fromMe: jidAutorMarcado === jidBotAtual,
            id: contextoMensagemMarcada.stanzaId,
            ...(participanteMensagemMarcada
              ? { participant: participanteMensagemMarcada }
              : {}),
          },
        });

        await bereshit.sendMessage(from, {
          delete: info.key,
        });
        break;
      case "antilink":
        await exigirAdmin();

        const parametrosAntiLink = fullArgs.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const modoAntiLink = parametrosAntiLink[0];
        const estadoAntiLink = parametrosAntiLink[1];

        if (!modoAntiLink) {
          const atual = systems.antilink.modo(from) || "off";

          await reply(
            `🚫 *ANTI-LINK*\n\nStatus: *${atual.toUpperCase()}*\n\n` +
            `Ativar:\n` +
            `• ${PREFIX}antilink soft on\n` +
            `• ${PREFIX}antilink hard on\n\n` +
            `Desativar:\n` +
            `• ${PREFIX}antilink soft off\n` +
            `• ${PREFIX}antilink hard off`
          );
          break;
        }

        if (!["soft", "hard"].includes(modoAntiLink) || !["on", "off"].includes(estadoAntiLink) || parametrosAntiLink.length !== 2) {
          throw new InvalidParameterError(
            `Use:\n• *${PREFIX}antilink soft on*\n• *${PREFIX}antilink hard on*\n• *${PREFIX}antilink soft off*\n• *${PREFIX}antilink hard off*`
          );
        }

        const modoAtualAntiLink = systems.antilink.modo(from);

        if (estadoAntiLink === "off" && modoAtualAntiLink !== modoAntiLink) {
          throw new WarningError(
            `O modo *${modoAntiLink.toUpperCase()}* não está ativo neste grupo!`
          );
        }

        const novoModoAntiLink = estadoAntiLink === "on" ? modoAntiLink : null;

        if (!systems.antilink.definir(from, novoModoAntiLink)) {
          throw new WarningError("Não foi possível salvar a configuração do anti-link!");
        }

        await successReact();
        await reply(
          novoModoAntiLink
            ? `🚫 Anti-link *${novoModoAntiLink.toUpperCase()}* ativado com sucesso!`
            : `✅ Anti-link *${modoAntiLink.toUpperCase()}* desativado!`
        );
        break;
      case "parceria":
        await exigirAdmin();

        const estadoParceria = args[0]?.toLowerCase();

        if (!["on", "off"].includes(estadoParceria)) {
          throw new InvalidParameterError(
            `Use: *${PREFIX}parceria on* ou *${PREFIX}parceria off*.`
          );
        }

        if (!systems.parceria.ligar(from, estadoParceria === "on")) {
          throw new WarningError("Não foi possível salvar a configuração!");
        }

        await successReact();
        await reply(`🤝 Sistema de parceria ${estadoParceria === "on" ? "ativado" : "desativado"}!`);
        break;
      case "addparceria":
        await exigirAdmin();

        const participanteParceria = await alvoMembro();
        const limiteParceria = Number(args[args.length - 1]);

        if (!Number.isInteger(limiteParceria) || limiteParceria < 1 || limiteParceria > systems.parceria.MAXIMO) {
          throw new InvalidParameterError(
            `Informe um limite entre 1 e ${systems.parceria.MAXIMO}.`
          );
        }

        const resultadoParceria = systems.parceria.adicionar(from, participanteParceria, limiteParceria);

        if (!resultadoParceria) {
          throw new WarningError("Não foi possível cadastrar o parceiro!");
        }

        await successReact();
        await reply(
          `✅ Parceiro ${resultadoParceria.existia ? "atualizado" : "cadastrado"}!\n\n👤 ${systems.base.rotulo(participanteParceria)}\n📊 Limite: *${limiteParceria} divulgações*.`
        );
        break;

      case "delparceria":
        await exigirAdmin();

        const alvoParceria = await pegarAlvo();
        const removidoParceria = systems.parceria.remover(
          from,
          alvoParceria.participante,
          alvoParceria.valor && !alvoParceria.participante
            ? systems.base.digitos(alvoParceria.valor)
            : null
        );

        if (!removidoParceria) {
          throw new WarningError("Esse parceiro não está cadastrado!");
        }

        await successReact();
        await reply("✅ Parceiro removido!");
        break;

      case "parcerias":
        const listaParcerias = systems.parceria.listar(from);

        const itensParcerias = listaParcerias.itens.length
          ? listaParcerias.itens.map(
              (item) =>
                `• @${item.jid.split("@")[0]} — ${item.restante}/${item.total} restantes`
            )
          : ["Nenhum parceiro cadastrado."];

        await bereshit.sendMessage(from, {
          text: `🤝 *PARCERIAS*\n\nStatus: *${listaParcerias.ativo ? "ATIVO" : "DESATIVADO"}*\n\n${itensParcerias.join("\n")}`,
          mentions: listaParcerias.itens.map((item) => item.jid),
        });
        break;
      case "adv":
        await exigirAdmin();

        const participanteAdv = await alvoMembro();
        const resultadoAdv = await systems.advertencia.advertir({
          socket: bereshit,
          grupo: from,
          participante: participanteAdv,
        });

        if (resultadoAdv.ignorado) {
          throw new WarningError("A advertência desse membro foi ignorada!");
        }

        await successReact();
        await reply(
          resultadoAdv.banido
            ? `⛔ Membro removido após atingir ${systems.advertencia.LIMITE} advertências!`
            : `⚠️ Advertência aplicada: *${resultadoAdv.total}/${systems.advertencia.LIMITE}*.`
        );
        break;

      case "rmadv":
        await exigirAdmin();

        const participanteRmAdv = await alvoMembro();
        const totalRmAdv = systems.advertencia.remover(from, participanteRmAdv, false);

        if (totalRmAdv === null) {
          throw new WarningError("Esse membro não possui advertências!");
        }

        await successReact();
        await reply(`✅ Advertência removida! Restantes: *${totalRmAdv}*.`);
        break;

      case "listadv":
        await exigirAdmin();

        const listaAdv = systems.advertencia.listar(from);

        if (!listaAdv.length) {
          await reply("✅ Nenhum membro possui advertências!");
          break;
        }

        const textoAdv = listaAdv.map(
          (item) => `• @${item.jid.split("@")[0]} — *${item.n}/${systems.advertencia.LIMITE}*`
        );

        await bereshit.sendMessage(from, {
          text: `⚠️ *ADVERTÊNCIAS*\n\n${textoAdv.join("\n")}`,
          mentions: listaAdv.map((item) => item.jid),
        });
        break;
      case "ban":
      case "banir":
      case "kick":
      case "b":
        if (!from.endsWith("@g.us")) {
          throw new WarningError(
            "Este comando só pode ser executado em grupos!"
          );
        }

        if (!(await isAdmin(userJid))) {
          throw new DangerError(
            "Você não tem permissão para executar este comando!"
          );
        }

        if (!args.length && !isReply) {
          throw new InvalidParameterError(
            "Você precisa mencionar ou marcar um membro!"
          );
        }

        const memberToRemoveJid = isReply ? replyJid : toUserJid(args[0]);
        const memberToRemoveNumber = onlyNumbers(memberToRemoveJid);

        if (
          memberToRemoveNumber.length < 7 ||
          memberToRemoveNumber.length > 15
        ) {
          throw new InvalidParameterError("Número inválido!");
        }

        if (memberToRemoveJid === userJid) {
          throw new DangerError("Você não pode remover você mesmo!");
        }

        const botJid = toUserJid(BOT_NUMBER);

        if (memberToRemoveJid === botJid) {
          throw new DangerError("Você não pode me remover!");
        }

        if (await systems.base.souEu(bereshit, from, memberToRemoveJid)) {
          throw new DangerError("Você não pode me remover!");
        }

        await ban(from, memberToRemoveJid);

        await successReact();

        await reply("Membro removido com sucesso!");
        break;
      case "marcar":
      case "hidetag":
      case "tagall":
      case "citar":
      case "marcaradm":
      case "madm": {
        await exigirAdmin();

        const meta = await bereshit.groupMetadata(from);
        const participantes = meta.participants;
        const administradores = participantes.filter(
          (p) => p.admin === "admin" || p.admin === "superadmin"
        );

        const marcarAdmins = ["marcaradm", "madm"].includes(command);
        const mencoes = (marcarAdmins ? administradores : participantes)
          .map((p) => p.id)
          .filter(Boolean);

        const mensagem = fullArgs.trim() || "Atenção, pessoal!";

        await bereshit.sendMessage(from, {
          text: mensagem,
          mentions: mencoes,
        });

        await successReact();
        break;
      }
      case "linkgp": {
        await exigirAdmin();

        const codigo = await bereshit.groupInviteCode(from);

        await reply(`https://chat.whatsapp.com/${codigo}`);
        break;
      }
      case "promover":
      case "rebaixar":
        await exigirAdmin();

        const participanteAdm = await alvoMembro();
        const acaoAdm = cmd === "promover" ? "promote" : "demote";

        await bereshit.groupParticipantsUpdate(from, [participanteAdm.id], acaoAdm);

        await successReact();
        await reply(
          cmd === "promover"
            ? "✅ Membro promovido a administrador!"
            : "✅ Administrador rebaixado a membro!"
        );
        break;
      case "bemvindo":
      case "welcome":
      case "boasvinda":
      case "boasvindas":
      case "boavinda":
      case "boavindas":
      case "bemvindo2":
        await exigirAdmin();

        const bemvindoSemImagem = cmd === "bemvindo2";
        const opcaoBemVindo = args[0]?.toLowerCase();
        const nomeModoBemVindo = (modo) =>
          modo === 1 ? "COM IMAGEM" : modo === 2 ? "SÓ TEXTO (com legenda)" : "DESATIVADO";
        const modoNovoBemVindo = {
          on: bemvindoSemImagem ? 2 : 1,
          off: 0,
          imagem: 1,
          texto: 2,
        }[opcaoBemVindo];

        if (modoNovoBemVindo === undefined) {
          await reply(
            `👋 *BOAS-VINDAS*\n\nModo atual: *${nomeModoBemVindo(systems.bemvindo.modo(from))}*\n\n*${PREFIX}bemvindo on* → com imagem de perfil\n*${PREFIX}bemvindo2 on* → só texto, usando a legenda\n*${PREFIX}bemvindo off* ou *${PREFIX}bemvindo2 off* → desativa`
          );
          break;
        }

        if (!systems.bemvindo.definirModo(from, modoNovoBemVindo)) {
          throw new WarningError("Não foi possível salvar o modo de boas-vindas!");
        }

        await successReact();
        await reply(`✅ Boas-vindas: *${nomeModoBemVindo(modoNovoBemVindo)}*!`);
        break;
      case "legendabv":
      case "legendasaiu":
        await exigirAdmin();

        const campoLegenda = cmd === "legendabv" ? "entrou" : "saiu";

        if (!fullArgs.trim()) {
          const atualLegenda = systems.bemvindo.legenda(from, campoLegenda);

          await reply(
            `📝 *LEGENDA ${campoLegenda.toUpperCase()}*\n\n${atualLegenda.texto}\n\nVariáveis disponíveis:\n${systems.bemvindo.VARIAVEIS}`
          );
          break;
        }

        if (fullArgs.length > systems.bemvindo.MAXIMO) {
          throw new InvalidParameterError(
            `A legenda pode ter no máximo ${systems.bemvindo.MAXIMO} caracteres.`
          );
        }

        if (!systems.bemvindo.definirLegenda(from, campoLegenda, fullArgs.trim())) {
          throw new WarningError("Não foi possível salvar a legenda!");
        }

        await successReact();
        await reply("✅ Legenda personalizada salva!");
        break;
      case "rmlegendabv":
      case "rmlegendasaiu":
        await exigirAdmin();

        const campoRemoverLegenda = cmd === "rmlegendabv" ? "entrou" : "saiu";

        if (!systems.bemvindo.removerLegenda(from, campoRemoverLegenda)) {
          throw new WarningError("Não existe uma legenda personalizada para remover!");
        }

        await successReact();
        await reply("✅ Legenda personalizada removida!");
        break;
      case "open":
      case "close":
        await exigirAdmin();

        const acaoAgendaCurta = command.toLowerCase() === "open" ? "open" : "close";

        if (
          !args.length ||
          args.length > systems.agenda.config.MAX_TIMES_PER_COMMAND
        ) {
          throw new InvalidParameterError(
            `Use: *${PREFIX}${command} 08:00*. Você pode informar vários horários.`
          );
        }

        const horariosAgendaCurtos = args.map((horario) =>
          systems.agenda.hora(horario)
        );

        if (horariosAgendaCurtos.some((horario) => !horario)) {
          throw new InvalidParameterError("Informe horários válidos. Exemplo: 08:00.");
        }

        const resultadosAgendaCurtos = [];
        let agendaAdicionada = false;

        for (const horarioAgendaCurto of horariosAgendaCurtos) {
          const resultadoAgendaCurta = systems.agenda.adicionar(
            from,
            horarioAgendaCurto,
            acaoAgendaCurta,
            userJid
          );

          if (resultadoAgendaCurta.status === "added") {
            agendaAdicionada = true;
            resultadosAgendaCurtos.push(
              `✅ ${horarioAgendaCurto} — ${systems.agenda.ACOES[acaoAgendaCurta].label} adicionada.`
            );
          } else if (resultadoAgendaCurta.status === "duplicate") {
            resultadosAgendaCurtos.push(
              `⚠️ ${horarioAgendaCurto} — esse horário já está cadastrado.`
            );
          } else if (resultadoAgendaCurta.status === "conflict") {
            resultadosAgendaCurtos.push(
              `⚠️ ${horarioAgendaCurto} — já existe outra ação nesse horário.`
            );
          } else if (resultadoAgendaCurta.status === "limit") {
            resultadosAgendaCurtos.push(
              `⚠️ ${horarioAgendaCurto} — limite de horários atingido.`
            );
          } else {
            resultadosAgendaCurtos.push(
              `❌ ${horarioAgendaCurto} — não foi possível salvar.`
            );
          }
        }

        if (agendaAdicionada) {
          await successReact();
        }

        await reply(resultadosAgendaCurtos.join("\\n"));
        break;
      case "agenda":
        await exigirAdmin();

        const listaAgenda = systems.agenda.listar(from);

        if (!listaAgenda.length) {
          await reply("📅 Nenhum horário agendado neste grupo.");
          break;
        }

        const textoAgenda = listaAgenda.map((item) => {
          const acao = systems.agenda.ACOES[item.action];

          return `• *${item.time}* — ${acao.icon} ${acao.label}`;
        });

        await reply(`📅 *AGENDA DO GRUPO*\n\n${textoAgenda.join("\n")}`);
        break;
      case "delagenda":
        await exigirAdmin();

        if (args[0]?.toLowerCase() === "todos") {
          const totalAgendaRemovida = systems.agenda.limpar(from);

          if (totalAgendaRemovida < 0) {
            throw new WarningError("Não foi possível limpar os agendamentos!");
          }

          await successReact();
          await reply(`✅ ${totalAgendaRemovida} horário(s) removido(s)!`);
          break;
        }

        const horarioDelAgenda = systems.agenda.hora(args[0]);

        if (!horarioDelAgenda) {
          throw new InvalidParameterError(
            `Use: *${PREFIX}delagenda 08:00* ou *${PREFIX}delagenda todos*.`
          );
        }

        const removidoDelAgenda = systems.agenda.remover(from, horarioDelAgenda);

        if (!removidoDelAgenda) {
          throw new WarningError("Não existe agendamento nesse horário!");
        }

        await successReact();
        await reply(`✅ Horário *${horarioDelAgenda}* removido!`);
        break;
      case "abrir":
      case "a":
        if (!from.endsWith("@g.us")) {
          throw new WarningError(
            "Este comando só pode ser executado em grupos!"
          );
        }

        if (!(await isAdmin(userJid))) {
          throw new DangerError(
            "Você não tem permissão para executar este comando!"
          );
        }

        await bereshit.groupSettingUpdate(from, "not_announcement");

        await successReact();
        await aguardar(700);

        await comTentativas(() =>
          reply("✅ *Grupo aberto!* Todos podem enviar mensagens.")
        );
        break;
      case "fechar":
      case "f":
        if (!from.endsWith("@g.us")) {
          throw new WarningError(
            "Este comando só pode ser executado em grupos!"
          );
        }

        if (!(await isAdmin(userJid))) {
          throw new DangerError(
            "Você não tem permissão para executar este comando!"
          );
        }

        await bereshit.groupSettingUpdate(from, "announcement");

        await successReact();
        await aguardar(700);

        await comTentativas(() =>
          reply("🔒 *Grupo fechado!* Só administradores podem enviar mensagens.")
        );
        break;
      case "menu":
        await successReact();
        await imageFromFile(
          path.join(ASSETS_DIR, "images", "menu.jpg"),
          `\n\n${menu()}`
        );
        break;
      case "imagem":
        if (!fullArgs.trim()) {
          throw new InvalidParameterError(
            "Por favor, forneça uma descrição para gerar a imagem.\n\nExemplo: .imagem um carro futurista"
          );
        }

        await waitReact();

        try {
          const response = await image(fullArgs.trim());

          const imageURL =
            typeof response === "string"
              ? response
              : response?.url ||
                response?.image ||
                response?.data?.url;

          if (!imageURL) {
            throw new Error("O serviço não retornou uma imagem válida.");
          }

          await imageFromURL(imageURL);
          await successReact();
        } catch (error) {
          const status = error.response?.status;

          if (status === 503 || status === 502 || status === 504) {
            throw new WarningError(
              "O serviço de geração de imagens está temporariamente indisponível. Tente novamente mais tarde."
            );
          }

          if (status === 429) {
            throw new WarningError(
              "Limite de solicitações atingido. Aguarde um pouco e tente novamente."
            );
          }

          if (status === 401 || status === 403) {
            throw new WarningError(
              "O serviço de geração de imagens recusou a solicitação. Verifique a configuração da integração."
            );
          }

          throw new WarningError(
            `Não foi possível gerar a imagem: ${error.message}`
          );
        }

        break;
      case "p":
      case "play":
        if (!fullArgs.trim()) {
          throw new InvalidParameterError(
            "Você precisa me dizer o nome ou link da música!"
          );
        }

        await waitReact();

        const infoMusica = await services.youtube.buscarVideo(fullArgs.trim());

        const faixaEmAndamento = services.youtube.play(infoMusica);
        faixaEmAndamento.catch(() => {});

        const legendaMusica =
          `*${infoMusica.titulo}*\n` +
          (infoMusica.autor ? `*Artista:* ${infoMusica.autor}\n` : "") +
          (infoMusica.duracao ? `*Duração:* ${infoMusica.duracao}` : "");

        if (infoMusica.capa) {
          await imageFromURL(infoMusica.capa, legendaMusica);
        } else {
          await reply(legendaMusica);
        }

        try {
          const faixa = await faixaEmAndamento;

          await bereshit.sendMessage(from, {
            audio: faixa.buffer,
            mimetype: faixa.mimetype,
            ptt: false,
          });

          await successReact();
        } catch (err) {
          console.error("Erro ao enviar áudio:", err?.message || err);
          await warningReply("Não foi possível obter o áudio agora.");
        }

        break;
        case "playvideo":
        case "pv":
          if (!fullArgs.trim()) {
            throw new InvalidParameterError(
              "Você precisa me dizer o nome ou link do vídeo!"
            );
          }

          await waitReact();

          try {
            const video = await services.youtube.playvideo(fullArgs.trim());

            const legendaVideo =
              `*${video.titulo}*\n` +
              (video.artista ? `Canal: ${video.artista}\n` : "") +
              (video.duracao ? `Duração: ${video.duracao}` : "");

            await bereshit.sendMessage(from, {
              video: video.buffer,
              caption: legendaVideo,
              mimetype: "video/mp4",
            });

            await successReact();
          } catch (err) {
            console.error("Erro ao enviar vídeo:", err?.message || err);
            await warningReply("Não foi possível obter o vídeo agora.");
          }

          break;
      case "instagram":
      case "insta":
      case "ig":
        if (!fullArgs.trim()) {
          throw new InvalidParameterError(
            "Você precisa me enviar o link do post ou Reels do Instagram!"
          );
        }

        await waitReact();

        try {
          const videoInsta = await services.instagram.play(fullArgs.trim());

          const legendaInsta =
            `*${videoInsta.titulo}*\n` +
            (videoInsta.artista ? `*Autor:* ${videoInsta.artista}\n` : "");

          await bereshit.sendMessage(from, {
            video: videoInsta.buffer,
            caption: legendaInsta,
            mimetype: videoInsta.mimetype,
          });

          await successReact();
        } catch (err) {
          console.error("Erro ao enviar Instagram:", err?.message || err);
          await warningReply("Não foi possível obter o vídeo do Instagram agora.");
        }

        break;
      case "tiktok":
      case "ttk":
        if (!fullArgs.trim()) {
          throw new InvalidParameterError(
            "Você precisa me enviar o link do vídeo do TikTok!"
          );
        }

        await waitReact();

        try {
          const videoTikTok = await services.tiktok.play(fullArgs.trim());

          const legendaTikTok =
            `*${videoTikTok.titulo}*\n` +
            (videoTikTok.artista ? `*Autor:* ${videoTikTok.artista}\n` : "");

          await bereshit.sendMessage(from, {
            video: videoTikTok.buffer,
            caption: legendaTikTok,
            mimetype: videoTikTok.mimetype,
          });

          await successReact();
        } catch (err) {
          console.error("Erro ao enviar TikTok:", err?.message || err);
          await warningReply("Não foi possível obter o vídeo do TikTok agora.");
        }

        break;
      case "sticker":
      case "fig":
      case "figu":
      case "s":
        if (!isImage && !isVideo && !isSticker && !isReply) {
          throw new InvalidParameterError(
            "Você precisa enviar ou responder a uma imagem, figurinha, GIF ou vídeo!"
          );
        }

        await waitReact();
        await stickerFromInfo(info);
        break;
      case "stickeraudio":
        if (!args.length) {
          throw new InvalidParameterError(
            "Você precisa informar o nome do áudio que deseja buscar!"
          );
        }

        if (!isImage && !isVideo && !isSticker && !isReply) {
          throw new InvalidParameterError(
            "Você precisa enviar ou responder a uma imagem, figurinha, GIF ou vídeo!"
          );
        }

        await waitReact();

        const stickerAudioData = await stickerAudio(fullArgs.trim());

        if (!stickerAudioData?.url) {
          throw new WarningError(
            "Não foi possível encontrar o áudio solicitado!"
          );
        }

        await audioFromURL(stickerAudioData.url);

        await successReact();
        break;
      case "ttp":
        if (!args.length) {
          throw new InvalidParameterError(
            "Você precisa informar o texto que deseja transformar em figurinha."
          );
        }

        await waitReact();

        const ttpUrl = await ttp(fullArgs.trim());

        await successReact();

        await stickerFromURL(ttpUrl);
        break;
      case "attp":
        if (!args.length) {
          throw new InvalidParameterError(
            "Você precisa informar o texto que deseja transformar em figurinha."
          );
        }

        await waitReact();

        const attpUrl = await attp(fullArgs.trim());

        await successReact();

        await stickerFromURL(attpUrl);
        break;
      case "ping":
        const os = require("node:os");

        const startTime = process.hrtime.bigint();

        await react("🏓");

        const ping = Number(
          (process.hrtime.bigint() - startTime) / 1_000_000n
        );

        const uptime = process.uptime();

        const hours = Math.floor(uptime / 3600);
        const minutes = Math.floor((uptime % 3600) / 60);
        const seconds = Math.floor(uptime % 60);

        const now = new Date();

        const date = now.toLocaleDateString("pt-BR", {
          timeZone: "America/Sao_Paulo",
        });

        const time = now.toLocaleTimeString("pt-BR", {
          timeZone: "America/Sao_Paulo",
          hour12: false,
        });

        const system = `${os.platform()} (${os.arch()})`;

        const responseTime = (
          Number(process.hrtime.bigint() - startTime) / 1_000_000
        ).toFixed(2);

        await reply(
          `\n\n` +
          `╭━━⪩ INFORMAÇÕES ⪨━━\n` +
          `▢\n` +
          `▢ • Data: ${date}\n` +
          `▢ • Hora: ${time}\n` +
          `▢ • Prefixo: ${PREFIX}\n` +
          `▢\n` +
          `╰━━─「🌌」─━━\n\n` +
          `╭━━⪩ Bereshit Bot ☁︎ ⪨━━\n` +
          `▢\n` +
          `▢ • Status: Online 🟢\n` +
          `▢ • Ping: ${ping} ms\n` +
          `▢ • Resposta: ${responseTime} ms\n` +
          `▢\n` +
          `╰━━─「🏓」─━━\n\n` +
          `╭━━⪩ SISTEMA ⪨━━\n` +
          `▢\n` +
          `▢ • Sistema: ${system}\n` +
          `▢ • Node.js: ${process.version}\n` +
          `▢ • Uptime: ${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m ${String(seconds).padStart(2, "0")}s\n` +
          `▢\n` +
          `╰━━─「⚙️」─━━`
        );

        break;
      case "dono":
      case "criador":
        if (!OWNER_NAME || typeof OWNER_NAME !== "string" || !OWNER_NAME.trim()) {
          throw new DangerError("OWNER_NAME ausente ou vazio no config.js.");
        }
        const ownerJid = toUserJid(OWNER_NUMBER);
        await successReact();
        await sendText(
        `👋 Olá! Eu sou o ${OWNER_NAME}\n\n` +
        `➮ *Sobre mim:*\n` +
        `Desenvolvedor Full Stack focado em softwares sob demanda.\n\n` +
        `*Stack que utilizo:*\n\n` +
        `*Frontend:*\n` +
        `• HTML5\n` +
        `• CSS3\n` +
        `• JavaScript\n` +
        `• TypeScript\n` +
        `• React\n` +
        `• Next.js\n` +
        `• Tailwind CSS\n\n` +
        `*Backend:*\n` +
        `• Java\n` +
        `• Spring Boot\n` +
        `• PHP\n` +
        `• Laravel\n` +
        `• Node.js\n` +
        `• NestJS\n` +
        `• Python\n\n` +
        `*Linguagens:*\n` +
        `• Java\n` +
        `• C\n` +
        `• PHP\n` +
        `• TypeScript\n` +
        `• JavaScript\n` +
        `• Python\n\n` +
        `*Bots:*\n` +
        `• Java + JDA (Discord)\n` +
        `• Node.js + Baileys (WhatsApp)\n\n` +
        `*APIs:*\n` +
        `• Spring Boot\n` +
        `• NestJS\n` +
        `• FastAPI\n\n` +
        `*Bancos de Dados:*\n` +
        `• MySQL\n` +
        `• PostgreSQL\n` +
        `• MongoDB\n` +
        `• Redis\n\n` +
        `*Ferramentas:*\n` +
        `• Git\n` +
        `• GitHub\n` +
        `• Docker\n` +
        `• Maven\n` +
        `• Gradle\n\n` +
        `Prefiro trabalhar com Next.js, React, TypeScript e Tailwind CSS em projetos web.\n\n` +
       `➮ *Contato:*\n` +
       `📱 wa.me/${OWNER_NUMBER}\n` +
       `📺 youtube.com/@DevPedro\n` +
       `💻 github.com/PedroMsqta`,
        [ownerJid]
        );
        break;

      default:
        await warningReply(
          `❌ Comando não encontrado!\n\n` +
          `O comando *${prefix}${command}* não existe.\n\n` +
          `📌 Verifique se digitou corretamente.\n\n` +
          `🤖 Para consultar os comandos disponíveis, digite:\n` +
          `➮ *${prefix}menu*\n\n` +
          `💡 Prefixo atual: *${prefix}*`
        );
        break;
    }
    // ❌ Não coloque nada abaixo ❌
  } catch (error) {
    /**
     * ❌ Não coloque nada abaixo ❌
     * Este bloco é responsável por tratar
     * os erros que ocorrerem durante a execução
     * das "cases".
     */
    if (error instanceof InvalidParameterError) {
      await warningReply(`Parâmetros inválidos! ${error.message}`);
    } else if (error instanceof WarningError) {
      await warningReply(error.message);
    } else if (error instanceof DangerError) {
      await errorReply(error.message);
    } else {
      errorLog(`Erro ao executar comando!\n\nDetalhes: ${error.message}`);

      await errorReply(
        `Ocorreu um erro ao executar o comando ${command || "desconhecido"}!

📄 *Detalhes*: ${error.message || "Erro desconhecido."}`
      );
    }
    // ❌ Não coloque nada abaixo ❌
  }
}

module.exports = { runBereshit };
