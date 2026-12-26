// Hoje: executar o dia (agora, próxima, foco, linha do tempo, atrasadas e resto de hoje), sem repetir nada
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
  check(await p.locator('.in-tab').count() === 0 && await p.locator('.in-imp').isVisible(), 'abre direto em Hoje, sem abas; Imprevisto no topo');
  check(await p.locator('.rlx, .calx, .oc-painel, .gv-rec-big, .gv-rel-btn').count() === 0, 'sem relógio, calendário, imprevistos nem gravações na abertura');
  check((await p.textContent('.vazio-t')).includes('Nada para hoje.') && await p.locator('.hj-agora, .tk-foco, .hj-dobra, .hj-lista').count() === 0, 'sem tarefas: "Nada para hoje.", sem quadros vazios');
  check((await p.textContent('#bottom-nav a.active')).trim() === 'Hoje', 'o botão da barra de baixo se chama Hoje');

  console.log('\n[2] Ordem: agora/próxima, foco, linha do tempo, atrasadas e resto de hoje');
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
  const ag = await titulos('.hj-ag strong'), tags = await titulos('.hj-tag');
  check(ag.join('|') === 'Reunião de operação|Ligar para a portaria' && tags.join() === 'Agora,Próxima', 'Agora: a reunião das 10:00; Próxima: a tarefa das 11:00');
  check((await p.textContent('.hj-ag')).includes('começou há 10 min') && (await p.textContent('.hj-ag.prox')).includes('11:00 – 11:30 · daqui a 50 min'), '…com o horário e quanto falta');
  check((await titulos('.fc-body strong')).join('|') === 'Trocar câmera do portão|Revisar o laudo', 'Foco de hoje: as importantes de hoje (a sem data fica no topo da Caixa de entrada, em Tarefas)');
  check((await titulos('.hj-lista .tk-grp')).join('|') === 'Atrasadas2|Resto de hoje2', 'grupos Atrasadas (2) e Resto de hoje (o que não está em Agora, Próxima ou Foco)');
  check((await titulos('.hj-lista .tk-title')).join('|') === 'Relatório de ontem|Conferir o NVR cedo|Buscar cabos|Organizar a van', 'atrasadas primeiro; em Hoje, por horário e depois as sem horário');
  const ordem = await p.evaluate(() => ['.in-data', '.in-carga', '.hj-agora', '.tk-foco', '.hj-tl', '.hj-lista'].map(s => document.querySelector(s).getBoundingClientRect().top));
  check(ordem.every((y, i) => !i || y > ordem[i - 1]), 'na tela, de cima para baixo: data, números, agora, foco, linha do tempo e lista');
  const todos = await p.evaluate(() => [...document.querySelectorAll('.hj .tk-ck')].map(e => e.dataset.id));
  check(new Set(todos).size === todos.length, 'cada tarefa aparece uma vez só');
  check(await p.locator('[data-k=hjCaixa]').count() === 0 && !(await p.textContent('.hj')).includes('Rever contrato'), 'as sem data não aparecem aqui: ficam só em Tarefas');
  check(await p.locator('.hj-tl-h[aria-expanded=false]').count() === 1 && await p.locator('.timeline').count() === 0, 'a linha do tempo começa recolhida');
  await p.screenshot({ path: OUT + '/hoje-1.png', fullPage: true });
  await tap('.hj-tl-h');
  const tl = (await p.textContent('.timeline')).replace(/\s+/g, ' ');
  check(/Café com fornecedor/.test(tl) && /Reunião de operação/.test(tl) && !/Buscar cabos|Conferir o NVR/.test(tl) && /16:00 – 16:30\s?tarefa da lista/.test(tl), 'um toque mostra o dia inteiro por horário; a tarefa da lista entra só como horário ocupado');
  await p.screenshot({ path: OUT + '/hoje-1b-linha.png', fullPage: true });
  await tap('.hj-tl-h'); check(await p.locator('.timeline').count() === 0, 'outro toque recolhe');

  console.log('\n[3] Números do topo');
  const n = await p.locator('.in-carga b').allTextContents();
  check(n.join() === '6,7,2', `6 tarefas hoje · 7 até domingo (sem a de ontem) · 2 atrasadas → ${n.join()}`);
  await p.locator('.in-carga button').nth(2).tap(); await W(700);
  check(await p.evaluate(() => { const r = document.querySelector('.tk-grp.g-atrasadas').getBoundingClientRect(); return !location.hash.includes('tarefas') && r.top > 0 && r.bottom < innerHeight; }), 'atrasadas: leva até elas, sem sair de Hoje');
  await p.locator('.in-carga button').nth(1).tap(); await W();
  check(await p.evaluate(() => location.hash) === '#tarefas' && await p.locator('.task').count() === 1 && /^6 tarefas de hoje/.test((await p.textContent('.tk-emhoje')).trim()), 'até domingo: abre Tarefas com 1 + as 6 que estão em Hoje = 7');
  await tap('.tk-emhoje'); check(await p.locator('.hj').count() === 1, 'a linha "estão em Hoje" volta para Hoje');

  console.log('\n[4] Concluir, desfazer, começar e pausar');
  await limpaAvisos();
  await p.locator('.hj-lista .task', { hasText: 'Relatório de ontem' }).locator('.tk-ck').tap(); await W();
  check((await tarefa('Relatório de ontem')).status === 'concluida' && !(await titulos('.hj-lista .tk-title')).includes('Relatório de ontem'), 'atrasada conclui com um toque e sai da lista');
  await p.locator('.toast .link').last().tap(); await W();
  check((await tarefa('Relatório de ontem')).status === 'pendente' && (await titulos('.hj-lista .tk-title')).includes('Relatório de ontem'), 'Desfazer traz de volta');
  await p.locator('.hj-lista .task', { hasText: 'Organizar a van' }).locator('.tk-ini').tap(); await W();
  await p.locator('.hj-lista .task', { hasText: 'Buscar cabos' }).locator('.tk-ini').tap(); await W();
  check((await titulos('.hj-tag')).join() === 'Em execução · começou agora,Em execução · começou agora,Agora,Próxima', 'as duas em execução sobem para o topo');
  await limpaAvisos();
  await p.locator('.hj-ag', { hasText: 'Organizar a van' }).locator('.tk-pausa').tap(); await W();
  check(await p.locator('.hj-lista .task', { hasText: 'Organizar a van' }).locator('.tk-retoma').count() === 1 && await p.locator('.hj-ag', { hasText: 'Buscar cabos' }).count() === 1, 'a pausada volta para a lista com Retomar; a outra continua');
  await p.locator('.fc-it', { hasText: 'Trocar câmera' }).locator('.tk-ck').tap(); await W();
  check((await p.textContent('[data-k=hjFeitas]')).includes('Concluídas hoje'), 'o que foi concluído hoje fica recolhido no fim');
  await limpaAvisos(); await tap('[data-k=hjFeitas]');
  await p.locator('.hj-dobra .task.concluida', { hasText: 'Trocar câmera' }).locator('.tk-ck').tap(); await W();
  check((await tarefa('Trocar câmera do portão')).status === 'pendente', '…e reabre com um toque');

  console.log('\n[5] O + em Hoje');
  await limpaAvisos(); await tap('#fab'); await p.locator(`${M} #cap-t`).fill('Ideia solta'); await tap(`${M} [data-save]`);
  check((await tarefa('Ideia solta')).dueDate === '', 'sem data no texto: vai para a Caixa de entrada');
  await limpaAvisos();

  console.log('\n[7] Imprevisto em andamento e rotina');
  await p.evaluate(() => { S.occurrences.push({ id: 'o1', title: 'Portão travado', priority: 'urgente', status: 'pendente', date: U.today(), time: '10:00', createdAt: new Date().toISOString() }); Occ.comecar(S.occurrences[0]); }); await W();
  check(await p.locator('.hj-ag.oc', { hasText: 'Portão travado' }).count() === 1 && await p.locator('.oc-painel').count() === 0, 'imprevisto em andamento aparece em Agora, uma vez só');
  await p.evaluate(() => { S.occurrences.push({ id: 'o2', title: 'Nobreak apitando', priority: 'urgente', status: 'pendente', date: U.today(), time: '10:05', createdAt: new Date().toISOString() }); commit(); }); await W();
  check((await titulos('.oc-painel strong')).join() === 'Nobreak apitando' && await p.locator('.hj-hist[href="#imprevistos"]').count() === 1, 'o que ainda espera fica no quadro vermelho; o histórico abre pelo link do fim');
  await limpaAvisos();

  console.log('\n[8] Cabe na tela e tem tamanho de toque');
  for (const w of [393, 360]) {
    await p.setViewportSize({ width: w, height: 873 });
    const r = await p.evaluate(() => ({ larg: document.documentElement.scrollWidth, baixos: [...document.querySelectorAll('.in-topo button, .hj-dobra-b, .hj-tl-h, .hj-hist')].filter(e => e.getBoundingClientRect().height < 43.9).length }));
    check(r.larg <= w && !r.baixos, `${w} px: sem rolar para o lado e botões com 44 px`);
  }
  await p.setViewportSize({ width: 393, height: 873 });
  await p.locator('.hj-ag-tx').first().focus(); await p.keyboard.press('Enter'); await W();
  check(await p.locator(M).count() === 1 || await p.locator('.timeline').count() === 1, 'Enter abre o item de Agora (teclado)');
  await p.keyboard.press('Escape'); await W();

  console.log('\n[9] Virada do dia com o app aberto');
  await p.evaluate(() => { document.activeElement.blur(); Agenda.abrir(U.addDays(U.today(), 1)); }); await W();
  await p.clock.setSystemTime(new Date('2026-11-12T07:00:00-03:00')); await p.clock.runFor(6000); await W();
  check(await p.evaluate(() => Cal.st().sel) === '2026-11-13', 'o Mês aberto em 12/11 passa para o dia seguinte: 12 virou hoje');
  await go('dashboard'); check(await p.textContent('.in-n') === '12' && await p.evaluate(() => document.querySelector('#fab').dataset.k) === '2026-11-12', 'Hoje na data nova, e o + não fica preso em ontem');

  check(!errs.length, 'sem erros' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
