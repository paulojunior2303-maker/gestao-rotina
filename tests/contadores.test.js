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
  check(!(await p.textContent('.hj')).includes('exemplo'), 'o exemplo não aparece em Agora/Próxima de Hoje');
  await p.evaluate(() => {
    const t = U.today(), T = (id, n, h) => S.tasks.push({ id, title: 'Tarefa ' + id, priority: 'media', status: 'pendente', dueDate: U.addDays(t, n), dueTime: h || '', dur: h ? 30 : 0, createdAt: '' });
    T('ontem', -1); T('h1', 0, '16:00'); T('h2', 0, '17:00'); T('h3', 0); T('sab', 1); T('dom', 2); T('seg', 3);
    S.events.push({ id: 'e', date: t, time: '17:30', title: 'Visita' });
    commit();
  }); await W();
  check(await txt('.in-carga') === '3 tarefas hoje 5 até domingo 1 atrasada', `topo: ${await txt('.in-carga')} (até domingo = de hoje a domingo, sem a de ontem nem a de segunda)`);
  check((await txt('.tk-grp.g-hoje')).startsWith('Resto de hoje') && (await txt('.tk-grp.g-hoje')).endsWith('2 tarefas · 1 compromisso') && (await txt('.hj-ag.prox')).includes('Tarefa h1'), `seção: ${await txt('.tk-grp.g-hoje')}; com a Próxima são as 3 do topo`);
  for (const [i, n] of [[0, 3], [1, 5], [2, 1]]) {
    await p.locator('.in-carga button').nth(i).click(); await W();
    check(await p.locator('.task').count() === n, `tocar no número ${i + 1} abre as mesmas ${n}`);
    if (i === 1) check((await p.locator('select[data-k=period] option:checked').textContent()) === 'De hoje até domingo', 'o filtro diz o período');
    await p.evaluate(() => { App.ui.taskF = null; location.hash = '#dashboard'; }); await W();
  }
  // Atrasada que está em Agora/Próxima (pausada): o cartão diz "atrasada" e a seção vira "Outras atrasadas", para os números baterem
  await p.evaluate(() => { S.tasks.push({ id: 'pz', title: 'Tarefa pausada', priority: 'media', status: 'pendente', pausada: true, tempo: 60000, dueDate: U.today(), dueTime: '13:45', dur: 30, createdAt: '' }); commit(); }); await W();
  check((await txt('.in-carga')).endsWith('2 atrasadas') && (await txt('.tk-grp.g-atrasadas')) === 'Outras atrasadas1', `2 no topo: 1 no cartão e ${await txt('.tk-grp.g-atrasadas')}`);
  check(/^Agora · atrasada · pausada/.test(await txt('.hj-ag:not(.prox) .hj-tag')), `cartão: ${await txt('.hj-ag:not(.prox) .hj-tag')}`);
  await p.evaluate(() => { S.tasks.find(x => x.id === 'pz').status = 'andamento'; commit(); }); await W();
  check((await txt('.hj-ag .hj-tag')).includes('atrasada'), 'em execução e atrasada também diz');
  await p.evaluate(() => { S.tasks = S.tasks.filter(x => x.id !== 'pz'); commit(); }); await W();
  check((await txt('.tk-grp.g-atrasadas')) === 'Atrasadas1' && !(await txt('.hj-ag')).includes('atrasada'), 'sem atrasada no cartão, volta a "Atrasadas"');
  // Agenda: o exemplo já passou do horário (08:30) e não conta
  await p.evaluate(() => { location.hash = '#agenda'; }); await W();
  const ag = await p.textContent('.ag-day');
  check(ag.includes('(exemplo)') && await p.locator('.blk .demo-badge').count() === 1, 'na Agenda o exemplo aparece com o selo EXEMPLO');
  check(!/atrasad|passou do horário|de 1 atividade/i.test(await txt('.ag-head')) && await p.locator('.ag-day .a-red').count() === 0 && await p.locator('.blk:not(.blk-it).late').count() === 0, `…mas não conta como atrasado nem no total: ${await txt('.ag-head p')}`);
  check(await p.evaluate(() => { const k = U.today(); return D.progress(k).total === 0 && Capture.plano(k, 8 * 60, 9 * 60).mudam.every(i => i.tipo === 'tarefa') && Cal.batem(k, { start: '08:30', end: '09:00' }).length === 0; }), 'nem entra em conflito ou é empurrado');
  check((await txt('.ag-head p')).startsWith('Na rotina, só a atividade de exemplo'), `o resumo não diz "nenhuma" com o exemplo na lista: ${await txt('.ag-head p')}`);
  await p.evaluate(() => { location.hash = '#dashboard'; Actions.inTab({ v: 'mes' }); }); await W();
  check((await txt('.calx-agenda')).includes('Só a atividade de exemplo'), `Mês: ${await txt('.calx-agenda')}`);
  await p.evaluate(() => { location.hash = '#agenda'; }); await W();
  await p.evaluate(() => { S.routine[0].title = 'Alinhamento com a equipe'; S.days = {}; commit(); }); await W();
  check((await txt('.ag-head p')).includes('0 de 1 atividade'), 'editou o nome (virou atividade de verdade): passa a contar');
  // Domingo: "até domingo" vai até o próximo
  check(await p.evaluate(() => Cal.ateDomingo('2026-11-15') === '2026-11-22' && Cal.ateDomingo('2026-11-14') === '2026-11-15'), 'no domingo, vale até o domingo seguinte');
  check(!errs.length, 'sem erros ' + errs);
  await b.close();
})().catch(e => { console.error(e.message.startsWith('FALHOU') ? e.message : 'ERRO ' + e.message); process.exit(1); });
