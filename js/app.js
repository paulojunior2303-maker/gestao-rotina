'use strict';
/* Inicialização, navegação e delegação de eventos */
/* Menu lateral (no celular só o que não está na barra de baixo) e barra de baixo com o botão Gravar no meio */
const NAV_GROUPS = [
  ['Dia a dia', ['dashboard', 'gravacoes', 'tarefas', 'imprevistos']],
  ['Ajustes', ['config', 'guia']],
];
/* Barra de baixo (pedido do usuário): Hoje, Gravações, Gravar, Tarefas e Imprevistos.
   A agenda do dia (#agenda, relógio e linha do tempo) não tem botão: abre pela tela inicial ("Agenda"). */
const BOTTOM = ['dashboard', 'gravacoes', 'REC', 'tarefas', 'imprevistos'];
const routeVisible = id => id === 'agenda' || NAV_GROUPS.some(([, ids]) => ids.includes(id));
const navAtual = r => r === 'agenda' ? 'dashboard' : r;
/* Botão flutuante "+": o que ele cria depende da tela */
const FAB = {
  act(route) { const v = Views[route]; return v && v.fab ? (typeof v.fab === 'function' ? v.fab() : v.fab) : null; },
  render(route) {
    const el = document.getElementById('fab'); if (!el) return;
    const f = this.act(route);
    el.hidden = !f;
    if (f) { el.dataset.act = f.act; el.setAttribute('aria-label', f.label); el.title = f.label; Object.keys(el.dataset).filter(k => k !== 'act').forEach(k => delete el.dataset[k]); Object.assign(el.dataset, f.data || {}); }
  },
};

