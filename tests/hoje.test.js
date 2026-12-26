// Hoje: executar o dia numa lista só: atrasadas, por hora, sem horário e o que já foi
const OUT = require('path').join(__dirname, 'output'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const p = await ctx.newPage();
  await p.clock.install({ time: new Date('2026-11-11T10:10:00-03:00') });   // quarta
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const W = (ms = 250) => p.waitForTimeout(ms);
  const M = '.modal-wrap.open';
  const tap = async sel => { await p.locator(sel).first().tap(); await W(); };
  const go = async r => { await p.evaluate(r => { location.hash = '#' + r; }, r); await W(); };
  const titulos = sel => p.locator(sel).allTextContents();
  const tarefa = t => p.evaluate(t => S.tasks.find(x => x.title === t), t);
  const limpaAvisos = () => p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  await p.goto('http://localhost:8765/'); await W(600);

  console.log('\n[1] Abre em Hoje, vazia e sem inventar nada');
  await p.evaluate(() => { S.routine = []; S.days = {}; S.settings.usuario = 'Paulo'; commit(); }); await W();
  check(await p.locator('.in-tab').count() === 2 && await p.locator('.in-imp').isVisible(), 'abre direto em Hoje, com Lista | Horários; Imprevisto no topo');
  check(await p.locator('.rlx, .calx, .oc-painel, .gv-list').count() === 0, 'sem relógio, calendário, imprevistos nem gravações na abertura');
  check((await p.textContent('.vazio-t')).includes('Nada para hoje.') && await p.locator('.hj-dobra, .hj-lista').count() === 0, 'sem tarefas: "Nada para hoje.", sem quadros vazios');
  check((await p.textContent('#bottom-nav a.active')).trim() === 'Hoje', 'o botão da barra de baixo se chama Hoje');

  console.log('\n[2] Uma lista só, por hora');
  await p.evaluate(() => {
    const t = U.today(), on = U.addDays(t, -1);
    const T = (id, title, o) => S.tasks.push({ id, title, priority: 'media', status: 'pendente', category: 'administrativo', dueDate: '', dueTime: '', createdAt: '2026-11-10T12:00:00Z', ...o });
    S.events.push({ id: 'e1', date: t, time: '10:00', title: 'Reunião de operação', reuniao: true });
    S.events.push({ id: 'e2', date: t, time: '08:00', title: 'Café com fornecedor' });
    T('p', 'Ligar para a portaria', { dueDate: t, dueTime: '11:00', dur: 30 });
    T('f1', 'Trocar câmera do portão', { dueDate: t, priority: 'urgente' });
    T('f2', 'Enviar proposta', { priority: 'alta' }); T('f3', 'Revisar o laudo', { dueDate: t, priority: 'alta' });
    T('a1', 'Relatório de ontem', { dueDate: on });
    T('a2', 'Conferir o NVR cedo', { dueDate: t, dueTime: '09:00', dur: 30 });
    T('h1', 'Buscar cabos', { dueDate: t, dueTime: '16:00', dur: 30 });
    T('h2', 'Organizar a van', { dueDate: t });
    T('c1', 'Pesquisar câmera nova'); T('c2', 'Rever contrato');
    T('s1', 'Vistoria de sexta', { dueDate: U.addDays(t, 2) }); T('s2', 'Fora da semana', { dueDate: U.addDays(t, 9) });
    commit();
  }); await W();
  check((await titulos('.hj-atr .tk-title')).join('|') === 'Relatório de ontem|Conferir o NVR cedo', 'atrasadas no topo, na faixa vermelha');
  check((await titulos('.hj-lista > .task .tk-title')).join('|') === 'Reunião de operação|Ligar para a portaria|Buscar cabos|Trocar câmera do portão|Revisar o laudo|Organizar a van', 'depois tudo por hora e, no fim, sem horário (importantes antes)');
  check(/10:00 · Agora · começou há 10 min/.test((await p.textContent('.task.agora')).replace(/\s+/g, ' ')) && /11:00 – 11:30 · Próxima · daqui a 50 min/.test((await p.textContent('.task.prox')).replace(/\s+/g, ' ')) && await p.locator('.task.prox').count() === 1, 'Agora e Próxima destacadas no próprio lugar, com quanto falta');
  check((await titulos('.task:has(.tk-em-foco) .tk-title')).join('|') === 'Trocar câmera do portão|Revisar o laudo', 'foco: marca nas importantes, sem cartão à parte');
  const todos = await p.evaluate(() => [...document.querySelectorAll('.hj .tk-ck')].map(e => e.dataset.id));
  check(new Set(todos).size === todos.length, 'cada tarefa aparece uma vez só');
  check(!(await p.textContent('.hj')).includes('Rever contrato'), 'as sem data não aparecem aqui: ficam só em Tarefas');
  await p.screenshot({ path: OUT + '/hoje-1.png', fullPage: true });

  console.log('\n[3] Resumo do topo e Horários');
  const resumo = async () => (await p.textContent('.in-resumo')).replace(/\s+/g, ' ').trim();
  const bate = async q => { const r = await p.evaluate(() => ({ h: document.querySelectorAll('.hj-lista .task:not(.t-intervalo)').length, a: document.querySelectorAll('.hj-atr .task').length })); check(await resumo() === `${r.h - r.a} hoje · ${r.a} atrasadas`, `${q}: o resumo conta exatamente as linhas da tela (${await resumo()})`); };
  await bate('Lista');
  await tap('.in-modo .in-tab:last-child');
  const tl = (await p.textContent('.timeline')).replace(/\s+/g, ' ');
  check(/Reunião de operação/.test(tl) && /16:00 – 16:30\s*Buscar cabos/.test(tl) && !/Café|Abrir/.test(tl) && await p.locator('.ag-livre').count() > 0, 'Horários: a mesma lista, com nome, no tamanho do tempo; o que já passou não fica');
  await bate('Horários');
  await p.screenshot({ path: OUT + '/hoje-1b-linha.png', fullPage: true });
  await tap('.in-modo .in-tab:first-child'); check(await p.locator('.timeline').count() === 0, 'e volta para a Lista');
  // Rotina: concluída sai da lista e entra na conta do fim; muita coisa que já passou vira uma linha
  await p.evaluate(() => { S.days[U.today()] = [['08:00', '08:20'], ['08:20', '08:40'], ['08:40', '09:00'], ['13:00', '14:00']].map(([start, end], i) => ({ id: 'b' + i, start, end, title: 'Rotina ' + i, category: 'operacional', priority: 'media', status: 'pendente', notes: '' })); commit(); }); await W();
  check(await p.locator('.hj-ev.t-rotina').count() === 1 && /Ver 3 atividades da rotina que passaram do horário/.test(await p.textContent('.tk-simples')) && await resumo() === '10 hoje · 2 atrasadas', 'três da rotina que já passaram: uma linha só, contadas no resumo');
  await tap('.tk-simples'); check(await p.locator('.hj-ev.t-rotina').count() === 4, 'um toque mostra no lugar');
  const antesF = +(await p.textContent('[data-k=hjFeitas] .hj-n'));
  await p.locator('.hj-ev', { hasText: 'Rotina 3' }).locator('.tk-ck').tap(); await W();
  check(await p.locator('.hj-lista .task', { hasText: 'Rotina 3' }).count() === 0 && +(await p.textContent('[data-k=hjFeitas] .hj-n')) === antesF + 1, 'concluída sai da lista e entra no fim');
  await p.locator('.toast .link').last().tap(); await W(); check(await p.locator('.hj-lista .task', { hasText: 'Rotina 3' }).count() === 1, 'com Desfazer');
  await p.evaluate(() => { S.days = {}; commit(); }); await W();

  console.log('\n[4] Concluir, desfazer, começar e pausar');
  await limpaAvisos();
  await p.locator('.hj-lista .task', { hasText: 'Relatório de ontem' }).locator('.tk-ck').tap(); await W();
  check((await tarefa('Relatório de ontem')).status === 'concluida' && !(await titulos('.hj-lista .tk-title')).includes('Relatório de ontem'), 'atrasada conclui com um toque e sai da lista');
  await p.locator('.toast .link').last().tap(); await W();
  check((await tarefa('Relatório de ontem')).status === 'pendente' && (await titulos('.hj-lista .tk-title')).includes('Relatório de ontem'), 'Desfazer traz de volta');
  await p.locator('.hj-lista .task', { hasText: 'Organizar a van' }).locator('.tk-mais').tap(); await W(); await p.locator('.sheet-item', { hasText: 'Começar' }).tap(); await W();
  await p.locator('.hj-lista .task', { hasText: 'Buscar cabos' }).locator('.tk-mais').tap(); await W(); await p.locator('.sheet-item', { hasText: 'Começar' }).tap(); await W();
  check((await titulos('.hj-lista .task.andamento .tk-title')).join() === 'Organizar a van,Buscar cabos' && (await titulos('.hj-lista > .task .tk-title')).slice(0, 2).join('|') === 'Reunião de operação|Organizar a van', 'as duas ficam destacadas; a sem horário vai para a altura de agora');
  await limpaAvisos();
  await p.locator('.hj-lista .task', { hasText: 'Organizar a van' }).locator('.tk-pausa').tap(); await W();
  check(await p.locator('.hj-lista .task', { hasText: 'Organizar a van' }).locator('.tk-retoma').count() === 1 && await p.locator('.hj-lista .task.andamento', { hasText: 'Buscar cabos' }).count() === 1, 'a pausada volta para a lista com Retomar; a outra continua');
  await p.locator('.hj-lista .task', { hasText: 'Trocar câmera' }).locator('.tk-ck').tap(); await W();
  check((await p.textContent('[data-k=hjFeitas]')).includes('Concluídas e já passadas'), 'o que foi concluído hoje fica recolhido no fim');
  await limpaAvisos(); await tap('[data-k=hjFeitas]');
  await p.locator('.hj-dobra .task.concluida', { hasText: 'Trocar câmera' }).locator('.tk-ck').tap(); await W();
  check((await tarefa('Trocar câmera do portão')).status === 'pendente', '…e reabre com um toque');

  console.log('\n[5] O + em Hoje');
  await limpaAvisos(); await tap('#fab'); await p.locator(`${M} #cap-t`).fill('Ideia solta'); await tap(`${M} [data-save]`);
  check((await tarefa('Ideia solta')).dueDate === '', 'sem data no texto: vai para a Caixa de entrada');
  await limpaAvisos();

  console.log('\n[7] Imprevisto em andamento e rotina');
  await p.evaluate(() => { S.occurrences.push({ id: 'o1', title: 'Portão travado', priority: 'urgente', status: 'pendente', date: U.today(), time: '10:00', createdAt: new Date().toISOString() }); Occ.comecar(S.occurrences[0]); }); await W();
  check(await p.locator('.oc-card.run', { hasText: 'Portão travado' }).count() === 1 && !(await p.textContent('.hj-lista')).includes('Portão travado'), 'imprevisto em andamento fica no quadro vermelho, uma vez só');
  await p.evaluate(() => { S.occurrences.push({ id: 'o2', title: 'Nobreak apitando', priority: 'urgente', status: 'pendente', date: U.today(), time: '10:05', createdAt: new Date().toISOString() }); commit(); }); await W();
  check((await titulos('.oc-painel strong')).join() === 'Portão travado,Nobreak apitando' && await p.locator('.hj-hist[href="#imprevistos"]').count() === 1, 'o que ainda espera entra no mesmo quadro; o histórico abre pelo link do fim');
  await limpaAvisos();

  console.log('\n[8] Cabe na tela e tem tamanho de toque');
  for (const w of [393, 360]) {
    await p.setViewportSize({ width: w, height: 873 });
    const r = await p.evaluate(() => ({ larg: document.documentElement.scrollWidth, baixos: [...document.querySelectorAll('.in-topo button, .hj-dobra-b, .hj-hist')].filter(e => e.getBoundingClientRect().height < 43.9).length }));
    check(r.larg <= w && !r.baixos, `${w} px: sem rolar para o lado e botões com 44 px`);
  }
  await p.setViewportSize({ width: 393, height: 873 });
  await p.locator('.hj-ev .tk-body').first().focus(); await p.keyboard.press('Enter'); await W();
  check(await p.locator(M).count() === 1 || await p.locator('.timeline').count() === 1, 'Enter abre o item da lista (teclado)');
  await p.keyboard.press('Escape'); await W();

  console.log('\n[9] Virada do dia com o app aberto');
  await p.evaluate(() => { document.activeElement.blur(); Agenda.abrir(U.addDays(U.today(), 1)); }); await W();
  await p.clock.setSystemTime(new Date('2026-11-12T07:00:00-03:00')); await p.clock.runFor(6000); await W();
  check(await p.evaluate(() => Cal.st().sel) === '2026-11-13', 'o Mês aberto em 12/11 passa para o dia seguinte: 12 virou hoje');
  await go('dashboard'); check(await p.textContent('.in-n') === '12' && await p.evaluate(() => document.querySelector('#fab').dataset.k) === '2026-11-12', 'Hoje na data nova, e o + não fica preso em ontem');

  check(!errs.length, 'sem erros' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
