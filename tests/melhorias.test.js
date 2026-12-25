// Pontos a melhorar (auditoria): lembretes ligados, marcar reunião em Gravações, tarefa com horário x rotina
const { chromium } = require('playwright');
const useRoutine12 = require('./rotina-exemplo');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  // O Chromium de teste começa com notificações "negadas": simula o navegador comum, que ainda não perguntou
  await ctx.addInitScript(() => { try { Object.defineProperty(Notification, 'permission', { get: () => 'default' }); } catch (e) {} });
  const p = await ctx.newPage();
  await p.clock.install({ time: new Date('2026-11-11T08:05:00-03:00') });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const W = (ms = 300) => p.waitForTimeout(ms), M = '.modal-wrap.open';
  await p.goto('http://localhost:8765/'); await W(600);
  // 1. Lembretes ligados por padrão
  check(await p.evaluate(() => S.settings.lembretes.on), 'instalação nova: lembretes ligados');
  check(await p.evaluate(() => Store.migrate({ settings: { lembretes: { on: false } }, meta: { v2: true, v3: true, v4: true, v5: true } }).settings.lembretes.on), 'quem já usava com lembretes desligados passa a receber (uma vez)');
  await p.evaluate(() => { S.settings.lembretes.on = false; commit(); }); await p.reload(); await W(600);
  check(!(await p.evaluate(() => S.settings.lembretes.on)), 'desligou numa instalação nova: continua desligado ao reabrir');
  await p.evaluate(() => { S.settings.lembretes.on = true; commit(); App.render(); }); await W(300);
  check(await p.locator('.lem-card [data-act=lemWebOn]').count() === 1, 'navegador: cartão "Quer ser avisado no horário?" com "Permitir avisos"');
  await p.tap('.lem-card [data-act=lemWebNao]'); await W();
  check(await p.locator('.lem-card').count() === 0, '"Agora não" esconde o cartão');
  // 2. Tudo pelo "+" do calendário (pedido do usuário): reunião, compromisso e feedback no dia escolhido
  await p.evaluate(() => { location.hash = '#gravacoes'; }); await W(400);
  check(await p.locator('[data-act=gvMarcar]').count() === 0, 'Gravações sem o botão repetido "Marcar reunião ou compromisso"');
  await p.evaluate(() => { location.hash = '#dashboard'; }); await W(400);
  await p.evaluate(() => Actions.quickAdd({ k: '2026-11-13' })); await W(300);
  check((await p.textContent(`${M} .modal-head h2`)).includes('sexta, 13/11'), 'dia escolhido no calendário aparece no título');
  // Os tipos saíram das abas e ficaram atrás de "Outro tipo" (issue #2, Fase 1): tarefa é sempre o padrão
  await p.tap(`${M} [data-outro]`); await W(150);
  const tipos = await p.locator(`${M} [data-type]`).evaluateAll(l => l.map(b => b.dataset.type));
  check(tipos.join() === 'imprevisto,reuniao,compromisso,feedback', '"Outro tipo" com Imprevisto, Reunião, Compromisso e Feedback');
  check(await p.evaluate(() => { return [...document.querySelectorAll('.modal-wrap.open [data-type]')].every(s => s.scrollWidth <= s.clientWidth + 1 && s.getBoundingClientRect().right <= innerWidth && s.getBoundingClientRect().height >= 44); }), 'os tipos cabem em 393 px, sem cortar o nome, com toque de 44 px');
  await p.locator(`${M} #cap-t`).fill('Reunião de metas às 10h');
  await p.tap(`${M} [data-type=reuniao]`); await W(400);
  check(await p.textContent(`${M} .modal-title, ${M} h2`).then(t => t.includes('Nova reunião')) && await p.inputValue(`${M} [name=title]`) === 'Reunião de metas' && await p.inputValue(`${M} [name=date]`) === '2026-11-13' && await p.inputValue(`${M} [name=time]`) === '10:00', 'Reunião abre o formulário já no dia escolhido, com o texto e o horário');
  await p.tap(`${M} [data-submit]`); await W(400);
  check(await p.evaluate(() => S.events.some(e => e.date === '2026-11-13' && e.time === '10:00' && e.reuniao)), 'reunião futura marcada (aparece no calendário)');
  await p.evaluate(() => Actions.quickAdd({ k: '2026-11-13' })); await W(300);
  await p.tap(`${M} [data-outro]`); await p.tap(`${M} [data-type=compromisso]`); await W(400);
  check(await p.textContent(`${M} .modal-title, ${M} h2`).then(t => t.includes('Novo compromisso')) && await p.inputValue(`${M} [name=date]`) === '2026-11-13', 'Compromisso abre o formulário no dia escolhido');
  await p.fill(`${M} [name=title]`, 'Visita técnica'); await p.tap(`${M} [data-submit]`); await W(400);
  check(await p.evaluate(() => S.events.some(e => e.title === 'Visita técnica' && e.date === '2026-11-13' && !e.reuniao)), 'compromisso salvo');
  await p.evaluate(() => Actions.quickAdd({ k: '2026-11-12' })); await W(300);
  await p.locator(`${M} #cap-t`).fill('Conversa sobre atrasos');
  await p.tap(`${M} [data-outro]`); await p.tap(`${M} [data-type=feedback]`); await W(400);
  check(await p.textContent(`${M} .modal-title, ${M} h2`).then(t => t.includes('Novo feedback')) && await p.inputValue(`${M} [name=date]`) === '2026-11-12', 'Feedback abre o formulário no dia escolhido');
  check((await p.inputValue(`${M} [name=iaNotas]`)) === 'Conversa sobre atrasos', '…com o texto nas anotações');
  await p.evaluate(() => document.querySelector('.modal-wrap.open [data-close], .modal-wrap.open .modal-x') && document.querySelector('.modal-wrap.open [data-close], .modal-wrap.open .modal-x').click()); await W(300);
  await p.evaluate(() => document.querySelector('.modal-wrap.open [data-close], .modal-wrap.open .modal-x') && document.querySelector('.modal-wrap.open [data-close], .modal-wrap.open .modal-x').click()); await W(300);
  await p.evaluate(() => { location.hash = '#tarefas'; }); await W(400);
  check(await p.evaluate(() => document.querySelector('#fab').dataset.act) === 'quickAdd', 'o "+" de Tarefas é o mesmo das outras telas');
  // 4. Tarefa com horário x rotina
  await useRoutine12(p);
  await p.evaluate(() => { S.days = {}; S.settings.breakMode = 'fixo'; commit(); location.hash = '#agenda'; App.ui.agendaDate = U.today(); });
  await W(400);
  await p.evaluate(() => Actions.quickAdd({}));  await W(300);
  await p.locator(`${M} #cap-t`).fill('Visita no cliente às 14h, 60 min'); await W(200);
  await p.tap(`${M} [data-save]`); await W(400);
  check((await p.locator('.toast').last().textContent()).includes('Bate com') && await p.locator('.toast .toast-chip:has-text("Reorganizar")').count() === 1 && await p.evaluate(() => [...document.querySelectorAll('.toast-chip')].every(c => c.getBoundingClientRect().right <= innerWidth)), 'tarefa com horário que bate com a rotina avisa e oferece "Reorganizar"');
  check(await p.locator('.ag-bate').count() === 1 && await p.locator('.blk-it:has-text("Visita no cliente") .badge:has-text("Conflito")').count() === 1, 'Agenda mostra o aviso e marca a tarefa como Conflito');
  const plano = await p.evaluate(() => Replan.plan(U.today()).map(x => [x.b.title, x.start, x.end]));
  const bateu = plano.filter(([, s, e]) => s < '15:00' && e > '14:00');
  check(!bateu.length, 'Reorganizar: nenhuma atividade da rotina fica entre 14:00 e 15:00 (desvia da tarefa)');
  await p.evaluate(() => { const r = Replan.apply(U.today(), Replan.plan(U.today())); commit(); App.render(); });
  await W(300);
  check(await p.locator('.ag-bate').count() === 0, 'depois de reorganizar, o aviso some');
  // Imprevistos em destaque (vêm antes de tudo)
  await p.evaluate(() => { S.occurrences = []; S.tasks.forEach(t => { if (t.status === 'andamento') t.status = 'pendente'; });
    S.tasks.push({ id: 'trun', title: 'Tarefa rodando', status: 'andamento', priority: 'media', category: 'administrativo', dueDate: U.today(), dueTime: '08:00', createdAt: '' },
      { id: 'trun2', title: 'Segunda rodando', status: 'andamento', priority: 'media', category: 'administrativo', dueDate: U.today(), dueTime: '', createdAt: '' }); commit(); location.hash = '#agenda'; });
  await W(400);
  await p.evaluate(() => { location.hash = '#tarefas'; }); await W(300);
  check(await p.locator('.oc-card').count() === 0 && await p.locator('.oc-painel').count() === 0 && await p.locator('.tk-oc').count() === 0, 'sem imprevisto: nada de quadro nem botão repetido em Tarefas');
  await p.evaluate(() => Actions.quickAdd({})); await W(300);
  await p.tap(`${M} [data-outro]`); await p.tap(`${M} [data-type=imprevisto]`); await W(200);
  check((await p.textContent(`${M} .modal-head h2`)) === 'Registrar imprevisto' && await p.locator(`${M} #cap-odue`).count() === 0, '"+" → Imprevisto, sem prazo');
  await p.locator(`${M} #cap-t`).fill('Câmera do portão caiu'); await p.tap(`${M} [data-dur="0"]`); await p.tap(`${M} [data-save]`); await W(400);
  check(await p.locator('.oc-card', { hasText: 'Câmera do portão caiu' }).count() === 1, 'imprevisto registrado aparece em destaque no topo de Tarefas');
  await p.evaluate(() => { location.hash = '#agenda'; }); await W(300);
  check(await p.locator('.oc-card', { hasText: 'Câmera do portão caiu' }).count() === 1, '…e no topo da agenda do dia');
  await p.evaluate(() => { location.hash = '#dashboard'; }); await W(300);
  check(await p.locator('.oc-card').count() === 0 && (await p.textContent('#bottom-nav a[href="#mais"] .nav-badge')) === '1 imprevisto aberto', '…mas não na tela inicial (Fase 2): lá fica só o número em Mais, na barra');
  await p.tap('.in-tab[data-v=mes]'); await W(300);
  check(await p.locator('.calx-d.today.has-occ').count() === 1, 'na aba Mês, o dia de hoje fica marcado em vermelho');
  await p.evaluate(() => { location.hash = '#agenda'; }); await W(300);
  check(await p.locator('.toast').count() === 1 && await p.evaluate(() => { const r = document.querySelector('.oc-card [data-act=occComecar]').getBoundingClientRect(); return !document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('.toast'); }), 'fica só o último aviso, e ele não tapa o "Começar" do imprevisto');
  const antesOc = await p.evaluate(() => JSON.stringify(D.dayBlocks(U.today())));
  await p.tap('.oc-card [data-act=occComecar]'); await W(400);
  const avOc = await p.locator('.toast').last().textContent();
  check(avOc.includes('2 tarefas pausadas: “Tarefa rodando” e “Segunda rodando”'), 'o aviso diz quantas e quais tarefas o imprevisto pausou');
  await p.locator('.toast').last().locator('.link').tap(); await W(400);
  const volta = await p.evaluate(() => ({ t: S.tasks.filter(t => t.status === 'andamento').map(t => t.id).join(), p: S.tasks.some(t => t.pausada), o: S.occurrences.find(o => o.title === 'Câmera do portão caiu'), d: JSON.stringify(D.dayBlocks(U.today())) }));
  check(volta.t === 'trun,trun2' && !volta.p && volta.o && volta.o.status === 'pendente' && !volta.o.scheduled && volta.d === antesOc, '"Desfazer" devolve as duas tarefas em execução, a agenda e o imprevisto como estavam');
  await p.tap('.oc-card [data-act=occComecar]'); await W(400);
  let s9 = await p.evaluate(() => ({ o: S.occurrences.find(o => o.title === 'Câmera do portão caiu'), t: S.tasks.find(t => t.id === 'trun'), d: D.dayBlocks(U.today()) }));
  check(s9.o.status === 'andamento' && s9.o.scheduled && s9.d.some(b => b.occurrenceId === s9.o.id) && s9.t.status === 'pendente' && s9.t.pausada, '"Começar": entra na agenda agora e pausa as tarefas que estavam em execução');
  await p.evaluate(() => Actions.tkSet({ id: 'trun', s: 'andamento' })); await W(200);
  check((await p.evaluate(() => S.tasks.find(t => t.id === 'trun').status)) === 'andamento', 'com o imprevisto em andamento, a tarefa começa do mesmo jeito (Fase 3: antes era bloqueada)');
  await p.evaluate(() => Actions.tkSet({ id: 'trun2', s: 'concluida' })); await W(200);
  check((await p.evaluate(() => { const o = S.tasks.find(t => t.id === 'trun2'); return o.status + '|' + !!o.pausada; })) === 'concluida|false', '…e a pausada conclui direto, sem retomar antes');
  await p.tap('.oc-card.run [data-s=concluida]'); await W(400);
  check(await p.locator('.oc-card').count() === 0 && (await p.evaluate(() => S.occurrences[0].status)) === 'concluida', '"Resolvido" tira o imprevisto do destaque');
  // O outro caminho: imprevisto registrado já com tempo ("+ Imprevisto" → 30 min) também pausa todas, diz quais e desfaz
  await p.evaluate(() => { S.tasks = ['Ronda A', 'Ronda B', 'Ronda C'].map((title, i) => ({ id: 'rd' + i, title, status: 'andamento', priority: 'media', category: 'administrativo', dueDate: '', dueTime: '', createdAt: '' })); commit(); Capture.open({ type: 'imprevisto' }); }); await W(300);
  await p.locator(`${M} #cap-t`).fill('Switch queimou'); await p.tap(`${M} [data-dur="30"]`); await p.tap(`${M} [data-save]`); await W(400);
  check((await p.locator('.toast').last().textContent()).includes('3 tarefas pausadas: “Ronda A”, “Ronda B” e “Ronda C”') && await p.evaluate(() => S.tasks.every(t => t.status === 'pendente' && t.pausada)), 'imprevisto registrado com tempo pausa todas e diz quais');
  await p.locator('.toast').last().locator('.link').tap(); await W(400);
  check(await p.evaluate(() => S.tasks.every(t => t.status === 'andamento' && !t.pausada) && !S.occurrences.some(o => o.title === 'Switch queimou')), '"Desfazer" devolve as três em execução e tira o imprevisto');
  // Prioridade (pedido do usuário: as importantes não se perdem no meio das simples)
  await p.evaluate(() => {
    const t = U.today(), tm = U.addDays(t, 1);
    const mk = (id, title, priority, dueDate, dueTime) => S.tasks.push({ id, title, priority, status: 'pendente', category: 'administrativo', dueDate, dueTime, dur: 30, createdAt: '' });
    S.tasks = []; S.days = {};
    mk('pb1', 'Simples hoje 1', 'baixa', t, '09:00'); mk('pm1', 'Média hoje', 'media', t, '09:30'); mk('pa1', 'Alta hoje', 'alta', t, '16:00');
    mk('pu1', 'Urgente hoje', 'urgente', t, '17:00'); mk('pa2', 'Alta atrasada', 'alta', U.addDays(t, -1), '10:00'); mk('pa3', 'Alta sem hora', 'alta', t, '');
    mk('pa4', 'Alta quatro', 'alta', t, '15:00'); mk('pb2', 'Simples hoje 2', 'baixa', t, '11:00'); mk('pb3', 'Simples amanhã', 'baixa', tm, '09:00');
    localStorage.removeItem('ff-tk-visao'); App.ui.tkVisao = ''; commit(); location.hash = '#tarefas';
  }); await W(400);
  const foco = await p.locator('.tk-foco .fc-body strong').allTextContents();
  check(foco.length === 3 && foco[0].startsWith('Urgente hoje') && foco[1].startsWith('Alta atrasada'), 'Foco de hoje: as 3 mais importantes (urgente primeiro, depois a alta atrasada)');
  check((await p.textContent('.tk-foco .fc-mais')).includes('2 outras importantes'), '…e avisa quantas importantes ficaram de fora');
  const hoje = await p.locator('.task-list .task .tk-title').allTextContents();
  check(!hoje.some(x => foco.includes(x)) && hoje[0].startsWith('Alta hoje') && hoje[1].startsWith('Alta sem hora') && hoje[2].startsWith('Média hoje'), 'no grupo de hoje as importantes vêm primeiro e o que está no foco não se repete');
  check(await p.locator('.task-list .tk-simples').count() === 1 && !hoje.some(x => x.startsWith('Simples hoje')), 'as de prioridade baixa ficam recolhidas quando há mais importantes no dia');
  check((await p.textContent('.task-list .tk-simples')).includes('2 tarefas de prioridade baixa'), '…com a contagem');
  check(await p.locator('.tk-grp.g-amanha + .task .tk-title', { hasText: 'Simples amanhã' }).count() === 1, 'num dia só com tarefas de prioridade baixa, elas aparecem normalmente');
  await p.tap('.task-list .tk-simples'); await W(300);
  check(await p.locator('.task-list .task .tk-title', { hasText: 'Simples hoje 1' }).count() === 1, 'um toque mostra as de prioridade baixa');
  await p.tap('[data-act=tkVisao][data-v=prio]'); await W(300);
  const grps = await p.locator('.task-list .tk-grp').evaluateAll(l => l.map(g => g.className.match(/g-(\S+)/)[1]));
  check(grps.join() === 'pr-urgente,pr-alta,pr-media,pr-baixa' && await p.locator('.tk-foco').count() === 0, '"Por prioridade": grupos Urgente, Alta, Média e Baixa (sem o quadro do foco)');
  check((await p.textContent('.task-list .task:has-text("Média hoje") .tk-meta')).includes('hoje'), '…e cada tarefa mostra o dia');
  await p.reload(); await W(600);
  check(await p.locator('[data-act=tkVisao][data-v=prio].on').count() === 1, 'a escolha da visão fica guardada');
  await p.tap('[data-act=tkVisao][data-v=dia]'); await W(200);
  await p.evaluate(() => { App.ui.inicio = 'hoje'; location.hash = '#dashboard'; }); await W(400);
  check(await p.locator('.tk-foco .fc-it').count() === 3, 'o Foco de hoje também aparece na aba Hoje');
  await p.tap('.tk-foco .fc-mais'); await W(400);
  check(await p.evaluate(() => location.hash) === '#tarefas' && await p.locator('[data-act=tkVisao][data-v=prio].on').count() === 1, '"ver por prioridade" abre Tarefas por prioridade');
  // Horários livres conforme a prioridade
  const L = await p.evaluate(() => { const k = U.addDays(U.today(), 2); S.tasks = []; return ['urgente', 'alta', 'media', 'baixa'].map(pr => Agenda.livres(k, 30, { prio: pr }).map(x => x.h)); });
  check(L[0][0] === '08:00' && L[1][0] === '08:00' && L[3][L[3].length - 1] === '17:30' && L[3][0] > '15:00' && L[2][0] === '08:00' && L[2][5] > '15:00', 'horários livres: urgente/alta começam o mais cedo, baixa no fim do dia, média espalhada');
  // Prioridade, horários livres e "Outra data" saíram do "+" (issue #2, Fase 1): as sugestões continuam no formulário de editar
  await p.evaluate(() => { S.tasks.push({ id: 'pf1', title: 'Prioridade no formulário', priority: 'media', status: 'pendente', category: 'administrativo', dueDate: U.addDays(U.today(), 2), dueTime: '', createdAt: '' }); Actions.tkEdit({ id: 'pf1' }); }); await W(300);
  await p.selectOption(`${M} [name=priority]`, 'baixa'); await W(200);
  check((await p.locator(`${M} [data-livre]`).first().getAttribute('data-livre')) > '15:00' && (await p.textContent(`${M} .tk-livres`)).includes('fim do dia'), 'ao editar, trocar a prioridade muda os horários sugeridos');
  await p.keyboard.press('Escape'); await W(200);
  // Rápidas (até 15 min) juntas e marca de tarefa grande
  await p.evaluate(() => {
    const t = U.today(); S.tasks = [];
    const mk = (id, title, priority, dueTime, dur) => S.tasks.push({ id, title, priority, status: 'pendente', category: 'administrativo', dueDate: t, dueTime, dur, createdAt: '' });
    mk('r1', 'Rápida média', 'media', '10:00', 15); mk('r2', 'Rápida urgente', 'urgente', '10:30', 15); mk('r3', 'Normal', 'media', '11:00', 30);
    mk('g1', 'Grande alta', 'alta', '13:00', 120); mk('g2', 'Longa média', 'media', '15:00', 60);
    commit(); App.ui.tkVisao = 'dia'; location.hash = '#tarefas'; App.render();
  }); await W(400);
  check(await p.locator('.tk-grp.g-rapidas + .task .tk-title', { hasText: 'Rápida média' }).count() === 1 && await p.locator('.tk-grp.g-rapidas ~ .task', { hasText: 'Rápida urgente' }).count() === 0, 'Rápidas (até 15 min) juntas; urgente/alta continua entre as importantes');
  check(await p.locator('.tk-foco .fc-it', { hasText: 'Grande alta' }).locator('.tk-grande').count() === 1 && await p.locator('.task', { hasText: 'Longa média' }).locator('.tk-grande').count() === 0, '"tarefa grande" só nas de 1 h ou mais com prioridade alta/urgente');
  // Tarefas sem data fora do calendário (pedido do usuário: poluíam o dia) → uma linha só
  await p.evaluate(() => {
    const t = U.today(); S.tasks = [];
    ['Sem data 1', 'Sem data 2', 'Sem data 3'].forEach((title, n) => S.tasks.push({ id: 'sd' + n, title, priority: 'media', status: 'pendente', category: 'administrativo', dueDate: '', dueTime: '', createdAt: '' }));
    S.tasks.push({ id: 'cd1', title: 'Com data', priority: 'media', status: 'pendente', category: 'administrativo', dueDate: t, dueTime: '15:00', dur: 30, createdAt: '' });
    S.tasks.push({ id: 'at1', title: 'Atrasada de ontem', priority: 'media', status: 'pendente', category: 'administrativo', dueDate: U.addDays(t, -1), dueTime: '09:00', dur: 30, createdAt: '' });
    commit(); App.ui.inicio = 'mes'; location.hash = '#dashboard';
  }); await W(400);
  check(await p.locator('.calx-day .calx-it', { hasText: 'Sem data' }).count() === 0 && await p.locator('.calx-day .calx-it', { hasText: 'Com data' }).count() === 1 && await p.locator('.calx-day .calx-it', { hasText: 'Atrasada de ontem' }).count() === 1, 'Calendário: tarefas sem data saem da lista do dia (as com data e as atrasadas ficam)');
  check((await p.textContent('.calx-day .calx-semdata')).includes('3 tarefas sem data'), '…e viram uma linha só');
  await p.tap('.calx-day .calx-semdata'); await W(400);
  check(await p.evaluate(() => location.hash) === '#tarefas' && await p.locator('.task-list .task').count() === 3, 'a linha abre Tarefas só com as sem data');
  await p.evaluate(() => { App.ui.agendaDate = U.today(); location.hash = '#agenda'; }); await W(400);
  check(await p.locator('.blk-it', { hasText: 'Sem data' }).count() === 0 && await p.locator('.calx-semdata').count() === 1, 'na Agenda do dia também: só a linha');
  check(!errs.length, 'sem erros' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
