'use strict';
/* Gravador de reuniões e feedbacks: um toque para gravar, descrever depois.
   - O áudio vai para o celular (IndexedDB) a cada poucos segundos: se o app fechar no meio, nada se perde.
   - A cada 10 minutos fecha uma "parte" (arquivo de áudio completo) e ela já vai para a transcrição.
   - Sem internet ou sem chave da IA, a parte espera; o app tenta de novo sozinho (ao voltar a internet,
     ao abrir o app e a cada minuto). Quando todas as partes estão transcritas, a IA faz o resumo.
   - O áudio fica guardado até a pessoa apagar. A transcrição completa fica no aparelho; o resumo vai
     para a reunião (S.events, com gravacaoId) ou para o feedback (S.feedbacks), que aparecem no calendário.
   O que sai de uma gravação (itens) só entra no app depois da revisão: js/pacote.js.
   Estado: S.gravacoes = [{ id, at, date, time, dur, status: gravando|processando|pendente|pronta, motivo,
     partes: [{ n, ini, dur, st: gravando|pend|ok|erro|perdida, chars }], tipo: ''|reuniao|feedback, titulo, pessoa, notas,
     resumo, combinados: [], ref: { kind: ev|fb, id }, audio: bool, recuperada, dev }]
   A lista vai para todos os aparelhos da conta, mas o áudio não. Só o aparelho que tem o áudio (dev = Fire.dev, ou achado
   no IndexedDB) transcreve, resume ou dá uma parte como perdida; nos outros a gravação só aparece (Gravador.deFora).
   No app Android quem grava é o serviço do celular (GravacaoService.java, g.nativa), não a tela: sair do app ou apagar a tela não
   para a gravação, e a notificação tem Pausar, Continuar e Encerrar. Aqui a tela acompanha (evento "estado"), reassume a que está
   em andamento quando abre de novo (sincronizar) e busca o áudio, parte por parte (trazer). O Android só apaga depois disso. */

