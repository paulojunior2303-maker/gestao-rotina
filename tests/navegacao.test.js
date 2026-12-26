// Abas sem repetição: Hoje executa, Tarefas organiza o resto (Lista | Mês), Gravações a um toque, Configurações pela engrenagem do topo.
// O teste principal: com dados de todo tipo, nenhuma tarefa ou compromisso aparece em duas abas.
const OUT = require('path').join(__dirname, 'output'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch(), errs = [];
  const nova = async (w, h, o = {}) => {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', ...o })).newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date('2026-11-11T10:10:00-03:00') });   // quarta
    await p.goto('http://localhost:8765/'); await p.waitForTimeout(500);
    await p.evaluate(() => {
      const t = U.today(), d = n => U.addDays(t, n), T = (id, o) => S.tasks.push({ id, title: 'Tarefa ' + id, priority: 'media', status: 'pendente', category: 'administrativo', dueDate: '', dueTime: '', createdAt: '2026-11-10T12:00:00Z', ...o });
      S.routine = [{ id: 'r', title: 'Conferir chamados', start: '13:00', end: '14:00', category: 'operacional', days: [1, 2, 3, 4, 5] }]; S.days = {};
      T('atrasada', { dueDate: d(-2) }); T('hoje', { dueDate: t }); T('hora', { dueDate: t, dueTime: '16:00', dur: 30 }); T('foco', { dueDate: t, priority: 'urgente' }); T('rapida', { dueDate: t, dur: 15 });
      T('rodando', { status: 'andamento' }); T('caixa'); T('caixaalta', { priority: 'alta' }); T('caixarapida', { dur: 10 }); T('amanha', { dueDate: d(1), dueTime: '09:00', dur: 30 }); T('sexta', { dueDate: d(2) }); T('longe', { dueDate: d(20) });
      T('remedio', { dueDate: t, dueTime: '20:00', dur: 15, repeat: 'todo' });
      T('feitahoje', { status: 'concluida', dueDate: t, completedAt: new Date().toISOString() }); T('feitaontem', { status: 'concluida', dueDate: d(-1), completedAt: '2026-11-10T15:00:00Z' }); T('arquivada', { status: 'arquivada' });
      S.events.push({ id: 'e1', date: t, time: '15:00', title: 'Compromisso hoje' }, { id: 'e2', date: d(1), time: '11:00', title: 'Compromisso amanhã' });
      S.occurrences.push({ id: 'o1', title: 'Portão travado', priority: 'urgente', status: 'pendente', date: t, time: '10:00', createdAt: new Date().toISOString() });
      S.gravacoes = [{ id: 'g1', tipo: 'reuniao', titulo: 'Reunião gravada', date: t, time: '08:00', status: 'pronta', partes: [] }];
      commit();
    }); await p.waitForTimeout(250);
    return p;
  };
  const p = await nova(393, 873, { isMobile: true, hasTouch: true }), W = (ms = 300) => p.waitForTimeout(ms), txt = async s => (await p.textContent(s)).replace(/\s+/g, ' ').trim();
  const aba = async r => { await p.tap(`#bottom-nav a[href="#${r}"]`); await W(); };
  const limpa = () => p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));

  console.log('\n[1] A barra');
  check((await p.$$eval('#bottom-nav > *', l => l.map(e => e.getAttribute('href') || '+'))).join(' ') === '#dashboard #tarefas + #gravacoes', 'Hoje · Tarefas · + · Gravações');
  check(await p.locator('.nav-badge:visible').count() === 0 && await txt('.in-resumo') === '8 hoje · 1 atrasada', `em Hoje o número está só no topo: ${await txt('.in-resumo')}`);
  await aba('gravacoes'); check(/2 ?1 atrasada e 1 imprevisto aberto/.test(await txt('#bottom-nav a[href="#dashboard"] .nav-badge')) && await p.locator('[data-act=gvRec]').count() === 0, 'Gravações: a um toque, só o arquivo (gravar é no +)');
  await p.tap('.cfg-btn'); await W(); check(await p.evaluate(() => App.route) === 'config' && await p.locator('#bottom-nav a.active').count() === 0, 'Configurações: pela engrenagem do topo, em um toque');
  for (const [r, id] of [['mais', ''], ['guia', 'como']]) { await aba('dashboard'); await p.evaluate(r => { location.hash = '#' + r; }, r); await W(500); check(await p.evaluate(() => App.route) === 'config' && (!id || await p.locator(`#cfg-${id}-c`).isVisible()), `endereço antigo #${r} abre Configurações${id ? ', em Como funciona' : ''}`); await p.evaluate(() => { App.ui.cfgOpen = {}; }); }

  console.log('\n[2] Nada em duas abas');
  const NOMES = ['atrasada', 'hoje', 'hora', 'foco', 'rapida', 'rodando', 'caixa', 'caixaalta', 'caixarapida', 'amanha', 'sexta', 'longe', 'remedio', 'feitahoje', 'feitaontem', 'arquivada'].map(x => 'Tarefa ' + x);
  const conta = () => p.evaluate(nomes => { const l = document.querySelector('#view'), m = {}; // Prevista é outra ocorrência, em outro dia: conferida à parte
    const w = document.createTreeWalker(l, NodeFilter.SHOW_TEXT); while (w.nextNode()) { if (w.currentNode.parentElement.closest('.prevista')) continue; const t = w.currentNode.textContent.trim(); if (nomes.includes(t)) m[t] = (m[t] || 0) + 1; } return m; }, [...NOMES, 'Compromisso hoje', 'Compromisso amanhã', 'Reunião gravada', 'Portão travado']);
  const onde = {};
  const olha = async tela => { const m = await conta(); for (const k in m) { check(m[k] === 1, `${tela}: “${k}” uma vez só`); (onde[k] = onde[k] || new Set()).add(tela.split(' ')[0]); } return Object.keys(m); };
  await aba('dashboard'); await p.tap('[data-k=hjFeitas]'); await W(); const h1 = await olha('Hoje (Lista)');
  await p.tap('.in-modo .in-tab:last-child'); await W(); const h = await olha('Hoje (Horários)'); check(h1.sort().join() === h.sort().join(), 'Lista e Horários mostram exatamente a mesma coisa'); await p.tap('.in-modo .in-tab:first-child'); await W();
  check(['atrasada', 'hoje', 'hora', 'foco', 'rapida', 'rodando', 'remedio', 'feitahoje'].every(x => h.includes('Tarefa ' + x)) && h.includes('Compromisso hoje') && h.includes('Portão travado'), 'Hoje tem tudo o que é de hoje, inclusive a que está em execução sem data');
  await p.screenshot({ path: OUT + '/nav-1-hoje.png', fullPage: true });
  await aba('tarefas'); const l = await olha('Tarefas');
  check((await p.locator('.tk-grp').allTextContents()).join('|') === 'Caixa de entrada3|Amanhã1 + 1 prevista|Próximos 7 dias1 + 1 prevista|Mais adiante1', 'Lista: Caixa de entrada, Amanhã, Próximos 7 dias e Mais adiante; sem seção Hoje');
  check((await p.locator('.task .tk-title').first().textContent()) === 'Tarefa caixaalta' && await p.locator('.task.cx[data-dz]').count() === 3, 'a importante sem data vem primeiro, e as três são de deslizar');
  check(await txt('.tk-conta') === 'Fora da conta: 7 de hoje, atrasadas ou em execução (na aba Hoje) e 2 previstas (repetições que ainda vão chegar).' && await p.locator('.tk-emhoje').count() === 0, 'uma linha explica a conta, sem botão que repete a aba Hoje');
  await p.screenshot({ path: OUT + '/nav-2-tarefas.png', fullPage: true });
  // Repetida diária na lista padrão: amanhã e uma linha só para os outros dias, sem círculo e sem criar nada nos dados
  const pv = (await p.locator('.task.prevista').allTextContents()).map(t => t.replace(/\s+/g, ' ').trim());
  check(pv.length === 2 && /Tarefa remedio.*20:00.*· prevista ·.*todo dia/.test(pv[0]) && /prevista sex, sáb, dom, seg, ter e qua · .*todo dia/.test(pv[1]), `repetida: amanhã + uma linha com os outros dias: ${pv}`);
  check(await p.locator('.task.prevista .tk-ck, .task.prevista .tk-mais').count() === 0 && await p.evaluate(() => S.tasks.filter(x => x.title === 'Tarefa remedio').length) === 1, 'prevista não se conclui nem vira cópia nos dados');
  await p.locator('.task.prevista .tk-body').last().tap(); await W(400); check(/próximos dias.*Abrir a da vez: quarta, 11\/11/.test(await txt('.modal-wrap.open')) && await p.locator('.sheet-item', { hasText: 'Ver em Tarefas' }).count() === 0, 'tocar explica e abre a da vez'); await p.keyboard.press('Escape'); await W(400);
  await p.evaluate(() => Actions.tkVisao({ v: 'prio' })); await W(); check(await p.locator('.task.prevista').count() === 0, 'Por prioridade: cada tarefa uma vez só'); await p.evaluate(() => Actions.tkVisao({ v: 'dia' })); await W();
  await p.evaluate(() => { S.__t = S.tasks; S.tasks = S.tasks.filter(x => x.id === 'remedio'); App.render(); }); check(await p.locator('.task.prevista').count() === 2 && await p.locator('.vazio').count() === 0, 'só com a repetida, a lista não diz que está vazia'); await p.evaluate(() => { S.tasks = S.__t; delete S.__t; App.render(); });
  await p.tap('[data-act=tkStatusF][data-v=concluida]'); await W(); await olha('Tarefas (concluídas)');
  await p.tap('[data-act=tkStatusF][data-v=arquivada]'); await W(); await olha('Tarefas (arquivadas)');
  await p.tap('[data-act=tkStatusF][data-v=abertas]'); await W();
  await aba('gravacoes'); await olha('Gravações');
  const dobro = Object.entries(onde).filter(([, s]) => s.size > 1).map(([k]) => k), falta = [...NOMES, 'Compromisso hoje', 'Portão travado', 'Reunião gravada'].filter(k => !onde[k]);
  check(!dobro.length && !falta.length, `cada coisa em uma aba só, e nada sumiu ${dobro} ${falta}`);

  console.log('\n[3] Mês: planejar os próximos dias');
  await aba('tarefas'); await p.tap('.in-tab[data-v=mes]'); await W();
  check(await p.locator('.calx-d.sel[data-k="2026-11-12"]').count() === 1 && await p.evaluate(() => document.querySelector('#fab').dataset.k) === '2026-11-12', 'abre em amanhã, e o + já é para amanhã');
  const dia = await txt('.calx-list'); check(/Tarefa amanha/.test(dia) && /Compromisso amanhã/.test(dia) && /Tarefa remedio.*prevista/.test(dia), 'amanhã: tarefa, compromisso e a repetida prevista');
  await p.screenshot({ path: OUT + '/nav-3-mes.png', fullPage: true });
  await p.tap('[data-k=mesRot]'); await W();
  check((await p.locator('.timeline .blk-title').allTextContents()).join() === 'Conferir chamados' && await p.locator('.ag-tar').count() === 3, 'Rotina do dia: a atividade e os horários ocupados, sem repetir os nomes');
  await p.tap('.timeline .tk-ck'); await W(); check(await p.evaluate(() => S.days['2026-11-12'][0].status) === 'concluida' && !(await p.evaluate(() => S.days['2026-11-11'])), 'mexer na rotina daqui muda só o dia escolhido');
  await p.tap('.calx-d.today'); await W();
  check(await p.locator('.calx-it').count() === 0 && /tela Hoje/.test(await txt('.calx-agenda')), 'tocar em hoje não repete a lista: leva para a tela Hoje');
  await p.tap('.calx-agenda'); await W(); check(await p.locator('.timeline').count() === 1, '…em Horários');
  await aba('tarefas'); check(await p.locator('.in-tab.active').textContent() === 'Mês', 'Tarefas volta onde a pessoa estava'); await aba('tarefas');
  check(await p.locator('.in-tab.active').textContent() === 'Lista', 'tocar de novo em Tarefas volta para a Lista');

  console.log('\n[4] Busca, filtros e atalhos');
  await p.fill('[data-input=tkSearch]', 'Tarefa hora'); await W(500); check(await p.locator('.task').count() === 1 && await p.locator('.tk-grp.g-dehoje').count() === 1, 'a busca acha também a de hoje e diz onde ela está');
  await p.fill('[data-input=tkSearch]', 'feita'); await W(500); check(await p.locator('.task').count() === 2, 'e as concluídas'); await p.fill('[data-input=tkSearch]', ''); await W(500);
  for (const h of ['agenda', 'semanal', 'mensal']) { await p.evaluate(h => { App.ui.hjTl = false; location.hash = '#' + h; }, h); await W(); check(await p.evaluate(() => location.hash) === '#dashboard' && await p.evaluate(() => { const r = document.querySelector('.in-modo .in-tab.active').getBoundingClientRect(); return r.top >= 40 && r.top < 200; }) && await p.locator('.timeline').count() === 1, `endereço antigo #${h}: Hoje, em Horários`); await aba('tarefas'); }
  await aba('dashboard'); check(await p.locator('.timeline').count() === 1, 'Hoje lembra o modo escolhido'); await p.tap('.in-modo .in-tab:first-child'); await W();
  await p.evaluate(() => Agenda.abrir('2026-11-20')); await W(); check(await p.locator('.calx-d.sel[data-k="2026-11-20"]').count() === 1 && await p.locator('.timeline').count() === 1, '"ver" outro dia: Mês naquele dia, com a rotina aberta');
  for (const [k, id, tela] of [['tarefa', 'hoje', '#dashboard'], ['tarefa', 'amanha', '#tarefas'], ['imprevisto', 'o1', '#dashboard'], ['resumo', 'x', '#dashboard']]) { await aba('gravacoes'); await p.evaluate(([kind, id]) => Reminders.onAction('tap', { kind, id, k: 'z' }), [k, id]); await W(); check(await p.evaluate(() => location.hash) === tela, `toque no aviso de ${k} (${id}): ${tela}`); }
  await aba('gravacoes'); await p.evaluate(() => Reminders.onAction('tap', { kind: 'evento', id: 'e1', k: 'z' })); await W(600);
  check(/Compromisso hoje/.test(await txt('.modal-wrap.open')), 'aviso de compromisso abre o compromisso'); await p.keyboard.press('Escape'); await W(400);
  await aba('dashboard'); await p.tap('.hj-hist'); await W(); check(await p.textContent('#page-title') === 'Imprevistos' && await p.locator('#bottom-nav a.active[href="#dashboard"]').count() === 1, 'histórico de imprevistos: abre a partir de Hoje, com Hoje aceso');

  console.log('\n[5] "Até domingo" conta as repetidas');
  await aba('dashboard'); await limpa();
  // hoje: hoje, hora, foco, rapida, remedio = 5; amanha, sexta = 2; remédio quinta, sexta, sábado e DOMINGO = 4
  check(await p.evaluate(() => Tasks.ateDomingo().total) === 11, 'até domingo: 5 de hoje + 2 + 4 do remédio = 11');
  await p.evaluate(() => Actions.goTasks({ status: 'abertas', period: 'semana' })); await W();
  check((await p.locator('.tk-grp').allTextContents()).join('|') === 'amanhã2|sexta, 13/112|sábado, 14/111|domingo, 15/111' && /Tarefa remedio/.test(await p.locator('.task').last().textContent()) && /^5 são de hoje/.test(await txt('.tk-conta')), 'a lista bate com o número, dia por dia, até o domingo');
  await p.screenshot({ path: OUT + '/nav-4-domingo.png', fullPage: true });
  await p.locator('.task.prevista .tk-body').last().tap(); await W(400); check(/Abrir a da vez/.test(await txt('.sheet')), 'tocar na prevista explica e abre a da vez'); await p.keyboard.press('Escape'); await W(400);
  await aba('dashboard'); await aba('tarefas'); check(await p.locator('.g-semdata').count() === 1, 'voltar em Tarefas mostra a lista normal, sem ficar preso no filtro');

  console.log('\n[6] Cabe na tela');
  for (const w of [393, 360]) { await p.setViewportSize({ width: w, height: 873 }); for (const f of [() => Agenda.abrir(), () => Actions.goTasks({ status: 'abertas' }), () => Agenda.abrir('2026-11-12'), () => Actions.goTasks({ status: 'abertas', period: 'semana' }), () => App.go('gravacoes'), () => App.go('config')]) { await p.evaluate(f); await W(250); const r = await p.evaluate(() => ({ x: document.documentElement.scrollWidth, b: [...document.querySelectorAll('.tk-emhoje, .in-tab, .ag-tar, .hj-dobra-b, #bottom-nav a')].filter(e => e.offsetHeight && e.getBoundingClientRect().height < 43.5).length })); check(r.x <= w && !r.b, `${w} px, ${await p.evaluate(() => App.route)}: sem rolar para o lado, toques de 44 px`); } }

  console.log('\n[7] Computador');
  const pc = await nova(1280, 860);
  check((await pc.$$eval('#nav a', l => l.map(e => e.getAttribute('href')))).join() === '#dashboard,#tarefas,#gravacoes,#config', 'menu lateral: as mesmas telas');
  await pc.click('#nav a[href="#tarefas"]'); await pc.waitForTimeout(300);
  check((await pc.locator('.tk-col header b').allTextContents()).join() === 'Caixa de entrada,Próximos dias,Mais adiante' && await pc.locator('.tk-cols .task').count() === 8 && await pc.locator('.tk-cols .prevista').count() === 2, 'Tarefas em três colunas, sem a de hoje e com as previstas');
  check(!(await pc.locator('.tk-filtros').isVisible()) && await pc.locator('.tk-fbtn').isVisible(), 'no computador os filtros também ficam atrás do botão'); await pc.click('.tk-fbtn'); check(await pc.locator('.tk-filtros').isVisible(), '…e abrem com um clique'); await pc.click('[data-ver]'); await pc.waitForTimeout(400);
  await pc.click('#nav a[href="#gravacoes"]'); await pc.click('#fab'); await pc.waitForTimeout(300);
  const lk = await pc.locator('#nav a[href="#tarefas"]').boundingBox(); await pc.mouse.click(lk.x + 30, lk.y + lk.height / 2); await pc.waitForTimeout(400);
  check(await pc.locator('.modal-wrap').count() === 0 && await pc.evaluate(() => App.route) === 'tarefas', 'com a folha Capturar aberta, um clique em outra aba fecha e já vai');
  await pc.click('#nav a[href="#gravacoes"]'); await pc.click('#fab'); await pc.fill('.modal-wrap.open #cap-t', 'Visita na sexta'); await pc.click('.modal-wrap.open [data-junta]'); await pc.mouse.click(lk.x + 30, lk.y + lk.height / 2); await pc.waitForTimeout(400);
  check(await pc.evaluate(() => App.route) === 'tarefas' && await pc.evaluate(() => S.gravacoes.some(g => g.origem === 'texto')), 'se já juntou algo, guarda em Gravações e vai do mesmo jeito');
  check(!errs.length, 'sem erros ' + errs);
  await b.close();
})().catch(e => { console.error(e.message.startsWith('FALHOU') ? e.message : 'ERRO ' + e.message); process.exit(1); });
