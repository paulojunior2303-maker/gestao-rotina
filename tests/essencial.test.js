// FlowFire Essencial (python3 build.py --essencial): app à parte, só com o essencial, dados separados do oficial
const { chromium } = require('playwright');
let pass = 0, fail = 0; const check = (c, m) => { if (c) { pass++; console.log('  ok -', m); } else { fail++; console.log('  XX -', m); } };
const OFICIAL = 'http://localhost:8765/dist/gestao-rotina.html', ESS = 'http://localhost:8765/dist/gestao-rotina-essencial.html';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const W = ms => p.waitForTimeout(ms);
  const go = async h => { await p.evaluate(x => { location.hash = x; }, h); await W(300); };

  // [1] Canal e dados próprios
  await p.goto(OFICIAL); await W(500);
  await p.evaluate(() => { S.tasks.push({ id: 'real1', title: 'Tarefa REAL', status: 'pendente', priority: 'media', category: 'administrativo', createdAt: new Date().toISOString() }); commit(); });
  await p.goto(ESS); await W(600);
  check(await p.evaluate(() => CANAL_ESSENCIAL && !CANAL_TESTE && STORAGE_KEY.endsWith(':essencial')), '[1] canal Essencial com chave própria no aparelho');
  check((await p.title()).includes('FlowFire Essencial') && await p.locator('.teste-tag').count() === 0, '[1] título FlowFire Essencial, sem a marca TESTE');
  check(await p.evaluate(() => AudioDB.NAME.endsWith(':essencial')), '[1] gravações guardadas à parte');
  check(!(await p.evaluate(() => S.tasks.some(t => t.title === 'Tarefa REAL'))), '[1] começa sem os dados do oficial');
  await p.evaluate(() => { S.tasks.push({ id: 'e1', title: 'Tarefa ESSENCIAL', status: 'pendente', priority: 'media', category: 'administrativo', createdAt: new Date().toISOString() }); commit(); });
  const real = await p.evaluate(() => JSON.parse(localStorage.getItem('gestao-rotina-wibicam:v1')));
  check(real.tasks.some(t => t.title === 'Tarefa REAL') && !real.tasks.some(t => t.title === 'Tarefa ESSENCIAL'), '[1] mexer no Essencial não altera os dados do oficial');
  check(await p.evaluate(() => !Fire.supported() && !Drive.supported()), '[1] sem conta FlowFire e sem Google Drive');

  // [2] Botão "+" e Início
  await go('#dashboard');
  check(await p.locator('.dia-hero').count() === 0 && await p.locator('.eu-card').count() === 0, '[2] Início sem a data grande e sem o cartão do nome');
  check(await p.locator('.cal-home').count() === 1 && await p.locator('#bottom-nav .bn-rec').count() === 1, '[2] Início com o calendário e o botão Gravar');
  await p.evaluate(() => { S.occurrences.push({ id: 'oc1', title: 'Câmera offline', status: 'pendente', priority: 'urgente', date: U.today(), time: '09:00', createdAt: new Date().toISOString() }); commit(); });
  await go('#dashboard');
  check(await p.locator('.oc-card').count() === 1, '[2] quadro de imprevistos no Início');
  await p.locator('#fab').tap(); await W(300);
  const tipos = await p.locator('.cap-tipo').evaluateAll(els => els.map(e => e.dataset.type));
  check(JSON.stringify(tipos) === '["tarefa","imprevisto","compromisso"]', '[2] "+" só com Tarefa, Imprevisto e Compromisso: ' + tipos.join(','));
  await p.fill('.modal-wrap.open textarea', 'Visita ao cliente às 15h');
  await p.locator('.cap-tipo[data-type=compromisso]').tap(); await W(300);
  check(await p.locator('.modal-wrap.open [name=pauta]').count() === 0 && await p.locator('.modal-wrap.open [name=toAgenda]').count() === 0, '[2] Compromisso sem Pauta e sem "adicionar na agenda"');
  check(await p.inputValue('.modal-wrap.open [name=title]') === 'Visita ao cliente às 15h' && await p.inputValue('.modal-wrap.open [name=time]') === '15:00', '[2] Compromisso já vem com o texto e o horário');
  await p.click('.modal-wrap.open [data-submit]'); await W(300);
  check(await p.evaluate(() => S.events.some(e => e.title.startsWith('Visita ao cliente') && !e.reuniao)), '[2] Compromisso salvo');

  // [3] Tarefas: sem Foco de hoje, sem Rápidas e sem "tarefa grande"; ficam Por dia/Por prioridade e Filtros
  await p.evaluate(() => {
    const t = U.today(), base = { category: 'administrativo', status: 'pendente', createdAt: new Date().toISOString(), startDate: t, dueDate: t };
    S.tasks.push({ ...base, id: 'u1', title: 'Urgente do dia', priority: 'urgente', dueTime: '10:00', dur: 90 });
    S.tasks.push({ ...base, id: 'r1', title: 'Coisa rápida', priority: 'media', dueTime: '11:00', dur: 10 });
    commit();
  });
  await go('#tarefas');
  check(await p.locator('.tk-foco').count() === 0, '[3] sem Foco de hoje em Tarefas');
  check(await p.locator('.g-rapidas').count() === 0 && await p.locator('.tk-grande').count() === 0, '[3] sem grupo de Rápidas e sem marca de tarefa grande');
  check(await p.locator('.task', { hasText: 'Urgente do dia' }).count() === 1 && await p.locator('.task', { hasText: 'Coisa rápida' }).count() === 1, '[3] as duas tarefas aparecem na lista');
  check(await p.locator('.tk-visao').count() === 1 && await p.locator('[data-act=tkFiltros]').count() === 1, '[3] ficam a troca Por dia/Por prioridade e o botão Filtros');
  await go('#dashboard');
  check(await p.locator('.tk-foco').count() === 0, '[3] sem Foco de hoje no Início');

  // volta ao oficial: dados intactos
  await p.goto(OFICIAL); await W(500);
  check(await p.evaluate(() => S.tasks.some(t => t.title === 'Tarefa REAL') && !S.tasks.some(t => t.title === 'Tarefa ESSENCIAL')), 'oficial continua com os próprios dados');
  check(!errs.length, 'sem erros de JavaScript ' + errs.join(' | '));
  console.log(`\nRESULTADO: ${pass} ok, ${fail} falhas`);
  await b.close();
})().catch(e => { console.error('ERRO:', e.message); process.exit(1); });