const AudioDB = {
  NAME: 'flowfire-audio' + CANAL_SUF,
  db: null, mem: null, ids: null,   // ids: gravações com áudio ou transcrição neste aparelho
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise(res => {
      let req;
      try { req = indexedDB.open(this.NAME, 1); } catch (e) { this.mem = this.mem || {}; return res(null); }
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore('pedacos', { keyPath: ['g', 'n', 'i'] });
        db.createObjectStore('partes', { keyPath: ['g', 'n'] });
        db.createObjectStore('textos', { keyPath: ['g', 'n'] });
      };
      req.onsuccess = () => { this.db = req.result; res(this.db); };
      req.onerror = () => { this.mem = this.mem || {}; res(null); };   // sem IndexedDB: fica só na memória (avisado na tela)
    });
  },
  /* Uma operação: idb(store) no IndexedDB; mem(map) na reserva em memória */
  async op(store, mode, idb, mem) {
    const db = await this.open();
    if (!db) return mem(this.mem[store] = this.mem[store] || new Map());
    return new Promise((res, rej) => {
      const t = db.transaction(store, mode), r = idb(t.objectStore(store));
      t.oncomplete = () => res(r ? r.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  },
  key: (store, o) => JSON.stringify(store === 'pedacos' ? [o.g, o.n, o.i] : [o.g, o.n]),
  match: (o, prefix) => prefix.every((p, i) => [o.g, o.n, o.i][i] === p),
  range: prefix => IDBKeyRange.bound(prefix, [...prefix, []]),
  async carregarIds() {
    const ids = new Set();
    for (const st of ['pedacos', 'partes', 'textos']) (await this.op(st, 'readonly', x => x.getAllKeys(), m => [...m.values()].map(o => [o.g])) || []).forEach(k => ids.add(k[0]));
    return this.ids = ids;
  },
  put(store, obj) { if (this.ids) this.ids.add(obj.g); return this.op(store, 'readwrite', st => st.put(obj), m => { m.set(this.key(store, obj), obj); }); },
  get(store, key) { return this.op(store, 'readonly', st => st.get(key), m => m.get(JSON.stringify(key))); },
  /* Tudo de uma gravação ([g]) ou de uma parte ([g, n]) */
  all(store, prefix) { return this.op(store, 'readonly', st => st.getAll(this.range(prefix)), m => [...m.values()].filter(o => this.match(o, prefix))).then(r => r || []); },
  del(store, prefix) { return this.op(store, 'readwrite', st => st.delete(this.range(prefix)), m => { [...m.entries()].forEach(([k, o]) => { if (this.match(o, prefix)) m.delete(k); }); }); },
  persistente() { return !this.mem; },
};

const Gravador = {
  SEG_MS: 10 * 60 * 1000,   // uma parte a cada 10 minutos
  SLICE_MS: 5000,           // o áudio vai para o celular a cada 5 segundos
  cur: null, fazendo: null, busy: false, again: false, lock: null, live: {},

  list() { return S.gravacoes || (S.gravacoes = []); },
  find(id) { return this.list().find(g => g.id === id); },
  recording() { return !!this.cur; },
  /* O áudio está em outro aparelho: aqui a gravação só é mostrada, nunca alterada pelo gravador */
  deFora(g) { return g.dev !== Fire.dev && !!AudioDB.ids && !AudioDB.ids.has(g.id); },
  /* Os dados inteiros foram trocados (chegou algo de outro aparelho): a gravação em uso continua sendo a mesma da lista */
  religar() {
    for (const g of new Set([this.cur && this.cur.g, this.fazendo])) {
      if (!g) continue;
      const i = this.list().findIndex(x => x.id === g.id), viva = this.cur && this.cur.g === g;
      if (i >= 0) { Object.assign(g, this.list()[i], { partes: g.partes }, viva ? { status: g.status, dur: g.dur } : {}); this.list()[i] = g; }
      else if (viva) this.list().push(g);
    }
  },
  supported() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder) && !(typeof Cloud !== 'undefined' && Cloud.available()); },
  /* Tempo gravado (sem as pausas): ms já somados + o trecho que está correndo */
  ms() { const c = this.cur; return !c ? 0 : c.ms + (c.pausada ? 0 : Date.now() - c.desde); },
  elapsed() { return Math.floor(this.ms() / 1000); },
  pausada() { return !!this.cur && !!this.cur.pausada; },
  fmt(s) { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}:${U.pad(m)}:${U.pad(s % 60)}` : `${m}:${U.pad(s % 60)}`; },
  nome(g) { return g.tipo === 'audio' ? this.nomePedido(g) : g.tipo === 'relatorio' ? `Relatório do dia ${U.fmtShort(g.date)}` : g.titulo || (g.tipo === 'feedback' ? `Feedback${g.pessoa ? ' com ' + g.pessoa : ''}` : g.tipo === 'reuniao' ? 'Reunião' : 'Gravação sem nome'); },
  nomePedido(g) {
    if (g.voz) { const i = (g.itens || []).filter(x => !x.fora); return i.length ? `“${i[0].titulo}”${i.length > 1 ? ` e mais ${i.length - 1}` : ''}` : 'Pedido por voz'; }
    const nF = g.partes.filter(p => p.foto).length, nA = g.origem === 'texto' ? 0 : g.partes.filter(p => !p.texto && !p.foto).length, nT = g.origem === 'texto' && !g.partes.some(p => p.texto) ? 1 : g.partes.filter(p => p.texto).length, txt = nT > 1 ? 'mensagens' : 'mensagem';
    if (nF || g.veio) {   // com foto ou vindo do WhatsApp pelo Dito: diz tudo o que tem
      const l = [nA && U.plural(nA, 'áudio'), nF && U.plural(nF, 'foto'), nT && U.plural(nT, 'texto')].filter(Boolean), t = l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}` : l[0] || 'Mensagem';
      return g.veio ? `Do ${Externa.nome(g.veio)}: ${t}` : t[0].toUpperCase() + t.slice(1) + (g.de ? ' de ' + g.de : '');
    }
    const base = nA > 1 ? `${nA} áudios` : nA === 1 ? 'Áudio' : nT > 1 ? `${nT} mensagens` : 'Mensagem';
    return `${base}${nA && nT ? ' e ' + txt : ''} ${g.de ? 'de ' + g.de : (nA ? (nA > 1 ? 'recebidos' : 'recebido') : nT > 1 ? 'recebidas' : 'recebida')}`;
  },
  /* Falado no "+" e ainda lido como pedido (o que a IA leu como reunião, feedback ou relatório segue o caminho dele) */
  pedido(g) { return !!g.voz && g.tipo === 'audio'; },
  TIPOS: { audio: 'Pedido ou recado', reuniao: 'Reunião', feedback: 'Feedback', relatorio: 'Relatório do dia' },
  salvar() { Store.save(); if (typeof App !== 'undefined' && ['gravacoes', 'dashboard'].includes(App.route) && !document.querySelector('.modal-wrap input:focus, .modal-wrap textarea:focus')) App.render(); Gravador.paintBar(); Voz.paint(); },

  /* ---------- Gravar ---------- */
  /* Uma porta só: a pilha do "+" (Pacote.pilha). g.pilha segura a leitura até a pessoa mandar ou soltar a gravação */
  async start() {
    if (this.cur) { this.tela(); return; }
    if (this.abrindo) return;
    if (!this.supported()) return UI.toast('Este aparelho ou navegador não permite gravar áudio aqui.', 'error');
    this.abrindo = true;
    try {
      const id = U.uid(), N = this.nat();
      let stream = null, avisos = true;
      if (N) {
        if (!(await this.permissoes(N))) return;
        try { await N.iniciar({ id }); avisos = (await N.estado()).avisos !== false; }
        catch (e) { UI.toast(e.code === 'SEM_MICROFONE' ? 'Sem acesso ao microfone. Permita o microfone para o app e tente de novo.' : 'Não foi possível gravar: ' + e.message, 'error'); return; }
      } else {
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
        catch (e) { UI.toast('Sem acesso ao microfone. Permita o microfone para o app e tente de novo.', 'error'); return; }
      }
      await AudioDB.open();
      const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t)) || '';
      const g = { ...this.nova(id), pilha: true, ...(N ? { nativa: true } : {}) };
      this.list().push(g);
      this.cur = { g, stream, mime, ms: 0, desde: Date.now(), rec: null, chain: Promise.resolve(), nativa: !!N, avisos };
      if (N) this.novaParte(g, 0, 0); else this.segmento();
      this.contar();
      this.acordado(true);
      Store.save(); App.render();
      return g;
    } finally { this.abrindo = false; }
  },
  nova(id, at = new Date()) { return { id, at: at.toISOString(), date: U.key(at), time: `${U.pad(at.getHours())}:${U.pad(at.getMinutes())}`, dur: 0, status: 'gravando', motivo: '', partes: [], tipo: 'audio', titulo: '', pessoa: '', notas: '', resumo: '', combinados: [], ref: null, audio: true, dev: Fire.dev, voz: true, origem: 'voz', dia: '' }; },
  contar() {
    const c = this.cur, g = c.g;
    c.timer = setInterval(() => {
      g.dur = this.elapsed(); this.paintBar(); this.paintTela(); Capture.relogio();
      // Android: a cada 10 minutos de áudio, uma parte vem para o app e já é transcrita
      const p = g.partes[g.partes.length - 1];
      if (c.nativa && !c.fim && p && this.ms() - p.ini * 1000 >= this.SEG_MS + 1000 && Date.now() > (c.espera || 0)) { c.espera = Date.now() + 15000; this.trazer(g, false).catch(() => {}); }
    }, 1000);
  },
  /* Pausar e continuar: na tela e na notificação do Android, o mesmo estado */
  async pausar(on) {
    const c = this.cur; if (!c || c.fim || !!c.pausada === on) return;
    if (c.nativa) {
      try { this.acompanhar(await this.nat()[on ? 'pausar' : 'continuar']()); } catch (e) { UI.toast('O Android não respondeu: ' + e.message, 'error'); }
      if (!on && c.pausada && !c.fim) UI.toast('O microfone não abriu. A gravação segue pausada, com o áudio salvo.', 'warn');
      return;
    }
    if (on) { c.ms = this.ms(); c.pausada = true; clearTimeout(c.segTimer); c.rec.pause(); }
    else { c.desde = Date.now(); c.pausada = false; c.rec.resume(); this.cortar(); }
    this.pintar();
  },
  pintar() { this.paintBar(); this.paintTela(true); if (Capture.aberta) Capture.aberta.pinta(); },

  /* ---------- Android: o serviço grava, a tela acompanha ---------- */
  nat() { try { return (typeof Native !== 'undefined' && Native.available() && Native.P().Gravacao) || null; } catch (e) { return null; } },
  /* Na primeira vez, diz para que serve cada permissão antes de o Android perguntar */
  async permissoes(N) {
    const tem = async () => { try { return (await N.checkPermissions()).microfone; } catch (e) { return 'prompt'; } };
    const abrir = () => UI.toast('O microfone está bloqueado para o FlowFire.', 'warn', { label: 'Abrir ajustes', onClick: () => Actions.lemOpen({ tela: 'app' }) });
    const p = await tem();
    if (p !== 'granted') {
      if (p !== 'denied' && !(await this.explicar())) return false;
      let r; try { r = (await N.requestPermissions({ permissions: ['microfone'] })).microfone; } catch (e) { r = 'denied'; }
      if (r !== 'granted') { abrir(); return false; }
      const LN = Native.P().LocalNotifications;
      try { if (LN && (await LN.checkPermissions()).display !== 'granted') await LN.requestPermissions(); } catch (e) { /* sem notificação grava do mesmo jeito; a tela avisa */ }
    }
    return true;
  },
  explicar() {
    return new Promise(res => {
      let ok = false;
      const m = UI.modal({ title: 'Antes de gravar', body: `<div class="gv-perm"><p>${U.icon('mic', 18)}<span><strong>Microfone:</strong> só é usado enquanto você grava. Escolha “Durante o uso do app”.</span></p><p>${U.icon('clock', 18)}<span><strong>Notificação:</strong> mostra o tempo e os botões Pausar e Encerrar quando você sai do app ou apaga a tela.</span></p></div>`, footer: '<span class="grow"></span><button class="btn primary" data-ir>Entendi, continuar</button>', onClose: () => res(ok) });
      m.el.querySelector('[data-ir]').onclick = () => { ok = true; m.close(true); };
    });
  },
  novaParte(g, ini, de) { g.partes.push({ n: g.partes.length, ini, dur: 0, st: 'gravando', chars: 0, de }); },
  /* Estado contado pelo serviço (evento "estado", resposta de um botão ou ao voltar para o app) */
  acompanhar(e) {
    const c = this.cur;
    if (!e || !c || !c.nativa) return;
    if (e.id !== c.g.id || !e.estado || e.estado === 'parada') { if (e.id === c.g.id || !e.id) this.parou(e.motivo); return; }
    const mudou = c.pausada !== (e.estado === 'pausada') || !!c.mudo !== !!e.mudo;
    Object.assign(c, { ms: e.ms, desde: Date.now(), pausada: e.estado === 'pausada', mudo: !!e.mudo }, e.avisos === undefined ? {} : { avisos: e.avisos });
    if (mudou) this.pintar(); else this.paintBar();
  },
  /* Encerrou fora daqui (botão da notificação, 8 horas, falha): na folha do "+", vira uma peça da pilha; fora dela, vai para a leitura */
  parou(motivo) {
    const c = this.cur; if (!c || c.fim) return;
    c.parou = true;
    const f = c.g.pilha && Capture.aberta ? Capture.aberta.parar() : this.stop();
    if (motivo) UI.toast(this.PAROU[motivo] || this.PAROU.sistema, 'warn');
    if (this.telaM) this.telaM.close();
    return f;
  },
  PAROU: { limite: 'A gravação chegou a 8 horas e foi encerrada. O áudio está salvo.', falha: 'O microfone falhou ou faltou espaço. O áudio até ali está salvo.', sistema: 'O Android encerrou a gravação. O áudio até ali está salvo.' },
  /* Busca no Android o que falta desta gravação, em partes de 10 minutos. fim: já terminou, traz até o último pedaço */
  trazer(g, fim) { return this.fila = (this.fila || Promise.resolve()).catch(() => {}).then(() => this.buscar(g, fim)); },
  async buscar(g, fim) {
    const N = this.nat();
    for (;;) {
      const p = g.partes[g.partes.length - 1];
      if (!p || p.st !== 'gravando') return;
      const r = await N.ler({ id: g.id, de: p.de || 0, ms: this.SEG_MS, fim });
      if (!r.dados) {
        if (!fim) return;
        if (g.partes.length > 1) g.partes.pop(); else { p.st = 'perdida'; p.vazia = true; }
        return this.salvar();
      }
      const blob = await (await fetch('data:audio/aac;base64,' + r.dados)).blob();
      await AudioDB.put('partes', { g: g.id, n: p.n, blob, mime: 'audio/aac' });
      Object.assign(p, { st: 'pend', dur: Math.round(r.ms / 1000), bytes: blob.size });
      if (!fim || !r.acabou) this.novaParte(g, p.ini + p.dur, r.ate);
      this.salvar(); this.processar();
    }
  },
  /* Ao abrir e ao voltar para o app: reassume a que está gravando e busca as que terminaram sem o app. false: o Android não respondeu */
  sincronizar() { return this.sinc = this.sinc || this.conferir().finally(() => { this.sinc = null; }); },
  async conferir() {
    const N = this.nat(); if (!N || this.abrindo) return true;
    let e; try { e = await N.estado(); } catch (x) { return false; }
    if (this.abrindo) return true;
    if (this.cur) this.acompanhar(e);
    else if (e.id) this.assumir(e);
    let tudo = true;
    for (const a of e.guardadas || []) if (!this.cur || this.cur.g.id !== a.id) try { await this.recolher(a); } catch (x) { tudo = false; }   // fica no Android; tenta de novo na próxima
    return tudo;
  },
  achar(a) { let g = this.find(a.id); if (!g) { g = { ...this.nova(a.id, new Date(a.inicio || Date.now())), nativa: true }; this.list().push(g); } if (!g.partes.length) this.novaParte(g, 0, 0); return g; },
  assumir(e) {
    const g = this.achar(e);
    delete g.pilha; g.status = 'gravando';
    this.cur = { g, ms: e.ms, desde: Date.now(), pausada: e.estado === 'pausada', mudo: !!e.mudo, chain: Promise.resolve(), nativa: true, avisos: e.avisos !== false };
    this.contar(); this.salvar(); App.render();
  },
  async recolher(a) {
    const g = this.achar(a), last = g.partes[g.partes.length - 1];
    if (last.st !== 'gravando') {   // já estava tudo aqui e só faltou apagar lá; se o áudio não chegou, começa de novo
      if (g.status === 'pronta' || await this.temAudio(g, last.n)) return this.nat().apagar({ id: g.id });
      g.partes = []; this.novaParte(g, 0, 0);
    }
    await this.trazer(g, true);
    g.dur = g.partes.reduce((s, p) => s + p.dur, 0); g.status = 'processando'; g.motivo = '';
    const f = new Date(a.fim || Date.now()), hora = `${U.pad(f.getHours())}:${U.pad(f.getMinutes())}`;
    delete g.pilha; if (a.motivo) { g.recuperada = true; g.parouAs = hora; }
    this.salvar();
    await this.nat().apagar({ id: g.id });
    if (a.motivo === 'sistema') UI.toast(`O Android fechou o app e a gravação parou às ${hora}. O áudio até ali (${this.fmt(g.dur)}) está salvo.`, 'warn', { label: 'Evitar isso', onClick: () => Actions.cfgJump({ id: 'lembretes' }) });
    else if (a.motivo) UI.toast(this.PAROU[a.motivo] || this.PAROU.sistema, 'warn');
  },
  segmento() {
    const c = this.cur, g = c.g, n = g.partes.length;
    const p = { n, ini: this.elapsed(), dur: 0, st: 'gravando', chars: 0 };
    g.partes.push(p);
    let i = 0;
    const rec = c.rec = new MediaRecorder(c.stream, { ...(c.mime ? { mimeType: c.mime } : {}), audioBitsPerSecond: 24000 });
    const t0 = this.ms();
    rec.ondataavailable = ev => {
      if (!ev.data || !ev.data.size) return;
      const piece = { g: g.id, n, i: i++, blob: ev.data, type: rec.mimeType || c.mime || 'audio/webm' };
      c.chain = c.chain.then(() => AudioDB.put('pedacos', piece)).catch(() => {});
    };
    rec.onstop = () => {
      p.dur = Math.round((this.ms() - t0) / 1000);
      const still = this.cur === c && c.running !== false;
      if (still) this.segmento();   // a próxima parte começa na hora, sem buraco
      c.chain = c.chain.then(() => this.fecharParte(g, n)).then(() => { if (!still && c.onEnd) c.onEnd(); });
    };
    rec.start(this.SLICE_MS);
    c.t0 = t0; this.cortar();
  },
  /* Marca o fim da parte atual; depois de uma pausa, só o que falta dela */
  cortar() { const c = this.cur, rec = c.rec; clearTimeout(c.segTimer); c.segTimer = setTimeout(() => { if (rec.state === 'recording') rec.stop(); }, Math.max(0, this.SEG_MS - (this.ms() - c.t0))); },
  /* ---------- Pilha do "+": áudios gravados, arquivos e textos ---------- */
  SEM_CHAVE: 'Falta a chave da IA (Configurações → Leitura por IA (Gemini)). Está tudo guardado e é lido quando a chave existir.',
  MAX_ARQ: 19 * 1024 * 1024,   // limite da IA para um arquivo de áudio enviado de uma vez
  EXT_AUDIO: ['opus', 'ogg', 'oga', 'm4a', 'mp4', 'aac', 'mp3', 'wav', 'webm', 'flac', 'amr', '3gp'],
  ext: f => ((f.name || '').split('.').pop() || '').toLowerCase(),
  ehAudio(f) { const t = (f.type || '').toLowerCase(); return t.startsWith('audio/') || this.EXT_AUDIO.includes(this.ext(f)) || t === 'application/ogg'; },
  /* Foto (captura do WhatsApp ou Anexar): fica guardada como uma parte e a IA lê o que está escrito nela */
  EXT_FOTO: { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif' },
  ehFoto(f) { return Object.values(this.EXT_FOTO).includes((f.type || '').toLowerCase()) || (!/^(audio|video)\//.test(f.type || '') && !!this.EXT_FOTO[this.ext(f)]); },
  fotoHtml: (u, nome) => `<a class="gv-foto" href="${u}" target="_blank" rel="noopener"><img src="${u}" alt="${U.esc(nome)}"></a>`,
  mimeDe(file) {
    if (this.ehFoto(file)) { const t = (file.type || '').toLowerCase(); return Object.values(this.EXT_FOTO).includes(t) ? t : this.EXT_FOTO[this.ext(file)]; }
    const t = (file.type || '').split(';')[0], ext = this.ext(file);
    if (t && t.startsWith('audio/') && t !== 'audio/x-m4a') return t === 'audio/opus' ? 'audio/ogg' : t;
    return ({ opus: 'audio/ogg', ogg: 'audio/ogg', oga: 'audio/ogg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', mp3: 'audio/mpeg', wav: 'audio/wav', webm: 'audio/webm', flac: 'audio/flac', amr: 'audio/amr', '3gp': 'audio/3gpp' })[ext] || (t === 'application/ogg' ? 'audio/ogg' : 'audio/ogg');
  },
  /* Duração de um arquivo de áudio, em segundos (só para mostrar); 0 se não der para saber */
  duracao(f) {
    return new Promise(res => {
      try {
        const el = new Audio(), u = URL.createObjectURL(f), fim = s => { URL.revokeObjectURL(u); res(s); };
        el.preload = 'metadata'; el.onloadedmetadata = () => fim(isFinite(el.duration) ? Math.round(el.duration) : 0); el.onerror = () => fim(0); el.src = u;
      } catch (e) { res(0); }
    });
  },
  /* pecas: [{ f: File } | { texto } | { g: gravação feita na folha }], na ordem. Guarda os originais numa gravação só e põe na fila */
  /* id e falhas (itens que não abriram): só da caixa postal do Dito (js/caixa.js), que repete o id para a mesma mensagem não entrar duas vezes */
  async importarPedido({ pecas, de = '', dia = '', id = '', falhas = [] }) {
    await AudioDB.open();
    pecas = pecas.map(p => p.f || p.g ? p : { ...p, texto: String(p.texto || '').trim().slice(0, 60000) }).filter(p => p.f || p.texto || (p.g && this.find(p.g)));
    const foto = p => !!p.f && this.ehFoto(p.f), nF = pecas.filter(foto).length, nA = pecas.filter(p => !p.texto).length - nF, voz = nA > 0 && !pecas.some(p => p.f), nT = pecas.length - nA - nF;
    const veio = (pecas.find(p => p.veio) || {}).veio, dias = Pacote.dias(pecas).map((d, i) => { const r = Externa.ref(pecas[i].veio); return r && r.dia < U.today() ? r.dia : d; });
    const g = { id: id || U.uid(), ...(id ? { caixa: true } : {}), ...(falhas.length ? { falhas } : {}), at: new Date().toISOString(), date: U.today(), time: U.nowTime(), dur: 0, status: 'processando', motivo: '', tipo: 'audio',
      origem: voz ? 'voz' : (nA > 0) + (nF > 0) + (nT > 0) > 1 ? 'misto' : nA ? 'audio' : nF ? 'foto' : 'texto', ...(veio ? { veio: Externa.marca(veio, id && pecas.map(p => p.texto).filter(Boolean).join('\n')) } : {}), ...(voz ? { voz: true } : {}), dia, de: String(de || '').trim(), notas: '', titulo: '', pessoa: '', resumo: '', combinados: [], ref: null, audio: nA + nF > 0, dev: Fire.dev, partes: [] };
    let a = 0, t = 0, ft = 0;
    const velhas = [];
    for (const [i, p] of pecas.entries()) {
      const quando = { ...(dias[i] !== g.date ? { quando: dias[i] } : {}), ...(p.veio ? { meu: true } : {}) }, n = g.partes.length;
      if (p.g) {   // gravada na folha: as partes mudam de dono
        const o = this.find(p.g); velhas.push(o); a++;
        for (const q of o.partes) {
          const x = await AudioDB.get('partes', [o.id, q.n]); if (!x || !x.blob) continue;
          await AudioDB.put('partes', { ...x, g: g.id, n: g.partes.length });
          g.partes.push({ n: g.partes.length, ini: q.ini || 0, dur: q.dur, st: 'pend', chars: 0, bytes: x.blob.size, rotulo: nA > 1 ? `Áudio ${a}` : 'Áudio', meu: true });
        }
      } else if (foto(p)) {
        ft++; g.partes.push({ n, ini: 0, dur: 0, st: 'pend', chars: 0, bytes: p.f.size, rotulo: nF > 1 ? `Foto ${ft}` : 'Foto', arquivo: p.f.name, foto: true, ...quando });
        await AudioDB.put('partes', { g: g.id, n, blob: p.f, mime: this.mimeDe(p.f) });
      } else if (p.f) {
        a++; g.partes.push({ n, ini: 0, dur: p.dur || 0, st: 'pend', chars: 0, bytes: p.f.size, rotulo: nA > 1 ? `Áudio ${a}` : 'Áudio', arquivo: p.f.name, ...quando });
        await AudioDB.put('partes', { g: g.id, n, blob: p.f, mime: this.mimeDe(p.f) });
      } else {
        t++; g.partes.push({ n, ini: 0, dur: 0, st: 'ok', chars: p.texto.length, rotulo: nT > 1 ? `Texto ${t}` : 'Texto', texto: true, ...quando });
        await AudioDB.put('textos', { g: g.id, n, text: p.texto });
      }
    }
    g.dur = g.partes.reduce((x, q) => x + (q.dur || 0), 0);
    this.list().push(g);
    for (const o of velhas) await this.excluir(o);
    this.salvar();
    this.processar();
    return g;
  },
  /* Chegou pelo "Compartilhar" do Android (WhatsApp → FlowFire): cai direto na pilha do "+"; com a folha aberta, soma na mesma pilha */
  compartilhado(d) {
    if (!d || (d.id && d.id === this.ultimoCompart)) return;
    this.ultimoCompart = d.id;
    let arquivos = []; const ruins = [];
    (d.arquivos || []).forEach(a => {
      if (a.erro || !a.dados) return ruins.push(a.nome || 'arquivo');
      const bin = atob(a.dados), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      arquivos.push(new File([bytes], a.nome || 'audio.opus', { type: a.tipo || '' }));
    });
    if (ruins.length) UI.toast(`Não deu para ler: ${ruins.join(', ')}.`, 'warn');
    // Arquivo de captura que o Dito mandou (js/externa.js): entra por ele, e o resto segue como sempre
    const cap = arquivos.filter(f => Externa.ehArquivo(f)); arquivos = arquivos.filter(f => !cap.includes(f));
    cap.forEach(f => Externa.lerArquivo(f).then(p => Externa.receber(p)).catch(e => UI.toast(e.message, 'error')));
    const texto = [d.assunto, d.texto].filter(Boolean).join('\n').trim();
    if (!arquivos.length && !texto && !cap.length) return;
    if (arquivos.length || (texto && !cap.length)) Capture.receber({ arquivos, texto });   // com o arquivo do Dito, o texto que o WhatsApp põe junto é só a legenda
    try { const P = Native.P().Compartilhar; if (P && P.limpar) P.limpar().catch(() => {}); } catch (e) { /* ok */ }
  },
  ouvirCompartilhar() {
    let P; try { P = typeof Native !== 'undefined' && Native.available() && Native.P().Compartilhar; } catch (e) { P = null; }
    if (!P) return;
    try { P.addListener('recebido', d => this.compartilhado(d)); } catch (e) { /* versão antiga do app */ }
    setTimeout(() => { if (P.pendentes) P.pendentes().then(d => { if (d && (d.arquivos || d.texto)) this.compartilhado(d); }).catch(() => {}); }, 1500);
  },

  /* Junta os pedaços de uma parte num arquivo só e manda para a transcrição */
  async fecharParte(g, n) {
    const p = g.partes[n];
    const pieces = (await AudioDB.all('pedacos', [g.id, n])).sort((a, b) => a.i - b.i);
    if (!pieces.length && await this.temAudio(g, n)) { p.st = 'pend'; this.salvar(); return; }   // já estava junta
    if (!pieces.length) { p.st = 'perdida'; p.vazia = true; this.salvar(); return; }
    const type = pieces[0].type || 'audio/webm';
    const blob = new Blob(pieces.map(x => x.blob), { type });
    await AudioDB.put('partes', { g: g.id, n, blob, mime: type.split(';')[0] });
    await AudioDB.del('pedacos', [g.id, n]);
    p.st = 'pend'; p.bytes = blob.size;
    this.salvar();
    this.processar();
  },
  /* Devolve sempre a mesma espera: pode ser pedido pela tela e pela notificação quase juntos */
  stop() { const c = this.cur; return !c ? Promise.resolve() : c.fim = c.fim || (c.nativa ? this.pararNativa(c) : this.pararWeb(c)); },
  async pararNativa(c) {
    const g = c.g, N = this.nat(); let ok = true;
    if (!c.parou) try { await N.encerrar(); } catch (e) { /* o que foi gravado é buscado do mesmo jeito */ }
    clearInterval(c.timer);
    try { await this.trazer(g, true); g.dur = g.partes.reduce((s, p) => s + p.dur, 0); } catch (e) { ok = false; }
    g.status = ok ? 'processando' : 'pendente'; g.motivo = ok ? '' : 'O áudio está guardado no celular. O app busca de novo quando você abrir.';
    this.cur = null;
    this.salvar(); this.processar();
    if (ok) N.apagar({ id: g.id }).catch(() => {});
    return g;
  },
  pararWeb(c) {
    c.running = false;
    clearInterval(c.timer); clearTimeout(c.segTimer);
    const g = c.g;
    g.dur = this.elapsed();
    return new Promise(res => {
      c.onEnd = () => {
        c.stream.getTracks().forEach(t => t.stop());
        g.status = 'processando';
        this.cur = null; this.acordado(false);
        this.salvar(); this.processar(); res(g);
      };
      if (c.rec && c.rec.state !== 'inactive') c.rec.stop(); else c.chain.then(() => c.onEnd());
    });
  },
  /* Tela acesa durante a gravação: só onde quem grava é a tela. No Android o serviço continua com ela apagada (e poupa bateria) */
  async acordado(on) {
    if (this.nat()) return;
    try { if (typeof Recorder !== 'undefined') Recorder.keepScreen(on); } catch (e) { /* ignorado */ }
    try {
      if (on && navigator.wakeLock) this.lock = await navigator.wakeLock.request('screen');
      else if (!on && this.lock) { await this.lock.release(); this.lock = null; }
    } catch (e) { /* sem suporte */ }
  },

  async temAudio(g, n) { const a = await AudioDB.get('partes', [g.id, n]); return !!(a && a.blob); },
  /* O app fechou no meio da gravação: junta o que ficou guardado */
  async recuperar() {
    await AudioDB.carregarIds();
    const veio = await this.sincronizar();
    this.list().forEach(g => { if (g.pilha && !this.deFora(g) && !(this.cur && this.cur.g === g)) { delete g.pilha; g.recuperada = true; } });   // o app fechou com a folha aberta: lê o que foi falado
    await this.reaver();
    const soltas = this.list().filter(g => g.status === 'gravando' && (!this.cur || this.cur.g !== g) && !this.deFora(g) && (veio || !g.nativa));
    for (const g of soltas) {
      for (const p of g.partes) if (p.st === 'gravando') await this.fecharParte(g, p.n);
      g.status = 'processando'; g.recuperada = true;
      const last = g.partes[g.partes.length - 1];
      if (last) { const ps = await AudioDB.get('partes', [g.id, last.n]); if (ps && ps.blob) last.dur = last.dur || 0; }
    }
    if (soltas.length) { this.salvar(); UI.toast(`${U.plural(soltas.length, 'gravação interrompida foi recuperada', 'gravações interrompidas foram recuperadas')}. O áudio estava salvo.`, 'warn'); }
  },

  /* Versões antigas davam como perdida a gravação aberta num aparelho sem o áudio. Quem tem o áudio (ou o texto) refaz */
  async reaver() {
    let n = 0;
    for (const g of this.list()) {
      if (this.deFora(g) || (this.cur && this.cur.g === g) || !(g.vazia || g.partes.some(p => p.st === 'perdida'))) continue;
      let achou = g.vazia && !!(await this.transcricao(g)).trim();
      for (const p of g.partes) if (p.st === 'perdida') {
        if (await this.temAudio(g, p.n)) p.st = 'pend';
        else if ((await AudioDB.all('pedacos', [g.id, p.n])).length) await this.fecharParte(g, p.n);
        else continue;
        delete p.vazia; achou = true;
      }
      if (!achou) continue;
      g.vazia = false; if (g.status !== 'gravando') g.status = 'processando';
      n++;
    }
    if (n) this.salvar();
  },

  /* ---------- Transcrição e resumo (com novas tentativas) ---------- */
  async processar() {
    if (this.busy) { this.again = true; return; }
    this.busy = true;
    try {
      if (!AudioDB.ids) await AudioDB.carregarIds();
      for (const { id } of [...this.list()]) {
        const g = this.fazendo = this.find(id);   // de novo pela lista: os dados podem ter sido trocados no meio
        if (!g || g.descartada || g.pilha || !['gravando', 'processando', 'pendente'].includes(g.status) || this.deFora(g)) continue;
        const ok = await this.transcrever(g);
        if (!ok) continue;
        if (g.status !== 'gravando' && g.partes.every(p => ['ok', 'perdida'].includes(p.st))) await this.resumir(g);
      }
    } finally {
      this.busy = false; this.fazendo = null;
      if (this.again) { this.again = false; setTimeout(() => this.processar(), 50); }
    }
  },
  /* Transcreve as partes que faltam. Devolve false se parou (sem internet/chave) */
  async transcrever(g) {
    for (const p of g.partes) {
      if (!['pend', 'erro'].includes(p.st)) continue;
      if (!navigator.onLine) { this.espera(g, 'Sem internet. A transcrição continua sozinha quando a conexão voltar.'); return false; }
      if (!IA.ready()) { this.espera(g, this.SEM_CHAVE); return false; }
      const a = await AudioDB.get('partes', [g.id, p.n]);
      if (!a || !a.blob) { p.st = 'perdida'; continue; }
      try {
        const b64 = await Native.blobToBase64(a.blob);
        const text = p.foto ? await IA.lerFoto({ mime: a.mime || 'image/jpeg', b64 }) : await IA.transcribe({ mime: a.mime || 'audio/webm', b64 }, { timeout: 240000, recado: g.tipo === 'audio' });
        await AudioDB.put('textos', { g: g.id, n: p.n, text });
        p.st = 'ok'; p.chars = text.length; p.err = '';
        this.live[g.id] = text;
        if (g.status === 'pendente') { g.status = 'processando'; g.motivo = ''; }
        this.salvar();
      } catch (e) {
        p.st = 'erro'; p.err = e.message;
        this.espera(g, /conex|internet/i.test(e.message) ? 'Sem internet. A transcrição continua sozinha quando a conexão voltar.' : e.message + ' O app tenta de novo em instantes.');
        return false;
      }
    }
    return true;
  },
  espera(g, motivo) { if (g.status !== 'gravando') g.status = 'pendente'; g.motivo = motivo; this.salvar(); },
  async transcricao(g) {
    const ts = await AudioDB.all('textos', [g.id]);
    const by = new Map(ts.map(x => [x.n, x.text]));
    if (g.partes.some(p => p.rotulo)) return g.partes.filter(p => by.get(p.n)).map(p => `${p.rotulo}${p.arquivo ? ` (${p.arquivo})` : ''}:\n${by.get(p.n)}`).join('\n\n');
    if (g.origem === 'texto') return by.get(0) || '';
    return g.partes.filter(p => by.get(p.n)).map(p => `[${this.fmt(p.ini)}]\n${by.get(p.n)}`).join('\n\n');
  },
  async resumir(g) {
    const tx = await this.transcricao(g);
    if (!tx.trim() && !(this.pedido(g) && g.notas)) { g.status = 'pronta'; g.vazia = true; g.resumo = ''; g.combinados = []; this.vincular(g, ''); this.salvar(); return; }
    const simples = g.caixa && await Caixa.lerSimples(g);
    if (simples) {
      Pacote.receber(g, simples); simples.forEach(i => { i.sel = true; });
      Object.assign(g, { status: 'pronta', motivo: '', resumidaEm: new Date().toISOString() }); return this.salvar();
    }
    if (!navigator.onLine && !this.pedido(g)) return this.espera(g, 'Sem internet para fazer o resumo. Ele sai sozinho quando a conexão voltar.');
    if (!IA.ready()) return this.espera(g, this.SEM_CHAVE);
    try {
      if (this.pedido(g)) {
        const r = await Voz.entender(g, await Pacote.fontes(g));
        if (r.natureza) {   // não era pedido: refaz pelo caminho certo, e a pessoa confirma o tipo
          Object.assign(g, { tipo: r.natureza, pessoa: r.pessoa, palpite: true, itens: [] }); this.salvar();
          return this.resumir(g);
        }
        g.resumo = ''; g.combinados = []; Pacote.receber(g, r.itens);
      } else if (g.tipo === 'audio') {
        const nT = g.origem === 'texto' ? 1 : g.partes.filter(p => p.texto).length, nF = g.partes.filter(p => p.foto).length, nA = g.partes.length - nT - nF, fs = await Pacote.fontes(g);
        const fontes = [nA ? (nA > 1 ? `${nA} ÁUDIOS RECEBIDOS (transcritos)` : 'um ÁUDIO RECEBIDO (transcrito)') : '', nT ? (nT > 1 ? `${nT} MENSAGENS ESCRITAS RECEBIDAS` : 'uma MENSAGEM ESCRITA RECEBIDA') : '', nF ? (nF > 1 ? `${nF} FOTOS (lidas)` : 'uma FOTO (lida)') : ''].filter(Boolean).join(' e ');
        const r = await IA.recado({ date: g.date, conversa: Pacote.conversa(fs), de: g.de || '', equipe: D.techNames(), fontes, proprio: !!g.veio });
        g.resumo = r.resumo; g.combinados = [];
        Pacote.receber(g, Pacote.conferir(r.itens, fs).map(i => g.dia && !i.data && !i.repete && i.situacao !== 'feito' ? { ...i, data: g.dia } : i));   // folha aberta num dia do Mês
      } else if (g.tipo === 'relatorio') {
        const contexto = this.contextoDia(g.date), fs = await Pacote.fontes(g);
        const r = await IA.relatorio({ date: g.date, transcript: Pacote.conversa(fs), contexto, equipe: D.techNames() });
        g.resumo = r.relatorio; g.combinados = [];
        Pacote.receber(g, Pacote.conferir(r.itens, fs, contexto));
      } else if (g.tipo === 'feedback' && g.pessoa) {
        const r = await IA.feedback({ nome: g.pessoa, date: g.date, notes: g.notas || '', transcript: tx });
        g.resumo = r.resumo; g.combinados = r.acordos;
      } else {
        const r = await IA.ata({ title: this.nome(g), date: g.date, time: g.time, pautas: [] }, { transcript: tx, notes: g.notas || '' });
        g.resumo = r.ata; g.combinados = r.combinados;
      }
      if (g.tipo !== 'audio' && g.tipo !== 'relatorio' && (g.palpite || (g.itens || []).length)) Pacote.dosCombinados(g);   // veio do "+" ou já estava em revisão: acompanha o resumo novo
      g.status = 'pronta'; g.motivo = ''; g.resumidaEm = new Date().toISOString();
      this.vincular(g, tx);
      this.salvar();
      if (!Voz.j || Voz.j.id !== g.id) UI.toast(g.tipo === 'audio' ? `${this.nome(g)}: ${Pacote.marcados(g).length ? `${U.plural(Pacote.marcados(g).length, 'item', 'itens')} para você revisar` : 'lido, sem pedidos'}.` : g.tipo === 'relatorio' ? `Relatório pronto${Pacote.marcados(g).length ? `: ${U.plural(Pacote.marcados(g).length, 'item', 'itens')} para você revisar` : ''}.` : `Resumo pronto: ${this.nome(g)}.`, 'ok', { label: 'Abrir', onClick: () => Actions.gvOpen({ id: g.id }) });
    } catch (e) { this.espera(g, 'Resumo: ' + e.message); }
  },
  /* Cria/atualiza a reunião ou o feedback ligado à gravação (aparecem no calendário e no resto do app) */
  vincular(g, tx) {
    if (g.palpite) return;   // tipo que a IA deduziu: só entra no app quando a pessoa confirmar
    const comb = (g.combinados || []).join('\n');
    const old = g.ref;
    if (g.tipo === 'relatorio' || g.tipo === 'audio') {   // relatório e áudio recebido ficam na própria gravação (aparece no calendário por ela)
      if (old) { if (old.kind === 'ev') S.events = S.events.filter(e => e.id !== old.id); else S.feedbacks = FB.list().filter(f => f.id !== old.id); }
      g.ref = null; return;
    }
    const isFb = g.tipo === 'feedback' && g.pessoa;
    if (old && ((old.kind === 'fb') !== !!isFb)) {   // mudou de tipo: tira o registro antigo
      if (old.kind === 'ev') S.events = S.events.filter(e => e.id !== old.id); else S.feedbacks = FB.list().filter(f => f.id !== old.id);
      g.ref = null;
    }
    if (isFb) {
      let f = g.ref && FB.list().find(x => x.id === g.ref.id);
      if (!f) { f = { id: U.uid(), createdAt: new Date().toISOString(), gravacaoId: g.id }; FB.list().push(f); g.ref = { kind: 'fb', id: f.id }; }
      Object.assign(f, { pessoa: g.pessoa, date: g.date, tipo: 'feedback', tom: f.tom || 'neutro', notas: g.notas || '', resumo: g.resumo || '', acordos: comb, ...(tx ? { transcricao: tx.slice(0, 30000) } : {}) });
      if (!S.settings.technicians.some(t => t.name.toLowerCase() === g.pessoa.toLowerCase())) S.settings.technicians.push({ id: U.uid(), name: g.pessoa });
    } else {
      let e = g.ref && S.events.find(x => x.id === g.ref.id);
      if (!e) { e = { id: U.uid(), reuniao: true, pautas: [], gravacaoId: g.id }; S.events.push(e); g.ref = { kind: 'ev', id: e.id }; }
      Object.assign(e, { title: this.nome(g), date: g.date, time: g.time, reuniao: true, registro: { at: g.resumidaEm || new Date().toISOString(), tratadas: [], combinados: comb, ata: g.resumo || '', ...(tx ? { transcricao: tx.slice(0, 30000) } : {}) } });
    }
  },

  /* A pessoa concordou com o tipo que a IA deduziu (no botão ou ao aprovar um item) */
  confirmar(g) {
    if (!g.palpite) return;
    if (g.tipo === 'feedback' && !g.pessoa) return this.descrever(g);
    delete g.palpite; g.decidido = true;
    this.transcricao(g).then(tx => { this.vincular(g, tx); this.salvar(); });
  },
  /* "Lido como: Reunião", com a troca ao lado */
  tipoHtml(g) {
    return `<div class="gv-lido"><span>Lido como: <strong>${this.TIPOS[g.tipo]}${g.tipo === 'feedback' && g.pessoa ? ` com ${U.esc(g.pessoa)}` : ''}</strong></span>${g.palpite ? `<button type="button" class="btn sm" data-act="gvCerto" data-id="${g.id}">${U.icon('check', 14)} Está certo</button>` : ''}<button type="button" class="btn sm ghost" data-act="gvDesc" data-id="${g.id}">Mudar</button></div>`;
  },

  /* O que o app já sabe do dia (para o relatório ficar completo, sem inventar) */
  contextoDia(k) {
    const linhas = [];
    const bl = D.dayBlocks(k).filter(b => !D.isBreak(b) && b.status !== 'cancelada');
    if (bl.length) linhas.push('Agenda do dia:', ...bl.map(b => `- ${b.start}–${b.end} ${b.title} (${D.status(b.status).label.toLowerCase()})`));
    const tk = S.tasks.filter(x => x.completedAt && x.completedAt.slice(0, 10) === k);
    if (tk.length) linhas.push('Tarefas concluídas no dia:', ...tk.map(x => `- ${x.title}${x.responsible ? ' (' + x.responsible + ')' : ''}`));
    const oc = S.occurrences.filter(o => o.date === k);
    if (oc.length) linhas.push('Imprevistos registrados no dia:', ...oc.map(o => `- ${o.title} (${OPEN(o.status) ? 'em aberto' : 'resolvido'})`));
    const ev = S.events.filter(e => e.date === k);
    if (ev.length) linhas.push('Reuniões e compromissos do dia:', ...ev.map(e => `- ${e.time || ''} ${e.title}`));
    return linhas.join('\n');
  },
  /* ---------- Telas ---------- */
  barHtml() {
    if (!this.cur) return '';
    return `<button class="gv-bar" data-act="gvTela"><span class="gv-dot ${this.pausada() ? 'off' : ''}"></span><strong class="gv-bar-n">${this.situacao()}</strong><span class="gv-bar-t">${this.fmt(this.elapsed())}</span><span class="grow"></span><small>Toque para abrir</small></button>`;
  },
  paintBar() {
    if (!this.cur) return document.querySelectorAll('.gv-bar').forEach(b => b.remove());   // encerrou: some sem esperar a troca de tela
    const b = document.querySelector('.gv-bar'); if (!b) return;
    b.querySelector('.gv-bar-t').textContent = this.fmt(this.elapsed()); b.querySelector('.gv-bar-n').textContent = this.situacao(); b.querySelector('.gv-dot').classList.toggle('off', this.pausada());
  },
  situacao() { return this.pausada() ? 'Pausada' : 'Gravando'; },
  botaoPausa() { return `<button type="button" class="btn" data-pausa="${this.pausada() ? 0 : 1}">${this.pausada() ? U.icon('mic', 15) : '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg>'} ${this.pausada() ? 'Continuar' : 'Pausar'}</button>`; },
  /* O que pode atrapalhar agora, e só quando acontece */
  alerta() { const c = this.cur; return !c || !c.nativa ? '' : c.mudo ? 'Outro app está usando o microfone: pode estar saindo sem som.' : c.avisos === false ? 'As notificações do FlowFire estão bloqueadas: fora do app a gravação continua, mas sem os botões.' : ''; },
  tela() {
    if (this.telaM) return;
    if (this.cur && this.cur.g.pilha) return;   // está sendo gravado na folha do "+", que já está aberta
    const m = this.telaM = UI.modal({ title: 'Gravação', body: '<div class="gv-tela"></div>', onClose: () => { this.telaM = null; } });
    m.setFooter('');
    m.el.classList.add('gv-modal');
    this.paintTela(true);
    m.el.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.pausa) { b.disabled = true; await this.pausar(b.dataset.pausa === '1'); this.paintTela(true); }
      if (b.hasAttribute('data-stop')) {
        b.disabled = true; b.textContent = 'Encerrando…';
        const g = await this.stop();
        m.close();
        setTimeout(() => Voz.janela(g.id), 150);
      }
      if (b.hasAttribute('data-min')) m.close();
    });
  },
  paintTela(full) {
    const m = this.telaM; if (!m) return;
    const box = m.el.querySelector('.gv-tela'); if (!box) return;
    const c = this.cur;
    if (!c) return;
    const g = c.g, s = this.elapsed();
    const feitas = g.partes.filter(p => p.st === 'ok').length, salvas = g.partes.filter(p => p.st !== 'gravando').length;
    const nextIn = Math.max(0, Math.round(this.SEG_MS / 1000) - (s - (g.partes[g.partes.length - 1] || { ini: 0 }).ini));
    if (!full && box.querySelector('.gv-clock')) {
      box.querySelector('.gv-clock').textContent = this.fmt(s);
      box.querySelector('.gv-st').innerHTML = this.stHtml(g, feitas, salvas, nextIn);
      return;
    }
    box.innerHTML = `
      <div class="gv-big"><span class="gv-dot lg ${this.pausada() ? 'off' : ''}"></span><span class="gv-clock">${this.fmt(s)}</span></div>
      <p class="gv-st">${this.stHtml(g, feitas, salvas, nextIn)}</p>
      <p class="small">Pedido, reunião, feedback ou relatório do dia: o app separa sozinho quando você encerrar.</p>
      <p class="muted small gv-tip">${U.icon('info', 13)} <span>${c.nativa ? 'Pode sair do app ou apagar a tela: a gravação continua, e a notificação tem Pausar e Encerrar. O áudio vai sendo salvo no celular.' : 'Pode deixar o celular na mesa com a tela acesa. O áudio é salvo no aparelho a cada 5 segundos: se o app fechar, nada se perde.'}${AudioDB.persistente() ? '' : ' <strong>Atenção: este navegador não deixa guardar o áudio; não feche o app.</strong>'}</span></p>
      ${this.botaoPausa()}
      <button class="btn danger gv-stop" data-stop>${U.icon('stop', 18)} Encerrar gravação</button>
      <button class="btn ghost" data-min>Continuar gravando e usar o app</button>`;
  },
  stHtml(g, feitas, salvas, nextIn) {
    const n = g.partes.length;
    const al = this.alerta();
    if (this.pausada()) return 'Pausada. O microfone está desligado e o áudio está salvo.';
    return `${al ? `<span class="c-yellow">${al}</span><br>` : ''}Parte ${n}${n > 1 ? ` · ${salvas} salva${salvas > 1 ? 's' : ''}${feitas ? `, ${feitas} transcrita${feitas > 1 ? 's' : ''}` : ''}` : ''} · próxima parte em ${this.fmt(nextIn)}${g.motivo ? `<br><span class="c-yellow small">${U.esc(g.motivo)}</span>` : ''}`;
  },
  refazendo(g) { return this.deFora(g) ? 'Salvo. O resumo é refeito no aparelho que tem o áudio, quando o FlowFire abrir nele.' : 'Refazendo o resumo…'; },
  /* Tipo e detalhes: aqui se corrige o que a IA entendeu. Mudou o tipo, lê de novo; o que já foi aprovado fica */
  descrever(g) {
    if (!g) return;
    const recebido = g.tipo === 'audio' && !g.voz && !g.veio;
    UI.form({
      title: 'Tipo e detalhes', submitLabel: 'Salvar',
      fields: [
        { name: 'tipo', label: 'O que é?', type: 'radio', value: g.tipo || 'reuniao', options: [['audio', 'Pedido ou recado (separar em tarefas)'], ['reuniao', 'Reunião'], ['feedback', 'Feedback com alguém da equipe'], ['relatorio', 'Relatório do dia (o que fiz e o que vem)']] },
        ...(recebido ? [{ name: 'de', label: 'De quem é?', value: g.de, list: D.techNames(), placeholder: 'Ex.: meu chefe', showIf: 'tipo=audio' }] : []),
        { name: 'pessoa', label: 'Com quem?', value: g.pessoa, list: D.techNames(), placeholder: 'Nome do colaborador', showIf: 'tipo=feedback' },
        { name: 'titulo', label: 'Assunto (opcional)', value: g.titulo, placeholder: 'Ex.: Alinhamento da equipe', showIf: 'tipo=reuniao' },
        { name: 'notas', label: 'Anotações (opcional)', type: 'textarea', rows: 2, value: g.notas, placeholder: 'Algo que a gravação não pegou' },
      ],
      validate: v => v.tipo === 'feedback' && !v.pessoa ? 'Diga com quem foi o feedback.' : null,
      onSubmit(v) {
        g = Gravador.find(g.id) || g;   // os dados podem ter sido trocados com o formulário aberto
        const de = recebido ? v.de || '' : g.de || '', mudou = v.tipo !== g.tipo || (v.tipo === 'feedback' && v.pessoa !== g.pessoa) || (v.tipo === 'audio' && (de !== (g.de || '') || v.notas !== (g.notas || '')));
        Object.assign(g, { tipo: v.tipo, de, pessoa: v.tipo === 'feedback' ? v.pessoa : '', titulo: v.tipo === 'reuniao' ? v.titulo : '', notas: v.notas, decidido: true });
        delete g.palpite;
        if (g.status === 'pronta' && mudou) { g.status = 'processando'; Gravador.salvar(); Gravador.processar(); UI.toast(Gravador.refazendo(g)); }
        else { if (g.status === 'pronta') Gravador.transcricao(g).then(tx => { Gravador.vincular(g, tx); Gravador.salvar(); }); Gravador.salvar(); UI.toast('Salvo.'); }
      },
    });
  },
  /* Toque na notificação (flowfire://gravacao): volta para a gravação; se já terminou, para o que saiu dela */
  abrirUrl(url) {
    if (!/^flowfire:\/\/gravacao\/?$/.test(String(url || ''))) return false;
    Promise.resolve(this.pronto).then(() => this.sincronizar()).then(() => {
      if (this.cur) return this.tela();
      if (document.querySelector('.modal-wrap')) return;
      const u = this.list().filter(g => g.nativa && !g.pilha && !this.deFora(g)).sort((a, b) => b.at.localeCompare(a.at))[0];
      if (u) Actions.gvOpen({ id: u.id });
    });
    return true;
  },
  async apagarAudio(g) {
    await AudioDB.del('partes', [g.id]); await AudioDB.del('pedacos', [g.id]);
    g.audio = false; this.salvar();
  },
  async excluir(g) {
    if (g.nativa && this.nat()) await this.nat().apagar({ id: g.id }).catch(() => {});
    await AudioDB.del('partes', [g.id]); await AudioDB.del('pedacos', [g.id]); await AudioDB.del('textos', [g.id]);
    S.gravacoes = this.list().filter(x => x !== g);
    this.salvar();
  },
  init() {
    window.addEventListener('online', () => this.processar());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { this.sincronizar().then(() => this.processar()); if (this.cur) this.acordado(true); } });   // o navegador solta a "tela acesa" ao sair do app: pede de novo ao voltar
    // Tenta de novo: a cada 10 s quando estava sem internet e ela voltou; a cada minuto nos outros casos
    let n = 0;
    setInterval(() => {
      n++;
      const falta = this.list().filter(g => !this.deFora(g) && (['processando', 'pendente'].includes(g.status) || g.partes.some(p => ['pend', 'erro'].includes(p.st))));
      if (!falta.length || !navigator.onLine) return;
      if (n % 6 === 0 || falta.some(g => /internet/i.test(g.motivo || ''))) this.processar();
    }, 10000);
    window.addEventListener('beforeunload', e => { if (this.cur) { e.preventDefault(); e.returnValue = ''; } });
    const N = this.nat();
    if (N) N.addListener('estado', e => { if (this.cur) this.acompanhar(e); else if (e.estado === 'parada') this.sincronizar().then(() => this.processar()); });
    this.pronto = this.recuperar().then(() => { this.processar(); });
    this.ouvirCompartilhar();
  },
};

