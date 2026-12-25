'use strict';
/* Google Drive do usuário (permissão drive.file: o app só enxerga o que ele mesmo criou). Dois usos:
   1) Backup manual: "Guardar no Drive" cria um arquivo com data e hora na pasta "Gestão de Rotina"; "Buscar no Drive" lista e restaura.
      No site de teste a pasta é outra ("Gestão de Rotina (teste)"), para nada do teste se misturar com os backups reais.
   2) Sincronização antiga (arquivo gestao-rotina-dados.json, vale a versão alterada por último). Aposentada: ninguém mais conecta por aqui.
      Quem já estava ligado continua sincronizando até entrar na Conta FlowFire; ali os dados do Drive são juntados e ela desliga.
   Android: GooglePlugin.java. Site: Google Identity Services (o token dura ~1 h). */
const Drive = {
  WEB_CLIENT_ID: '108519751846-arnrsangld9cs837vk4u7vvp58c2gsdv.apps.googleusercontent.com',
  SCOPE: 'https://www.googleapis.com/auth/drive.file',
  FOLDER: 'Gestão de Rotina',
  FILE: 'gestao-rotina-dados.json',
  API: 'https://www.googleapis.com/drive/v3',
  UP: 'https://www.googleapis.com/upload/drive/v3',
  KEY: 'gr-drive',            // dados da conexão NESTE aparelho (não vão no arquivo)
  TOKEN_KEY: 'gr-drive-token',
  state: 'off',               // off | ok | syncing | needs-auth | error
  error: '',
  token: null, tokenExp: 0, busy: false, again: false, timer: null, lastAuto: 0,

  supported() { return !CANAL_ENXUTO && !Cloud.available() && (Native.available() || /^https?:/.test(location.protocol)); },
  info() { try { return JSON.parse(localStorage.getItem(this.KEY)) || {}; } catch (e) { return {}; } },
  setInfo(o) { try { localStorage.setItem(this.KEY, JSON.stringify({ ...this.info(), ...o })); } catch (e) { /* sem armazenamento */ } },
  /* Este aparelho ainda usa a sincronização antiga? (o site de teste divide o navegador com o oficial, mas não a conexão) */
  connected() { return !CANAL_TESTE && !!this.info().email; },
  pasta() { return this.FOLDER + (CANAL_TESTE ? ' (teste)' : ''); },
  device() { return Native.available() ? 'app Android' : 'navegador'; },

  /* ---------- Token ---------- */
  needsAuth() { const e = new Error('O Google pediu para autorizar de novo. Toque outra vez.'); e.needsAuth = true; return e; },
  async getToken(interactive) {
    if (this.token && Date.now() < this.tokenExp - 60000) return this.token;
    if (Native.available()) {
      const G = Native.P().Google;
      if (!G) throw new Error('Atualize o app para usar o Google Drive.');
      try {
        const r = await G.autorizar({ escopos: [this.SCOPE], interativo: !!interactive });
        this.token = r.accessToken; this.tokenExp = Date.now() + 50 * 60000;
        return this.token;
      } catch (e) {
        if (/PRECISA_AUTORIZAR/.test(e.code || e.message)) throw this.needsAuth();
        if (/CANCELADO/.test(e.code || e.message)) throw new Error('Autorização cancelada.');
        throw new Error(e.message || 'Falha na autorização do Google.');
      }
    }
    // Site: token guardado na sessão do navegador (vale ~1 h)
    try { const t = JSON.parse(sessionStorage.getItem(this.TOKEN_KEY)); if (t && Date.now() < t.exp - 60000) { this.token = t.token; this.tokenExp = t.exp; return this.token; } } catch (e) { /* nada guardado */ }
    if (!interactive) throw this.needsAuth();
    await this.loadGIS();
    return new Promise((resolve, reject) => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: this.WEB_CLIENT_ID, scope: this.SCOPE,
        callback: resp => {
          if (resp.error) { reject(new Error(resp.error === 'access_denied' ? 'Autorização negada.' : 'Google: ' + resp.error)); return; }
          this.token = resp.access_token; this.tokenExp = Date.now() + (Number(resp.expires_in) || 3600) * 1000;
          try { sessionStorage.setItem(this.TOKEN_KEY, JSON.stringify({ token: this.token, exp: this.tokenExp })); } catch (e) { /* ok */ }
          resolve(this.token);
        },
        error_callback: err => reject(new Error(err && err.type === 'popup_closed' ? 'A janela do Google foi fechada.' : 'Não foi possível abrir o login do Google (pop-up bloqueado?).')),
      });
      client.requestAccessToken({ prompt: '', ...(this.info().email ? { login_hint: this.info().email } : {}) });
    });
  },
  loadGIS() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = () => res(); s.onerror = () => rej(new Error('Sem conexão com o Google.'));
      document.head.appendChild(s);
    });
  },

  /* ---------- API do Drive ---------- */
  async api(url, opts = {}, retry = true) {
    const r = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + this.token } });
    if (r.status === 401 && retry) {
      this.token = null; try { sessionStorage.removeItem(this.TOKEN_KEY); } catch (e) { /* ok */ }
      await this.getToken(false);
      return this.api(url, opts, false);
    }
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      const msg = (d.error && d.error.message) || r.status;
      if (r.status === 403 && /has not been used|disabled/i.test(msg)) throw new Error('A Google Drive API não está ativada no projeto do Google Cloud.');
      const e = new Error('Google Drive: ' + msg); e.status = r.status; throw e;
    }
    return r;
  },
  q(s) { return encodeURIComponent(s); },
  async findFolder() {
    const r = await this.api(`${this.API}/files?fields=files(id)&spaces=drive&q=${this.q(`name='${this.pasta()}' and mimeType='application/vnd.google-apps.folder' and trashed=false`)}`);
    const f = (await r.json()).files[0];
    if (f) return f.id;
    const c = await this.api(`${this.API}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: this.pasta(), mimeType: 'application/vnd.google-apps.folder' }) });
    return (await c.json()).id;
  },
  async findFile(folderId) {
    const r = await this.api(`${this.API}/files?fields=files(id,appProperties)&spaces=drive&q=${this.q(`name='${this.FILE}' and '${folderId}' in parents and trashed=false`)}`);
    return (await r.json()).files[0] || null;
  },
  async ensureIds() {
    let { folderId, fileId } = this.info();
    if (!folderId) { folderId = await this.findFolder(); this.setInfo({ folderId }); }
    if (!fileId) { const f = await this.findFile(folderId); fileId = f ? f.id : null; this.setInfo({ fileId }); }
    return { folderId, fileId };
  },
  async meta(fileId) {
    const r = await this.api(`${this.API}/files/${fileId}?fields=id,trashed,appProperties`);
    return r.json();
  },
  async download(fileId) {
    const r = await this.api(`${this.API}/files/${fileId}?alt=media`);
    const d = await r.json();
    if (!d || !d.state || !Array.isArray(d.state.tasks)) throw new Error('O arquivo do Drive não é um backup válido do app.');
    return d;
  },
  async enviar(meta, content, fileId) {
    const b = 'gr' + Math.random().toString(36).slice(2);
    const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${content}\r\n--${b}--`;
    const url = fileId ? `${this.UP}/files/${fileId}?uploadType=multipart&fields=id` : `${this.UP}/files?uploadType=multipart&fields=id`;
    return (await this.api(url, { method: fileId ? 'PATCH' : 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body })).json();
  },
  async upload() {
    const { folderId, fileId } = this.info();
    const at = S.meta.updatedAt || Date.now();
    const content = JSON.stringify({ app: 'gestao-rotina', formato: 1, updatedAt: at, device: this.device(), state: S });
    const meta = { name: this.FILE, mimeType: 'application/json', appProperties: { updatedAt: String(at), device: this.device() }, ...(fileId ? {} : { parents: [folderId] }) };
    const d = await this.enviar(meta, content, fileId);
    this.setInfo({ fileId: d.id, syncedAt: at });
  },
  apply(d) {
    Copias.guardar('juntar').catch(() => {});   // o que está aqui vai ser trocado pelo do Drive
    Store.replace(d.state, { fromDrive: true });
    this.setInfo({ syncedAt: d.updatedAt });
    App.render();
  },

  /* ---------- Sincronização ---------- */
  async sync({ interactive = false, quiet = true } = {}) {
    if (!this.supported() || !this.connected() || Fire.wanted()) return;
    if (this.busy) { this.again = true; return; }
    this.busy = true; this.setState('syncing');
    try {
      await this.getToken(interactive);
      let { fileId } = await this.ensureIds();
      if (fileId) {
        const m = await this.meta(fileId).catch(e => { if (e.status === 404) return null; throw e; });
        if (!m || m.trashed) { this.setInfo({ fileId: null }); fileId = null; }
        else {
          const remote = Number((m.appProperties || {}).updatedAt || 0), local = S.meta.updatedAt || 0;
          if (remote > local) { this.apply(await this.download(fileId)); if (!quiet || Store.temDados(S)) UI.toast('Dados atualizados pelo Google Drive.'); }
          else if (local > remote) await this.upload();
        }
      }
      if (!fileId) await this.upload();
      this.setInfo({ lastSync: Date.now() });
      this.error = ''; this.setState('ok');
    } catch (e) {
      this.error = e.message;
      this.setState(e.needsAuth ? 'needs-auth' : 'error');
      if (!quiet) UI.toast(U.esc(e.message), 'error');
    } finally {
      this.busy = false;
      if (this.again) { this.again = false; this.schedule(800); }
    }
  },
  /* Depois de cada alteração local */
  schedule(ms = 2500) {
    if (!this.supported() || !this.connected() || Fire.wanted()) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.sync(), ms);
  },
  /* Ao abrir e ao voltar para o app (no máximo a cada 20 s) */
  auto() {
    if (!this.connected() || Fire.wanted() || Date.now() - this.lastAuto < 20000) return;
    this.lastAuto = Date.now();
    this.sync();
  },
  setState(s) {
    const before = this.state; this.state = s;
    if (typeof App !== 'undefined' && App.renderNav) App.renderNav();
    // Aviso no topo aparece/some: redesenha a tela se mudou entre "precisa reconectar" e os outros estados
    if ((before === 'needs-auth') !== (s === 'needs-auth') && !document.querySelector('.modal-wrap')) App.render();
    const st = document.getElementById('drive-st'); if (st) st.innerHTML = this.statusText();
  },
  statusText() {
    const i = this.info();
    if (this.state === 'syncing') return 'Sincronizando…';
    if (this.state === 'needs-auth') return 'Parada: precisa reconectar';
    if (this.state === 'error') return 'Erro: ' + U.esc(this.error);
    return i.lastSync ? `Última sincronização: ${U.fmtDateTime(new Date(i.lastSync).toISOString())}` : 'Ainda não sincronizado';
  },

  /* ---------- Passagem para a Conta FlowFire ----------
     O arquivo do Drive pode ter coisas que ainda não chegaram neste aparelho (feitas em outro). Elas entram antes da primeira junção com a conta.
     Devolve false quando não deu para ler o Drive. O arquivo antigo nunca é apagado. */
  async trazerParaConta() {
    if (!this.connected()) return true;
    try {
      await this.getToken(false);
      const { fileId } = await this.ensureIds();
      if (!fileId) return true;
      const d = await this.download(fileId);
      if (d.updatedAt === this.info().syncedAt) return true;   // nada novo desde a última sincronização
      await Copias.guardar('juntar').catch(() => {});
      const la = Store.migrate(d.state), novo = (d.updatedAt || 0) > ((S.meta && S.meta.updatedAt) || 0);
      Store.replace(novo ? Store.juntar(la, S, S) : Store.juntar(S, la), { fromDrive: true });
      return true;
    } catch (e) { console.warn('Google Drive', e); return false; }
  },
  aposentar() {
    if (!this.connected()) return false;
    clearTimeout(this.timer);
    this.setInfo({ email: '', antigo: this.info().email }); this.error = ''; this.state = 'off';
    return true;
  },

  /* ---------- Backup manual ---------- */
  ARQ: 'flowfire-backup_',
  async guardarBackup() {
    if (!Store.temDados(S)) return UI.toast('Ainda não há nada anotado para guardar.', 'warn');
    try {
      await this.getToken(true);
      UI.toast('Guardando no Google Drive…');
      const pasta = await this.findFolder(), agora = Date.now(), name = `${this.ARQ}${U.today()}_${U.nowTime().replace(':', 'h')}.json`;
      await this.enviar({ name, mimeType: 'application/json', parents: [pasta], appProperties: { updatedAt: String(agora), resumo: Copias.resumo(S).slice(0, 90) } },
        JSON.stringify({ app: 'gestao-rotina', formato: 1, updatedAt: agora, device: this.device(), state: Transfer.semChave(S) }));
      UI.toast(`Backup guardado no seu Drive, na pasta "${this.pasta()}".`);
    } catch (e) { UI.toast(e.message, 'error'); }
  },
  async listarBackups() {
    const pasta = await this.findFolder();
    const r = await this.api(`${this.API}/files?fields=files(id,name,modifiedTime,appProperties)&orderBy=${this.q('modifiedTime desc')}&pageSize=30&spaces=drive&q=${this.q(`'${pasta}' in parents and trashed=false`)}`);
    return (await r.json()).files || [];
  },
  async buscarBackup() {
    let fs;
    try { await this.getToken(true); fs = await this.listarBackups(); } catch (e) { return UI.toast(e.message, 'error'); }
    if (!fs.length) return UI.toast(`Não há backup do app na pasta "${this.pasta()}" do seu Drive.`, 'warn');
    const m = UI.modal({ title: 'Backups no Google Drive', body: `<ul class="cp-lista">${fs.map(f => { const p = f.appProperties || {}, em = Number(p.updatedAt) || Date.parse(f.modifiedTime) || 0;
      return `<li><div><strong>${em ? U.fmtDateTime(new Date(em).toISOString()) : U.esc(f.name)}</strong><small>${f.name === this.FILE ? 'Sincronização antiga' : U.esc(p.resumo || f.name)}</small></div><span><button class="btn sm" data-f="${U.esc(f.id)}">Restaurar</button></span></li>`; }).join('')}</ul>` });
    m.el.querySelectorAll('[data-f]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      try { const d = await this.download(b.dataset.f); m.close(); Transfer.confirmImport(d.state); } catch (e) { b.disabled = false; UI.toast(e.message, 'error'); }
    });
  },

  disconnect() {
    UI.confirm('Desconectar o Google Drive neste aparelho? Os dados continuam aqui e no Drive, mas param de sincronizar.', () => {
      const t = this.token;
      if (t) fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(t), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }).catch(() => {});
      this.token = null; this.tokenExp = 0;
      try { localStorage.removeItem(this.KEY); sessionStorage.removeItem(this.TOKEN_KEY); } catch (e) { /* ok */ }
      this.setState('off'); App.render(); UI.toast('Google Drive desconectado.');
    }, { okLabel: 'Desconectar' });
  },

  /* Configurações → Conta: só para quem ainda está na sincronização antiga */
  avisoAntigo() {
    if (!this.connected() || Fire.wanted()) return '';
    return `<div class="dv-antigo" id="cfg-drive"><p><strong>Este aparelho ainda usa a sincronização antiga, pelo Google Drive</strong> (${U.esc(this.info().email)}). <small id="drive-st" class="muted">${this.statusText()}</small></p>
      <p class="small">Entre com o Google aqui em cima, em <strong>cada aparelho</strong> que você usa. O app traz o que está no Drive, e a conta passa a cuidar de tudo. Seu arquivo no Drive continua lá, como backup.</p>
      <div class="row-actions wrap"><button class="btn sm" data-act="driveSync">${U.icon('undo', 15)} Sincronizar pelo Drive agora</button><button class="btn sm ghost danger-text" data-act="driveOff">Desligar</button></div></div>`;
  },
  banner() {
    if (this.state !== 'needs-auth' || !this.connected() || Fire.wanted()) return '';
    return `<div class="alert a-accent drive-banner">${U.icon('undo')}<span>A sincronização pelo Google Drive parou. Entre na Conta FlowFire: ela sincroniza sozinha.</span><button class="btn sm primary" data-act="cfgJump" data-id="conta">Ver como</button><button class="btn sm ghost" data-act="driveSync">Reconectar o Drive</button></div>`;
  },
};

Object.assign(Actions, {
  driveGuardar() { Drive.guardarBackup(); },
  driveBuscar() { Drive.buscarBackup(); },
  driveSync() { Drive.sync({ interactive: true, quiet: false }).then(() => { if (Drive.state === 'ok') UI.toast('Sincronizado com o Google Drive.'); }); },
  driveOff() { Drive.disconnect(); },
});
