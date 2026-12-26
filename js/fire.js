'use strict';
/* Conta FlowFire na nuvem (Firebase): login com Google e sincronização ao vivo entre aparelhos.
   - Os dados são divididos em documentos (como no Cloud): core, tarefas, … e meses (agenda, reuniões, feedbacks, indicadores).
     Cada documento guarda o JSON como texto (evita limitações de tipo do Firestore; limite de 1 MiB por documento).
   - Caminho: canais/{oficial|teste}/usuarios/{uid}/docs/{id}. As regras do Firestore só deixam cada pessoa ler e gravar os próprios.
   - Local primeiro: o app continua salvando no aparelho; as mudanças sobem em seguida e as dos outros aparelhos chegam ao vivo.
   - A biblioteca do Firebase só é baixada quando a pessoa usa a conta (o app continua leve e funcionando sem internet). */
const Fire = {
  CONFIG: {
    apiKey: 'AIzaSyCr7IwC5WiNDaWVNm1CQGViNUAZh7jVcnM',
    authDomain: 'gestao-de-rotina-514301.firebaseapp.com',
    projectId: 'gestao-de-rotina-514301',
    storageBucket: 'gestao-de-rotina-514301.firebasestorage.app',
    messagingSenderId: '108519751846',
    appId: '1:108519751846:web:3258158c1fdf04254fb467',
  },
  SDK: 'https://www.gstatic.com/firebasejs/13.3.0/',
  SCOPES: ['openid', 'email', 'profile'],
  KEY: 'flowfire-conta' + (typeof CANAL_TESTE !== 'undefined' && CANAL_TESTE ? ':teste' : ''),   // lembra que a pessoa usa a conta neste aparelho
  state: 'off',      // off | loading | on | syncing | error
  user: null, api: null, timer: null, unsub: null, msg: '',
  last: {},          // o que a nuvem tem, confirmado por ela (id → texto). Só muda depois da resposta do servidor
  voo: {},           // o que está sendo enviado agora (id → texto; null = apagando)
  ger: 0,            // muda ao sair da conta: respostas de uma conexão antiga são ignoradas
  mudancas: 0,       // conta as alterações feitas aqui (para saber se algo mudou durante um envio)
  pendente: false,   // há alteração daqui que a nuvem ainda não confirmou
  dev: (() => { try { let d = localStorage.getItem('ff-dev'); if (!d) { d = Math.random().toString(36).slice(2, 10); localStorage.setItem('ff-dev', d); } return d; } catch (e) { return 'x'; } })(),

  supported() { return !Cloud.available(); },
  canal() { return typeof CANAL_TESTE !== 'undefined' && CANAL_TESTE ? 'teste' : 'oficial'; },
  wanted() { try { return localStorage.getItem(this.KEY) === '1'; } catch (e) { return false; } },
  setWanted(v) { try { v ? localStorage.setItem(this.KEY, '1') : localStorage.removeItem(this.KEY); } catch (e) { /* sem armazenamento */ } },
  connected() { return !!this.user; },

  /* ---------- Documentos ---------- */
  split(s) {
    const parts = {
      core: { version: s.version, meta: s.meta || {}, settings: s.settings, routine: s.routine, weekly: s.weekly, monthly: s.monthly, missoes: s.missoes || [], equipes: s.equipes || [], diario: s.diario || {}, checklists: s.checklists || [] },
      tasks: { items: s.tasks || [] }, projects: { items: s.projects || [] }, occurrences: { items: s.occurrences || [] },
    };
    const mes = (pre, k, put) => { const id = pre + '-' + String(k || '0000-00').slice(0, 7); put(parts[id] = parts[id] || (pre === 'days' ? { days: {} } : { items: [] })); };
    for (const [k, blocks] of Object.entries(s.days || {})) mes('days', k, p => { p.days[k] = blocks; });
    (s.indicators || []).forEach(r => mes('ind', r.date, p => p.items.push(r)));
    (s.events || []).forEach(e => mes('ev', e.date, p => p.items.push(e)));
    (s.feedbacks || []).forEach(f => mes('fb', f.date, p => p.items.push(f)));
    (s.checks || []).forEach(c => mes('ck', c.date, p => p.items.push(c)));
    (s.gravacoes || []).forEach(g => mes('gv', g.date, p => p.items.push(g)));
    const out = {};
    for (const [id, p] of Object.entries(parts)) out[id] = JSON.stringify(p);
    return out;
  },
  join(docs) {
    const core = docs.core || {};
    const s = { version: core.version || 1, meta: core.meta || {}, settings: core.settings, routine: core.routine, weekly: core.weekly, monthly: core.monthly, missoes: core.missoes || [], equipes: core.equipes || [], diario: core.diario || {}, checklists: core.checklists || [],
      tasks: (docs.tasks || {}).items || [], projects: (docs.projects || {}).items || [], occurrences: (docs.occurrences || {}).items || [],
      days: {}, indicators: [], events: [], feedbacks: [], checks: [], gravacoes: [] };
    for (const [id, d] of Object.entries(docs)) {
      if (id.startsWith('days-')) Object.assign(s.days, d.days || {});
      else if (id.startsWith('ind-')) s.indicators.push(...(d.items || []));
      else if (id.startsWith('ev-')) s.events.push(...(d.items || []));
      else if (id.startsWith('fb-')) s.feedbacks.push(...(d.items || []));
      else if (id.startsWith('ck-')) s.checks.push(...(d.items || []));
      else if (id.startsWith('gv-')) s.gravacoes.push(...(d.items || []));
    }
    for (const k of Object.keys(s)) if (s[k] === undefined) delete s[k];
    return s;
  },
  /* Documento da nuvem que não dá para ler: para tudo e avisa, em vez de seguir como se ele tivesse sido apagado */
  conferir(raw) { for (const [id, txt] of Object.entries(raw)) { let ok = false; try { ok = !!JSON.parse(txt); } catch (e) { /* ilegível */ } if (!ok) throw new Error('nuvem-ilegivel ' + id); } },
  parse(raw) { const o = {}; for (const [id, txt] of Object.entries(raw)) { try { o[id] = JSON.parse(txt); } catch (e) { /* documento inválido */ } } return o; },

  /* ---------- Biblioteca do Firebase (carregada só quando usada) ---------- */
  async load() {
    if (this.api) return this.api;
    if (window.__fireFake) return (this.api = window.__fireFake);   // testes automáticos
    const [A, U, F] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map(f => import(this.SDK + f)));
    const app = A.initializeApp(this.CONFIG), auth = U.getAuth(app), db = F.getFirestore(app);
    const col = uid => F.collection(db, 'canais', this.canal(), 'usuarios', uid, 'docs');
    this.api = {
      onAuth: cb => U.onAuthStateChanged(auth, u => cb(u ? { uid: u.uid, email: u.email, name: u.displayName, photo: u.photoURL } : null)),
      signInPopup: async () => { await U.signInWithPopup(auth, new U.GoogleAuthProvider()); },
      signInToken: async token => { await U.signInWithCredential(auth, U.GoogleAuthProvider.credential(null, token)); },
      signOut: () => U.signOut(auth),
      // Sempre do servidor: sem internet, getDocs responderia "vazio" e o app acharia que a nuvem não tem nada
      getAll: async uid => { const snap = await F.getDocsFromServer(col(uid)); const o = {}; snap.forEach(d => { o[d.id] = d.data(); }); return o; },
      set: (uid, id, data) => F.setDoc(F.doc(col(uid), id), data),
      del: (uid, id) => F.deleteDoc(F.doc(col(uid), id)),
      // Só o que veio do servidor: sem internet o Firestore avisa com a lista da memória, que pode vir vazia ou incompleta.
      // includeMetadataChanges: avisa também quando a lista passa a ser a do servidor (ao voltar a internet)
      listen: (uid, cb) => F.onSnapshot(col(uid), { includeMetadataChanges: true }, snap => {
        if (snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;
        const all = {}; snap.forEach(d => { all[d.id] = d.data(); }); cb(all);
      }, e => { this.unsub = null; this.fail(e); }),
      // Operações gerais (equipes): caminho como lista, ex.: ['canais', 'oficial', 'equipes', id]
      d: {
        get: async p => { const x = await F.getDoc(F.doc(db, ...p)); return x.exists() ? x.data() : null; },
        set: (p, data, merge) => F.setDoc(F.doc(db, ...p), data, merge ? { merge: true } : {}),
        update: (p, data) => F.updateDoc(F.doc(db, ...p), data),
        del: p => F.deleteDoc(F.doc(db, ...p)),
        onQuery: (p, w, cb, err) => F.onSnapshot(w ? F.query(F.collection(db, ...p), F.where(w[0], '==', w[1])) : F.collection(db, ...p),
          snap => { const out = []; snap.forEach(x => out.push({ id: x.id, ...x.data() })); cb(out); }, err),
        // Caixa postal (js/caixa.js): só o que o servidor confirmou (a lista da memória pode vir vazia). O campo "id" da mensagem vira id_
        ouvir: (p, w, cb, err) => F.onSnapshot(w ? F.query(F.collection(db, ...p), F.where(w[0], '==', w[1])) : F.collection(db, ...p), { includeMetadataChanges: true },
          snap => { if (snap.metadata.hasPendingWrites || snap.metadata.fromCache) return; const out = []; snap.forEach(x => out.push({ ...x.data(), id_: x.data().id, id: x.id })); cb(out); }, err),
        // Um aparelho por vez: true se a mensagem ficou reservada para este (dev)
        reservar: (p, dev, prazo) => F.runTransaction(db, async t => {
          const r = F.doc(db, ...p), x = await t.get(r); if (!x.exists()) return false;
          const d = x.data(); if (d.dev && d.dev !== dev && Date.now() - (d.devEm || 0) < prazo) return false;
          t.update(r, { dev, devEm: Date.now() }); return true;
        }),
      },
    };
    return this.api;
  },

  /* ---------- Entrar / sair ---------- */
  async init() {
    if (!this.supported() || !this.wanted()) return;
    this.setState('loading');
    try { await this.start(); } catch (e) { this.fail(e); }
  },
  async start() {
    const api = await this.load();
    if (this._authUnsub) return;
    await new Promise(res => {
      let first = true;
      this._authUnsub = api.onAuth(async u => {
        const was = this.user && this.user.uid;
        this.user = u;
        if (u && u.uid !== was) { try { await this.attach(); } catch (e) { this.fail(e); } }
        if (!u) { this.detach(); this.setState(this.wanted() ? 'needs-auth' : 'off'); }
        if (first) { first = false; res(); }
      });
    });
  },
  async connect() {
    if (!this.supported()) return UI.toast('A conta FlowFire não funciona dentro do link do Claude. Use o app ou o site.', 'warn');
    this.setWanted(true); this.setState('loading');
    try {
      await this.start();
      if (this.user) return this.attach();
      if (typeof Native !== 'undefined' && Native.available()) {
        const r = await Native.P().Google.autorizar({ escopos: this.SCOPES, interativo: true });
        await this.api.signInToken(r.accessToken);
      } else await this.api.signInPopup();
    } catch (e) {
      const cancel = /popup-closed|cancel|cancelled-popup/i.test(String(e && (e.code || e.message)));
      if (!this.user) this.setWanted(false);
      this.setState(this.user ? 'on' : 'off');
      UI.toast(cancel ? 'Login cancelado.' : 'Não foi possível entrar: ' + this.erro(e), cancel ? 'warn' : 'error');
    }
  },
  async disconnect() {
    this.setWanted(false); this.detach();
    try { if (this.api) await this.api.signOut(); } catch (e) { /* já saiu */ }
    this.user = null; this.setState('off'); App.render();
    UI.toast('Você saiu da conta. Os dados continuam neste aparelho.');
  },

  /* ---------- Juntar sem perguntar ----------
     O aparelho guarda um "retrato" (resumo de cada documento) do último ponto em que estava igual à nuvem.
     Ao abrir de novo: documento que só mudou na nuvem → vale a nuvem; só mudou aqui → vale o daqui;
     mudou nos dois → junta item por item (nada some; em caso de empate no mesmo item, vale o lado alterado por último). */
  BASE: 'ff-fire-base',
  hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + ':' + str.length; },
  baseKey() { return `${this.BASE}:${this.canal()}`; },
  loadBase() { try { const b = JSON.parse(localStorage.getItem(this.baseKey()) || 'null'); return b && this.user && b.uid === this.user.uid ? b.h || {} : null; } catch (e) { return null; } },
  /* Se o aparelho não conseguiu gravar os próprios dados, o retrato também não muda: senão, ao reabrir, a versão velha daqui passaria por "alterada" */
  saveBase() { try { if (this.user && Store.persistent && !Store.cheio) localStorage.setItem(this.baseKey(), JSON.stringify({ uid: this.user.uid, h: Object.fromEntries(Object.entries(this.last).map(([id, v]) => [id, this.hash(v)])) })); } catch (e) { /* sem armazenamento */ } },
  /* Junta duas versões (texto JSON) do mesmo documento. novo = 'l' (este aparelho) ou 'r' (nuvem): quem foi alterado por último */
  /* apagados = ids apagados em qualquer um dos aparelhos (meta.apagados dos dois lados): não voltam na junção */
  mergeDoc(id, l, r, novo, apagados = {}) {
    let L, R; try { L = JSON.parse(l); R = JSON.parse(r); } catch (e) { return novo === 'l' ? l : r; }
    const A = novo === 'l' ? L : R, B = novo === 'l' ? R : L;   // A vence nos empates
    if (id.startsWith('days-')) return JSON.stringify({ days: { ...(B.days || {}), ...(A.days || {}) } });
    if (Array.isArray(L.items) && Array.isArray(R.items)) {
      const ids = new Set((A.items || []).map(x => x && x.id));
      return JSON.stringify({ items: [...A.items, ...(B.items || []).filter(x => x && !ids.has(x.id))].filter(x => !(x && apagados[x.id])) });
    }
    if (id === 'core') {   // configurações: vale o lado mais novo, mas as listas de apagados se somam
      A.meta = { ...(A.meta || {}), apagados: { ...((B.meta || {}).apagados || {}), ...((A.meta || {}).apagados || {}) } };
    }
    return JSON.stringify(A);
  },
  apagadosDe(...txts) {
    const o = {};
    for (const t of txts) { try { Object.assign(o, ((JSON.parse(t) || {}).meta || {}).apagados || {}); } catch (e) { /* sem core */ } }
    return o;
  },
  /* Decide documento por documento. Devolve os textos finais; conflitos = quantos precisaram de junção */
  tresVias(local, remote, base, novo) {
    const next = {}; let conflitos = 0;
    const apagados = this.apagadosDe(local.core, remote.core);
    for (const id of new Set([...Object.keys(local), ...Object.keys(remote), ...Object.keys(base)])) {
      const l = local[id], r = remote[id], b = base[id];
      const mudouAqui = (l === undefined ? undefined : this.hash(l)) !== b, mudouLa = (r === undefined ? undefined : this.hash(r)) !== b;
      let v;
      if (!mudouAqui) v = r; else if (!mudouLa) v = l;
      else if (l === undefined || r === undefined) v = l === undefined ? r : l;   // apagado de um lado e alterado do outro: fica
      else if (l === r) v = l;
      else { v = this.mergeDoc(id, l, r, novo, apagados); conflitos++; }
      if (v !== undefined) next[id] = v;
    }
    return { next, conflitos };
  },

  /* Conexão: junta o que há aqui com o que há na nuvem */
  attach() {
    if (this.unsub) return Promise.resolve();
    return this._attach = this._attach || this.juntarAoAbrir().finally(() => { this._attach = null; });
  },
  async juntarAoAbrir() {
    this.setState('syncing');
    // Vindo da sincronização antiga: primeiro entra o que está no Drive
    const doDrive = Drive.connected(), leuDrive = await Drive.trazerParaConta();
    const ger = this.ger, raw = await this.api.getAll(this.user.uid);
    if (ger !== this.ger) return;   // saiu da conta enquanto esperava
    const rawV = Object.fromEntries(Object.entries(raw).map(([id, d]) => [id, d.v]));
    this.conferir(rawV);
    const remote = this.parse(rawV);
    const local = this.split(S);
    const temNuvem = !!remote.core, temLocal = Store.temDados(S);
    const base = this.loadBase();
    if (temNuvem && base) {
      // Este aparelho já sincronizou antes com esta conta: junta sozinho, sem perguntar
      const remotoAt = Math.max(0, ...Object.values(raw).map(d => Number(d.at) || 0)), localAt = (S.meta && S.meta.updatedAt) || 0;
      const { next, conflitos } = this.tresVias(local, rawV, base, localAt > remotoAt ? 'l' : 'r');
      if (!next.core) next.core = local.core;
      if (conflitos) Copias.guardar('juntar').catch(() => {});
      this.last = { ...rawV };
      if (Object.keys(next).some(id => next[id] !== local[id]) || Object.keys(local).some(id => !(id in next))) { Store.replace(this.join(this.parse(next)), { fromCloud: true }); App.render(); }
      await this.push();
      this.saveBase();
      this.ligar();
      if (doDrive) this.saiuDoDrive(leuDrive);
      else if (conflitos) UI.toast('Os dados deste aparelho e da nuvem foram juntados.');
      if (['config', 'equipe'].includes(App.route)) App.render();
      return;
    }
    let escolha = 'nuvem';
    if (temNuvem) { try { await Copias.guardar('juntar'); await Copias.guardar('nuvem', this.join(this.parse(rawV))); } catch (e) { console.warn('Cópia de segurança', e); } if (ger !== this.ger) return; }
    if (!temNuvem) escolha = 'local';
    else if (temLocal && JSON.stringify(this.join(remote)) !== JSON.stringify(this.join(this.parse(local)))) escolha = await this.ask(remote.core && remote.core.meta && remote.core.meta.updatedAt);
    if (ger !== this.ger) return;
    this.last = { ...rawV };
    if (escolha === 'juntar') {   // nada se perde: itens dos dois lados, configurações da nuvem
      const la = Store.migrate(this.join(remote)), daquiMaisNovo = ((S.meta && S.meta.updatedAt) || 0) > ((la.meta && la.meta.updatedAt) || 0);
      Store.replace(daquiMaisNovo ? Store.juntar(S, la, la) : Store.juntar(la, S), { fromCloud: true });
      App.render();
      await this.push();
    } else if (escolha === 'nuvem') {
      Store.replace(this.join(remote), { fromCloud: true });
      App.render();
    } else await this.push(true);
    this.saveBase();
    if (doDrive) this.saiuDoDrive(leuDrive);
    this.ligar();
    if (['config', 'equipe'].includes(App.route)) App.render();
  },
  saiuDoDrive(leu) {
    if (!Drive.aposentar()) return;
    UI.toast(leu ? 'Pronto: agora a conta FlowFire sincroniza seus dados. O Google Drive fica só para backup.'
      : 'Conta ligada, mas não consegui ler o Google Drive agora. Se você usou o app em outro aparelho, entre na conta nele também.', leu ? 'ok' : 'warn');
  },
  /* Fica ouvindo a nuvem; o que mudou aqui enquanto conectava sobe agora */
  ligar() { this.listen(); this.setState('on'); Caixa.ligar(); if (this.pendente) this.schedule(); },
  ask(remoteAt) {
    const localAt = (S.meta && S.meta.updatedAt) || 0, fmt = t => t ? new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'sem data';
    return new Promise(res => {
      const m = UI.modal({
        title: 'Juntar os dados',
        body: `<p>Sua conta já tem dados salvos na nuvem, e este aparelho também tem dados diferentes. O que você quer fazer?</p>
          <ul class="ms-prev"><li><strong>Nuvem</strong>: alterada em ${fmt(remoteAt)}${remoteAt >= localAt ? ' (mais recente)' : ''}</li><li><strong>Este aparelho</strong>: alterado em ${fmt(localAt)}${localAt > remoteAt ? ' (mais recente)' : ''}</li></ul>
          <button class="btn primary bloco" data-juntar>Juntar os dois (recomendado)</button>
          <p class="muted small">Ficam as tarefas e os compromissos dos dois lados. As configurações e a rotina são as da nuvem.</p>
          <p class="small">Ou ficar com um lado só:</p>
          <div class="row-actions wrap"><button class="btn sm" data-nuvem>Só a da nuvem</button><button class="btn sm" data-local>Só a deste aparelho</button></div>
          <p class="muted small">O resultado vale em todos os aparelhos. O que estava antes fica guardado em Configurações → Cópia de segurança → Ver cópias.</p>`,
        canClose: () => false,
      });
      m.el.querySelector('[data-close]').remove();   // precisa escolher
      m.el.querySelector('[data-juntar]').onclick = () => { m.close(); res('juntar'); };
      m.el.querySelector('[data-local]').onclick = () => { m.close(); res('local'); };
      m.el.querySelector('[data-nuvem]').onclick = () => { m.close(); res('nuvem'); };
    });
  },
  detach() {
    Caixa.parar();
    if (this.unsub) { try { this.unsub(); } catch (e) { /* ok */ } }
    this.unsub = null; this.ger++; this.enviando = null; this.denovo = false; this.last = {}; this.voo = {};
    clearTimeout(this.timer); clearTimeout(this.tentarEm); clearTimeout(this.lentoEm); this.lento = false;
  },

  /* ---------- Sincronização ---------- */
  schedule() {
    if (!this.wanted() || !this.supported()) return;
    this.pendente = true; this.mudancas++;
    if (!this.user || !this.unsub) return;   // sobe quando conectar (juntarAoAbrir)
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.push().catch(e => this.fail(e)), 1200);
    this.setState('syncing');
  },
  /* Um envio de cada vez: o que mudar durante o envio sobe logo depois */
  push(all) {
    if (!this.user) return Promise.resolve();
    clearTimeout(this.timer);
    if (this.enviando) { this.denovo = true; return this.enviando; }
    const ger = this.ger;
    return this.enviando = this.enviar(all, ger).finally(() => {
      if (ger !== this.ger) return;
      this.enviando = null;
      if (this.denovo) { this.denovo = false; this.schedule(); }
    });
  },
  async enviar(all, ger) {
    const parts = this.split(S), uid = this.user.uid, at = Date.now(), jobs = [], ate = this.mudancas;
    for (const [id, v] of Object.entries(parts)) if (all || this.last[id] !== v) { this.voo[id] = v; jobs.push(this.api.set(uid, id, { v, at, dev: this.dev }).then(() => { if (ger === this.ger) this.last[id] = v; })); }
    for (const id of Object.keys(this.last)) if (!(id in parts)) { this.voo[id] = null; jobs.push(this.api.del(uid, id).then(() => { if (ger === this.ger) delete this.last[id]; })); }
    if (!jobs.length) { this.pendente = false; if (this.unsub) this.setState('on'); return; }
    this.pendente = true; this.setState('syncing');
    // Sem internet a resposta só vem quando ela voltar: depois de alguns segundos o aviso passa a "Sem conexão"
    this.lentoEm = setTimeout(() => { this.lento = true; this.setState(this.state); }, 8000);
    const falhou = (await Promise.allSettled(jobs)).find(r => r.status === 'rejected');
    if (ger !== this.ger) return;
    clearTimeout(this.lentoEm); this.lento = false; this.voo = {};
    this.saveBase();   // guarda só o que a nuvem confirmou; o que falhou continua "alterado aqui" e sobe na próxima
    if (falhou) throw falhou.reason;
    this.tentativas = 0; this.pendente = ate !== this.mudancas;
    if (this.unsub) this.setState(this.pendente ? 'syncing' : 'on');
  },
  /* Volta a tentar: a internet voltou, o app foi reaberto ou passou um tempo depois de um erro */
  async retomar() {
    if (!this.supported() || !this.wanted() || this.enviando || this._attach || this.state === 'loading') return;
    clearTimeout(this.tentarEm);
    try {
      if (!this._authUnsub) { this.setState('loading'); await this.start(); }
      else if (!this.user) return;
      else if (!this.unsub) await this.attach();
      else { Caixa.retomar(); await this.push(); }
    } catch (e) { this.fail(e); }
  },
  listen() {
    this.unsub = this.api.listen(this.user.uid, all => {
      const remote = Object.fromEntries(Object.entries(all).map(([id, d]) => [id, d.v]));
      if (!remote.core) return;   // lista incompleta nunca troca os dados daqui
      try { this.conferir(remote); } catch (e) { return this.fail(e); }
      const local = this.split(S);
      let changed = false;
      const next = {};
      for (const [id, v] of Object.entries(this.voo)) {   // é o eco do próprio envio
        if (v === null ? !(id in remote) : remote[id] === v) { if (v === null) delete this.last[id]; else this.last[id] = v; }
      }
      const ids = new Set([...Object.keys(remote), ...Object.keys(local)]);
      for (const id of ids) {
        const mudouAqui = local[id] !== this.last[id];          // alterado neste aparelho e ainda não enviado
        if (id in remote && remote[id] !== this.last[id] && !mudouAqui) { next[id] = remote[id]; this.last[id] = remote[id]; changed = true; }
        else if (id in remote && id in local && remote[id] !== this.last[id] && mudouAqui && remote[id] !== local[id]) {   // mudou nos dois ao mesmo tempo: junta (o daqui vence empates) em vez de apagar o do outro aparelho
          next[id] = this.mergeDoc(id, local[id], remote[id], 'l', this.apagadosDe(local.core, remote.core)); this.last[id] = remote[id]; changed = true; }
        else if (!(id in remote) && id in this.last && !mudouAqui) { delete this.last[id]; changed = true; continue; }   // apagado em outro aparelho
        else if (id in local) next[id] = local[id];
      }
      if (!changed) return;
      Store.replace(this.join(this.parse(next)), { fromCloud: true });
      this.saveBase();
      const busy = document.querySelector('.modal-wrap') || (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName));
      if (busy) this.pendingRender = true; else App.render();
      this.schedule();   // se algo deste aparelho ainda não subiu, envia agora
    });
  },

  /* ---------- Estado e interface ---------- */
  setState(s) { this.state = s; App.pintarStatus(); const el = document.getElementById('fire-status'); if (el) el.innerHTML = this.statusText(); },
  fail(e) {
    console.warn('Conta FlowFire', e); this.msg = this.erro(e); this.semRede = /sem conexão/.test(this.msg); this.pendente = true; this.setState('error');
    clearTimeout(this.tentarEm);   // tenta de novo sozinho: 15 s, 30 s, 1 min… até 10 min
    this.tentarEm = setTimeout(() => this.retomar(), Math.min(600000, 15000 * 2 ** Math.min(6, this.tentativas = (this.tentativas || 0) + 1) / 2));
  },
  erro(e) {
    const c = String((e && (e.code || e.message)) || e);
    if (/nuvem-ilegivel/.test(c)) return 'a nuvem respondeu algo que o app não conseguiu ler. Nada foi alterado neste aparelho.';
    if (/permission|insufficient/i.test(c)) return 'sem permissão no banco de dados (confira as regras do Firestore).';
    if (/network|offline|unavailable|Failed to fetch|import/i.test(c)) return 'sem conexão com a internet.';
    if (/unauthorized-domain/i.test(c)) return 'este endereço não está autorizado no Firebase.';
    if (/popup-blocked/i.test(c)) return 'o navegador bloqueou a janela de login. Libere pop-ups para este site.';
    return c.replace(/^Firebase: /, '');
  },
  statusText() {
    if (this.wanted() && App.situacao().curto === 'Sem conexão') return `<span class="dot-wait"></span> ${App.situacao().texto}.`;
    if (this.state === 'syncing') return `<span class="dot-wait"></span> Sincronizando…`;
    if (this.state === 'loading') return `<span class="dot-wait"></span> Conectando…`;
    if (this.state === 'error') return `<span class="dot-err"></span> Erro: ${U.esc(this.msg)}`;
    if (this.user) return `<span class="dot-ok"></span> Conectado como <strong>${U.esc(this.user.email || this.user.name || '')}</strong>. Seus dados ficam iguais em todos os aparelhos.`;
    if (this.state === 'needs-auth') return `<span class="dot-wait"></span> Entre de novo para continuar sincronizando.`;
    return 'Desconectado.';
  },
  section(g) {
    if (!this.supported()) return '';
    const on = !!this.user;
    return g(on ? 'Ligada' : 'Desligada')('conta', 'Automática, na sua conta Google', 'Recomendada. O app guarda sozinho e mostra os mesmos dados no celular e no computador (Conta FlowFire). Sem internet ele continua funcionando e guarda depois.', `
      <p class="fire-status" id="fire-status">${this.statusText()}</p>
      <div class="row-actions wrap">
        ${on ? `<button class="btn ghost" data-act="fireSync">${U.icon('undo', 15)} Sincronizar agora</button><button class="btn ghost danger-text" data-act="fireSair">Sair da conta</button>`
          : `<button class="btn primary" data-act="fireEntrar"><svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#fff" d="M44.5 20H24v8.5h11.8C34.7 33.9 30.1 37 24 37c-7.2 0-13-5.8-13-13s5.8-13 13-13c3.1 0 5.9 1.1 8.1 2.9l6.4-6.4C34.6 4.1 29.6 2 24 2 11.8 2 2 11.8 2 24s9.8 22 22 22c11 0 21-8 21-22 0-1.3-.2-2.7-.5-4z"/></svg> Entrar com Google</button>`}
      </div>
      ${Drive.avisoAntigo()}
      <p class="muted small">Cada pessoa só enxerga os próprios dados. ${typeof CANAL_TESTE !== 'undefined' && CANAL_TESTE ? 'Esta versão de teste usa um espaço separado do app oficial.' : ''}</p>`);
  },
};

Object.assign(Actions, {
  fireEntrar() { Fire.connect(); },
  fireSair() { UI.confirm('Sair da conta FlowFire neste aparelho? Os dados continuam aqui, mas deixam de sincronizar.', () => Fire.disconnect(), { okLabel: 'Sair' }); },
  async fireSync() { try { if (!Fire.unsub) await Fire.attach(); await Fire.push(true); UI.toast('Sincronizado.'); } catch (e) { Fire.fail(e); } },
});
