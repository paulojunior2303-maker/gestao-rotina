// Configurações num lugar só: tudo recolhido, cópia de segurança com uma decisão clara, Como funciona curto; dica do campo sem ficar colada no cursor
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch(), errs = [];
  const nova = async (w, h) => { const p = await (await b.newContext({ viewport: { width: w, height: h }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })).newPage(); p.on('pageerror', e => errs.push(e.message)); await p.clock.install({ time: new Date('2026-11-13T14:00:07-03:00') }); await p.goto('http://localhost:8765/'); await p.waitForTimeout(500); return p; };
  const p = await nova(393, 873), W = (ms = 250) => p.waitForTimeout(ms), txt = async s => (await p.textContent(s)).replace(/\s+/g, ' ').trim();
  const abre = async id => { await p.click(`#cfg-${id} [data-act=cfgAbre]`); await W(200); }, na = id => p.evaluate(i => { const e = document.querySelector('#cfg-' + i), r = e.getBoundingClientRect(); return !!e.offsetParent && r.top >= 0 && r.top < 873; }, id);
  await p.click('.cfg-btn'); await W(400);
  check((await p.locator('.cfg-dob h3').evaluateAll(l => l.map(e => e.querySelector('span').firstChild.textContent.trim()))).join(' | ') === 'Geral | Cópia de segurança | Lembretes | Google Calendar | Gmail | Captura pelo WhatsApp (Dito) | Leitura por IA (Gemini) | Jornada de trabalho | Rotina padrão | Categorias | Prioridades e status | Equipe | Como funciona', 'uma lista só, do mais usado ao mais raro');
  check(await p.locator('.cfg-dob-c:visible').count() === 0 && await p.evaluate(() => document.documentElement.scrollHeight) < 1100, `tudo recolhido (${await p.evaluate(() => document.documentElement.scrollHeight)} px de altura)`);
  check((await txt('#cfg-geral h3 small')) === 'Sem nome, tema escuro' && (await txt('#cfg-dados h3 small')) === 'Manual', 'cada linha diz como está, sem abrir');
  const ids = await p.evaluate(() => [...document.querySelectorAll('[id]')].map(e => e.id)); check(new Set(ids).size === ids.length, 'nenhuma parte repetida na página');

  await abre('geral'); check(await p.locator('#cfg-geral [data-change=cfgUsuario]').isVisible() && await p.locator('#cfg-geral .theme-opt').count() === 4, 'Geral junta o seu nome e a aparência'); await abre('geral');
  await abre('dados');
  check((await p.locator('#cfg-dados .cfg-g h4').allTextContents()).map(s => s.trim()).join(' | ') === 'Automática, na sua conta Google | Manual | Voltar atrás', 'Cópia de segurança: automática ou manual, uma decisão só');
  check((await p.locator('#cfg-dados .cfg-g-st').allTextContents()).map(s => s.trim()).join('|') === 'Desligada|Em uso', 'e diz qual está valendo');
  check(await p.locator('#cfg-manual [data-act=dataExport], #cfg-manual [data-change=dataImport], #cfg-manual [data-act=driveGuardar]').count() === 3 && await p.locator('[data-act=driveGuardar]').count() === 1 && await p.locator('[data-act=fireEntrar]').count() === 1 && await p.locator('[data-act=gcLigar]').count() === 1, 'exportar, importar e Drive no manual; nada repetido');
  check((await txt('#cfg-dados-st')) === 'Salvo neste navegador' && !(await p.locator('#sync-st').isVisible()), '"Salvo neste navegador" só aqui');
  await abre('dados');
  for (const id of ['conta', 'gcal', 'drive', 'dados', 'ia', 'rotina']) { await p.evaluate(() => { App.ui.cfgOpen = {}; location.hash = '#gravacoes'; }); await W(); await p.evaluate(i => Actions.cfgJump({ id: i }), id); await W(700); check(await na(id), `os avisos do app levam a ${id}, já aberto`); }
  await p.evaluate(() => { App.ui.cfgOpen = {}; App.render(); }); await W(); await p.evaluate(() => Actions.cfgJump({ id: 'conta' })); await W(700); check(await na('conta'), 'também quando já se está em Configurações');

  // Como funciona: uma página curta, com o que o app faz hoje
  await abre('como'); const como = await txt('#cfg-como-c');
  check(await p.locator('.como li').count() <= 10 && como.length < 1500 && !/pacote|Agenda|Reagendar|Mais →|Guia/.test(como), `Como funciona cabe numa página (${como.length} letras) e só cita o que existe`);

  // Um nome só para cada coisa: os antigos não aparecem em tela nenhuma
  for (const [n, f] of [['Hoje', () => App.go('dashboard')], ['Horários', () => Agenda.abrir()], ['Tarefas', () => App.go('tarefas')], ['Gravações', () => App.go('gravacoes')], ['Configurações', () => { App.ui.cfgOpen = { dados: true, jornada: true, rotina: true, como: true }; App.go('config'); }]]) {
    await p.evaluate(f); await W(350); check(!/Sem data|Intervalo agora|Reorganizar|Reagendar|Linha do tempo|Outro tipo|Montar pacote/i.test(await p.evaluate(() => document.body.innerText)), `${n}: sem os nomes antigos`);
  }
  check(await p.evaluate(() => document.documentElement.scrollWidth <= 393), 'cabe em 393 px');

  // Dica do campo: o cursor não encosta na primeira letra ("O que…" parecia "p que…")
  await p.evaluate(() => { location.hash = '#dashboard'; }); await W(); await p.click('#fab'); await W(600);
  const folga = async s => {
    const png = (await p.locator(s).screenshot()).toString('base64');
    return p.evaluate(async ([png, s]) => {
      const im = new Image(); im.src = 'data:image/png;base64,' + png; await im.decode();
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
      const cs = getComputedStyle(document.querySelector(s)), ini = Math.round(parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth)), y0 = 12, d = x.getImageData(0, y0, im.width, 18).data;
      const fundo = [0, 1, 2].map(i => d[(9 * im.width + ini - 3) * 4 + i]);
      for (let cx = ini; cx < im.width; cx++) for (let y = 0; y < 18; y++) if ([0, 1, 2].some(i => Math.abs(d[(y * im.width + cx) * 4 + i] - fundo[i]) > 40)) return cx - ini;
      return -1;
    }, [png, s]);
  };
  const f = await folga('#cap-t'); check(f >= 3 && f < 9, `espaço entre o cursor e a dica: ${f} px`);
  await p.keyboard.press('Escape'); await W();

  // Topo: nada fixo quando está tudo certo; não salvou, avisa
  const pc = await nova(1280, 860); check(await pc.locator('#top-clock').count() === 0 && !(await pc.locator('#sync-st').isVisible()) && !(await pc.locator('#storage-status').isVisible()) && !(await pc.locator('.cfg-btn').isVisible()), 'computador: topo limpo, Configurações no menu');
  await pc.evaluate(() => { const g = App.situacao; App.situacao = () => ({ cor: 'err', curto: 'Não salvou', sub: '', texto: 'Não consegui salvar' }); App.pintarStatus(); App.situacao = g; });
  check(await pc.locator('#sync-st').isVisible() && await pc.locator('#storage-status').isVisible(), 'se não conseguir salvar, o aviso aparece no topo e no menu');
  check(!errs.length, 'sem erros ' + errs);
  await b.close();
})().catch(e => { console.error(e.message.startsWith('FALHOU') ? e.message : 'ERRO ' + e.message); process.exit(1); });
