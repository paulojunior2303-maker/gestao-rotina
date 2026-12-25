// Google Calendar (Fase 8): envia só o que tem dia e horário para um calendário do app e mostra os eventos do Google, sem mão dupla.
const OUT = require('path').join(__dirname, 'output'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const G = require('./fake-gcal'), F = require('./fake-fire');
let pass = 0, fail = 0; const check = (c, m) => { if (c) { pass++; console.log('  ok -', m); } else { fail++; console.log('  XX -', m); } };
const AGORA = '2026-11-11T09:00:00-03:00';   // quarta-feira
(async () => {
  const b = await chromium.launch(), errs = [];
  const pagina = async (url = 'http://localhost:8765/', extra) => {
    const ctx = await b.newContext({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
    await ctx.route(/googleapis\.com|accounts\.google\.com/, G.rota); await ctx.addInitScript(G.gis); if (extra) await ctx.addInitScript(extra);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date(AGORA) }); await p.goto(url); await p.waitForTimeout(500); return p;
  };
  const W = (p, ms = 350) => p.waitForTimeout(ms), M = '.modal-wrap.open';
  const tk = (id, title, o = {}) => ({ id, title, status: 'pendente', priority: 'media', category: 'equipe', createdAt: AGORA, dueDate: '', dueTime: '', ...o });
  const add = (p, ...l) => p.evaluate(l => { S.tasks.push(...l); commit(); }, l);
  const sinc = async p => { await p.evaluate(() => GCal.sync()); await W(p, 100); };
  const cfg = async p => { await p.evaluate(() => { App.go('mais'); }); await W(p, 150); await p.evaluate(() => Actions.cfgJump({ id: 'gcal' })); await W(p); };
  const titulos = () => G.doApp().map(e => e.summary).join('|');

  console.log('\n[1] Ligar');
  let p = await pagina();
  await add(p, tk('a1', 'Com dia e hora', { dueDate: '2026-11-12', dueTime: '14:00', dur: 45, description: 'texto reservado', responsible: 'Ana' }), tk('a2', 'Só com dia', { dueDate: '2026-11-12' }), tk('a3', 'Sem data'),
    tk('a4', 'Sem duração', { dueDate: '2026-11-13', dueTime: '08:00' }), tk('a5', 'Antiga', { dueDate: '2026-08-01', dueTime: '08:00' }), tk('a6', '[Exemplo] demo', { demo: true, dueDate: '2026-11-12', dueTime: '10:00' }),
    tk('a7', 'Cancelada', { status: 'cancelada', dueDate: '2026-11-12', dueTime: '10:00' }));
  await p.evaluate(() => { S.events.push({ id: 'Ev_Ç-1', title: 'Reunião de equipe', date: '2026-11-11', time: '23:45', reuniao: true, registro: null, notes: 'nota reservada' }, { id: 'e2', title: 'Dia todo', date: '2026-11-14', time: '' }); commit(); });
  await W(p, 6000 / 10);
  check(G.g.calls.length === 0, 'desligado: nada vai para o Google');
  await cfg(p);
  check(/Desligado/.test(await p.textContent('#cfg-gcal h3')) && await p.locator('#cfg-gcal [data-act=gcLigar]').isVisible(), 'Configurações → Outros ajustes tem "Google Calendar", desligado');
  await p.evaluate(() => { window.__gisNega = true; }); await p.tap('[data-act=gcLigar]'); await W(p);
  check(!(await p.evaluate(() => GCal.ligado())) && G.g.calls.length === 0, 'fechar a janela do Google deixa desligado');
  await p.evaluate(() => { window.__gisNega = false; window.__gisFalta = true; }); await p.tap('[data-act=gcLigar]'); await W(p);
  check(!(await p.evaluate(() => GCal.ligado())) && /permiss/i.test(await p.textContent('#toast-root')), 'permissão desmarcada: explica e não liga pela metade');
  await p.evaluate(() => { window.__gisFalta = false; }); await p.tap('[data-act=gcLigar]'); await W(p, 900);
  const esc = (await p.evaluate(() => window.__gis)).pop().scope;
  check(/calendar\.app\.created/.test(esc) && /calendar\.events\.readonly/.test(esc) && !/auth\/calendar(\s|$)|calendar\.events(\s|$)/.test(esc), 'pede para escrever só no calendário do app; os seus, só leitura');
  check(G.nosso() && G.nosso().summary === 'FlowFire', 'cria um calendário só dele, "FlowFire"');

  console.log('\n[2] O que vai para o Google');
  check(titulos() === 'Reunião de equipe|Com dia e hora|Sem duração', 'só o que tem dia e horário (sem data, só dia, exemplo, cancelada e antiga ficam de fora): ' + titulos());
  let e = G.doApp();
  check(e[1].start.dateTime.startsWith('2026-11-12T14:00') && e[1].end.dateTime.startsWith('2026-11-12T14:45') && e[1].start.timeZone === 'America/Sao_Paulo', 'horário e duração certos');
  check(e[2].end.dateTime.startsWith('2026-11-13T08:30') && e[0].end.dateTime.startsWith('2026-11-12T00:15'), 'sem duração vale 30 min, mesmo passando da meia-noite');
  check(!/reservad/.test(JSON.stringify(e)), 'observações e anotações não saem do app');
  check(e.every(x => x.reminders && x.reminders.useDefault === false), 'sem aviso repetido: quem lembra é o app');
  check(/Ligado/.test(await p.textContent('#cfg-gcal h3')), 'a linha mostra que está ligado');
  await p.screenshot({ path: OUT + '/gcal-1-config.png' });

  console.log('\n[3] Mudanças');
  G.g.calls = []; await sinc(p);
  check(!G.g.calls.some(c => !c.startsWith('GET')), 'nada mudou: nada é gravado de novo');
  await p.evaluate(() => { const x = S.tasks.find(t => t.id === 'a1'); x.title = 'Mudou'; x.dueTime = '15:00'; commit(); }); await p.clock.runFor(6000); await W(p, 500);
  check(titulos().includes('Mudou') && G.doApp().find(x => x.summary === 'Mudou').start.dateTime.startsWith('2026-11-12T15:00'), 'editar no app muda no Google sozinho, em segundos');
  await p.evaluate(() => { S.tasks.find(t => t.id === 'a1').status = 'concluida'; commit(); }); await sinc(p);
  check(titulos().includes('✓ Mudou'), 'concluída continua lá, com ✓');
  await p.evaluate(() => { S.tasks.find(t => t.id === 'a1').dueTime = ''; S.tasks = S.tasks.filter(t => t.id !== 'a4'); commit(); }); await sinc(p);
  check(titulos() === 'Reunião de equipe', 'perdeu o horário ou foi apagada no app: sai do Google');
  await p.evaluate(() => { const x = S.tasks.find(t => t.id === 'a1'); x.dueTime = '16:00'; x.status = 'pendente'; commit(); }); await sinc(p);
  check(titulos() === 'Reunião de equipe|Mudou', 'ganhou horário de novo: volta (o Google guarda o apagado com o mesmo número)');
  await p.evaluate(() => { S.tasks.find(t => t.id === 'a1').dueDate = '2026-08-02'; commit(); }); await sinc(p);
  check(G.doApp().find(x => x.summary === 'Mudou').start.dateTime.startsWith('2026-08-02'), 'item levado para uma data antiga também muda lá');
  await p.evaluate(() => { S.tasks.find(t => t.id === 'a1').dueDate = '2026-11-12'; commit(); }); await sinc(p);
  const C = G.nosso().id;
  G.g.evs[C].manual = { id: 'manual', status: 'confirmed', summary: 'Criado por mim no Google', start: { dateTime: '2026-11-12T09:00:00-03:00' }, end: { dateTime: '2026-11-12T10:00:00-03:00' } };
  G.doApp().find(x => x.summary === 'Mudou').summary = 'Mexido no Google'; await sinc(p);
  check(titulos().includes('Mudou') && !titulos().includes('Mexido') && titulos().includes('Criado por mim'), 'sem mão dupla: vale o do app; o que a pessoa criou à mão lá não é tocado');
  check(await p.evaluate(() => S.tasks.length + S.events.length) === 8, 'nada do Google entra nos dados do app');

  console.log('\n[4] Proteção contra apagar sem querer');
  const p2 = await pagina();   // aparelho novo, vazio, ligado na mesma conta Google
  await cfg(p2); await p2.tap('[data-act=gcLigar]'); await W(p2, 900);
  check(Object.values(G.g.cals).filter(c => c.doApp).length === 1, 'segundo aparelho usa o mesmo calendário, sem criar outro');
  check(titulos().includes('Mudou'), 'aparelho vazio não apaga o que o outro enviou');
  await p2.context().close();
  const antes = titulos(); await p.evaluate(() => { Store.replace(Store.defaults()); }); await sinc(p);
  check(titulos() === antes, 'trocar ou zerar os dados do app não limpa o calendário');
  const f = await F.device(b, { uid: 'g1', email: G.EMAIL, name: 'Líder' }); f.on('pageerror', x => errs.push('conta: ' + x.message));
  await f.context().route(/googleapis\.com|accounts\.google\.com/, G.rota); await f.evaluate(G.gis);
  await f.evaluate(() => { const d = U.addDays(U.today(), 1); S.tasks.push({ id: 'f1', title: 'Da conta', status: 'pendente', priority: 'media', category: 'equipe', createdAt: new Date().toISOString(), dueDate: d, dueTime: '10:00' }); commit(); return Fire.connect(); }); await W(f, 2500);
  await f.evaluate(() => { window.__ffCai = true; S.tasks[0].title = 'Ainda não subiu'; Store.save(); GCal.ligar(); }); await W(f, 1500);
  check(!titulos().includes('Ainda não subiu') && /conta/i.test(await f.evaluate(() => GCal.texto())), 'com a Conta FlowFire desatualizada, espera ela antes de enviar');
  await f.evaluate(() => { window.__ffCai = false; }); await W(f, 6500);
  check(titulos().includes('Ainda não subiu'), 'conta em dia: envia sozinho');
  await f.context().close();

  console.log('\n[5] Problemas');
  await add(p, tk('b1', 'Nova', { dueDate: '2026-11-12', dueTime: '11:00' }));
  G.g.off = [403, 'Google Calendar API has not been used in project 1 before or it is disabled.', 'accessNotConfigured']; await sinc(p);
  check(/não está ativada/.test(await p.evaluate(() => GCal.texto())), 'API desligada no Google Cloud: diz o que falta');
  G.g.off = [429, 'Rate Limit Exceeded', 'rateLimitExceeded']; await sinc(p);
  check(await p.evaluate(() => GCal.state) === 'error', 'limite do Google: fica em erro, sem travar');
  G.g.off = null; await p.clock.runFor(130000); await W(p, 500);
  check(titulos().includes('Nova'), 'tenta de novo sozinho e envia o que ficou para trás');
  G.g.cair = true; await p.evaluate(() => { S.tasks.find(t => t.id === 'b1').title = 'Nova sem rede'; commit(); }); await sinc(p);
  check(/conexão/.test(await p.evaluate(() => GCal.texto())), 'sem internet: diz isso');
  G.g.cair = false; await sinc(p); check(titulos().includes('Nova sem rede'), 'voltou a internet: envia');
  await p.evaluate(() => { GCal.token = null; sessionStorage.clear(); }); await sinc(p);
  check(await p.evaluate(() => GCal.state) === 'needs-auth' && (await p.evaluate(() => window.__gis.length)) >= 3, 'autorização vencida: pede um toque, sem abrir janela sozinho');
  await cfg(p); await p.tap('[data-act=gcSync]'); await W(p, 700);
  check(await p.evaluate(() => GCal.state) === 'ok', '"Atualizar agora" resolve');
  delete G.g.cals[C]; delete G.g.evs[C]; await sinc(p);
  check(!G.nosso() && /apagado/.test(await p.evaluate(() => GCal.texto())), 'calendário apagado no Google: avisa e não recria sozinho');
  await cfg(p); await p.tap('[data-act=gcRecriar]'); await W(p, 900);
  check(titulos().includes('Nova sem rede'), 'um toque cria de novo e reenvia');

  console.log('\n[6] Desligar');
  await cfg(p); await p.tap('[data-act=gcDesligar]'); await W(p); await p.tap(`${M} [data-yes]`); await W(p, 500);
  check(!(await p.evaluate(() => GCal.ligado())) && !!G.nosso() && await p.evaluate(() => S.tasks.length) === 1, 'desligar mantém o calendário no Google e os dados no app');
  await cfg(p); await p.tap('[data-act=gcLigar]'); await W(p, 900);
  await cfg(p); await p.tap('[data-act=gcDesligar]'); await W(p); await p.check(`${M} [name=apagar]`); await p.tap(`${M} [data-yes]`); await W(p, 600);
  check(!G.nosso() && !!G.g.cals[G.EMAIL], 'com a opção marcada, apaga só o calendário FlowFire');
  await p.context().close();

  console.log('\n[7] Site de teste e app Android');
  G.reset(); p = await pagina('http://localhost:8765/dist/gestao-rotina-teste.html');
  await add(p, tk('t1', 'Do teste', { dueDate: '2026-11-12', dueTime: '10:00' })); await cfg(p); await p.tap('[data-act=gcLigar]'); await W(p, 900);
  check(G.nosso().summary === 'FlowFire (teste)' && titulos() === 'Do teste', 'no site de teste o calendário é outro: "FlowFire (teste)"');
  await p.goto('http://localhost:8765/'); await W(p, 500);
  check(!(await p.evaluate(() => GCal.ligado())), 'ligar no teste não liga no oficial');
  await p.context().close();
  G.reset();
  p = await pagina('http://localhost:8765/android-app/www/index.html', () => {
    const nada = async () => ({}); window.Capacitor = { isNativePlatform: () => true, Plugins: { App: { addListener() {}, getInfo: async () => ({ version: '9.9.9' }) }, Filesystem: { writeFile: nada, readFile: async () => { throw new Error('x'); } },
      LocalNotifications: { checkPermissions: async () => ({ display: 'denied' }), requestPermissions: async () => ({ display: 'denied' }), getPending: async () => ({ notifications: [] }), cancel: nada, schedule: nada, createChannel: nada, registerActionTypes: nada, addListener() {} },
      Sistema: { status: nada, abrir: nada, manterTela: nada }, Google: { autorizar: async o => { window.__aut = o; return { accessToken: 'tok-android', escopos: o.escopos }; } } } };
  });
  await add(p, tk('n1', 'Do celular', { dueDate: '2026-11-12', dueTime: '10:00' })); await cfg(p); await p.tap('[data-act=gcLigar]'); await W(p, 900);
  check(titulos() === 'Do celular' && (await p.evaluate(() => window.__aut.escopos.length)) === 3, 'no app Android usa a conta do aparelho');
  check(await p.evaluate(() => document.documentElement.scrollWidth) <= 393, 'cabe em 393 px');
  await p.context().close();

  check(!errs.length, 'sem erros de JavaScript ' + errs.join(' | '));
  console.log(`\nRESULTADO: ${pass} ok, ${fail} falhas`);
  await b.close();
})().catch(e => { console.error('ERRO:', e.message); process.exit(1); });
