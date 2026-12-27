'use strict';
/* Autorização do Google, usada pelo Drive (js/drive.js), pelo Google Calendar (js/gcal.js) e pelo Gmail (js/gmail.js). Cada um pede só as próprias permissões.
   Android: GooglePlugin.java (conta do aparelho, renova sozinho). Site: Google Identity Services (o token dura ~1 h e só se renova com um toque).
   Quem usa define: SERVICO (nome para as mensagens), ESCOPOS, TOKEN_KEY e dicaEmail(). */
const GoogleAuth = {
  WEB_CLIENT_ID: '108519751846-arnrsangld9cs837vk4u7vvp58c2gsdv.apps.googleusercontent.com',
  token: null, tokenExp: 0,

  needsAuth() { const e = new Error('O Google pediu para autorizar de novo. Toque outra vez.'); e.needsAuth = true; return e; },
  /* A pessoa pode desmarcar permissões na janela do Google: sem todas, não segue pela metade */
  conferirEscopos(dados) {
    if (!dados || !dados.length) return;
    if (this.ESCOPOS.some(s => !dados.includes(s))) throw new Error(`Faltou permissão para o ${this.SERVICO}. Tente de novo e deixe todas as caixas marcadas na janela do Google.`);
  },
  esquecerToken() { this.token = null; this.tokenExp = 0; try { sessionStorage.removeItem(this.TOKEN_KEY); } catch (e) { /* ok */ } },
  async getToken(interactive) {
    if (this.token && Date.now() < this.tokenExp - 60000) return this.token;
    if (Native.available()) {
      const G = Native.P().Google;
      if (!G) throw new Error(`Atualize o app para usar o ${this.SERVICO}.`);
      let r;
      try { r = await G.autorizar({ escopos: this.ESCOPOS, interativo: !!interactive }); } catch (e) {
        if (/PRECISA_AUTORIZAR/.test(e.code || e.message)) throw this.needsAuth();
        if (/CANCELADO/.test(e.code || e.message)) throw new Error('Autorização cancelada.');
        throw new Error(e.message || 'Falha na autorização do Google.');
      }
      this.conferirEscopos(r.escopos);
      this.token = r.accessToken; this.tokenExp = Date.now() + 50 * 60000;
      return this.token;
    }
    // Site: token guardado na sessão do navegador (vale ~1 h)
    try { const t = JSON.parse(sessionStorage.getItem(this.TOKEN_KEY)); if (t && Date.now() < t.exp - 60000) { this.token = t.token; this.tokenExp = t.exp; return this.token; } } catch (e) { /* nada guardado */ }
    if (!interactive) throw this.needsAuth();
    await this.loadGIS();
    return new Promise((resolve, reject) => {
      const email = this.dicaEmail();
      const client = google.accounts.oauth2.initTokenClient({
        client_id: this.WEB_CLIENT_ID, scope: this.ESCOPOS.join(' '),
        callback: resp => {
          if (resp.error) { reject(new Error(resp.error === 'access_denied' ? 'Autorização negada.' : 'Google: ' + resp.error)); return; }
          try { this.conferirEscopos(resp.scope && resp.scope.split(' ')); } catch (e) { reject(e); return; }
          this.token = resp.access_token; this.tokenExp = Date.now() + (Number(resp.expires_in) || 3600) * 1000;
          try { sessionStorage.setItem(this.TOKEN_KEY, JSON.stringify({ token: this.token, exp: this.tokenExp })); } catch (e) { /* ok */ }
          resolve(this.token);
        },
        error_callback: err => reject(new Error(err && err.type === 'popup_closed' ? 'A janela do Google foi fechada.' : 'Não foi possível abrir o login do Google (pop-up bloqueado?).')),
      });
      client.requestAccessToken({ prompt: '', ...(email ? { login_hint: email } : {}) });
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
  /* Chamada à API com o token; se o Google recusar (401), renova e tenta mais uma vez */
  async pedir(url, opts = {}, retry = true) {
    const r = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + this.token } });
    if (r.status !== 401 || !retry) return r;
    this.esquecerToken();
    await this.getToken(false);
    return this.pedir(url, opts, false);
  },
};
