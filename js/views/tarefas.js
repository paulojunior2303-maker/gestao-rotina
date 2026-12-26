'use strict';
/* Tarefas: organizar o que não é de hoje. Lista (Caixa de entrada, próximos dias, busca) | Mês (planejar os dias).
   O que é de hoje, está atrasado ou em execução fica só na tela Hoje; a busca encontra tudo. */
Views.tarefas = {
  title: 'Tarefas', icon: 'tasks', nav: 'Tarefas',
  aba() { return App.ui.tkAba === 'mes' ? 'mes' : 'lista'; },
  /* "+": na Lista, sem dia escolhido; no Mês, o dia tocado no calendário */
  fab() { return { act: 'quickAdd', label: 'Adicionar', data: this.aba() === 'mes' ? { k: Cal.st().sel } : {} }; },
  render() {
    const aba = this.aba();
    const tab = (v, l) => `<button class="in-tab ${aba === v ? 'active' : ''}" id="tk-tab-${v}" role="tab" aria-selected="${aba === v}" aria-controls="tk-painel" data-act="tkAba" data-v="${v}">${l}</button>`;
    const q = (App.ui.taskF || {}).q || '';
    return `<div class="tk-topo"><div class="in-tabs" role="tablist" aria-label="Organizar">${tab('lista', 'Lista')}${tab('mes', 'Mês')}</div>
        <input type="search" placeholder="Buscar" value="${U.esc(aba === 'lista' ? q : '')}" data-input="tkSearch" aria-label="Buscar em todas as tarefas"></div>
      <div class="in-painel" id="tk-painel" role="tabpanel" aria-labelledby="tk-tab-${aba}">${aba === 'mes' ? `${GCal.aviso()}<section class="card cal-card cal-home">${Cal.render()}${Cal.day()}</section>` : this.lista()}</div>`;
  },
  lista() {
    const f = App.ui.taskF = App.ui.taskF || { q: '', status: 'abertas', priority: '', category: '', period: '', from: '', to: '' };
    const t = U.today(), all = S.tasks;
    const feitaHoje = x => x.status === 'concluida' && x.completedAt && U.key(new Date(x.completedAt)) === t;
    const n = s => all.filter(x => x.status === s).length;
    const counts = { abertas: all.filter(x => OPEN(x.status) && !Tasks.deHoje(x)).length, concluida: n('concluida') - all.filter(feitaHoje).length, arquivada: n('arquivada'), cancelada: n('cancelada') };
    const tudo = !!(f.q || f.from || f.to);   // procurou por nome ou por data: vale qualquer tarefa, também as de hoje
    let list = all.filter(x => {
      if (f.status === 'abertas' ? !(OPEN(x.status) || f.q) : x.status !== f.status) return false;
      if (!tudo && (Tasks.deHoje(x) || feitaHoje(x))) return false;
      if (f.priority && x.priority !== f.priority) return false;
      if (f.category && x.category !== f.category) return false;
      if (f.q) { const q = f.q.toLowerCase(); if (![x.title, x.description, x.notes, x.responsible].some(s => (s || '').toLowerCase().includes(q))) return false; }
      if (f.period === 'proximos' && !(x.dueDate > t && x.dueDate <= U.addDays(t, 7))) return false;
      if (f.period === 'semprazo' && x.dueDate) return false;
      if (f.from && !(x.dueDate && x.dueDate >= f.from)) return false;
      if (f.to && !(x.dueDate && x.dueDate <= f.to)) return false;
      return true;
    });
    // Prioridade (pedido do usuário: as importantes não podem se perder no meio das simples).
    // Visão "Por dia" (grupos por quando, importantes primeiro em cada grupo) ou "Por prioridade" (Urgente · Alta · Média · Baixa).
    if (!App.ui.tkVisao) { try { App.ui.tkVisao = localStorage.getItem('ff-tk-visao'); } catch (e) { /* sem LocalStorage (link do claude.ai) */ } }
    const porPrio = (App.ui.tkVisao = App.ui.tkVisao || 'dia') === 'prio';
    const P = x => PRIORITY_RANK[x.priority] ?? 2;
    list.sort((a, b) => (OPEN(b.status) - OPEN(a.status)) || P(a) - P(b) || (D.taskLate(b) - D.taskLate(a)) || (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || (a.dueTime || '99').localeCompare(b.dueTime || '99') || (b.createdAt || '').localeCompare(a.createdAt || ''));

    const stat = (k, l, cls = '') => `<button class="stat-chip ${cls} ${f.status === k ? 'active' : ''}" aria-pressed="${f.status === k}" data-act="tkStatusF" data-v="${k}"><strong>${counts[k]}</strong><span>${l}</span></button>`;
    const filtersOn = f.priority || f.category || f.period || f.from || f.to || f.q;
    const nFiltros = [f.priority, f.category, f.period, f.from || f.to].filter(Boolean).length;

    // Sugestão 1 (lista de papel): linha sem cartão, círculo para concluir, agrupada por quando
    const tm = U.addDays(t, 1), d7 = U.addDays(t, 7);
    const row = x => !x.dueDate && !porPrio && OPEN(x.status) && !Tasks.deHoje(x) && !Tasks.pausada(x) ? Tasks.linhaCaixa(x, App.ui.cxSel) : Tasks.linha(x, { porPrio });
    const fechadas = x => x.status === 'concluida' ? 'feitas' : x.status === 'arquivada' ? 'arquivadas' : 'canceladas';
    const grupoDe = x => !OPEN(x.status) ? fechadas(x) : Tasks.deHoje(x) ? 'dehoje' : !x.dueDate ? 'semdata' : x.dueDate === tm ? 'amanha' : x.dueDate <= d7 ? 'semana' : 'depois';
    const grupoP = x => !OPEN(x.status) ? fechadas(x) : 'pr-' + (PRIORITY_RANK[x.priority] === undefined ? 'media' : x.priority);
    const NOMES = { 'pr-urgente': 'Urgente', 'pr-alta': 'Alta', 'pr-media': 'Média', 'pr-baixa': 'Baixa', dehoje: 'Em Hoje', amanha: 'Amanhã', semana: 'Próximos 7 dias', depois: 'Mais adiante', semdata: 'Caixa de entrada', arquivadas: 'Arquivadas', feitas: 'Concluídas', canceladas: 'Canceladas' };
    // Na visão por dia, as de prioridade baixa ficam recolhidas ("+ 3 tarefas de prioridade baixa") quando o grupo tem outras mais importantes
    const RECOLHE = ['amanha', 'semana', 'depois', 'semdata'];
    // Repetidas: as próximas ocorrências também aparecem na lista padrão. Só mostradas, nunca gravadas; uma linha por tarefa em cada grupo
    const prev = { amanha: [], semana: [] };
    if (f.status === 'abertas' && !porPrio && !tudo && f.period !== 'semprazo') all.filter(x => x.repeat && (!f.priority || x.priority === f.priority) && (!f.category || x.category === f.category))
      .sort((a, b) => (a.dueTime || '99').localeCompare(b.dueTime || '99')).forEach(x => {
        if (Tasks.prevista(x, tm)) prev.amanha.push(Tasks.linhaPrevista(x, tm));
        const ks = U.daysInRange(U.addDays(t, 2), d7).filter(k => Tasks.prevista(x, k)); if (ks.length) prev.semana.push(Tasks.linhaPrevista(x, ks));
      });
    const sel = this.escolha(list.filter(x => grupoDe(x) === 'semdata'));
    const nPrev = prev.amanha.length + prev.semana.length;
    const grupos = (ks, l, semNome) => ks.map(k => {
      const it = l.filter(x => (porPrio ? grupoP : grupoDe)(x) === k), pv = prev[k] || []; if (!it.length && !pv.length) return '';
      const head = semNome ? (k === 'semdata' ? sel : '') : k === 'semdata' ? `<div class="tk-grp g-semdata">${NOMES[k]}<span>${it.length}</span></div>${sel}` : `<div class="tk-grp g-${k}">${NOMES[k]}<span>${[it.length || '', pv.length ? U.plural(pv.length, 'prevista') : ''].filter(Boolean).join(' + ')}</span></div>`;
      const simples = x => x.priority === 'baixa' && !Tasks.pausada(x);   // a pausada nunca fica escondida: precisa do Retomar à vista
      const imp = it.filter(x => !simples(x)), baixas = it.filter(simples);
      if (porPrio || (k === 'semdata' && App.ui.cxSel) || !RECOLHE.includes(k) || !imp.length || !baixas.length) return head + it.map(row).join('') + pv.join('');
      const aberto = (App.ui.tkSimples || {})[k];
      return head + imp.map(row).join('') + `<button class="tk-simples" data-act="tkSimples" data-g="${k}" aria-expanded="${!!aberto}">${aberto ? 'Esconder as de prioridade baixa' : `+ ${U.plural(baixas.length, 'tarefa', 'tarefas')} de prioridade baixa`}</button>` + (aberto ? baixas.map(row).join('') : '') + pv.join('');
    }).join('');
    const FIM = ['feitas', 'arquivadas', 'canceladas'];
    const ORDEM = porPrio ? ['pr-urgente', 'pr-alta', 'pr-media', 'pr-baixa', ...FIM] : ['dehoje', 'semdata', 'amanha', 'semana', 'depois', ...FIM];
    // No computador, três colunas: Caixa de entrada · Próximos dias · Mais adiante
    const pc = window.matchMedia && matchMedia('(min-width: 901px)').matches;
    const colunas = pc && !porPrio && f.status === 'abertas' && !tudo && (list.length || nPrev);
    const col = (titulo, sub, ks, add) => { const n = list.filter(x => ks.includes(grupoDe(x))).length + ks.reduce((s, k) => s + (prev[k] || []).length, 0); return `<section class="tk-col"><header><b>${titulo}</b><span>${sub}</span></header>${n ? grupos(ks, list, ks.length < 2) : '<p class="tk-col-vazio">Nada por aqui.</p>'}${add === undefined ? '' : `<button class="tk-add" data-act="quickAdd" data-k="${add}">+ Adicionar</button>`}</section>`; };
    const nome = ((S.settings.usuario || '').trim().split(' ')[0]) || '';
    // Sugestão 6: tela vazia com a voz do app
    const vazio = !all.length || (f.status === 'abertas' && !filtersOn && !list.length)
      ? H.vazio('Nada para organizar.', nome ? `Pode respirar, ${U.esc(nome)}.` : 'Calma, Pae.', all.length ? 'Tudo já tem dia. O que for de hoje aparece na tela Hoje.' : 'Sua lista começa aqui. Anote o que precisa fazer e o app lembra por você.',
        [['plus', 'Toque no + e escreva em poucas palavras'], ['mic', 'Ou grave um áudio: o app anota sozinho']], counts.concluida ? `${U.plural(counts.concluida, 'tarefa concluída', 'tarefas concluídas')} até ontem` : '')
      : H.empty('Nenhuma tarefa com esses filtros.');
    // O número da aba conta o que está nesta lista. O que fica de fora é dito numa linha só, sem botão (a aba Hoje já está na barra)
    const nHoje = tudo ? 0 : f.status === 'concluida' ? all.filter(feitaHoje).length : f.status === 'abertas' ? all.filter(Tasks.deHoje).length : 0;
    const fora = [nHoje ? (f.status === 'concluida' ? U.plural(nHoje, 'concluída hoje', 'concluídas hoje') : `${nHoje} de hoje, ${nHoje > 1 ? 'atrasadas' : 'atrasada'} ou em execução`) + ' (na aba Hoje)' : '',
      nPrev ? `${U.plural(nPrev, 'prevista', 'previstas')} (${nPrev > 1 ? 'repetições que ainda vão' : 'repetição que ainda vai'} chegar)` : ''].filter(Boolean);
    const conta = fora.length ? `<p class="muted small tk-conta">Fora da conta: ${fora.join(' e ')}.</p>` : '';
    const semana = f.period === 'semana' && f.status === 'abertas' && !tudo;

    const PER = Object.fromEntries(Tasks.PERIODOS), valendo = [f.category && (H.catOptions().find(o => o[0] === f.category) || [])[1], f.priority && D.prio(f.priority).label, PER[f.period], f.from && `de ${U.fmtShort(f.from)}`, f.to && `até ${U.fmtShort(f.to)}`, porPrio && 'por prioridade'].filter(Boolean);

    return `
    <div class="tk-fila">
      <div class="stat-chips tk-abas" role="tablist">${stat('abertas', 'Abertas')}${stat('concluida', 'Concluídas', 'c-green')}${stat('arquivada', 'Arquivadas')}${counts.cancelada || f.status === 'cancelada' ? stat('cancelada', 'Canceladas') : ''}</div>
      <button class="icon-btn tk-fbtn ${nFiltros || porPrio ? 'on' : ''}" data-act="tkFiltros" aria-label="Filtros e ordem${nFiltros ? `: ${U.plural(nFiltros, 'ligado')}` : ''}">${U.icon('filter', 18)}${nFiltros ? `<b class="tk-fn">${nFiltros}</b>` : ''}</button>
    </div>
    ${valendo.length ? `<p class="muted small tk-valendo">Mostrando: ${U.esc(valendo.join(', '))}. <button class="link" data-act="tkClear">Voltar ao normal</button></p>` : ''}
    ${semana ? this.ateDomingo(f, row) : `${filtersOn ? `<p class="muted small">${U.plural(list.length, 'tarefa encontrada', 'tarefas encontradas')}${nPrev ? ` e ${U.plural(nPrev, 'repetida prevista', 'repetidas previstas')}` : ''}</p>` : ''}
    ${colunas ? `<div class="tk-cols">${col('Caixa de entrada', 'sem data', ['semdata'], '')}${col('Próximos dias', 'até ' + U.fmtShort(d7), ['amanha', 'semana'], tm)}${col('Mais adiante', 'depois de ' + U.fmtShort(d7), ['depois'])}</div>`
      : `<div class="task-list">${list.length || nPrev ? grupos(ORDEM, list) : vazio}</div>`}${conta}`}`;
  },
  /* Caixa de entrada, embaixo do título: escolher várias (ou todas) e dar o dia de uma vez. Uma por vez, é só deslizar */
  escolha(l) {
    const s = App.ui.cxSel; if (!l.length) { App.ui.cxSel = null; return ''; }
    if (!s) return `<div class="cx-dica"><span>Deslize: direita é hoje, esquerda é amanhã.</span><button class="btn sm ghost" data-act="cxModo">Escolher várias</button></div>`;
    const ids = l.map(x => x.id), n = ids.filter(i => s.has(i)).length, seg = Tasks.semanaQueVem();
    const bt = (v, rot) => `<button data-act="cxAplicar" data-v="${v}" ${n ? '' : 'disabled'}>${rot}</button>`;
    return `<div class="cx-barra" role="group" aria-label="Escolhidas"><div><strong aria-live="polite">${n ? U.plural(n, 'escolhida') : 'Toque nas tarefas'}</strong><button class="btn sm ghost" data-act="cxTodas">${n === ids.length ? 'Nenhuma' : `Todas (${ids.length})`}</button><button class="btn sm ghost" data-act="cxModo">Cancelar</button></div>
      <div class="tk-tri">${bt('hoje', 'Hoje')}${bt('amanha', 'Amanhã')}${bt('semana', `Seg ${U.fmtShort(seg)}`)}${bt('arq', 'Arquivar')}</div></div>`;
  },
  /* "Até domingo" (número do topo de Hoje): dia por dia, com as repetições que ainda vão chegar. As de hoje entram na conta numa linha só */
  ateDomingo(f, row) {
    const t = U.today(), r = Tasks.ateDomingo(), serve = x => (!f.priority || x.priority === f.priority) && (!f.category || x.category === f.category);
    const dias = U.daysInRange(U.addDays(t, 1), r.fim).map(k => {
      const l = [...r.itens.filter(x => x.dueDate === k && serve(x)).map(x => [x, row(x)]), ...r.previstas.filter(p => p.k === k && serve(p.x)).map(p => [p.x, Tasks.linhaPrevista(p.x, k)])].sort(([a], [b]) => (a.dueTime || '99').localeCompare(b.dueTime || '99'));
      return l.length ? `<div class="tk-grp g-dia">${Capture.dia(k)}<span>${l.length}</span></div>${l.map(i => i[1]).join('')}` : '';
    }).join('');
    return `<p class="muted small">De hoje até ${Capture.dia(r.fim)}: ${U.plural(r.total, 'tarefa', 'tarefas')}, contando as que se repetem.</p>
      ${r.hoje ? `<p class="muted small tk-conta">${U.plural(r.hoje, 'é de hoje e está', 'são de hoje e estão')} na aba Hoje.</p>` : ''}
      <div class="task-list">${dias || H.empty('Nada marcado de amanhã até domingo.')}</div>`;
  },
};

const Tasks = {
  /* É da tela Hoje? Aberta e de hoje, atrasada ou em execução. O resto é de Tarefas: nenhuma aparece nas duas */
  deHoje(x) { return OPEN(x.status) && (x.status === 'andamento' || !!x.dueDate && x.dueDate <= U.today()); },
  /* De hoje até domingo: tarefas abertas com dia mais as ocorrências previstas das que se repetem (a de domingo também conta) */
  ateDomingo() {
    const t = U.today(), fim = Cal.ateDomingo(t), ab = S.tasks.filter(x => OPEN(x.status) && x.dueDate >= t && x.dueDate <= fim);
    const previstas = U.daysInRange(U.addDays(t, 1), fim).flatMap(k => this.previstas(k).map(x => ({ x, k })));
    const hoje = ab.filter(x => x.dueDate === t).length;
    return { fim, hoje, itens: ab.filter(x => x.dueDate > t), previstas, total: ab.length + previstas.length };
  },
  /* ks: um dia (escrito no título do grupo) ou vários dias da semana, juntos numa linha só para não repetir a mesma tarefa */
  linhaPrevista(x, ks) {
    const l = [].concat(ks), dias = l.map(k => U.WD_SHORT[U.weekday(k)].toLowerCase());
    const quando = !Array.isArray(ks) ? 'prevista' : l.length === 1 ? `prevista ${dias[0]} ${U.fmtShort(l[0])}` : `prevista ${dias.slice(0, -1).join(', ')} e ${dias[dias.length - 1]}`;
    return `<div class="task prevista"><span class="hj-ic">${U.icon('repeat', 15)}</span><div class="tk-body" role="button" tabindex="0" data-act="tkPrevista" data-id="${x.id}" data-k="${l[0]}" data-n="${l.length}"><div class="tk-title">${U.esc(x.title)}${H.demo(x)}</div><div class="tk-meta">${[x.dueTime ? x.dueTime + (Cal.fimTarefa(x) ? ' – ' + Cal.fimTarefa(x) : '') : '', quando, x.responsible ? U.esc(x.responsible) : '', this.selo(x)].filter(Boolean).join(' · ')}</div></div></div>`;
  },
  /* Uma linha da lista (telas Tarefas e Hoje): círculo, título, situação, ▶ e ⋯ */
  linha(x, { porPrio = false, hoje = false, tag = '', cls = '', foco = false } = {}) {
    const t = U.today(), tm = U.addDays(t, 1);
    const dl = D.deadline(x.dueDate, x.dueTime, !OPEN(x.status));
    const quando = !x.dueDate ? (porPrio ? 'sem data' : '') : x.dueDate === t ? (porPrio ? 'hoje' : '') : x.dueDate === tm ? (porPrio ? 'amanhã' : '') : x.dueDate === U.addDays(t, -1) ? 'ontem' : `${U.WD_SHORT[U.weekday(x.dueDate)].toLowerCase()} ${U.fmtShort(x.dueDate)}`;
    const hora = x.dueTime ? x.dueTime + (Cal.fimTarefa(x) ? ' – ' + Cal.fimTarefa(x) : '') : '';
    const late = OPEN(x.status) && D.taskLate(x);
    const prio = !porPrio && OPEN(x.status) && (x.priority === 'alta' || x.priority === 'urgente') ? `<span class="tk-prio p-${x.priority}">${D.prio(x.priority).label.toLowerCase()}</span>` : '';
    const meta = [foco ? `<span class="tk-em-foco">${U.icon('target', 13)} foco</span>` : '', prio, Tasks.grande(x) ? '<span class="tk-grande">tarefa grande</span>' : '', late ? `<span class="dl-late">${x.dueDate === t ? 'venceu hoje' : x.dueDate === U.addDays(t, -1) ? 'era ontem' : 'era ' + U.WD_SHORT[U.weekday(x.dueDate)].toLowerCase() + ' ' + U.fmtShort(x.dueDate)}${x.dueTime ? ', ' + x.dueTime : ''}</span>` : [quando, hoje && x.dueDate === t ? '' : hora].filter(Boolean).join(', '),
      hoje && Tasks.rapida(x) ? `<span class="tk-rapida">rápida, ${x.dur} min</span>` : '',
      Tasks.estado(x), x.status === 'cancelada' ? 'cancelada' : x.status === 'arquivada' ? 'arquivada' : '',
      x.responsible ? U.esc(x.responsible) : '', Tasks.selo(x)].filter(Boolean).join(' · ');
    return `<div class="task ${x.status} p-${x.priority || 'media'} ${dl ? 'dl-row-' + dl.level : ''} ${cls}">
      ${Tasks.botao(x, late)}
      <div class="tk-body" data-act="tkEdit" data-id="${x.id}">
        ${tag ? `<div class="hj-tag">${tag}</div>` : ''}<div class="tk-title">${U.esc(x.title)}${H.demo(x)}</div>
        ${meta ? `<div class="tk-meta">${meta}</div>` : ''}
        ${x.description ? `<div class="tk-desc">${U.esc(x.description)}</div>` : ''}
      </div>
      ${Tasks.iniciar(x)}
      <button class="icon-btn tk-mais" data-act="tkMore" data-id="${x.id}" title="Mais opções" aria-label="Mais opções">${U.icon('more', 16)}</button>
    </div>`;
  },
  /* Caixa de entrada: uma linha por item. Deslizar para a direita põe em hoje; para a esquerda, em amanhã. sel (Set) = escolhendo várias */
  linhaCaixa(x, sel) {
    const on = !!sel && sel.has(x.id), nome = U.esc(x.title), im = x.priority === 'alta' || x.priority === 'urgente';
    const fim = [im ? `<span class="tk-prio p-${x.priority}">${D.prio(x.priority).label.toLowerCase()}</span>` : '', x.repeat ? U.icon('repeat', 13) : '', this.idade(x, true)].filter(Boolean).join(' ');
    return sel ? `<button class="task pendente cx p-${x.priority || 'media'} ${on ? 'on' : ''}" data-act="cxMarca" data-id="${x.id}" role="checkbox" aria-checked="${on}"><span class="cx-q">${on ? U.icon('check', 14) : ''}</span><span class="tk-title">${nome}</span>${fim}</button>`
      : `<div class="task pendente cx p-${x.priority || 'media'}" data-dz="tkTriar" data-id="${x.id}" data-dir="hoje" data-esq="amanha">${this.botao(x)}<div class="tk-body" data-act="tkEdit" data-id="${x.id}"><div class="tk-title">${nome}${H.demo(x)}</div></div>${fim}<button class="icon-btn tk-mais" data-act="tkMore" data-id="${x.id}" aria-label="Mais opções: ${nome}">${U.icon('more', 16)}</button></div>`;
  },
  /* Deslizar uma linha [data-dz]: chama a ação com v = data-dir (direita) ou data-esq (esquerda). Passou de 90 px, vale ao soltar */
  DZ: { hoje: 'Hoje', amanha: 'Amanhã' },
  deslizar() {
    let d = null, acabou = 0;
    document.addEventListener('pointerdown', e => {
      const el = e.button ? null : e.target.closest && e.target.closest('[data-dz]');
      d = el ? { el, x: e.clientX, y: e.clientY, id: e.pointerId, v: '' } : null;
    });
    document.addEventListener('pointermove', e => {
      if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.on) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { d = null; return; }   // está rolando a tela
        if (Math.abs(dx) < 12) return;
        d.on = true; d.el.classList.add('dz'); d.el.insertAdjacentHTML('beforeend', '<i class="dz-rot" aria-hidden="true"></i>');
        try { d.el.setPointerCapture(d.id); } catch (err) { /* o dedo já saiu */ }
      }
      const v = dx > 0 ? d.el.dataset.dir : d.el.dataset.esq, r = d.el.querySelector('.dz-rot');
      d.v = v && Math.abs(dx) >= 90 ? v : '';
      d.el.style.transform = `translateX(${v ? Math.max(-150, Math.min(150, dx)) : 0}px)`;
      r.textContent = v ? Tasks.DZ[v] : ''; r.className = `dz-rot ${dx > 0 ? 'dir' : 'esq'} ${d.v ? 'vale' : ''}`;
    });
    const fim = e => {
      if (!d || e.pointerId !== d.id) return;
      const { el, on, v } = d; d = null; if (!on) return;
      acabou = Date.now(); el.classList.remove('dz'); el.style.transform = ''; el.querySelector('.dz-rot').remove();
      if (v && e.type === 'pointerup') Actions[el.dataset.dz]({ id: el.dataset.id, v });
    };
    document.addEventListener('pointerup', fim); document.addEventListener('pointercancel', fim);
    document.addEventListener('click', e => { if (Date.now() - acabou < 300) { e.stopPropagation(); e.preventDefault(); } }, true);   // soltar não é tocar
  },
  PERIODOS: [['semana', 'De hoje até domingo'], ['proximos', 'Próximos 7 dias'], ['semprazo', 'Sem data']],
  /* Filtros e ordem numa folha só. Vale na hora; fechar a folha não desliga nada */
  filtros() {
    const f = App.ui.taskF, mais = !!(f.period || f.from || f.to);
    const sel = (name, opts, label, todas) => `<label class="field"><span class="lbl">${label}</span><select data-change="tkFilter" data-k="${name}"><option value="">${todas}</option>${UI.opts(opts, f[name])}</select></label>`;
    const m = UI.modal({
      title: 'Filtros e ordem',
      body: `<div class="tk-filtros">
        <span class="lbl">Ordem</span><div class="tk-visao" role="group" aria-label="Ordem">${[['dia', 'calendar', 'Por dia'], ['prio', 'flag', 'Por prioridade']].map(([v, ic, l]) => `<button type="button" class="${App.ui.tkVisao === v ? 'on' : ''}" data-act="tkVisao" data-v="${v}" aria-pressed="${App.ui.tkVisao === v}">${U.icon(ic, 14)} ${l}</button>`).join('')}</div>
        ${sel('category', H.catOptions(), 'Categoria', 'Todas')}${sel('priority', H.prioOptions(), 'Prioridade', 'Todas')}
        <details ${mais ? 'open' : ''}><summary>Mais filtros</summary>${sel('period', Tasks.PERIODOS, 'Quando', 'Qualquer dia')}
          <div class="tk-datas"><label class="field"><span class="lbl">De</span><input type="date" value="${f.from}" data-change="tkFilter" data-k="from"></label><label class="field"><span class="lbl">Até</span><input type="date" value="${f.to}" data-change="tkFilter" data-k="to"></label></div></details>
      </div>`,
      footer: '<button type="button" class="btn ghost" data-limpa>Limpar</button><button type="button" class="btn primary" data-ver>Ver tarefas</button>',
    });
    m.el.addEventListener('click', e => {
      const v = e.target.closest('[data-act=tkVisao]'); if (v) m.el.querySelectorAll('[data-act=tkVisao]').forEach(b => { b.classList.toggle('on', b === v); b.setAttribute('aria-pressed', b === v); });
      if (e.target.closest('[data-ver]')) m.close();
      if (e.target.closest('[data-limpa]')) { Actions.tkClear(); m.close(); }
    });
  },
  /* "Semana" é a segunda-feira que vem, sempre com a data escrita */
  diaDe(v) { return v === 'hoje' ? U.today() : v === 'amanha' ? U.addDays(U.today(), 1) : this.semanaQueVem(); },
  semanaQueVem() { let k = U.addDays(U.today(), 2); while (U.weekday(k) !== 1) k = U.addDays(k, 1); return k; },
  /* Há quanto tempo está anotada (sem data de criação guardada, não diz nada) */
  idade(x, curta) {
    const d = x.createdAt ? new Date(x.createdAt) : null; if (!d || isNaN(d)) return '';
    const n = U.diffDays(U.key(d), U.today());
    return `<span class="tk-idade ${n >= 7 ? 'velha' : ''}" title="${n <= 0 ? 'Anotada hoje' : 'Anotada há ' + U.plural(n, 'dia')}">${curta ? (n <= 0 ? 'nova' : n + ' d') : n <= 0 ? 'anotada hoje' : 'há ' + U.plural(n, 'dia')}</span>`;
  },
  /* Formulário enxuto (pedido do usuário): tudo numa tela só, sem "Mais opções".
     Categoria, status e data de início saem do formulário (ficam como estão; o status muda pelos botões ▶ ✓ ✕ da lista).
     Descrição e observações antigas viram um campo só, "Observação". */
  form(x, defaults = {}) {
    const isNew = !x;
    x = x || { priority: 'media', status: 'pendente', category: 'administrativo', startDate: U.today(), ...defaults };
    const obs = [x.description, x.notes].filter(Boolean).join('\n');
    // Dia e horário opcionais (issue #2, Fase 1): só o título é obrigatório. Tarefa sem data abre sem data (salvar não inventa um dia)
    const m = UI.form({
      title: isNew ? 'Nova tarefa' : 'Editar tarefa',
      fields: [
        { name: 'title', label: 'O que precisa fazer?', required: true, value: x.title },
        { name: 'priority', label: 'Prioridade', type: 'select', options: H.prioOptions(), value: x.priority, half: true },
        { name: 'dur', label: 'Duração', type: 'select', options: Tasks.DURS, value: String(x.dur || (x.dueTime ? 30 : '')), half: true },
        { name: 'dueDate', label: 'Dia (opcional)', type: 'date', value: x.dueDate, half: true },
        { name: 'dueTime', label: 'Horário (opcional)', type: 'time', value: x.dueTime, half: true },
        { type: 'html', html: '<div class="tk-livres"></div>' },
        { name: 'responsible', label: 'Quem faz?', value: x.responsible, list: D.techNames(), placeholder: 'Você', half: true },
        { name: 'repeat', label: 'Repetir', type: 'select', options: Tasks.REPEAT, value: x.repeat || '', half: true },
        { type: 'html', html: '<div class="tk-dias" hidden></div>' },
        { name: 'description', label: 'Observação', type: 'textarea', rows: 2, value: obs, placeholder: 'Opcional' },
        ...(isNew ? [] : [{ name: 'tipo', label: 'Tipo', type: 'select', options: Capture.TIPOS, value: 'tarefa', half: true }]),
        ...(x.audioId ? [{ type: 'html', html: Pacote.origemHtml(x) }] : []),
        { type: 'html', html: `<p class="muted small tk-form-dica">Sem dia, a tarefa fica na Caixa de entrada.${isNew ? '' : ` Criada em ${U.fmtDateTime(x.createdAt)}${x.completedAt ? ` · concluída em ${U.fmtDateTime(x.completedAt)}` : ''}.`}</p>` },
      ],
      extra: isNew ? [] : [{ label: `${U.icon('trash', 15)} Excluir`, cls: 'ghost danger-text', onClick: (_, m) => { m.close(); Actions.tkDelete({ id: x.id }); } }],
      onSubmit({ tipo, ...v }) {
        if (v.repeat && !v.dueDate) v.dueDate = U.today();
        v.repeatDias = v.repeat === 'dias' ? dias.slice() : undefined;
        const pedido = v.dueDate; if (v.repeat === 'dias') v.dueDate = Tasks.primeiroDia(v.dueDate, 'dias', dias);
        if (!v.dueDate) v.dueTime = '';
        v.dur = Number(v.dur) || (v.dueTime ? 30 : 0);
        v.notes = '';
        if (isNew) S.tasks.push({ id: U.uid(), createdAt: new Date().toISOString(), completedAt: null, category: x.category, status: 'pendente', startDate: x.startDate || U.today(), ...v });
        else { Object.assign(x, v); if (x.status === 'arquivada' && x.dueDate) Tasks.setStatus(x, 'pendente'); }   // ganhou dia: volta para a lista
        if (!isNew && tipo !== 'tarefa') { Capture.trocarTipo('tarefa', x.id, tipo); commit(); UI.toast(`Agora é ${tipo}.`); return; }
        commit(); UI.toast((isNew ? 'Tarefa criada.' : 'Tarefa atualizada.') + (v.dueDate !== pedido ? ` Fica para ${Capture.dia(v.dueDate)}, o primeiro dia marcado.` : ''));
      },
    });
    if (x.audioId) Pacote.montarOrigem(m, x);
    // Horários livres do dia escolhido (atualiza quando muda o dia ou a duração; um toque preenche o horário)
    const fm = m.el.querySelector('form'), caixa = m.el.querySelector('.tk-livres');
    const pinta = () => {
      const d = fm.elements.dueDate.value, h = fm.elements.dueTime.value;
      caixa.parentElement.hidden = !d; if (!d) return;   // sem dia não há horário para sugerir
      const pr = fm.elements.priority.value || 'media';
      const l = Agenda.livres(d, fm.elements.dur.value || 30, { ignorar: x.id, prio: pr });
      caixa.innerHTML = `<span class="lbl">Horários livres${Tasks.livresDica(pr)}</span><div class="cap-chips">${l.length ? l.map(o => `<button type="button" class="cap-chip ${o.h === h ? 'on' : ''} ${o.sobre ? 'sobre' : ''}" data-livre="${o.h}" title="${o.sobre ? 'No horário de: ' + U.esc(o.sobre) : 'Horário livre'}">${o.h}${o.sobre ? '<i>•</i>' : ''}</button>`).join('') : '<span class="muted small">Nada livre neste dia no expediente.</span>'}</div>`;
    };
    pinta();
    // "Dias da semana": quais (começa pelo dia da tarefa); ao menos um fica marcado
    let dias = (x.repeatDias || []).slice(); const cxDias = m.el.querySelector('.tk-dias');
    const pintaDias = () => { cxDias.hidden = cxDias.parentElement.hidden = fm.elements.repeat.value !== 'dias'; if (!dias.length) dias = [U.weekday(fm.elements.dueDate.value || U.today())]; cxDias.innerHTML = Tasks.diasHtml(dias); };
    pintaDias();
    fm.elements.repeat.addEventListener('change', pintaDias);
    cxDias.addEventListener('click', e => { const b = e.target.closest('[data-dia]'); if (b) { dias = Tasks.trocaDia(dias, +b.dataset.dia); pintaDias(); } });
    // Dia e horário andam juntos, à vista: apagou o dia, some o horário; pôs horário sem dia, é hoje
    fm.addEventListener('change', e => {
      if (e.target.name === 'dueDate' && !e.target.value) fm.elements.dueTime.value = '';
      if (e.target.name === 'dueTime' && e.target.value && !fm.elements.dueDate.value) fm.elements.dueDate.value = U.today();
      if (['dueDate', 'dur', 'dueTime', 'priority'].includes(e.target.name)) pinta();
    });
    caixa.addEventListener('click', e => { const b = e.target.closest('[data-livre]'); if (b) { fm.elements.dueTime.value = b.dataset.livre; pinta(); } });
  },
  /* Rápidas (até 15 min, prioridade média/baixa, de hoje e sem horário): ficam juntas para fazer nos intervalos.
     Tarefa grande (1 h ou mais, prioridade alta/urgente): marca para não se perder entre as simples. */
  rapida(x) { const d = Number(x.dur) || 0, t = U.today(); return x.status === 'pendente' && d > 0 && d <= 15 && !['alta', 'urgente'].includes(x.priority) && x.dueDate === t && !x.dueTime && !D.taskLate(x); },
  grande(x) { return OPEN(x.status) && (Number(x.dur) || 0) >= 60 && ['alta', 'urgente'].includes(x.priority); },
  /* Foco de hoje (pedido do usuário): até 3 tarefas urgentes/altas de hoje ou atrasadas, ainda não começadas.
     Ganham a marca "foco" no próprio lugar da lista de Hoje (sem cartão à parte). As importantes sem data ficam no topo da Caixa de entrada */
  foco() {
    const t = U.today();
    return new Set(S.tasks.filter(x => x.status === 'pendente' && (x.priority === 'urgente' || x.priority === 'alta') && x.dueDate && x.dueDate <= t)
      .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || D.taskLate(b) - D.taskLate(a) || a.dueDate.localeCompare(b.dueDate) || (a.dueTime || '99').localeCompare(b.dueTime || '99')).slice(0, 3).map(x => x.id));
  },
  /* Explica por que os horários sugeridos mudam com a prioridade (Agenda.livres) */
  livresDica(p) { return p === 'urgente' ? ' <em class="cap-obr">o quanto antes</em>' : p === 'alta' ? ' <em class="cap-obr">mais cedo</em>' : p === 'baixa' ? ' <em class="cap-obr">fim do dia</em>' : ''; },
  /* Sem travas (issue #2, Fase 3, pedido do usuário): registrar que terminou não pode exigir passo antes.
     O círculo conclui com um toque, tenha a tarefa sido começada ou não; numa concluída (ou cancelada antiga), reabre.
     Pode haver várias em execução ao mesmo tempo, e imprevisto aberto não impede nada. */
  botao(x, late) {
    const nome = U.esc(x.title);
    if (x.status === 'concluida') return `<button class="tk-ck feito" data-act="tkSet" data-id="${x.id}" data-s="pendente" title="Reabrir" aria-label="Reabrir: ${nome}">${U.icon('check', 13)}</button>`;
    if (x.status === 'cancelada' || x.status === 'arquivada') return `<button class="tk-ck canc" data-act="tkSet" data-id="${x.id}" data-s="pendente" title="Reabrir" aria-label="Reabrir: ${nome}">${U.icon(x.status === 'arquivada' ? 'archive' : 'x', 12)}</button>`;
    const run = x.status === 'andamento';   // em execução é ▶ (nunca ✓, que é só de concluída); o toque conclui do mesmo jeito
    return `<button class="tk-ck ${run ? 'and' : late ? 'late' : ''}" data-act="tkSet" data-id="${x.id}" data-s="concluida" title="${run ? 'Em execução: toque para concluir' : 'Concluir'}" aria-label="${run ? 'Em execução. Concluir' : 'Concluir'}: ${nome}">${run ? U.icon('play', 12) : ''}</button>`;
  },
  /* Começar é opcional e fica longe do círculo de concluir: ▶ pequeno; "Pausar" na que está em execução; "Retomar" na pausada */
  pausada(x) { return x.status === 'pendente' && !!x.pausada; },
  /* Tempo em execução de UMA tarefa: x.iniciada (hora do ▶) + x.tempo (ms das vezes anteriores), postos só em setStatus.
     Tarefas simultâneas contam cada uma o seu; por isso o app não soma o tempo entre tarefas. Sem hora de início guardada, não diz nada. */
  tempo(x) {
    const ini = x.status === 'andamento' ? new Date(x.iniciada || NaN).getTime() : NaN;
    return x.status === 'andamento' && isNaN(ini) ? null : Math.floor(((x.tempo || 0) + (isNaN(ini) ? 0 : Math.max(0, Date.now() - ini))) / 60000);
  },
  tempoTxt(x) {
    const m = this.tempo(x);
    return x.status === 'andamento' ? (m === null ? '' : m ? `há ${U.fmtDur(m)}` : 'começou agora') : m ? `${U.fmtDur(m)} feitos` : '';
  },
  /* Situação por extenso, igual em todas as telas: "em execução há 12 min" ou "pausada · 12 min feitos" */
  estado(x) {
    const q = this.tempoTxt(x);
    if (x.status === 'andamento') return `<span class="run-tag"><i class="run-dot"></i>em execução${q ? (q.startsWith('há') ? ' ' : ' · ') + q : ''}</span>`;
    return this.pausada(x) ? `<span class="tk-pausada">pausada${q ? ' · ' + q : ''}</span>` : '';
  },
  /* O que "Desfazer" precisa devolver quando a situação muda */
  foto(x) { return { status: x.status, completedAt: x.completedAt, pausada: !!x.pausada, iniciada: x.iniciada, tempo: x.tempo }; },
  iniciar(x) {
    const nome = U.esc(x.title);
    if (x.status === 'andamento') return `<button class="tk-pausa" data-act="tkPausar" data-id="${x.id}" title="Pausar" aria-label="Pausar: ${nome}"><svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.3"/><rect x="14" y="5" width="4" height="14" rx="1.3"/></svg><span>Pausar</span></button>`;
    if (this.pausada(x)) return `<button class="tk-retoma" data-act="tkSet" data-id="${x.id}" data-s="andamento" title="Retomar" aria-label="Retomar: ${nome}">${U.icon('play', 12)}<span>Retomar</span></button>`;
    return x.status === 'pendente' ? `<button class="tk-ini" data-act="tkSet" data-id="${x.id}" data-s="andamento" title="Começar" aria-label="Começar: ${nome}">${U.icon('play', 13)}</button>` : '';
  },
  /* Muda a situação e devolve a próxima (se a tarefa se repete) e como desfazer */
  mudar(x, s) {
    const id = x.id, antes = this.foto(x);
    const prox = this.setStatus(x, s);
    return { prox, desfazer: () => { const y = S.tasks.find(t => t.id === id); if (!y) return; this.setStatus(y, antes.status); Object.assign(y, antes); commit(); } };
  },
  /* Imprevisto começou: pausa todas as que estavam em execução. texto diz quantas e quais; desfazer devolve só as que continuam pausadas */
  pausarTodas() {
    const l = S.tasks.filter(x => x.status === 'andamento'), ids = l.map(x => x.id);
    l.forEach(x => this.setStatus(x, 'pendente'));
    const nomes = l.map(x => `“${x.title.length > 40 ? x.title.slice(0, 39).trim() + '…' : x.title}”`);
    return {
      texto: l.length ? ` ${U.plural(l.length, 'tarefa pausada', 'tarefas pausadas')}: ${nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1] : nomes[0]}.` : '',
      desfazer() { S.tasks.filter(x => ids.includes(x.id) && Tasks.pausada(x)).forEach(x => Tasks.setStatus(x, 'andamento')); },
    };
  },
  /* Aviso curto ao começar com imprevisto aberto. Só avisa: não impede */
  avisoComecar() {
    const oc = Occ.emAndamento() || S.occurrences.find(o => OPEN(o.status));
    // Começou em Tarefas: ela passa para Hoje, então o aviso diz onde foi parar
    const emHoje = App.route === 'tarefas' ? { label: 'Ver em Hoje', onClick: () => Actions.goHoje({}) } : undefined;
    UI.toast(`Tarefa em execução${emHoje ? ': agora está em Hoje' : ''}.${oc ? ` O imprevisto “${oc.title}” continua aberto.` : ''}`, 'ok', emHoje);
  },
  /* "Pausar ou reagendar" (pedido do usuário: no lugar de Cancelar, para a tarefa nunca sumir).
     Um toque resolve: pausar (continua no mesmo dia), mais tarde hoje (+1 h, +2 h ou outro horário) ou outro dia. Sempre com "Desfazer". */
  reagendar(x) {
    const t = U.today(), agora = Math.ceil(U.nowMin() / 15) * 15, fimExp = U.toMin(S.settings.workEnd || '18:00');
    const hm = m => U.fromMin(Math.min(1439, m));
    const amanha = U.addDays(t, 1), util = D.nextWorkday(t);
    const seg = (() => { let k = U.addDays(t, 1); while (U.weekday(k) !== 1) k = U.addDays(k, 1); return k; })();
    const dia = k => k === amanha ? 'Amanhã' : `${U.WD_SHORT[U.weekday(k)]} ${U.fmtShort(k)}`;
    const op = (rot, sub, d, h) => `<button type="button" class="rg-op" data-d="${d}" data-h="${h || ''}"><strong>${rot}</strong>${sub ? `<small>${sub}</small>` : ''}</button>`;
    const hoje = [agora + 60, agora + 120].filter(m => m < 1440).map((m, n) => op(n ? 'Daqui a 2 h' : 'Daqui a 1 h', 'às ' + hm(m), t, hm(m)));
    if (fimExp - 60 > agora + 120) hoje.push(op('No fim do expediente', 'às ' + hm(fimExp - 60), t, hm(fimExp - 60)));
    const dias = [op(dia(amanha), x.dueTime ? 'às ' + x.dueTime : 'sem horário', amanha, x.dueTime)];
    if (util !== amanha) dias.push(op('Próximo dia útil', `${dia(util)}${x.dueTime ? ' às ' + x.dueTime : ''}`, util, x.dueTime));
    if (seg !== amanha && seg !== util) dias.push(op('Segunda-feira', `${U.fmtShort(seg)}${x.dueTime ? ' às ' + x.dueTime : ''}`, seg, x.dueTime));
    const m = UI.modal({
      title: x.status === 'andamento' ? 'Pausar ou reagendar' : 'Reagendar',
      body: `<div class="rg">
        <p class="rg-nome">${U.esc(x.title)}</p>
        ${x.status === 'andamento' ? `<button type="button" class="rg-op rg-pausa" data-pausa="1"><strong>Só pausar</strong><small>Para de executar agora e continua ${x.dueDate && x.dueDate !== t ? 'em ' + U.fmtShort(x.dueDate) : 'na lista de hoje'}</small></button>` : ''}
        ${hoje.length ? `<span class="rg-l">Mais tarde, hoje</span><div class="rg-grade">${hoje.join('')}</div>` : ''}
        <div class="rg-linha"><label for="rg-hora">Outro horário hoje</label><input type="time" id="rg-hora" class="cap-in"><button type="button" class="btn sm" data-hoje>Ok</button></div>
        <span class="rg-l">Outro dia</span><div class="rg-grade">${dias.join('')}</div>
        <div class="rg-linha"><label for="rg-data">Outra data</label><input type="date" id="rg-data" class="cap-in" min="${t}"><input type="time" id="rg-data-h" class="cap-in" value="${x.dueTime || ''}" aria-label="Horário (opcional)"><button type="button" class="btn sm" data-outra>Ok</button></div>
        <div class="form-error" hidden></div>
      </div>`,
      footer: '<span class="grow"></span><button type="button" class="btn ghost" data-cancel>Fechar</button>',
    });
    const err = msg => { const e = m.el.querySelector('.form-error'); e.textContent = msg; e.hidden = !msg; };
    const aplicar = (d, h, pausa) => {
      const antes = { dueDate: x.dueDate, dueTime: x.dueTime, dur: x.dur, ...Tasks.foto(x) };
      if (x.status === 'andamento') Tasks.setStatus(x, 'pendente');
      if (!pausa) { x.dueDate = d; x.dueTime = h || ''; if (!x.dueTime) x.dur = 0; }
      commit(); m.close();
      const quando = pausa ? '' : `${d === t ? 'hoje' : d === amanha ? 'amanhã' : U.fmtShort(d)}${h ? ' às ' + h : ''}`;
      UI.toast(pausa ? 'Tarefa pausada. Continua na sua lista.' : `Reagendada para ${quando}.`, 'ok', { label: pausa ? 'Desfazer pausa' : 'Desfazer mudança de dia', feito: `Desfeito: “${x.title}” voltou a ${antes.status === 'andamento' ? 'ficar em execução' : 'ser como antes'}.`, onClick: () => { Object.assign(x, antes); commit(); } });
    };
    m.el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-cancel')) return m.close();
      if (b.dataset.pausa) return aplicar(null, null, true);
      if (b.dataset.d) return aplicar(b.dataset.d, b.dataset.h);
      if (b.hasAttribute('data-hoje')) { const h = m.el.querySelector('#rg-hora').value; return h ? aplicar(t, h) : err('Escolha o horário.'); }
      if (b.hasAttribute('data-outra')) { const d = m.el.querySelector('#rg-data').value; return d ? aplicar(d, m.el.querySelector('#rg-data-h').value) : err('Escolha a data.'); }
    });
  },
  setStatus(x, s) {
    const was = x.status;
    if (s === 'concluida' && x.status !== 'concluida') x.completedAt = new Date().toISOString();
    if (s !== 'concluida') x.completedAt = null;
    // Marca da pausa: só existe entre o "Pausar" e o "Retomar" (ou concluir). É o que faz a lista mostrar "Retomar"
    if (s !== 'pendente') delete x.pausada; else if (was === 'andamento') x.pausada = true;
    if (s === 'andamento' && was !== 'andamento') x.iniciada = new Date().toISOString();
    else if (s !== 'andamento') {
      if (was === 'andamento' && x.iniciada) x.tempo = (x.tempo || 0) + Math.max(0, Date.now() - new Date(x.iniciada).getTime());
      delete x.iniciada;
    }
    x.status = s;
    // Tarefa que se repete: ao concluir, nasce a próxima; ao reabrir, a próxima (ainda intocada) some
    if (x.repeat && s === 'concluida' && was !== 'concluida' && !(x.nextId && S.tasks.some(y => y.id === x.nextId))) {
      const n = { ...x, id: U.uid(), createdAt: new Date().toISOString(), completedAt: null, status: 'pendente', tempo: 0, iniciada: undefined, top: null, nextId: null, dueDate: Tasks.nextDue(x), startDate: U.today(), repeatDay: x.repeat === 'mensal' ? (x.repeatDay || +(x.dueDate || U.today()).slice(8, 10)) : undefined };
      S.tasks.push(n); x.nextId = n.id;
      return n;
    }
    if (s !== 'concluida' && x.nextId) {
      const n = S.tasks.find(y => y.id === x.nextId);
      if (n && n.status === 'pendente') S.tasks.splice(S.tasks.indexOf(n), 1);
      x.nextId = null;
    }
    return null;
  },
  DURS: [['', 'Não sei'], ['15', '15 min'], ['30', '30 min'], ['45', '45 min'], ['60', '1 hora'], ['90', '1h30'], ['120', '2 horas'], ['180', '3 horas'], ['240', '4 horas']],
  /* 'diaria' sempre quis dizer dia útil: continua assim para não mudar as tarefas de quem já usava. Todo dia mesmo é 'todo';
     'dias' usa os dias da semana de x.repeatDias (0 = domingo) */
  REPEAT: [['', 'Não repete'], ['todo', 'Todo dia, inclusive fim de semana'], ['diaria', 'Todo dia útil'], ['dias', 'Dias da semana escolhidos'], ['semanal', 'Toda semana'], ['quinzenal', 'A cada 2 semanas'], ['mensal', 'Todo mês']],
  /* As mesmas opções em poucas letras: chips do "+" */
  REPS: [['', 'Não repete'], ['todo', 'Todo dia'], ['diaria', 'Dias úteis'], ['dias', 'Dias da semana'], ['semanal', 'Toda semana'], ['quinzenal', 'A cada 2 semanas'], ['mensal', 'Todo mês']],
  /* Selo de repetida, igual em todas as listas: ↻ todo dia · dia útil · seg e qua · toda sexta… */
  selo(x) {
    if (!x.repeat) return '';
    const r = x.repeat, wd = x.dueDate ? U.weekday(x.dueDate) : null;
    const txt = r === 'todo' ? 'todo dia' : r === 'diaria' ? 'dias úteis' : r === 'dias' ? this.repeatLabel(r, x.repeatDias).replace(/^Toda /, '')
      : r === 'semanal' && wd !== null ? `${wd % 6 ? 'toda' : 'todo'} ${U.WD[wd].replace('-feira', '').toLowerCase()}` : r === 'mensal' && x.dueDate ? `todo dia ${x.repeatDay || +x.dueDate.slice(8, 10)}` : this.repeatLabel(r).toLowerCase();
    return `<span class="tk-rep" title="Repete: ${this.repeatLabel(r, x.repeatDias).toLowerCase()}">${U.icon('repeat', 12)} ${txt}</span>`;
  },
  /* Sete botões, de domingo a sábado (0 a 6) */
  diasHtml(dias) { return `<div class="rep-dias" role="group" aria-label="Dias da semana">${[0, 1, 2, 3, 4, 5, 6].map(d => `<button type="button" class="cap-chip ${dias.includes(d) ? 'on' : ''}" data-dia="${d}" aria-pressed="${dias.includes(d)}" aria-label="${U.WD[d]}">${Cal.WD[d]}</button>`).join('')}</div>`; },
  trocaDia(dias, d) { return dias.includes(d) ? (dias.length > 1 ? dias.filter(i => i !== d) : dias) : [...dias, d].sort(); },
  /* Primeiro dia, a partir de k, em que a repetição acontece */
  primeiroDia(k, r, dias = []) {
    if (r === 'diaria') return D.isWorkday(k) ? k : D.nextWorkday(k);
    if (r === 'dias' && dias.length) while (!dias.includes(U.weekday(k))) k = U.addDays(k, 1);
    return k;
  },
  /* A tarefa x também acontece no dia k? (repetição ainda por vir). Só conta o dia: nada é criado nos dados.
     A tarefa de verdade é uma só, a da vez; a próxima nasce ao concluir (nextDue), nestas mesmas datas */
  prevista(x, k) {
    if (!x.repeat || !x.dueDate || !OPEN(x.status) || k <= x.dueDate || k <= U.today()) return false;
    const n = U.diffDays(x.dueDate, k);
    if (x.repeat === 'todo') return true;
    if (x.repeat === 'diaria') return D.isWorkday(k);
    if (x.repeat === 'dias') return (x.repeatDias || []).includes(U.weekday(k));
    if (x.repeat === 'semanal') return n % 7 === 0;
    if (x.repeat === 'quinzenal') return n % 14 === 0;
    if (x.repeat === 'mensal') return +k.slice(8, 10) === Math.min(x.repeatDay || +x.dueDate.slice(8, 10), +U.monthEnd(k.slice(0, 7)).slice(8, 10));
    return false;
  },
  previstas(k) { return k > U.today() ? S.tasks.filter(x => this.prevista(x, k)) : []; },
  repeatLabel(r, dias) {
    if (r === 'dias' && dias && dias.length) { const l = [1, 2, 3, 4, 5, 6, 0].filter(d => dias.includes(d)).map(d => U.WD_SHORT[d].toLowerCase()); return 'Toda ' + (l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' : '') + l[l.length - 1]; }
    return (Tasks.REPEAT.find(x => x[0] === r) || [, ''])[1];
  },
  /* Próximo prazo de uma tarefa que se repete (nunca no passado) */
  nextDue(x) {
    const t = U.today();
    if (x.repeat === 'todo' || (x.repeat === 'dias' && (x.repeatDias || []).length)) {   // o próximo dia que serve, depois de hoje (ou do prazo, se foi feita antes)
      let k = U.addDays((x.dueDate || t) > t ? x.dueDate : t, 1);
      while (x.repeat === 'dias' && !x.repeatDias.includes(U.weekday(k))) k = U.addDays(k, 1);
      return k;
    }
    const dia = x.repeatDay || +(x.dueDate || t).slice(8, 10);   // mensal: mantém o dia (31 → 28/fev → 31/mar)
    const step = k => {
      if (x.repeat === 'diaria') return D.nextWorkday(k);
      if (x.repeat === 'semanal') return U.addDays(k, 7);
      if (x.repeat === 'quinzenal') return U.addDays(k, 14);
      const [y, m] = k.split('-').map(Number), mk = U.addMonths(`${y}-${U.pad(m)}`, 1);
      return `${mk}-${U.pad(Math.min(dia, +U.monthEnd(mk).slice(8, 10)))}`;
    };
    let n = step(x.dueDate || t);
    for (let i = 0; i < 400 && n < t; i++) n = step(n);
    if (x.repeat === 'diaria' && n <= t) n = D.nextWorkday(t);
    return n;
  },
};

Object.assign(Actions, {
  tkEdit({ id }) { Tasks.form(S.tasks.find(x => x.id === id)); },
  /* Tocou numa repetição que ainda vai chegar: explica e leva à da vez */
  tkPrevista({ id, k, n }) {
    const x = S.tasks.find(y => y.id === id); if (!x) return;
    const dia = d => `${U.WD[U.weekday(d)].replace('-feira', '').toLowerCase()}, ${U.fmtShort(d)}`;
    UI.sheet(`${x.title} · ${n > 1 ? 'próximos dias' : dia(k)}${x.dueTime ? `, às ${x.dueTime}` : ''}`, [
      { label: `Abrir a da vez: ${dia(x.dueDate)}`, hint: `${n > 1 ? 'As previstas ainda vão' : `Esta de ${U.fmtShort(k)} ainda vai`} chegar. Aqui você muda nome, horário ou repetição de todas`, icon: 'edit', onClick: () => Tasks.form(x) },
      ...(App.route === 'tarefas' && Views.tarefas.aba() === 'lista' ? [] : [{ label: 'Ver em Tarefas', hint: 'Lá estão os próximos dias, com as previstas', icon: 'tasks', onClick: () => Actions.goTasks({ status: 'abertas' }) }]),
    ]);
  },
  /* Botões da lista (iguais em Hoje e no Mês): ✓ conclui, ↶ reabre, ⋯ mais opções */
  tkSet({ id, s }) {
    const x = S.tasks.find(y => y.id === id); if (!x) return;
    const { prox, desfazer } = Tasks.mudar(x, s); commit();
    const undo = { label: 'Desfazer conclusão', onClick: desfazer, feito: `Desfeito: “${x.title}” voltou para a lista.` };
    if (s === 'concluida') UI.toast(prox ? `Tarefa concluída: “${x.title}”. A próxima fica para ${U.fmtShort(prox.dueDate)}.` : `Tarefa concluída: “${x.title}”.`, 'ok', undo);
    else if (s === 'cancelada') UI.toast('Tarefa cancelada.');
    else if (s === 'andamento' && (App.route === 'tarefas' || S.occurrences.some(o => OPEN(o.status)))) Tasks.avisoComecar();
  },
  /* Triagem da caixa de entrada (hoje | amanha | semana | arq). Arquivar não apaga: fica em Tarefas → Arquivadas */
  tkTriar({ id, v }) {
    const x = S.tasks.find(y => y.id === id); if (!x) return;
    if (v === 'arq') {
      const { desfazer } = Tasks.mudar(x, 'arquivada'); commit();
      return UI.toast(`Arquivada: “${x.title}”. Fica em Tarefas, Arquivadas.`, 'ok', { label: 'Desfazer arquivamento', feito: `Desfeito: “${x.title}” voltou para a lista.`, onClick: desfazer });
    }
    const antes = { dueDate: x.dueDate, dueTime: x.dueTime };
    x.dueDate = Tasks.diaDe(v); commit();
    const quando = v === 'hoje' ? 'hoje' : `${v === 'amanha' ? 'amanhã, ' : ''}${U.WD[U.weekday(x.dueDate)].toLowerCase()}, ${U.fmtShort(x.dueDate)}`;
    UI.toast(`“${x.title}” ficou para ${quando}.`, 'ok', { label: 'Desfazer mudança de dia', feito: `Desfeito: “${x.title}” voltou para a Caixa de entrada.`, onClick: () => { const y = S.tasks.find(z => z.id === id); if (y) { Object.assign(y, antes); commit(); } } });
  },
  tkDesarquivar({ id }) {
    const x = S.tasks.find(y => y.id === id); if (!x) return;
    Tasks.setStatus(x, 'pendente'); if (App.ui.taskF) App.ui.taskF.status = 'abertas'; commit();
    UI.toast(`“${x.title}” voltou para ${x.dueDate ? 'a lista' : 'a Caixa de entrada'}.`);
  },
  tkPausar({ id }) {
    const x = S.tasks.find(y => y.id === id); if (!x || x.status !== 'andamento') return;
    Tasks.setStatus(x, 'pendente'); commit();
    UI.toast('Tarefa pausada. Continua na sua lista.', 'ok', { label: 'Reagendar', onClick: () => Tasks.reagendar(x) });
  },
  tkMore({ id }) {
    const x = S.tasks.find(y => y.id === id); if (!x) return;
    const aberta = OPEN(x.status);
    UI.sheet(x.title, [
      { label: 'Editar', icon: 'edit', onClick: () => Tasks.form(x) },
      ...(x.status === 'pendente' ? [{ label: Tasks.pausada(x) ? 'Retomar' : 'Começar', hint: 'Mostra que você está fazendo isso agora', icon: 'play', onClick: () => Actions.tkSet({ id, s: 'andamento' }) }] : []),
      ...(aberta ? [{ label: x.status === 'andamento' ? 'Pausar ou reagendar' : 'Reagendar', hint: x.status === 'andamento' ? 'Para agora e continua mais tarde ou em outro dia' : 'Outro horário hoje ou outro dia', icon: 'calendar', onClick: () => Tasks.reagendar(x) }] : []),
      ...(x.status === 'arquivada' ? [{ label: 'Desarquivar', hint: 'Volta para a lista de tarefas', icon: 'archive', onClick: () => Actions.tkDesarquivar({ id }) }]
        : aberta && !x.dueDate ? [{ label: 'Hoje', icon: 'calendar', onClick: () => Actions.tkTriar({ id, v: 'hoje' }) }, { label: 'Amanhã', icon: 'calendar', onClick: () => Actions.tkTriar({ id, v: 'amanha' }) }, { label: `Segunda, ${U.fmtShort(Tasks.semanaQueVem())}`, icon: 'calendar', onClick: () => Actions.tkTriar({ id, v: 'semana' }) }, { label: 'Arquivar', hint: 'Sai da lista sem apagar; fica em Arquivadas', icon: 'archive', onClick: () => Actions.tkTriar({ id, v: 'arq' }) }] : []),
      { label: 'Excluir', icon: 'trash', danger: true, onClick: () => Actions.tkDelete({ id }) },
    ]);
  },
  tkDelete({ id }) {
    const x = S.tasks.find(y => y.id === id);
    UI.confirm(`Excluir a tarefa <strong>${U.esc(x.title)}</strong>?`, () => {
      const i = S.tasks.indexOf(x); S.tasks.splice(i, 1); commit();
      UI.toast(`Tarefa excluída: “${x.title}”.`, 'ok', { label: 'Desfazer exclusão', feito: `Desfeito: “${x.title}” voltou para a lista.`, onClick: () => { S.tasks.splice(i, 0, x); commit(); } });
    }, { danger: true, okLabel: 'Excluir' });
  },
  /* Várias da caixa de uma vez: um aviso e um Desfazer para todas */
  cxModo() { App.ui.cxSel = App.ui.cxSel ? null : new Set(); App.render(); },
  cxMarca({ id }) { const s = App.ui.cxSel; if (!s) return; if (!s.delete(id)) s.add(id); App.render(); },
  cxTodas() { const s = App.ui.cxSel, ids = [...document.querySelectorAll('[data-act=cxMarca]')].map(b => b.dataset.id); App.ui.cxSel = ids.every(i => s.has(i)) ? new Set() : new Set(ids); App.render(); },
  cxAplicar({ v }) {
    const l = S.tasks.filter(x => App.ui.cxSel && App.ui.cxSel.has(x.id) && OPEN(x.status) && !x.dueDate); if (!l.length) return;
    const volta = l.map(x => { const antes = { dueDate: x.dueDate, dueTime: x.dueTime }, m = v === 'arq' ? Tasks.mudar(x, 'arquivada') : null; if (!m) x.dueDate = Tasks.diaDe(v); return () => { if (m) return m.desfazer(); const y = S.tasks.find(z => z.id === x.id); if (y) Object.assign(y, antes); }; });
    App.ui.cxSel = null; commit();
    const n = U.plural(l.length, 'tarefa');
    UI.toast(v === 'arq' ? `${n} em Arquivadas.` : `${n} para ${Capture.dia(Tasks.diaDe(v))}.`, 'ok', { label: v === 'arq' ? 'Desfazer arquivamento' : 'Desfazer mudança de dia', feito: `Desfeito: ${n} de volta na Caixa de entrada.`, onClick: () => { volta.forEach(f => f()); commit(); } });
  },
  tkStatusF({ v }) { App.ui.taskF.status = v; App.ui.cxSel = null; App.render(); },
  tkFilter({ k }, el) { App.ui.taskF[k] = el.value; App.render(); },
  tkSearch(_, el) { App.ui.taskF = App.ui.taskF || { status: 'abertas', priority: '', category: '', period: '', from: '', to: '' }; App.ui.taskF.q = el.value; App.ui.tkAba = 'lista'; App.render({ keepFocus: true }); },
  tkFiltros() { Tasks.filtros(); },
  tkVisao({ v }) { App.ui.tkVisao = v === 'prio' ? 'prio' : 'dia'; try { localStorage.setItem('ff-tk-visao', App.ui.tkVisao); } catch (e) { /* ignora */ } App.render(); },
  tkSimples({ g }) { App.ui.tkSimples = { ...(App.ui.tkSimples || {}), [g]: !(App.ui.tkSimples || {})[g] }; App.render(); },
  tkAba({ v }) { App.ui.tkAba = v; App.ui.cxSel = null; App.render({ resetScroll: true }); },
  /* Caixa de entrada: é a primeira parte da Lista */
  tkSemData() { App.ui.tkVisao = 'dia'; Actions.goTasks({ status: 'abertas' }); },
  tkClear() { Object.assign(App.ui.taskF, { q: '', priority: '', category: '', period: '', from: '', to: '' }); Actions.tkVisao({ v: 'dia' }); },
});
Tasks.deslizar();
