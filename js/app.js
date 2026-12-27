'use strict';
/* Inicialização, navegação e delegação de eventos */
/* Menu lateral (só no computador) e barra de baixo (só no celular), issue #2, Fase 4.
   Barra: Hoje · Tarefas · + · Gravações, cada uma com um trabalho só. Configurações abre pela engrenagem do topo (no computador, pelo menu).
   A Agenda é a linha do tempo dentro de Hoje; o histórico de imprevistos (#imprevistos) abre a partir de Hoje. */
const NAV_GROUPS = [
  ['Dia a dia', ['dashboard', 'tarefas', 'gravacoes']],
  ['', ['config']],
];
/* 'ADD' é o lugar do "+": o botão é o #fab, que no celular fica no meio da barra */
const BOTTOM = ['dashboard', 'tarefas', 'ADD', 'gravacoes'];
const routeVisible = id => id === 'imprevistos' || NAV_GROUPS.some(([, ids]) => ids.includes(id));
/* Botão aceso na barra de baixo e no menu */
const noMenu = r => r === 'imprevistos' ? 'dashboard' : r;
/* Botão "+": o que ele cria depende da tela. No celular fica sempre no meio da barra; no computador é flutuante
   e não aparece nas telas sem nada para adicionar (nelas, no celular, ele anota uma tarefa). */
const FAB = {
  act(route) { const v = Views[route]; return v && v.fab ? (typeof v.fab === 'function' ? v.fab() : v.fab) : null; },
  render(route) {
    const el = document.getElementById('fab'); if (!el) return;
    const f = this.act(route) || { act: 'quickAdd', label: 'Adicionar' };
    el.classList.toggle('so-barra', !this.act(route));
    el.dataset.act = f.act; el.setAttribute('aria-label', f.label); el.title = f.label;
    Object.keys(el.dataset).filter(k => k !== 'act').forEach(k => delete el.dataset[k]); Object.assign(el.dataset, f.data || {});
  },
};

