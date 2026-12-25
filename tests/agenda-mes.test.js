// Agenda e Mês mais simples: uma linha do tempo só (sem relógio nem régua repetindo o dia), Mês com pontinhos/contador e o dia logo embaixo
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch(), errs = [];
  const nova = async (w, h, tela = {}) => {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', ...tela })).newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date('2026-11-13T14:00:00-03:00') });
    await p.goto('http://localhost:8765/'); await p.waitForTimeout(400);
    await p.evaluate(() => {
      const t = U.today(), T = (id, n, h, o) => S.tasks.push({ id, title: 'Tarefa ' + id, priority: 'media', status: 'pendente', dueDate: U.addDays(t, n), dueTime: h || '', dur: h ? 30 : 0, createdAt: '', ...o });
      S.routine = [{ id: 'r', title: 'Conferir chamados', start: '09:00', end: '10:00', category: 'operacional', days: [1, 2, 3, 4, 5] }]; S.days = {};
      T('a', 0, '16:00'); T('b', 0, '17:00'); T('c', 0); T('ontem', -1); T('seg1', 3, '10:00'); T('seg2', 3); T('feita', 0, '08:00', { status: 'concluida', completedAt: new Date().toISOString() });
      for (let i = 0; i < 12; i++) T('m' + i, 10);
      S.events.push({ id: 'ev', date: t, time: '11:00', title: 'Visita' }, { id: 'noite', date: t, time: '19:30', title: 'Jantar' }); commit();
    }); await p.waitForTimeout(250);
    return p;
  };
  const p = await nova(393, 873, { isMobile: true, hasTouch: true }), W = (ms = 300) => p.waitForTimeout(ms), txt = async s => (await p.textContent(s)).replace(/\s+/g, ' ').trim();
  // Agenda
  await p.tap('#bottom-nav a[href="#agenda"]'); await W();
  check(await p.locator('.rlx, .rail').count() === 0, 'Agenda sem relógio e sem régua: só a semana e a linha do tempo');
  const y = await p.evaluate(() => ({ dia: document.querySelector('.ag-head').getBoundingClientRect().top, linha: document.querySelector('.timeline .blk').getBoundingClientRect().top }));
  check(y.dia < 300 && y.linha < 520, `o dia aparece sem rolar (cabeçalho em ${Math.round(y.dia)} px, primeiro item em ${Math.round(y.linha)} px)`);
  const tl = (await p.locator('.timeline .blk-title').allTextContents()).map(x => x.trim());
  check(['Visita', 'Jantar', 'Tarefa a', 'Tarefa b', 'Tarefa c', 'Conferir chamados'].every(x => tl.filter(y => y === x).length === 1), 'tudo o que o relógio mostrava está na linha do tempo, uma vez só (inclusive fora do expediente)');
  check(await p.locator('.ag-agora').count() === 1, 'a hora atual continua marcada na linha do tempo');
  // As contas do relógio seguem para o widget do Android
  check(await p.evaluate(() => { const w = Widget.dados(); return w.exp.s === 480 && w.exp.e === 1080 && w.dias[0].it.length === 5; }), 'o widget Relógio da agenda recebe os mesmos itens de antes');
  check(await p.evaluate(() => { const i = Relogio.itens().find(x => x.id === 'a'); return Relogio.falta(i, 900) === 'daqui a 1h' && Relogio.falta(i, 965) === 'acontecendo agora' && Relogio.falta(i, 1000) === 'já passou'; }), 'quanto falta: daqui a 1h, acontecendo agora, já passou');
  // Mês
  await p.evaluate(() => { location.hash = '#dashboard'; }); await W(); await p.tap('.in-tab[data-v=mes]'); await W();
  const mes = await p.evaluate(() => { const li = [...document.querySelectorAll('.calx-day .calx-it')].map(e => e.getBoundingClientRect()), nav = document.querySelector('#bottom-nav').getBoundingClientRect().top; return { visiveis: li.filter(r => r.bottom <= nav).length, topo: li[0].top, toque: Math.min(...[...document.querySelectorAll('.calx-d')].map(e => e.getBoundingClientRect().height)) }; });
  check(mes.visiveis >= 3 && mes.toque >= 44, `as tarefas do dia aparecem sem rolar: ${mes.visiveis} à vista, a primeira em ${Math.round(mes.topo)} px; dia com ${Math.round(mes.toque)} px de toque`);
  const carga = k => p.locator(`.calx-d[data-k="${k}"] .calx-dots`).evaluate(e => ({ n: e.querySelectorAll('i').length, q: (e.querySelector('b') || {}).textContent || '', late: e.querySelectorAll('i.late').length }));
  const seg = await carga('2026-11-16'), cheio = await carga('2026-11-23'), ontem = await carga('2026-11-12');
  check(seg.n === 2 && !seg.q && cheio.q === '12' && cheio.n === 0 && ontem.late === 1, 'pontinhos até 3 itens, número a partir de 4, vermelho no atrasado');
  check(await p.locator('.cal-home .calx-chip').count() === 0, 'sem rótulos cortados');
  await p.tap('.calx-d[data-k="2026-11-23"]'); await W(); await p.tap('#fab'); await W(400);
  check(/23\/11/.test(await txt('.modal')), '+ no dia tocado: a data aparece no diálogo');
  await p.fill('#cap-t', 'Conferir extintores'); await p.click('.modal .btn.primary'); await W();
  check(await p.evaluate(() => S.tasks.find(x => x.title === 'Conferir extintores').dueDate) === '2026-11-23', 'e a tarefa vai para o dia tocado');
  // Computador
  const pc = await nova(1280, 860); await pc.evaluate(() => Actions.inTab({ v: 'mes' })); await pc.waitForTimeout(250);
  check(await pc.locator('.calx-chip').count() === 0 && await pc.locator('.calx-d[data-k="2026-11-16"] .calx-dots').isVisible(), 'no computador também: pontinhos, sem rótulos cortados');
  check(await pc.evaluate(() => { const e = document.querySelector('.calx-day .calx-it').getBoundingClientRect(), g = document.querySelector('.calx-grid').getBoundingClientRect(); return e.left > g.right && g.bottom < 860; }), 'mês inteiro na tela, com o dia ao lado');
  check(!errs.length, 'sem erros ' + errs);
  await b.close();
})().catch(e => { console.error(e.message.startsWith('FALHOU') ? e.message : 'ERRO ' + e.message); process.exit(1); });
