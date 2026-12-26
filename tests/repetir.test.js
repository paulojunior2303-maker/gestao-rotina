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
  check(await selo('.task.prox') === 'todo dia' && await selo('.task:has(.tk-em-foco)') === 'seg e sex' && (await p.textContent('.hj-lista')).includes('toda sexta'), 'Hoje: selo curto em todas');
  await p.evaluate(() => Actions.goTasks({ status: 'abertas', period: 'semana' })); await W(); check(await p.locator('.task.prevista .tk-rep').count() >= 2, 'Tarefas, até domingo');
  await p.evaluate(() => { Agenda.abrir(); }); await W(); check(await p.locator('.timeline .tk-rep').count() === 1, 'Horários também');
  await p.evaluate(() => { S.tasks.forEach(x => { if (x.repeat) x.dueDate = '2026-11-20'; }); commit(); Agenda.abrir('2026-11-20'); }); await W(); check(await p.locator('.calx-day .calx-list .tk-rep').count() === 4, 'Mês');
  await p.evaluate(() => { S.tasks.forEach(x => { if (x.repeat) x.dueDate = U.today(); }); App.ui.mesRot = false; commit(); }); await W();

  // Formulário de editar: dias da semana
  await p.evaluate(() => Tasks.form(S.tasks.find(x => x.id === 'sx'))); await W();
  check(!(await p.locator(`${M} .rep-dias`).isVisible()), 'editar: os dias só aparecem quando a escolha é essa');
  await p.tap(`${M} [data-more-tg]`); await p.selectOption(`${M} [name=repeat]`, 'dias'); await W(100); await dia(2); await dia(5); await p.tap(`${M} [data-submit]`); await W();
  check(await p.evaluate(() => { const x = S.tasks.find(y => y.id === 'sx'); return [x.repeat, x.repeatDias.join(), x.dueDate].join('|'); }) === 'dias|2|2026-11-17' && (await txt('#toast-root')).includes('terça, 17/11'), `editar grava os dias e leva para o primeiro deles, avisando: ${await txt('#toast-root')}`);
  check(await p.evaluate(() => Tasks.setStatus(S.tasks.find(y => y.id === 'sx'), 'concluida').dueDate) === '2026-11-24', 'ao concluir, a próxima cai na terça seguinte');

  // As próximas repetições aparecem no dia delas, na Agenda e no Mês (reteste: a diária sumia no domingo e na segunda)
  await p.evaluate(() => { S.tasks.length = 0; App.ui.taskF = null; App.ui.mesRot = false; commit(); App.go('dashboard'); }); await W();
  await abrir('Regar plantas todo dia às 8h'); check(await salvar() === 'Regar plantas|todo||2026-11-14|08:00', 'sexta à tarde: a primeira é sábado');
  const mes = async k => { await p.evaluate(k => { const s = Cal.st(); s.sel = s.anchor = k; App.ui.tkAba = 'mes'; if (App.route === 'tarefas') App.render(); else App.go('tarefas'); }, k); await W(); return txt('.calx-day'); };
  for (const [k, n] of [['2026-11-15', 'domingo'], ['2026-11-16', 'segunda'], ['2026-12-25', 'mês seguinte']]) {
    const a = await mes(k); check(a.includes('Regar plantas') && a.includes('08:00') && a.includes('prevista') && !a.includes('Dia de folga'), `Mês, ${n}: ${a.slice(0, 150)}`);
  }
  check(await p.locator('.calx-it .tk-ck').count() === 0, 'a prevista não tem círculo: só dá para concluir a da vez');
  await mes('2026-11-14'); check(await p.locator('.calx-it').count() === 1 && !(await txt('.calx-day')).includes('prevista'), 'no dia da vez aparece uma só, a de verdade');
  check(await p.evaluate(() => { const g = k => document.querySelector(`.calx-d[data-k="${k}"] .t-tarefa`); return !g('2026-11-13') && ['14', '15', '16', '22', '30'].every(d => g('2026-11-' + d)); }), 'cada dia ganha um pontinho, a partir da primeira');
  check((await mes('2026-11-22')).includes('Regar plantas') && !(await txt('.calx-day')).includes('Dia de folga'), `Mês, domingo 22: ${await txt('.calx-day')}`);
  await p.tap('.calx-day .calx-it'); await W();
  check(/ainda vai chegar/.test(await txt(`${M}`)) && (await txt(M)).includes('14/11'), `tocar na prevista explica qual é a da vez: ${await txt(M)}`);
  await p.keyboard.press('Escape'); await W();
  check(await p.evaluate(() => S.tasks.length) === 1, 'nada é criado nos dados: continua uma tarefa só');
  check(await p.evaluate(() => { const l = Agenda.livres('2026-11-16', 30, { prio: 'urgente' }); return !l.some(i => i.h === '08:00') && Relogio.itens('2026-11-15').length === 1 && !!Widget.dados().mes.dias['2026-11-15']; }), 'o horário conta como ocupado, e os widgets também recebem as previstas');
  // Cada tipo de repetição cai nos dias certos
  const dias = o => p.evaluate(o => { const x = { status: 'pendente', dueDate: '2026-11-16', ...o }, l = []; for (let k = '2026-11-01'; k < '2027-03-10'; k = U.addDays(k, 1)) if (Tasks.prevista(x, k)) l.push(k.slice(5)); return l; }, o);
  check((await dias({ repeat: 'diaria' })).slice(0, 5).join() === '11-17,11-18,11-19,11-20,11-23', 'dias úteis pulam o fim de semana');
  check((await dias({ repeat: 'dias', repeatDias: [1, 6] })).slice(0, 3).join() === '11-21,11-23,11-28', 'dias escolhidos');
  check((await dias({ repeat: 'semanal' })).slice(0, 2).join() === '11-23,11-30' && (await dias({ repeat: 'quinzenal' })).slice(0, 2).join() === '11-30,12-14', 'toda semana e a cada 2 semanas');
  check((await dias({ repeat: 'mensal', repeatDay: 31, dueDate: '2026-11-30' })).join() === '12-31,01-31,02-28', 'mensal no dia 31');
  check(!(await dias({ repeat: 'todo', status: 'concluida' })).length && !(await dias({ repeat: 'todo', status: 'arquivada' })).length && !(await dias({ repeat: '' })).length, 'concluída, arquivada ou que não repete não projeta');
  // As previstas são as mesmas datas que nascem ao concluir
  check(await p.evaluate(() => ['todo', 'diaria', 'semanal', 'quinzenal', 'mensal', 'dias'].every(r => { const x = { status: 'pendente', dueDate: '2026-11-30', repeat: r, repeatDias: [0, 3] }; let k = U.addDays(x.dueDate, 1); while (!Tasks.prevista(x, k)) k = U.addDays(k, 1); return k === Tasks.nextDue(x); })), 'a primeira prevista é a mesma que nasce ao concluir');
  check(await p.evaluate(() => document.documentElement.scrollWidth) <= 393, 'cabe em 393 px');
  check(!errs.length, 'sem erros ' + errs);
  await b.close();
})().catch(e => { console.error(e.message.startsWith('FALHOU') ? e.message : 'ERRO ' + e.message); process.exit(1); });
