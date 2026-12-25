'use strict';
/* Gravador de reuniões e feedbacks: um toque para gravar, descrever depois.
   - O áudio vai para o celular (IndexedDB) a cada poucos segundos: se o app fechar no meio, nada se perde.
   - A cada 10 minutos fecha uma "parte" (arquivo de áudio completo) e ela já vai para a transcrição.
   - Sem internet ou sem chave da IA, a parte espera; o app tenta de novo sozinho (ao voltar a internet,
     ao abrir o app e a cada minuto). Quando todas as partes estão transcritas, a IA faz o resumo.
   - O áudio fica guardado até a pessoa apagar. A transcrição completa fica no aparelho; o resumo vai
     para a reunião (S.events, com gravacaoId) ou para o feedback (S.feedbacks), que aparecem no calendário.
   Estado: S.gravacoes = [{ id, at, date, time, dur, status: gravando|processando|pendente|pronta, motivo,
     partes: [{ n, ini, dur, st: gravando|pend|ok|erro|perdida, chars }], tipo: ''|reuniao|feedback, titulo, pessoa, notas,
     resumo, combinados: [], ref: { kind: ev|fb, id }, audio: bool, recuperada, dev }]
   A lista vai para todos os aparelhos da conta, mas o áudio não. Só o aparelho que tem o áudio (dev = Fire.dev, ou achado
   no IndexedDB) transcreve, resume ou dá uma parte como perdida; nos outros a gravação só aparece (Gravador.deFora). */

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
  elapsed() { return this.cur ? Math.floor((Date.now() - this.cur.t0) / 1000) : 0; },
  fmt(s) { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}:${U.pad(m)}:${U.pad(s % 60)}` : `${m}:${U.pad(s % 60)}`; },
  nome(g) { return g.tipo === 'audio' ? this.nomePedido(g) : g.tipo === 'relatorio' ? `Relatório do dia ${U.fmtShort(g.date)}` : g.titulo || (g.tipo === 'feedback' ? `Feedback${g.pessoa ? ' com ' + g.pessoa : ''}` : g.tipo === 'reuniao' ? 'Reunião' : 'Gravação sem nome'); },
  nomePedido(g) {
    const nA = g.origem === 'texto' ? 0 : g.partes.filter(p => !p.texto).length, txt = g.origem === 'texto' || g.partes.some(p => p.texto);
    const base = nA > 1 ? `${nA} áudios` : nA === 1 ? 'Áudio' : 'Mensagem';
    return `${base}${nA && txt ? ' e mensagem' : ''} ${g.de ? 'de ' + g.de : (nA ? (nA > 1 ? 'recebidos' : 'recebido') : 'recebida')}`;
  },
  salvar() { Store.save(); if (typeof App !== 'undefined' && ['gravacoes', 'dashboard'].includes(App.route) && !document.querySelector('.modal-wrap input:focus, .modal-wrap textarea:focus')) App.render(); Gravador.paintBar(); },

  /* ---------- Gravar ---------- */
  async start({ tipo = '' } = {}) {
    if (this.cur) return this.tela();
    if (!this.supported()) return UI.toast('Este aparelho ou navegador não permite gravar áudio aqui.', 'error');
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { return UI.toast('Sem acesso ao microfone. Permita o microfone para o app e tente de novo.', 'error'); }
    await AudioDB.open();
    const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t)) || '';
    const g = { id: U.uid(), at: new Date().toISOString(), date: U.today(), time: U.nowTime(), dur: 0, status: 'gravando', motivo: '', partes: [], tipo, titulo: '', pessoa: '', notas: '', resumo: '', combinados: [], ref: null, audio: true, dev: Fire.dev };
    this.list().push(g);
    this.cur = { g, stream, mime, t0: Date.now(), rec: null, chain: Promise.resolve() };
    this.segmento();
    this.cur.timer = setInterval(() => { g.dur = this.elapsed(); this.paintBar(); this.paintTela(); }, 1000);
    this.acordado(true);
    Store.save(); App.render();
    this.tela();
  },
  segmento() {
    const c = this.cur, g = c.g, n = g.partes.length;
    const p = { n, ini: this.elapsed(), dur: 0, st: 'gravando', chars: 0 };
    g.partes.push(p);
    let i = 0;
    const rec = c.rec = new MediaRecorder(c.stream, { ...(c.mime ? { mimeType: c.mime } : {}), audioBitsPerSecond: 24000 });
    const t0 = Date.now();
    rec.ondataavailable = ev => {
      if (!ev.data || !ev.data.size) return;
      const piece = { g: g.id, n, i: i++, blob: ev.data, type: rec.mimeType || c.mime || 'audio/webm' };
      c.chain = c.chain.then(() => AudioDB.put('pedacos', piece)).catch(() => {});
    };
    rec.onstop = () => {
      p.dur = Math.round((Date.now() - t0) / 1000);
      const still = this.cur === c && c.running !== false;
      if (still) this.segmento();   // a próxima parte começa na hora, sem buraco
      c.chain = c.chain.then(() => this.fecharParte(g, n)).then(() => { if (!still && c.onEnd) c.onEnd(); });
    };
    rec.start(this.SLICE_MS);
    c.segTimer = setTimeout(() => { if (rec.state === 'recording') rec.stop(); }, this.SEG_MS);
  },
  /* ---------- "Áudio ou texto": um ou vários áudios e/ou um texto recebido ---------- */
  MAX_ARQ: 19 * 1024 * 1024,   // limite da IA para um arquivo de áudio enviado de uma vez
  EXT_AUDIO: ['opus', 'ogg', 'oga', 'm4a', 'mp4', 'aac', 'mp3', 'wav', 'webm', 'flac', 'amr', '3gp'],
  ext: f => ((f.name || '').split('.').pop() || '').toLowerCase(),
  ehAudio(f) { const t = (f.type || '').toLowerCase(); return t.startsWith('audio/') || this.EXT_AUDIO.includes(this.ext(f)) || t === 'application/ogg'; },
  mimeDe(file) {
    const t = (file.type || '').split(';')[0], ext = this.ext(file);
    if (t && t.startsWith('audio/') && t !== 'audio/x-m4a') return t === 'audio/opus' ? 'audio/ogg' : t;
    return ({ opus: 'audio/ogg', ogg: 'audio/ogg', oga: 'audio/ogg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', mp3: 'audio/mpeg', wav: 'audio/wav', webm: 'audio/webm', flac: 'audio/flac', amr: 'audio/amr', '3gp': 'audio/3gpp' })[ext] || (t === 'application/ogg' ? 'audio/ogg' : 'audio/ogg');
  },
  /* Tela única: adiciona áudios (vários) e/ou cola o texto; a IA analisa tudo junto */
  pedido({ arquivos = [], texto = '', de = '' } = {}) {
    const st = { arquivos: [], texto, de };
    const avisos = [];
    const add = list => {
      [...list].forEach(f => {
        if (!this.ehAudio(f)) return avisos.push(`"${f.name}" não é um áudio`);
        if (f.size > this.MAX_ARQ) return avisos.push(`"${f.name}" é grande demais (máx. ~19 MB)`);
        if (f.size < 300) return avisos.push(`"${f.name}" está vazio`);
        if (!st.arquivos.some(x => x.name === f.name && x.size === f.size)) st.arquivos.push(f);
      });
      if (avisos.length) { UI.toast(avisos.join('; ') + '.', 'warn'); avisos.length = 0; }
    };
    add(arquivos);
    const m = UI.modal({ title: 'Áudio ou texto', body: '<div class="pd"></div>',
      footer: '<span class="grow"></span><button class="btn ghost" data-no>Cancelar</button><button class="btn primary" data-go>Analisar</button>' });
    const box = m.el.querySelector('.pd');
    const ler = () => { const t = box.querySelector('[name=pdTexto]'), d = box.querySelector('[name=pdDe]'); if (t) st.texto = t.value; if (d) st.de = d.value; };
    const paint = () => {
      ler();
      const kb = n => n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
      box.innerHTML = `
        <p class="muted small">Um ou vários áudios (do WhatsApp ou de onde for) e/ou um texto: a IA junta tudo, faz o resumo e mostra o que dá para pôr na agenda.</p>
        <span class="cap-l">Áudios ${st.arquivos.length ? `(${st.arquivos.length})` : ''}</span>
        ${st.arquivos.length ? `<ul class="pd-list">${st.arquivos.map((f, i) => `<li>${U.icon('mic', 15)}<span>${U.esc(f.name)}<small>${kb(f.size)}</small></span><button type="button" class="icon-btn" data-rm="${i}" aria-label="Tirar ${U.esc(f.name)}">${U.icon('x', 15)}</button></li>`).join('')}</ul>` : ''}
        <button type="button" class="btn ghost pd-add" data-add>${U.icon('plus', 15)} ${st.arquivos.length ? 'Adicionar mais áudios' : 'Escolher áudio(s)'}</button>
        <small class="hint">Dica: no WhatsApp, selecione os áudios → Compartilhar → FlowFire (no app instalado). Ou salve e escolha aqui.</small>
        <label class="cap-l" for="pd-texto">Mensagem escrita (opcional)</label>
        <textarea id="pd-texto" name="pdTexto" class="cap-in" rows="4" placeholder="Cole aqui o texto que você recebeu">${U.esc(st.texto)}</textarea>
        <button type="button" class="btn sm ghost pd-colar" data-colar>${U.icon('download', 14)} Colar do celular</button>
        <label class="cap-l" for="pd-de">De quem é? (opcional)</label>
        <input id="pd-de" name="pdDe" class="cap-in" value="${U.esc(st.de)}" placeholder="Ex.: meu chefe, Carlos, cliente X" list="pd-dl" autocomplete="off"><datalist id="pd-dl">${D.techNames().map(n => `<option value="${U.esc(n)}">`).join('')}</datalist>
        <div class="form-error" hidden></div>`;
    };
    paint();
    m.el.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.rm !== undefined) { ler(); st.arquivos.splice(+b.dataset.rm, 1); paint(); return; }
      if (b.hasAttribute('data-add')) {
        ler();
        const inp = document.createElement('input');
        inp.type = 'file'; inp.multiple = true; inp.style.display = 'none';   // sem "accept": o Android abre o gerenciador de arquivos (não só câmera/gravador)
        document.body.appendChild(inp);
        inp.addEventListener('change', () => { add(inp.files || []); inp.remove(); paint(); });
        inp.click(); return;
      }
      if (b.hasAttribute('data-colar')) {
        try { const t = await navigator.clipboard.readText(); if (t) { box.querySelector('[name=pdTexto]').value = t; } else UI.toast('A área de transferência está vazia.', 'warn'); }
        catch (err) { UI.toast('Não deu para colar sozinho. Segure o dedo no campo e escolha Colar.', 'warn'); }
        return;
      }
      if (b.hasAttribute('data-no')) { m.close(); return; }
      if (b.hasAttribute('data-go')) {
        ler();
        const texto = st.texto.trim();
        if (!st.arquivos.length && texto.length < 3) { const er = box.querySelector('.form-error'); er.textContent = 'Escolha pelo menos um áudio ou cole a mensagem.'; er.hidden = false; return; }
        b.disabled = true;
        try { await Gravador.importarPedido({ arquivos: st.arquivos, texto, de: st.de }); m.close(); }
        catch (err) { b.disabled = false; UI.toast('Não foi possível guardar: ' + err.message, 'error'); }
      }
    });
    return m;
  },
  async importarPedido({ arquivos = [], texto = '', de = '' } = {}) {
    await AudioDB.open();
    const t = String(texto || '').trim().slice(0, 60000);
    const g = { id: U.uid(), at: new Date().toISOString(), date: U.today(), time: U.nowTime(), dur: 0, status: 'processando', motivo: '', tipo: 'audio',
      origem: arquivos.length ? (t ? 'misto' : 'audio') : 'texto', de: String(de || '').trim(), notas: '', titulo: '', pessoa: '', resumo: '', combinados: [], ref: null, audio: arquivos.length > 0, dev: Fire.dev, partes: [] };
    for (const [i, f] of arquivos.entries()) {
      g.partes.push({ n: i, ini: 0, dur: 0, st: 'pend', chars: 0, bytes: f.size, rotulo: arquivos.length > 1 ? `Áudio ${i + 1}` : 'Áudio', arquivo: f.name });
      await AudioDB.put('partes', { g: g.id, n: i, blob: f, mime: this.mimeDe(f) });
    }
    if (t) {
      const n = g.partes.length;
      g.partes.push({ n, ini: 0, dur: 0, st: 'ok', chars: t.length, rotulo: 'Mensagem escrita', texto: true });
      await AudioDB.put('textos', { g: g.id, n, text: t });
    }
    this.list().push(g);
    this.salvar();
    // duração de cada áudio (só para mostrar)
    arquivos.forEach((f, i) => {
      try {
        const a = new Audio(), u = URL.createObjectURL(f);
        a.preload = 'metadata';
        a.onloadedmetadata = () => { if (isFinite(a.duration)) { g.partes[i].dur = Math.round(a.duration); g.dur = g.partes.reduce((x, p) => x + (p.dur || 0), 0); this.salvar(); } URL.revokeObjectURL(u); };
        a.onerror = () => URL.revokeObjectURL(u); a.src = u;
      } catch (e) { /* sem duração */ }
    });
    UI.toast(arquivos.length ? `${U.plural(arquivos.length, 'áudio guardado', 'áudios guardados')}. Transcrevendo…` : 'Mensagem guardada. Analisando…', 'ok', { label: 'Abrir', onClick: () => Actions.gvOpen({ id: g.id }) });
    this.processar();
    return g;
  },
  /* Chegou pelo "Compartilhar" do Android (WhatsApp → FlowFire): abre a tela "Áudio ou texto" já com os áudios/texto */
  compartilhado(d) {
    if (!d || (d.id && d.id === this.ultimoCompart)) return;
    this.ultimoCompart = d.id;
    const arquivos = [], ruins = [];
    (d.arquivos || []).forEach(a => {
      if (a.erro || !a.dados) return ruins.push(a.nome || 'arquivo');
      const bin = atob(a.dados), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      arquivos.push(new File([bytes], a.nome || 'audio.opus', { type: a.tipo || '' }));
    });
    if (ruins.length) UI.toast(`Não deu para ler: ${ruins.join(', ')}.`, 'warn');
    const texto = [d.assunto, d.texto].filter(Boolean).join('\n').trim();
    if (!arquivos.length && !texto) return;
    if (App.route !== 'gravacoes') { App.ui.gvId = null; location.hash = '#gravacoes'; }
    setTimeout(() => this.pedido({ arquivos, texto }), 250);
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
  stop() {
    const c = this.cur; if (!c) return Promise.resolve();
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
  /* Tela acesa durante a gravação */
  async acordado(on) {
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
    await this.reaver();
    const soltas = this.list().filter(g => g.status === 'gravando' && (!this.cur || this.cur.g !== g) && !this.deFora(g));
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
        if (!g || !['gravando', 'processando', 'pendente'].includes(g.status) || this.deFora(g)) continue;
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
      if (!IA.ready()) { this.espera(g, 'Falta a chave da IA (Configurações → Outros ajustes → IA). O áudio está guardado.'); return false; }
      const a = await AudioDB.get('partes', [g.id, p.n]);
      if (!a || !a.blob) { p.st = 'perdida'; continue; }
      try {
        const b64 = await Native.blobToBase64(a.blob);
        const text = await IA.transcribe({ mime: a.mime || 'audio/webm', b64 }, { timeout: 240000 });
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
    if (!tx.trim()) { g.status = 'pronta'; g.vazia = true; g.resumo = ''; g.combinados = []; this.vincular(g, ''); this.salvar(); return; }
    if (!navigator.onLine) return this.espera(g, 'Sem internet para fazer o resumo. Ele sai sozinho quando a conexão voltar.');
    try {
      if (g.tipo === 'audio') {
        const nA = g.origem === 'texto' ? 0 : g.partes.filter(p => !p.texto).length, temTxt = g.origem === 'texto' || g.partes.some(p => p.texto);
        const fontes = [nA ? (nA > 1 ? `${nA} ÁUDIOS RECEBIDOS (transcritos)` : 'um ÁUDIO RECEBIDO (transcrito)') : '', temTxt ? 'uma MENSAGEM ESCRITA RECEBIDA' : ''].filter(Boolean).join(' e ');
        const r = await IA.recado({ date: g.date, transcript: tx, de: g.de || '', notes: g.notas || '', equipe: D.techNames(), fontes });
        g.resumo = r.resumo; g.combinados = [];
        const feitos = (g.itens || []).filter(i => i.aplicado);
        r.itens.forEach(i => { i.sel = i.situacao !== 'feito'; });
        g.itens = [...feitos, ...r.itens.filter(i => !feitos.some(f => f.titulo.toLowerCase() === i.titulo.toLowerCase()))];
      } else if (g.tipo === 'relatorio') {
        const r = await IA.relatorio({ date: g.date, transcript: tx, notes: g.notas || '', contexto: this.contextoDia(g.date), equipe: D.techNames() });
        g.resumo = r.relatorio; g.combinados = [];
        const feitos = (g.itens || []).filter(i => i.aplicado);
        r.itens.forEach(i => { i.sel = !(i.situacao === 'feito' && i.tipo !== 'imprevisto'); });
        g.itens = [...feitos, ...r.itens.filter(i => !feitos.some(f => f.titulo.toLowerCase() === i.titulo.toLowerCase()))];
      } else if (g.tipo === 'feedback' && g.pessoa) {
        const r = await IA.feedback({ nome: g.pessoa, date: g.date, notes: g.notas || '', transcript: tx });
        g.resumo = r.resumo; g.combinados = r.acordos;
      } else {
        const r = await IA.ata({ title: this.nome(g), date: g.date, time: g.time, pautas: [] }, { transcript: tx, notes: g.notas || '' });
        g.resumo = r.ata; g.combinados = r.combinados;
      }
      g.status = 'pronta'; g.motivo = ''; g.resumidaEm = new Date().toISOString();
      this.vincular(g, tx);
      this.salvar();
      UI.toast(g.tipo === 'audio' ? `${this.nome(g)}: ${(g.itens || []).length ? U.plural(g.itens.length, 'item identificado', 'itens identificados') : 'analisado'}.` : g.tipo === 'relatorio' ? `Relatório pronto${(g.itens || []).length ? `: ${U.plural(g.itens.length, 'item identificado', 'itens identificados')}` : ''}.` : `Resumo pronto: ${this.nome(g)}.`, 'ok', { label: 'Abrir', onClick: () => Actions.gvOpen({ id: g.id }) });
    } catch (e) { this.espera(g, 'Resumo: ' + e.message); }
  },
  /* Cria/atualiza a reunião ou o feedback ligado à gravação (aparecem no calendário e no resto do app) */
  vincular(g, tx) {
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
  /* Põe no app os itens marcados do relatório */
  aplicar(g) {
    const t = U.today(), now = new Date().toISOString();
    let n = 0;
    (g.itens || []).filter(i => i.sel && !i.aplicado).forEach(i => {
      const feito = i.situacao === 'feito';
      const d = i.data || (feito ? g.date : D.nextWorkday(g.date));
      const nota = `Do relatório do dia ${U.fmtShort(g.date)}.`;
      let kind = i.tipo, id = U.uid();
      if (kind === 'agenda') kind = 'tarefa';   // "Na agenda" e Tarefa viraram uma coisa só: tarefa com dia, horário e duração
      if (kind === 'tarefa') S.tasks.push({ id, title: i.titulo, description: nota, category: 'administrativo', priority: 'media', status: feito ? 'concluida' : 'pendente', responsible: i.responsavel || '', createdAt: now, completedAt: feito ? now : null, startDate: t, dueDate: d, dueTime: i.hora || '', dur: i.hora ? i.duracao || 0 : 0, notes: '' });
      else if (kind === 'imprevisto') S.occurrences.push({ id, createdAt: now, scheduled: null, title: i.titulo, description: nota, priority: 'alta', status: feito ? 'concluida' : 'pendente', ...(feito ? { resolvedAt: now } : {}), date: feito ? (i.data || g.date) : g.date, time: i.hora || '', dueDate: feito ? '' : (i.data || ''), dueTime: '', responsible: i.responsavel || '', notes: '' });
      else if (kind === 'compromisso') S.events.push({ id, title: i.titulo, date: d, time: i.hora || '', pautas: [], notes: nota, ...(i.responsavel ? { participantes: i.responsavel } : {}) });
      i.aplicado = { kind, id, date: d }; n++;
    });
    return n;
  },
  ITEM_TIPOS: { tarefa: 'Tarefa', imprevisto: 'Imprevisto', compromisso: 'Compromisso' },
  quando(i, g) {
    const d = i.data || (i.situacao === 'feito' ? g.date : D.nextWorkday(g.date));
    const dia = !d ? '' : d === g.date ? 'hoje' : d === U.addDays(g.date, 1) ? 'amanhã' : `${U.WD_SHORT[U.weekday(d)]} ${U.fmtShort(d)}`;
    return [dia, i.hora].filter(Boolean).join(' ');
  },

  /* ---------- Telas ---------- */
  barHtml() {
    if (!this.cur) return '';
    return `<button class="gv-bar" data-act="gvTela"><span class="gv-dot"></span><strong>Gravando</strong><span class="gv-bar-t">${this.fmt(this.elapsed())}</span><span class="grow"></span><small>Toque para abrir</small></button>`;
  },
  paintBar() {
    if (!this.cur) return document.querySelectorAll('.gv-bar').forEach(b => b.remove());   // encerrou: some sem esperar a troca de tela
    const b = document.querySelector('.gv-bar-t'); if (b) b.textContent = this.fmt(this.elapsed());
  },
  tela() {
    if (this.telaM) return;
    const m = this.telaM = UI.modal({ title: ({ relatorio: 'Gravando o relatório do dia', reuniao: 'Gravando a reunião', feedback: 'Gravando o feedback' })[this.cur && this.cur.g.tipo] || 'Gravando', body: '<div class="gv-tela"></div>', onClose: () => { this.telaM = null; } });
    m.setFooter('');
    m.el.classList.add('gv-modal');
    this.paintTela(true);
    m.el.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-stop')) {
        b.disabled = true; b.textContent = 'Encerrando…';
        const g = await this.stop();
        m.close();
        if (g.tipo === 'relatorio') UI.toast('Relatório gravado. Ele fica pronto em instantes, em Gravações.', 'ok', { label: 'Abrir', onClick: () => Actions.gvOpen({ id: g.id }) });
        else setTimeout(() => this.descrever(g, true), 150);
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
      <div class="gv-big"><span class="gv-dot lg"></span><span class="gv-clock">${this.fmt(s)}</span></div>
      <p class="gv-st">${this.stHtml(g, feitas, salvas, nextIn)}</p>
      ${g.tipo === 'relatorio' ? `<div class="gv-guia">${U.icon('spark', 15)}<span>Conte, do seu jeito: <strong>o que você fez hoje</strong>, os <strong>imprevistos</strong>, o que <strong>ficou pendente</strong> e o que vai fazer <strong>amanhã</strong> (com horário, se tiver). O app escreve o relatório e separa o que é tarefa, imprevisto, compromisso ou agenda.</span></div>` : ''}
      <p class="muted small gv-tip">${U.icon('info', 13)} Pode deixar o celular na mesa com a tela acesa. O áudio é salvo no aparelho a cada 5 segundos: se o app fechar, nada se perde.${AudioDB.persistente() ? '' : ' <strong>Atenção: este navegador não deixa guardar o áudio; não feche o app.</strong>'}</p>
      <button class="btn danger gv-stop" data-stop>${U.icon('stop', 18)} Encerrar gravação</button>
      <button class="btn ghost" data-min>Continuar gravando e usar o app</button>`;
  },
  stHtml(g, feitas, salvas, nextIn) {
    const n = g.partes.length;
    return `Parte ${n}${n > 1 ? ` · ${salvas} salva${salvas > 1 ? 's' : ''}${feitas ? `, ${feitas} transcrita${feitas > 1 ? 's' : ''}` : ''}` : ''} · próxima parte em ${this.fmt(nextIn)}${g.motivo ? `<br><span class="c-yellow small">${U.esc(g.motivo)}</span>` : ''}`;
  },
  refazendo(g) { return this.deFora(g) ? 'Salvo. O resumo é refeito no aparelho que tem o áudio, quando o FlowFire abrir nele.' : 'Refazendo o resumo…'; },
  /* Descrever (agora ou depois): tipo, nome, pessoa e anotações */
  descrever(g, fresh) {
    if (!g) return;
    if (g.tipo === 'audio') return UI.form({
      title: 'Áudio recebido', submitLabel: 'Salvar',
      fields: [{ name: 'de', label: 'De quem é o áudio?', value: g.de, list: D.techNames(), placeholder: 'Ex.: meu chefe' }, { name: 'notas', label: 'Anotações', type: 'textarea', rows: 2, value: g.notas }],
      onSubmit(v) { g = Gravador.find(g.id) || g; const mudou = v.de !== (g.de || '') || v.notas !== (g.notas || ''); Object.assign(g, { de: v.de, notas: v.notas }); if (mudou && g.status === 'pronta') { g.status = 'processando'; Gravador.salvar(); Gravador.processar(); UI.toast(Gravador.refazendo(g)); } else { Gravador.salvar(); UI.toast('Salvo.'); } },
    });
    UI.form({
      title: fresh ? (g.tipo === 'feedback' ? 'Gravação salva. Com quem foi?' : g.tipo === 'reuniao' ? 'Gravação salva. Qual foi o assunto?' : 'Gravação salva. O que foi?') : 'Descrever gravação',
      submitLabel: 'Salvar',
      fields: [
        ...(fresh ? [{ type: 'html', html: `<p class="muted small">${this.fmt(g.dur)} gravados. A transcrição e o resumo saem sozinhos${IA.ready() ? '' : ' assim que você cadastrar a chave da IA'}. Se preferir, descreva depois.</p>` }] : []),
        { name: 'tipo', label: 'Tipo', type: 'radio', value: g.tipo || 'reuniao', options: [['reuniao', 'Reunião'], ['feedback', 'Feedback com alguém da equipe'], ['relatorio', 'Relatório do dia (o que fiz e o que vem)']] },
        { name: 'pessoa', label: 'Com quem?', value: g.pessoa, list: D.techNames(), placeholder: 'Nome do colaborador', showIf: 'tipo=feedback' },
        { name: 'titulo', label: 'Assunto (opcional)', value: g.titulo, placeholder: 'Ex.: Alinhamento da equipe', showIf: 'tipo=reuniao' },
        { name: 'notas', label: 'Anotações (opcional)', type: 'textarea', rows: 2, value: g.notas, placeholder: 'Algo que a gravação não pegou' },
      ],
      validate: v => v.tipo === 'feedback' && !v.pessoa ? 'Diga com quem foi o feedback.' : null,
      extra: fresh ? [{ label: 'Descrever depois', cls: 'ghost', onClick: (_, m) => { m.close(); UI.toast('Gravação salva. Descreva quando quiser em Gravações.'); } }] : [],
      onSubmit(v) {
        g = Gravador.find(g.id) || g;   // os dados podem ter sido trocados com o formulário aberto
        const mudou = v.tipo !== g.tipo || (v.tipo === 'feedback' && v.pessoa !== g.pessoa);
        Object.assign(g, { tipo: v.tipo, pessoa: v.tipo === 'feedback' ? v.pessoa : '', titulo: v.tipo === 'reuniao' ? v.titulo : '', notas: v.notas });
        if (g.status === 'pronta' && mudou) { g.status = 'processando'; Gravador.salvar(); Gravador.processar(); UI.toast(Gravador.refazendo(g)); }
        else { if (g.status === 'pronta') Gravador.vincular(g, ''); Gravador.salvar(); UI.toast('Descrição salva.'); }
      },
    });
  },
  async apagarAudio(g) {
    await AudioDB.del('partes', [g.id]); await AudioDB.del('pedacos', [g.id]);
    g.audio = false; this.salvar();
  },
  async excluir(g) {
    await AudioDB.del('partes', [g.id]); await AudioDB.del('pedacos', [g.id]); await AudioDB.del('textos', [g.id]);
    S.gravacoes = this.list().filter(x => x !== g);
    this.salvar();
  },
  init() {
    window.addEventListener('online', () => this.processar());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { this.processar(); if (this.cur) this.acordado(true); } });   // o navegador solta a "tela acesa" ao sair do app: pede de novo ao voltar
    // Tenta de novo: a cada 10 s quando estava sem internet e ela voltou; a cada minuto nos outros casos
    let n = 0;
    setInterval(() => {
      n++;
      const falta = this.list().filter(g => !this.deFora(g) && (['processando', 'pendente'].includes(g.status) || g.partes.some(p => ['pend', 'erro'].includes(p.st))));
      if (!falta.length || !navigator.onLine) return;
      if (n % 6 === 0 || falta.some(g => /internet/i.test(g.motivo || ''))) this.processar();
    }, 10000);
    window.addEventListener('beforeunload', e => { if (this.cur) { e.preventDefault(); e.returnValue = ''; } });
    this.recuperar().then(() => this.processar());
    this.ouvirCompartilhar();
  },
};

