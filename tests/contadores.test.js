// Contadores coerentes: o topo bate com as seções, "até domingo" diz o período e a atividade de exemplo não conta em nada
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 393, height: 873 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date('2026-11-13T14:00:00-03:00') });   // sexta
  const W = (ms = 250) => p.waitForTimeout(ms), txt = async s => (await p.textContent(s)).replace(/\s+/g, ' ').trim();
  await p.goto('http://localhost:8765/'); await W(500);
  check(await p.evaluate(() => S.routine.length === 1 && /\(exemplo\)$/.test(S.routine[0].title)), 'instalação nova: a rotina tem só a atividade de exemplo');
  check(!(await p.textContent('.hj')).includes('exemplo'), 'o exemplo não aparece na lista de Hoje');
  await p.evaluate(() => {
    const t = U.today(), T = (id, n, h) => S.tasks.push({ id, title: 'Tarefa ' + id, priority: 'media', status: 'pendente', dueDate: U.addDays(t, n), dueTime: h || '', dur: h ? 30 : 0, createdAt: '' });
    T('ontem', -1); T('h1', 0, '16:00'); T('h2', 0, '17:00'); T('h3', 0); T('sab', 1); T('dom', 2); T('seg', 3);
    S.events.push({ id: 'e', date: t, time: '17:30', title: 'Visita' });
    commit();
  }); await W();
  check(await txt('.in-resumo') === '4 hoje · 1 atrasada' && await p.locator('.hj-lista > .task').count() === 4 && await p.locator('.hj-atr .task').count() === 1, `topo: ${await txt('.in-resumo')} = as linhas da tela (3 tarefas, 1 compromisso e a atrasada)`);
  check((await txt('.task.prox')).includes('Tarefa h1'), 'a próxima fica destacada no lugar dela');
  await p.evaluate(() => Actions.goTasks({ status: 'abertas', period: 'semana' })); await W();
  check(await p.locator('.task').count() === 2 && (await txt('.tk-emhoje')).startsWith('3 tarefas de hoje') && (await p.locator('select[data-k=period] option:checked').textContent()) === 'De hoje até domingo', '"até domingo" abre as mesmas 5: 2 na lista e 3 que estão em Hoje');
  await p.evaluate(() => { App.ui.taskF = null; location.hash = '#dashboard'; }); await W();
  // Atrasada dentro do próprio horário (pausada): continua na faixa vermelha, e diz que é agora
  await p.evaluate(() => { S.tasks.push({ id: 'pz', title: 'Tarefa pausada', priority: 'media', status: 'pendente', pausada: true, tempo: 60000, dueDate: U.today(), dueTime: '13:45', dur: 30, createdAt: '' }); commit(); }); await W();
  check((await txt('.in-resumo')).endsWith('2 atrasadas') && await p.locator('.hj-atr .task').count() === 2, '2 no topo, 2 na faixa');
  check(/Agora.*Tarefa pausada.*venceu hoje.*pausada/.test(await txt('.hj-atr .task.agora')), `linha: ${await txt('.hj-atr .task.agora')}`);
  await p.evaluate(() => { S.tasks = S.tasks.filter(x => x.id !== 'pz'); S.events.push({ id: 'velho', date: U.today(), time: '09:00', title: 'Visita cedo' }); commit(); }); await W();
  check((await txt('.in-resumo')) === '4 hoje · 1 atrasada' && /Concluídas e já passadas ?1/.test(await txt('[data-k=hjFeitas]')), 'compromisso que já passou não conta como "hoje": vai para o fim');
  // Agenda: o exemplo já passou do horário (08:30) e não conta
  await p.evaluate(() => { location.hash = '#agenda'; }); await W();
  const ag = await p.textContent('.ag-day');
  check(ag.includes('(exemplo)') && await p.locator('.blk .demo-badge').count() === 1, 'na linha do tempo o exemplo aparece com o selo EXEMPLO');
  check(await p.locator('.ag-day .a-red').count() === 0 && await p.locator('.blk:not(.blk-it).late').count() === 0, '…mas não conta como atrasado nem no total');
  check(await p.evaluate(() => { const k = U.today(); return D.progress(k).total === 0 && Capture.plano(k, 8 * 60, 9 * 60).mudam.every(i => i.tipo === 'tarefa') && Cal.batem(k, { start: '08:30', end: '09:00' }).length === 0; }), 'nem entra em conflito ou é empurrado');
  await p.evaluate(() => Agenda.abrir('2026-11-16')); await W();
  check((await txt('[data-k=mesRot]')).includes('Só a atividade de exemplo'), `Mês: ${await txt('[data-k=mesRot]')}`);
  await p.evaluate(() => { location.hash = '#agenda'; }); await W();
  await p.evaluate(() => { S.routine[0].title = 'Alinhamento com a equipe'; S.days = {}; commit(); }); await W();
  check((await txt('.in-resumo')).startsWith('5 hoje') && /passou do horário/.test(await txt('.hj-ev.t-rotina')), 'editou o nome (virou atividade de verdade): passa a contar');
  // Domingo: "até domingo" vai até o próximo
  check(await p.evaluate(() => Cal.ateDomingo('2026-11-15') === '2026-11-22' && Cal.ateDomingo('2026-11-14') === '2026-11-15'), 'no domingo, vale até o domingo seguinte');
  check(!errs.length, 'sem erros ' + errs);
  await b.close();
})().catch(e => { console.error(e.message.startsWith('FALHOU') ? e.message : 'ERRO ' + e.message); process.exit(1); });
