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
    ${sec('gravar', 'mic', 'Gravar uma reunião, um feedback ou o relatório do dia', li([
      'Toque no <strong>+</strong> e em <strong>Falar</strong>. Não precisa dizer antes o que é: o app separa sozinho se foi pedido, reunião, feedback ou relatório do dia.',
      'Vai demorar? Toque em <strong>Continuar gravando e usar o app</strong>. A barra vermelha mostra o tempo; toque nela para voltar e encerrar. Pode deixar o celular na mesa e gravar por horas.',
      'No fim aparece <strong>Lido como: Reunião</strong> (ou o que o app entendeu). Toque em <strong>Está certo</strong> ou em <strong>Mudar</strong>. Só depois disso a reunião ou o feedback fica registrado.',
      'Em <strong>Gravações</strong> fica tudo o que você capturou: a situação, a transcrição, o resumo e o áudio.',
    ]), true)}
    ${sec('audio', 'upload', 'Pacote de áudios e textos', li([
      'No <strong>+</strong>, use <strong>Falar</strong>, <strong>Anexar</strong> e o campo de texto para juntar tudo, na ordem em que foi mandado. As setas mudam a ordem. Depois toque em <strong>Entender e organizar</strong>.',
      'O app lê tudo como uma conversa só: se disseram "amanhã" e depois "não, sexta", vale sexta. O que não foi dito, ele não inventa: avisa ou pergunta.',
      'Na revisão, cada item mostra o trecho de onde saiu. Toque em <strong>Aprovar tudo</strong>, ou aprove, edite e descarte um por um. <strong>Nada entra no app antes disso</strong>, e <strong>Desfazer</strong> tira o pacote inteiro.',
      'Os originais ficam guardados. Na tarefa, <strong>De onde saiu</strong> mostra o trecho e toca o áudio.',
      'No app instalado, você manda direto do WhatsApp: selecione os áudios, toque em <strong>Compartilhar</strong> e escolha <strong>FlowFire</strong>. Com o <strong>+</strong> aberto, o que você compartilhar em seguida entra na mesma pilha.',
    ]))}
    ${sec('transcricao', 'spark', 'Transcrição e resumo', li([
      'O app corta a gravação em <strong>partes de 10 minutos</strong> e transcreve cada parte assim que ela fecha.',
      'Com todas as partes prontas, a IA escreve o <strong>resumo</strong> (ata ou registro do feedback, no padrão do seu agente) e lista os <strong>combinados</strong>. Os combinados vão para a revisão, e só o que você aprovar vira tarefa.',
      'A IA precisa da sua chave em <strong>Configurações → Outros ajustes → Leitura por IA (Gemini)</strong>. Enquanto você não cadastra, o app avisa antes e guarda as gravações e os pacotes.',
      'Cadastre <strong>o seu nome</strong> em <strong>Configurações → Você</strong>. Quando você disser "eu vou…", o item entra na <strong>sua agenda</strong>; quando falar de alguém da equipe, o item vai com essa pessoa de responsável.',
    ]))}
    ${sec('seguro', 'check', 'Se o app fechar no meio', li([
      'O app salva o áudio no celular a cada 5 segundos. Se o app fechar, a bateria acabar ou o celular travar, você abre o app de novo e recupera a gravação.',
      'Sem internet, o app guarda as partes e transcreve quando a conexão voltar.',
      'O áudio fica no celular até você apagar: abra a gravação e toque em <strong>Apagar o áudio</strong>. O resumo e a transcrição continuam.',
      'Você pode ouvir e baixar cada parte.',
    ]))}
    ${sec('calendario', 'calendar', 'Hoje: executar o dia', li([
      'O app abre em <strong>Hoje</strong>, com o dia numa lista só: atrasadas no topo, depois tudo por hora e, no fim, o que não tem horário. A próxima fica destacada no lugar dela. Para concluir, toque no círculo.',
      '<strong>Horários</strong> mostra a mesma lista com o tamanho de cada coisa no dia e os vãos livres. Ali ficam <strong>Intervalo agora</strong> e <strong>Reorganizar</strong>.',
      'O resumo no topo conta as linhas da tela: o que falta hoje e o que está atrasado. O que você concluiu ou já passou fica recolhido no fim.',
      'O <strong>+</strong> anota uma <strong>tarefa</strong>: escreva e toque em <strong>Salvar</strong>. Dia e horário são opcionais. Se você escrever "amanhã às 10h", "30 min" ou "toda segunda", o app entende; embaixo do campo aparecem o dia por extenso, o horário e o nome que vai ficar. O que ele não entender fica destacado. Para repetir, toque em <strong>Repetir</strong>.',
      'Sem data no texto, ela vai para a <strong>Caixa de entrada</strong>, em Tarefas. Com um dia escolhido em Tarefas → Mês, ela vai para aquele dia.',
      'Depois de salvar, o aviso tem <strong>Desfazer</strong> e os botões <strong>Hoje</strong>, <strong>Amanhã</strong> e <strong>Sem data</strong>. Prioridade, duração, responsável e observação: toque na tarefa para editar.',
      'Prefere falar? No <strong>+</strong>, toque em <strong>Falar</strong>, diga algo como "marca dentista amanhã às dez" e toque em <strong>Entender e organizar</strong>. Confira o que o app entendeu e aprove. Sem internet, o áudio espera em Gravações.',
      'O app separa o tipo sozinho: "Reunião com a equipe amanhã 10h" vira compromisso. A prévia mostra, e dá para trocar na hora ou ao editar.',
    ]))}
    ${sec('tarefas', 'tasks', 'Tarefas: organizar o resto', li([
      'Em <strong>Tarefas</strong> fica o que <strong>não</strong> é de hoje. O que é de hoje, está atrasado ou em execução fica em Hoje; uma linha no fim da lista diz quantas ficaram fora da conta.',
      'A <strong>Caixa de entrada</strong> junta as tarefas sem data, uma por linha. Deslize para a direita e ela vai para <strong>hoje</strong>; para a esquerda, para <strong>amanhã</strong>. Para mandar várias (ou todas) de uma vez, toque em <strong>Escolher várias</strong>. Arquivar não apaga: fica em <strong>Arquivadas</strong>.',
      'Em <strong>Mês</strong> você planeja os próximos dias: pontinhos para até 3 itens, o número quando há mais; vermelho é atrasada ou imprevisto. Toque num dia para ver o que há nele e abrir a <strong>Rotina do dia</strong>.',
      'A busca procura em todas as tarefas, também nas de hoje e nas concluídas. O botão de filtro, ao lado de Arquivadas, muda a ordem (por dia ou por prioridade) e escolhe categoria, prioridade e datas.',
      'Terminou? Toque no <strong>círculo</strong>: a tarefa é concluída, mesmo sem ter sido começada. Errou? <strong>Desfazer</strong>. As concluídas hoje ficam no fim de Hoje; as de outros dias, em Tarefas → Concluídas.',
      '<strong>Começar</strong> é opcional e mostra o que você está fazendo agora; pode haver mais de uma ao mesmo tempo. O ▶ aparece em Hoje na próxima e nas que estão em foco; nas outras, está no ⋯. <strong>Pausar</strong> para, e a tarefa pausada mostra <strong>Retomar</strong>.',
      'Para <strong>adiar um dia</strong>, deslize a tarefa para a esquerda. Outro dia ou horário: ⋯ → <strong>Adiar para…</strong>. Para trocar a <strong>prioridade</strong>, segure o dedo na linha.',
      'Toque na tarefa para editar. Repetir, lembrete, duração, categoria e observação ficam em <strong>Mais detalhes</strong>. O lembrete toca a partir do horário da tarefa. No aviso do celular, <strong>Parar de avisar</strong> cala de vez aquela tarefa naquele dia e horário; se você adiar, ela volta a avisar.',
      'Uma tarefa que se repete tem um selo com o ritmo (todo dia, seg e qua, toda sexta) e aparece como <strong>prevista</strong> nos próximos dias, na Lista (uma linha por tarefa, com os dias) e no Mês. Só a da vez se conclui: ao concluir, a próxima entra na lista.',
    ]))}
    ${sec('mais', 'more', 'Mais e Configurações', li([
      'Em <strong>Mais</strong> ficam só as Configurações e este guia. No computador, essas telas estão no menu da esquerda.',
      'Em <strong>Configurações</strong> o que mais se usa vem primeiro: seu nome, aparência, Google, lembretes e dados. Em <strong>Google</strong> estão três coisas separadas: a conta (mesmos dados nos aparelhos), o backup no Drive (cópia manual) e o Calendar. Leitura por IA, jornada, rotina, categorias e equipe ficam em <strong>Outros ajustes</strong>: toque na linha para abrir.',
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
      'Seus eventos do Google aparecem em Hoje e em Tarefas → Mês. São só leitura: toque num deles e em <strong>Abrir no Google</strong> para mudar.',
      'Item do FlowFire se muda no FlowFire. O que você alterar nele pelo Google volta a ser como está no app.',
      'No computador, o Google pede um toque em <strong>Atualizar</strong> de tempos em tempos.',
    ]))}
    ${sec('agenda', 'alert', 'Imprevistos', li([
      'Toque em <strong>Imprevisto</strong>, no topo de Hoje, escreva o que aconteceu e quanto tempo vai tomar. Ele começa na hora em que você registra, e o app mostra os novos horários do que vinha depois. <strong>Desfazer imprevisto</strong> devolve tudo.',
      'Imprevisto aberto fica num quadro vermelho em Hoje, e o número aparece no botão Hoje da barra. <strong>Começar</strong> põe na agenda agora, empurra o resto do dia e pausa as tarefas em execução: o aviso diz quais e tem <strong>Desfazer</strong>. Mesmo com imprevisto aberto, você pode começar e concluir tarefas.',
      'Os já encerrados ficam em <strong>Histórico de imprevistos</strong>, no fim de Hoje.',
      'Se o dia atrasou, toque em <strong>Horários</strong> e em <strong>Reorganizar</strong>: o app mostra como fica antes de mudar.',
    ]))}
    ${sec('widget', 'clock', 'Widgets na tela inicial do Android', li([
      'O app instalado tem dois widgets: <strong>Relógio da agenda</strong>, com o que falta hoje, e <strong>Mês</strong>, com o calendário. Segure um espaço vazio da tela inicial, toque em <strong>Widgets</strong>, procure <strong>FlowFire</strong> e arraste o que quiser.',
      'Para mudar o tamanho, segure o widget e puxe as bordas. O relógio maior mostra também a lista; o mês mais alto mostra os títulos no lugar dos pontinhos.',
      'Celular Xiaomi: se o widget parar no tempo, ative a <strong>Inicialização automática</strong> do FlowFire (<strong>Configurações → Lembretes</strong>).',
      'Tocar no relógio abre Hoje em Horários. No mês, as setas trocam de mês e tocar num dia abre aquele dia em Tarefas → Mês.',
    ]))}
    ${sec('iphone', 'info', 'No iPhone', li([
      'Abra o link do FlowFire no <strong>Safari</strong>, toque em <strong>Compartilhar</strong> e depois em <strong>Adicionar à Tela de Início</strong>. Ele abre como app, em tela cheia.',
      'Entre com a mesma <strong>conta FlowFire</strong> do Android para ver as mesmas tarefas nos dois aparelhos.',
      'No iPhone, os lembretes só aparecem com o app aberto, e o compartilhar áudio do WhatsApp direto para o FlowFire não existe: use <strong>Anexar</strong>, no <strong>+</strong>.',
    ]))}`;
  },
  render() { return this.renderEnxuto(); },
};

Object.assign(Actions, {
  guideOpen({ id }) { App.ui.guideSec = id; App.go('guia'); },
});
