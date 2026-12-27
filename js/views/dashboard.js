'use strict';
/* Hoje: o dia numa lista só. Atrasadas em cima (faixa vermelha), depois tudo por hora (tarefas, compromissos, Google e rotina), o que não tem hora e,
   recolhido no fim, o que já foi. A próxima é destacada no próprio lugar. "Horários" mostra a mesma lista com o tamanho de cada coisa no dia.
   Cada item aparece uma vez só, e só aqui: Tarefas cuida do que não é de hoje. */
Views.dashboard = {
  title: 'Hoje', icon: 'calendar', nav: 'Hoje',
  fab() { return { act: 'quickAdd', label: 'Adicionar', data: { k: U.today() } }; },
  /* Barra de cima: saudação no lugar do título (a hora fica à direita) */
  /* Bom dia das 5h às 11h59, boa tarde do meio-dia às 17h59 e boa noite das 18h às 4h59 (madrugada é noite) */
  saudacao(h = new Date().getHours()) { return h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite'; },
  hero() {
    const greet = this.saudacao();
    const eu = (S.settings.usuario || '').trim().split(' ')[0];
    return `<span class="th-greet">${greet}${eu ? ', ' + U.esc(eu) : ''}</span>`;
  },
  topo(d) {
    const t = U.today(), x = U.parse(t);
    const modo = (v, l) => `<button class="in-tab ${!!App.ui.hjTl === v ? 'active' : ''}" aria-pressed="${!!App.ui.hjTl === v}" data-act="hjModo" data-v="${v ? 1 : ''}">${l}</button>`;
    return `<section class="in-topo">
      <div class="in-data"><span class="in-n">${x.getDate()}</span><span class="in-dia"><b>${U.WD[U.weekday(t)].toLowerCase()}</b><small>${U.MONTHS[x.getMonth()].toLowerCase()} de ${x.getFullYear()}</small></span><button class="in-imp" data-act="capture" data-type="imprevisto">${U.icon('alert', 16)} Imprevisto</button></div>
      <div class="in-linha"><p class="in-resumo"><b>${d.nHoje}</b> hoje${d.atr.length ? ` · <span class="r"><b>${d.atr.length}</b> ${d.atr.length === 1 ? 'atrasada' : 'atrasadas'}</span>` : ''}</p>
        <div class="in-tabs in-modo" role="group" aria-label="Como ver o dia">${modo(false, 'Lista')}${modo(true, 'Horários')}</div></div>
    </section>`;
  },
  /* O dia inteiro, uma vez só. O número do topo sai daqui: conta exatamente as linhas que estão na tela
     atr: atrasadas; hora: com horário (s/e em minutos); sem: sem horário; foi: concluídas e o que já passou */
  FIM_EVENTO: 60,   // compromisso sem fim marcado: sai da lista uma hora depois de começar
  dia() {
    const t = U.today(), n = U.nowMin(), P = x => PRIORITY_RANK[x.priority] ?? 2, hora = [], sem = [], foi = [];
    const ab = S.tasks.filter(Tasks.deHoje);
    const atr = ab.filter(D.taskLate).sort((a, b) => P(a) - P(b) || a.dueDate.localeCompare(b.dueDate) || (a.dueTime || '99').localeCompare(b.dueTime || '99')).map(x => ({ tipo: 'tarefa', x, ...(x.dueDate === t && x.dueTime ? this.janela(x) : {}) }));
    ab.filter(x => !D.taskLate(x)).forEach(x => {
      const i = { tipo: 'tarefa', x, correndo: x.status === 'andamento' };
      if (x.dueDate === t && x.dueTime) hora.push({ ...i, ...this.janela(x) });
      else if (i.correndo) hora.push({ ...i, s: n, e: n, solta: true });   // em execução sem horário: fica na altura de agora
      else sem.push(i);
    });
    S.events.filter(e => e.date === t && !e.gravacaoId).forEach(e => {
      if (!e.time) { (e.registro ? foi : sem).push({ tipo: 'evento', x: e, diaTodo: true }); return; }
      const s = U.toMin(e.time), i = { tipo: 'evento', x: e, s, e: s + this.FIM_EVENTO, semFim: true };
      (e.registro || i.e <= n ? foi : hora).push(i);
    });
    GCal.noDia(t).forEach(e => {
      if (!e.time) { sem.push({ tipo: 'google', x: e, diaTodo: true }); return; }
      const s = U.toMin(e.time), i = { tipo: 'google', x: e, s, e: Math.max(e.end ? U.toMin(e.end) : 0, s + 5) };
      (i.e <= n ? foi : hora).push(i);
    });
    // Rotina: imprevisto aberto fica só no quadro vermelho; a atividade de exemplo, só em Horários
    D.dayBlocks(t).forEach(b => {
      const i = { tipo: D.isBreak(b) ? 'intervalo' : 'rotina', x: b, s: U.toMin(b.start), e: U.toMin(b.end) };
      if (D.blockDone(b)) { if (i.tipo === 'rotina') foi.push(i); return; }
      if (Occ.aberto(b)) i.tipo = 'imprevisto';
      if (D.exemplo(b)) i.tipo = 'exemplo';
      if (i.tipo === 'intervalo' && i.e <= n) return;
      hora.push(i);
    });
    S.tasks.filter(x => x.status === 'concluida' && x.completedAt && U.key(new Date(x.completedAt)) === t).forEach(x => foi.push({ tipo: 'tarefa', x, em: x.completedAt }));
    hora.sort((a, b) => a.s - b.s || a.e - b.e);
    // Sem horário: as importantes antes; as rápidas (até 15 min) juntas, para os intervalos
    sem.sort((a, b) => !!b.diaTodo - !!a.diaTodo || Tasks.rapida(a.x) - Tasks.rapida(b.x) || P(a.x) - P(b.x) || (a.x.createdAt || '').localeCompare(b.x.createdAt || ''));
    foi.sort((a, b) => (b.em || '').localeCompare(a.em || '') || (b.s ?? 0) - (a.s ?? 0));
    const conta = i => !['intervalo', 'imprevisto', 'exemplo'].includes(i.tipo);
    const vale = hora.filter(conta);
    vale.filter(i => !i.solta && i.s <= n && n < i.e).forEach(i => { i.agora = true; });
    atr.filter(i => i.s <= n && n < i.e).forEach(i => { i.agora = true; });
    const prox = vale.find(i => !i.solta && i.s > n) || sem.find(i => i.tipo === 'tarefa'); if (prox) prox.prox = true;
    const foco = Tasks.foco(); [...atr, ...hora, ...sem].forEach(i => { if (i.tipo === 'tarefa') i.foco = foco.has(i.x.id); });
    return { atr, hora, sem, foi, nHoje: vale.length + sem.length };
  },
  janela(x) { const s = U.toMin(x.dueTime), d = Number(x.dur) || 0; return { s, e: s + (d || Relogio.MIN_FIM), semFim: !d }; },
  /* Linha de cima de um item: horário e, se for o caso, Agora ou Próxima */
  tag(i) {
    const n = U.nowMin(), temHora = i.s !== undefined && !i.solta;
    const h = temHora ? `<b>${U.fromMin(i.s)}${i.semFim ? '' : ' – ' + U.fromMin(Math.min(1439, i.e))}</b>` : i.diaTodo ? '<b>dia todo</b>' : '';
    const q = i.agora ? `<em>Agora</em> · ${i.semFim ? (i.s === n ? 'começa agora' : `começou há ${U.fmtDur(n - i.s)}`) : `termina em ${U.fmtDur(Math.max(1, i.e - n))}`}`
      : i.prox ? `<em>Próxima</em>${temHora ? ` · ${Relogio.falta(i, n)}` : ''}` : '';
    return [h, q].filter(Boolean).join(' · ');
  },
  linha(i) {
    const cls = `${i.agora ? 'agora' : ''} ${i.prox ? 'prox' : ''}`, x = i.x;
    if (i.tipo === 'tarefa') return Tasks.linha(x, { hoje: true, tag: x.status === 'concluida' ? '' : this.tag(i), cls, foco: i.foco, ini: i.agora || i.prox || i.foco });
    const linha = (ic, titulo, sub, act, fim = '') => `<div class="task hj-ev t-${i.tipo} ${cls}">${ic}<div class="tk-body" role="button" tabindex="0" data-act="${act}" data-id="${x.id}"><div class="hj-tag">${this.tag(i)}</div><div class="tk-title">${U.esc(titulo)}${H.demo(x)}</div>${sub ? `<div class="tk-meta">${sub}</div>` : ''}</div>${fim}</div>`;
    const ic = nome => `<span class="hj-ic">${U.icon(nome, 17)}</span>`;
    if (i.tipo === 'intervalo') return linha(ic('pause'), x.title, '', 'agEdit');
    if (i.tipo === 'evento') return linha(ic('calendar'), x.title, Cal.TYPES[Meetings.isMeeting(x) ? 'reuniao' : 'evento'] + (x.registro ? ' · registrada' : ''), 'evView');
    if (i.tipo === 'google') return linha(ic('calendar'), x.titulo, `Google · ${U.esc(x.cal)}`, 'gcView');
    const feito = D.blockDone(x), passou = !feito && i.e <= U.nowMin(), nome = U.esc(x.title);
    return linha(`<button class="tk-ck ${feito ? 'feito' : ''}" data-act="agStatus" data-id="${x.id}" data-s="${feito ? 'pendente' : 'concluida'}" aria-label="${feito ? 'Reabrir' : 'Concluir'}: ${nome}">${feito ? U.icon(x.status === 'cancelada' ? 'x' : 'check', 13) : ''}</button>`,
      x.title, ['Rotina', x.status === 'cancelada' ? 'cancelada' : feito ? 'concluída' : x.status === 'andamento' ? '<span class="run-tag"><i class="run-dot"></i>em andamento</span>' : passou ? 'passou do horário' : '', U.esc(x.notes || '')].filter(Boolean).join(' · '), 'agEdit',
      `<button class="icon-btn tk-mais" data-act="agMore" data-id="${x.id}" title="Mais opções" aria-label="Mais opções: ${nome}">${U.icon('more', 16)}</button>`);
  },
  hojeHtml(d) {
    const n = U.nowMin(), modo = !!App.ui.hjTl, L = l => l.map(i => this.linha(i)).join('');
    // Muita rotina que já passou não empurra o resto para baixo: vira uma linha, que abre no lugar
    const naLista = d.hora.filter(i => !['imprevisto', 'exemplo'].includes(i.tipo));
    const velhas = naLista.filter(i => i.tipo === 'rotina' && i.e <= n), junta = velhas.length > 2, abre = !!App.ui.hjVelhas;
    const hora = modo ? Agenda.linhaTempo(U.today(), { dia: d })
      : (junta ? `<button class="tk-simples" data-act="hjDobra" data-k="hjVelhas" aria-expanded="${abre}">${abre ? 'Esconder' : 'Ver'} ${velhas.length} atividades da rotina que passaram do horário</button>` : '') + L(junta && !abre ? naLista.filter(i => !velhas.includes(i)) : naLista);
    const temLista = d.atr.length || naLista.length || d.sem.length;
    const painel = Occ.painel(), eu = U.esc((S.settings.usuario || '').trim().split(' ')[0]), nCaixa = S.tasks.filter(x => OPEN(x.status) && !Tasks.deHoje(x) && !x.dueDate).length;
    const vazio = !painel && !temLista ? `<div class="vazio-menor">${H.vazio('Nada para hoje.', eu ? `Pode respirar, ${eu}.` : 'Dia livre.', nCaixa ? 'Se quiser adiantar algo, <button class="link" data-act="tkSemData">abra a Caixa de entrada</button> em Tarefas.' : 'Toque em <strong>+</strong> e escreva o que precisa fazer.')}</div>` : '';
    const lista = `${d.atr.length ? `<div class="hj-atr"><div class="tk-grp g-atrasadas">Atrasadas</div>${L(d.atr)}</div>` : ''}${hora}${d.sem.length ? `<div class="tk-grp g-sem">Sem horário</div>${L(d.sem)}` : ''}`;
    const on = !!App.ui.hjFeitas, soFeitas = d.foi.every(i => i.tipo === 'tarefa' || i.tipo === 'rotina');
    return `<div class="hj">${painel}${Caixa.linhaHoje()}${Gmail.linhaHoje()}${vazio}${GCal.aviso()}${lista ? `<div class="task-list hj-lista">${lista}</div>` : ''}
      ${d.foi.length ? `<div class="hj-dobra"><button class="hj-dobra-b" data-act="hjDobra" data-k="hjFeitas" aria-expanded="${on}">${U.icon('check', 17)}<span><strong>${soFeitas ? 'Concluídas hoje' : 'Concluídas e já passadas'}</strong></span><b class="hj-n">${d.foi.length}</b>${U.icon(on ? 'up' : 'down', 16)}</button>${on ? `<div class="task-list">${L(d.foi)}</div>` : ''}</div>` : ''}
      ${S.occurrences.length ? `<a class="link hj-hist" href="#imprevistos">Histórico de imprevistos (${U.plural(S.occurrences.filter(o => !OPEN(o.status)).length, 'encerrado')})</a>` : ''}</div>`;
  },
  /* Avisos de configuração (somem depois de respondidos): no fim, para não passar na frente do dia */
  avisos() {
    return `${this.iphoneCard()}
    ${Reminders.webCard()}
    ${(S.settings.usuario || '').trim() ? '' : `<form class="card eu-card" data-submit="euNome">
      <div><strong>Como você se chama?</strong><small>Seu nome vai no relatório do dia, nas atas e na saudação. O que você disser que vai fazer entra na sua agenda.</small></div>
      <div class="eu-row"><input name="nome" placeholder="Seu nome" maxlength="40" autocomplete="name" required><button class="btn primary">Salvar</button></div></form>`}`;
  },
  render() {
    const d = this.dia();
    return `
    ${Updater.banner()}
    ${this.topo(d)}
    <div class="in-painel">${this.hojeHtml(d)}${this.avisos()}</div>`;
  },
  /* iPhone no Safari (ainda não instalado): ensina a pôr na Tela de Início. Some ao tocar em "Entendi" (vale por aparelho). */
  ehIphone() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); },
  instalado() { return navigator.standalone === true || !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches); },
  iphoneCard() {
    if (!this.ehIphone() || this.instalado() || Native.available() || Cloud.available()) return '';
    try { if (localStorage.getItem('ff-iphone-ok')) return ''; } catch (e) { /* sem LocalStorage: mostra */ }
    return `<div class="card eu-card ios-card"><div><strong>Use como app no iPhone</strong>
      <small>No Safari, toque em ${U.icon('upload', 14)} <b>Compartilhar</b> e depois em <b>Adicionar à Tela de Início</b>. O FlowFire abre em tela cheia, com ícone próprio, e seus dados ficam guardados.</small></div>
      <div><button class="btn sm ghost" data-act="iosOk">Entendi</button></div></div>`;
  },
};
Object.assign(Actions, {
  hjModo({ v }) { App.ui.hjTl = !!v; App.render(); },
  hjDobra({ k }) { App.ui[k] = !App.ui[k]; App.render(); },
  iosOk() { try { localStorage.setItem('ff-iphone-ok', '1'); } catch (e) { /* ignora */ } App.render(); },
  euNome(_, form) { const v = form.elements.nome.value.trim().replace(/\s+/g, ' '); if (!v) return; S.settings.usuario = v; commit(); UI.toast(`Prazer, ${v.split(' ')[0]}! Dá para mudar em Configurações → Geral.`); },
});