/* Tela "Gravações": lista e detalhe */
Views.gravacoes = {
  title: 'Gravações', icon: 'mic', nav: 'Gravações',
  render() {
    const g = App.ui.gvId && Gravador.find(App.ui.gvId);
    if (g) return this.detalhe(g);
    App.ui.gvId = null;
    const all = [...Gravador.list()].sort((a, b) => b.at.localeCompare(a.at));
    const pend = all.filter(x => x.status === 'pendente' && !Gravador.deFora(x)), fora = all.filter(x => ['pendente', 'processando'].includes(x.status) && Gravador.deFora(x));
    const semDesc = all.filter(x => !x.tipo && x.status !== 'gravando');
    const card = x => `<button class="card gv-card" data-act="gvOpen" data-id="${x.id}">
      <span class="gv-ic ${x.status === 'gravando' ? 'rec' : ''}">${U.icon(x.tipo === 'feedback' || x.origem === 'texto' ? 'chat' : x.tipo === 'relatorio' ? 'list' : x.tipo === 'audio' ? 'upload' : 'mic', 17)}</span>
      <span class="gv-main"><strong>${U.esc(Gravador.nome(x))}</strong><small>${U.fmtShort(x.date)} ${x.time} · ${x.origem === 'texto' ? 'texto' : Gravador.fmt(x.dur)}</small>${Views.gravacoes.chip(x)}</span>${U.icon('right', 16)}</button>`;
    return `
      ${Gravador.supported() ? '' : `<div class="alert a-yellow">${U.icon('info')} <span>Gravar não funciona aqui. Use o app ou o site num navegador comum.</span></div>`}
      ${!IA.ready() && IA.supported() ? `<div class="alert a-yellow">${U.icon('spark')} <span>Para transcrever e resumir, cadastre a chave da IA. As gravações ficam guardadas até lá.</span> <a class="link" href="#config" data-act="cfgJump" data-id="ia">Configurar</a></div>` : ''}
      ${pend.length ? `<div class="alert a-yellow">${U.icon('clock')} <span>${U.plural(pend.length, 'gravação esperando', 'gravações esperando')} para transcrever: ${U.esc(pend[0].motivo || '')}</span> <button class="link" data-act="gvRetry">Tentar agora</button></div>` : ''}
      ${fora.length ? `<div class="alert a-yellow">${U.icon('clock')} <span>${U.plural(fora.length, 'gravação espera', 'gravações esperam')} em outro aparelho, onde está o áudio. Abra o FlowFire nele para transcrever.</span></div>` : ''}
      <button class="gv-rec-big ${Gravador.recording() ? 'on' : ''}" data-act="${Gravador.recording() ? 'gvTela' : 'gvRec'}">
        <span class="gv-rec-ic">${U.icon(Gravador.recording() ? 'stop' : 'mic', 26)}</span>
        <span><strong>${Gravador.recording() ? 'Gravando… toque para abrir' : 'Gravar reunião ou feedback'}</strong><small>${Gravador.recording() ? 'A gravação continua enquanto você usa o app' : 'Escolha o tipo e fale. Você descreve depois.'}</small></span>
      </button>
      ${Gravador.recording() ? '' : `<button class="gv-rel-btn" data-act="gvRec" data-tipo="relatorio">${U.icon('spark', 20)}<span><strong>Gravar o relatório do dia</strong><small>Fale o que fez hoje e o que vem amanhã: o app escreve o relatório e anota na agenda.</small></span>${U.icon('right', 16)}</button>`}
      ${`<button class="gv-rel-btn gv-arq-btn" data-act="gvArq">${U.icon('upload', 20)}<span><strong>Áudio ou texto</strong><small>Envie áudios (do WhatsApp ou outros) e/ou um texto: a IA resume e anota na agenda.</small></span>${U.icon('right', 16)}</button>`}
      ${semDesc.length ? `<p class="muted small">${U.plural(semDesc.length, 'gravação sem descrição', 'gravações sem descrição')}. Toque para dizer se foi reunião, feedback ou relatório.</p>` : ''}
      ${all.length ? `<div class="gv-list">${all.map(card).join('')}</div>` : '<div class="vazio-menor">' + H.vazio('Nenhuma gravação.', 'É só apertar e falar.', 'Grave uma reunião, um feedback ou o relatório do dia. A IA escreve o resumo e anota o que for combinado.', [['mic', 'Toque em <strong>Gravar reunião ou feedback</strong>, aqui em cima'], ['upload', 'Ou envie um áudio do WhatsApp']]) + '</div>'}`;
  },
  chip(x) {
    const ok = x.partes.filter(p => p.st === 'ok').length, tot = x.partes.length;
    if (x.status === 'gravando') return '<span class="badge b-red">● Gravando</span>';
    if (x.status === 'pronta') {
      if (x.vazia) return '<span class="badge">Sem fala reconhecida</span>';
      if (x.tipo === 'relatorio' || x.tipo === 'audio') { const f = (x.itens || []).filter(i => !i.aplicado && i.sel).length; return `<span class="badge b-green">${x.tipo === 'audio' ? (x.origem === 'texto' ? 'Analisada' : 'Transcrito') : 'Relatório pronto'}${f ? ` · ${f} para anotar` : ''}</span>`; }
      return `<span class="badge b-green">Resumo pronto${x.tipo ? '' : ' · descrever'}</span>`;
    }
    if (x.status === 'pendente') return `<span class="badge b-yellow">Esperando · ${ok} de ${tot} partes</span>`;
    return `<span class="badge b-blue">${ok < tot ? `Transcrevendo ${ok} de ${tot}` : 'Fazendo o resumo'}</span>`;
  },
  detalhe(g) {
    const done = g.status === 'pronta', fora = Gravador.deFora(g);
    const comb = g.combinados || [];
    const ok = g.partes.filter(p => p.st === 'ok').length;
    return `
      <div class="ps-head"><button class="icon-btn" data-act="gvBack" aria-label="Voltar">${U.icon('left', 18)}</button>
        <div class="grow"><h2>${U.esc(Gravador.nome(g))}</h2><small class="muted">${U.fmtDate(g.date)} às ${g.time} · ${g.origem === 'texto' ? 'mensagem escrita' : Gravador.fmt(g.dur)}${g.recuperada ? ' · recuperada' : ''}</small></div></div>
      <div class="gv-acts">
        ${g.status === 'gravando' ? fora ? '' : `<button class="btn primary" data-act="gvTela">${U.icon('mic', 15)} Abrir gravação</button>` : `<button class="btn ${g.tipo ? 'ghost' : 'primary'}" data-act="gvDesc" data-id="${g.id}">${U.icon('edit', 15)} ${g.tipo ? 'Editar descrição' : 'Descrever'}</button>`}
        ${done && g.resumo && g.tipo !== 'relatorio' && g.tipo !== 'audio' ? `<button class="btn ghost" data-act="gvCopy" data-id="${g.id}">${U.icon('download', 15)} Copiar resumo</button>` : ''}
      </div>
      <div class="card gv-status">${Views.gravacoes.chip(g)}
        <p class="small">${done ? 'Transcrição e resumo prontos.' : g.status === 'gravando' ? (fora ? 'Gravando em outro aparelho.' : 'Gravando agora.') : `Transcrição: ${ok} de ${g.partes.length} partes${ok === g.partes.length && !fora ? ', fazendo o resumo' : ''}.`}${fora ? (done || g.status === 'gravando' ? '' : '<br><span class="c-yellow">O áudio está em outro aparelho. Abra o FlowFire nele para terminar; o resumo aparece aqui depois.</span>') : g.motivo && g.status === 'pendente' ? `<br><span class="c-yellow">${U.esc(g.motivo)}</span>` : ''}</p>
        ${g.status === 'pendente' && !fora ? `<button class="btn sm" data-act="gvRetry">Tentar agora</button>` : ''}
        ${done && g.tipo && !fora ? `<button class="link" data-act="gvRedo" data-id="${g.id}">Refazer resumo</button>` : ''}
      </div>
      ${g.tipo === 'relatorio' || g.tipo === 'audio' ? this.relatorioHtml(g) : g.resumo ? `<div class="card"><div class="card-h"><h3>${U.icon('spark')} Resumo</h3></div><div class="ata pre">${U.esc(g.resumo)}</div></div>` : ''}
      ${comb.length && g.tipo !== 'relatorio' ? `<div class="card"><div class="card-h"><h3>${U.icon('tasks')} ${g.tipo === 'feedback' ? 'Acordos' : 'Combinados'}</h3></div>
        <ul class="gv-comb">${comb.map(c => `<li>${U.esc(c)}</li>`).join('')}</ul>
        ${g.tarefas ? `<p class="muted small">${U.plural(g.tarefas, 'tarefa criada', 'tarefas criadas')}.</p>` : `<button class="btn sm" data-act="gvTasks" data-id="${g.id}">${U.icon('plus', 14)} Virar tarefas</button>`}</div>` : ''}
      <details class="card gv-tx" data-gv-tx="${g.id}"><summary>${U.icon('list', 16)} ${g.origem === 'texto' ? 'Mensagem recebida' : g.origem === 'misto' ? 'Transcrição e mensagem' : 'Transcrição completa'}</summary><div class="gv-tx-body muted small">Carregando…</div></details>
      ${g.origem === 'texto' ? '' : `<div class="card"><div class="card-h"><h3>${U.icon('mic')} Áudio</h3></div>
        ${g.audio && fora ? '<p class="muted small">O áudio está em outro aparelho, onde a gravação foi feita.</p>' : g.audio ? `<div class="gv-audio" data-gv-audio="${g.id}"><p class="muted small">Carregando…</p></div>
          ${g.status === 'pronta' ? `<button class="btn sm ghost danger-text" data-act="gvDelAudio" data-id="${g.id}">${U.icon('trash', 14)} Apagar o áudio (fica a transcrição)</button>` : ''}`
          : '<p class="muted small">O áudio foi apagado. A transcrição e o resumo continuam aqui.</p>'}
      </div>`}
      <div class="row-actions"><button class="btn ghost danger-text" data-act="gvDel" data-id="${g.id}">${U.icon('trash', 15)} Excluir gravação</button></div>`;
  },
  /* Relatório do dia: texto pronto para enviar + itens identificados para pôr no app */
  relatorioHtml(g) {
    if (!g.resumo) return '';
    const itens = g.itens || [];
    const pend = itens.filter(i => i.sel && !i.aplicado).length;
    const row = i => {
      const quando = Gravador.quando(i, g);
      if (i.aplicado) return `<li class="rl-it done"><span class="rl-ok">${U.icon('check', 15)}</span><span class="rl-main"><strong>${U.esc(i.titulo)}</strong><small>${Gravador.ITEM_TIPOS[i.aplicado.kind] || 'Agenda'}${quando ? ' · ' + quando : ''} · anotado</small></span></li>`;
      return `<li class="rl-it ${i.sel ? '' : 'off'}"><label class="rl-ck"><input type="checkbox" ${i.sel ? 'checked' : ''} data-change="gvItSel" data-id="${g.id}" data-it="${i.id}" aria-label="Anotar ${U.esc(i.titulo)}"></label>
        <span class="rl-main"><strong>${U.esc(i.titulo)}</strong><small>${i.situacao === 'feito' ? 'feito hoje' : i.situacao === 'pendente' ? 'ficou pendente' : 'planejado'}${quando ? ' · ' + quando : ''}${i.responsavel ? ' · ' + U.esc(i.responsavel) : i.situacao !== 'feito' ? ' · com você' : ''}</small></span>
        <select class="rl-tipo" data-change="gvItTipo" data-id="${g.id}" data-it="${i.id}" aria-label="Tipo">${Object.entries(Gravador.ITEM_TIPOS).map(([v, l]) => `<option value="${v}" ${(i.tipo === 'agenda' ? 'tarefa' : i.tipo) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></li>`;
    };
    const aud = g.tipo === 'audio';
    return `<div class="card"><div class="card-h"><h3>${U.icon(aud ? 'upload' : 'list')} ${aud ? 'Resumo' : 'Relatório do dia'}</h3></div>
        <div class="ata pre">${U.esc(g.resumo)}</div>
        <div class="gv-acts">${`<a class="btn primary" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(g.resumo)}">${U.icon('chat', 15)} Enviar pelo WhatsApp</a>`}<button class="btn ghost" data-act="gvCopy" data-id="${g.id}">${U.icon('download', 15)} Copiar</button></div>
      </div>
      <div class="card"><div class="card-h"><h3>${U.icon('calendar')} O que o app identificou</h3></div>
        ${itens.length ? `<p class="muted small">${aud ? 'Confira o tipo de cada item e desmarque o que não quer anotar.' : 'Confira o tipo de cada item e desmarque o que não quer anotar. O que já foi feito hoje fica só no relatório, a não ser que você marque.'}</p>
          <ul class="rl-list">${itens.map(row).join('')}</ul>
          ${pend ? `<button class="btn primary rl-go" data-act="gvItApply" data-id="${g.id}">${U.icon('plus', 15)} Anotar no app (${pend})</button>` : itens.every(i => i.aplicado || !i.sel) ? '<p class="muted small">Tudo o que estava marcado já foi anotado.</p>' : ''}`
        : `<p class="muted small">Nenhuma tarefa, imprevisto ou compromisso citado no ${aud ? 'áudio' : 'relato'}.</p>`}
      </div>`;
  },
  mount(root) {
    const g = App.ui.gvId && Gravador.find(App.ui.gvId); if (!g) return;
    const tx = root.querySelector('.gv-tx-body');
    if (tx) Gravador.transcricao(g).then(t => { tx.textContent = t || (Gravador.deFora(g) ? 'A transcrição completa fica no aparelho que tem o áudio.' : 'Ainda sem transcrição.'); tx.classList.toggle('pre', !!t); });
    const box = root.querySelector('[data-gv-audio]');
    if (box) Promise.all(g.partes.map(p => AudioDB.get('partes', [g.id, p.n]))).then(list => {
      (Views.gravacoes.urls || []).forEach(u => URL.revokeObjectURL(u));
      Views.gravacoes.urls = [];
      const rows = list.map((a, i) => { if (!a || !a.blob) return ''; const u = URL.createObjectURL(a.blob); Views.gravacoes.urls.push(u); const p = g.partes[i];
        return `<div class="gv-part"><span class="small">Parte ${p.n + 1} · ${Gravador.fmt(p.ini)}${p.st === 'ok' ? ' ✓' : ''}</span><audio controls preload="none" src="${u}"></audio><button class="icon-btn" data-act="gvDown" data-id="${g.id}" data-n="${p.n}" aria-label="Baixar parte ${p.n + 1}">${U.icon('download', 15)}</button></div>`; }).join('');
      box.innerHTML = rows || '<p class="muted small">O áudio ainda está sendo salvo.</p>';
    });
  },
};

Object.assign(Actions, {
  /* Gravar: primeiro escolhe o tipo (reunião, feedback ou relatório do dia); os detalhes ficam para o fim */
  gvRec({ tipo } = {}) {
    if (tipo || Gravador.recording()) return Gravador.start({ tipo: tipo || '' });
    UI.sheet('O que você vai gravar?', [
      { label: 'Reunião', hint: 'Gera a ata e os combinados', icon: 'users', onClick: () => Gravador.start({ tipo: 'reuniao' }) },
      { label: 'Feedback', hint: 'Conversa individual com alguém da equipe', icon: 'chat', onClick: () => Gravador.start({ tipo: 'feedback' }) },
      { label: 'Relatório do dia', hint: 'O que você fez hoje e o que vem amanhã', icon: 'list', onClick: () => Gravador.start({ tipo: 'relatorio' }) },
      { sep: true },
      { label: 'Áudio ou texto', hint: 'Envie áudios (do WhatsApp ou outros) e/ou um texto: a IA resume e anota na agenda', icon: 'upload', onClick: () => Gravador.pedido() },
    ]);
  },
  gvArq() { Gravador.pedido(); },
  gvItSel({ id, it }, el) { const i = ((Gravador.find(id) || {}).itens || []).find(x => x.id === it); if (i) { i.sel = el.checked; commit(); } },
  gvItTipo({ id, it }, el) { const i = ((Gravador.find(id) || {}).itens || []).find(x => x.id === it); if (i) { i.tipo = el.value; commit(); } },
  gvItApply({ id }) {
    const g = Gravador.find(id); if (!g) return;
    const n = Gravador.aplicar(g); commit();
    UI.toast(`${U.plural(n, 'item anotado', 'itens anotados')} no app.`, 'ok', { label: 'Ver agenda', onClick: () => { App.ui.agendaDate = D.nextWorkday(g.date); App.go('agenda'); } });
  },
  gvTela() { Gravador.tela(); },
  gvOpen({ id }) { App.ui.gvId = id; if (App.route !== 'gravacoes') App.go('gravacoes'); else { App.render(); window.scrollTo(0, 0); } },
  gvBack() { App.ui.gvId = null; App.render(); },
  gvDesc({ id }) { Gravador.descrever(Gravador.find(id)); },
  gvRetry() { Gravador.list().filter(g => !Gravador.deFora(g)).forEach(g => { g.partes.forEach(p => { if (p.st === 'erro') p.st = 'pend'; }); }); Gravador.processar(); UI.toast('Tentando de novo…'); },
  gvRedo({ id }) { const g = Gravador.find(id); if (!g || Gravador.deFora(g)) return; g.status = 'processando'; Gravador.salvar(); Gravador.processar(); UI.toast('Refazendo o resumo…'); },
  async gvCopy({ id }) { const g = Gravador.find(id); try { await navigator.clipboard.writeText(g.resumo); UI.toast('Resumo copiado.'); } catch (e) { UI.toast('Não foi possível copiar.', 'warn'); } },
  gvTasks({ id }) {
    const g = Gravador.find(id); if (!g) return;
    (g.combinados || []).forEach(title => S.tasks.push({ id: U.uid(), title, description: `${g.tipo === 'feedback' ? 'Acordo do feedback' : 'Combinado da reunião'} "${Gravador.nome(g)}" (${U.fmtShort(g.date)}).`, category: g.tipo === 'feedback' ? 'equipe' : 'administrativo', priority: 'media', status: 'pendente', responsible: g.tipo === 'feedback' ? g.pessoa : '', createdAt: new Date().toISOString(), startDate: U.today(), dueDate: '', dueTime: '', notes: '' }));
    g.tarefas = (g.combinados || []).length; commit();
    UI.toast(`${U.plural(g.tarefas, 'tarefa criada', 'tarefas criadas')}.`, 'ok', { label: 'Ver', onClick: () => App.go('tarefas') });
  },
  async gvDown({ id, n }) { const a = await AudioDB.get('partes', [id, +n]); if (a && a.blob) U.download(`gravacao-${Gravador.find(id).date}-parte${+n + 1}.${/mp4/.test(a.mime) ? 'm4a' : /ogg/.test(a.mime) ? 'ogg' : 'webm'}`, a.blob); },
  gvDelAudio({ id }) { const g = Gravador.find(id); UI.confirm('Apagar o áudio desta gravação? A transcrição e o resumo continuam.', () => Gravador.apagarAudio(g).then(() => UI.toast('Áudio apagado.')), { danger: true, okLabel: 'Apagar áudio' }); },
  gvDel({ id }) {
    const g = Gravador.find(id);
    UI.confirm(`Excluir a gravação <strong>${U.esc(Gravador.nome(g))}</strong>, com o áudio e a transcrição?${g.ref ? '<br><small class="muted">A reunião ou o feedback com o resumo continua no calendário.</small>' : ''}`, () => Gravador.excluir(g).then(() => { App.ui.gvId = null; App.render(); UI.toast('Gravação excluída.'); }), { danger: true, okLabel: 'Excluir' });
  },
});
