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

  // volta ao oficial: dados intactos
  await p.goto(OFICIAL); await W(500);
  check(await p.evaluate(() => S.tasks.some(t => t.title === 'Tarefa REAL') && !S.tasks.some(t => t.title === 'Tarefa ESSENCIAL')), 'oficial continua com os próprios dados');
  check(!errs.length, 'sem erros de JavaScript ' + errs.join(' | '));
  console.log(`\nRESULTADO: ${pass} ok, ${fail} falhas`);
  await b.close();
})().catch(e => { console.error('ERRO:', e.message); process.exit(1); });
