// Gravação fora do app (Android): o serviço do celular grava e a tela acompanha. Aqui o serviço é simulado do lado de fora da página
// (aparelho), então recarregar a página = a tela do app fechou e abriu de novo com a gravação viva. Botões da notificação = aparelho.botao().
// O serviço de verdade é conferido no emulador (tests/android/gravacao.sh). No fim, Pausar no navegador, com o microfone falso.
const OUT = require('path').join(__dirname, 'output'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const opts = { viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', permissions: ['microphone'] };
  const ia = async (ctx, reqs = []) => ctx.route('https://generativelanguage.googleapis.com/**', async r => {
    const j = r.request().postDataJSON(), txt = JSON.stringify(j), ok = text => r.fulfill({ json: { candidates: [{ content: { parts: [{ text }] } }] } });
    if (txt.includes('Transcreva fielmente')) { reqs.push(j); await new Promise(x => setTimeout(x, 900)); return ok('Comprar luvas amanhã.'); }
    if (txt.includes('Tarefa: /recado')) return ok(JSON.stringify({ resumo: '', itens: [{ tipo: 'tarefa', titulo: 'Comprar luvas', situacao: 'futuro', trechos: [{ fonte: 1, texto: 'Comprar luvas amanhã' }] }] }));
    return ok('ok');
  });

  /* ---- O aparelho: 1 byte de áudio = 1 ms ---- */
  const ap = { perm: 'prompt', avisos: true, pedidos: [], sai: 0, minimiza: 0, viva: null, arqs: {}, lerFalha: false, micFalha: false, page: null,
    ms() { const v = this.viva; return !v ? 0 : v.ms + (v.pausada ? 0 : Date.now() - v.desde); },
    agora() { const v = this.viva; return { id: v ? v.id : '', estado: !v ? '' : v.pausada ? 'pausada' : 'gravando', ms: this.ms(), mudo: !!(v && v.mudo), inicio: v ? v.inicio : 0, avisos: this.avisos }; },
    emite(e) { return this.page.evaluate(e => window.__ev && window.__ev('estado', e), e).catch(() => {}); },
    async botao(q) {
      const v = this.viva; if (!v) return;
      if (q === 'encerrar') return this.fim('pronta', '');
      if (q === 'continuar' && this.micFalha) return this.emite(this.agora());
      v.ms = this.ms(); v.desde = Date.now(); v.pausada = q === 'pausar'; await this.emite(this.agora());
    },
    async fim(estado, motivo, avisa = true) { const v = this.viva, ms = this.ms(); this.viva = null; this.arqs[v.id] = { id: v.id, estado, motivo, inicio: v.inicio, fim: Date.now(), ms }; if (avisa) await this.emite({ id: v.id, estado: 'parada', ms, motivo }); },
    async chama(n, o = {}) {
      if (n === 'checkPermissions') return { microfone: this.perm };
      if (n === 'requestPermissions') { this.pedidos.push(o.permissions[0]); this.perm = this.nega ? 'denied' : 'granted'; return { microfone: this.perm }; }
      if (n === 'iniciar') { if (this.perm !== 'granted') throw new Error('Sem permissão'); this.viva = { id: o.id, ms: 0, desde: Date.now(), inicio: Date.now(), pausada: false }; return {}; }
      if (n === 'estado') return { ...this.agora(), guardadas: Object.values(this.arqs) };
      if (['pausar', 'continuar', 'encerrar'].includes(n)) { await this.botao(n); return this.agora(); }
      if (n === 'ler') {
        if (this.lerFalha) throw new Error('disco');
        const tot = Math.floor(this.viva && this.viva.id === o.id ? this.ms() : this.arqs[o.id].ms), q = Math.min(o.ms, tot - o.de);
        if (q <= 0 || (!o.fim && q < o.ms)) return { dados: '', ate: o.de, ms: 0, acabou: true };
        return { dados: Buffer.alloc(q, 1).toString('base64'), ate: o.de + q, ms: q, acabou: o.de + q >= tot };
      }
      if (n === 'apagar') { delete this.arqs[o.id]; return {}; }
    } };
  const reqs = [], errs = [];
  const ctx = await b.newContext(opts); await ia(ctx, reqs);
  await ctx.exposeFunction('__gr', (n, o) => ap.chama(n, o).then(v => ({ v }), e => ({ e: e.message })));
  await ctx.exposeFunction('__sys', (n) => { if (n === 'minimizeApp') ap.minimiza++; if (n === 'exitApp') ap.sai++; if (n === 'reqPerm') ap.pedidos.push('notificacao'); });
  await ctx.addInitScript(() => {
    if (location.protocol === 'about:') return;   // about:blank = a tela do app fechada
    const L = {}; window.__ev = (e, d) => (L[e] || []).forEach(f => f(d || {}));
    const nada = async () => ({}), ouve = (e, f) => { (L[e] = L[e] || []).push(f); };
    const G = { addListener: ouve }; ['checkPermissions', 'requestPermissions', 'iniciar', 'estado', 'pausar', 'continuar', 'encerrar', 'ler', 'apagar'].forEach(n => { G[n] = async o => { const r = await window.__gr(n, o); if (r.e) throw new Error(r.e); return r.v; }; });
    localStorage.setItem('ff-lem-pedido', '1');
    let disp = 'prompt';
    window.Capacitor = { isNativePlatform: () => true, Plugins: { Gravacao: G,
      App: { addListener: ouve, exitApp: () => window.__sys('exitApp'), minimizeApp: () => window.__sys('minimizeApp'), getInfo: async () => ({ version: '1.1.6' }) },
      LocalNotifications: { checkPermissions: async () => ({ display: disp }), requestPermissions: async () => { disp = 'granted'; window.__sys('reqPerm'); return { display: disp }; }, getPending: async () => ({ notifications: [] }), cancel: nada, schedule: nada, createChannel: nada, registerActionTypes: nada, addListener: ouve, checkExactNotificationSetting: async () => ({ exact_alarm: 'granted' }) },
      Sistema: { status: async () => ({ bateriaLiberada: false, fabricante: 'xiaomi' }), abrir: async o => { window.__abriu = o.tela; }, manterTela: async o => { window.__tela = o.ligada; }, gravando: async o => { window.__serv = o.ligada; } },
      Filesystem: { writeFile: nada, readFile: async () => { throw new Error('nada'); } }, Share: { share: nada } } };
  });
  await ctx.route('https://api.github.com/**', r => r.fulfill({ json: { tag_name: 'v1.1.6' } }));
  const p = ap.page = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept().catch(() => {}));
  const W = (ms = 250) => p.waitForTimeout(ms), M = '.modal-wrap.open', tap = async s => { await p.locator(s).first().tap(); await W(); };
  const espera = async (fn, m, a) => { await p.waitForFunction(fn, a, { timeout: 12000 }).catch(() => { throw new Error('FALHOU: esperando ' + m); }); };
  const abre = async () => { await p.goto('http://localhost:8765/'); await espera(() => typeof S !== 'undefined' && S && document.querySelector('#view > *'), 'o app'); await p.evaluate(() => { S.settings.ia = { key: 'chave-falsa' }; IA.RETRY_PAUSE = 50; Gravador.SEG_MS = 600000; commit(); return Gravador.pronto; }); await W(300); };
  const limpa = () => p.evaluate(() => UI.limparAvisos(true)), aviso = () => p.locator('.toast').allTextContents().then(l => l.join(' | '));
  const g0 = () => p.evaluate(() => { const g = S.gravacoes[S.gravacoes.length - 1]; return g && JSON.parse(JSON.stringify(g)); });
  const bytes = id => p.evaluate(async id => (await AudioDB.all('partes', [id])).reduce((s, x) => s + x.blob.size, 0), id);
  const falar = async () => { await limpa(); await tap('#fab'); await tap(`${M} [data-voz]`); };
  const fits = async x => check(await p.evaluate(() => Math.max(document.documentElement.scrollWidth, ...[...document.querySelectorAll('.modal-wrap.open .modal')].map(m => m.scrollWidth)) <= 393), `${x}: cabe em 393 px`);
  const voltar = () => p.evaluate(() => window.__ev('backButton'));
  await abre();

  console.log('\n[1] Permissões explicadas antes de o Android perguntar');
  await falar();
  check(/Microfone:.*Notificação:.*Pausar e Encerrar/s.test(await p.textContent(`${M}:last-child .modal-body`)) && !ap.pedidos.length && !ap.viva, 'na primeira vez, diz para que serve cada permissão; nada foi pedido nem gravado ainda');
  await p.screenshot({ path: OUT + '/fundo-1-permissao.png' }); await fits('Permissões');
  await voltar(); await W();
  check(!ap.viva && !ap.pedidos.length && await p.evaluate(() => !Gravador.recording() && !S.gravacoes.length), 'fechou a explicação: não grava');
  ap.nega = true; await tap(`${M} [data-voz]`); await tap(`${M} [data-ir]`);
  check(/microfone está bloqueado/.test(await aviso()) && await p.locator('.toast button').textContent() === 'Abrir ajustes', 'microfone negado: diz e leva aos ajustes');
  await p.locator('.toast button').tap(); check(await p.evaluate(() => window.__abriu) === 'app', '"Abrir ajustes" abre a tela do app no Android');
  ap.nega = false; ap.perm = 'prompt'; ap.pedidos = []; await tap(`${M} [data-voz]`); await tap(`${M} [data-ir]`); await espera(() => Gravador.cur, 'gravar');
  check(ap.pedidos.join() === 'microfone,notificacao', 'pede o microfone e depois a notificação');

  console.log('\n[2] Quem grava é o serviço; a tela mostra o mesmo estado da notificação');
  check(ap.viva && await p.evaluate(id => Gravador.cur.g.id === id && !Gravador.cur.stream && window.__tela === undefined && window.__serv === undefined, ap.viva.id), 'o serviço grava, não a tela, e a tela do celular pode apagar');
  await W(1200); await ap.botao('pausar'); await W();
  const t1 = await p.textContent(`${M} .gv-clock`); await W(1500);
  check(await p.textContent(`${M} .pl-rec .grow`) === 'Pausada' && await p.textContent(`${M} .gv-clock`) === t1 && await p.locator(`${M} [data-pausa="0"]`).textContent().then(t => t.trim()) === 'Continuar', '"Pausar" na notificação: a folha mostra Pausada, o tempo para e o botão vira Continuar');
  await p.screenshot({ path: OUT + '/fundo-2-pausada.png' }); await fits('Folha pausada');
  await tap(`${M} [data-pausa="0"]`);
  check(!ap.viva.pausada && await p.textContent(`${M} .pl-rec .grow`) === 'Gravando', '"Continuar" na folha: o serviço volta a gravar');
  await p.screenshot({ path: OUT + '/fundo-2-gravando.png' });
  await voltar(); await W();
  check(ap.minimiza === 1 && !ap.sai && ap.viva && await p.locator(M).count() === 1, '"Voltar" com a folha gravando: o app só vai para trás; a gravação e a folha continuam');
  await ap.botao('encerrar'); await espera(() => !Gravador.cur, 'encerrar'); await W();
  check(await p.locator(`${M} .pl-list li`).count() === 1 && !(await p.locator(`${M} .pl-rec`).count()) && !Object.keys(ap.arqs).length, '"Encerrar" na notificação, com a folha aberta: vira uma peça da pilha, e o Android só apaga depois que o app guardou');
  await tap(`${M} [data-save]`); await p.waitForSelector(`${M} .vz .rl-it`, { timeout: 12000 });
  let g = await g0();
  check(g.partes.length === 1 && g.partes[0].st === 'ok' && await bytes(g.id) > 1000 && reqs[0].contents[0].parts[0].inlineData.mimeType === 'audio/aac', 'o áudio vai para a transcrição com o formato certo (AAC)');
  await voltar(); await W();

  console.log('\n[3] A tela do app fecha e a gravação continua');
  await falar(); await espera(() => Gravador.cur, 'gravar'); await tap(`${M} [data-solta]`);
  await p.evaluate(() => { App.go('dashboard'); }); await W(300); await limpa();
  await voltar(); await W(); check(ap.minimiza === 2 && !ap.sai, '"Voltar" em Hoje, gravando: não fecha o app, só sai da frente');
  const id3 = ap.viva.id; await ap.botao('pausar'); await abre();
  check(ap.viva && await p.evaluate(id => Gravador.cur && Gravador.cur.g.id === id && Gravador.pausada() && S.gravacoes.filter(x => x.id === id).length === 1, id3) && await p.textContent('.gv-bar-n') === 'Pausada', 'abriu de novo: reassume a mesma gravação, pausada como na notificação');
  check(!/interrompida|parou/.test(await aviso()), 'não diz que foi interrompida: ela não foi');
  await ap.botao('continuar'); await p.evaluate(() => { window.__ev('appUrlOpen', { url: 'flowfire://gravacao' }); }); await W(400);
  check(await p.locator(`${M} .gv-tela .gv-big`).count() === 1, 'tocar na notificação abre a gravação');
  await p.screenshot({ path: OUT + '/fundo-3-tela.png' }); await fits('Tela da gravação');
  await p.evaluate(() => { Gravador.SEG_MS = 2000; Gravador.cur.espera = 0; }); await espera(() => Gravador.cur.g.partes.length >= 2 && Gravador.cur.g.partes[0].st === 'ok', 'a primeira parte transcrita');
  check(!!ap.viva, 'a parte completa já é transcrita com a gravação em andamento');
  await tap(`${M} [data-stop]`); await espera(id => { const x = Gravador.find(id); return x && x.status === 'pronta'; }, 'pronta', id3);
  g = await p.evaluate(id => JSON.parse(JSON.stringify(Gravador.find(id))), id3);
  check(g.partes.every((x, i) => x.n === i && x.st === 'ok') && Math.abs(g.dur - await bytes(id3) / 1000) <= g.partes.length && !ap.arqs[id3], `todas as partes em ordem, sem faltar áudio (${g.partes.length} partes, ${g.dur} s)`);
  await voltar(); await W(); await voltar(); await W();

  console.log('\n[4] Encerrada na notificação com o app fechado');
  await p.evaluate(() => App.go('dashboard')); await falar(); await espera(() => Gravador.cur, 'gravar'); await W(1000);
  const id4 = ap.viva.id; await p.goto('about:blank'); await ap.fim('pronta', '', false); await abre();
  await espera(id => { const x = Gravador.find(id); return x && x.status === 'pronta'; }, 'pronta', id4);
  g = await g0(); check(g.id === id4 && !g.recuperada && !g.pilha && !ap.arqs[id4] && !/parou/.test(await aviso()), 'ao abrir, busca o áudio e lê, sem falar em interrupção');
  await p.evaluate(() => window.__ev('appUrlOpen', { url: 'flowfire://gravacao' })); await W(500);
  check(await p.evaluate(id => App.route === 'gravacoes' && App.ui.gvId === id, id4), 'tocar em "Gravação salva" abre essa gravação');

  console.log('\n[5] O Android encerra o app no meio');
  await p.evaluate(() => { App.ui.gvId = null; App.go('dashboard'); }); await falar(); await espera(() => Gravador.cur, 'gravar'); await W(1300);
  const id5 = ap.viva.id; await p.goto('about:blank'); await ap.fim('interrompida', 'sistema', false); ap.lerFalha = true; await abre();
  check(ap.arqs[id5] && (await p.evaluate(id => Gravador.find(id).partes[0].st, id5)) !== 'perdida', 'se a busca falhar, o áudio fica no Android e a gravação não é dada como perdida');
  ap.lerFalha = false; await p.evaluate(() => Gravador.sincronizar()); await W();
  check(/fechou o app e a gravação parou às \d\d:\d\d\. O áudio até ali \(0:0\d\) está salvo/.test(await aviso()) && !ap.arqs[id5], 'avisa que parou, a que horas e quanto está salvo');
  await p.screenshot({ path: OUT + '/fundo-5-interrompida.png' });
  await p.locator('.toast button').tap(); await W(500);
  check(await p.evaluate(() => App.route === 'config' && !!document.querySelector('#cfg-lembretes-c:not([hidden])')), '"Evitar isso" abre a parte da bateria');
  await espera(id => Gravador.find(id).status === 'pronta', 'pronta', id5); check((await g0()).recuperada && await bytes(id5) > 1000, 'o áudio que existia foi lido');
  // a lista do app se perdeu (ex.: dados restaurados): o áudio cria a gravação de novo
  ap.arqs.orfa = { id: 'orfa', estado: 'pronta', motivo: '', inicio: Date.now() - 60000, fim: Date.now(), ms: 3000 }; await p.evaluate(() => Gravador.sincronizar()); await W();
  check(await p.evaluate(() => !!Gravador.find('orfa') && Gravador.find('orfa').dur === 3) && !ap.arqs.orfa, 'áudio sem registro no app não se perde');

  console.log('\n[6] Nunca mente');
  await p.evaluate(() => App.go('dashboard')); ap.avisos = false; await falar(); await espera(() => Gravador.cur, 'gravar'); await W();
  check(/notificações do FlowFire estão bloqueadas/.test(await p.textContent(`${M} .pl-rec`)), 'sem notificação permitida, diz que os botões não aparecem fora do app');
  ap.viva.mudo = true; await ap.emite(ap.agora()); await W(); check(/Outro app está usando o microfone/.test(await p.textContent(`${M} .pl-rec`)), 'microfone ocupado (ligação): avisa que pode sair sem som');
  await ap.botao('pausar'); ap.micFalha = true; await tap(`${M} [data-pausa="0"]`); check(await p.textContent(`${M} .pl-rec .grow`) === 'Pausada' && /segue pausada/.test(await aviso()), 'o microfone não voltou: continua dizendo Pausada');
  await tap(`${M} [data-solta]`); await ap.fim('pronta', 'falha'); await W(500);
  check(await p.evaluate(() => !Gravador.cur && !document.querySelector('.gv-bar')) && /áudio até ali está salvo/.test(await aviso()), 'o microfone falhou: a barra some na hora e o aviso diz o que ficou salvo');
  check(!errs.length, 'sem erros na página ' + errs.join('; ')); await ctx.close();

  console.log('\n[7] Navegador: Pausar e Continuar na própria tela');
  const c2 = await b.newContext(opts); await ia(c2); const w = ap.page = await c2.newPage(); w.on('dialog', d => d.accept().catch(() => {})); const e2 = []; w.on('pageerror', e => e2.push(e.message));
  await w.goto('http://localhost:8765/'); await w.waitForTimeout(600); await w.evaluate(() => { S.settings.ia = { key: 'x' }; Gravador.SLICE_MS = 300; Gravador.SEG_MS = 4000; commit(); });
  const tw = async s => { await w.locator(s).first().tap(); await w.waitForTimeout(250); };
  await tw('#fab'); await tw(`${M} [data-voz]`); await w.waitForFunction(() => Gravador.cur); await w.waitForTimeout(1300); await tw(`${M} [data-solta]`); await tw('.gv-bar'); await tw(`${M} [data-pausa="1"]`);
  const a = await w.evaluate(() => Gravador.ms()); await w.waitForTimeout(3500); const z = await w.evaluate(() => [Gravador.ms(), Gravador.cur.g.partes.length, Gravador.cur.rec.state]);
  check(z[0] === a && z[1] === 1 && z[2] === 'paused' && await w.locator('.gv-bar-n').textContent() === 'Pausada', 'pausada: o tempo para, o microfone não grava e a parte não vira');
  await w.screenshot({ path: OUT + '/fundo-7-web.png' });
  await tw(`${M} [data-pausa="0"]`); await w.waitForFunction(() => Gravador.cur.g.partes.length === 2, null, { timeout: 6000 }); await tw(`${M} [data-stop]`);
  await w.waitForFunction(() => !Gravador.cur); const d = await w.evaluate(() => { const g = S.gravacoes[0]; return [g.dur, g.partes.map(x => x.dur).reduce((s, x) => s + x, 0), g.partes[0].dur]; });
  check(d[2] === 4 && Math.abs(d[0] - d[1]) <= 1 && d[0] < 8, `a pausa não conta no tempo (${d[0]} s) e a parte tem o tamanho certo`);
  check(!e2.length, 'sem erros no navegador ' + e2.join('; '));
  await b.close(); console.log('\nTudo certo.');
})().catch(e => { console.error(e.message); process.exit(1); });
