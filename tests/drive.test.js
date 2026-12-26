// Google Drive: (1) backup manual no Android, no site e no site de teste; (2) sincronização antiga de quem já estava ligado,
// até entrar na Conta FlowFire, quando os dados do Drive são juntados e ela desliga.
// O Google é simulado: um "Drive falso" em memória atende às mesmas chamadas da API real.
const OUT = require('path').join(__dirname, 'output'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
let pass = 0, fail = 0; const check = (c, m) => { if (c) { pass++; console.log('  ok -', m); } else { fail++; console.log('  XX -', m); } };

// ---------- Drive falso ----------
const drive = { files: {}, n: 0, calls: [], tokens: new Set(['tok-android', 'tok-web']) };
const parseMultipart = (body, ct) => {
  const b = ct.match(/boundary=([^;]+)/)[1];
  const parts = body.split('--' + b).filter(p => p.includes('\r\n\r\n'));
  return parts.map(p => p.slice(p.indexOf('\r\n\r\n') + 4).replace(/\r\n$/, ''));
};
async function fakeGoogle(route) {
  const req = route.request(), url = new URL(req.url()), auth = req.headers()['authorization'] || '';
  drive.calls.push(req.method() + ' ' + url.pathname);
  if (url.hostname === 'oauth2.googleapis.com') return route.fulfill({ status: 200, body: '' });
  if (url.hostname === 'accounts.google.com') return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
  if (!drive.tokens.has(auth.replace('Bearer ', ''))) return route.fulfill({ status: 401, json: { error: { message: 'Invalid Credentials' } } });
  const p = url.pathname;
  if (p === '/drive/v3/about') return route.fulfill({ json: { user: { emailAddress: 'lider@exemplo.com' } } });
  if (p === '/drive/v3/files' && req.method() === 'GET') {
    const q = url.searchParams.get('q');
    const name = (q.match(/name='([^']+)'/) || [])[1], parent = (q.match(/'([^']+)' in parents/) || [])[1];
    const files = Object.values(drive.files).filter(f => (!name || f.name === name) && !f.trashed && (!parent || f.parents.includes(parent)));
    return route.fulfill({ json: { files: files.map(f => ({ id: f.id, name: f.name, modifiedTime: new Date().toISOString(), appProperties: f.appProperties })) } });
  }
  if (p === '/drive/v3/files' && req.method() === 'POST') {
    const m = JSON.parse(req.postData()); const id = 'f' + (++drive.n);
    drive.files[id] = { id, name: m.name, mimeType: m.mimeType, parents: m.parents || [], appProperties: {} };
    return route.fulfill({ json: { id } });
  }
  const up = p.match(/^\/upload\/drive\/v3\/files(?:\/([^/]+))?$/);
  if (up) {
    const [meta, content] = parseMultipart(req.postData(), req.headers()['content-type']);
    const m = JSON.parse(meta); let id = up[1];
    if (!id) { id = 'f' + (++drive.n); drive.files[id] = { id, parents: m.parents || [] }; }
    Object.assign(drive.files[id], { name: m.name, appProperties: m.appProperties || {}, content });
    return route.fulfill({ json: { id } });
  }
  const one = p.match(/^\/drive\/v3\/files\/([^/]+)$/);
  if (one) {
    const f = drive.files[one[1]]; if (!f) return route.fulfill({ status: 404, json: { error: { message: 'not found' } } });
    if (url.searchParams.get('alt') === 'media') return route.fulfill({ status: 200, contentType: 'application/json', body: f.content });
    return route.fulfill({ json: { id: f.id, trashed: !!f.trashed, appProperties: f.appProperties } });
  }
  return route.fulfill({ status: 400, json: { error: { message: 'rota não simulada ' + p } } });
}
const F = require('./fake-fire');
const remoteState = () => { const f = Object.values(drive.files).find(x => x.name === 'gestao-rotina-dados.json'); return f && JSON.parse(f.content); };

(async () => {
  const b = await chromium.launch();
  const W = (p, ms = 300) => p.waitForTimeout(ms);
  const st = p => p.evaluate(() => JSON.parse(localStorage.getItem('gestao-rotina-wibicam:v1')));
  const skipTour = async p => { await W(p, 600); if (await p.locator('[data-tour=skip]').count()) { await p.locator('[data-tour=skip]').click(); await W(p); } };
  const fill = (p, n, v) => p.fill(`.modal-wrap.open [name="${n}"]`, v);
  const addTask = async (p, title) => { await p.evaluate(() => location.hash = '#tarefas'); await W(p); await p.evaluate(() => Tasks.form(null)); await W(p); await fill(p, 'title', title); await fill(p, 'dueTime', '09:00'); await p.locator('.modal-wrap.open [data-submit]').click(); await W(p); };

  // ---------- App Android (Capacitor simulado, com o plugin Google) ----------
  const actx = await b.newContext({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  await actx.route(/googleapis\.com|accounts\.google\.com/, fakeGoogle);
  await actx.route('https://api.github.com/**', r => r.fulfill({ json: {} }));
  await actx.addInitScript(() => {
    const listeners = {}; window.__fire = (ev, d) => (listeners[ev] || []).forEach(f => f(d || {}));
    window.__authorized = sessionStorage.getItem('__auth') === '1';
    window.Capacitor = { isNativePlatform: () => true, Plugins: {
      App: { addListener: (ev, f) => { (listeners[ev] = listeners[ev] || []).push(f); }, exitApp() {}, getInfo: async () => ({ version: '9.9.9' }) },
      Filesystem: { writeFile: async () => ({ uri: '' }), readFile: async () => { throw new Error('x'); } },
      Share: { share: async () => {} }, Printer: { print: async () => {} },
      LocalNotifications: { checkPermissions: async () => ({ display: 'denied' }), getPending: async () => ({ notifications: [] }), cancel: async () => {}, schedule: async () => {}, createChannel: async () => {}, registerActionTypes: async () => {}, addListener() {} },
      Sistema: { status: async () => ({ bateriaLiberada: true, fabricante: 'xiaomi' }), abrir: async () => {}, manterTela: async () => {} },
      Google: { autorizar: async (o) => {
        window.__authCalls = (window.__authCalls || 0) + 1;
        if (!window.__authorized && !o.interativo) { const e = new Error('É preciso autorizar'); e.code = 'PRECISA_AUTORIZAR'; throw e; }
        window.__authorized = true; sessionStorage.setItem('__auth', '1');
        return { accessToken: 'tok-android', escopos: o.escopos };
      } },
    } };
  });
  const a = await actx.newPage(); const errs = []; a.on('pageerror', e => errs.push('android: ' + e.message));
  await a.goto('http://localhost:8765/android-app/www/index.html'); await skipTour(a);
  console.log('\n[1] Sincronização antiga no app Android');
  // Aparelho que já estava ligado antes desta versão: a conexão está guardada nele
  const ligar = async p => { await p.evaluate(() => { Drive.setInfo({ email: 'lider@exemplo.com' }); Drive.lastAuto = 0; return Drive.sync({ interactive: true }); }); await W(p, 1200); };
  await addTask(a, 'Tarefa criada no celular');
  await ligar(a);
  await a.evaluate(() => Actions.cfgJump({ id: 'conta' })); await W(a);
  check((await a.textContent('#cfg-drive-antigo')).includes('sincronização antiga') && (await a.textContent('#cfg-drive-antigo')).includes('lider@exemplo.com'), 'Configurações → Conta explica que o aparelho ainda usa a sincronização antiga');
  check(await a.locator('[data-act=driveConnect], #cfg-outros #cfg-drive').count() === 0, 'ninguém novo se liga por aqui: o ajuste do Drive saiu');
  await a.screenshot({ path: OUT + '/drive-1-antigo.png' });
  let r = remoteState();
  check(r && r.state.tasks.some(t => t.title === 'Tarefa criada no celular') && r.device === 'app Android', 'quem já estava ligado continua sincronizando');
  check(Object.values(drive.files).some(f => f.name === 'Gestão de Rotina' && f.mimeType === 'application/vnd.google-apps.folder'), 'cria a pasta "Gestão de Rotina" no Drive');
  check((await a.textContent('#storage-status')).includes('Google Drive'), 'menu lateral: "Sincronizado com o Google Drive"');
  await addTask(a, 'Segunda tarefa do celular'); await W(a, 3200);
  check(remoteState().state.tasks.some(t => t.title === 'Segunda tarefa do celular'), 'alteração no celular sobe sozinha para o Drive (alguns segundos depois)');

  // ---------- Site (navegador, Google Identity Services simulado) ----------
  const wctx = await b.newContext({ viewport: { width: 1280, height: 860 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  await wctx.route(/googleapis\.com|accounts\.google\.com/, fakeGoogle);
  await wctx.addInitScript(() => {
    window.google = { accounts: { oauth2: { initTokenClient: cfg => ({ requestAccessToken: o => { window.__gisCalls = (window.__gisCalls || []).concat([o]); setTimeout(() => cfg.callback({ access_token: 'tok-web', expires_in: 3599 }), 50); } }) } } };
  });
  const w = await wctx.newPage(); w.on('pageerror', e => errs.push('web: ' + e.message));
  await w.goto('http://localhost:8765/index.html'); await skipTour(w);
  console.log('\n[2] Site ligado antes: recebe do Drive');
  await ligar(w);
  let ws = await st(w);
  check(ws.tasks.some(t => t.title === 'Segunda tarefa do celular'), 'site fica igual ao celular');

  console.log('\n[3] Site → celular');
  await addTask(w, 'Tarefa feita no computador'); await W(w, 3200);
  check(remoteState().state.tasks.some(t => t.title === 'Tarefa feita no computador') && remoteState().device === 'navegador', 'alteração no site sobe para o Drive');
  await a.evaluate(() => { Drive.lastAuto = 0; __fire('resume'); }); await W(a, 1500);
  let as = await st(a);
  check(as.tasks.some(t => t.title === 'Tarefa feita no computador'), 'ao voltar para o app, o celular baixa a alteração do site');
  check(as.settings.ia !== undefined && as.meta.updatedAt === remoteState().updatedAt, 'celular fica com a mesma versão do Drive');

  console.log('\n[4] Celular → site, ao reabrir o site');
  await addTask(a, 'Tarefa nova no celular depois'); await W(a, 3200);
  await w.reload(); await W(w, 1500);
  ws = await st(w);
  check(ws.tasks.some(t => t.title === 'Tarefa nova no celular depois'), 'site reaberto na mesma sessão baixa sozinho a alteração do celular');

  console.log('\n[5] Site com a conexão do Google vencida');
  await w.evaluate(() => { sessionStorage.removeItem('gr-drive-token'); Drive.token = null; Drive.lastAuto = 0; });
  await w.reload(); await W(w, 1500);
  check(await w.locator('.drive-banner [data-act=cfgJump]').count() === 1, 'conexão vencida: aviso leva para a Conta FlowFire e ainda deixa reconectar');
  await w.screenshot({ path: OUT + '/drive-4-reconectar.png' });
  await w.locator('.drive-banner [data-act=driveSync]').click(); await W(w, 1200);
  check(await w.locator('.drive-banner').count() === 0 && (await w.evaluate(() => Drive.state)) === 'ok', 'Reconectar o Drive reconecta e o aviso some');
  const last = (await w.evaluate(() => window.__gisCalls)).pop();
  check(last.prompt === '' && last.login_hint === 'lider@exemplo.com', 'reconexão não pede consentimento de novo (mesma conta)');

  console.log('\n[6] Arquivo apagado no Drive e token recusado');
  for (const f of Object.values(drive.files)) if (f.name === 'gestao-rotina-dados.json') f.trashed = true;
  await a.evaluate(() => { Drive.lastAuto = 0; __fire('resume'); }); await W(a, 1500);
  check(Object.values(drive.files).some(f => f.name === 'gestao-rotina-dados.json' && !f.trashed), 'arquivo apagado do Drive: o app cria de novo');
  drive.tokens.delete('tok-android'); await a.evaluate(() => { Drive.lastAuto = 0; __fire('resume'); }); await W(a, 1500);
  check((await a.evaluate(() => Drive.state)) === 'error', 'token recusado: mostra erro em vez de travar');
  drive.tokens.add('tok-android'); await a.evaluate(() => { Drive.lastAuto = 0; __fire('resume'); }); await W(a, 1500);
  check((await a.evaluate(() => Drive.state)) === 'ok', 'volta a sincronizar sozinho quando o Google aceita de novo');

  console.log('\n[7] Desconectar');
  await a.evaluate(() => Actions.cfgJump({ id: 'conta' })); await W(a);
  await a.locator('#cfg-drive-antigo [data-act=driveOff]').tap(); await W(a); await a.locator('.modal-wrap.open [data-yes]').tap(); await W(a, 500);
  check(await a.locator('#cfg-drive-antigo').count() === 0 && (await st(a)).tasks.length >= 3, 'desligar mantém os dados no celular');
  check(drive.calls.some(c => c.includes('/revoke')), 'desconectar revoga o acesso no Google');

  console.log('\n[8] Backup manual no Drive');
  const novoB = () => Object.values(drive.files).filter(f => /^flowfire-backup_/.test(f.name));
  await a.evaluate(() => { S.settings.ia.key = 'CHAVE-SECRETA'; commit(); App.ui.cfgOpen = { dados: true }; location.hash = '#config'; App.render(); }); await W(a);
  await a.locator('[data-act=driveGuardar]').tap(); await W(a, 1200);
  check(novoB().length === 1 && /^flowfire-backup_\d{4}-\d\d-\d\d_\d\dh\d\d\.json$/.test(novoB()[0].name), 'celular: "Guardar no Google Drive" cria um arquivo com data e hora');
  check(!novoB()[0].content.includes('CHAVE-SECRETA') && remoteState().state.tasks.length > 0, 'sem a chave da IA, e o arquivo antigo não é mexido');
  const n8 = (await st(a)).tasks.length;
  await a.evaluate(() => { S.tasks = []; commit(); }); await W(a);
  await a.locator('[data-act=driveBuscar]').tap(); await W(a, 1000);
  check(await a.locator('.modal-wrap.open .cp-lista li').count() === 2 && (await a.textContent('.modal-wrap.open')).includes('Sincronização antiga'), '"Buscar no Drive" lista os backups e o arquivo antigo');
  await a.screenshot({ path: OUT + '/drive-2-backups.png' });
  await a.locator('.modal-wrap.open .cp-lista li:not(:has-text("Sincronização antiga")) button').tap(); await W(a, 800);
  await a.locator('.modal-wrap.open [data-yes]').tap(); await W(a, 700);
  check((await st(a)).tasks.length === n8 && (await a.evaluate(() => S.settings.ia.key)) === 'CHAVE-SECRETA', 'restaura as tarefas e mantém a chave da IA do aparelho');
  const t = await wctx.newPage(); t.on('pageerror', e => errs.push('teste: ' + e.message));
  await t.goto('http://localhost:8765/dist/gestao-rotina-teste.html'); await W(t, 700);
  await t.evaluate(() => { S.tasks.push({ id: 'tt', title: 'Do teste', status: 'pendente', priority: 'media', category: 'equipe', createdAt: new Date().toISOString() }); commit(); App.ui.cfgOpen = { dados: true }; location.hash = '#config'; App.render(); }); await W(t);
  check(!(await t.evaluate(() => Drive.connected())), 'site de teste não usa a conexão antiga do app oficial');
  await t.locator('[data-act=driveGuardar]').click(); await W(t, 1200);
  const pt = Object.values(drive.files).find(f => f.name === 'Gestão de Rotina (teste)');
  check(pt && novoB().some(f => f.parents.includes(pt.id) && f.content.includes('Do teste')) && novoB().filter(f => !f.parents.includes(pt.id)).length === 1, 'no site de teste o backup vai para outra pasta, separado do real');
  await t.close();

  console.log('\n[9] Entrar na Conta FlowFire: junta o que está no Drive e desliga a sincronização antiga');
  const c = await F.device(b, { uid: 'd1', email: 'lider@exemplo.com', name: 'Líder' });
  c.on('pageerror', e => errs.push('conta: ' + e.message));
  await c.context().route(/googleapis\.com|accounts\.google\.com/, fakeGoogle);
  const tk = (id, title) => ({ id, title, status: 'pendente', priority: 'media', category: 'equipe', createdAt: new Date().toISOString() });
  await c.evaluate(t => { sessionStorage.setItem('gr-drive-token', JSON.stringify({ token: 'tok-web', exp: Date.now() + 3e6 })); Drive.setInfo({ email: 'lider@exemplo.com' }); return Drive.sync(); }, 0); await W(c, 800);
  const doDrive = await c.evaluate(() => S.tasks.length);
  const f9 = Object.values(drive.files).find(x => x.name === 'gestao-rotina-dados.json' && !x.trashed);   // outro aparelho gravou no Drive depois
  const d9 = JSON.parse(f9.content); d9.state.tasks.push(tk('od', 'Feita em outro aparelho')); d9.updatedAt = Date.now() + 5000; d9.state.meta.updatedAt = d9.updatedAt; f9.content = JSON.stringify(d9); f9.appProperties.updatedAt = String(d9.updatedAt);
  await c.evaluate(t => { clearTimeout(Drive.timer); S.tasks.push(t); Store.save(); clearTimeout(Drive.timer); App.ui.cfgOpen = { dados: true }; location.hash = '#config'; App.render(); }, tk('aq', 'Feita só aqui')); await W(c);
  const antes9 = f9.content;
  await c.click('[data-act=fireEntrar]'); await W(c, 1500);
  const tc = await c.evaluate(() => S.tasks.map(x => x.title));
  check(doDrive > 0 && tc.length === doDrive + 2 && tc.includes('Feita em outro aparelho') && tc.includes('Feita só aqui'), 'ficam as tarefas daqui e as que outro aparelho deixou no Drive');
  check(F.nuvem.d1 && F.nuvem.d1.tasks.v.includes('Feita em outro aparelho'), 'tudo sobe para a conta');
  check(!(await c.evaluate(() => Drive.connected())) && await c.locator('#cfg-drive-antigo').count() === 0, 'a sincronização antiga desliga sozinha');
  await c.evaluate(t => { S.tasks.push(t); commit(); }, tk('dp', 'Depois da conta')); await W(c, 3500);
  check(f9.content === antes9 && F.nuvem.d1.tasks.v.includes('Depois da conta'), 'daí em diante só a conta recebe; o arquivo do Drive fica como estava');

  check(!errs.length, 'sem erros de JavaScript ' + errs.join(' | '));
  console.log(`\nRESULTADO: ${pass} ok, ${fail} falhas`);
  await b.close();
})().catch(e => { console.error('ERRO:', e.message); process.exit(1); });