/* Tela "Gravações": lista e detalhe */
Views.gravacoes = {
  title: 'Gravações', icon: 'mic', nav: 'Gravações',
  fab: { act: 'quickAdd', label: 'Capturar' },   // falar e anexar são só no "+"
  render() {
    const g = App.ui.gvId && Gravador.find(App.ui.gvId);
    if (g) return this.detalhe(g);
    App.ui.gvId = null;
    const all = Gravador.list().filter(x => !x.pilha).sort((a, b) => b.at.localeCompare(a.at));
    const pend = all.filter(x => x.status === 'pendente' && !Gravador.deFora(x)), fora = all.filter(x => ['pendente', 'processando'].includes(x.status) && Gravador.deFora(x));
    const semDesc = all.filter(x => !x.tipo && x.status !== 'gravando');
    // Pedido falado já resolvido virou tarefa: o áudio fica guardado, mas recolhido, sem encher a lista
    const resolvido = x => (Gravador.pedido(x) || x.caixa) && x.status === 'pronta' && !x.vazia && !Pacote.pendentes(x).length, lista = all.filter(x => !resolvido(x)), vozes = all.filter(resolvido);
    const card = x => `<button class="card gv-card" data-act="gvOpen" data-id="${x.id}">
      <span class="gv-ic ${x.status === 'gravando' ? 'rec' : ''}">${U.icon(x.tipo === 'feedback' || x.origem === 'texto' ? 'chat' : x.origem === 'foto' ? 'image' : x.tipo === 'relatorio' ? 'list' : x.tipo === 'audio' && !x.voz ? 'upload' : 'mic', 17)}</span>
      <span class="gv-main"><strong>${U.esc(Gravador.nome(x))}</strong><small>${Gravador.pedido(x) ? 'Pedido por voz · ' : ''}${U.fmtShort(x.date)} ${x.time} · ${x.origem === 'texto' ? 'texto' : x.origem === 'foto' ? 'foto' : Gravador.fmt(x.dur)}</small>${Views.gravacoes.chip(x)}</span>${U.icon('right', 16)}</button>`;
    return `
      ${Gravador.supported() ? '' : `<div class="alert a-yellow">${U.icon('info')} <span>Gravar não funciona aqui. Use o app ou o site num navegador comum.</span></div>`}
      ${!IA.ready() && IA.supported() && !pend.length ? `<div class="alert a-yellow">${U.icon('spark')} <span>Para transcrever e resumir, cadastre a chave da IA. As gravações ficam guardadas até lá.</span> <a class="link" href="#config" data-act="cfgJump" data-id="ia">Configurar</a></div>` : ''}
      ${pend.length ? `<div class="alert a-yellow">${U.icon('clock')} <span>${U.plural(pend.length, 'gravação esperando', 'gravações esperando')} para transcrever: ${U.esc(pend[0].motivo || '')}</span> ${this.tentar('link')}</div>` : ''}
      ${fora.length ? `<div class="alert a-yellow">${U.icon('clock')} <span>${U.plural(fora.length, 'gravação espera', 'gravações esperam')} em outro aparelho, onde está o áudio. Abra o FlowFire nele para transcrever.</span></div>` : ''}
      ${semDesc.length ? `<p class="muted small">${U.plural(semDesc.length, 'gravação sem descrição', 'gravações sem descrição')}. Toque para dizer se foi reunião, feedback ou relatório.</p>` : ''}
      ${lista.length ? `<div class="gv-list">${lista.map(card).join('')}</div>` : all.length ? '' : '<div class="vazio-menor">' + H.vazio('Nada guardado ainda.', 'Aqui ficam os áudios e textos que você capturar.', 'Cada um com a situação, a transcrição e o resumo.', [['plus', 'Toque no <strong>+</strong> e em <strong>Falar</strong>: pedido, reunião, feedback ou relatório do dia'], ['upload', 'Áudio do WhatsApp: no <strong>+</strong>, use <strong>Anexar</strong>']]) + '</div>'}
      ${vozes.length ? `<details class="gv-vozes"><summary>${U.icon(vozes.some(x => x.caixa) ? 'check' : 'mic', 15)} ${vozes.some(x => x.caixa) ? 'Áudios e mensagens já resolvidos' : 'Áudios que viraram tarefa'} (${vozes.length})</summary><div class="gv-list">${vozes.map(card).join('')}</div></details>` : ''}`;
  },
  /* Só oferece o que dá para fazer: sem chave, configurar; sem internet, nada (volta sozinho) */
  tentar(cls) { return !IA.ready() ? `<a class="${cls}" href="#config" data-act="cfgJump" data-id="ia">Configurar a chave</a>` : navigator.onLine ? `<button class="${cls}" data-act="gvRetry">Tentar agora</button>` : ''; },
  chip(x) {
    const ok = x.partes.filter(p => p.st === 'ok').length, tot = x.partes.length;
    if (x.status === 'gravando') return '<span class="badge b-red">● Gravando</span>';
    if (x.status === 'pronta') {
      if (x.vazia) return `<span class="badge">${x.origem === 'foto' ? 'Nada para anotar' : 'Sem fala reconhecida'}</span>`;
      if (x.palpite) return `<span class="badge b-green">${x.tipo === 'relatorio' ? 'Relatório' : 'Resumo'} pronto</span> <span class="badge b-yellow">Confirmar o tipo</span>`;
      if (x.tipo === 'relatorio' || x.tipo === 'audio') { const f = Pacote.marcados(x).length; return `<span class="badge b-green">${x.tipo === 'audio' ? (['texto', 'foto'].includes(x.origem) ? 'Analisada' : 'Transcrito') : 'Relatório pronto'}${f ? ` · ${f} para revisar` : ''}</span>`; }
      return `<span class="badge b-green">Resumo pronto${x.tipo ? '' : ' · descrever'}</span>`;
    }
    if (x.status === 'pendente') return `<span class="badge b-yellow">${IA.ready() || Gravador.deFora(x) ? `Esperando${ok < tot ? ` · ${ok} de ${tot} partes` : ''}` : 'Esperando a chave da IA'}</span>`;
    return `<span class="badge b-blue">${ok < tot ? `Transcrevendo ${ok} de ${tot}` : 'Fazendo o resumo'}</span>`;
  },
  detalhe(g) {
    const done = g.status === 'pronta', fora = Gravador.deFora(g);
    const comb = g.combinados || [];
    const ok = g.partes.filter(p => p.st === 'ok').length;
    return `
      <div class="ps-head"><button class="icon-btn" data-act="gvBack" aria-label="Voltar">${U.icon('left', 18)}</button>
        <div class="grow"><h2>${U.esc(Gravador.nome(g))}</h2><small class="muted">${U.fmtDate(g.date)} às ${g.time} · ${g.origem === 'texto' ? 'mensagem escrita' : g.origem === 'foto' ? 'foto' : Gravador.fmt(g.dur)}${g.veio ? ' · ' + U.esc(Externa.frase(g.veio)) : ''}${g.parouAs ? ` · parou sozinha às ${U.esc(g.parouAs)}, até ali está salvo` : g.recuperada ? ' · recuperada' : ''}</small></div></div>
      <div class="gv-acts">
        ${g.status === 'gravando' ? fora ? '' : `<button class="btn primary" data-act="gvTela">${U.icon('mic', 15)} Abrir gravação</button>` : done && g.tipo && !g.vazia ? '' : `<button class="btn ${g.tipo ? 'ghost' : 'primary'}" data-act="gvDesc" data-id="${g.id}">${U.icon('edit', 15)} ${g.tipo ? 'Tipo e detalhes' : 'Dizer o que é'}</button>`}
        ${done && g.resumo && g.tipo !== 'relatorio' && g.tipo !== 'audio' ? `<button class="btn ghost" data-act="gvCopy" data-id="${g.id}">${U.icon('download', 15)} Copiar resumo</button>` : ''}
      </div>
      <div class="card gv-status">${Views.gravacoes.chip(g)}
        <p class="small">${done ? (g.vazia ? (g.origem === 'foto' ? 'Não achei nada para anotar na foto.' : 'Não reconheci nenhuma fala.') : Gravador.pedido(g) ? 'Pedido transcrito.' : g.origem === 'texto' ? 'Mensagem lida.' : 'Transcrição e resumo prontos.') : g.status === 'gravando' ? (fora ? 'Gravando em outro aparelho.' : 'Gravando agora.') : `${g.origem === 'texto' ? 'Texto guardado' : `${g.partes.some(p => p.foto) ? 'Leitura' : 'Transcrição'}: ${ok} de ${g.partes.length} partes`}${ok === g.partes.length && !fora && g.status === 'processando' ? ', fazendo o resumo' : ''}.`}${fora ? (done || g.status === 'gravando' ? '' : '<br><span class="c-yellow">O áudio está em outro aparelho. Abra o FlowFire nele para terminar; o resumo aparece aqui depois.</span>') : g.motivo && g.status === 'pendente' ? `<br><span class="c-yellow">${U.esc(g.motivo)}</span>` : ''}</p>
        ${(g.falhas || []).length ? `<p class="small c-yellow">Não deu para abrir ${g.falhas.length > 1 ? 'os itens' : 'o item'} ${g.falhas.map(Number).join(', ')} desta mensagem. Peça ao Dito para mandar de novo.</p>` : ''}
        ${g.status === 'pendente' && !fora ? this.tentar('btn sm') : ''}
        ${done && g.tipo && !fora ? `<button class="link" data-act="gvRedo" data-id="${g.id}">${Gravador.pedido(g) ? 'Ler de novo' : 'Refazer resumo'}</button>` : ''}
        ${done && g.tipo && !g.vazia ? Gravador.tipoHtml(g) : ''}
      </div>
      ${g.tipo === 'relatorio' || g.tipo === 'audio' ? this.relatorioHtml(g) : g.resumo ? `<div class="card"><div class="card-h"><h3>${U.icon('spark')} Resumo</h3></div><div class="ata pre">${U.esc(g.resumo)}</div></div>` : ''}
      ${comb.length && g.tipo !== 'relatorio' ? `<div class="card"><div class="card-h"><h3>${U.icon('tasks')} ${g.tipo === 'feedback' ? 'Acordos' : 'Combinados'}</h3></div>
        <ul class="gv-comb">${comb.map(c => `<li>${U.esc(c)}</li>`).join('')}</ul>
        ${g.tarefas ? `<p class="muted small">${U.plural(g.tarefas, 'tarefa criada', 'tarefas criadas')}.</p>` : (g.itens || []).length ? '' : `<button class="btn sm" data-act="gvTasks" data-id="${g.id}">${U.icon('plus', 14)} Virar tarefas</button>`}</div>${(g.itens || []).length ? this.revisao(g) : ''}` : ''}
      <details class="card gv-tx" data-gv-tx="${g.id}"><summary>${U.icon('list', 16)} ${g.origem === 'texto' ? 'Mensagem recebida' : g.partes.some(p => p.foto) ? 'O que foi lido' : g.origem === 'misto' ? 'Transcrição e mensagem' : 'Transcrição completa'}</summary><div class="gv-tx-body muted small">Carregando…</div></details>
      ${g.origem === 'texto' ? '' : `<div class="card"><div class="card-h"><h3>${g.partes.some(p => p.foto) ? `${U.icon('image')} Originais` : `${U.icon('mic')} Áudio`}</h3></div>
        ${g.audio && fora ? '<p class="muted small">O áudio está em outro aparelho, onde a gravação foi feita.</p>' : g.audio ? `<div class="gv-audio" data-gv-audio="${g.id}"><p class="muted small">Carregando…</p></div>
          ${g.status === 'pronta' ? `<button class="btn sm ghost danger-text" data-act="gvDelAudio" data-id="${g.id}">${U.icon('trash', 14)} ${g.partes.some(p => p.foto) ? 'Apagar os originais (fica o que foi lido)' : 'Apagar o áudio (fica a transcrição)'}</button>` : ''}`
          : `<p class="muted small">${g.partes.some(p => p.foto) ? 'Os originais foram apagados. O que foi lido continua aqui.' : 'O áudio foi apagado. A transcrição e o resumo continuam aqui.'}</p>`}
      </div>`}
      <div class="row-actions"><button class="btn ghost danger-text" data-act="gvDel" data-id="${g.id}">${U.icon('trash', 15)} Excluir gravação</button></div>`;
  },
  /* Relatório do dia e áudio recebido: texto pronto para enviar + a revisão do que vai para o app */
  relatorioHtml(g) {
    if (g.status !== 'pronta' && !(g.itens || []).length) return '';
    const aud = g.tipo === 'audio';
    const resumo = !g.resumo ? '' : `<div class="card"><div class="card-h"><h3>${U.icon(aud ? 'upload' : 'list')} ${aud ? 'Resumo' : 'Relatório do dia'}</h3></div>
        <div class="ata pre">${U.esc(g.resumo)}</div>
        <div class="gv-acts">${`<a class="btn ${aud ? 'ghost' : 'primary'}" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(g.resumo)}">${U.icon('chat', 15)} Enviar pelo WhatsApp</a>`}<button class="btn ghost" data-act="gvCopy" data-id="${g.id}">${U.icon('download', 15)} Copiar</button></div>
      </div>`;
    const rev = g.vazia ? '' : this.revisao(g);
    return aud ? rev + resumo : resumo + rev;   // no recebido, a revisão é o que falta fazer; no relatório, o texto é a entrega
  },
  revisao(g) { return `<div class="card rl-card"><div class="card-h"><h3>${U.icon('calendar')} O que o app entendeu</h3></div>${Pacote.revisaoHtml(g)}</div>`; },
  mount(root) {
    const g = App.ui.gvId && Gravador.find(App.ui.gvId); if (!g) return;
    const tx = root.querySelector('.gv-tx-body');
    if (tx) Gravador.transcricao(g).then(t => { tx.textContent = t || (g.veio && g.veio.texto) || (Gravador.deFora(g) ? 'A transcrição completa fica no aparelho que tem o áudio.' : 'Ainda sem transcrição.'); tx.classList.toggle('pre', !!t); });
    const box = root.querySelector('[data-gv-audio]');
    if (box) Promise.all(g.partes.map(p => AudioDB.get('partes', [g.id, p.n]))).then(list => {
      (Views.gravacoes.urls || []).forEach(u => URL.revokeObjectURL(u));
      Views.gravacoes.urls = [];
      const rows = list.map((a, i) => { if (!a || !a.blob) return ''; const u = URL.createObjectURL(a.blob); Views.gravacoes.urls.push(u); const p = g.partes[i];
        if (p.foto) return `<div class="gv-part">${Gravador.fotoHtml(u, Pacote.rotulo(g, p.n + 1))}</div>`;
        return `<div class="gv-part"><span class="small">${p.rotulo ? `${U.esc(Pacote.rotulo(g, p.n + 1))} · ${Gravador.fmt(p.dur)}` : `Parte ${p.n + 1} · ${Gravador.fmt(p.ini)}`}${p.st === 'ok' ? ' ✓' : ''}</span><audio controls preload="none" src="${u}"></audio><button class="icon-btn" data-act="gvDown" data-id="${g.id}" data-n="${p.n}" aria-label="Baixar parte ${p.n + 1}">${U.icon('download', 15)}</button></div>`; }).join('');
      box.innerHTML = rows || '<p class="muted small">O áudio ainda está sendo salvo.</p>';
    });
  },
};

Object.assign(Actions, {
  gvTela() { Gravador.tela(); },
  gvOpen({ id }) { App.ui.gvId = id; if (App.route !== 'gravacoes') App.go('gravacoes'); else { App.render(); window.scrollTo(0, 0); } },
  gvBack() { App.ui.gvId = null; App.render(); },
  gvCerto({ id }) { const g = Gravador.find(id); if (!g) return; Gravador.confirmar(g); if (!g.palpite) UI.toast(`Certo: ${Gravador.TIPOS[g.tipo].toLowerCase()}.`); },
  gvDesc({ id }) { Gravador.descrever(Gravador.find(id)); },
  gvRetry() { Gravador.list().filter(g => !Gravador.deFora(g)).forEach(g => { g.partes.forEach(p => { if (p.st === 'erro') p.st = 'pend'; }); }); Gravador.processar(); UI.toast('Tentando de novo…'); },
  gvRedo({ id }) { const g = Gravador.find(id); if (!g || Gravador.deFora(g)) return; g.status = 'processando'; Gravador.salvar(); Gravador.processar(); UI.toast('Refazendo o resumo…'); },
  async gvCopy({ id }) { const g = Gravador.find(id); try { await navigator.clipboard.writeText(g.resumo); UI.toast('Resumo copiado.'); } catch (e) { UI.toast('Não foi possível copiar.', 'warn'); } },
  /* Os combinados passam pela mesma revisão dos áudios: nada vira tarefa sem aprovar */
  gvTasks({ id }) {
    const g = Gravador.find(id); if (!g) return;
    Pacote.dosCombinados(g); commit();
    const c = document.querySelector('.rl-card'); if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' });
  },
  async gvDown({ id, n }) { const a = await AudioDB.get('partes', [id, +n]); if (a && a.blob) U.download(`gravacao-${Gravador.find(id).date}-parte${+n + 1}.${/mp4/.test(a.mime) ? 'm4a' : /ogg/.test(a.mime) ? 'ogg' : /aac/.test(a.mime) ? 'aac' : 'webm'}`, a.blob); },
  gvDelAudio({ id }) { const g = Gravador.find(id); UI.confirm('Apagar o áudio desta gravação? A transcrição e o resumo continuam.', () => Gravador.apagarAudio(g).then(() => UI.toast('Áudio apagado.')), { danger: true, okLabel: 'Apagar áudio' }); },
  gvDel({ id }) {
    const g = Gravador.find(id);
    UI.confirm(`Excluir a gravação <strong>${U.esc(Gravador.nome(g))}</strong>, com o áudio e a transcrição?${g.ref ? '<br><small class="muted">A reunião ou o feedback com o resumo continua no calendário.</small>' : ''}`, () => Gravador.excluir(g).then(() => { App.ui.gvId = null; App.render(); UI.toast('Gravação excluída.'); }), { danger: true, okLabel: 'Excluir' });
  },
});
