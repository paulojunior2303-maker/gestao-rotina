// Caixa de entrada: uma linha por item, deslizar (direita = hoje, esquerda = amanhã), escolher várias de uma vez, arquivar, e há quanto tempo cada item espera
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 393, height: 873 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date('2026-11-13T14:00:00-03:00') });   // sexta
  const W = (ms = 250) => p.waitForTimeout(ms), txt = async s => (await p.textContent(s)).replace(/\s+/g, ' ').trim();
  await p.goto('http://localhost:8765/'); await W(500);
  const toast = () => txt('#toast-root'), st = id => p.evaluate(i => { const x = S.tasks.find(y => y.id === i); return [x.status, x.dueDate || '', x.dueTime || '']; }, id).then(a => a.join('|'));
  await p.evaluate(() => {
    const T = (id, dias) => S.tasks.push({ id, title: 'Item ' + id, priority: 'media', status: 'pendente', dueDate: '', dueTime: '', createdAt: dias === null ? '' : new Date(Date.now() - dias * 864e5).toISOString() });
    T('a', 0); T('b', 1); T('c', 3); T('d', 40); T('e', null); commit();
  }); await W();
  await p.click('#bottom-nav a[href="#tarefas"]'); await W();
  const li = id => p.locator(`.task-list .task:has([data-act=tkEdit][data-id=${id}])`);
  const idade = async id => (await li(id).locator('.tk-idade').allTextContents()).join('');
  check([await idade('a'), await idade('b'), await idade('c'), await idade('d'), await idade('e')].join('|') === 'nova|1 d|3 d|40 d|', 'idade de cada item (sem data de criação, não inventa)');
  const alt = await p.locator('.task.cx').evaluateAll(l => l.map(e => Math.round(e.getBoundingClientRect().height)));
  check(alt.every(h => h >= 48 && h <= 60) && await p.locator('.tk-tri').count() === 0 && await li('a').locator('button').count() === 2, `uma linha por item (${alt[0]} px), só com concluir e ⋯: sem parede de botões`);
  const desliza = async (id, dx, dy = 0) => { const r = await li(id).boundingBox(), x = 200, y = r.y + r.height / 2; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 }); await p.mouse.move(x + dx, y + dy, { steps: 3 }); await p.mouse.up(); await W(400); };
  await desliza('a', 120);
  check(await st('a') === 'pendente|2026-11-13|' && await li('a').count() === 0 && /1 de hoje.*na aba Hoje/.test(await txt('.tk-conta')) && (await toast()).includes('“Item a” ficou para hoje'), `deslizar para a direita = Hoje: ${await toast()}`);
  check(await p.locator('.modal-wrap.open').count() === 0, 'deslizar não abre a edição');
  await p.click('#toast-root button'); await W();
  check(await st('a') === 'pendente||' && await li('a').count() === 1, 'Desfazer devolve para a caixa');
  await desliza('b', -120); check(await st('b') === 'pendente|2026-11-14|', 'para a esquerda = Amanhã');
  await desliza('c', 50); check(await st('c') === 'pendente||' && await p.locator('.modal-wrap.open').count() === 0, 'arrastou pouco: não muda nada');
  await desliza('c', 20, 120); check(await st('c') === 'pendente||', 'rolar a tela não é deslizar');

  // Várias de uma vez
  await p.evaluate(() => UI.limparAvisos && UI.limparAvisos()); await p.click('[data-act=cxModo]'); await W();
  check(await p.locator('.cx-barra .tk-tri button:disabled').count() === 4 && (await p.locator('.cx-barra .tk-tri').innerText()).replace(/\s+/g, ' ').trim() === 'Hoje Amanhã Seg 16/11 Arquivar', 'Escolher várias: Hoje, Amanhã, segunda (com a data) e Arquivar');
  const cx = await p.locator('.cx-barra .tk-tri').evaluate(e => { const r = [...e.children].map(x => x.getBoundingClientRect()); return { h: Math.min(...r.map(x => x.height)), w: Math.max(...r.map(x => x.right)), l: new Set(r.map(x => Math.round(x.top))).size }; });
  check(cx.h >= 44 && cx.w <= 393 && cx.l === 1, `os quatro cabem numa linha, com 44 px de toque (${JSON.stringify(cx)})`);
  await p.click('[data-act=cxMarca][data-id=c]'); await W(); await p.click('.cx-barra [data-v=semana]'); await W();
  check(await st('c') === 'pendente|2026-11-16|', 'só a escolhida foi para segunda');
  await p.click('[data-act=cxModo]'); await W(); await p.click('[data-act=cxTodas]'); await W(); await p.click('.cx-barra [data-v=hoje]'); await W();
  check((await Promise.all(['a', 'd', 'e'].map(st))).every(x => x === 'pendente|2026-11-13|') && (await toast()).includes('3 tarefas para hoje'), 'a caixa inteira para hoje em 3 toques');
  await p.click('#toast-root button'); await W(); check((await Promise.all(['a', 'd', 'e'].map(st))).every(x => x === 'pendente||'), 'um Desfazer devolve todas');
  await p.click('[data-act=cxModo]'); await W(); await p.click('[data-act=cxMarca][data-id=d]'); await W(); await p.click('.cx-barra [data-v=arq]'); await W();
  check(await st('d') === 'arquivada||' && (await toast()).includes('Arquivadas'), `Arquivar tira da caixa sem apagar: ${await toast()}`);
  check((await txt('.tk-grp.g-semdata span')) === '2', 'a caixa conta só o que falta triar (2)');
  await p.click('#toast-root button'); await W(); check(await st('d') === 'pendente||', 'Desfazer arquivamento');
  await p.evaluate(() => Actions.tkTriar({ id: 'd', v: 'arq' })); await W();

  // Onde ficam as arquivadas
  await p.evaluate(() => { App.ui.taskF = null; location.hash = '#tarefas'; App.render(); }); await W();
  check(!(await txt('.task-list')).includes('Item d'), 'arquivada não aparece nas abertas');
  await p.click('.stat-chip[data-v=arquivada]'); await W();
  check((await txt('.task-list')).includes('Arquivadas') && await p.locator('.task').count() === 1, 'aba Arquivadas mostra a tarefa');
  await p.click('[data-act=tkMore]'); await W(); await p.click('text=Desarquivar'); await W();
  check(await st('d') === 'pendente||' && await p.evaluate(() => App.ui.taskF.status) === 'abertas', 'Desarquivar devolve para a lista');
  await p.evaluate(() => { Actions.tkTriar({ id: 'd', v: 'arq' }); Tasks.form(S.tasks.find(x => x.id === 'd')); }); await W();
  await p.fill('[name=dueDate]', '2026-11-20'); await p.click('.modal .btn.primary'); await W();
  check(await st('d') === 'pendente|2026-11-20|', 'pôr um dia numa arquivada a traz de volta');
  // Persistência e sincronização
  check(await p.evaluate(() => { Actions.tkTriar({ id: 'e', v: 'arq' }); const s = Store.migrate(JSON.parse(JSON.stringify(S))); const j = Cloud.join(Cloud.split(s)); return j.tasks.find(x => x.id === 'e').status; }).catch(e => String(e)) === 'arquivada', 'sobrevive ao salvar, migrar e à nuvem');
  check(await p.evaluate(() => Reminders && S.tasks.filter(x => OPEN(x.status)).every(x => x.id !== 'e')), 'arquivada não conta como aberta');
  await p.setViewportSize({ width: 1280, height: 860 }); await p.evaluate(() => { const T = i => S.tasks.push({ id: 'pc' + i, title: 'Conferir o estoque de conectores ' + i, priority: 'media', status: 'pendente', dueDate: '', createdAt: new Date().toISOString() }); T(1); T(2); App.ui.taskF = null; commit(); location.hash = '#tarefas'; App.render(); }); await W();
  await p.click('.tk-col [data-act=cxModo]'); await W(); check(await p.evaluate(() => [...document.querySelectorAll('.tk-col .tk-tri button')].length === 4 && [...document.querySelectorAll('.tk-col .tk-tri button')].every(b => b.getBoundingClientRect().right <= b.closest('.tk-col').getBoundingClientRect().right)), 'no computador, Escolher várias cabe na coluna da caixa');
  check(!errs.length, 'sem erros ' + errs);
  await b.close();
})().catch(e => { console.error(e.message.startsWith('FALHOU') ? e.message : 'ERRO ' + e.message); process.exit(1); });
