'use strict';
/* Linha do tempo do dia (rotina, compromissos e Google por horário) e as ações da rotina.
   A Agenda deixou de ser tela: em Hoje ela é a linha do tempo que abre com um toque; nos outros dias, a "Rotina do dia" em Tarefas → Mês. */
const Agenda = {
  /* Dia em que as ações da rotina mexem: o escolhido em Tarefas → Mês; nas outras telas, hoje */
  day() { return App.route === 'tarefas' && Views.tarefas.aba() === 'mes' ? Cal.st().sel : U.today(); },
  /* Abre o dia por horário: hoje, na tela Hoje; outro dia, em Tarefas → Mês (atalhos, widgets, avisos e links antigos) */
  abrir(k = U.today()) {
    if (k === U.today()) { App.ui.hjTl = true; App.ui.rolar = 'hj-tl'; App.go('dashboard'); return; }
    const s = Cal.st(); s.sel = s.anchor = k;
    Object.assign(App.ui, { tkAba: 'mes', mesRot: true, rolar: 'mes-dia' }); App.go('tarefas');
  },
  /* O dia inteiro. eventos: mostra reuniões, compromissos e Google (em Mês eles já estão na lista do dia, logo acima) */
  linhaTempo(k, { eventos = true } = {}) {
    const t = U.today();
    const blocks = D.dayBlocks(k);
    const conflicts = D.conflicts(blocks);
    // Tarefa com horário e duração ocupa o horário: marca o que bate com a rotina
    const ocup = Cal.ocupados(k), bate = new Map(ocup.map(o => [o.id, Cal.batem(k, o)]));
    const blocosBatendo = new Set([...bate.values()].flat().map(b => b.id));
    const nBate = [...bate.values()].filter(l => l.length).length;
    const prog = D.progress(k);
    const late = blocks.filter(b => D.blockLate(b, k) && !Occ.aberto(b));
    // Imprevisto aberto tem o quadro dele no topo de Hoje; aqui só aparece o que tem hora na agenda (a atividade "Imprevisto: …")
    const items = Cal.itemsOn(k).filter(i => i.type !== 'imprevisto' && !i.semData);

    // Sugestão de design 4: cada atividade ocupa o espaço do tempo que dura (1 px por minuto, entre 54 e 220 px)
    const PX = 1, alto = (s0, e0) => `min-height:${Math.round(Math.max(54, Math.min(220, (e0 - s0) * PX)))}px`;
    const nowM = U.nowMin();
    const linhaAgora = (s0, e0) => `<span class="ag-agora" style="top:${Math.round(Math.max(4, Math.min(96, (nowM - s0) / Math.max(1, e0 - s0) * 100)))}%" aria-hidden="true"></span>`;
    const row = b => {
      // Imprevisto aberto está em Agora ou no quadro vermelho, com nome e botões: aqui só o horário que ele ocupa
      if (k === t && Occ.aberto(b)) return `<div class="ag-tar ag-occ" role="button" tabindex="0" data-act="agEdit" data-id="${b.id}" aria-label="${U.esc(`Abrir: ${b.title}`)}"><b>${b.start} – ${b.end}</b><span>imprevisto aberto</span></div>`;
      const c = D.cat(b.category);
      const isLate = D.blockLate(b, k), isNow = D.blockNow(b, k);
      if (D.isBreak(b)) {
        return `<div class="blk blk-break" style="--c:${c.color};${alto(U.toMin(b.start), U.toMin(b.end))}"><div class="blk-time"><strong>${b.start}</strong><span>${b.end}</span></div><div class="blk-body" data-act="agEdit" data-id="${b.id}"><span class="blk-title">${U.esc(b.title)}</span></div></div>`;
      }
      const badges = [
        isNow ? '<span class="badge b-blue">Agora</span>' : '',
        isLate ? '<span class="badge b-red">Atrasada</span>' : '',
        conflicts.has(b.id) || blocosBatendo.has(b.id) ? '<span class="badge b-yellow">Conflito</span>' : '',
        b.status === 'andamento' && !isNow ? H.status('andamento') : '',
      ].join('');
      return `<div class="blk st-${b.status} ${isLate ? 'late' : ''} ${isNow ? 'now' : ''}" style="--c:${c.color};${alto(U.toMin(b.start), U.toMin(b.end))}">${isNow ? linhaAgora(U.toMin(b.start), U.toMin(b.end)) : ''}
        <div class="blk-time"><strong>${b.start}</strong><span>${b.end}</span></div>
        <div class="blk-body" data-act="agEdit" data-id="${b.id}">
          <div class="blk-head"><span class="blk-title">${U.esc(b.title)}${H.demo({ demo: D.exemplo(b) })}</span>${badges}</div>
          ${b.notes ? `<p class="blk-notes">${U.esc(b.notes)}</p>` : ''}
        </div>
        <div class="blk-actions">
          ${b.status === 'concluida'
            ? `<button class="tk-ck feito" data-act="agStatus" data-id="${b.id}" data-s="pendente" title="Reabrir" aria-label="Reabrir">${U.icon('check', 13)}</button>`
            : `<button class="tk-ck ${isLate ? 'late' : ''}" data-act="agStatus" data-id="${b.id}" data-s="concluida" title="Concluir" aria-label="Concluir"></button>`}
          <button class="icon-btn" data-act="agMore" data-id="${b.id}" title="Mais opções" aria-label="Mais opções">${U.icon('more', 16)}</button>
        </div>
      </div>`;
    };
    // Reuniões, compromissos e prazos entram na mesma lista, pela hora
    const item = i => `<div class="blk blk-it t-${i.type} ${Cal.feito(i) === 'ok' ? 'blk-ok' : ''}" style="--c:var(--t-${i.type});${i.time && i.end ? alto(U.toMin(i.time), U.toMin(i.end)) : ''}" role="button" tabindex="0" data-act="${i.act}" data-id="${i.id}">
        <div class="blk-time"><strong>${i.time || 'Dia'}</strong><span>${i.time ? i.end || '' : 'todo'}</span></div>
        <div class="blk-body"><div class="blk-head"><span class="blk-title">${U.esc(i.label)}${H.demo(i)}</span></div>
          <small class="blk-kind">${Cal.sub(i)}</small></div>
        <div class="blk-actions">${U.icon('right', 16)}</div></div>`;
    // O que já está na lista da tela entra só como horário ocupado, sem o nome: senão a mesma tarefa apareceria duas vezes
    const naLista = i => i.task || i.prevista || !eventos;
    const ocupado = i => `<div class="ag-tar" role="button" tabindex="0" data-act="${i.act}" data-id="${i.id}" data-k="${k}" aria-label="${U.esc(`Abrir: ${i.label}`)}"><b>${i.time}${i.end ? ' – ' + i.end : ''}</b><span>${i.prevista ? 'tarefa prevista' : Cal.TYPES[i.type].toLowerCase()} da lista</span>${(bate.get(i.id) || []).length ? '<span class="badge b-yellow">Conflito</span>' : ''}</div>`;
    // Com horário: em ordem, com o tempo livre entre um e outro proporcional; dia todo: em cima
    const diaTodo = items.filter(i => !i.time && !naLista(i));
    const comHora = [
      ...blocks.map(b => ({ s: U.toMin(b.start), e: U.toMin(b.end), h: row(b) })),
      ...items.filter(i => i.time).map(i => ({ s: U.toMin(i.time), e: i.end ? U.toMin(i.end) : U.toMin(i.time) + 30, h: naLista(i) ? ocupado(i) : item(i) })),
    ].map((x, n) => ({ ...x, n })).sort((a, b) => a.s - b.s || a.n - b.n);
    let fim = null; const partes = [];
    for (const x of comHora) {
      if (fim !== null && x.s - fim >= 15) {
        const temAgora = k === t && nowM >= fim && nowM < x.s;
        partes.push(`<div class="ag-livre" style="height:${Math.round(Math.max(26, Math.min(90, (x.s - fim) * .6)))}px">${temAgora ? linhaAgora(fim, x.s) : ''}<span>livre · ${U.fmtDur(x.s - fim)}</span></div>`);
      }
      partes.push(x.h); fim = Math.max(fim ?? 0, x.e);
    }
    const list = [...diaTodo.map(item), ...partes];
    const breakOk = (S.settings.breakMode || 'fixo') === 'flexivel' && k >= t && !blocks.some(b => D.isBreak(b) && b.status !== 'cancelada');
    const resumo = !prog.total ? (blocks.some(D.exemplo) ? 'Na rotina, só a atividade de exemplo' : 'Nenhuma atividade na rotina') : `${prog.done} de ${U.plural(prog.total, 'atividade')} concluída${prog.done === 1 ? '' : 's'}`;
    return `<div class="ag-day">
      <div class="ag-btns"><p class="muted small">${resumo}</p>
        ${breakOk ? `<button class="btn sm ghost" data-act="agBreak">${U.icon('pause', 16)} ${k === t ? 'Intervalo agora' : 'Intervalo'}</button>` : ''}
        ${blocks.length ? `<button class="btn sm ghost" data-act="agMenu" aria-label="Reorganizar o dia">${U.icon('more', 16)} Reorganizar</button>` : ''}
      </div>
      ${late.length && k <= t ? `<div class="alert a-red">${U.icon('alert')} <span>${U.plural(late.length, 'atividade passou', 'atividades passaram')} do horário. <button class="link" data-act="replanOpen">Reorganizar</button></span></div>` : ''}
      ${nBate && k >= t ? `<div class="alert a-yellow ag-bate">${U.icon('clock')} <span>${U.plural(nBate, 'tarefa com horário bate', 'tarefas com horário batem')} com a rotina. <button class="link" data-act="replanOpen">Reorganizar</button> abre espaço: a rotina desvia do horário da tarefa.</span></div>` : ''}
      <div class="timeline">${list.length ? list.join('') : `<p class="muted small">Nada com horário neste dia.${S.routine.length ? '' : ' Para a rotina aparecer sozinha todo dia, cadastre em <a class="link" href="#config" data-act="cfgJump" data-id="rotina">Configurações → Rotina padrão</a>.'}</p>`}</div>
    </div>`;
  },
  /* Resumo para a tela Hoje fechada: os próximos com horário (fora os que já estão em Agora e Próxima) e os de dia todo */
  proximos(k, fora = new Set(), max = 3) {
    const n = U.nowMin();
    const l = [
      ...D.dayBlocks(k).filter(b => !D.exemplo(b) && !D.blockDone(b) && !fora.has(b.id) && !Occ.aberto(b)).map(b => ({ s: U.toMin(b.start), e: U.toMin(b.end), h: b.start, f: b.end, t: b.title, cor: D.cat(b.category).color })),
      ...Cal.itemsOn(k).filter(i => !i.task && !i.semData && i.type !== 'imprevisto' && !i.done && !fora.has(i.id)).map(i => ({ s: i.time ? U.toMin(i.time) : -1, e: i.end ? U.toMin(i.end) : i.time ? U.toMin(i.time) + Relogio.MIN_FIM : 1440, h: i.time, f: i.end, t: i.label, cor: `var(--t-${i.type})`, tipo: Cal.TYPES[i.type] })),
    ].filter(i => i.e > n).sort((a, b) => a.s - b.s || a.e - b.e);
    return { itens: l.slice(0, max), mais: Math.max(0, l.length - max) };
  },
  /* Horários livres de um dia para encaixar uma tarefa de "dur" minutos (pedido do usuário: toda tarefa entra na agenda).
     Ocupado de verdade: outras tarefas com horário, compromissos/reuniões, intervalo e atividades com horário fixo.
     Primeiro vêm os horários sem nada (nem rotina); depois os que caem sobre uma atividade da rotina (que pode ser reorganizada).
     Devolve [{ h: 'HH:MM', sobre: 'nome da atividade da rotina' | '' }] (até "max").
     Prioridade (pedido do usuário): urgente → os mais cedo, mesmo sobre a rotina; alta → os livres mais cedo;
     média → espalhados pelo dia; baixa → os do fim do expediente. */
  livres(k, dur = 30, { ignorar, max = 6, prio = 'media' } = {}) {
    dur = Math.max(5, Number(dur) || 30);
    const t = U.today(), passo = 15;
    let ini = U.toMin(S.settings.workStart || '08:00'), fim = U.toMin(S.settings.workEnd || '18:00');
    if (k === t) ini = Math.max(ini, Math.ceil(U.nowMin() / passo) * passo);
    const seg = (a, b) => ({ a, b });
    const duros = [
      ...[...S.tasks.filter(x => OPEN(x.status) && x.dueDate === k), ...Tasks.previstas(k)].filter(x => x.id !== ignorar && x.dueTime).map(x => seg(U.toMin(x.dueTime), U.toMin(x.dueTime) + (Number(x.dur) || 30))),
      ...S.events.filter(e => e.date === k && e.time).map(e => seg(U.toMin(e.time), U.toMin(e.time) + 60)),
      ...GCal.ocupados(k).map(o => seg(U.toMin(o.start), U.toMin(o.end))),
      ...D.dayBlocks(k).filter(b => b.status !== 'cancelada' && (b.fixed || D.isBreak(b))).map(b => seg(U.toMin(b.start), U.toMin(b.end))),
    ];
    const rotina = D.dayBlocks(k).filter(b => b.status !== 'cancelada' && !b.fixed && !D.isBreak(b) && !D.blockDone(b));
    const bate = (lista, a, b) => lista.find(x => a < (x.b ?? U.toMin(x.end)) && b > (x.a ?? U.toMin(x.start)));
    const limpos = [], sobre = [];
    for (let m = ini; m + dur <= fim; m += passo) {
      if (bate(duros, m, m + dur)) continue;
      const r = bate(rotina, m, m + dur);
      (r ? sobre : limpos).push({ h: U.fromMin(m), sobre: r ? r.title : '' });
    }
    const porHora = (a, b) => a.h.localeCompare(b.h);
    if (prio === 'urgente') return [...limpos, ...sobre].sort(porHora).slice(0, max);
    if (prio === 'alta') { const o = limpos.slice(0, max); return [...o, ...sobre.slice(0, max - o.length)].sort(porHora); }
    if (prio === 'baixa') { const o = limpos.slice(-max), n = max - o.length; return [...(n ? sobre.slice(-n) : []), ...o].sort(porHora); }
    // Espalha as sugestões pelo dia (não só as primeiras da manhã)
    const espalha = (l, n) => l.length <= n ? l : n <= 1 ? l.slice(0, n) : Array.from({ length: n }, (_, i) => l[Math.round(i * (l.length - 1) / (n - 1))]);
    const out = espalha(limpos, max);
    return out.length >= max ? out : [...out, ...espalha(sobre, max - out.length)].sort((a, b) => a.h.localeCompare(b.h));
  },
  blockFields(b = {}, isNew) {
    const fields = [
      { name: 'title', label: 'Atividade', required: true, value: b.title },
      { name: 'start', label: 'Início', type: 'time', required: true, value: b.start, half: true },
      { name: 'end', label: 'Fim', type: 'time', required: true, value: b.end, half: true },
      { name: 'category', label: 'Categoria', type: 'select', options: H.catOptions(), value: b.category, half: true },
      { name: 'priority', label: 'Prioridade', type: 'select', options: H.prioOptions(), value: b.priority || 'media', half: true },
      { name: 'status', label: 'Status', type: 'select', options: H.statusOptions(), value: b.status || 'pendente', half: true },
      { name: 'fixed', label: 'Horário fixo (não é deslocado na reorganização)', type: 'checkbox', value: b.fixed, half: true },
      { name: 'notes', label: 'Observações', type: 'textarea', value: b.notes },
      { name: 'reflow', label: 'Se houver sobreposição, deslocar as atividades seguintes (mantém o intervalo e a ordem)', type: 'checkbox', value: true },
    ];
    if (!isNew && b.routineId) fields.push({ name: 'applyRoutine', label: 'Aplicar também à rotina padrão (dias futuros ainda não alterados)', type: 'checkbox', value: false });
    return fields;
  },
  validateTimes(v) { if (U.toMin(v.end) <= U.toMin(v.start)) return 'O horário de fim deve ser depois do início.'; },
  afterReflow(k, moved) {
    const over = D.overflowCount(k);
    if (over) UI.toast(`${U.plural(over, 'atividade')} ${over > 1 ? 'passaram' : 'passou'} do horário de saída. Considere movê-las para o próximo dia útil.`, 'warn');
    else if (moved) UI.toast(`${U.plural(moved, 'atividade deslocada', 'atividades deslocadas')}.`);
  },
  scheduleDialog(occ) {
    const t = U.today();
    let date = Agenda.day() >= t ? Agenda.day() : t;
    let start = U.fromMin(Math.ceil(U.nowMin() / 5) * 5);
    if (date !== t || U.toMin(start) < U.toMin(S.settings.workStart)) start = S.settings.workStart;
    if (date === t && U.toMin(start) >= U.toMin(S.settings.workEnd)) { date = D.nextWorkday(t); start = S.settings.workStart; }
    UI.form({
      title: 'Encaixar imprevisto na agenda',
      submitLabel: 'Encaixar',
      fields: [
        { type: 'html', html: `<div class="alert a-red">${U.icon('alert')} <strong>${U.esc(occ.title)}</strong></div>` },
        { name: 'date', label: 'Data', type: 'date', value: date, required: true, half: true },
        { name: 'start', label: 'Início', type: 'time', value: start, required: true, half: true },
        { name: 'duration', label: 'Duração (minutos)', type: 'number', value: 30, min: 5, step: 5, required: true, half: true },
        { name: 'mode', label: 'Como reorganizar o dia', type: 'radio', value: 'deslocar', options: [['deslocar', 'Deslocar as atividades seguintes (mantém a ordem e o intervalo)'], ['encaixar', 'Apenas encaixar (as demais ficam como estão; pode gerar conflito)']] },
      ],
      validate: v => (!v.duration || v.duration < 5) ? 'Informe uma duração de pelo menos 5 minutos.' : null,
      onSubmit(v) {
        if (occ.scheduled) { const old = S.days[occ.scheduled.date]; if (old) S.days[occ.scheduled.date] = old.filter(b => b.id !== occ.scheduled.blockId); }
        const day = D.ensureDay(v.date);
        const b = { id: U.uid(), start: v.start, end: U.fromMin(U.toMin(v.start) + v.duration), title: 'Imprevisto: ' + occ.title, category: 'imprevistos', priority: occ.priority, status: 'pendente', notes: occ.description || '', fixed: false, occurrenceId: occ.id, demo: occ.demo || undefined };
        day.push(b);
        occ.scheduled = { date: v.date, blockId: b.id };
        const r = v.mode === 'deslocar' ? Capture.empurrar(v.date, U.toMin(b.start), U.toMin(b.end), b.id) : null;
        commit();
        UI.toast(`Encaixado em ${U.fmtShort(v.date)} às ${v.start}.${r ? ' ' + r.texto : ''}`, 'ok', { label: 'Ver agenda', onClick: () => Agenda.abrir(v.date) });
      },
    });
  },
  moveDialog(k, b) {
    UI.form({
      title: 'Mover atividade para outra data',
      submitLabel: 'Mover',
      fields: [
        { type: 'html', html: `<p><strong>${U.esc(b.title)}</strong> · ${b.start}–${b.end}</p>` },
        { name: 'date', label: 'Nova data', type: 'date', value: D.nextWorkday(k), required: true, half: true },
        { name: 'start', label: 'Novo início', type: 'time', value: b.start, required: true, half: true },
        { name: 'reflow', label: 'Deslocar as atividades seguintes no dia de destino, se houver sobreposição', type: 'checkbox', value: false },
      ],
      validate: v => v.date === k ? 'Escolha uma data diferente (para mudar só o horário, use Editar).' : null,
      onSubmit(v) {
        const nb = D.moveBlock(k, b.id, v.date, v.start);
        let moved = 0;
        if (nb && v.reflow) moved = D.reflow(v.date, nb.id);
        commit();
        Agenda.afterReflow(v.date, moved);
        UI.toast(`Atividade movida para ${U.fmtShort(v.date)}.`);
      },
    });
  },
};

