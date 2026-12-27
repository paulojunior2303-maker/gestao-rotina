'use strict';
/* Gmail, só leitura: os e-mails recentes que viram ação aparecem para revisar, um a um. O resto fica no Gmail, sem lista nem contagem aqui.
   - Permissão gmail.readonly: não envia, não apaga, não marca como lido. A ligação vale por aparelho (localStorage), como a do Google Calendar.
   - Quem decide o que é ação é js/emails.js, neste aparelho e SEM IA: o conteúdo dos e-mails não vai para o Gemini, a conta, o backup nem as cópias.
     As propostas ficam em ITENS (localStorage). Só o que a pessoa aprova entra em S, com a origem: remetente, assunto e o número do e-mail (link para o original).
   - NADA entra em Hoje, Tarefas ou calendário sem aprovação. A revisão usa as mesmas peças do Pacote (Gmail.g() faz as vezes da gravação).
   - Já decidido não volta, em aparelho nenhum: aprovar e descartar guardam só um número embaralhado (gm-…) em S.meta.apagados, que a conta já soma
     entre aparelhos e esquece em 60 dias. Quem manda é essa lista: o que a tela mostra sai dela.
   - Site de teste: js/gmail-simulado.js (só no build --teste) troca o Google por uma caixa de e-mails inventados. */
