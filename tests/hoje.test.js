// Tela inicial com abas Hoje | Mês (issue #2, Fase 2)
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
  check(await p.locator('.in-tab.active').textContent() === 'Hoje' && await p.locator('.in-tab').count() === 2, 'abre na aba Hoje; ao lado, a aba Mês');
  check(await p.locator('.rlx, .calx, .oc-painel, .gv-rec-big, .gv-rel-btn').count() === 0, 'sem relógio, calendário, imprevistos nem gravações na abertura');
  check((await p.textContent('.vazio-t')).includes('Nada para hoje.') && await p.locator('.hj-agora, .tk-foco, .hj-dobra, .hj-lista').count() === 0, 'sem tarefas: "Nada para hoje.", sem quadros vazios');
  check((await p.textContent('#bottom-nav a.active')).trim() === 'Hoje', 'o botão da barra de baixo se chama Hoje');

  console.log('\n[2] Ordem: agora/próxima, foco, atrasadas e hoje, caixa de entrada');
  await p.evaluate(() => {
    const t = U.today(), on = U.addDays(t, -1);
    const T = (id, title, o) => S.tasks.push({ id, title, priority: 'media', status: 'pendente', category: 'administrativo', dueDate: '', dueTime: '', createdAt: '2026-11-10T12:00:00Z', ...o });
    S.events.push({ id: 'e1', date: t, time: '10:00', title: 'Reunião de operação', reuniao: true });
    S.events.push({ id: 'e2', date: t, time: '08:00', title: 'Café com fornecedor' });
    T('p', 'Ligar para a portaria', { dueDate: t, dueTime: '11:00', dur: 30 });
    T('f1', 'Trocar câmera do portão', { dueDate: t, priority: 'urgente' });
    T('f2', 'Enviar proposta', { priority: 'alta' });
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
  check((await titulos('.fc-body strong')).join('|') === 'Trocar câmera do portão|Enviar proposta', 'Foco de hoje: as importantes');
  check((await titulos('.hj-lista .tk-grp')).join('|') === 'Atrasadas2|Resto de hoje2 tarefas · 1 compromisso', 'grupos Atrasadas (2) e Resto de hoje (o que não está em Agora, Próxima ou Foco)');
  check((await titulos('.hj-lista .tk-title')).join('|') === 'Relatório de ontem|Conferir o NVR cedo|Café com fornecedor|Buscar cabos|Organizar a van', 'atrasadas primeiro; em Hoje, por horário e depois as sem horário');
  check((await p.textContent('.hj-ev')).includes('já passou'), 'compromisso que já passou é avisado');
  const ordem = await p.evaluate(() => ['.in-tabs', '.in-carga', '.hj-agora', '.tk-foco', '.hj-lista', '[data-k=hjCaixa]'].map(s => document.querySelector(s).getBoundingClientRect().top));
  check(ordem.every((y, i) => !i || y > ordem[i - 1]), 'na tela, de cima para baixo: abas, resumo, agora, foco, lista e caixa');
  const todos = await p.evaluate(() => [...document.querySelectorAll('.hj .tk-ck')].map(e => e.dataset.id));
  check(new Set(todos).size === todos.length, 'cada tarefa aparece uma vez só');
  const cx = p.locator('[data-k=hjCaixa]');
  check((await cx.textContent()).includes('Caixa de entrada') && (await cx.locator('.hj-n').textContent()) === '2' && await cx.getAttribute('aria-expanded') === 'false' && !(await p.textContent('.hj')).includes('Rever contrato'), 'caixa de entrada recolhida, com o contador (2)');
  await p.screenshot({ path: OUT + '/hoje-1.png', fullPage: true });
  await cx.tap(); await W();
  check((await titulos('.hj-dobra .tk-title')).sort().join('|') === 'Pesquisar câmera nova|Rever contrato', 'um toque abre as sem data ali mesmo');
  await p.locator('.hj-dobra .task', { hasText: 'Rever contrato' }).locator('.tk-ck').tap(); await W();
  check((await tarefa('Rever contrato')).status === 'concluida' && (await cx.locator('.hj-n').textContent()) === '1', 'concluir na caixa: um toque, e o contador baixa');

  console.log('\n[3] Resumo de carga bate com a lista de Tarefas');
  const n = await p.locator('.in-carga b').allTextContents();
  check(n.join() === '5,6,2', `5 tarefas hoje · 6 até domingo (sem a de ontem) · 2 atrasadas → ${n.join()}`);
  for (const [i, q] of [[0, 5], [1, 6], [2, 2]]) {
    await p.locator('.in-carga button').nth(i).tap(); await W();
    const lista = await p.evaluate(() => new Set([...document.querySelectorAll('.task .tk-ck, .fc-it .tk-ck')].map(e => e.dataset.id)).size);
    check(await p.evaluate(() => location.hash) === '#tarefas' && lista === q, `tocar no número ${i + 1} abre Tarefas com as mesmas ${q}`);
    await p.evaluate(() => { App.ui.taskF = null; }); await go('dashboard');
  }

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
  check((await p.textContent('[data-k=hjFeitas]')).includes('Concluídas hoje'), 'o que foi concluído hoje fica recolhido no fim');
  await limpaAvisos(); await tap('[data-k=hjFeitas]');
  await p.locator('.hj-dobra .task.concluida', { hasText: 'Rever contrato' }).locator('.tk-ck').tap(); await W();
  check((await tarefa('Rever contrato')).status === 'pendente', '…e reabre com um toque');

  console.log('\n[5] Aba Mês');
  await limpaAvisos(); await tap('.in-tab[data-v=mes]');
  check(await p.locator('.cal-home .calx-month .calx-d').count() >= 28 && await p.locator('.hj').count() === 0 && await p.locator('.in-carga').count() === 0, 'calendário do mês inteiro, sem repetir a data e os números de hoje');
  check(Number(await p.locator('.calx-d[data-k="2026-11-11"] .calx-dots b').textContent()) >= 4 && await p.locator('.calx-d[data-k="2026-11-13"] .calx-dots i').count() === 1 && await p.locator('.calx-d[data-k="2026-11-17"] .calx-dots i').count() === 0, 'carga do dia: número, um pontinho e nada');
  await tap('.calx-d[data-k="2026-11-13"]');
  check((await titulos('.calx-day .calx-it-title')).join() === 'Vistoria de sexta', 'tocar num dia mostra as tarefas dele');
  await p.evaluate(() => window.scrollTo(0, 0)); await W();
  await p.screenshot({ path: OUT + '/hoje-2-mes.png' });
  await tap('#fab'); await p.locator(`${M} #cap-t`).fill('Levar escada'); await tap(`${M} [data-save]`);
  check((await tarefa('Levar escada')).dueDate === '2026-11-13', 'o + usa o dia escolhido no calendário');
  await limpaAvisos(); await tap('.in-tab[data-v=hoje]');
  await tap('#fab'); await p.locator(`${M} #cap-t`).fill('Ideia solta'); await tap(`${M} [data-save]`);
  check((await tarefa('Ideia solta')).dueDate === '', 'na aba Hoje, o + não usa o dia que ficou escolhido no Mês: sem data, vai para a caixa');
  await limpaAvisos(); await tap('.in-tab[data-v=mes]'); await go('tarefas'); await tap('#bottom-nav a[href="#dashboard"]');
  check(await p.locator('.in-tab.active').textContent() === 'Hoje', 'o botão Hoje da barra sempre abre a aba Hoje');

  console.log('\n[6] Agenda a um toque');
  await tap('#bottom-nav a[href="#agenda"]');
  check(await p.textContent('#page-title') === 'Agenda' && await p.locator('.ag-head').count() === 1, 'o botão Agenda abre a agenda de hoje');
  await go('dashboard');

  console.log('\n[7] Imprevisto em andamento e rotina');
  await p.evaluate(() => { S.occurrences.push({ id: 'o1', title: 'Portão travado', priority: 'urgente', status: 'pendente', date: U.today(), time: '10:00', createdAt: new Date().toISOString() }); Occ.comecar(S.occurrences[0]); }); await W();
  check(await p.locator('.hj-ag.oc', { hasText: 'Portão travado' }).count() === 1 && await p.locator('.oc-painel').count() === 0, 'imprevisto em andamento aparece em Agora (sem o quadro vermelho)');
  await limpaAvisos();

  console.log('\n[8] Cabe na tela e tem tamanho de toque');
  for (const w of [393, 360]) {
    await p.setViewportSize({ width: w, height: 873 });
    for (const v of ['hoje', 'mes']) {
      await tap(`.in-tab[data-v=${v}]`);
      const r = await p.evaluate(() => ({ larg: document.documentElement.scrollWidth, baixos: [...document.querySelectorAll('.in-topo button, .hj-dobra-b')].filter(e => e.getBoundingClientRect().height < 43.9).length }));
      check(r.larg <= w && !r.baixos, `${v} em ${w} px: sem rolar para o lado e botões com 44 px`);
    }
  }
  await p.setViewportSize({ width: 393, height: 873 }); await tap('.in-tab[data-v=hoje]');
  await p.locator('.hj-ag-tx').first().focus(); await p.keyboard.press('Enter'); await W();
  check(await p.locator(M).count() === 1 || await p.evaluate(() => location.hash) === '#agenda', 'Enter abre o item de Agora (teclado)');
  await p.keyboard.press('Escape'); await W();

  console.log('\n[9] Virada do dia com o app aberto');
  await go('dashboard'); await tap('.in-tab[data-v=mes]'); await tap('.calx-d.today');
  await p.clock.setSystemTime(new Date('2026-11-12T07:00:00-03:00')); await p.clock.runFor(6000); await W();
  check(await p.locator('.in-tab.active').textContent() === 'Hoje' && await p.textContent('.in-n') === '12', 'no dia seguinte volta para Hoje, com a data nova');
  check(await p.evaluate(() => document.querySelector('#fab').dataset.k) === '2026-11-12' && await p.evaluate(() => Cal.st('home').sel) === '2026-11-12', 'o + não fica preso em ontem');

  check(!errs.length, 'sem erros' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
