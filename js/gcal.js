'use strict';
/* Google Calendar (issue #2, Fase 8), sem mão dupla:
   - ENVIA para um calendário só do app ("FlowFire") as tarefas, reuniões e compromissos com dia E horário: título, início e fim. Observações, nomes e atas não saem.
     A permissão (calendar.app.created) não deixa o app escrever em nenhum outro calendário. O que for mudado lá num item do app volta a ser como está no app.
   - Só APAGA do Google com prova: o item existe aqui e perdeu dia/horário (ou foi cancelado), ou está na lista de apagados (S.meta.apagados).
     Item que este aparelho simplesmente não conhece fica quieto: aparelho novo, vazio ou atrasado não limpa o calendário.
   - LÊ os eventos dos outros calendários da pessoa e mostra junto com o dia, só leitura. Ficam numa cópia à parte (LIDOS): nunca em S, na conta, no backup ou na IA.
   - A ligação vale por aparelho (localStorage). O número do evento sai do id do item, então dois aparelhos não duplicam. */
const GCal = {
  ...GoogleAuth,
  SERVICO: 'Google Calendar',
  ESCOPOS: ['calendar.app.created', 'calendar.calendarlist.readonly', 'calendar.events.readonly'].map(s => 'https://www.googleapis.com/auth/' + s),
  API: 'https://www.googleapis.com/calendar/v3',
  KEY: 'ff-gcal' + CANAL_SUF,
  TOKEN_KEY: 'ff-gcal-token' + CANAL_SUF,
  NOME: 'FlowFire' + (CANAL_TESTE ? ' (teste)' : ''),
  MARCA: `[flowfire:${CANAL_TESTE ? 'teste' : 'oficial'}]`,   // na descrição do calendário: acha o certo mesmo se a pessoa trocar o nome
  LIDOS: 'ff-gcal-lidos' + CANAL_SUF,
  FUTURO: 92,         // dias para a frente que são lidos
  PASSADO: 30,        // dias para trás que são enviados e conferidos
  DUR: 30,            // sem duração definida
  state: 'off',       // off | syncing | ok | needs-auth | error
  erro: '', espera: false, rodando: null, denovo: false, timer: null, falhas: 0, ultima: 0, lidoEm: 0, dias: null,

  supported() { return Drive.supported(); },
  info() { try { return JSON.parse(localStorage.getItem(this.KEY)) || {}; } catch (e) { return {}; } },
  setInfo(o) { try { localStorage.setItem(this.KEY, JSON.stringify({ ...this.info(), ...o })); } catch (e) { /* sem armazenamento */ } },
  ligado() { return this.supported() && !!this.info().on; },
  dicaEmail() { return this.info().email || (Fire.user && Fire.user.email) || ''; },

  /* ---------- Itens do app → eventos ---------- */
  /* O Google aceita só 0-9 e a-v no número do evento: o id do item vai em hexadecimal */
  evId(id) { return 'ff' + [...new TextEncoder().encode(String(id))].map(b => b.toString(16).padStart(2, '0')).join(''); },
  evento(id, titulo, dia, hora, dur) {
    const d = U.parse(dia), ini = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, U.toMin(hora)), fim = new Date(ini.getTime() + dur * 60000);
    const t = x => ({ dateTime: `${U.key(x)}T${U.pad(x.getHours())}:${U.pad(x.getMinutes())}:00`, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    return { id: this.evId(id), status: 'confirmed', summary: titulo.replace(/\s+/g, ' ').trim().slice(0, 500) || 'Sem título', start: t(ini), end: t(fim), reminders: { useDefault: false, overrides: [] } };   // quem avisa é o app
  },
  /* número do evento → evento, ou null quando o item existe mas não deve estar no Google */
  desejados() {
    const m = new Map();
    S.tasks.forEach(x => m.set(this.evId(x.id), !x.demo && x.dueDate && x.dueTime && x.status !== 'cancelada'
      ? this.evento(x.id, (x.status === 'concluida' ? '✓ ' : '') + x.title, x.dueDate, x.dueTime, Number(x.dur) || this.DUR) : null));
    S.events.forEach(e => m.set(this.evId(e.id), !e.demo && e.date && e.time ? this.evento(e.id, e.title, e.date, e.time, this.DUR) : null));
    return m;
  },
  igual(a, b) { const t = x => Date.parse((x || {}).dateTime); return a.summary === b.summary && t(a.start) === t(b.start) && t(a.end) === t(b.end); },
  assinatura() { return Fire.hash(JSON.stringify([[...this.desejados()], Object.keys((S.meta || {}).apagados || {})])); },

  /* ---------- API ---------- */
  async api(path, method = 'GET', body) {
    let r;
    try { r = await this.pedir(this.API + path, { method, ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) }); }
    catch (e) { if (e.needsAuth) throw e; throw new Error('Sem conexão com o Google. Tenta de novo sozinho.'); }
    if (r.ok) return r.status === 204 ? null : r.json();
    const d = (await r.json().catch(() => ({}))).error || {}, motivo = ((d.errors || [])[0] || {}).reason || '';
    const e = new Error(motivo === 'accessNotConfigured' || /has not been used|is disabled/i.test(d.message || '') ? 'A Google Calendar API não está ativada no projeto do Google Cloud.'
      : r.status === 429 || /rateLimit|quota/i.test(motivo) ? 'O Google pediu para esperar um pouco. Tenta de novo sozinho.'
      : r.status === 403 ? 'O Google não deu permissão. Desligue e ligue de novo, com todas as caixas marcadas.' : 'Google Calendar: ' + (d.message || r.status));
    e.status = r.status; throw e;
  },
  async paginas(path) {
    const out = []; let pg = '';
    do { const d = await this.api(path + (pg ? '&pageToken=' + encodeURIComponent(pg) : '')); out.push(...(d.items || [])); pg = d.nextPageToken; } while (pg);
    return out;
  },
  cal(id) { return '/calendars/' + encodeURIComponent(id); },

  /* ---------- Sincronização ---------- */
  /* A Conta FlowFire vem antes: com ela atrasada, este aparelho pode ter uma versão velha dos itens */
  contaEmDia() { return !Fire.wanted() || (Fire.state === 'on' && !Fire.pendente); },
  sync({ interactive = false } = {}) {
    if (!this.ligado()) return Promise.resolve();
    clearTimeout(this.timer);
    if (this.rodando) { this.denovo = true; return this.rodando; }
    this.ultima = Date.now();
    return this.rodando = this.rodar(interactive).finally(() => { this.rodando = null; if (this.denovo) { this.denovo = false; this.schedule(800); } });
  },
  async rodar(interactive) {
    this.setState('syncing');
    try {
      await this.getToken(interactive);
      const cals = await this.paginas('/users/me/calendarList?showHidden=true&maxResults=250');
      const eu = (cals.find(c => c.primary) || {}).id || '';
      if (!this.ligado()) return;
      if (this.info().email !== eu) this.setInfo({ email: eu, calId: '', sumiu: false });   // outra conta Google
      if (interactive || Date.now() - this.lidoEm > 60000) await this.ler(cals);
      this.espera = !this.contaEmDia();
      if (!this.espera) await this.enviar(cals);
      this.erro = ''; this.falhas = 0;
      this.setInfo({ em: Date.now() });
      this.setState('ok');
      if (this.espera) this.timer = setTimeout(() => this.contaEmDia() ? this.sync() : this.aguardar(), 5000);
    } catch (e) {
      if (!this.ligado()) return;
      this.erro = e.message; this.setState(e.needsAuth ? 'needs-auth' : 'error');
      if (!e.needsAuth) this.timer = setTimeout(() => this.sync(), Math.min(600000, 60000 * 2 ** this.falhas++));   // 1, 2, 4… até 10 min
    }
  },

  /* ---------- Eventos do Google (só leitura) ---------- */
  nosso(c) { return c.accessRole === 'owner' && (c.description || '').includes(this.MARCA); },
  /* Começam à vista os calendários da própria pessoa; os que ela só acompanha (feriados, de outras pessoas) ela marca se quiser */
  mostra(c) { const m = this.info().mostrar || {}; return c.id in m ? m[c.id] : c.dono; },
  async ler(cals) {
    const lista = cals.filter(c => !this.nosso(c) && c.accessRole !== 'freeBusyReader').map(c => ({ id: c.id, nome: c.primary ? 'Minha agenda' : c.summaryOverride || c.summary || 'Calendário', dono: c.accessRole === 'owner' }));
    this.setInfo({ cals: lista });
    const ver = [...lista.filter(c => this.mostra(c)), ...cals.filter(c => this.nosso(c)).map(c => ({ id: c.id, nome: this.NOME, nosso: true }))];   // no do app, só o que a pessoa criou à mão lá
    const t = U.today(), per = `timeMin=${encodeURIComponent(U.parse(U.addDays(t, -this.PASSADO)).toISOString())}&timeMax=${encodeURIComponent(U.parse(U.addDays(t, this.FUTURO)).toISOString())}`;
    const out = (await Promise.all(ver.map(async (c, n) => {
      const evs = await this.paginas(`${this.cal(c.id)}/events?singleEvents=true&orderBy=startTime&maxResults=2500&${per}`).catch(e => { if (e.status === 403 || e.status === 404) return []; throw e; });
      return evs.filter(e => !(c.nosso && /^ff([0-9a-f]{2})+$/.test(e.id)) && e.status !== 'cancelled' && e.start && e.end && e.eventType !== 'workingLocation'
        && !(e.attendees || []).some(a => a.self && a.responseStatus === 'declined'))
        .map(e => ({ id: `g${n}-${String(e.id).replace(/[^\w-]/g, '')}`, cal: c.nome, titulo: (e.summary || 'Sem título').slice(0, 200), ...(e.start.date ? { s: e.start.date, e: e.end.date } : { s: Date.parse(e.start.dateTime), e: Date.parse(e.end.dateTime) }),
          ...(e.location ? { local: e.location.slice(0, 200) } : {}), ...(e.transparency === 'transparent' ? { livre: 1 } : {}), link: e.htmlLink || '' }));
    }))).flat();
    if (!this.ligado()) return;
    this.lidoEm = Date.now();
    this.guardarLidos(out);
  },
  guardarLidos(l) {
    const novo = JSON.stringify(l), antes = JSON.stringify(this.lidos());
    if (novo === antes) return;
    this._lidos = l; this.dias = null;
    try { localStorage.setItem(this.LIDOS, novo); } catch (e) { try { localStorage.removeItem(this.LIDOS); } catch (x) { /* ok */ } }   // memória cheia: o espaço é dos dados do app
    Widget.agendar();
    if (['dashboard', 'tarefas'].includes(App.route) && this.livre()) App.render();
  },
  lidos() { if (!this._lidos) { try { this._lidos = JSON.parse(localStorage.getItem(this.LIDOS)) || []; } catch (e) { this._lidos = []; } } return this._lidos; },
  /* Eventos de um dia: { id, titulo, time, end, … }. Dia inteiro: time vazio. Passou da meia-noite: aparece em cada dia, com o trecho dele */
  noDia(k) {
    if (!this.dias) {
      this.dias = {};
      if (this.ligado()) for (const e of this.lidos()) {
        const inteiro = typeof e.s === 'string', a = inteiro ? e.s : U.key(new Date(e.s)), z = inteiro ? U.addDays(e.e, -1) : U.key(new Date(Math.max(e.s, e.e - 1)));
        const hora = x => { const d = new Date(x); return U.fromMin(d.getHours() * 60 + d.getMinutes()); };
        for (const d of U.daysInRange(a, z < a ? a : z).slice(0, 130)) {
          const time = inteiro || (d > a && d < z) ? '' : d === a ? hora(e.s) : '00:00';
          (this.dias[d] = this.dias[d] || []).push({ ...e, time, end: !time ? '' : d < z || U.key(new Date(e.e)) > d ? '23:59' : hora(e.e) });
        }
      }
    }
    return this.dias[k] || [];
  },
  /* Horários realmente ocupados (o Google deixa marcar um evento como "livre") */
  ocupados(k) { return this.noDia(k).filter(e => e.time && !e.livre && e.end > e.time).map(e => ({ id: e.id, title: e.titulo, start: e.time, end: e.end })); },
  ver(id) {
    const e = this.lidos().find(x => x.id === id); if (!e) return;
    const inteiro = typeof e.s === 'string', a = inteiro ? e.s : U.key(new Date(e.s)), z = inteiro ? U.addDays(e.e, -1) : U.key(new Date(e.e)), h = x => new Date(x).toTimeString().slice(0, 5);
    const quando = inteiro ? (z > a ? `${U.fmtLong(a)} até ${U.fmtLong(z)}` : `${U.fmtLong(a)}, dia todo`) : a === z ? `${U.fmtLong(a)}, das ${h(e.s)} às ${h(e.e)}` : `${U.fmtLong(a)}, ${h(e.s)}, até ${U.fmtLong(z)}, ${h(e.e)}`;
    UI.modal({
      title: e.titulo,
      body: `<p class="muted">${quando}</p>${e.local ? `<p class="pre">${U.esc(e.local)}</p>` : ''}<p class="muted small">Do Google Calendar (${U.esc(e.cal)}). Para mudar, abra no Google.</p>`,
      footer: /^https:\/\/(www|calendar)\.google\.com\//.test(e.link) ? `<span class="grow"></span><a class="btn primary" target="_blank" rel="noopener" href="${U.esc(e.link)}">${U.icon('calendar', 15)} Abrir no Google</a>` : '',
    });
  },
  /* Linha do tempo de Hoje e Mês: só aparece quando falta um toque da pessoa */
  aviso() {
    if (!this.ligado()) return '';
    const sumiu = this.info().sumiu;
    if (this.state !== 'needs-auth' && !sumiu) return '';
    const em = this.info().em;
    return `<div class="gc-aviso">${U.icon('calendar', 16)}<span>${sumiu ? 'O calendário do FlowFire foi apagado no Google.' : `Google Calendar${em ? ` atualizado em ${U.fmtDateTime(new Date(em).toISOString())}` : ' parado'}.`}</span>
      ${sumiu ? '<button class="btn sm ghost" data-act="cfgJump" data-id="gcal">Ver</button>' : '<button class="btn sm ghost" data-act="gcSync">Atualizar</button>'}</div>`;
  },

  aguardar() { clearTimeout(this.timer); this.timer = setTimeout(() => this.contaEmDia() ? this.sync() : this.aguardar(), 5000); },
  async enviar(cals) {
    const i = this.info();
    if (i.sumiu) return;
    const nosso = cals.find(c => this.nosso(c));
    let calId = nosso ? nosso.id : i.calId;
    if (!calId) calId = (await this.api('/calendars', 'POST', { summary: this.NOME, description: `Criado pelo app FlowFire com o que tem dia e horário. Mude no app: o que for alterado aqui volta a ser como está lá. ${this.MARCA}` })).id;
    this.setInfo({ calId });
    const desde = U.addDays(U.today(), -this.PASSADO), evs = this.cal(calId) + '/events';
    let la;
    try { la = await this.paginas(`${evs}?maxResults=2500&timeMin=${encodeURIComponent(U.parse(desde).toISOString())}`); }
    catch (e) { if (e.status !== 404 && e.status !== 410) throw e; this.setInfo({ calId: '', sumiu: true }); return; }   // a pessoa apagou o calendário: não recria sozinho
    const sig = this.assinatura(), quero = this.desejados(), apagados = new Set(Object.keys((S.meta || {}).apagados || {}).map(id => this.evId(id))), tem = new Set();
    const put = ev => this.api(`${evs}/${ev.id}`, 'PUT', ev);
    for (const r of la) {
      tem.add(r.id);
      const ev = quero.get(r.id);
      if (ev) { if (!this.igual(ev, r)) await put(ev); }
      else if (ev === null || apagados.has(r.id)) await this.api(`${evs}/${r.id}`, 'DELETE').catch(e => { if (e.status !== 404 && e.status !== 410) throw e; });
    }
    for (const ev of quero.values()) {
      if (!ev || tem.has(ev.id) || ev.start.dateTime < desde) continue;
      await this.api(evs, 'POST', ev).catch(e => { if (e.status !== 409) throw e; return put(ev); });   // 409: já existe fora do período ou foi apagado lá; o PUT traz de volta
    }
    this.setInfo({ sig });
  },
  /* Depois de cada alteração, só se mudou algo que vai para o Google */
  schedule(ms = 4000) {
    if (!S || !this.ligado() || this.state === 'needs-auth') return;
    if (ms === 4000 && this.info().sig === this.assinatura()) return;
    if (this.state === 'error') return;   // a nova tentativa já está marcada
    clearTimeout(this.timer); this.timer = setTimeout(() => this.sync(), ms);
  },
  /* Ao abrir, ao voltar para o app, quando a internet volta e a cada 10 min com o app aberto */
  auto() { if (this.ligado() && document.visibilityState === 'visible' && Date.now() - this.ultima > 60000) this.sync(); },
  init() {
    if (!this.supported()) return;
    this.auto();
    setInterval(() => this.auto(), 600000);
    document.addEventListener('visibilitychange', () => this.auto());
    window.addEventListener('online', () => { if (this.state === 'error') this.sync(); else this.auto(); });
  },

  /* ---------- Ligar e desligar ---------- */
  async ligar() {
    try { await this.getToken(true); } catch (e) { return UI.toast(e.message, 'error'); }
    this.setInfo({ on: true }); this.dias = null;
    await this.sync({ interactive: true });
    if (this.state === 'ok') UI.toast(`Google Calendar ligado. O que tem dia e horário aparece lá no calendário "${this.NOME}".`);
    else UI.toast(this.erro, 'error');
  },
  desligar() {
    const m = UI.modal({
      title: 'Desligar o Google Calendar?',
      body: `<p>Este aparelho para de enviar e de mostrar os eventos do Google. Suas tarefas e compromissos continuam no app.</p>
        ${this.info().calId ? `<label class="check gc-cal"><input type="checkbox" name="apagar"> <span>Apagar também o calendário "${this.NOME}" do Google, com tudo o que há nele</span></label>` : ''}`,
      footer: '<span class="grow"></span><button class="btn ghost" data-no>Cancelar</button><button class="btn primary" data-yes>Desligar</button>',
    });
    m.el.querySelector('[data-no]').onclick = () => m.close();
    m.el.querySelector('[data-yes]').onclick = async () => {
      const c = m.el.querySelector('[name=apagar]'), apagar = c && c.checked, { calId } = this.info();
      m.close();
      if (apagar) {
        try { await this.getToken(true); await this.rodando; await this.api(this.cal(calId), 'DELETE'); }
        catch (e) { if (e.status !== 404 && e.status !== 410) return UI.toast('Não consegui apagar o calendário, então continua ligado. ' + e.message, 'error'); }
      }
      clearTimeout(this.timer); this.esquecerToken();
      try { localStorage.removeItem(this.KEY); localStorage.removeItem(this.LIDOS); } catch (e) { /* ok */ }
      this._lidos = null; this.dias = null; this.lidoEm = 0;
      this.erro = ''; this.espera = false; this.falhas = 0; this.state = 'off'; Widget.agendar(); App.render();
      UI.toast(apagar ? 'Google Calendar desligado e calendário apagado.' : 'Google Calendar desligado.');
    };
  },

  /* ---------- Interface ---------- */
  setState(s) {
    const antes = this.fixo; if (s !== 'syncing') this.fixo = s;   // último estado que não é "atualizando"
    this.state = s;
    const el = document.getElementById('gc-st'); if (el) el.innerHTML = this.statusHtml();
    if (s !== 'syncing' && this.livre() && (App.route === 'config' || (s !== antes && [s, antes].includes('needs-auth') && ['dashboard', 'tarefas'].includes(App.route)))) App.render();
  },
  /* Pode redesenhar a tela sem atrapalhar quem está digitando ou com uma janela aberta? */
  livre() { const a = document.activeElement; return !document.querySelector('.modal-wrap') && !(a && ['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName)); },
  texto() {
    const i = this.info();
    if (this.state === 'syncing') return 'Atualizando…';
    if (this.state === 'needs-auth') return 'O Google pede um toque para continuar: use Atualizar agora.';
    if (this.state === 'error') return this.erro;
    if (i.sumiu) return `O calendário "${this.NOME}" foi apagado no Google. O envio está parado.`;
    if (this.espera) return 'Esperando a Conta FlowFire ficar em dia para enviar.';
    return i.em ? `Atualizado em ${U.fmtDateTime(new Date(i.em).toISOString())}` : 'Ainda não atualizado';
  },
  statusHtml() { const cor = this.state === 'error' ? 'err' : this.state === 'ok' && !this.info().sumiu && !this.espera ? 'ok' : 'wait'; return `<span class="dot-${cor}"></span> ${U.esc(this.texto())}`; },
  section(g) {
    if (!this.supported()) return '';
    const on = this.ligado();
    return g(on ? 'Ligado' : 'Desligado')('gcal', 'Google Calendar',
      `Seus compromissos nos dois lugares: o que tem dia e horário no app aparece no Google, num calendário separado chamado "${this.NOME}", e os eventos do Google aparecem aqui.`, on ? `
      ${this.info().email ? `<p class="small">${U.esc(this.info().email)}</p>` : ''}
      <p id="gc-st" role="status">${this.statusHtml()}</p>
      <div class="row-actions wrap">
        ${this.info().sumiu ? `<button class="btn primary" data-act="gcRecriar">${U.icon('plus', 15)} Criar o calendário de novo</button>` : ''}
        <button class="btn" data-act="gcSync">${U.icon('undo', 15)} Atualizar agora</button>
        <button class="btn ghost danger-text" data-act="gcDesligar">Desligar</button>
      </div>
      ${(this.info().cals || []).length ? `<h4>Mostrar no app</h4><p class="muted small">Só leitura: para mudar um evento do Google, abra no Google.</p>
      ${this.info().cals.map(c => `<label class="check gc-cal"><input type="checkbox" data-change="gcCal" data-id="${U.esc(c.id)}" ${this.mostra(c) ? 'checked' : ''}> <span>${U.esc(c.nome)}</span></label>`).join('')}` : ''}
      <p class="muted small">Para mudar um item do FlowFire, mude no app: o que for alterado no Google volta a ser como está aqui.</p>` : `
      <p class="small">Vão só o título e o horário. Observações, nomes da equipe e atas ficam no app. O app não consegue mudar os seus outros calendários.</p>
      <div class="row-actions wrap"><button class="btn primary" data-act="gcLigar">${U.icon('calendar', 15)} Ligar ao Google Calendar</button></div>
      ${Native.available() ? '' : '<p class="muted small">No navegador, o Google pede um toque para renovar a autorização de tempos em tempos.</p>'}`);
  },
};

Object.assign(Actions, {
  gcLigar() { return GCal.ligar(); },
  gcDesligar() { GCal.desligar(); },
  gcSync() { return GCal.sync({ interactive: true }); },
  gcView({ id }) { GCal.ver(id); },
  gcCal({ id }, el) { el.blur(); GCal.setInfo({ mostrar: { ...(GCal.info().mostrar || {}), [id]: el.checked } }); GCal.lidoEm = 0; return GCal.sync(); },
  gcRecriar() { GCal.setInfo({ sumiu: false, calId: '' }); return GCal.sync({ interactive: true }); },
});
