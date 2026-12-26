'use strict';
/* Calendário do mês (Tarefas → Mês): planejar os próximos dias.
   Mês compacto em cima (pontinhos até 3 itens, número a partir de 4; vermelho = atrasada ou imprevisto) e o dia escolhido embaixo,
   com a rotina dele recolhida. Arrasta para trocar de mês e tem "Hoje". O dia de hoje fica na tela Hoje: aqui, só o atalho. */
const Cal = {
  TYPES: { reuniao: 'Reunião', evento: 'Compromisso', tarefa: 'Tarefa', imprevisto: 'Imprevisto', google: 'Google' },
  /* Reunião registrada deu certo: não aparece riscada (riscado = concluído/cancelado) */
  feito(i) { return i.done ? (i.type === 'reuniao' ? 'ok' : 'done') : ''; },
  WD: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],

  /* Fim de uma tarefa com horário e duração ("14:00" + 30 min → "14:30") */
  fimTarefa(x) { return x.dueTime && x.dur ? U.fromMin(Math.min(1439, U.toMin(x.dueTime) + Number(x.dur))) : ''; },
  /* Tarefas abertas com horário e duração num dia: ocupam aquele horário de verdade (a rotina desvia delas ao reorganizar) */
  ocupados(k) {
    return [...S.tasks.filter(x => OPEN(x.status) && x.dueDate === k), ...Tasks.previstas(k)].filter(x => x.dueTime && Number(x.dur) > 0)
      .map(x => ({ id: x.id, title: x.title, start: x.dueTime, end: this.fimTarefa(x) }));
  },
  /* Atividades da rotina (ainda por fazer) que batem com um horário ocupado */
  batem(k, o) { return D.dayBlocks(k).filter(b => !D.isBreak(b) && !D.exemplo(b) && !D.blockDone(b) && b.status !== 'cancelada' && U.toMin(b.start) < U.toMin(o.end) && U.toMin(b.end) > U.toMin(o.start)); },
  /* Tudo o que acontece num dia, menos a rotina (Agenda.linhaTempo), as gravações (tela Gravações) e as tarefas sem data (Caixa de entrada).
     Hoje também traz as atrasadas, para o número do dia ficar certo. */
  itemsOn(k) {
    const out = [];
    S.events.filter(e => e.date === k && !e.gravacaoId).forEach(e => out.push({ type: Meetings.isMeeting(e) ? 'reuniao' : 'evento', label: e.title, time: e.time, id: e.id, demo: e.demo, done: !!e.registro, act: 'evView' }));
    const tk = (x, extra) => out.push({ type: 'tarefa', label: x.title, time: extra ? '' : x.dueTime, end: extra ? '' : this.fimTarefa(x), done: x.status === 'concluida', late: D.taskLate(x), id: x.id, demo: x.demo, act: 'tkEdit', task: true, run: x.status === 'andamento', estado: Tasks.estado(x), selo: Tasks.selo(x), who: x.responsible || '', ...extra });
    S.tasks.filter(x => x.dueDate === k && x.status !== 'cancelada').forEach(x => tk(x));
    // Repetições que ainda vão chegar: aparecem no dia delas, sem círculo (só a da vez se conclui)
    Tasks.previstas(k).forEach(x => tk(x, { time: x.dueTime, end: this.fimTarefa(x), late: false, run: false, estado: '', task: false, prevista: true, act: 'tkPrevista', sub: 'Tarefa prevista' }));
    if (k === U.today()) {
      S.tasks.filter(x => OPEN(x.status) && x.dueDate && x.dueDate < k).forEach(x => tk(x, { semData: 'atrasada', era: U.fmtShort(x.dueDate), sub: `Tarefa atrasada · era para ${U.fmtShort(x.dueDate)}` }));
    }
    S.occurrences.filter(o => o.dueDate === k && o.status !== 'cancelada').forEach(o => out.push({ type: 'imprevisto', label: o.title, time: o.dueTime, done: o.status === 'concluida', late: D.occLate(o), id: o.id, demo: o.demo, act: 'occEdit' }));
    GCal.noDia(k).forEach(e => out.push({ type: 'google', label: e.titulo, time: e.time, end: e.end, id: e.id, act: 'gcView', sub: `Google · ${U.esc(e.cal)}` }));   // só leitura
    return out.sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  },

  /* Mês à vista e dia escolhido. Começa em amanhã: hoje tem a tela dele */
  st() { return App.ui.cal = App.ui.cal || { sel: U.addDays(U.today(), 1), anchor: U.addDays(U.today(), 1) }; },
  /* A semana do calendário começa no domingo (pedido do usuário) */
  inicioSemana(k) { return U.addDays(k, -U.weekday(k)); },
  /* Fim do período "até domingo" do resumo de Hoje (no domingo, o próximo) */
  ateDomingo(k) { return U.addDays(k, 7 - U.weekday(k)); },
  range(s) {
    const mk = U.monthKey(s.anchor), first = U.monthStart(mk), last = U.monthEnd(mk);
    const cells = []; for (let k = this.inicioSemana(first); cells.length < 42; k = U.addDays(k, 1)) { cells.push(k); if (cells.length % 7 === 0 && k >= last) break; }
    return { from: first, to: last, cells, mk };
  },
  /* Grade do calendário */
  render() {
    const s = this.st(), t = U.today(), r = this.range(s);
    const cell = k => {
      const items = this.itemsOn(k), inMonth = U.monthKey(k) === r.mk;
      const cls = ['calx-d', inMonth ? '' : 'out', k === t ? 'today' : '', k === t && S.occurrences.some(o => OPEN(o.status)) ? 'has-occ' : '', k === s.sel ? 'sel' : '', D.isWorkday(k) ? '' : 'off', items.some(i => i.late) ? 'has-late' : ''].join(' ');
      return `<button class="${cls}" data-act="calSel" data-k="${k}" aria-label="${U.fmtLong(k)}${items.length ? `, ${U.plural(items.length, 'item', 'itens')}` : ''}" ${k === s.sel ? 'aria-pressed="true"' : ''}>
        <span class="calx-n">${U.parse(k).getDate()}</span>
        <span class="calx-dots">${!inMonth || !items.length ? '' : items.length > 3 ? `<b class="${items.some(i => i.late) ? 'late' : ''}">${items.length}</b>` : items.map(i => `<i class="t-${i.type} ${i.late ? 'late' : ''}"></i>`).join('')}</span>
      </button>`;
    };
    return `<div class="calx">
      <div class="calx-h">
        <div class="calx-nav">
          <button class="icon-btn" data-act="calNav" data-n="-1" aria-label="Mês anterior">${U.icon('left')}</button>
          <strong class="calx-t">${U.fmtMonth(r.mk)}</strong>
          <button class="icon-btn" data-act="calNav" data-n="1" aria-label="Próximo mês">${U.icon('right')}</button>
        </div>
        <span class="grow"></span>
        ${s.sel === t && U.monthKey(t) === r.mk ? '' : '<button class="btn sm ghost" data-act="calToday">Hoje</button>'}
      </div>
      <div class="calx-wd">${this.WD.map(d => `<span>${d}</span>`).join('')}</div>
      <div class="calx-grid" data-swipe>${r.cells.map(cell).join('')}</div>
    </div>`;
  },

  /* Linha de baixo de um item (tipo, situação e responsável) */
  sub(i) {
    const base = i.sub ? (i.late && i.semData === 'atrasada' ? `<span class="c-red">${i.sub}</span>` : i.sub)
      : `${this.TYPES[i.type]}${i.done ? (i.type === 'reuniao' ? ' · registrada' : ' · concluída') : i.late ? ' · <span class="c-red">atrasada</span>' : ''}`;
    return (i.estado ? i.estado + ' · ' : '') + base + (i.who ? ` · ${U.esc(i.who)}` : '') + (i.selo ? ` · ${i.selo}` : '');
  },
  /* Botão de concluir/reabrir tarefa direto no calendário */
  check(i) {   // os mesmos botões da lista de Tarefas: ▶/Pausar/Retomar e, afastado, o círculo que conclui ou reabre
    const x = S.tasks.find(y => y.id === i.id);
    return x ? Tasks.iniciar(x) + Tasks.botao(x, i.late) : '';
  },

  /* O dia escolhido: a lista dele e a rotina recolhida. Hoje é só o caminho para a tela Hoje, sem repetir nada */
  day() {
    const k = this.st().sel, t = U.today();
    const d = U.parse(k), when = k === U.addDays(t, 1) ? 'Amanhã' : k === U.addDays(t, -1) ? 'Ontem' : U.WD[d.getDay()].replace('-feira', '');
    const cab = `<div class="calx-day-h"><div><small class="muted">${k === t ? 'Hoje' : when}</small><h2>${d.getDate()} de ${U.MONTHS[d.getMonth()].toLowerCase()}</h2></div></div>`;
    if (k === t) return `<div class="calx-day" id="mes-dia">${cab}<button class="calx-agenda" data-act="goAgenda" data-d="${t}">${U.icon('calendar', 16)}<span><strong>O dia de hoje está na tela Hoje</strong><small class="muted">Aqui você planeja os outros dias. Toque para abrir.</small></span>${U.icon('right', 15)}</button></div>`;
    const todos = this.itemsOn(k), items = [...todos.filter(i => !i.done), ...todos.filter(i => i.done)];   // o que já foi feito vai para o fim
    const ag = D.dayBlocks(k), prog = D.progress(k), on = !!App.ui.mesRot;
    return `<div class="calx-day" id="mes-dia">
      ${cab}
      ${items.length ? `<div class="calx-list">${items.map(i => `<div class="calx-it t-${i.type} ${this.feito(i)} ${i.late ? 'late' : ''} ${i.run ? 'run' : ''}" role="button" tabindex="0" data-act="${i.act}" data-id="${i.id}" data-k="${k}">
          <span class="calx-it-time">${i.time || '—'}${i.end ? `<small>${i.end}</small>` : ''}</span>
          <span class="calx-it-main"><span class="calx-it-title">${U.esc(i.label)}${H.demo(i)}</span><small>${this.sub(i)}</small></span>
          ${i.task ? this.check(i) : U.icon('right', 15)}</div>`).join('')}</div>`
        : `<p class="calx-empty muted small">${D.isWorkday(k) ? 'Nada marcado para este dia.' : 'Dia livre. Nada marcado.'} Toque em <strong>+</strong> para adicionar.</p>`}
      ${ag.length ? `<div class="hj-dobra"><button class="hj-dobra-b" data-act="hjDobra" data-k="mesRot" aria-expanded="${on}">${U.icon('clock', 17)}<span><strong>Rotina do dia</strong><small>${!prog.total ? 'Só a atividade de exemplo' : `${U.plural(prog.total, 'atividade')}${prog.done ? ` · ${prog.pct}% concluído` : ''}`}</small></span>${U.icon(on ? 'up' : 'down', 16)}</button>${on ? Agenda.linhaTempo(k, { eventos: false }) : ''}</div>` : ''}
    </div>`;
  },
};

