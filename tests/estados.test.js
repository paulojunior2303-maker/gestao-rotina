// Estados sem ambiguidade: em execução (▶ e há quanto tempo), pausada (sempre escrito) e concluída (✓) nunca se confundem
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 393, height: 873 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date('2026-11-13T14:00:00-03:00') });
  const W = (ms = 250) => p.waitForTimeout(ms), txt = async s => (await p.textContent(s)).replace(/\s+/g, ' ').trim();
  const anda = async min => { await p.clock.fastForward(min * 60000); await W(); };
  const ir = async h => { await p.evaluate(x => { App.ui.taskF = null; location.hash = '#' + x; }, h); await W(); };
  await p.goto('http://localhost:8765/'); await W(500);
  await p.evaluate(() => {
    const T = (id, h, o) => S.tasks.push({ id, title: 'Tarefa ' + id, priority: 'media', status: 'pendente', dueDate: U.today(), dueTime: h || '', dur: h ? 30 : 0, createdAt: '', ...o });
    T('a', '16:00'); T('b', '17:00'); T('c'); T('velha', '', { status: 'andamento' }); T('feita', '', { status: 'concluida', completedAt: new Date().toISOString() }); commit();
  });
  const ck = (id, onde = '#view') => p.locator(`${onde} .tk-ck[data-id=${id}]`).first().evaluate(e => ({ svg: e.innerHTML, bg: getComputedStyle(e).backgroundColor + getComputedStyle(e).backgroundImage, rot: e.getAttribute('aria-label') }));
  await ir('dashboard');
  await p.click('.tk-ini[data-id=c]'); await W();
  const play = 'M7 4v16l13-8z', certo = await p.evaluate(() => U.icon('check', 1).match(/ d="([^"]+)/)[1]);
  const run = await ck('c');
  check(run.svg.includes(play) && !run.svg.includes(certo) && /rgba\(0, 0, 0, 0\)none/.test(run.bg), 'em execução: ▶ no círculo, sem ✓ e sem preenchimento de concluída');
  check(/em execução/i.test(run.rot) && /concluir/i.test(run.rot), `o leitor de tela diz o estado e o que o toque faz: ${run.rot}`);
  const linha = async id => (await txt(`.task:has([data-act=tkEdit][data-id=${id}]), .hj-ag:has([data-act=tkEdit][data-id=${id}])`)).toLowerCase();
  check((await linha('c')).includes('em execução · começou agora'), `logo ao começar: ${await linha('c')}`);
  check(!/começou|há/.test(await linha('velha')), 'a que já estava em execução antes desta versão não ganha tempo inventado');
  await anda(12); check((await linha('c')).includes('em execução há 12 min'), 'o tempo anda sozinho: há 12 min');
  await p.click('.tk-pausa[data-id=c]'); await W(); await anda(30);
  check((await linha('c')).includes('pausada · 12 min feitos'), 'pausada: escrito, com o tempo já feito, e o relógio para');
  await p.click('.tk-retoma[data-id=c]'); await W(); await anda(3);
  check((await linha('c')).includes('em execução há 15 min'), 'retomar continua a conta (12 + 3)');
  await ir('dashboard');
  check((await p.locator('.hj-ag', { hasText: 'Tarefa c' }).textContent()).replace(/\s+/g, ' ').includes('Em execução há 15 min'), 'em Hoje também');
  await p.locator('.tk-ck[data-id=c]').first().click(); await W();
  check(await p.evaluate(() => S.tasks.find(x => x.id === 'c').status) === 'concluida', 'o círculo com ▶ continua concluindo em 1 toque');
  await p.click('#toast-root button'); await W();
  check((await p.locator('.hj-ag', { hasText: 'Tarefa c' }).textContent()).includes('há 15 min'), 'Desfazer conclusão devolve com o tempo');
  // Pausada que vira a Próxima
  await p.evaluate(() => { const x = S.tasks.find(y => y.id === 'a'); Tasks.setStatus(x, 'andamento'); commit(); }); await anda(5);
  await p.evaluate(() => { Actions.tkPausar({ id: 'a' }); }); await W();
  const px = await txt('.hj-ag.prox');
  check(px.includes('Tarefa a') && px.includes('pausada'), `pausada também no cartão Próxima: ${px}`);
  check(await p.locator('#view [data-act=tkEdit][data-id=a]').count() === 1, 'a Próxima não aparece de novo na lista do dia');
  check((await txt('.tk-grp.g-hoje')).startsWith('Resto de hoje'), '…e a lista diz que é o resto');
  check((await ck('c', '.hj-agora')).svg.includes(play), 'em execução com ▶ no círculo também em Agora');
  await p.evaluate(() => { S.tasks.find(y => y.id === 'a').dueDate = U.addDays(U.today(), 1); commit(); Agenda.abrir(U.addDays(U.today(), 1)); }); await W();
  check((await txt('.calx-it[data-id=a]')).includes('pausada'), 'Mês: mesmos sinais');
  // Concluída e tarefa que se repete
  check(await p.evaluate(() => { const x = S.tasks.find(y => y.id === 'b'); x.repeat = 'todo'; Tasks.setStatus(x, 'andamento'); x.tempo = 600000; const n = Tasks.setStatus(x, 'concluida'); return !n.tempo && !n.iniciada && !x.iniciada && x.tempo >= 600000; }), 'a próxima repetição começa do zero');
  check(!errs.length, 'sem erros ' + errs);
  await b.close();
})().catch(e => { console.error(e.message.startsWith('FALHOU') ? e.message : 'ERRO ' + e.message); process.exit(1); });
