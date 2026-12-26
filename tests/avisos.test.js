// Avisos (toasts): um por vez, somem quando a ação é anulada ou substituída, nunca ficam sobre uma janela nova e o Desfazer diz o que desfaz
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const [w, h, cel] of [[393, 873, true], [1280, 800, false]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: cel, hasTouch: cel, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date('2026-11-11T10:00:00-03:00') });
    const W = (ms = 300) => p.waitForTimeout(ms), M = '.modal-wrap.open', T = p.locator('.toast');
    await p.goto('http://localhost:8765/#tarefas'); await W(500);
    await p.evaluate(() => { S.routine = []; S.days = {}; commit(); });
    const nova = async t => { await p.click('#fab'); await W(); await p.fill(`${M} #cap-t`, t); await p.click(`${M} [data-save]`); await W(600); };
    const tk = t => p.evaluate(t => S.tasks.find(x => x.title === t), t);
    const nome = () => T.locator('.link').getAttribute('aria-label');
    console.log(`\n[${w} px]`);
    await nova('Primeira amanhã às 15h');
    check(await T.count() === 1 && await nome() === 'Desfazer criação' && (await T.locator('.link').textContent()) === 'Desfazer', 'salvar: um aviso fino, com Desfazer (o nome inteiro vai para o leitor de tela)');
    await p.click('#fab'); await W();
    check(await T.count() === 0, 'abrir o + tira o aviso da tarefa anterior: nenhum botão dela fica sobre a janela nova');
    await p.fill(`${M} #cap-t`, 'Outra'); await p.click(`${M} [data-save]`); await W(600);
    check(await T.count() === 1 && (await T.textContent()).includes('Caixa de entrada') && (await tk('Primeira')).dueDate === '2026-11-12', 'duas seguidas: só o aviso da última; a primeira não muda');
    check(await T.locator('button').count() === 1, 'criada, com ou sem dia: sempre só o Desfazer');
    const cobre = await T.evaluate(e => { const r = e.getBoundingClientRect(), v = document.querySelector('.topbar').getBoundingClientRect(); return { h: r.height, sobra: r.bottom - v.bottom }; });
    check(cobre.h <= 50 && cobre.sobra <= 0, `aviso fino (${cobre.h} px), dentro da barra do título: não cobre a lista nem a barra de baixo`);
    await p.evaluate(() => Actions.tkTriar({ id: S.tasks.find(x => x.title === 'Outra').id, v: 'hoje' })); await W(600);
    check(await T.count() === 1 && await nome() === 'Desfazer mudança de dia', 'depois de trocar o dia: "Desfazer mudança de dia"');
    await T.locator('.link').click(); await W(600);
    check((await tk('Outra')).dueDate === '' && await T.count() === 1 && (await T.textContent()).includes('“Outra” voltou para a Caixa de entrada') && await T.locator('button').count() === 0, 'desfeito: diz o que voltou, sem outro Desfazer ambíguo');
    const linha = p.locator('.task', { hasText: 'Primeira' }).first();
    await linha.locator('.tk-ck').click(); await W();
    check((await T.textContent()).includes('“Primeira”') && await nome() === 'Desfazer conclusão', 'concluir: nome da tarefa e "Desfazer conclusão"');
    await p.evaluate(() => Actions.tkSet({ id: S.tasks.find(x => x.title === 'Primeira').id, s: 'pendente' })); await W();
    check(await p.locator('.toast .link').count() === 0, 'reabrir pela lista: o aviso antigo some (não dá para desfazer duas vezes)');
    await linha.locator('.tk-ck').click(); await W();
    await p.evaluate(() => UI.toast('Outro aviso', 'ok', { label: 'Ver', onClick() {} })); await W();
    check(await T.count() === 1 && (await T.textContent()).includes('Outro aviso'), 'nunca dois avisos juntos');
    await p.evaluate(() => Actions.tkSet({ id: S.tasks.find(x => x.title === 'Primeira').id, s: 'pendente' })); await linha.locator('.tk-ck').click(); await W();
    await T.locator('.link').click(); await W();
    check((await tk('Primeira')).status === 'pendente' && (await T.textContent()).includes('Desfeito: “Primeira” voltou para a lista'), 'Desfazer conclusão diz o que voltou');
    await p.evaluate(() => UI.toast('Some logo', 'ok', { label: 'Ver', onClick() {} })); await W(2500); check(await T.count() === 1, 'dura o bastante para tocar'); await W(1300); check(await T.count() === 0, 'e some em cerca de 3 segundos');
    const semNome = await p.evaluate(async () => (await Promise.all(['js/captura.js', 'js/lembretes.js', 'js/replan.js', 'js/relogio.js', 'js/views/tarefas.js', 'js/views/imprevistos.js', 'js/views/agenda.js', 'js/views/config.js'].map(f => fetch(f).then(r => r.text())))).join('').match(/label: 'Desfazer'/g));
    check(!semNome, 'nenhum "Desfazer" sem nome no app');
    await ctx.close();
  }
  check(!errs.length, 'sem erros ' + errs);
  await b.close();
})().catch(e => { console.error(e.message.startsWith('FALHOU') ? e.message : 'ERRO ' + e.message); process.exit(1); });