Object.assign(Actions, {
  calSel({ k }) { const s = Cal.st(); s.sel = s.anchor = k; App.render(); },
  /* Outro mês: escolhe o primeiro dia; de volta ao mês atual, amanhã (ou hoje, no último dia do mês) */
  calNav({ n }) {
    const s = Cal.st(), t = U.today(), mk = U.addMonths(U.monthKey(s.anchor), Number(n)), am = U.addDays(t, 1);
    s.sel = s.anchor = U.monthKey(am) === mk ? am : U.monthKey(t) === mk ? t : U.monthStart(mk);
    App.render();
  },
  calToday() { const s = Cal.st(); s.anchor = s.sel = U.today(); App.render(); },
  /* Botão "+": anotação rápida no dia escolhido (tarefa ou imprevisto). Reunião, feedback e relatório ficam em Gravações; o intervalo, na linha do tempo de Hoje. */
  quickAdd({ k }) { Capture.open({ k: k || U.today() }); },
});

/* Arrastar o dedo no calendário troca de mês */
(() => {
  let sx = null, sy = 0, el = null;
  document.addEventListener('touchstart', e => {
    el = e.target && e.target.closest ? e.target.closest('[data-swipe]') : null; const t = e.touches[0];
    sx = el && t.clientX > 28 ? t.clientX : null; sy = t.clientY;
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (sx === null || !el) return;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = Math.abs(t.clientY - sy); sx = null;
    if (Math.abs(dx) < 50 || dy > Math.abs(dx) * 0.7) return;
    Actions.calNav({ n: dx < 0 ? 1 : -1 });
  }, { passive: true });
})();
