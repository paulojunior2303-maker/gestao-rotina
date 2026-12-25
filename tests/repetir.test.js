// Repetir direto no "+": todo dia, dias úteis, dias escolhidos… e o selo de repetida em todas as listas
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date('2026-11-13T14:00:00-03:00') });   // sexta
  const M = '.modal-wrap:last-child', W = (ms = 250) => p.waitForTimeout(ms), txt = async s => (await p.textContent(s)).replace(/\s+/g, ' ').trim();
  await p.goto('http://localhost:8765/'); await W(500);
  const abrir = async t => { await p.tap('#fab'); await W(); if (t) { await p.fill('#cap-t', t); await W(100); } };
  const toque = async s => { await p.tap(`${M} ${s}`); await W(100); }, op = v => toque(`[data-rep="${v}"]`), dia = d => toque(`[data-dia="${d}"]`);
  const salvar = async () => { await p.tap(`${M} [data-save]`); await W(); return p.evaluate(() => { const x = S.tasks[S.tasks.length - 1]; return [x.title, x.repeat, (x.repeatDias || []).join(), x.dueDate, x.dueTime].join('|'); }); };
  const lido = () => txt(`${M} .cap-lido`);

  await abrir('Regar as plantas');
  check(await p.locator(`${M} [data-reps]`).textContent().then(t => t.trim()) === 'Repetir' && await p.locator(`${M} [data-rep]`).count() === 0, 'chip Repetir à vista, com as opções recolhidas');
  check((await p.locator(`${M} [data-reps]`).boundingBox()).height >= 44, 'chip com 44 px');
  await toque('[data-reps]');
  check((await p.locator(`${M} [data-rep]`).allTextContents()).join(' | ') === 'Não repete | Todo dia | Dias úteis | Dias da semana | Toda semana | A cada 2 semanas | Todo mês', 'opções, com "Todo dia" separado de "Dias úteis"');
  await op('todo');
  check((await lido()).includes('hoje, sexta-feira, 13 de novembro') && /repete todo dia, inclusive fim de semana/.test(await lido()), `a prévia mostra: ${await lido()}`);
  check((await txt(`${M} [data-reps]`)) === 'Todo dia', 'o chip diz o que está marcado');
  check(await salvar() === 'Regar as plantas|todo||2026-11-13|', 'salvou todo dia, começando hoje');

  // Dias escolhidos
  await abrir('Conferir gravador às 9h'); await toque('[data-reps]'); await op('dias');
  check(await p.locator(`${M} [data-dia]`).count() === 7 && await p.locator(`${M} [data-dia].on`).count() === 1, 'sete dias para marcar, com o dia em que ela começaria já marcado (9h de hoje já passou: sábado)');
  const cx = await p.locator(`${M} .rep-dias`).evaluate(e => [...e.children].map(x => x.getBoundingClientRect())).then(l => ({ h: Math.min(...l.map(r => r.height)), w: Math.min(...l.map(r => r.width)), linhas: new Set(l.map(r => Math.round(r.top))).size }));
  check(cx.h >= 44 && cx.w >= 40 && cx.linhas === 1, `sete dias numa linha, bons de tocar (${Math.round(cx.w)}×${Math.round(cx.h)})`);
  await dia(6); check(await p.locator(`${M} [data-dia].on`).count() === 1, 'o último dia marcado não desmarca (senão não haveria repetição)');
  await dia(1);
  check((await lido()).includes('amanhã, sábado, 14 de novembro, das 09:00') && (await lido()).includes('repete toda seg e sáb'), `começa no primeiro dia marcado: ${await lido()}`);
  check(await salvar() === 'Conferir gravador|dias|1,6|2026-11-14|09:00', 'salvou seg e sáb');

  // Texto e chip conversam; o toque vale mais que o texto
  await abrir('Mandar relatório toda segunda às 10h');
  check((await txt(`${M} [data-reps]`)) === 'Toda semana', 'repetição escrita no texto já aparece no chip');
  await toque('[data-reps]'); await op('');
  check(!(await lido()).includes('repete') && (await txt(`${M} [data-reps]`)) === 'Repetir', '"Não repete" vence o texto');
  await op('mensal'); await p.fill('#cap-t', 'Mandar relatório toda segunda às 10h ao gerente'); await W(100);
  check((await lido()).includes('repete todo mês'), 'continuar escrevendo não perde a escolha');
  await p.keyboard.press('Escape'); await W();
  await abrir('Fechar caixa amanhã'); await toque('[data-reps]'); await op('diaria');
  check((await lido()).includes('segunda-feira, 16 de novembro') && (await lido()).includes('todo dia útil'), 'dia útil a partir de amanhã (sábado): começa segunda');
  await op('semanal'); check((await lido()).includes('amanhã, sábado'), 'toda semana, a partir do dia escrito'); await p.keyboard.press('Escape'); await W();
  await abrir('Ronda às 9h'); await toque('[data-reps]'); await op('todo');
  check((await lido()).includes('amanhã, sábado') && (await lido()).includes('já passou'), 'horário que já passou: começa amanhã, avisando'); await p.keyboard.press('Escape'); await W();
  await p.evaluate(() => Capture.open({ type: 'imprevisto' })); await W(); check(await p.locator(`${M} [data-reps]`).count() === 0, 'imprevisto não repete'); await p.keyboard.press('Escape'); await W();

  // Selo em todas as listas
  const selo = s => p.locator(`${s} .tk-rep`).first().textContent().then(t => t.trim());
  await p.evaluate(() => { const x = S.tasks.find(y => y.title === 'Regar as plantas'); x.dueTime = '16:00'; x.dur = 15; S.tasks.push({ id: 'imp', title: 'Backup', priority: 'alta', status: 'pendente', dueDate: U.today(), repeat: 'dias', repeatDias: [1, 5], createdAt: '' }, { id: 'sx', title: 'Reunir notas', priority: 'media', status: 'pendente', dueDate: U.today(), repeat: 'semanal', createdAt: '' }); App.ui.taskF = null; commit(); }); await W();
  check(await selo('.hj-ag.prox') === 'todo dia' && await selo('.tk-foco') === 'seg e sex' && await selo('.hj-lista') === 'toda sexta', 'Hoje: Próxima, Foco e lista com selo curto');
  await p.evaluate(() => { location.hash = '#tarefas'; }); await W(); check(await p.locator('.task .tk-rep').count() >= 2, 'Tarefas');
  await p.evaluate(() => { location.hash = '#agenda'; }); await W(); check(await p.locator('.timeline .tk-rep').count() === 3, 'Agenda');
  await p.evaluate(() => { location.hash = '#dashboard'; Actions.inTab({ v: 'mes' }); }); await W(); check(await p.locator('.calx-day .tk-rep').count() === 3, 'Mês');

  // Formulário de editar: dias da semana
  await p.evaluate(() => Tasks.form(S.tasks.find(x => x.id === 'sx'))); await W();
  check(!(await p.locator(`${M} .rep-dias`).isVisible()), 'editar: os dias só aparecem quando a escolha é essa');
  await p.selectOption(`${M} [name=repeat]`, 'dias'); await W(100); await dia(2); await dia(5); await p.tap(`${M} [data-submit]`); await W();
  check(await p.evaluate(() => { const x = S.tasks.find(y => y.id === 'sx'); return [x.repeat, x.repeatDias.join(), x.dueDate].join('|'); }) === 'dias|2|2026-11-17' && (await txt('#toast-root')).includes('terça, 17/11'), `editar grava os dias e leva para o primeiro deles, avisando: ${await txt('#toast-root')}`);
  check(await p.evaluate(() => Tasks.setStatus(S.tasks.find(y => y.id === 'sx'), 'concluida').dueDate) === '2026-11-24', 'ao concluir, a próxima cai na terça seguinte');
  check(!errs.length, 'sem erros ' + errs);
  await b.close();
})().catch(e => { console.error(e.message.startsWith('FALHOU') ? e.message : 'ERRO ' + e.message); process.exit(1); });
