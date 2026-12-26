// Imprevisto em 1 toque a partir de Hoje: começa na hora de registrar, empurra tarefas e rotina de verdade e desfaz tudo
const OUT = require('path').join(__dirname, 'output'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date('2026-11-12T14:50:00-03:00') });   // quinta
  const W = (ms = 250) => p.waitForTimeout(ms), M = '.modal-wrap.open';
  await p.goto('http://localhost:8765/'); await W(500);
  await p.evaluate(() => {
    const t = U.today(); S.routine = []; S.settings.technicians = [{ name: 'Carlos Souza' }];
    const T = (id, title, dueTime, dur, o) => S.tasks.push({ id, title, priority: 'media', status: 'pendente', category: 'administrativo', dueDate: t, dueTime, dur, createdAt: '', ...o });
    T('r', 'Atualizar planilha', '', 0, { status: 'andamento' });
    T('a', 'Ligar para o fornecedor', '15:00', 30); T('b', 'Enviar proposta', '15:30', 30); T('c', 'Conferir estoque', '17:30', 15); T('v', 'Já passou', '09:00', 30); T('am', 'De amanhã', '15:00', 30, { dueDate: U.addDays(t, 1) });
    S.events.push({ id: 'e1', date: t, time: '16:00', title: 'Reunião de operação', reuniao: true });
    S.days[t] = [{ id: 'bl', start: '14:30', end: '15:10', title: 'Rondas', category: 'operacional', priority: 'media', status: 'pendente', notes: '', fixed: false }];
    commit();
  }); await W();
  const foto = () => p.evaluate(() => JSON.stringify({ t: S.tasks.map(x => [x.id, x.dueDate, x.dueTime, x.status, !!x.pausada]), d: S.days, o: S.occurrences }));
  const antes = await foto();

  const bt = p.locator('#view [data-act=capture][data-type=imprevisto]').first();
  const cx = await bt.boundingBox();
  check(cx && cx.y + cx.height < 400 && cx.height >= 44, 'botão Imprevisto à vista no topo de Hoje, com 44 px');
  await bt.tap(); await W();
  check((await p.textContent(`${M} h2`)) === 'Registrar imprevisto' && await p.locator(`${M} input:visible, ${M} select:visible, ${M} textarea:visible`).count() === 1, '1 toque abre; só o que aconteceu e a duração');
  check(await p.locator(`${M} [data-dur="30"].on`).count() === 1, '30 min já vem marcado');
  await p.locator(`${M} #cap-t`).fill('Câmeras offline no cliente X'); await W(100);
  // A pessoa demora 7 minutos com a janela aberta: vale a hora de registrar
  await p.clock.runFor(7 * 60000); await W();
  const prev = (await p.textContent(`${M} .cap-prev`)).replace(/\s+/g, ' ');
  check(prev.includes('das 14:57 às 15:27') && prev.includes('Ligar para o fornecedor') && prev.includes('15:00'), `a prévia acompanha a hora e mostra o que muda: ${prev}`);
  await p.tap(`${M} [data-det]`); await W(100);
  check(await p.locator(`${M} #cap-who`).isVisible() && await p.locator(`${M} #cap-oprio`).isVisible() && await p.locator(`${M} #cap-obs`).isVisible() && await p.inputValue(`${M} #cap-t`) === 'Câmeras offline no cliente X', 'detalhes opcionais num toque, sem perder o texto');
  await p.tap(`${M} [data-save]`); await W(400);
  const s = await p.evaluate(() => ({ t: Object.fromEntries(S.tasks.map(x => [x.id, x.dueTime])), d: S.days[U.today()], o: S.occurrences[0], r: S.tasks.find(x => x.id === 'r').status, hoje: S.tasks.filter(x => x.id !== 'am').every(x => x.dueDate === U.today()) }));
  const oc = s.d.find(x => x.occurrenceId);
  check(oc.start === '14:57' && oc.end === '15:27' && s.o.time === '14:57', 'começa na hora em que registrou (14:57), não na de abrir a janela nem arredondada');
  const ron = s.d.find(x => x.id === 'bl');
  check(ron.start === '15:27' && ron.end === '15:40', `a atividade interrompida continua depois, com os 13 min que faltavam: ${ron.start}–${ron.end}`);
  check(s.t.a === '17:00' && s.t.b === '17:30' && s.t.c === '18:00', `as tarefas seguintes andam em ordem e desviam da reunião das 16:00: ${s.t.a}, ${s.t.b}, ${s.t.c}`);
  check(s.t.v === '09:00' && s.t.am === '15:00' && s.hoje && s.r === 'pendente', 'o que já passou e o que é de amanhã não mudam; a em execução pausa');
  const av = await p.locator('.toast').last().textContent();
  check(av.includes('14:57') && av.includes('“Ligar para o fornecedor” 17:00') && av.includes('expediente'), `o aviso mostra os novos horários: ${av}`);
  const card = (await p.locator('.hj-ag.oc').textContent()).replace(/\s+/g, ' ');
  check(card.includes('Câmeras offline') && card.includes('14:57 – 15:27'), 'aparece em Agora, em Hoje');
  await p.clock.runFor(35 * 60000); await W();
  check((await p.locator('.hj-ag.oc').textContent()).includes('passou 5 min do previsto'), 'Agora acompanha a hora e não some quando passa do previsto');
  check(await p.locator('.hj-ag.oc [data-act=occStatus][data-s=concluida]').count() === 1, 'dá para resolver ali mesmo');

  // Desfazer devolve tudo
  await p.evaluate(a => { const x = JSON.parse(a); S.days = x.d; S.occurrences = []; S.tasks.forEach(y => { const z = x.t.find(q => q[0] === y.id); y.dueTime = z[2]; y.status = z[3]; delete y.pausada; }); commit(); }, antes);
  await p.clock.setSystemTime(new Date('2026-11-12T14:57:00-03:00')); await p.evaluate(() => App.render());
  await bt.tap(); await W(); await p.locator(`${M} #cap-t`).fill('Portão travado'); await p.tap(`${M} [data-save]`); await W(400);
  check(await foto() !== antes, 'registrou de novo');
  await p.locator('.toast').last().locator('.link').tap(); await W();
  check(await foto() === antes, 'Desfazer devolve horários, tarefas em execução, agenda e tira o imprevisto');
  // Começar um imprevisto já anotado também empurra as tarefas, e desfaz
  await bt.tap(); await W(); await p.locator(`${M} #cap-t`).fill('Falta de energia'); await p.tap(`${M} [data-dur="0"]`); await p.tap(`${M} [data-save]`); await W(400);
  const so = await foto();
  check(JSON.parse(so).t.join() === JSON.parse(antes).t.join() && JSON.parse(so).o[0].status === 'pendente', '"Só anotar" não mexe em nada');
  await p.evaluate(() => Occ.comecar(S.occurrences[0])); await W(400);
  check(await p.evaluate(() => S.tasks.find(x => x.id === 'a').dueTime) === '17:00', '"Começar" empurra as tarefas também');
  await p.locator('.toast').last().locator('.link').tap(); await W();
  check(await foto() === so, '…e Desfazer devolve');

  // Aberto = uma vez só em Hoje (Agora ou quadro vermelho), em qualquer situação, e os números batem com o que está listado
  const nome = t => p.evaluate(t => { let n = 0; const w = document.createTreeWalker(document.querySelector('#view'), NodeFilter.SHOW_TEXT); while (w.nextNode()) if (w.currentNode.textContent.includes(t)) n++; return n; }, t);
  await p.evaluate(() => { S.occurrences = []; S.days = {}; S.tasks = S.tasks.filter(x => x.id !== 'v' && x.id !== 'r'); S.tasks.push({ id: 'vv', title: 'Tarefa de ontem', priority: 'media', status: 'pendente', dueDate: U.addDays(U.today(), -1), dueTime: '', createdAt: '' }); commit(); });
  await bt.tap(); await W(); await p.locator(`${M} #cap-t`).fill('Portão travado'); await p.tap(`${M} [data-save]`); await W(400);
  await p.tap('.hj-tl-h'); await W();
  const olha = async q => {
    check(await nome('Portão travado') === 1, `${q}: o imprevisto aparece uma vez só, com a linha do tempo aberta`);
    const c = await p.evaluate(() => ({ topo: +document.querySelector('.in-carga [data-g=atrasadas] b').textContent, lista: document.querySelectorAll('.hj .task .dl-late, .hj .hj-ag .dl-late, .hj .tk-foco .dl-late').length, badge: App.badge('dashboard').n, alerta: !!document.querySelector('.hj-tl .a-red') }));
    check(c.topo === 1 && c.lista === 1 && c.badge === 2 && !c.alerta, `${q}: 1 atrasada no topo e na lista (a tarefa), 1 imprevisto no selo ${JSON.stringify(c)}`);
  };
  await olha('em andamento'); check(await p.locator('.hj-ag.oc').count() === 1 && /imprevisto aberto/.test(await p.textContent('.hj-tl .ag-occ')), 'está em Agora; a linha do tempo só marca o horário ocupado');
  await p.screenshot({ path: OUT + '/imprevisto-uma-vez.png', fullPage: true });
  await p.clock.setSystemTime(new Date('2026-11-12T15:29:00-03:00')); await p.evaluate(() => App.render()); await olha('passou do tempo');
  await p.clock.setSystemTime(new Date('2026-11-12T15:10:00-03:00')); await p.evaluate(() => { const o = S.occurrences[0]; Actions.occStatus({ id: o.id, s: 'pendente' }); }); await W(); await olha('pausado dentro do horário');
  check(await p.locator('.oc-painel .oc-card').count() === 1 && await p.locator('.hj-ag.oc').count() === 0, 'pausado: fica no quadro vermelho, com Começar');
  await p.evaluate(() => { Occ.comecar(S.occurrences[0]); S.occurrences.push({ id: 'o2', title: 'Nobreak apitando', priority: 'alta', status: 'pendente', date: U.today(), time: '15:00', scheduled: null, createdAt: '' }); commit(); }); await W();
  check(/Mais 1 imprevisto aberto/.test(await p.textContent('.oc-h')), 'com um em Agora, o quadro diz "Mais 1": a soma bate com o selo');
  check(/Histórico de imprevistos \(0 encerrados\)/.test(await p.textContent('.hj-hist')), 'o histórico só conta os encerrados');
  await p.tap('.hj-hist'); await W(); check(await p.locator('.occ').count() === 0 && /2 imprevistos abertos estão em Hoje/.test(await p.textContent('.tk-emhoje')), 'histórico: os abertos viram uma linha que leva a Hoje');
  await p.tap('[data-act=occFilter][data-v=abertas]'); await W(); check(await p.locator('.occ [data-act=occSchedule]').count() === 2, 'editar, reagendar e excluir continuam em Abertos');
  await p.tap('#bottom-nav a[href="#dashboard"]'); await W(); await p.locator('.hj-ag.oc [data-act=occStatus]').tap(); await W();
  check(/\(1 encerrado\)/.test(await p.textContent('.hj-hist')) && await p.evaluate(() => App.badge('dashboard').n) === 2, 'resolveu: passa para o histórico e o selo diminui');
  check(await p.evaluate(() => document.documentElement.scrollWidth) <= 393 && !errs.length, 'cabe em 393 px, sem erros ' + errs);
  await b.close();
})().catch(e => { console.error(e.message.startsWith('FALHOU') ? e.message : 'ERRO ' + e.message); process.exit(1); });