const App = {
  ui: {},
  route: 'dashboard',
  params: {},

  parseHash() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, qs] = h.split('?');
    // Endereços antigos (agenda semanal/mensal, reuniões, feedbacks…) caem na tela mais próxima
    if (path === 'semanal' || path === 'mensal') { this.route = 'agenda'; this.params = {}; return; }
    if (path === 'reunioes' || path === 'feedbacks') { this.route = 'gravacoes'; this.params = {}; return; }
    this.route = Views[path] && routeVisible(path) ? path : 'dashboard';
    if (this.route !== 'gravacoes') this.ui.gvId = null;
    this.params = Object.fromEntries(new URLSearchParams(qs || ''));
  },

  renderNav() {
    const occOpen = S.occurrences.filter(o => OPEN(o.status)).length;
    const late = S.tasks.filter(D.taskLate).length;
    const badge = id => id === 'imprevistos' && occOpen ? `<span class="nav-badge">${occOpen}</span>` : id === 'tarefas' && late ? `<span class="nav-badge">${late}</span>` : '';
    document.getElementById('nav').innerHTML = NAV_GROUPS.map(([g, ids]) => [g, ids.filter(routeVisible)]).filter(([, ids]) => ids.length).map(([g, ids]) => `<div class="nav-group"><span class="nav-g">${g}</span>${ids.map(id => `<a href="#${id}" class="${navAtual(this.route) === id ? 'active' : ''} ${BOTTOM.includes(id) ? 'in-bottom' : ''}"${navAtual(this.route) === id ? ' aria-current="page"' : ''}>${U.icon(Views[id].icon)}<span>${Views[id].nav}</span>${badge(id)}</a>`).join('')}</div>`).join('');
    const dv = typeof Drive !== 'undefined' && Drive.connected() ? Drive.state : '';
    const fv = typeof Fire !== 'undefined' && Fire.wanted() ? Fire.state : '';
    document.getElementById('menu-btn').classList.toggle('has-badge', occOpen + late > 0);
    document.getElementById('bottom-nav').innerHTML = BOTTOM.map(id => id === 'REC' ? `<button class="bn-rec ${Gravador.recording() ? 'on' : ''}" data-act="${Gravador.recording() ? 'gvTela' : 'gvRec'}" aria-label="${Gravador.recording() ? 'Abrir a gravação' : 'Gravar reunião ou feedback'}"><span class="bn-rec-c">${U.icon(Gravador.recording() ? 'stop' : 'mic', 24)}</span><span class="bn-rec-t">${Gravador.recording() ? Gravador.fmt(Gravador.elapsed()) : 'Gravar'}</span></button>` : `<a href="#${id}" class="${navAtual(this.route) === id ? 'active' : ''}"${navAtual(this.route) === id ? ' aria-current="page"' : ''}><span class="bn-ic">${U.icon(Views[id].icon, 20)}</span><span>${Views[id].bnav || Views[id].nav}</span>${badge(id)}</a>`).join('');
    FAB.render(this.route);
    const sub = document.getElementById('brand-sub'); if (sub) sub.textContent = (S.settings.empresa || '').trim() || 'Calma Pae!';
    document.getElementById('storage-status').innerHTML =
      fv === 'on' ? '<span class="dot-ok"></span> Sincronizado com a sua conta'
      : fv === 'syncing' || fv === 'loading' ? '<span class="dot-wait"></span> Sincronizando com a sua conta…'
      : fv === 'error' ? '<span class="dot-err"></span> Conta: erro ao sincronizar'
      : fv === 'needs-auth' ? '<span class="dot-wait"></span> Conta: entre de novo'
      : dv === 'ok' ? '<span class="dot-ok"></span> Sincronizado com o Google Drive'
      : dv === 'syncing' ? '<span class="dot-wait"></span> Sincronizando com o Google Drive…'
      : dv === 'needs-auth' ? '<span class="dot-wait"></span> Google Drive: toque em Sincronizar'
      : dv === 'error' ? '<span class="dot-err"></span> Google Drive: erro ao sincronizar'
      : Cloud.state === 'on' ? '<span class="dot-ok"></span> Dados salvos na sua conta (privados)'
      : Cloud.state === 'connecting' ? '<span class="dot-wait"></span> Conectando…'
      : Store.persistent ? `<span class="dot-ok"></span> Dados salvos neste ${Native.available() ? 'aparelho' : 'navegador'}`
      : '<span class="dot-err"></span> Sem onde salvar: você perde os dados ao fechar';
  },

  render(opts = {}) {
    Theme.apply();
    if (opts.resetScroll) document.body.classList.remove('fab-off');
    const view = Views[this.route];
    const root = document.getElementById('view');
    let focus = null;
    if (opts.keepFocus && document.activeElement && document.activeElement.dataset.input) {
      focus = { sel: `[data-input="${document.activeElement.dataset.input}"]`, pos: document.activeElement.selectionStart };
    }
    const scroll = window.scrollY;
    const top = document.querySelector('.topbar'), h1 = document.getElementById('page-title');
    top.classList.toggle('is-hero', !!view.hero);
    if (view.hero) h1.innerHTML = view.hero(); else h1.textContent = view.title;
    this.tick && this.tick();
    if (opts.resetScroll) { root.classList.remove('enter'); void root.offsetWidth; root.classList.add('enter'); }
    document.title = `${view.title} · FlowFire${CANAL_ENXUTO ? ' Enxuto' : ''}${CANAL_TESTE ? ' (TESTE)' : ''}`;
    const demo = Store.hasDemo() ? `<div class="alert a-yellow demo-banner">${U.icon('info')} <span>Há <strong>dados de demonstração</strong> carregados (marcados como EXEMPLO). Eles não representam sua operação.</span> <button class="btn sm ghost" data-act="demoRemove">Remover</button></div>` : '';
    const warn = Cloud.state === 'error' ? `<div class="alert a-red">${U.icon('alert')} <span>O app não conseguiu entrar na sua conta para salvar os dados. ${Store.persistent ? 'Por enquanto eles ficam só neste navegador.' : 'Você perde o que mudar até conseguir.'} Recarregue a página para tentar de novo.</span></div>`
      : Store.isPersistent() ? '' : `<div class="alert a-red">${U.icon('alert')} <span>Não há onde salvar os dados nesta visualização. ${Cloud.available() ? 'Entre na sua conta Claude para guardar os dados.' : 'Abra o app num navegador comum (Chrome, Edge, Firefox, Safari).'} Enquanto isso, faça um backup em Configurações → Exportar backup.</span></div>`;
    try {
      root.innerHTML = warn + Drive.banner() + demo + Gravador.barHtml() + view.render(this.params);
      if (view.mount) view.mount(root);
    } catch (e) {
      console.error(e);
      root.innerHTML = `<div class="alert a-red">${U.icon('alert')} Erro ao exibir esta tela: ${U.esc(e.message)}</div>`;
    }
    this.renderNav();
    if (opts.resetScroll) window.scrollTo(0, 0); else window.scrollTo(0, scroll);
    if (focus) { const el = root.querySelector(focus.sel); if (el) { el.focus(); try { el.setSelectionRange(focus.pos, focus.pos); } catch (e) { /* tipo sem seleção */ } } }
  },

  async init() {
    if (CANAL_TESTE) {   // marca visível: é a versão de teste
      document.body.classList.add('canal-teste');
      document.querySelector('.topbar').insertAdjacentHTML('afterbegin', `<span class="teste-tag" title="Versão de teste: dados separados do app oficial">${CANAL_ENXUTO ? 'ENXUTO' : 'TESTE'}</span>`);
    }
    if (Native.available()) { await Native.restore(); Native.init(); document.body.classList.add('native'); }
    Store.load();
    Theme.init();
    if (Cloud.available()) {
      document.getElementById('view').innerHTML = '<div class="loading"><span class="spinner"></span> Carregando seus dados…</div>';
      this.renderNav();
      await Cloud.init();
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Cloud.pull(); });
    }
    this.parseHash();
    window.addEventListener('hashchange', () => { this.parseHash(); this.closeMenu(); this.render({ resetScroll: true }); });
    // O "+" sai da frente enquanto a pessoa rola para baixo (não cobre os botões da lista);
    // volta ao rolar para cima, no fim da página ou ao trocar de tela
    let lastY = 0;
    window.addEventListener('scroll', () => {
      const y = window.scrollY, fim = y + innerHeight >= document.documentElement.scrollHeight - 40;
      if (y > lastY + 4 && y > 60 && !fim) document.body.classList.add('fab-off');
      else if (y < lastY - 4 || fim || y <= 60) document.body.classList.remove('fab-off');
      lastY = y;
    }, { passive: true });
    // Tocar de novo na tela atual (menu ou barra de baixo) volta para a lista dela
    document.addEventListener('click', e => {
      const l = e.target.closest && e.target.closest('#nav a, #bottom-nav a');
      if (l && l.getAttribute('href') === '#dashboard') this.ui.inicio = 'hoje';   // o botão "Hoje" sempre abre a aba Hoje
      if (!l || l.getAttribute('href') !== '#' + this.route) return;
      this.ui.gvId = null; this.closeMenu(); this.render({ resetScroll: true });
    });

    // Delegação de eventos: data-act (clique), data-change, data-input, data-submit
    document.addEventListener('click', e => {
      const el = e.target.closest('[data-act]');
      if (!el || el.disabled) return;
      const fn = Actions[el.dataset.act];
      if (fn) { e.preventDefault(); fn({ ...el.dataset }, el, e); }
    });
    // Teclado: Enter ou Espaço no que se comporta como botão (linhas de lista, arcos do relógio)
    document.addEventListener('keydown', e => {
      const el = e.target.matches && e.target.matches('[role=button][data-act]:not(button)') ? e.target : null;
      if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); }
    });
    document.addEventListener('change', e => {
      const el = e.target.closest('[data-change]');
      if (el && Actions[el.dataset.change]) Actions[el.dataset.change]({ ...el.dataset }, el, e);
    });
    let inputTimer;
    document.addEventListener('input', e => {
      const el = e.target.closest('[data-input]');
      if (!el || !Actions[el.dataset.input]) return;
      clearTimeout(inputTimer); inputTimer = setTimeout(() => Actions[el.dataset.input]({ ...el.dataset }, el, e), 250);
    });
    document.addEventListener('submit', e => {
      const f = e.target.closest('[data-submit]');
      if (!f) return;
      e.preventDefault();
      if (Actions[f.dataset.submit]) Actions[f.dataset.submit]({ ...f.dataset }, f, e);
    });

    document.getElementById('menu-btn').addEventListener('click', () => this.openMenu());
    document.getElementById('backdrop').addEventListener('click', () => this.closeMenu());
    // Celular: arrastar da borda esquerda abre o menu; arrastar para a esquerda fecha
    let sx = null, sy = 0;
    document.addEventListener('touchstart', e => { const t = e.touches[0]; sx = (t.clientX < 24 || document.body.classList.contains('menu-open')) && !document.querySelector('.modal-wrap') ? t.clientX : null; sy = t.clientY; }, { passive: true });
    document.addEventListener('touchend', e => {
      if (sx === null) return;
      const t = e.changedTouches[0], dx = t.clientX - sx, dy = Math.abs(t.clientY - sy); sx = null;
      if (dy > 60) return;
      if (dx > 60 && !document.body.classList.contains('menu-open')) this.openMenu();
      else if (dx < -60 && document.body.classList.contains('menu-open')) this.closeMenu();
    }, { passive: true });

    // Relógio e atualização periódica (status "agora"/"atrasada")
    // Relógio do topo: na tela inicial mostra a hora (a data já está no título); nas outras, dia e hora
    const tick = this.tick = () => {
      const now = new Date(), s = now.toLocaleTimeString('pt-BR');
      const hero = document.querySelector('.topbar').classList.contains('is-hero'), estreito = window.innerWidth <= 640;
      document.getElementById('top-clock').textContent = hero ? (estreito ? s.slice(0, 5) : s) : `${U.WD_SHORT[now.getDay()]}, ${U.fmtShort(U.today())} · ${s.slice(0, 5)}`;
    };
    tick(); setInterval(tick, 1000);
    let lastMin = U.nowMin(), lastDay = U.today();
    setInterval(() => {
      const m = U.nowMin();
      if (m === lastMin) return;
      lastMin = m;
      // Virou o dia com o app aberto: a tela inicial volta para Hoje, no dia novo (senão o "+" anotaria em ontem)
      if (U.today() !== lastDay) { const c = this.ui.cal && this.ui.cal.home; if (c && c.sel === lastDay) delete this.ui.cal.home; this.ui.inicio = 'hoje'; }
      const busy = document.querySelector('.modal-wrap') || (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName));
      if (!busy && Fire.pendingRender) { Fire.pendingRender = false; this.render(); }
      if (!busy && ['dashboard', 'agenda'].includes(this.route)) this.render();
      if (U.today() !== lastDay) { lastDay = U.today(); if (!busy) this.render(); }
    }, 5000);

    document.body.classList.add('intro');
    this.render();
    setTimeout(() => document.body.classList.remove('intro'), 1600);
    if (Native.available()) { Reminders.initNative(); Updater.check(); } else Reminders.webLoop();
    Drive.auto();
    Fire.init();
    Gravador.init();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Drive.auto(); });
    // Tarefas em colunas no computador e em lista no celular: refaz a tela ao cruzar a largura de 901 px
    if (window.matchMedia) matchMedia('(min-width: 901px)').addEventListener('change', () => { if (this.route === 'tarefas' && !document.querySelector('.modal-wrap')) this.render(); });
    if (!CANAL_TESTE && 'serviceWorker' in navigator && location.protocol.startsWith('http') && !Cloud.available() && !Native.available()) navigator.serviceWorker.register('sw.js').catch(() => {});
  },
  go(route) { if (this.route === route) this.render({ resetScroll: true }); else location.hash = '#' + route; },
  openMenu() { document.body.classList.add('menu-open'); },
  closeMenu() { document.body.classList.remove('menu-open'); },
};

