// Configurações: os três usos do Google numa seção só; dica do campo sem ficar colada no cursor; relógio do topo sem segundos
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch(), errs = [];
  const nova = async (w, h) => { const p = await (await b.newContext({ viewport: { width: w, height: h }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })).newPage(); p.on('pageerror', e => errs.push(e.message)); await p.clock.install({ time: new Date('2026-11-13T14:00:07-03:00') }); await p.goto('http://localhost:8765/'); await p.waitForTimeout(500); return p; };
  const p = await nova(393, 873), W = (ms = 250) => p.waitForTimeout(ms), txt = async s => (await p.textContent(s)).replace(/\s+/g, ' ').trim();
  await p.evaluate(() => { location.hash = '#config'; }); await W(400);
  const g = '#cfg-google';
  check(await p.locator(`${g} #cfg-conta, ${g} #cfg-drive, ${g} #cfg-gcal`).count() === 3, 'Conta, Drive e Google Calendar na mesma seção');
  check((await p.locator(`${g} .cfg-g h4`).allTextContents()).map(s => s.trim()).join(' | ') === 'Conta FlowFire | Backup no Google Drive | Google Calendar', 'cada um com o seu nome');
  const para = (await p.locator(`${g} .cfg-g-para`).allTextContents()).join(' | ');
  check(/mesmos dados no celular e no computador/.test(para) && /cópia guardada/.test(para) && /não sincroniza/i.test(para) && /compromissos/i.test(para), `para que serve cada um: ${para}`);
  check((await txt(g)).includes('um não depende do outro'), 'e que são independentes');
  check(await p.locator('#cfg-outros #cfg-gcal').count() === 0 && await p.locator('[data-act=gcLigar]').count() === 1 && await p.locator('[data-act=driveGuardar]').count() === 1 && await p.locator('[data-act=fireEntrar]').count() === 1, 'nada repetido em outro lugar');
  check(await p.locator(`${g} .cfg-g-st`).allTextContents().then(l => l.map(s => s.trim()).join('|')) === 'Desligada|Manual|Desligado', 'situação de cada um à vista');
  check((await txt('.cfg-nav')).includes('Google'), 'atalho Google no topo de Configurações');
  await p.click('#cfg-dados [data-act=cfgJump][data-id=drive]'); await W(700);
  check(await p.evaluate(() => { const r = document.querySelector('#cfg-drive').getBoundingClientRect(); return r.top >= 0 && r.top < 873; }), 'em Dados e backup, o atalho leva ao backup no Drive');
  for (const id of ['conta', 'gcal']) { await p.evaluate(() => { location.hash = '#mais'; }); await W(); await p.evaluate(i => Actions.cfgJump({ id: i }), id); await W(700); check(await p.evaluate(i => { const r = document.querySelector('#cfg-' + i).getBoundingClientRect(); return r.top >= 0 && r.top < 873; }, id), `os avisos do app continuam levando a ${id}`); }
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

  // Relógio do topo
  check(await txt('#top-clock') === '14:00', 'celular: só hora e minuto');
  const pc = await nova(1280, 860); check((await pc.textContent('#top-clock')).trim() === '14:00', 'computador: sem segundos também');
  await pc.clock.fastForward(60000); await pc.waitForTimeout(200); check((await pc.textContent('#top-clock')).trim() === '14:01', 'e continua andando');
  check(!errs.length, 'sem erros ' + errs);
  await b.close();
})().catch(e => { console.error(e.message.startsWith('FALHOU') ? e.message : 'ERRO ' + e.message); process.exit(1); });
