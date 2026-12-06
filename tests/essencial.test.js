// FlowFire Essencial (python3 build.py --essencial): app à parte, só com o essencial, dados separados do oficial
const { chromium } = require('playwright');
let pass = 0, fail = 0; const check = (c, m) => { if (c) { pass++; console.log('  ok -', m); } else { fail++; console.log('  XX -', m); } };
const atobSafe = u => { try { return Buffer.from(u.split(',')[1], 'base64').toString(); } catch (e) { return ''; } };
const OFICIAL = 'http://localhost:8765/dist/gestao-rotina.html', ESS = 'http://localhost:8765/dist/gestao-rotina-essencial.html';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const W = ms => p.waitForTimeout(ms);
  const go = async h => { await p.evaluate(x => { location.hash = x; }, h); await W(300); };

  // [1] Canal e dados próprios
  await p.goto(OFICIAL); await W(500);
  await p.evaluate(() => { S.tasks.push({ id: 'real1', title: 'Tarefa REAL', status: 'pendente', priority: 'media', category: 'administrativo', createdAt: new Date().toISOString() }); commit(); });
  await p.goto(ESS); await W(600);
  check(await p.evaluate(() => CANAL_ESSENCIAL && !CANAL_TESTE && STORAGE_KEY.endsWith(':essencial')), '[1] canal Essencial com chave própria no aparelho');
  check((await p.title()).includes('FlowFire Essencial') && await p.locator('.teste-tag').count() === 0, '[1] título FlowFire Essencial, sem a marca TESTE');
  check(await p.evaluate(() => AudioDB.NAME.endsWith(':essencial')), '[1] gravações guardadas à parte');
  check(!(await p.evaluate(() => S.tasks.some(t => t.title === 'Tarefa REAL'))), '[1] começa sem os dados do oficial');
  await p.evaluate(() => { S.tasks.push({ id: 'e1', title: 'Tarefa ESSENCIAL', status: 'pendente', priority: 'media', category: 'administrativo', createdAt: new Date().toISOString() }); commit(); });
  const real = await p.evaluate(() => JSON.parse(localStorage.getItem('gestao-rotina-wibicam:v1')));
  check(real.tasks.some(t => t.title === 'Tarefa REAL') && !real.tasks.some(t => t.title === 'Tarefa ESSENCIAL'), '[1] mexer no Essencial não altera os dados do oficial');
  check(await p.evaluate(() => !Fire.supported() && !Drive.supported()), '[1] sem conta FlowFire e sem Google Drive');

  // [2] Botão "+" e Início
  await go('#dashboard');
  check(await p.locator('.dia-hero').count() === 0 && await p.locator('.eu-card').count() === 0, '[2] Início sem a data grande e sem o cartão do nome');
  check(await p.locator('.cal-home').count() === 1 && await p.locator('#bottom-nav .bn-rec').count() === 1, '[2] Início com o calendário e o botão Gravar');
  await p.evaluate(() => { S.occurrences.push({ id: 'oc1', title: 'Câmera offline', status: 'pendente', priority: 'urgente', date: U.today(), time: '09:00', createdAt: new Date().toISOString() }); commit(); });
  await go('#dashboard');
  check(await p.locator('.oc-card').count() === 1, '[2] quadro de imprevistos no Início');
  await p.locator('#fab').tap(); await W(300);
  const tipos = await p.locator('.cap-tipo').evaluateAll(els => els.map(e => e.dataset.type));
  check(JSON.stringify(tipos) === '["tarefa","imprevisto","compromisso"]', '[2] "+" só com Tarefa, Imprevisto e Compromisso: ' + tipos.join(','));
  await p.fill('.modal-wrap.open textarea', 'Visita ao cliente às 15h');
  await p.locator('.cap-tipo[data-type=compromisso]').tap(); await W(300);
  check(await p.locator('.modal-wrap.open [name=pauta]').count() === 0 && await p.locator('.modal-wrap.open [name=toAgenda]').count() === 0, '[2] Compromisso sem Pauta e sem "adicionar na agenda"');
  check(await p.inputValue('.modal-wrap.open [name=title]') === 'Visita ao cliente às 15h' && await p.inputValue('.modal-wrap.open [name=time]') === '15:00', '[2] Compromisso já vem com o texto e o horário');
  await p.click('.modal-wrap.open [data-submit]'); await W(300);
  check(await p.evaluate(() => S.events.some(e => e.title.startsWith('Visita ao cliente') && !e.reuniao)), '[2] Compromisso salvo');

  check((await p.textContent('.cal-home .calx-agenda')).includes('O dia por horário'), '[2] atalho "Agenda do dia" não fala de atividades da rotina');

  // [3] Tarefas: sem Foco de hoje, sem Rápidas e sem "tarefa grande"; ficam Por dia/Por prioridade e Filtros
  await p.evaluate(() => {
    const t = U.today(), base = { category: 'administrativo', status: 'pendente', createdAt: new Date().toISOString(), startDate: t, dueDate: t };
    S.tasks.push({ ...base, id: 'u1', title: 'Urgente do dia', priority: 'urgente', dueTime: '10:00', dur: 90 });
    S.tasks.push({ ...base, id: 'r1', title: 'Coisa rápida', priority: 'media', dueTime: '11:00', dur: 10 });
    commit();
  });
  await go('#tarefas');
  check(await p.locator('.tk-foco').count() === 0, '[3] sem Foco de hoje em Tarefas');
  check(await p.locator('.g-rapidas').count() === 0 && await p.locator('.tk-grande').count() === 0, '[3] sem grupo de Rápidas e sem marca de tarefa grande');
  check(await p.locator('.task', { hasText: 'Urgente do dia' }).count() === 1 && await p.locator('.task', { hasText: 'Coisa rápida' }).count() === 1, '[3] as duas tarefas aparecem na lista');
  check(await p.locator('.tk-visao').count() === 1 && await p.locator('[data-act=tkFiltros]').count() === 1, '[3] ficam a troca Por dia/Por prioridade e o botão Filtros');
  await go('#dashboard');
  check(await p.locator('.tk-foco').count() === 0, '[3] sem Foco de hoje no Início');

  // [4] Sem Rotina padrão, sem Intervalo agora / Reorganizar e sem "Quem faz"
  check(await p.evaluate(() => S.routine.length === 0 && S.settings.breakMode === 'nenhum' && D.routineFor(U.today()).length === 0), '[4] rotina padrão vazia e sem intervalo');
  await go('#agenda');
  check(await p.locator('[data-act=agBreak]').count() === 0 && await p.locator('[data-act=agMenu]').count() === 0, '[4] Agenda sem "Intervalo agora" e sem "Reorganizar"');
  check(!(await p.textContent('#view')).includes('Rotina padrão'), '[4] Agenda não manda cadastrar rotina');
  await p.locator('#fab').tap(); await W(300);
  check(await p.locator('#cap-who').count() === 0 && await p.locator('#cap-time').count() === 1, '[4] "+" de Tarefa sem "Quem faz?"');
  check(!(await p.textContent('.modal-wrap.open')).includes('rotina'), '[4] horários livres sem aviso de rotina');
  await p.locator('.cap-tipo[data-type=imprevisto]').tap(); await W(200);
  check(await p.locator('#cap-who').count() === 0, '[4] "+" de Imprevisto sem "Quem resolve?"');
  await p.keyboard.press('Escape'); await W(300);
  await p.evaluate(() => { if (document.querySelector('.modal-wrap.open')) UI.closeAll ? UI.closeAll() : document.querySelector('.modal-wrap.open [data-close]')?.click(); });
  await p.evaluate(() => Tasks.form(S.tasks.find(x => x.id === 'u1'))); await W(300);
  check(await p.locator('.modal-wrap.open [name=responsible]').count() === 0 && await p.locator('.modal-wrap.open [name=dueTime]').count() === 1, '[4] editar tarefa sem "Quem faz?"');
  await p.click('.modal-wrap.open [data-submit]'); await W(300);
  await p.evaluate(() => Occ.form(S.occurrences[0])); await W(300);
  check(await p.locator('.modal-wrap.open [name=responsible]').count() === 0, '[4] editar imprevisto sem "Quem resolve?"');
  await p.click('.modal-wrap.open [data-submit]'); await W(300);
  // dados do oficial com rotina: a rotina some ao receber (blocos futuros da rotina saem; o que foi feito fica)
  await p.evaluate(() => {
    const t = U.today(), ontem = U.addDays(t, -1), s = JSON.parse(JSON.stringify(S));
    s.routine = [{ id: 'rt1', start: '08:00', end: '09:00', title: 'Rotina do oficial', category: 'equipe', priority: 'media', freq: 'semanal', days: [0, 1, 2, 3, 4, 5, 6] }];
    s.settings.breakMode = 'flexivel';
    s.days = { [t]: [{ id: 'b1', routineId: 'rt1', start: '08:00', end: '09:00', title: 'Rotina do oficial', status: 'pendente' }, { id: 'b2', start: '10:00', end: '10:30', title: 'Imprevisto encaixado', category: 'imprevisto', status: 'pendente' }],
      [ontem]: [{ id: 'b3', routineId: 'rt1', start: '08:00', end: '09:00', title: 'Rotina feita', status: 'concluida' }] };
    Store.replace(s);
  });
  check(await p.evaluate(() => { const t = U.today(); return S.routine.length === 0 && S.settings.breakMode === 'nenhum' && S.days[t].length === 1 && S.days[t][0].id === 'b2' && S.days[U.addDays(t, -1)].length === 1; }), '[4] dados recebidos do oficial ficam sem rotina (imprevisto e histórico mantidos)');

  // [5] Configurações, menu e Guia
  await go('#config');
  const secs = await p.locator('section.cfg').evaluateAll(els => els.map(e => e.id.replace('cfg-', '')));
  check(JSON.stringify(secs) === '["voce","aparencia","lembretes","ia","jornada","dados"]', '[5] Configurações só com Você, Aparência, Lembretes, IA, Horário e Dados: ' + secs.join(','));
  check(await p.locator('.cfg-empresa').count() === 0 && await p.locator('#cfg-break').count() === 0 && await p.locator('[data-act=demoLoad]').count() === 0, '[5] sem empresa, intervalo e dados de demonstração');
  check(await p.locator('[data-act=xferIn]').count() === 1 && await p.locator('[data-act=dataExport]').count() === 1, '[5] dá para receber dados do FlowFire e fazer backup');
  check(!(await p.textContent('#cfg-ia')).includes('FlowFire/Drive'), '[5] IA não fala de conta nem Drive');
  await p.fill('#cfg-jornada [name=workEnd]', '17:30'); await p.click('#cfg-jornada button.primary'); await W(300);
  check(await p.evaluate(() => S.settings.workEnd === '17:30' && S.settings.breakMode === 'nenhum'), '[5] salvar o horário mantém sem intervalo');
  check(await p.evaluate(() => document.documentElement.scrollWidth <= 393), '[5] Configurações cabem em 393 px');
  await p.screenshot({ path: 'tests/output/essencial-config.png' });
  const menu = await p.evaluate(() => NAV_GROUPS.flatMap(([, ids]) => ids));
  check(JSON.stringify(menu) === '["dashboard","gravacoes","tarefas","imprevistos","config","guia"]', '[5] menu: Calendário, Gravações, Tarefas, Imprevistos, Configurações e Guia');
  check((await p.textContent('.brand')).includes('Essencial'), '[5] nome FlowFire Essencial no menu');
  await go('#guia');
  const guia = await p.textContent('#view');
  check(guia.includes('FlowFire Essencial') && !guia.includes('Reorganizar') && !guia.includes('conta FlowFire'), '[5] Guia do Essencial, sem Reorganizar nem conta');

  // [6] Ícone próprio (labaredas lilás em fundo claro)
  const iconeEss = await p.evaluate(() => document.querySelector('link[rel=icon]').href);
  check(atobSafe(iconeEss).includes('#f4eeff') && (await p.evaluate(() => document.querySelector('link[rel=apple-touch-icon]').href)).endsWith('/essencial/icon-180.png'), '[6] ícone do Essencial no site e no iPhone');

  // [7] Aviso de versão nova: o Essencial só olha os pré-lançamentos "essencial-v…" (o oficial continua com a "latest")
  await p.route('https://api.github.com/**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(
    r.request().url().includes('/releases/latest') ? { tag_name: 'v1.1.300' }
      : [{ tag_name: 'v1.1.300', draft: false, prerelease: false }, { tag_name: 'essencial-v1.0.7', draft: false, prerelease: true }, { tag_name: 'essencial-v1.0.3', draft: false, prerelease: true }]) }));
  const upd = async cur => p.evaluate(async c => {
    const nat = Native.available, pp = Native.P; Native.available = () => true; Native.P = () => ({ App: { getInfo: async () => ({ version: c }) } });
    Updater.info = null; await Updater.check(); Native.available = nat; Native.P = pp; return Updater.info;
  }, cur);
  const u1 = await upd('1.0.5');
  check(u1 && u1.v === '1.0.7' && u1.url.endsWith('/releases/download/essencial-v1.0.7/FlowFireEssencial.apk'), '[7] Essencial oferece a versão essencial-v1.0.7 (não a do FlowFire): ' + JSON.stringify(u1));
  check(!(await upd('1.0.7')), '[7] sem aviso quando já está na última do Essencial');
  await p.goto(OFICIAL); await W(500);
  const u2 = await upd('1.1.299');
  check(u2 && u2.v === '1.1.300' && u2.url.endsWith('/download/v1.1.300/GestaoRotina.apk'), '[7] FlowFire continua oferecendo só a versão dele');
  await p.unroute('https://api.github.com/**');

  // volta ao oficial: dados intactos
  await p.goto(OFICIAL); await W(500);
  check(await p.evaluate(() => S.tasks.some(t => t.title === 'Tarefa REAL') && !S.tasks.some(t => t.title === 'Tarefa ESSENCIAL')), 'oficial continua com os próprios dados');
  check(!errs.length, 'sem erros de JavaScript ' + errs.join(' | '));
  console.log(`\nRESULTADO: ${pass} ok, ${fail} falhas`);
  await b.close();
})().catch(e => { console.error('ERRO:', e.message); process.exit(1); });
