'use strict';
/* Tela inicial (issue #2, Fase 2): abas Hoje | Mês.
   Hoje responde "e agora?": agora/próxima, Foco de hoje, atrasadas e de hoje, caixa de entrada (sem data) recolhida.
   Cada tarefa aparece uma vez só. Mês é o calendário do mês inteiro com o dia escolhido embaixo.
   O relógio-agenda fica na Agenda; gravações e o quadro de imprevistos, nas telas deles. */
Views.dashboard = {
  title: 'Hoje', icon: 'calendar', nav: 'Hoje',
  /* Aba aberta. Só vale enquanto o app está aberto: ao abrir (ou tocar em "Hoje" na barra), começa em Hoje */
  aba() { return App.ui.inicio === 'mes' ? 'mes' : 'hoje'; },
  /* "+": na aba Hoje, sem dia escolhido; na aba Mês, o dia tocado no calendário */
  fab() { return { act: 'quickAdd', label: 'Adicionar', data: { k: this.aba() === 'mes' ? Cal.st('home').sel : U.today(), from: 'home' } }; },
  /* Barra de cima: saudação no lugar do título (a hora fica à direita) */
  /* Bom dia das 5h às 11h59, boa tarde do meio-dia às 17h59 e boa noite das 18h às 4h59 (madrugada é noite) */
  saudacao(h = new Date().getHours()) { return h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite'; },
  hero() {
    const greet = this.saudacao();
    const eu = (S.settings.usuario || '').trim().split(' ')[0];
    return `<span class="th-greet">${greet}${eu ? ', ' + U.esc(eu) : ''}</span>`;
  },
  /* Carga em números. Cada um abre Tarefas com o mesmo filtro, então o número bate com a lista */
  carga() {
    const t = U.today(), we = Cal.ateDomingo(t), ab = S.tasks.filter(x => OPEN(x.status));
    return { hoje: ab.filter(x => x.dueDate === t).length, semana: ab.filter(x => x.dueDate >= t && x.dueDate <= we).length, atrasadas: ab.filter(D.taskLate).length };
  },
  /* No Mês ficam só as abas: a data e os números são do dia de hoje, e o calendário precisa do espaço */
  topo() {
    const t = U.today(), d = U.parse(t), c = this.carga(), aba = this.aba();
    const tab = (v, l) => `<button class="in-tab ${aba === v ? 'active' : ''}" id="in-tab-${v}" role="tab" aria-selected="${aba === v}" aria-controls="in-painel" data-act="inTab" data-v="${v}">${l}</button>`;
    return `<section class="in-topo">
      <div class="in-tabs" role="tablist" aria-label="Tela inicial">${tab('hoje', 'Hoje')}${tab('mes', 'Mês')}</div>
      ${aba === 'mes' ? '' : `<div class="in-data"><span class="in-n">${d.getDate()}</span><span class="in-dia"><b>${U.WD[U.weekday(t)].toLowerCase()}</b><small>${U.MONTHS[d.getMonth()].toLowerCase()} de ${d.getFullYear()}</small></span><button class="in-imp" data-act="capture" data-type="imprevisto">${U.icon('alert', 16)} Imprevisto</button></div>
      <div class="in-carga">
        <button data-act="goTasks" data-status="abertas" data-period="hoje"><b>${c.hoje}</b> ${c.hoje === 1 ? 'tarefa hoje' : 'tarefas hoje'}</button>
        <button data-act="goTasks" data-status="abertas" data-period="semana"><b>${c.semana}</b> até domingo</button>
        <button class="${c.atrasadas ? 'r' : ''}" data-act="goTasks" data-status="atrasadas"><b>${c.atrasadas}</b> ${c.atrasadas === 1 ? 'atrasada' : 'atrasadas'}</button>
      </div>`}
    </section>`;
  },
  /* Agora (rotina, compromisso ou tarefa neste horário, e tudo o que está em execução) e a próxima com horário */
  agora() {
    const t = U.today(), n = U.nowMin(), run = S.tasks.filter(x => x.status === 'andamento');
    // Imprevisto em andamento fica em Agora até ser resolvido, mesmo depois do tempo previsto
    const oc = D.dayBlocks(t).filter(b => b.occurrenceId && !D.blockDone(b)).map(b => ({ b, o: S.occurrences.find(o => o.id === b.occurrenceId) })).filter(({ b, o }) => o && o.status === 'andamento' && U.toMin(b.start) <= n)
      .map(({ b, o }) => ({ id: o.id, title: b.title, s: U.toMin(b.start), e: U.toMin(b.end), fim: true, bloco: true, oc: true, correndo: true }));
    const com = [
      ...D.dayBlocks(t).filter(b => !D.isBreak(b) && !D.exemplo(b) && !D.blockDone(b) && !oc.some(i => i.id === b.occurrenceId)).map(b => ({ title: b.title, s: U.toMin(b.start), e: U.toMin(b.end), fim: true, bloco: true, oc: !!b.occurrenceId })),
      ...Relogio.itens(t).filter(i => !i.done && !run.some(x => x.id === i.id)).filter(i => { const e = i.tipo === 'agenda' && S.events.find(y => y.id === i.id); return !e || (!e.registro && !e.gravacaoId); }),
    ].sort((a, b) => a.s - b.s || a.e - b.e);
    return { run, agora: [...oc, ...com.filter(i => i.s <= n && n < i.e)], prox: com.find(i => i.s > n) || null };
  },
  agoraHtml({ run, agora, prox }) {
    const n = U.nowMin();
    const linha = (tag, i, x) => {
      const nome = x ? x.title : i.title, late = x && D.taskLate(x);
      const quando = !i ? [x.dueDate === U.today() && x.dueTime ? `marcada para ${x.dueTime}` : '', x.responsible ? U.esc(x.responsible) : ''].filter(Boolean).join(' · ')
        : `${U.fromMin(i.s)}${i.fim ? ' – ' + U.fromMin(i.e) : ''} · ${i.s > n ? Relogio.falta(i, n) : i.fim && n >= i.e ? `passou ${U.fmtDur(Math.max(1, n - i.e))} do previsto` : i.fim ? `termina em ${U.fmtDur(Math.max(1, i.e - n))}` : i.s === n ? 'começa agora' : `começou há ${U.fmtDur(n - i.s)}`}`;
      const alvo = x ? `data-act="tkEdit" data-id="${x.id}"` : i.bloco ? `data-act="goAgenda" data-d="${U.today()}"` : `data-act="${i.act}" data-id="${i.id}"`;
      return `<div class="hj-ag ${tag === 'Próxima' ? 'prox' : ''} ${i && i.oc ? 'oc' : ''}">${x ? Tasks.botao(x, late) : `<span class="hj-ic">${U.icon(i.oc ? 'alert' : i.bloco ? 'clock' : 'calendar', 17)}</span>`}
        <div class="hj-ag-tx" role="button" tabindex="0" ${alvo}><span class="hj-tag">${tag}${late ? ' · <span class="dl-late">atrasada</span>' : ''}${x && !i ? ` ${Tasks.tempoTxt(x).replace(/^c/, '· c')}` : ''}${x && i && Tasks.estado(x) ? ` · ${Tasks.estado(x)}` : ''}</span><strong>${U.esc(nome)}</strong>${quando || (x && x.repeat) ? `<small>${[quando, x ? Tasks.selo(x) : ''].filter(Boolean).join(' · ')}</small>` : ''}</div>${x ? Tasks.iniciar(x) : i.correndo ? `<button class="oc-btn ok" data-act="occStatus" data-id="${i.id}" data-s="concluida">${U.icon('check', 16)} Resolvido</button>` : ''}</div>`;
    };
    const tk = i => i.tipo === 'tarefa' ? S.tasks.find(x => x.id === i.id) : null;
    const l = [...run.map(x => linha('Em execução', null, x)), ...agora.map(i => linha('Agora', i, tk(i))), ...(prox ? [linha('Próxima', prox, tk(prox))] : [])];
    return l.length ? `<section class="hj-agora" aria-label="Agora e próxima">${l.join('')}</section>` : '';
  },
  /* Reunião ou compromisso na lista de hoje: a mesma linha das tarefas, sem círculo */
  evento(e) {
    const passou = e.time && U.toMin(e.time) + Relogio.MIN_FIM <= U.nowMin();
    return `<div class="task pendente hj-ev ${passou || e.registro ? 'passou' : ''}"><span class="hj-ic">${U.icon(Meetings.isMeeting(e) ? 'users' : 'calendar', 17)}</span>
      <div class="tk-body" role="button" tabindex="0" data-act="evView" data-id="${e.id}"><div class="tk-title">${U.esc(e.title)}${H.demo(e)}</div><div class="tk-meta">${[e.time || 'dia todo', Cal.TYPES[Meetings.isMeeting(e) ? 'reuniao' : 'evento'].toLowerCase(), e.registro ? 'registrada' : passou ? 'já passou' : ''].filter(Boolean).join(' · ')}</div></div></div>`;
  },
  /* Evento do Google: igual, só leitura */
  eventoGoogle(e) {
    const passou = e.end && U.toMin(e.end) <= U.nowMin();
    return `<div class="task pendente hj-ev hj-google ${passou ? 'passou' : ''}"><span class="hj-ic">${U.icon('calendar', 17)}</span>
      <div class="tk-body" role="button" tabindex="0" data-act="gcView" data-id="${e.id}"><div class="tk-title">${U.esc(e.titulo)}</div><div class="tk-meta">${e.time ? `${e.time} – ${e.end}` : 'dia todo'} · Google${passou ? ' · já passou' : ''}</div></div></div>`;
  },
  hojeHtml() {
    const t = U.today(), ag = this.agora();
    const usados = new Set([...ag.run, ...ag.agora, ...(ag.prox ? [ag.prox] : [])].map(i => i.id).filter(Boolean));
    const foco = Tasks.foco(usados), eventos = S.events.filter(e => e.date === t && !e.gravacaoId && !usados.has(e.id));
    foco.itens.forEach(x => usados.add(x.id));
    const P = x => PRIORITY_RANK[x.priority] ?? 2;
    const ab = S.tasks.filter(x => OPEN(x.status) && !usados.has(x.id));
    const atr = ab.filter(D.taskLate).sort((a, b) => P(a) - P(b) || a.dueDate.localeCompare(b.dueDate) || (a.dueTime || '99').localeCompare(b.dueTime || '99'));
    // De hoje: primeiro o que tem horário, em ordem; depois as sem horário, as importantes antes
    const hoje = [...ab.filter(x => x.dueDate === t && !D.taskLate(x)).map(x => ({ h: x.dueTime || '99', p: P(x), tarefa: true, html: Tasks.linha(x) })), ...eventos.map(e => ({ h: e.time || '00', p: 0, html: this.evento(e) })), ...GCal.noDia(t).filter(e => !usados.has(e.id)).map(e => ({ h: e.time || '00', p: 0, html: this.eventoGoogle(e) }))]
      .sort((a, b) => a.h.localeCompare(b.h) || a.p - b.p);
    const caixa = ab.filter(x => !x.dueDate).sort((a, b) => P(a) - P(b) || (b.createdAt || '').localeCompare(a.createdAt || ''));
    const feitas = S.tasks.filter(x => x.status === 'concluida' && x.completedAt && U.key(new Date(x.completedAt)) === t).sort((a, b) => b.completedAt.localeCompare(a.completedAt));
    const grupo = (k, nome, l, n = l.length) => l.length ? `<div class="tk-grp g-${k}">${nome}<span>${n}</span></div>${l.join('')}` : '';
    const dobra = (k, ic, nome, dica, l, op) => { const on = !!App.ui[k]; return l.length ? `<div class="hj-dobra"><button class="hj-dobra-b" data-act="hjDobra" data-k="${k}" aria-expanded="${on}">${U.icon(ic, 17)}<span><strong>${nome}</strong>${dica ? `<small>${dica}</small>` : ''}</span><b class="hj-n">${l.length}</b>${U.icon(on ? 'up' : 'down', 16)}</button>${on ? `<div class="task-list">${l.map(x => Tasks.linha(x, op)).join('')}</div>` : ''}</div>` : ''; };
    // Atrasada que já está em Agora, Próxima ou Foco leva o selo lá; aqui ficam as "Outras atrasadas", para somar com o número do topo
    // O topo conta todas as tarefas de hoje; aqui ficam as que não estão em Agora, Próxima, Foco ou Atrasadas: por isso "Resto de hoje"
    const nTar = hoje.filter(i => i.tarefa).length, nHoje = { t: nTar, c: hoje.length - nTar, total: this.carga().hoje };
    const cima = this.agoraHtml(ag) + Tasks.focoHtml(foco), lista = grupo('atrasadas', this.carga().atrasadas > atr.length ? 'Outras atrasadas' : 'Atrasadas', atr.map(x => Tasks.linha(x))) + grupo('hoje', nHoje.total === nHoje.t && !cima ? 'Hoje' : 'Resto de hoje', hoje.map(i => i.html), [nHoje.t && U.plural(nHoje.t, 'tarefa'), nHoje.c && U.plural(nHoje.c, 'compromisso')].filter(Boolean).join(' · '));
    const nome = U.esc((S.settings.usuario || '').trim().split(' ')[0]);
    const vazio = !cima && !lista ? `<div class="vazio-menor">${H.vazio('Nada para hoje.', nome ? `Pode respirar, ${nome}.` : 'Dia livre.', caixa.length ? 'Se quiser adiantar algo, abra a caixa de entrada aqui embaixo.' : 'Toque em <strong>+</strong> e escreva o que precisa fazer.')}</div>` : '';
    return `<div class="hj ${cima && lista ? 'duas' : ''}">${cima ? `<div class="hj-col">${cima}</div>` : ''}<div class="hj-col">${vazio}${lista ? `<div class="task-list hj-lista">${lista}</div>` : ''}
      ${dobra('hjCaixa', 'list', 'Caixa de entrada', 'Sem data: diga quando, ou arquive', caixa, { triagem: true })}${dobra('hjFeitas', 'check', 'Concluídas hoje', '', feitas)}</div></div>`;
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
    const mes = this.aba() === 'mes';
    return `
    ${Updater.banner()}
    ${this.topo()}
    <div class="in-painel" id="in-painel" role="tabpanel" aria-labelledby="in-tab-${mes ? 'mes' : 'hoje'}">
    ${mes ? `${GCal.aviso()}<section class="card cal-card cal-home">${Cal.render('home')}${Cal.day('home')}</section>` : this.hojeHtml() + this.avisos()}</div>`;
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
  inTab({ v }) { App.ui.inicio = v; App.render({ resetScroll: true }); },
  hjDobra({ k }) { App.ui[k] = !App.ui[k]; App.render(); },
  iosOk() { try { localStorage.setItem('ff-iphone-ok', '1'); } catch (e) { /* ignora */ } App.render(); },
  euNome(_, form) { const v = form.elements.nome.value.trim().replace(/\s+/g, ' '); if (!v) return; S.settings.usuario = v; commit(); UI.toast(`Prazer, ${v.split(' ')[0]}! Dá para mudar em Configurações → Você.`); },
});
