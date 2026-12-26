// Ajustes da revisão de design (skill impeccable): semana começando no domingo, cores, botões,
// Tarefas sem a parede de filtros e o tema "Sol forte".
const OUT = require('path').join(__dirname, 'output'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const p = await ctx.newPage();
  // Quarta-feira, 11/11/2026, 10:02 (horário de Brasília)
  await p.clock.install({ time: new Date('2026-11-11T10:02:00-03:00') });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const W = (ms = 250) => p.waitForTimeout(ms);
  const go = async r => { await p.evaluate(r => { location.hash = '#' + r; }, r); await W(); };
  const shot = n => p.screenshot({ path: `${OUT}/visual-${n}.png` });
  await p.goto('http://localhost:8765/'); await W(500);
  await p.evaluate(() => { Store.loadDemo(); S.settings.usuario = 'Paulo'; commit(); });

  console.log('\n[1] Semana começa no domingo');
  await go('tarefas'); await p.tap('.in-tab[data-v=mes]'); await W();
  const wd = await p.locator('.cal-home .calx-wd span').allTextContents();
  check(wd[0] === 'Dom' && wd[6] === 'Sáb', 'cabeçalho do calendário: Dom … Sáb');
  const firstDay = await p.evaluate(() => Cal.range({ anchor: U.today() }).cells[0]);
  check(new Date(firstDay + 'T12:00').getDay() === 0, `a grade do mês começa num domingo (${firstDay})`);
  check(await p.evaluate(() => Cal.inicioSemana('2026-11-11')) === '2026-11-08', 'semana de quarta 11/11 começa no domingo 08/11');

  await p.evaluate(() => { App.ui.tkAba = 'lista'; App.render(); });
  console.log('\n[2] Cores e botões');
  const cor = v => p.evaluate(v => getComputedStyle(document.documentElement).getPropertyValue(v).trim(), v);
  check(await cor('--t-gravacao') !== await cor('--t-imprevisto'), `gravação (${await cor('--t-gravacao')}) tem cor diferente do imprevisto (${await cor('--t-imprevisto')})`);
  await p.evaluate(() => { S.gravacoes.push({ id: 'g1', at: new Date().toISOString(), date: U.today(), time: '09:00', dur: 1800, status: 'pronta', partes: [{ n: 0, ini: 0, st: 'ok' }], tipo: 'reuniao', titulo: 'Alinhamento', resumo: 'ATA', combinados: [], audio: false }); commit(); });
  await go('gravacoes');
  const gv = p.locator('[data-act=gvOpen][data-id=g1]').first();
  check(await gv.count() === 1 && await gv.evaluate(e => ![e, ...e.querySelectorAll('*')].some(x => getComputedStyle(x).textDecorationLine.includes('through'))), 'gravação pronta não aparece riscada');
  // + discreto e que sai da frente ao rolar para baixo
  const meio = await p.evaluate(() => { const f = document.querySelector('#fab').getBoundingClientRect(), n = document.querySelector('#bottom-nav').getBoundingClientRect(); return { dx: (g => Math.abs((f.left + f.right) / 2 - (g.left + g.right) / 2))(document.querySelector('.bn-vao').getBoundingClientRect()), dentro: f.bottom <= n.bottom && f.top < n.top + 10, larg: f.width, sobre: [...document.querySelectorAll('#bottom-nav a')].some(a => { const r = a.getBoundingClientRect(); return r.left < f.right && f.left < r.right; }) }; });
  check(meio.dx < 1 && meio.dentro && meio.larg >= 44 && !meio.sobre, 'o + fica no vão dele, entre Tarefas e Gravações, sem encostar nos outros botões');
  await go('tarefas'); await p.evaluate(() => { for (let i = 0; i < 12; i++) S.tasks.push({ id: 'x' + i, title: 'Tarefa ' + i, status: 'pendente', priority: 'media', category: 'administrativo', createdAt: new Date().toISOString() }); commit(); });
  await p.evaluate(() => window.scrollTo(0, 0)); await W(100);
  await p.mouse.wheel(0, 300); await p.evaluate(() => window.scrollBy(0, 300)); await W(400);
  check(await p.locator('#fab').evaluate(e => getComputedStyle(e).opacity) === '1', 'rolando para baixo, o + continua na barra');
  await p.evaluate(() => window.scrollBy(0, -200)); await W(400);
  await p.evaluate(() => window.scrollTo(0, 0)); await W(200);
  // botões de pelo menos 44 px no celular
  const peq = await p.evaluate(() => [...document.querySelectorAll('.topbar .icon-btn, .task .icon-btn')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect()).filter(r => r.width < 44 || r.height < 44).length);
  check(peq === 0, 'botões do topo e das tarefas têm pelo menos 44 px');
  check(await p.locator('.demo-badge').first().evaluate(e => parseFloat(getComputedStyle(e).fontSize)) >= 11, 'selo EXEMPLO com pelo menos 11 px');
  await shot('2-tarefas');

  console.log('\n[3] Tarefas abre com a lista, filtros num botão');
  check(!(await p.locator('select[data-k=priority]').isVisible()) && await p.locator('[data-act=tkFiltros]').isVisible(), 'filtros escondidos; botão "Filtros" visível');
  const y1 = await p.locator('.task').first().evaluate(e => e.getBoundingClientRect().top - (document.querySelector('.demo-banner, .a-yellow') || { offsetHeight: 0 }).offsetHeight);   // sem contar o aviso de demonstração
  check(y1 < 420, `a primeira tarefa aparece logo (y=${Math.round(y1)})`);
  check(await p.evaluate(() => document.querySelector('.stat-chips').scrollHeight <= 60), 'situações numa linha só (rola para o lado)');
  await p.locator('[data-act=tkFiltros]').tap(); await W();
  check(await p.locator('select[data-k=priority]').isVisible(), '"Filtros" abre os filtros');
  await p.selectOption('select[data-k=priority]', 'alta'); await W();
  check((await p.textContent('[data-act=tkFiltros]')).includes('1'), 'o botão mostra quantos filtros estão ligados');
  await p.tap('[data-ver]'); await W(400);
  check(await p.locator('select[data-k=priority]').count() === 0 && (await p.textContent('.tk-valendo')).includes('Mostrando: Alta'), 'a folha fecha e uma linha diz o que está valendo');
  await p.tap('#tk-tab-mes'); await W(); await p.tap('#tk-tab-lista'); await W(); check(await p.locator('.tk-filtros').count() === 0, 'ir ao Mês e voltar não abre os filtros');
  await p.tap('[data-act=tkClear]'); await W();
  await p.fill('[data-input=tkSearch]', 'Tarefa 3'); await W(500);
  check(await p.locator('.task').count() === 1, 'a busca continua à vista e funciona');
  await p.fill('[data-input=tkSearch]', ''); await W(500);
  const w = await p.evaluate(() => document.documentElement.scrollWidth);
  check(w <= 393, `Tarefas cabe em 393 px (${w}px)`);

  console.log('\n[4] Tema "Sol forte"');
  await p.evaluate(() => { App.ui.cfgOpen = { geral: true }; location.hash = '#config'; App.render(); }); await W(300);
  await p.locator('[data-act=themeSet][data-v=sol]').tap(); await W(300);
  const at = await p.evaluate(() => [document.documentElement.dataset.theme, document.documentElement.dataset.contraste, getComputedStyle(document.body).backgroundColor, getComputedStyle(document.body).color]);
  check(at[0] === 'light' && at[1] === 'alto' && at[2] === 'rgb(255, 255, 255)' && at[3] === 'rgb(0, 0, 0)', 'Sol forte: fundo branco e texto preto');
  const lum = c => { const [r, g, bl] = c.match(/\d+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
  const ratio = (a, c) => { const [x, y] = [lum(a), lum(c)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const r of ['dashboard', 'dashboard:tempo', 'tarefas', 'tarefas:mes', 'gravacoes', 'imprevistos', 'config']) {
    await p.evaluate(r => { App.ui.hjTl = r.endsWith('tempo'); App.ui.tkAba = r.endsWith('mes') ? 'mes' : 'lista'; App.ui.mesRot = true; App.render(); }, r);
    await go(r.split(':')[0]);
    const pares = await p.evaluate(() => {
      const bgOf = el => { while (el) { const c = getComputedStyle(el).backgroundColor; if (c && !c.startsWith('rgba(0, 0, 0, 0)') && c !== 'transparent') return c; el = el.parentElement; } return 'rgb(255, 255, 255)'; };
      return [...document.querySelectorAll('#view p, #view small, #view .muted, #view h2, #view h3, #view .tk-title, #view .blk-title')].filter(e => e.offsetParent && e.textContent.trim()).slice(0, 80).map(e => [getComputedStyle(e).color, bgOf(e), e.tagName + '.' + e.className]);
    });
    const fracos = pares.map(([f, b, n]) => [ratio(f, b), n]).filter(([x]) => x < 7);
    check(!fracos.length, `${r}: todo texto com contraste alto (≥ 7)${fracos.length ? ' → ' + fracos.slice(0, 3).map(([x, n]) => n + ' ' + x.toFixed(1)).join('; ') : ''}`);
    if (r === 'dashboard') await shot('4-sol');
  }
  await p.reload(); await W(600);
  check(await p.evaluate(() => document.documentElement.dataset.contraste) === 'alto', 'Sol forte continua ao reabrir o app');
  await p.evaluate(() => { App.ui.cfgOpen = { geral: true }; location.hash = '#config'; App.render(); }); await W(300); await p.locator('[data-act=themeSet][data-v=escuro]').tap(); await W(300);
  check(await p.evaluate(() => !document.documentElement.dataset.contraste && document.documentElement.dataset.theme === 'dark'), 'voltar para Escuro tira o contraste alto');

  console.log('\n[5] Revisão ui-ux-pro-max');
  await go('tarefas');
  check(await p.getAttribute('.stat-chip.active', 'aria-pressed') === 'true' && await p.locator('.stat-chip[aria-pressed=false]').count() >= 1, 'situação escolhida é anunciada (aria-pressed)');
  check(await p.locator('.in-tab[aria-selected=true]').count() === 1 && await p.locator('.in-tab[aria-selected=false]').count() === 1, 'aba Lista/Mês escolhida é anunciada (aria-selected)');
  check(await p.evaluate(() => getComputedStyle(document.documentElement).scrollPaddingBottom) === '120px', 'foco do teclado não fica escondido atrás da barra de baixo');
  await p.evaluate(() => { S.settings.theme = 'claro'; commit(); }); await W();
  const lum2 = c => { const [r, g, bl] = c.match(/\d+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
  const cores = await p.evaluate(() => ['--red', '--green'].map(v => { const d = document.createElement('i'); d.style.color = `var(${v})`; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; }));
  for (const c of cores) { const r = (1.05) / (lum2(c) + 0.05); check(r >= 4.5, `tema claro: ${c} legível sobre branco (${r.toFixed(2)})`); }
  await p.evaluate(() => { S.settings.theme = 'escuro'; commit(); }); await W();

  console.log('\n[6] Saudação conforme a hora');
  const sd = await p.evaluate(() => [0, 3, 4, 5, 11, 12, 17, 18, 23].map(h => Views.dashboard.saudacao(h)));
  check(JSON.stringify(sd) === JSON.stringify(['Boa noite', 'Boa noite', 'Boa noite', 'Bom dia', 'Bom dia', 'Boa tarde', 'Boa tarde', 'Boa noite', 'Boa noite']), 'meia-noite e madrugada: boa noite; 5h–11h: bom dia; 12h–17h: boa tarde; 18h em diante: boa noite');
  await p.clock.setSystemTime(new Date('2026-11-12T00:05:00-03:00')); await go('mais'); await go('dashboard');
  check((await p.textContent('.th-greet')).startsWith('Boa noite'), 'à meia-noite e cinco o Início diz "Boa noite"');
  await p.clock.setSystemTime(new Date('2026-11-12T14:30:00-03:00')); await go('mais'); await go('dashboard');
  check((await p.textContent('.th-greet')).startsWith('Boa tarde'), 'às 14:30 diz "Boa tarde"');

  // __MAIS__

  check(!errs.length, 'sem erros no console' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
