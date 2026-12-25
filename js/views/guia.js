'use strict';
/* Tela "Guia de uso" */

const Guide = {
  /* Onde os dados ficam, conforme o modo em que o app está rodando */
  whereData() {
    if (Fire.wanted()) return `${Native.available() ? 'neste celular' : 'neste navegador'} e na sua conta FlowFire`;
    if (Drive.connected()) return `${Native.available() ? 'neste celular' : 'neste navegador'} e no seu Google Drive (iguais no app e no site)`;
    if (Native.available()) return 'neste celular';
    if (Cloud.state === 'on') return 'na sua conta Claude (área privada), iguais no celular e no computador';
    return 'neste navegador';
  },
};


Views.guia = {
  title: 'Guia de uso', icon: 'info', nav: 'Guia de uso',
  mount(root) {
    const id = App.ui.guideSec; if (!id) return;
    App.ui.guideSec = null;
    const el = root.querySelector('#g-' + id);
    if (el) setTimeout(() => el.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
  },
  renderEnxuto() {
    const sec = (id, icon, title, html, open) => `<details class="guide-sec card" ${open ? 'open' : ''} id="g-${id}"><summary>${U.icon(icon)}<span>${title}</span>${U.icon('right', 16)}</summary><div class="guide-body">${html}</div></details>`;
    const li = arr => `<ul>${arr.map(x => `<li>${x}</li>`).join('')}</ul>`;
    return `<div class="card guide-hero"><div><h2>FlowFire</h2><p class="muted">Você grava ou cola o que aconteceu, e o app põe na agenda: tarefas, compromissos e imprevistos do seu dia.</p></div></div>
    ${sec('gravar', 'mic', 'Gravar uma reunião ou feedback', li([
      'Abra <strong>Mais → Gravações</strong>, toque em <strong>Gravar reunião ou feedback</strong> e escolha <strong>Reunião</strong>, <strong>Feedback</strong> ou <strong>Relatório do dia</strong>. A gravação começa na hora, sem você criar a reunião antes.',
      'Pode deixar o celular na mesa. A tela fica acesa e você grava por horas.',
      'Para usar o app enquanto grava, toque em <strong>Continuar gravando e usar o app</strong>. A barra vermelha mostra o tempo; toque nela para voltar à gravação.',
      'No fim, toque em <strong>Encerrar gravação</strong> e diga o assunto da reunião ou com quem foi o feedback. Se estiver com pressa, complete depois.',
    ]), true)}
    ${sec('audio', 'upload', 'Áudio ou texto do WhatsApp', li([
      'Em <strong>Gravações → Áudio ou texto</strong>, escolha um ou vários áudios, cole um texto, ou os dois.',
      'A IA transcreve, resume e separa o que é tarefa, compromisso ou imprevisto. Você confere e toca em <strong>Anotar no app</strong>.',
      'No app instalado, você manda direto do WhatsApp: segure o áudio, toque em <strong>Compartilhar</strong> e escolha <strong>FlowFire</strong>.',
    ]))}
    ${sec('transcricao', 'spark', 'Transcrição e resumo', li([
      'O app corta a gravação em <strong>partes de 10 minutos</strong> e transcreve cada parte assim que ela fecha.',
      'Com todas as partes prontas, a IA escreve o <strong>resumo</strong> (ata ou registro do feedback, no padrão do seu agente) e lista os <strong>combinados</strong>. Um toque transforma cada combinado em tarefa.',
      'A IA precisa da sua chave em <strong>Configurações → Outros ajustes → IA</strong>. Enquanto você não cadastra, o app guarda as gravações.',
      'Cadastre <strong>o seu nome</strong> em <strong>Configurações → Você</strong>. Quando você disser "eu vou…", o item entra na <strong>sua agenda</strong>; quando falar de alguém da equipe, o item vai com essa pessoa de responsável.',
    ]))}
    ${sec('seguro', 'check', 'Se o app fechar no meio', li([
      'O app salva o áudio no celular a cada 5 segundos. Se o app fechar, a bateria acabar ou o celular travar, você abre o app de novo e recupera a gravação.',
      'Sem internet, o app guarda as partes e transcreve quando a conexão voltar.',
      'O áudio fica no celular até você apagar: abra a gravação e toque em <strong>Apagar o áudio</strong>. O resumo e a transcrição continuam.',
      'Você pode ouvir e baixar cada parte.',
    ]))}
    ${sec('calendario', 'calendar', 'Hoje e Mês', li([
      'O app abre na aba <strong>Hoje</strong>: o que está acontecendo agora e o que vem depois, o Foco de hoje, as atrasadas e as tarefas de hoje. Cada tarefa aparece uma vez só. Para concluir, toque no círculo.',
      'No fim fica a <strong>Caixa de entrada</strong>, com as tarefas sem data e há quanto tempo cada uma espera. Toque para abrir e escolha <strong>Hoje</strong>, <strong>Amanhã</strong>, <strong>Semana</strong> (segunda que vem) ou <strong>Arquivar</strong>. Arquivar não apaga: fica em <strong>Tarefas → Arquivadas</strong>.',
      'A aba <strong>Mês</strong> mostra o calendário inteiro: pontinhos para até 3 itens, o número quando há mais. Toque num dia para ver o que há nele.',
      'Os números no topo contam as tarefas abertas de hoje, de hoje até domingo e as atrasadas. Toque num deles para ver a lista.',
      'O <strong>+</strong> anota uma <strong>tarefa</strong>: escreva e toque em <strong>Salvar</strong>. Dia e horário são opcionais. Se você escrever "amanhã às 10h", "30 min" ou "toda segunda", o app entende; embaixo do campo aparecem o dia por extenso, o horário e o nome que vai ficar. O que ele não entender fica destacado. Para repetir, toque em <strong>Repetir</strong>.',
      'Sem data no texto, ela vai para <strong>Sem data</strong>, na tela Tarefas. Com outro dia escolhido na aba Mês, ela vai para aquele dia.',
      'Depois de salvar, o aviso tem <strong>Desfazer</strong> e os botões <strong>Hoje</strong>, <strong>Amanhã</strong> e <strong>Sem data</strong>. Prioridade, duração, responsável e observação: toque na tarefa para editar.',
      'Para marcar reunião, compromisso ou feedback sem gravar, toque no <strong>+</strong> e em <strong>Outro tipo</strong>. Gravados, ficam em <strong>Gravações</strong>.',
    ]))}
    ${sec('mais', 'more', 'Mais e Configurações', li([
      'Em <strong>Mais</strong> ficam Imprevistos, Gravações, Configurações e este guia. No computador, essas telas estão no menu da esquerda.',
      'Em <strong>Configurações</strong> o que mais se usa vem primeiro: seu nome, aparência, Google, lembretes e dados. Em <strong>Google</strong> estão três coisas separadas: a conta (mesmos dados nos aparelhos), o backup no Drive (cópia manual) e o Calendar. IA, jornada, rotina, categorias e equipe ficam em <strong>Outros ajustes</strong>: toque na linha para abrir.',
    ]))}
    ${sec('dados', 'check', 'Seus dados', li([
      'O topo de todas as telas diz como estão os dados: <strong>Salvo</strong>, <strong>Sincronizando…</strong> ou <strong>Sem conexão, salvo no aparelho</strong>. Sem internet você continua anotando, e tudo sobe quando ela voltar.',
      'Para ter os mesmos dados no celular e no computador, entre com a mesma conta Google em <strong>Configurações → Google → Conta FlowFire</strong>, nos dois. O áudio e a transcrição completa das gravações ficam só no aparelho.',
      'O app guarda uma <strong>cópia de segurança</strong> por dia e outra antes de receber, juntar, restaurar ou apagar dados. Para voltar atrás: <strong>Configurações → Dados → Ver cópias</strong>.',
      'Essas cópias ficam no aparelho. Para ter uma fora dele, use <strong>Exportar arquivo</strong> ou <strong>Configurações → Google → Backup no Google Drive</strong>.',
    ]))}
    ${sec('google', 'calendar', 'Google Calendar', li([
      'Ligue em <strong>Configurações → Google → Google Calendar</strong>, em cada aparelho que você usa.',
      'O que tem <strong>dia e horário</strong> no app aparece no seu Google, num calendário separado do FlowFire. Vão só o título e o horário.',
      'Seus eventos do Google aparecem em Hoje, no Mês e na Agenda. São só leitura: toque num deles e em <strong>Abrir no Google</strong> para mudar.',
      'Item do FlowFire se muda no FlowFire. O que você alterar nele pelo Google volta a ser como está no app.',
      'No computador, o Google pede um toque em <strong>Atualizar</strong> de tempos em tempos.',
    ]))}
    ${sec('agenda', 'clock', 'Agenda e imprevistos', li([
      'O botão <strong>Agenda</strong>, na barra de baixo, abre o dia por horário: sua rotina e as tarefas, tudo junto. A semana fica em cima.',
      'No calendário, até 3 itens aparecem como pontinhos; com mais, aparece o número. Vermelho é atrasada ou imprevisto.',
      'Para registrar um imprevisto, toque em <strong>Imprevisto</strong>, no topo de Hoje, escreva o que aconteceu e quanto tempo vai tomar. Ele começa na hora em que você registra, e o app mostra os novos horários do que vinha depois. <strong>Desfazer imprevisto</strong> devolve tudo.',
      'Imprevisto aberto fica num quadro vermelho no topo de Tarefas e da Agenda; o número também aparece em <strong>Mais</strong>, na barra de baixo. <strong>Começar</strong> põe na agenda agora, empurra o resto do dia e pausa as tarefas em execução: o aviso diz quais e tem <strong>Desfazer</strong>. Mesmo com imprevisto aberto, você pode começar e concluir tarefas.',
      'Se o dia atrasou, toque em <strong>Reorganizar</strong>: o app mostra como fica antes de mudar.',
    ]))}
    ${sec('widget', 'clock', 'Widgets na tela inicial do Android', li([
      'O app instalado tem dois widgets: <strong>Relógio da agenda</strong>, com o que falta hoje, e <strong>Mês</strong>, com o calendário. Segure um espaço vazio da tela inicial, toque em <strong>Widgets</strong>, procure <strong>FlowFire</strong> e arraste o que quiser.',
      'Para mudar o tamanho, segure o widget e puxe as bordas. O relógio maior mostra também a lista; o mês mais alto mostra os títulos no lugar dos pontinhos.',
      'Celular Xiaomi: se o widget parar no tempo, ative a <strong>Inicialização automática</strong> do FlowFire (<strong>Configurações → Lembretes</strong>).',
      'Tocar no relógio abre a Agenda. No mês, as setas trocam de mês e tocar num dia abre aquele dia no app.',
    ]))}
    ${sec('iphone', 'info', 'No iPhone', li([
      'Abra o link do FlowFire no <strong>Safari</strong>, toque em <strong>Compartilhar</strong> e depois em <strong>Adicionar à Tela de Início</strong>. Ele abre como app, em tela cheia.',
      'Entre com a mesma <strong>conta FlowFire</strong> do Android para ver as mesmas tarefas nos dois aparelhos.',
      'No iPhone, os lembretes só aparecem com o app aberto, e o compartilhar áudio do WhatsApp direto para o FlowFire não existe: use <strong>Gravações → Áudio ou texto</strong>.',
    ]))}
    ${sec('tarefas', 'tasks', 'Tarefas', li([
      'Em <strong>Tarefas</strong> fica a lista de tudo, agrupada por quando. A linha do tempo do dia abre pelo botão <strong>Agenda</strong>.',
      'Terminou? Toque no <strong>círculo</strong>: a tarefa é concluída, mesmo sem ter sido começada. Errou? <strong>Desfazer</strong>.',
      'O ▶ é opcional e mostra o que você está fazendo agora; pode haver mais de uma ao mesmo tempo. <strong>Pausar</strong> para, e a tarefa pausada mostra <strong>Retomar</strong>. Na lista aparece há quanto tempo cada uma está em execução, sem contar as pausas.',
      'O ⋯ edita, reagenda ou exclui. No aviso do celular, <strong>Parar de avisar</strong> cala de vez aquela tarefa naquele dia e horário; se você reagendar, ela volta a avisar.',
      'Os botões de cima filtram Abertas, Atrasadas e Concluídas. Em <strong>Filtros</strong> você escolhe categoria, prioridade e prazo.',
      'Uma tarefa que se repete tem um selo com o ritmo (todo dia, seg e qua, toda sexta) e aparece nos próximos dias da Agenda e do Mês como "Tarefa prevista". Só a da vez se conclui: ao concluir, a próxima entra na lista.',
    ]))}`;
  },
  render() { return this.renderEnxuto(); },
};

Object.assign(Actions, {
  guideOpen({ id }) { App.ui.guideSec = id; App.go('guia'); },
});
