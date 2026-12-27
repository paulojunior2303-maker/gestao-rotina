'use strict';
/* "Como funciona": uma página curta dentro de Configurações. O resto do ensino é a frase de cada tela vazia e as dicas do menu ⋯ */

const Guide = {
  /* Onde os dados ficam, conforme o modo em que o app está rodando */
  whereData() {
    if (Fire.wanted()) return `${Native.available() ? 'neste celular' : 'neste navegador'} e na sua conta FlowFire`;
    if (Drive.connected()) return `${Native.available() ? 'neste celular' : 'neste navegador'} e no seu Google Drive (iguais no app e no site)`;
    if (Native.available()) return 'neste celular';
    if (Cloud.state === 'on') return 'na sua conta Claude (área privada), iguais no celular e no computador';
    return 'neste navegador';
  },
  html() {
    const l = (ic, t, x) => `<li>${U.icon(ic, 18)}<span><strong>${t}</strong>${x}</span></li>`;
    return `<ul class="como">
      ${l('plus', 'Capturar', 'Toque no + e escreva, fale ou anexe. Pode juntar vários áudios e textos: o app lê como uma conversa só, separa tarefa, reunião, imprevisto e feedback, e nada entra sem você aprovar. Do WhatsApp, use Compartilhar → FlowFire, ou mande ao Dito “anota no FlowFire: …”.')}
      ${l('mail', 'Gmail', 'Ligado em Configurações, mostra em Hoje só os e-mails que pedem ação. Você aprova um por um.')}
      ${l('calendar', 'Hoje', 'O dia numa lista só, com as atrasadas no topo. O círculo conclui. Horários mostra os vãos livres, o intervalo e Ajustar horários.')}
      ${l('tasks', 'Tarefas', 'O que não é de hoje. O que ainda não tem dia fica na Caixa de entrada: deslize para a direita e vai para hoje, para a esquerda e vai para amanhã.')}
      ${l('right', 'Adiar', 'Deslize a tarefa para a esquerda e ela passa para o dia seguinte. Outro dia: ⋯ → Adiar para…')}
      ${l('flag', 'Prioridade', 'Segure o dedo na tarefa. Lembrete, repetição e o resto: toque nela e em Mais detalhes.')}
      ${l('alert', 'Imprevisto', 'O botão fica no topo de Hoje. Diga o que foi e quanto vai tomar: o app empurra o resto e mostra os novos horários.')}
      ${l('mic', 'Gravações', `Guarda os áudios, as transcrições e os resumos, e o que espera internet ou a chave da IA. O áudio fica só neste aparelho até você apagar.${Native.available() ? ' Pode sair do app gravando: a notificação tem Pausar, Continuar e Encerrar.' : ''}`)}
      ${l('clock', 'Na tela inicial do celular', Native.available() ? 'Há dois widgets, Relógio da agenda e Mês: segure um espaço vazio da tela inicial e toque em Widgets.' : 'No iPhone, abra no Safari e use Compartilhar → Adicionar à Tela de Início. No Android, o app instalado tem widgets.')}
    </ul>`;
  },
};
