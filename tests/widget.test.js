// Widget do Android (Fase 7), lado do app web: resumo entregue ao widget, quando ele é enviado, toque que abre a Agenda e cores.
// O widget em si é conferido no emulador (tests/android/emulador.sh, no GitHub).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0; const check = (c, m) => { if (c) { pass++; console.log('  ok -', m); } else { fail++; console.log('  XX -', m); } };
(async () => {
  const b = await chromium.launch();
  const nova = async (url, launch) => {
    const ctx = await b.newContext({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
    await ctx.route('https://api.github.com/**', r => { ctx.github = (ctx.github || 0) + 1; return r.fulfill({ json: { tag_name: 'v9.9.9' } }); });
    await ctx.addInitScript(launch => {
      const ls = {}; window.__fire = (ev, d) => (ls[ev] || []).forEach(f => f(d || {})); window.__w = [];
      const nada = async () => ({});
      window.Capacitor = { isNativePlatform: () => true, Plugins: {
        App: { addListener: (ev, f) => { (ls[ev] = ls[ev] || []).push(f); }, getInfo: async () => ({ version: '1.1.6' }), getLaunchUrl: async () => launch ? { url: launch } : undefined, exitApp: nada },
        Filesystem: { writeFile: nada, readFile: async () => { throw new Error('vazio'); } },
        Widget: { salvar: async o => { window.__w.push(JSON.parse(o.dados)); } },
      } };
    }, launch);
    const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.clock.install({ time: new Date('2026-11-11T10:37:00-03:00') });   // quarta
    await p.goto('http://localhost:8765/dist/' + url); await p.waitForTimeout(500); await p.clock.runFor(1000);
    return { p, ctx };
  };
  const { p, ctx } = await nova('gestao-rotina.html');
  const ult = () => p.evaluate(() => window.__w[window.__w.length - 1]);
  const n = () => p.evaluate(() => window.__w.length);

  console.log('[1] Resumo');
  let w = await ult();
  check(w && w.dias.length === 14 && w.dias[0].d === '2026-11-11' && w.dias[13].d === '2026-11-24', 'ao abrir o app: 14 dias, a partir de hoje');
  check(w.dias.every(d => d.it.length === 0 && d.sem === 0), 'sem nada anotado: nada inventado');
  check(w.dias[0].util && !w.dias[3].util && !w.dias[4].util, 'sabe quais dias são úteis (sábado e domingo não)');
  await p.evaluate(() => {
    const t = U.today(), tk = (id, title, x) => S.tasks.push({ id, title, status: 'pendente', priority: 'media', category: 'administrativo', createdAt: new Date().toISOString(), dueDate: t, ...x });
    S.settings.workStart = '07:30'; S.settings.theme = 'claro';
    S.events.push({ id: 'e1', date: t, time: '14:00', title: 'Visita\n  ao cliente' }, { id: 'e2', date: U.addDays(t, 1), time: '09:00', title: 'Reunião de amanhã' });
    tk('t1', 'Conferir escala', { dueTime: '11:00', dur: 60 }); tk('t2', 'Já feita', { dueTime: '08:00', status: 'concluida' }); tk('t3', 'Cancelada', { dueTime: '09:00', status: 'cancelada' });
    tk('t4', 'Sem horário'); tk('t5', 'Sem horário feita', { status: 'concluida' }); tk('t6', 'Sem data', { dueDate: '' }); tk('t7', 'X'.repeat(400), { dueTime: '17:00' });
    commit();
  });
  await p.clock.runFor(600); w = await ult(); const h = w.dias[0].it;
  check(h.map(i => i.t.slice(0, 15)).join('|') === 'Já feita|Conferir escala|Visita ao clien|XXXXXXXXXXXXXXX', 'itens de hoje em ordem de horário, sem os cancelados');
  check(JSON.stringify(h[1]) === JSON.stringify({ t: 'Conferir escala', tp: 'tarefa', s: 660, e: 720, f: true, ok: false }), 'tarefa com duração: início, fim e situação');
  check(h[2].t === 'Visita ao cliente' && h[2].tp === 'agenda' && h[2].f === false && h[0].ok, 'compromisso sem fim marcado, texto numa linha só, e o que já foi feito');
  check(h[3].t.length === 120, 'título enorme é cortado');
  check(w.dias[0].sem === 1 && w.dias[1].it.length === 1 && w.exp.s === 450 && w.tema === 'claro', 'conta só as abertas sem horário; amanhã, expediente e tema vão junto');
  const g = await p.evaluate(() => { GCal.dias = { [U.today()]: [{ id: 'g', titulo: 'Médico', time: '15:00', end: '15:40' }, { id: 'g2', titulo: 'Feriado', time: '', end: '' }] }; return Widget.dados().dias[0].it.filter(i => ['Médico', 'Feriado'].includes(i.t)); });
  check(g.length === 1 && g[0].s === 900 && g[0].e === 940, 'evento do Google com horário entra; o de dia inteiro, não');

  const m = await p.evaluate(() => {
    const t = U.today(), tk = (id, title, x) => S.tasks.push({ id, title, status: 'pendente', priority: 'media', category: 'administrativo', createdAt: new Date().toISOString(), ...x });
    GCal.dias = { '2026-11-25': [{ id: 'g', titulo: 'Feriado', time: '', end: '' }] };
    tk('m1', 'Só com o dia', { dueDate: '2026-11-20' }); tk('m2', 'Atrasada', { dueDate: '2026-11-10' }); tk('m3', 'Longe', { dueDate: '2027-01-31' }); tk('m4', 'Fora', { dueDate: '2027-06-01' });
    for (let i = 0; i < 9; i++) tk('c' + i, 'Cheio ' + i, { dueDate: '2026-12-01', status: i ? 'pendente' : 'concluida' });
    return Widget.dados().mes;
  });
  check(m.de === '2026-10' && m.ate === '2027-01' && m.dias['2027-01-31'].n === 1 && !m.dias['2027-06-01'], 'mês: do mês passado até dois à frente');
  check(m.dias['2026-11-20'].it[0].t === 'Só com o dia' && m.dias['2026-11-20'].it[0].ab && m.dias['2026-11-25'].it[0].tp === 'google', 'mês: tarefa só com o dia e evento do Google de dia inteiro aparecem');
  check(m.dias['2026-12-01'].n === 9 && m.dias['2026-12-01'].it.length === 6 && m.dias['2026-12-01'].it[0].ok, 'mês: dia cheio manda 6 títulos e o total; a feita vai marcada');
  check(!m.dias['2026-11-11'].it.some(i => i.t === 'Atrasada') && m.dias['2026-11-10'].it[0].t === 'Atrasada' && !m.dias['2026-11-19'], 'mês: a atrasada fica no dia dela e dia vazio não é enviado');

  console.log('[2] Quando envia');
  let a = await n();
  await p.evaluate(() => { for (let i = 0; i < 5; i++) Store.save(); }); await p.clock.runFor(600);
  check(await n() === a + 1, 'várias mudanças seguidas viram um envio só');
  a = await n(); await p.evaluate(() => { Store.save(); window.__fire('pause'); });
  check(await n() === a + 1, 'saiu do app logo depois de anotar: envia na hora');
  a = await n(); await p.evaluate(() => window.__fire('pause'));
  check(await n() === a, 'sem mudança, sair do app não envia de novo');
  a = await n(); await p.evaluate(() => window.__fire('resume')); await p.clock.runFor(600);
  check(await n() === a + 1, 'voltar ao app atualiza o widget');
  a = await n(); await p.evaluate(() => GCal.guardarLidos([{ id: 'z', titulo: 'Novo', s: Date.now(), e: Date.now() + 1 }])); await p.clock.runFor(600);
  check(await n() === a + 1, 'eventos novos do Google atualizam o widget');
  check(await p.evaluate(async () => { Native.P().Widget.salvar = async () => { throw new Error('x'); }; Widget.enviar(); delete Native.P().Widget; Store.save(); return true; }), 'APK antigo sem o widget, ou erro nele, não atrapalha o app');

  console.log('[3] Toque no widget');
  await p.evaluate(() => { location.hash = '#tarefas'; App.ui.tkAba = 'mes'; }); await p.waitForTimeout(200);
  await p.evaluate(() => window.__fire('appUrlOpen', { url: 'https://exemplo.com/agenda' })); await p.waitForTimeout(150);
  check(await p.evaluate(() => App.route) === 'tarefas', 'outro endereço é ignorado');
  await p.evaluate(() => Capture.open()); await p.waitForTimeout(300);
  await p.evaluate(() => window.__fire('appUrlOpen', { url: 'flowfire://agenda' })); await p.waitForTimeout(150);
  check(await p.evaluate(() => App.route) === 'tarefas' && await p.locator('.modal-wrap').count() === 1, 'com uma anotação aberta, não perde o que está escrito');
  await p.keyboard.press('Escape'); await p.clock.runFor(800); await p.waitForTimeout(200);
  await p.evaluate(() => window.__fire('appUrlOpen', { url: 'flowfire://agenda' })); await p.waitForTimeout(200);
  check(await p.evaluate(() => App.route === 'dashboard' && App.ui.hjTl), 'app aberto: abre a linha do tempo de Hoje');
  await p.evaluate(() => window.__fire('appUrlOpen', { url: 'flowfire://dia/2026-12-01' })); await p.waitForTimeout(200);
  check(await p.locator('.in-tab.active').textContent() === 'Mês' && await p.locator('.calx-d.sel[data-k="2026-12-01"]').count() === 1, 'toque num dia do mês: abre a aba Mês nele');
  await p.evaluate(() => window.__fire('appUrlOpen', { url: 'flowfire://dia/2026-13-45' })); await p.waitForTimeout(150);
  check(await p.evaluate(() => Cal.st('home').sel) === '2026-12-01', 'dia que não existe é ignorado');
  check(p.errs.length === 0, 'sem erros na página' + (p.errs[0] ? ': ' + p.errs[0] : ''));
  const f = await nova('gestao-rotina-teste.html', 'flowfire://agenda');
  check(await f.p.evaluate(() => App.route) === 'dashboard' && await f.p.locator('.timeline').count() === 1, 'app fechado: abre direto na linha do tempo de Hoje');
  check(ctx.github === 1 && !f.ctx.github && await f.p.evaluate(() => !Updater.info), 'o APK de teste não oferece o oficial como atualização; o oficial continua conferindo');

  console.log('[4] Cores iguais às do app');
  const xml = fs.readFileSync(path.join(__dirname, '../android-app/android/app/src/main/res/values/widget_cores.xml'), 'utf8');
  for (const tema of ['escuro', 'claro', 'sol']) {
    const lista = [...xml.matchAll(new RegExp(`name="widget_${tema}_\\w+">(#\\w+)</color><!-- var ([\\w-]+) -->`, 'g'))].map(m => ['--' + m[2], m[1]]);
    const dif = await p.evaluate(([tema, lista]) => {
      S.settings.theme = tema; Theme.apply();
      const el = document.body.appendChild(document.createElement('i')), rgb = c => { el.style.color = c; return getComputedStyle(el).color; };
      const r = lista.filter(([v, hex]) => rgb(`var(${v})`) !== rgb(hex)).map(([v, hex]) => `${v} ${hex} ≠ ${rgb(`var(${v})`)}`); el.remove(); return r;
    }, [tema, lista]);
    check(lista.length === 16 && !dif.length, `tema ${tema}: 16 cores iguais ao CSS ${dif.join('; ')}`);
  }
  const web = await b.newPage(); await web.goto('http://localhost:8765/dist/gestao-rotina.html'); await web.waitForTimeout(400);
  check(await web.evaluate(() => { Store.save(); return Widget.timer === null; }), 'no navegador não faz nada');
  await b.close();
  console.log(`\n${pass} ok, ${fail} falhas`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERRO', e.message); process.exit(1); });