const App = {
  ui: {},
  route: 'dashboard',
  params: {},

  parseHash() {
    const h = location.hash.replace(/^#\/?/, '');
    // Captura que veio do WhatsApp pelo Dito (js/externa.js): sai do endereço na hora, para não repetir ao recarregar nem ficar no histórico
    if (Externa.abrir(location.hash)) { try { history.replaceState(null, '', '#dashboard'); } catch (e) { /* endereço fica como está */ } this.route = 'dashboard'; this.params = {}; this.ui.gvId = null; return; }
    const [path, qs] = h.split('?');
    // Endereços antigos (agenda, semanal/mensal, reuniões, feedbacks…) caem na tela mais próxima. Agenda: a linha do tempo de Hoje, aberta
    if (['agenda', 'semanal', 'mensal'].includes(path)) {
      this.route = 'dashboard'; this.params = {}; this.ui.hjTl = true; this.ui.gvId = null;
      try { history.replaceState(null, '', '#dashboard'); } catch (e) { /* endereço fica como está */ }
      return;
    }
    if (path === 'reunioes' || path === 'feedbacks') { this.route = 'gravacoes'; this.params = {}; return; }
    if (path === 'mais') { this.route = 'config'; this.params = {}; return; }
    if (path === 'guia') { this.route = 'config'; this.params = {}; this.ui.cfgOpen = { ...this.ui.cfgOpen, como: true }; this.ui.cfgJump = 'como'; return; }
    this.route = Views[path] && routeVisible(path) ? path : 'dashboard';
    if (this.route !== 'gravacoes') this.ui.gvId = null;
    this.params = Object.fromEntries(new URLSearchParams(qs || ''));
  },

  /* Número ao lado de Hoje: tarefas atrasadas e imprevistos abertos (os dois estão lá) */
  badge(id) {
    const at = S.tasks.filter(D.taskLate).length, im = S.occurrences.filter(o => OPEN(o.status)).length;
    return { n: id === 'dashboard' ? at + im : 0, txt: [at && U.plural(at, 'atrasada'), im && U.plural(im, 'imprevisto aberto', 'imprevistos abertos')].filter(Boolean).join(' e ') };
  },
  badgeHtml(id) {
    if (id === this.route) return '';   // na própria tela, o número já está no topo da lista
    const { n, txt } = this.badge(id);
    return n ? `<span class="nav-badge"><span aria-hidden="true">${n}</span><span class="so-leitor"> ${txt}</span></span>` : '';
  },
  /* Situação dos dados. curto/sub = etiqueta do topo e texto = frase inteira no rodapé do menu: as duas só aparecem quando há algo a saber
     (não salvou, sem conexão, entrar de novo). Com tudo certo, quem diz é Configurações → Cópia de segurança. cor: ok | wait | err */
  situacao() {
    const x = (cor, curto, sub, texto) => ({ cor, curto, sub, texto });
    const onde = Native.available() ? 'neste aparelho' : 'neste navegador';
    if (Cloud.available()) {
      if (Cloud.state === 'connecting') return x('wait', 'Conectando…', '', 'Conectando…');
      if (Cloud.state === 'on') return Cloud.timer || Cloud.flushing ? x('wait', 'Salvando…', '', 'Salvando na sua conta Claude…') : x('ok', 'Salvo', '', 'Salvo na sua conta Claude. Este link é uma cópia à parte do app');
    }
    if (!Store.persistent) return x('err', 'Não está salvando', '', 'Sem onde salvar: você perde os dados ao fechar');
    if (Store.cheio) return x('err', 'Não salvou', 'memória cheia', 'A memória deste navegador encheu: a última alteração não foi salva');
    const semRede = navigator.onLine === false, off = t => x('wait', 'Sem conexão', 'salvo no aparelho', t || 'Sem conexão — salvo no aparelho. Sincroniza sozinho quando a internet voltar');
    if (Fire.wanted()) {
      if (Fire.state === 'needs-auth') return x('wait', 'Entre de novo', 'salvo no aparelho', 'Salvo no aparelho. Entre de novo na conta para sincronizar');
      if (semRede || Fire.lento || (Fire.state === 'error' && Fire.semRede)) return off();
      if (Fire.state === 'error') return x('err', 'Não sincronizou', 'salvo no aparelho', 'Salvo no aparelho, mas não sincronizou: ' + Fire.msg);
      return Fire.state === 'on' && !Fire.pendente ? x('ok', 'Salvo', '', 'Salvo no aparelho e na sua conta') : x('wait', 'Sincronizando…', '', 'Sincronizando com a sua conta…');
    }
    if (Drive.connected()) {   // sincronização antiga
      if (semRede) return off();
      if (Drive.state === 'needs-auth' || Drive.state === 'error') return x('err', 'Não sincronizou', 'salvo no aparelho', `Salvo ${onde}, mas o Google Drive parou de sincronizar`);
      return Drive.state === 'ok' ? x('ok', 'Salvo', '', `Salvo ${onde} e no Google Drive`) : x('wait', 'Sincronizando…', '', 'Sincronizando com o Google Drive…');
    }
    return x('ok', 'Salvo', '', `Salvo ${onde}`);
  },
  alerta(s) { return s.cor === 'err' || !!s.sub; },
  statusHtml() { const s = this.situacao(); return `<span class="dot-${s.cor}"></span> ${U.esc(s.texto)}`; },
  pintarStatus() {
    if (!S) return;
    const s = this.situacao(), html = this.statusHtml(), el = document.getElementById('sync-st');
    if (el) {
      const novo = `<span class="dot-${s.cor}"></span><span>${s.curto}${s.sub ? `<small>${s.sub}</small>` : ''}</span>`;
      if (el.dataset.h !== novo) { el.dataset.h = novo; el.innerHTML = novo; el.className = 'sync-st s-' + s.cor; el.setAttribute('aria-label', s.texto + '. Abrir as configurações de dados'); el.title = s.texto; }
      el.dataset.id = Fire.supported() ? 'conta' : 'dados'; el.hidden = !this.alerta(s);
    }
    for (const id of ['storage-status', 'cfg-dados-st']) { const e = document.getElementById(id); if (e) { e.innerHTML = html; if (id === 'storage-status') e.hidden = !this.alerta(s); } }
    const cf = document.querySelector('.cfg-btn'); if (cf) { if (this.route === 'config') cf.setAttribute('aria-current', 'page'); else cf.removeAttribute('aria-current'); }
  },

  renderNav() {
    const link = (id, atual, html) => `<a href="#${id}" class="${atual ? 'active' : ''}"${atual ? ' aria-current="page"' : ''}>${html}</a>`;
    document.getElementById('nav').innerHTML = NAV_GROUPS.map(([g, ids]) => `<div class="nav-group">${g ? `<span class="nav-g">${g}</span>` : ''}${ids.map(id => link(id, noMenu(this.route) === id, `${U.icon(Views[id].icon)}<span>${Views[id].nav}</span>${this.badgeHtml(id)}`)).join('')}</div>`).join('');
    document.getElementById('bottom-nav').innerHTML = BOTTOM.map(id => id === 'ADD' ? '<span class="bn-vao" aria-hidden="true"></span>' : link(id, noMenu(this.route) === id, `<span class="bn-ic">${U.icon(Views[id].icon, 20)}</span><span>${Views[id].nav}</span>${this.badgeHtml(id)}`)).join('');
    FAB.render(this.route);
    const sub = document.getElementById('brand-sub'); if (sub) sub.textContent = (S.settings.empresa || '').trim() || 'Calma Pae!';
    this.pintarStatus();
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
    document.title = `${view.title} · FlowFire${CANAL_TESTE ? ' (TESTE)' : ''}`;
    const demo = Store.hasDemo() ? `<div class="alert a-yellow demo-banner">${U.icon('info')} <span>Há <strong>dados de demonstração</strong> carregados (marcados como EXEMPLO). Eles não representam sua operação.</span> <button class="btn sm ghost" data-act="demoRemove">Remover</button></div>` : '';
    const warn = Cloud.state === 'error' ? `<div class="alert a-red">${U.icon('alert')} <span>O app não conseguiu entrar na sua conta para salvar os dados. ${Store.persistent ? 'Por enquanto eles ficam só neste navegador.' : 'Você perde o que mudar até conseguir.'} Recarregue a página para tentar de novo.</span></div>`
      : Store.isPersistent() ? '' : `<div class="alert a-red">${U.icon('alert')} <span>Não há onde salvar os dados nesta visualização. ${Cloud.available() ? 'Entre na sua conta Claude para guardar os dados.' : 'Abra o app num navegador comum (Chrome, Edge, Firefox, Safari).'} Enquanto isso, faça um backup em Configurações → Cópia de segurança.</span></div>`;
    try {
      root.innerHTML = warn + Drive.banner() + demo + Gravador.barHtml() + view.render(this.params);
      if (view.mount) view.mount(root);
    } catch (e) {
      console.error(e);
      root.innerHTML = `<div class="alert a-red">${U.icon('alert')} Erro ao exibir esta tela: ${U.esc(e.message)}</div>`;
    }
    this.renderNav();
    if (opts.resetScroll) window.scrollTo(0, 0); else window.scrollTo(0, scroll);
    const alvo = this.ui.rolar && document.getElementById(this.ui.rolar); this.ui.rolar = null;   // atalho para uma parte da tela (Agenda.abrir)
    if (alvo) alvo.scrollIntoView({ block: 'start' });
    if (focus) { const el = root.querySelector(focus.sel); if (el) { el.focus(); try { el.setSelectionRange(focus.pos, focus.pos); } catch (e) { /* tipo sem seleção */ } } }
  },

  async init() {
    if (CANAL_TESTE) {   // marca visível: é a versão de teste
      document.body.classList.add('canal-teste');
      document.querySelector('.topbar').insertAdjacentHTML('afterbegin', `<span class="teste-tag" title="Versão de teste: dados separados do app oficial">TESTE</span>`);
    }
    if (Native.available()) { await Native.restore(); Native.init(); document.body.classList.add('native'); }
    Store.load();
    if (!Cloud.available()) Copias.diaria();   // antes de sincronizar: retrato de como o aparelho estava
    Theme.init();
    if (Cloud.available()) {
      document.getElementById('view').innerHTML = '<div class="loading"><span class="spinner"></span> Carregando seus dados…</div>';
      this.renderNav();
      await Cloud.init();
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Cloud.pull(); });
    }
    this.parseHash();
    window.addEventListener('hashchange', () => { this.parseHash(); this.render({ resetScroll: true }); });
    // Computador: o "+" flutuante sai da frente enquanto a pessoa rola para baixo (não cobre os botões da lista);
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
      if (l && l.getAttribute('href') === '#tarefas') {   // "Tarefas" não fica presa no "até domingo"; tocar de novo volta para a Lista
        if (this.ui.taskF && this.ui.taskF.period === 'semana') this.ui.taskF = null;
        if (this.route === 'tarefas') this.ui.tkAba = 'lista';
      }
      if (!l || l.getAttribute('href') !== '#' + this.route) return;
      this.ui.gvId = null; this.render({ resetScroll: true });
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

    // Atualização periódica (o que é "agora" e o que atrasou)
    let lastMin = U.nowMin(), lastDay = U.today();
    setInterval(() => {
      const m = U.nowMin();
      if (m === lastMin) return;
      // Virou o dia com o app aberto: o Mês não fica num dia que já passou (senão o "+" anotaria em ontem)
      if (U.today() !== lastDay && this.ui.cal && this.ui.cal.sel <= U.today()) this.ui.cal = null;
      const busy = document.querySelector('.modal-wrap') || (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName));
      if (busy && U.today() === lastDay) return;   // tenta de novo em 5 s: assim "Agora" não fica parado depois que a janela fecha
      lastMin = m;
      if (!busy && Fire.pendingRender) { Fire.pendingRender = false; this.render(); }
      if (!busy && ['dashboard', 'tarefas'].includes(this.route)) this.render();
      if (U.today() !== lastDay) { lastDay = U.today(); Copias.diaria(); if (!busy) this.render(); }
    }, 5000);

    document.body.classList.add('intro');
    this.render();
    setTimeout(() => document.body.classList.remove('intro'), 1600);
    if (Native.available()) {
      Reminders.initNative(); Updater.check(); Widget.agendar();
      const { App: CapApp } = Native.P();
      if (CapApp && CapApp.getLaunchUrl) CapApp.getLaunchUrl().then(r => Native.abrirUrl(r && r.url)).catch(() => {});
    } else Reminders.webLoop();
    Drive.auto();
    Fire.init();
    GCal.init();
    Gmail.init();
    Gravador.init();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (!document.querySelector('.modal-wrap') && ['dashboard', 'tarefas'].includes(this.route)) this.render(); Copias.diaria(); Drive.auto(); Fire.retomar(); } });
    window.addEventListener('online', () => { this.pintarStatus(); Fire.retomar(); });
    window.addEventListener('offline', () => this.pintarStatus());
    // Tarefas em colunas no computador e em lista no celular: refaz a tela ao cruzar a largura de 901 px
    if (window.matchMedia) matchMedia('(min-width: 901px)').addEventListener('change', () => { if (this.route === 'tarefas' && !document.querySelector('.modal-wrap')) this.render(); });
    if (!CANAL_TESTE && 'serviceWorker' in navigator && location.protocol.startsWith('http') && !Cloud.available() && !Native.available()) navigator.serviceWorker.register('sw.js').catch(() => {});
  },
  go(route) { if (this.route === route) this.render({ resetScroll: true }); else location.hash = '#' + route; },
};

/* Tema claro/escuro (Configurações → Geral) */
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
function commit() { UI.limparAvisos(); Store.save(); App.render(); }

Actions.goAgenda = ({ d }) => Agenda.abrir(d);
Actions.goHoje = () => App.go('dashboard');
Actions.goTasks = ({ status, period }) => { App.ui.taskF = { q: '', status, priority: '', category: '', period: period || '', from: '', to: '' }; App.ui.tkAba = 'lista'; App.go('tarefas'); };

document.addEventListener('DOMContentLoaded', () => App.init());