const Gmail = {
  ...GoogleAuth,
  SERVICO: 'Gmail',
  ESCOPOS: ['https://www.googleapis.com/auth/gmail.readonly'],
  API: 'https://gmail.googleapis.com/gmail/v1/users/me',
  KEY: 'ff-gmail' + CANAL_SUF,
  TOKEN_KEY: 'ff-gmail-token' + CANAL_SUF,
  ITENS: 'ff-gmail-itens' + CANAL_SUF,
  MARCADOR: 'FlowFire',
  FONTES: { entrada: 'Caixa de entrada, últimos 7 dias', marcador: 'Só o que eu marcar com “FlowFire”' },
  MAX: 200,            // e-mails por leitura
  GUARDA: 30,          // dias que uma proposta e os números já lidos ficam guardados
  REGRA: 1,            // mudou o leitor (js/emails.js)? Aumente: relê os e-mails recentes
  state: 'off',        // off | syncing | ok | needs-auth | offline | error
  erro: '', rodando: null, timer: null, falhas: 0, ultima: 0, m: null,

  supported() { return Drive.supported(); },
  info() { try { return JSON.parse(localStorage.getItem(this.KEY)) || {}; } catch (e) { return {}; } },
  setInfo(o) { try { localStorage.setItem(this.KEY, JSON.stringify({ ...this.info(), ...o })); } catch (e) { /* sem armazenamento */ } },
  ligado() { return this.supported() && !!this.info().on; },
  fonte() { return this.FONTES[this.info().fonte] ? this.info().fonte : 'entrada'; },
  dicaEmail() { return this.info().email || (Fire.user && Fire.user.email) || ''; },

  /* ---------- Propostas guardadas neste aparelho ---------- */
  dados() { if (!this._d) { try { this._d = JSON.parse(localStorage.getItem(this.ITENS)); } catch (e) { /* recomeça */ } if (!this._d || !Array.isArray(this._d.itens)) this._d = { itens: [], vistos: {} }; } return this._d; },
  guardar() { try { localStorage.setItem(this.ITENS, JSON.stringify(this.dados())); } catch (e) { /* memória cheia: o espaço é dos dados do app; relê na próxima vez */ } },
  lapides() { return (S.meta || {}).apagados || {}; },
  decidido(i) { const a = this.lapides(); return !i.volta && i.chaves.some(k => a[k]); },
  decidir(l) { const a = (S.meta = S.meta || {}).apagados = this.lapides(), t = Date.now(); l.forEach(i => { delete i.volta; i.chaves.forEach(k => { a[k] = t; }); }); },
  /* Desfeito aqui: volta para a revisão mesmo que outro aparelho ainda some o número antigo */
  devolver(l) { const a = this.lapides(); l.forEach(i => { i.volta = true; i.chaves.forEach(k => { delete a[k]; }); }); },
  /* Já está no app ou no Google Calendar que ele mostra? Mesmo dia, mesma hora (ou nenhuma) e nome parecido */
  jaTem(i) {
    if (!i.data || i.meu || i.volta) return '';
    const pal = s => new Set(Capture.norm(s).split(/[^a-z0-9]+/).filter(w => w.length > 3 && !/^(?:para|pagar|receber|entrega|retirar|pedido|confirmar|fatura|boleto|reuniao|consulta|sobre|com)$/.test(w))), meu = pal(i.titulo);
    const parece = (nome, hora) => { if (i.hora && hora && i.hora !== hora) return false; const o = pal(nome); if (!meu.size || !o.size) return Capture.norm(nome).trim() === Capture.norm(i.titulo).trim(); const c = [...meu].filter(w => o.has(w)).length; return c / Math.min(meu.size, o.size) >= (i.hora && i.hora === hora ? 0.5 : 0.75); };
    const g = GCal.noDia(i.data).find(e => (i.uid && e.id.replace(/^g\d+-/, '') === i.uid.replace(/@google\.com$/, '')) || parece(e.titulo, e.time)); if (g) return 'no Google Calendar';
    if (S.events.some(e => e.date === i.data && parece(e.title, e.time))) return 'no calendário';
    return S.tasks.some(x => x.dueDate === i.data && x.status !== 'cancelada' && parece(x.title, x.dueTime)) ? 'em Tarefas' : '';
  },
  /* Entrega e compromisso de um dia que já passou não são mais ação; conta e prazo continuam, como atrasados */
  passou(i) { return i.data && i.data < U.today() && (i.especie === 'entrega' || i.tipo === 'compromisso') && !i.meu; },
  pendentes() { return !this.ligado() ? [] : this.dados().itens.filter(i => !this.decidido(i) && !this.passou(i) && !this.jaTem(i)); },
  /* O que o Pacote precisa para revisar: a lista com a situação de cada item. aplicado/fora só valem se ainda estiverem na lista de decididos */
  g() {
    const itens = this.dados().itens;
    itens.forEach(i => { if (!this.decidido(i)) { delete i.aplicado; delete i.fora; } });
    return { id: 'gmail', mail: true, origem: 'texto', date: U.today(), time: U.nowTime(), partes: [], itens };
  },
  veio(i) { return { via: 'gmail', id: i.mail.id, item: i.id, em: i.mail.em ? new Date(i.mail.em).toISOString() : '', de: i.mail.de.nome, assunto: i.mail.assunto }; },
  mudou() { this.guardar(); this.paint(); },

  /* ---------- API ---------- */
  semNet() { const e = new Error('Sem internet. O que já foi lido continua aqui; os novos chegam quando ela voltar.'); e.offline = true; return e; },
  async api(path) {
    let r;
    try { r = await this.pedir(this.API + path); } catch (e) { throw e.needsAuth ? e : this.semNet(); }
    if (r.ok) return r.json();
    const d = (await r.json().catch(() => ({}))).error || {}, motivo = ((d.errors || [])[0] || {}).reason || '';
    const e = new Error(motivo === 'accessNotConfigured' || /has not been used|is disabled/i.test(d.message || '') ? 'A Gmail API não está ativada no projeto do Google Cloud.'
      : r.status === 429 || /rateLimit|quota/i.test(motivo) ? 'O Google pediu para esperar um pouco. Tenta de novo sozinho.'
      : r.status === 403 ? 'O Google não deu permissão para ler os e-mails. Desligue e ligue de novo, com a caixa marcada.' : 'Gmail: ' + (d.message || r.status));
    e.status = r.status; throw e;
  },
  busca() { return this.fonte() === 'marcador' ? `label:${this.MARCADOR} newer_than:${this.GUARDA}d` : 'in:inbox newer_than:7d -category:promotions -category:social -category:forums'; },

  /* ---------- Ler ---------- */
  sync({ interactive = false } = {}) {
    if (!this.ligado()) return Promise.resolve();
    if (this.rodando) return this.rodando;
    clearTimeout(this.timer); this.ultima = Date.now();
    return this.rodando = this.rodar(interactive).finally(() => { this.rodando = null; });
  },
  async rodar(interactive) {
    const vez = this.info().vez, vale = () => this.ligado() && this.info().vez === vez;   // desligou ou trocou de fonte no meio: não guarda nada
    this.setState('syncing');
    try {
      if (navigator.onLine === false) throw this.semNet();
      await this.getToken(interactive);
      const eu = String((await this.api('/profile')).emailAddress || ''); if (!vale()) return;
      if (this.info().email && this.info().email !== eu) this._d = { itens: [], vistos: {} };   // outra conta Google
      this.setInfo({ email: eu });
      const antes = new Set(this.pendentes().map(i => i.id));
      const cheio = await this.ler(vale); if (!vale()) return;
      this.erro = ''; this.falhas = 0; this.setInfo({ em: Date.now(), cheio });
      this.guardar(); this.setState('ok'); this.paint();
      const novos = this.pendentes().filter(i => !antes.has(i.id)).length;
      if (App.route === 'dashboard' && GCal.livre()) App.render();
      if (interactive) UI.toast(novos ? `${U.plural(novos, 'e-mail pede', 'e-mails pedem')} uma ação sua.` : 'Nenhum e-mail novo pede ação.', 'ok', novos ? { label: 'Conferir', onClick: () => this.janela() } : undefined);
    } catch (e) {
      if (!vale()) return;
      this.guardar(); this.erro = e.message; this.setState(e.needsAuth ? 'needs-auth' : e.offline ? 'offline' : 'error');
      if (App.route === 'dashboard' && GCal.livre()) App.render();
      if (interactive) UI.toast(e.message, 'error');
      if (!e.needsAuth) this.timer = setTimeout(() => this.auto(true), Math.min(600000, 60000 * 2 ** this.falhas++));
    }
  },
  /* Só os e-mails que ainda não foram lidos. true = havia mais do que cabe numa leitura */
  async ler(vale) {
    const d = this.dados(), limite = Date.now() - this.GUARDA * 86400000;
    if (d.regra !== this.REGRA) { d.vistos = {}; d.regra = this.REGRA; }
    for (const [id, em] of Object.entries(d.vistos)) if (em < limite) delete d.vistos[id];
    d.itens = d.itens.filter(i => i.mail.em > limite);
    const ids = []; let pg = '';
    do { const r = await this.api(`/messages?maxResults=100&q=${encodeURIComponent(this.busca())}${pg ? '&pageToken=' + encodeURIComponent(pg) : ''}`); ids.push(...(r.messages || []).map(m => m.id)); pg = r.nextPageToken; } while (pg && ids.length < this.MAX);
    const novos = ids.slice(0, this.MAX).filter(id => /^[\w-]+$/.test(id) && !d.vistos[id]), lidos = [];
    const um = async () => {
      for (let id; (id = novos.shift());) {
        const m = await this.api(`/messages/${id}?format=full`).catch(e => { if (e.status === 404) return null; throw e; });
        d.vistos[id] = Date.now(); if (!m) continue;
        try { const x = await Emails.abrir(m, a => this.api(`/messages/${id}/attachments/${encodeURIComponent(a)}`)), r = Emails.ler(x, { marcado: this.fonte() === 'marcador' }); if (r) lidos.push({ r, em: x.em }); }
        catch (e) { if (e.needsAuth || e.offline || e.status) { delete d.vistos[id]; throw e; } console.warn('E-mail ilegível', e.message); }
      }
    };
    try { const l = await Promise.allSettled([um(), um(), um(), um()]), ruim = l.find(x => x.status === 'rejected'); if (ruim) throw ruim.reason; }
    finally { if (vale()) lidos.sort((a, b) => a.em - b.em).forEach(x => this.entrar(x.r)); }   // caiu no meio: o que já foi lido vale
    return !!pg || ids.length > this.MAX;
  },
  chave(...p) { return 'gm-' + Fire.hash(p.join('|')).replace(':', '-'); },
  /* Uma proposta por assunto: outra mensagem da mesma conversa, ou o segundo aviso da mesma conta, não vira item novo */
  entrar(r) {
    const d = this.dados();
    if (r.cancela) { d.itens = d.itens.filter(i => i.uid !== r.cancela || this.decidido(i)); return; }
    const i = { ...r, id: U.uid(), sel: true, situacao: 'futuro', responsavel: '', repete: '', dias: [], trechos: [{ texto: r.trecho, rotulo: '' }] }; delete i.trecho;
    i.chaves = [this.chave('c', r.mail.thread, r.data)];
    if (r.especie === 'conta' && r.data && r.valor) i.chaves.push(this.chave('v', r.mail.de.end.split('@')[1], r.data, r.valor));
    if (r.uid) i.chaves.push(this.chave('u', r.uid, r.data, r.hora));
    const igual = d.itens.find(o => o.mail.id === r.mail.id || o.chaves.some(k => i.chaves.includes(k)));
    // Mudou o dia na mesma conversa: vale a mensagem mais nova, a não ser que a pessoa já tenha mexido na proposta
    const conversa = d.itens.filter(o => o.mail.thread === r.mail.thread && o !== igual), velho = conversa.some(o => o.mail.em > r.mail.em);
    if (!velho) d.itens = d.itens.filter(o => !conversa.includes(o) || this.decidido(o) || o.meu || o.volta);
    if (igual || velho || this.decidido(i)) return;
    if (d.itens.some(o => o.mail.thread === r.mail.thread)) i.pergunta = ['Você já tinha visto um e-mail desta conversa, com outro dia.', i.pergunta].filter(Boolean).join(' ');
    d.itens.push(i);
  },
  /* Ao abrir, ao voltar para o app, quando a internet volta e a cada 10 min com o app aberto */
  auto(ja) { if (this.ligado() && document.visibilityState === 'visible' && (ja === true || Date.now() - this.ultima > 300000)) this.sync(); },
  init() {
    if (!this.supported()) return;
    this.auto(true);
    setInterval(() => this.auto(), 600000);
    document.addEventListener('visibilitychange', () => this.auto());
    window.addEventListener('online', () => this.auto(this.state === 'offline'));
  },

  /* ---------- Ligar e desligar ---------- */
  async ligar() {
    try { await this.getToken(true); } catch (e) { return UI.toast(e.message, 'error'); }
    this.setInfo({ on: true, vez: U.uid() });
    await this.sync({ interactive: true });
    App.render();
  },
  desligar() {
    const n = this.pendentes().length;
    UI.confirm(`Desligar o Gmail neste aparelho?<br><br>O app para de ler e apaga daqui ${n ? `${n > 1 ? `as <strong>${n} propostas</strong> que você não aprovou` : 'a <strong>proposta</strong> que você não aprovou'} e ` : ''}o texto dos e-mails. O que você aprovou continua no app, e no Gmail nada muda.`, () => { this.apagar(); UI.toast('Gmail desligado.'); }, { title: 'Desligar o Gmail', okLabel: 'Desligar' });
  },
  apagar() {
    clearTimeout(this.timer); this.esquecerToken();
    try { localStorage.removeItem(this.KEY); localStorage.removeItem(this.ITENS); } catch (e) { /* ok */ }
    this._d = null; this.erro = ''; this.falhas = 0; this.ultima = 0; this.state = 'off'; if (this.m) this.m.close(); App.render();
  },
  trocarFonte(v) { this.setInfo({ fonte: v, vez: U.uid() }); this.dados().vistos = {}; this.guardar(); const antes = this.rodando; return Promise.resolve(antes).then(() => this.sync()); },

  /* ---------- Revisão ---------- */
  /* Linha em Hoje enquanto houver proposta; sem nenhuma, só aparece se faltar um toque (e um pedido do Google por vez) */
  /* Autorização vencida: em Hoje (sem nada para conferir) ou no alto da revisão */
  pedeToque: () => `<div class="gc-aviso">${U.icon('mail', 16)}<span>O Google pede um toque para continuar lendo o Gmail.</span><button class="btn sm ghost" data-act="gmSync">Continuar</button></div>`,
  linhaHoje() {
    const n = this.pendentes().length;
    if (n) return `<button class="cx-linha" data-act="gmVer">${U.icon('mail', 18)}<span><strong>${U.plural(n, 'e-mail pede', 'e-mails pedem')} ação</strong><small>Confira antes de entrar na agenda</small></span>${U.icon('right', 16)}</button>`;
    return this.state === 'needs-auth' && !GCal.aviso() ? this.pedeToque() : '';
  },
  janela(tudo) {
    if (this.m) this.m.close();
    const m = UI.modal({ title: 'E-mails que pedem ação', body: '<div class="gm-rev"></div>', onClose: () => { if (this.m === m) this.m = null; } });
    m.setFooter(''); m.tudo = !!tudo; this.m = m; this.paint();
  },
  paint() {
    const m = this.m; if (!m) return;
    const g = this.g(), p = this.pendentes(), box = m.el.querySelector('.gm-rev'), lista = l => `<ul class="rl-list">${l.join('')}</ul>`;
    if (!p.length && !m.tudo) return m.close();   // tudo resolvido
    const viu = g.itens.filter(i => !p.includes(i)).sort((a, b) => b.mail.em - a.mail.em).map(i => {
      if (i.aplicado) return this.existe(i) ? Pacote.itemHtml(i, g) : '';
      if (this.decidido(i)) return i.fora ? Pacote.itemHtml(i, g) : '';   // decidido em outro aparelho: aqui não há o que mostrar
      const onde = this.jaTem(i); return onde ? `<li class="rl-it off"><div class="rl-main"><span>${U.esc(i.titulo)}</span><small>já está ${onde}</small></div><div class="rl-ac"><button class="btn sm ghost" data-act="gmMostrar" data-it="${i.id}" aria-label="Mostrar mesmo assim: ${U.esc(i.titulo)}">Mostrar</button></div></li>` : '';
    }).filter(Boolean);
    const h = `${this.state === 'needs-auth' ? this.pedeToque() : ''}${p.length ? `<p class="muted small">Só entra o que você aprovar.</p>${lista(p.sort((a, b) => (a.data || '9').localeCompare(b.data || '9') || b.mail.em - a.mail.em).map(i => Pacote.itemHtml(i, g)))}` : '<p class="muted small">Nenhum e-mail pede ação agora.</p>'}
      ${viu.length ? `<details class="gm-viu" ${m.tudo ? 'open' : ''}><summary>Já resolvidos (${viu.length})</summary>${lista(viu)}</details>` : ''}`;
    if (m.h === h) return;
    const abertos = new Set([...box.querySelectorAll('details[open][data-k]')].map(d => d.dataset.k)); m.h = h; box.innerHTML = h;
    box.querySelectorAll('details[data-k]').forEach(d => { d.open = abertos.has(d.dataset.k); });
  },
  existe(i) { return [S.tasks, S.events, S.occurrences].some(l => l.some(x => x.veio && x.veio.item === i.id)); },
  link(id) { return /^[\w-]+$/.test(id || '') ? `https://mail.google.com/mail/?authuser=${encodeURIComponent(this.info().email || '')}#all/${id}` : ''; },
  linkHtml(id) { const u = this.info().sim ? '' : this.link(id); return u ? `<a class="link" target="_blank" rel="noopener" href="${U.esc(u)}">Abrir no Gmail</a>` : ''; },
  /* Embaixo de cada proposta: quem mandou (com o endereço: é o que denuncia golpe) e o e-mail como chegou */
  deHtml(i) {
    const m = i.mail, d = new Date(m.em);
    return `<div class="gm-de"><small>${U.icon('mail', 13)} Veio do Gmail, de <strong>${U.esc(m.de.nome)}</strong> (${U.esc(m.de.end)}), ${U.key(d) === U.today() ? 'hoje' : U.fmtShort(U.key(d))} às ${U.pad(d.getHours())}:${U.pad(d.getMinutes())}</small>
      ${i.especie === 'conta' && !i.aplicado ? '<small>Confira se conhece esse endereço antes de pagar.</small>' : ''}
      <details data-k="${i.id}"><summary>Ver o e-mail</summary><p><strong>${U.esc(m.assunto || 'Sem assunto')}</strong></p><p class="pre">${U.esc(m.texto || '(sem texto)')}${m.texto.length >= Emails.MAX_GUARDA ? '…' : ''}</p>${this.linkHtml(m.id)}</details></div>`;
  },

  /* ---------- Configurações ---------- */
  setState(s) {
    this.state = s;
    const el = document.getElementById('gm-st'); if (el) el.innerHTML = this.statusHtml(); this.paint();
    if (s !== 'syncing' && App.route === 'config' && GCal.livre()) App.render();
  },
  texto() {
    const i = this.info();
    if (this.state === 'syncing') return 'Lendo…';
    if (this.state === 'needs-auth') return 'O Google pede um toque para continuar: use Ler agora.';
    if (this.state === 'offline' || this.state === 'error') return this.erro;
    return i.em ? `Lido em ${U.fmtDateTime(new Date(i.em).toISOString())}${i.cheio ? `. Havia muitos: li os ${this.MAX} mais recentes` : ''}` : 'Ainda não lido';
  },
  statusHtml() { return `<span class="dot-${{ error: 'err', ok: 'ok' }[this.state] || 'wait'}"></span> ${U.esc(this.texto())}`; },
  section(dob) {
    if (!this.supported()) return '';
    const on = this.ligado(), n = this.pendentes().length;
    return dob(!on ? 'Desligado' : `Ligado${n ? `, ${n} para conferir` : ''}`)('gmail', 'Gmail', 'Mostra só os e-mails que pedem uma ação: conta a pagar, prazo, entrega, confirmação e convite com data. O resto continua no Gmail.', (on ? `
      ${this.info().email ? `<p class="small">${U.esc(this.info().email)}</p>` : ''}
      <p id="gm-st" role="status">${this.statusHtml()}</p>
      <div class="row-actions wrap"><button class="btn" data-act="gmSync">${U.icon('undo', 15)} Ler agora</button><button class="btn ghost" data-act="gmVer" data-tudo="1">Ver o que foi lido</button><button class="btn ghost danger-text" data-act="gmDesligar">Desligar</button></div>
      <div class="field gm-fonte"><label for="gm-fonte">Ler</label><select id="gm-fonte" data-change="gmFonte">${UI.opts(Object.entries(this.FONTES), this.fonte())}</select>
        <small class="hint">${this.fonte() === 'marcador' ? 'No Gmail, crie um marcador com o nome FlowFire e ponha nos e-mails que quer ver aqui. Todos eles aparecem para revisar.' : 'Promoções, Social e Fóruns ficam de fora.'}</small></div>
      <p class="muted small">Lê ao abrir o app e enquanto ele estiver aberto. Sem internet, o que já foi lido continua aqui.</p>` : `
      <ul class="gm-regras small"><li><strong>Só lê.</strong> Não envia, não apaga e não marca como lido.</li><li><strong>Nada entra sozinho.</strong> Você aprova, edita ou descarta cada um.</li>
        <li><strong>Lido neste aparelho, sem IA.</strong> Para a sua conta FlowFire vai só o que você aprovar, com o remetente e o assunto.</li></ul>
      <p class="muted small">A permissão do Google vale para o Gmail inteiro, porque não existe uma menor que mostre o texto. O FlowFire busca só a caixa de entrada dos últimos 7 dias, sem Promoções, Social e Fóruns; ligado, dá para limitar a um marcador.</p>
      <div class="row-actions wrap"><button class="btn primary" data-act="gmLigar">${U.icon('mail', 15)} Ligar ao Gmail</button></div>`)
      + `<p class="muted small">Desligar apaga daqui o que não foi aprovado. Para tirar também a permissão, abra as <a class="link" target="_blank" rel="noopener" href="https://myaccount.google.com/connections">conexões da sua conta Google</a>: isso desliga junto o Drive e o Google Calendar do FlowFire.</p>${this.simular ? this.simular() : ''}`);
  },
};

Object.assign(Actions, {
  gmLigar() { return Gmail.ligar(); },
  gmDesligar() { Gmail.desligar(); },
  gmSync() { return Gmail.sync({ interactive: true }); },
  gmVer({ tudo }) { Gmail.janela(tudo); },
  gmFonte(_, el) { const v = el.value; el.blur(); return Gmail.trocarFonte(v).then(() => { if (App.route === 'config') App.render(); }); },
  gmMostrar({ it }) { const i = Gmail.dados().itens.find(x => x.id === it); if (i) { i.volta = true; Gmail.mudou(); App.render(); } },
});