Object.assign(Actions, {
  agStatus({ id, s }) {
    const k = Agenda.day(); const b = D.findBlock(k, id); if (!b) return;
    b.status = s;
    if (s === 'andamento') D.ensureDay(k).forEach(x => { if (x !== b && x.status === 'andamento' && !D.isBreak(x)) x.status = 'pendente'; });
    commit();
  },
  agNew(d = {}) {
    const k = Agenda.day();
    const bl = D.dayBlocks(k);
    const start = k === U.today() ? U.fromMin(Math.ceil(U.nowMin() / 15) * 15) : S.settings.workStart;
    UI.form({
      title: `Nova atividade — ${U.fmtDate(k)}`,
      fields: Agenda.blockFields({ title: d.title || '', start, end: U.fromMin(U.toMin(start) + 30), category: 'administrativo' }, true),
      validate: Agenda.validateTimes,
      onSubmit(v) {
        const b = { id: U.uid(), title: v.title, start: v.start, end: v.end, category: v.category, priority: v.priority, status: v.status, fixed: v.fixed, notes: v.notes };
        D.ensureDay(k).push(b);
        const moved = v.reflow && bl.length ? D.reflow(k, b.id) : 0;
        commit(); Agenda.afterReflow(k, moved);
        UI.toast('Atividade adicionada.');
      },
    });
  },
  agEdit({ id }) {
    const k = Agenda.day();
    const cur = D.dayBlocks(k).find(b => b.id === id); if (!cur) return;
    UI.form({
      title: 'Editar atividade',
      fields: Agenda.blockFields(cur, false),
      validate: Agenda.validateTimes,
      extra: [{ label: `${U.icon('trash', 15)} Excluir`, cls: 'ghost danger-text', onClick: (_, m) => { m.close(); Actions.agDelete({ id }); } }],
      onSubmit(v) {
        const b = D.findBlock(k, id);
        const timeChanged = v.start !== b.start || v.end !== b.end;
        Object.assign(b, { title: v.title, start: v.start, end: v.end, category: v.category, priority: v.priority, status: v.status, fixed: v.fixed, notes: v.notes });
        if (v.applyRoutine && b.routineId) {
          const r = S.routine.find(x => x.id === b.routineId);
          if (r) Object.assign(r, { title: v.title, start: v.start, end: v.end, category: v.category, priority: v.priority, fixed: v.fixed, notes: v.notes });
        }
        const moved = timeChanged && v.reflow ? D.reflow(k, b.id) : 0;
        if (b.occurrenceId && v.status === 'concluida') { const o = S.occurrences.find(x => x.id === b.occurrenceId); if (o && OPEN(o.status)) UI.toast('Lembre-se de atualizar o status do imprevisto, se ele foi resolvido.', 'warn'); }
        commit(); Agenda.afterReflow(k, moved);
      },
    });
  },
  agDelete({ id }) {
    const k = Agenda.day();
    const b = D.dayBlocks(k).find(x => x.id === id); if (!b) return;
    UI.confirm(`Excluir a atividade <strong>${U.esc(b.title)}</strong> deste dia?${b.routineId ? '<br><small class="muted">Ela continua na rotina padrão dos outros dias.</small>' : ''}`, () => {
      const arr = D.ensureDay(k); const i = arr.findIndex(x => x.id === id);
      const [removed] = arr.splice(i, 1);
      if (removed.occurrenceId) { const o = S.occurrences.find(x => x.id === removed.occurrenceId); if (o) o.scheduled = null; }
      commit();
      UI.toast('Atividade excluída.', 'ok', { label: 'Desfazer exclusão', feito: `Desfeito: “${b.title}” voltou para o dia.`, onClick: () => { D.ensureDay(k).push(removed); if (removed.occurrenceId) { const o = S.occurrences.find(x => x.id === removed.occurrenceId); if (o) o.scheduled = { date: k, blockId: removed.id }; } commit(); } });
    }, { danger: true, okLabel: 'Excluir' });
  },
  agMore({ id }) {
    const k = Agenda.day();
    const b = D.dayBlocks(k).find(x => x.id === id); if (!b) return;
    const delay = min => () => {
      const x = D.findBlock(k, id);
      const s = U.toMin(x.start) + min, e = U.toMin(x.end) + min;
      if (e > 1439) { UI.toast('Não é possível adiar além do fim do dia.', 'error'); return; }
      x.start = U.fromMin(s); x.end = U.fromMin(e);
      const moved = D.reflow(k, id); commit(); Agenda.afterReflow(k, moved);
    };
    UI.sheet(b.title, [
      { label: 'Editar', icon: 'edit', onClick: () => Actions.agEdit({ id }) },
      b.status === 'andamento' ? { label: 'Marcar como pendente', icon: 'undo', onClick: () => Actions.agStatus({ id, s: 'pendente' }) }
        : { label: 'Começar agora', hint: 'Marca como em andamento', icon: 'play', onClick: () => Actions.agStatus({ id, s: 'andamento' }) },
      { label: 'Cancelar atividade', icon: 'x', onClick: () => Actions.agStatus({ id, s: 'cancelada' }) },
      { sep: true },
      { label: 'Adiar 15 minutos', hint: 'Desloca as seguintes, preservando o intervalo', icon: 'clock', onClick: delay(15) },
      { label: 'Adiar 30 minutos', hint: 'Desloca as seguintes, preservando o intervalo', icon: 'clock', onClick: delay(30) },
      { label: 'Mover para o próximo dia útil', hint: U.fmtLong(D.nextWorkday(k)), icon: 'arrow', onClick: () => { D.moveBlock(k, id, D.nextWorkday(k)); commit(); UI.toast('Atividade movida para o próximo dia útil.'); } },
      { label: 'Mover para outra data…', icon: 'calendar', onClick: () => Agenda.moveDialog(k, b) },
      { label: 'Duplicar', icon: 'plus', onClick: () => { const arr = D.ensureDay(k); const x = arr.find(y => y.id === id); arr.push({ ...x, id: U.uid(), routineId: null, occurrenceId: null, status: 'pendente' }); commit(); } },
      { sep: true },
      { label: 'Excluir', icon: 'trash', danger: true, onClick: () => Actions.agDelete({ id }) },
    ]);
  },
  agMenu() {
    const k = Agenda.day();
    const late = D.dayBlocks(k).filter(b => D.blockLate(b, k));
    UI.sheet('Reorganizar o dia', [
      { label: 'Reorganizar meu dia', hint: 'Refaz os horários do que falta, em sequência (com prévia)', icon: 'timeline', onClick: () => Replan.open(k) },
      { label: `Mover atrasadas para o próximo dia útil (${late.length})`, hint: 'Mantém o horário original no novo dia', icon: 'arrow', onClick: () => { if (!late.length) return UI.toast('Não há atividades atrasadas.', 'warn'); const to = D.nextWorkday(k); late.forEach(b => D.moveBlock(k, b.id, to)); commit(); UI.toast(`${U.plural(late.length, 'atividade movida', 'atividades movidas')} para ${U.fmtShort(to)}.`); } },
      { label: 'Encaixar um imprevisto', icon: 'alert', onClick: () => Actions.agImprevisto() },
      { sep: true },
      { label: 'Restaurar rotina padrão neste dia', hint: 'Descarta as alterações feitas neste dia', icon: 'undo', danger: true, onClick: () => UI.confirm('Restaurar a rotina padrão? As alterações e status deste dia serão perdidos.', () => { delete S.days[k]; S.occurrences.forEach(o => { if (o.scheduled && o.scheduled.date === k) o.scheduled = null; }); commit(); }, { danger: true, okLabel: 'Restaurar' }) },
      { label: 'Limpar todas as atividades do dia', icon: 'trash', danger: true, onClick: () => UI.confirm('Remover todas as atividades deste dia?', () => { S.days[k] = []; S.occurrences.forEach(o => { if (o.scheduled && o.scheduled.date === k) o.scheduled = null; }); commit(); }, { danger: true, okLabel: 'Limpar' }) },
    ]);
  },
  agImprevisto() { Occ.form(null, { scheduleAfter: true }); },
  /* Intervalo flexível: marca o almoço agora (ou no horário escolhido) e empurra o que vem depois */
  agBreak() {
    const k = Agenda.day(), t = U.today();
    const start = k === t ? U.fromMin(Math.round(U.nowMin() / 5) * 5) : S.settings.breakStart || '12:00';
    UI.form({
      title: 'Intervalo',
      submitLabel: 'Marcar intervalo',
      fields: [
        { name: 'start', label: 'Início', type: 'time', value: start, required: true, half: true },
        { name: 'dur', label: 'Duração', type: 'select', options: [[30, '30 min'], [45, '45 min'], [60, '1 hora'], [90, '1h30'], [120, '2 horas']], value: S.settings.breakDur || 60, half: true },
        { name: 'reflow', label: 'Empurrar as atividades seguintes para depois do intervalo', type: 'checkbox', value: true },
      ],
      onSubmit(v) {
        const s = U.toMin(v.start), end = U.fromMin(s + Number(v.dur));
        const day = D.ensureDay(k);
        const b = { id: U.uid(), title: 'Intervalo', start: v.start, end, category: 'intervalo', priority: 'baixa', status: 'pendente', notes: '', fixed: true };
        day.push(b);
        // Atividade em andamento que atravessa o intervalo é encurtada até o início dele
        const moved = v.reflow ? D.reflow(k, b.id) : 0;
        commit();
        UI.toast(`Intervalo das ${v.start} às ${end}.${moved ? ` ${U.plural(moved, 'atividade deslocada', 'atividades deslocadas')}.` : ''}`);
        if (moved) Agenda.afterReflow(k, 0);
      },
    });
  },
});
