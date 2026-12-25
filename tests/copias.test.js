// Cópias de segurança automáticas (js/copias.js): cópia do dia, antes de receber/apagar/restaurar, limites, restaurar e baixar.
const OUT = require('path').join(__dirname, 'output'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
let pass = 0, fail = 0; const check = (c, m) => { if (c) { pass++; console.log('  ok -', m); } else { fail++; console.log('  XX -', m); } };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const W = (ms = 350) => p.waitForTimeout(ms), M = '.modal-wrap.open';
  const tap = async sel => { await p.locator(sel).first().tap(); await W(); };
  const lista = () => p.evaluate(() => Copias.listar());
  const titulos = () => p.evaluate(() => S.tasks.map(t => t.title).sort().join('|'));
  const nova = (id, title) => p.evaluate(([id, title]) => { S.tasks.push({ id, title, status: 'pendente', priority: 'media', category: 'equipe', createdAt: new Date().toISOString() }); commit(); }, [id, title]);
  const config = async () => { await p.evaluate(() => { location.hash = '#config'; }); await W(); };

  console.log('\n[1] Cópia do dia');
  await p.clock.install({ time: new Date('2026-11-11T09:00:00-03:00') });
  await p.goto('http://localhost:8765/'); await W(700);
  check((await lista()).length === 0, 'app vazio: nada para guardar');
  await p.evaluate(() => { S.settings.ia.key = 'CHAVE-SECRETA'; }); await nova('t1', 'Primeira tarefa');
  await p.reload(); await W(700);
  let l = await lista();
  check(l.length === 1 && l[0].motivo === 'dia' && l[0].resumo === '1 tarefa', 'ao abrir, guarda a cópia do dia sozinho');
  check(!(await p.evaluate(async id => JSON.stringify(await Copias.ler(id)), l[0].id)).includes('CHAVE-SECRETA'), 'a chave da IA não vai na cópia');
  await nova('t2', 'Segunda tarefa'); await p.reload(); await W(700);
  check((await lista()).length === 1, 'só uma por dia');

  console.log('\n[2] Apagar tudo tem volta');
  await config(); await tap('[data-act=dataReset]'); await tap(`${M} [data-yes]`); await W();
  check(await titulos() === '' && (await lista())[0].motivo === 'apagar', 'apaga tudo e guarda antes uma cópia');
  await config(); await tap('[data-act=cpVer]');
  check(await p.locator(`${M} .cp-lista li`).count() === 2 && (await p.textContent(`${M} .cp-lista li`)).includes('Antes de apagar tudo · 2 tarefas'), 'a lista diz o que é cada cópia e o que tem nela');
  check(await p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.querySelector('.modal-wrap.open .modal').scrollWidth)) <= 393, 'a lista cabe em 393 px');
  check(await p.$$eval(`${M} .cp-lista button`, bs => bs.every(x => x.getBoundingClientRect().height >= 40)), 'botões da lista fáceis de tocar');
  await p.screenshot({ path: OUT + '/copias-lista.png' });
  const [dl] = await Promise.all([p.waitForEvent('download'), p.locator(`${M} .cp-lista [data-b]`).first().tap()]);
  check(dl.suggestedFilename() === 'backup-gestao-rotina_2026-11-11.json', 'dá para baixar uma cópia como arquivo');
  await tap(`${M} .cp-lista [data-r]`); await tap(`${M} [data-yes]`); await W();
  check(await titulos() === 'Primeira tarefa|Segunda tarefa', 'restaurar traz as tarefas de volta');
  await p.reload(); await W(700); check(await titulos() === 'Primeira tarefa|Segunda tarefa', 'continuam depois de reabrir');

  console.log('\n[3] Receber backup guarda antes o que estava aqui');
  await nova('t3', 'Terceira tarefa');
  await p.evaluate(() => { S.settings.ia.key = 'OUTRA-CHAVE'; commit(); const d = Store.defaults(); d.tasks = [{ id: 'z', title: 'Do backup', status: 'pendente', priority: 'media', category: 'equipe', createdAt: '2026-11-01T10:00:00Z' }]; Transfer.confirmImport(d); }); await W();
  await tap(`${M} [data-yes]`); await W();
  l = await lista();
  check(await titulos() === 'Do backup' && l[0].motivo === 'receber' && l[0].resumo === '3 tarefas', 'cópia "Antes de receber dados" com as 3 tarefas anteriores');
  await p.evaluate(async id => Copias.restaurar((await Copias.listar()).find(x => x.id === id)), l[0].id); await W(); await tap(`${M} [data-yes]`); await W();
  check(await titulos() === 'Primeira tarefa|Segunda tarefa|Terceira tarefa' && (await lista())[0].motivo === 'restaurar', 'restaurar também tem volta');
  check(await p.evaluate(() => S.settings.ia.key) === 'OUTRA-CHAVE', 'restaurar mantém a chave da IA do aparelho');

  console.log('\n[4] Limites');
  await p.evaluate(async () => { for (let i = 0; i < 14; i++) { S.tasks[0].title = 'x' + i; await Copias.guardar('apagar'); } for (let i = 0; i < 8; i++) { S.tasks[0].title = 'j' + i; await Copias.guardar('juntar'); } });
  l = await lista(); const n = m => l.filter(x => m.includes(x.motivo)).length;
  check(n(['apagar', 'receber', 'restaurar']) === 10 && n(['juntar']) === 5 && n(['dia']) === 1, 'guarda as 10 últimas "antes de…" e 5 junções, sem apagar a cópia do dia');
  check(await p.evaluate(async () => (await Copias.op('readonly', (i, d) => d.count())) === (await Copias.listar()).length), 'o conteúdo das cópias antigas sai junto');
  for (let d = 12; d <= 20; d++) { await p.clock.setFixedTime(new Date(`2026-11-${d}T09:00:00-03:00`)); await p.evaluate(async d => { S.tasks[0].title = 'dia ' + d; await Copias.diaria(); }, d); }
  l = await lista(); check(l.filter(x => x.motivo === 'dia').length === 7, 'ficam as cópias dos últimos 7 dias');

  console.log('\n[5] Sem lugar para guardar a cópia');
  await p.evaluate(() => { Copias.guardar = () => Promise.reject(new Error('cheio')); }); await config();
  const antes = await titulos();
  await tap('[data-act=dataReset]'); await tap(`${M} [data-yes]`);
  check((await p.textContent(`${M} .confirm-msg`)).includes('não dá para voltar atrás') && await titulos() === antes, 'avisa e não apaga nada sem confirmar de novo');
  await tap(`${M} [data-no]`); check(await titulos() === antes, 'cancelar mantém os dados');

  check(!errs.length, 'sem erros de JavaScript ' + errs.join(' | '));
  console.log(`\nRESULTADO: ${pass} ok, ${fail} falhas`);
  await b.close();
})().catch(e => { console.error('ERRO:', e.message); process.exit(1); });
