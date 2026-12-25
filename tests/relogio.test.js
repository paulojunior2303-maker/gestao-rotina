// Relógio do expediente (Agenda, no dia de hoje): escala do expediente, arcos da agenda e das tarefas, ponteiros, cartão e fora do expediente
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 393, height: 873 }, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date('2026-12-15T10:37:20-03:00') });   // terça
  await p.goto('http://localhost:8765/#agenda'); await p.waitForTimeout(700);
  const W = (ms = 300) => p.waitForTimeout(ms);

  // Sem nada com horário: só o anel, sem item inventado
  check(await p.locator('.rlx-svg').count() === 1 && await p.locator('.rlx-it').count() === 0 && await p.locator('.rlx-card').count() === 0, 'sem compromissos: relógio sem arcos e sem cartão');
  check((await p.textContent('.rlx')).includes('Nada com horário'), 'avisa que não há nada com horário');
  check(await p.locator('.rlx-svg text').evaluateAll(ts => !ts.some(t => /Bom|dia|tarde/i.test(t.textContent))), 'centro sem saudação');

  // Expediente 08:00–18:00: topo "18 · 08", números de 1 em 1 hora
  await p.evaluate(() => { S.settings.workStart = '08:00'; S.settings.workEnd = '18:00'; commit(); App.render(); }); await W();
  check((await p.textContent('.rlx-topo')).replace(/\s/g, '') === '18·08', 'início e fim juntos no topo: "18 · 08"');
  const nums = await p.locator('.rlx-num:not(.rlx-topo)').allTextContents();
  check(nums.join(',') === '09,10,11,12,13,14,15,16,17', 'números de 1 em 1 hora dentro do expediente');
  check(await p.locator('.rlx-hr.d').count() === 10 && await p.locator('.rlx-hr.n').count() === 0, 'anel dividido por hora, todo com cor de dia (08h–18h)');
  check(Math.abs(await p.evaluate(() => Relogio.ang(13 * 60)) - 180) < .01, 'ângulo = (hora − início)/(fim − início) × 360° (13h = 180°)');

  // Itens de hoje
  await p.evaluate(() => {
    const t = U.today();
    S.events.push({ id: 'ev1', date: t, time: '08:30', title: 'Reunião cedo', reuniao: true });
    S.events.push({ id: 'ev2', date: t, time: '14:00', title: 'Visita ao cliente' });
    S.events.push({ id: 'ev3', date: t, time: '19:30', title: 'Jantar' });
    S.tasks.push({ id: 'tk1', title: 'Conferir escala', dueDate: t, dueTime: '11:00', dur: 60, status: 'pendente', priority: 'media' });
    S.tasks.push({ id: 'tk2', title: 'Ligar para o fornecedor', dueDate: t, status: 'pendente', priority: 'media' });
    S.tasks.push({ id: 'tk3', title: 'Tarefa de amanhã', dueDate: U.addDays(t, 1), dueTime: '09:00', status: 'pendente', priority: 'media' });
    commit(); App.render();
  }); await W();
  check(await p.locator('.rlx-it').count() === 3, 'arcos só dos itens de hoje dentro do expediente (2 compromissos + 1 tarefa)');
  check(await p.locator('.rlx-it.agenda').count() === 2 && await p.locator('.rlx-it.tarefa').count() === 1, 'cor de agenda e cor de tarefa');
  check(await p.locator('.rlx-it.past').count() === 1 && await p.locator('.rlx-it.past[data-k="e:ev1"]').count() === 1, 'o que já passou fica apagado');
  check((await p.textContent('.rlx-fora')).includes('19:30 Jantar'), 'item fora do expediente aparece na linha "Fora do expediente"');
  // Selecionado por padrão: o próximo item do dia
  check(await p.locator('.rlx-it.sel').getAttribute('data-k') === 't:tk1' && (await p.textContent('.rlx-card')).includes('Conferir escala'), 'por padrão, o próximo item fica selecionado');
  check((await p.textContent('.rlx-card')).includes('11:00 – 12:00') && (await p.textContent('.rlx-card')).includes('daqui a 23 min'), 'cartão com horário e quanto falta');
  check(await p.locator('.rlx-card [data-act=rlxFeita]').count() === 1, 'tarefa tem "Marcar como feita"');
  // Tocar num arco
  await p.locator('.rlx-it[data-k="e:ev2"] .rlx-arc').click(); await W();
  const card = await p.textContent('.rlx-card');
  check(await p.locator('.rlx-it.sel').getAttribute('data-k') === 'e:ev2' && card.includes('Visita ao cliente') && card.includes('Agenda') && card.includes('daqui a 3h23'), 'tocar no arco seleciona e mostra o cartão');
  check(await p.locator('.rlx-card [data-act=rlxFeita]').count() === 0, 'compromisso não tem "Marcar como feita"');
  await p.locator('.rlx-it[data-k="e:ev1"] .rlx-arc').click(); await W();
  check((await p.textContent('.rlx-card')).includes('já passou'), 'item que passou: "já passou"');
  const larg = await p.evaluate(() => [getComputedStyle(document.querySelector('.rlx-it.sel .rlx-arc')).strokeWidth, getComputedStyle(document.querySelector('.rlx-it:not(.sel) .rlx-arc')).strokeWidth].map(parseFloat));
  check(larg[0] > larg[1], 'o arco selecionado fica mais grosso');
  // Marcar como feita (um toque, com Desfazer)
  await p.locator('.rlx-it[data-k="t:tk1"] .rlx-arc').click(); await W();
  await p.click('.rlx-card [data-act=rlxFeita]'); await W();
  check(await p.evaluate(() => S.tasks.find(t => t.id === 'tk1').status) === 'concluida' && await p.locator('.rlx-it[data-k="t:tk1"].past').count() === 1, '"Marcar como feita" conclui a tarefa num toque e o arco apaga');
  await p.click('.toast .link'); await W();
  check(await p.evaluate(() => S.tasks.find(t => t.id === 'tk1').status) === 'pendente', '"Desfazer" volta a tarefa');
  // Sem horário: a lista da própria Agenda (o relógio não repete)
  check(await p.locator('.ag-semhora .blk-it', { hasText: 'Ligar para o fornecedor' }).count() === 1 && await p.locator('.rlx-sem').count() === 0, 'tarefa sem horário de hoje aparece uma vez só, na lista da Agenda');
  await p.click('.ag-semhora .blk-it:has-text("Ligar para o fornecedor") .tk-ck'); await W();
  check(await p.evaluate(() => S.tasks.find(t => t.id === 'tk2').status) === 'concluida', 'um toque marca a tarefa sem horário como feita');
  const toque = await p.locator('.rlx-card .btn').first().boundingBox();
  check(toque.height >= 44, 'botões do cartão com 44 px de toque');

  // Só no dia de hoje: em outro dia da Agenda o relógio sai
  await p.evaluate(() => { App.ui.agendaDate = U.addDays(U.today(), 1); App.render(); }); await W();
  check(await p.locator('.rlx').count() === 0, 'outro dia da Agenda: sem relógio (ele é de hoje)');
  await p.evaluate(() => { App.ui.agendaDate = U.today(); App.render(); }); await W();
  await p.evaluate(() => { location.hash = '#dashboard'; }); await W();
  check(await p.locator('.rlx').count() === 0, 'a tela inicial não tem mais o relógio');
  await p.evaluate(() => { location.hash = '#agenda'; }); await W();

  // Ponteiros
  check(await p.locator('#rlx-hora').count() === 1, 'ponteiro da hora aparece dentro do expediente');
  const a1 = await p.locator('#rlx-seg').getAttribute('transform');
  await p.clock.runFor(2000);
  const a2 = await p.locator('#rlx-seg').getAttribute('transform');
  check(a1 !== a2 && /rotate\(\d+/.test(a2), 'ponteiro dos segundos anda a cada segundo');
  await p.evaluate(() => { S.settings.workStart = '06:00'; S.settings.workEnd = '10:00'; commit(); App.render(); }); await W();
  check(await p.locator('#rlx-hora').count() === 0 && await p.locator('#rlx-seg').count() === 1, 'fora do expediente: some o ponteiro da hora, os segundos continuam');

  // Expediente com mais de 12 horas: números de 2 em 2 horas; noite em azul
  await p.evaluate(() => { S.settings.workStart = '05:00'; S.settings.workEnd = '22:00'; commit(); App.render(); }); await W();
  const n2 = await p.locator('.rlx-num:not(.rlx-topo)').allTextContents();
  check(n2.length && n2.every(n => (+n - 5) % 2 === 0), 'mais de 12 horas: números de 2 em 2 horas');
  check(await p.locator('.rlx-hr.n').count() === 5 && await p.locator('.rlx-num.n').count() > 0, 'horas da noite (antes das 6h e depois das 18h) com a cor de noite');

  // Timer para quando o relógio sai da tela
  check(await p.evaluate(() => !!Relogio.timer), 'timer ligado com o relógio na tela');
  await p.evaluate(() => App.go('tarefas')); await W(); await p.clock.runFor(1500);
  check(await p.evaluate(() => Relogio.timer === null), 'timer limpo quando o relógio sai da tela');
  check(!errs.length, 'sem erros' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
