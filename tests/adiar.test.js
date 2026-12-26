// Adiar (um gesto, só para a frente), prioridade no cartão, ▶ só onde importa e o lembrete de cada tarefa
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch(), errs = [];
  const p = await (await b.newContext({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })).newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date('2026-11-13T10:10:00-03:00') });   // sexta
  const W = (ms = 300) => p.waitForTimeout(ms), M = '.modal-wrap.open', txt = async s => (await p.textContent(s)).replace(/\s+/g, ' ').trim();
  await p.goto('http://localhost:8765/'); await W(500);
  await p.evaluate(() => {
    S.routine = []; S.days = {}; const t = U.today(), T = (id, o) => S.tasks.push({ id, title: 'Item ' + id, priority: 'media', status: 'pendente', category: 'administrativo', dueDate: t, dueTime: '', createdAt: '2026-11-10T12:00:00Z', ...o });
    T('prox', { dueTime: '15:00', dur: 30 }); T('comum'); T('foco', { priority: 'alta' }); T('velha', { dueDate: '2026-11-09' }); T('quarta', { dueDate: '2026-11-18', dueTime: '09:00', dur: 30 }); T('caixa', { dueDate: '' });
    T('sem', { repeat: 'semanal' }); commit();
  }); await W();
  const lin = id => p.locator(`.task:has(.tk-body[data-id=${id}])`), st = (id, k = 'dueDate') => p.evaluate(([i, k]) => S.tasks.find(x => x.id === i)[k], [id, k]);
  const desliza = async (id, dx) => { await lin(id).scrollIntoViewIfNeeded(); const r = await lin(id).boundingBox(), y = r.y + r.height / 2; await p.mouse.move(200, y); await p.mouse.down(); await p.mouse.move(200 + dx / 2, y, { steps: 3 }); await p.mouse.move(200 + dx, y, { steps: 3 }); await p.mouse.up(); await W(); };
  const ops = async id => { await p.evaluate(i => Tasks.adiar(S.tasks.find(x => x.id === i)), id); await W(); return (await p.locator(`${M} .rg-op strong`).allTextContents()).join('|'); };
  const fecha = async () => { await p.keyboard.press('Escape'); await W(); };

  check(await lin('prox').locator('.tk-ini').count() === 1 && await lin('foco').locator('.tk-ini').count() === 1 && await lin('comum').locator('.tk-ini').count() === 0 && await lin('velha').locator('.tk-ini').count() === 0, '▶ só na próxima e na que está em foco');
  await desliza('comum', -120); check(await st('comum') === '2026-11-14' && (await txt('#toast-root')).includes('amanhã'), 'deslizar para a esquerda adia 1 dia');
  await p.click('#toast-root button'); await W(); check(await st('comum') === '2026-11-13', 'Desfazer devolve');
  await desliza('comum', 120); check(await st('comum') === '2026-11-13' && await p.locator(M).count() === 0, 'para a direita não faz nada (não adia para antes)');
  await desliza('velha', -120); check(await st('velha') === '2026-11-14', 'a atrasada vai para amanhã, não para o dia seguinte ao vencido');

  // Presets sempre depois de onde a tarefa está
  check(await ops('quarta') === 'Qui 19/11|Qua 25/11', 'tarefa de quarta: só dias depois dela, com dia e data'); await fecha();
  check(await ops('prox') === 'Hoje, às 16:00|Hoje, às 17:00|Amanhã, sáb 14/11|Seg 16/11|Sex 20/11', 'de hoje às 15:00: horários só depois das 15:00'); await fecha();
  await ops('quarta'); await p.fill('#rg-data', '2026-11-16'); await p.tap(`${M} [data-outra]`); await W(); check(await st('quarta') === '2026-11-18' && (await txt(`${M} .form-error`)).includes('só para a frente'), 'dia anterior é recusado, com explicação');
  await p.fill('#rg-data', '2026-11-30'); await p.tap(`${M} [data-outra]`); await W(); check(await st('quarta') === '2026-11-30' && await st('quarta', 'dueTime') === '09:00' && await st('quarta', 'dur') === 30, 'outro dia mantém horário e duração');
  // Repetida: adiar a da vez não muda o ritmo
  await desliza('sem', -120); check(await st('sem') === '2026-11-14' && await p.evaluate(() => { const x = S.tasks.find(y => y.id === 'sem'); return [Tasks.nextDue(x), Tasks.prevista(x, '2026-11-20'), Tasks.prevista(x, '2026-11-21')].join(); }) === '2026-11-20,true,false', 'repetida adiada para sábado: a próxima continua na sexta');
  check(await p.evaluate(() => { const n = Tasks.setStatus(S.tasks.find(y => y.id === 'sem'), 'concluida'); return n.dueDate + '|' + n.serie; }) === '2026-11-20|undefined', 'e ao concluir nasce na sexta');

  // Prioridade segurando o dedo
  await p.evaluate(() => App.render()); await W(); const r = await lin('comum').boundingBox(); await p.mouse.move(200, r.y + r.height / 2); await p.mouse.down(); await W(650); await p.mouse.up(); await W();
  check(await p.locator(`${M} .sheet-item`).count() === 4 && await st('comum', 'priority') === 'media', 'segurar a linha abre as 4 prioridades (e soltar não escolhe nada)');
  await p.tap(`${M} .sheet-item:has-text("Urgente")`); await W(); check(await st('comum', 'priority') === 'urgente' && await p.locator('#toast-root button').getAttribute('aria-label') === 'Desfazer mudança de prioridade', 'troca sem abrir a edição, com Desfazer');
  await p.click('#toast-root button'); await W(); check(await st('comum', 'priority') === 'media', 'e volta');
  for (const id of ['prox', 'quarta', 'caixa']) { await p.evaluate(i => Actions.tkMore({ id: i }), id); await W(); const t = await txt(M); check(/Arquivar/.test(t) && /Prioridade: média/.test(t) && !/[Rr]eagendar/.test(t), `⋯ de ${id}: Arquivar e Prioridade sempre lá`); await fecha(); }

  // Lembrete de cada tarefa
  const av = id => p.evaluate(i => Reminders.list().filter(a => a.id === i).map(a => new Date(a.when).toTimeString().slice(0, 5) + ' ' + a.title)[0] || '', id);
  await p.evaluate(() => { S.settings.lembretes = { on: true, antes: 10, repetir: false, resumo: false }; commit(); });
  check((await av('prox')).startsWith('14:50'), 'sem escolha própria: vale o padrão das Configurações');
  await p.evaluate(() => Tasks.form(S.tasks.find(x => x.id === 'prox'))); await W(); check((await p.locator(`${M} .form-grid > .field:visible label, ${M} .form-grid > .field:visible legend`).allTextContents()).map(s => s.replace(' *', '')).join() === 'O que precisa fazer?,Quando,Prioridade', 'editar: título, quando e prioridade');
  await p.tap(`${M} [data-more-tg]`); await p.selectOption(`${M} [name=lembrete]`, '60'); await p.selectOption(`${M} [name=category]`, 'campo').catch(() => {}); await p.tap(`${M} [data-submit]`); await W();
  check((await av('prox')) === '14:00 Tarefa em 1 h', `lembrete próprio: ${await av('prox')}`);
  await p.evaluate(() => { S.tasks.find(x => x.id === 'prox').lembrete = 'nao'; }); check(await av('prox') === '', '"Não avisar" cala só esta');
  await p.evaluate(() => Tasks.form(S.tasks.find(x => x.id === 'caixa'))); await W(); check((await txt(`${M} .tk-q-dica`)).includes('Caixa de entrada'), 'sem dia: diz onde fica'); await p.tap(`${M} [data-more-tg]`); check((await txt(`${M} .tk-lem-dica`)).includes('a partir do horário'), 'sem horário: explica de onde vem o lembrete');
  await p.locator(`${M} .btn`, { hasText: 'Começar' }).tap(); await W(); check(await st('caixa', 'status') === 'andamento' && await p.locator(M).count() === 0, 'Começar também está no detalhe');
  check(await p.evaluate(() => document.documentElement.scrollWidth) <= 393, 'cabe em 393 px');
  check(!errs.length, 'sem erros ' + errs);
  await b.close();
})().catch(e => { console.error(e.message.startsWith('FALHOU') ? e.message : 'ERRO ' + e.message); process.exit(1); });