/* Tema claro/escuro (Configurações → Aparência) */
const Theme = {
  mq: window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null,
  current() {
    const t = (S && S.settings && S.settings.theme) || 'escuro';
    return t === 'escuro' || (t === 'auto' && this.mq && this.mq.matches) ? 'dark' : 'light';
  },
  apply() {
    const t = this.current();
    if (document.documentElement.dataset.theme !== t) document.documentElement.dataset.theme = t;
    // "Sol forte": tema claro com contraste alto, para ler na rua (pedido do usuário)
    const sol = ((S && S.settings && S.settings.theme) || '') === 'sol';
    if ((document.documentElement.dataset.contraste === 'alto') !== sol) { if (sol) document.documentElement.dataset.contraste = 'alto'; else delete document.documentElement.dataset.contraste; }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#0e0c13' : sol ? '#ffffff' : '#f5f3f9');
    // iPhone na Tela de Início: letras brancas na barra de status só no tema escuro (no claro, letras escuras)
    const ios = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (ios) ios.setAttribute('content', t === 'dark' ? 'black-translucent' : 'default');
  },
  init() {
    this.apply();
    if (this.mq) {
      const onChange = () => { if (S.settings.theme === 'auto') this.apply(); };
      if (this.mq.addEventListener) this.mq.addEventListener('change', onChange); else if (this.mq.addListener) this.mq.addListener(onChange);
    }
  },
};

/* Salva e redesenha a tela atual */
function commit() { Store.save(); App.render(); }

Actions.openMenu = () => App.openMenu();
Actions.goAgenda = ({ d }) => { App.ui.agendaDate = d; App.go('agenda'); };
Actions.goTasks = ({ status, period }) => { App.ui.taskF = { q: '', status, priority: '', category: '', period: period || '', from: '', to: '' }; App.go('tarefas'); };

document.addEventListener('DOMContentLoaded', () => App.init());
