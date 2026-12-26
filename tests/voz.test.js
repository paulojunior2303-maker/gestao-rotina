// Pedido falado no "+": microfone falso do Chromium, IA simulada. Prévia antes de salvar, áudio junto da tarefa, desfazer e fila.
const OUT = require('path').join(__dirname, 'output'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctx = await b.newContext({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', permissions: ['microphone'] });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept().catch(() => {}));
  p.on('console', m => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.clock.install({ time: new Date('2026-11-11T10:02:00-03:00') });
  let fala = '', itens = [], iaCai = false, demora = 0; const n = { tr: 0, recado: 0 }; let pedido = '';
  await ctx.route('https://generativelanguage.googleapis.com/**', async r => {
    const j = r.request().postDataJSON(), txt = JSON.stringify(j), ok = text => r.fulfill({ json: { candidates: [{ content: { parts: [{ text }] } }] } });
    if (txt.includes('Transcreva fielmente')) { n.tr++; if (demora) await new Promise(x => setTimeout(x, demora)); return ok(fala || '[silêncio]'); }
    if (txt.includes('Tarefa: /recado')) { n.recado++; pedido = txt; return iaCai ? r.fulfill({ status: 400, json: { error: { message: 'falhou' } } }) : ok(JSON.stringify({ resumo: '', itens })); }
    return ok('ok');
  });
  const W = (ms = 250) => p.waitForTimeout(ms), M = '.modal-wrap.open', tap = async s => { await p.locator(s).first().tap(); await W(); };
  const espera = async (fn, m, a) => { await p.waitForFunction(fn, a, { timeout: 15000 }).catch(() => { throw new Error('FALHOU: esperando ' + m); }); };
  const fits = async x => check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${x}: cabe em 393 px`);
  const limpa = () => p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  const falar = async () => { await limpa(); await tap('#fab'); await tap(`${M} [data-voz]`); await espera(() => Gravador.cur, 'gravar'); await W(1200); };
  const previa = () => p.waitForSelector(`${M} .vz .rl-it`, { timeout: 15000 });
  await p.goto('http://localhost:8765/'); await W(500);
  await p.evaluate(() => { S.settings.ia = { key: 'chave-falsa' }; IA.RETRY_PAUSE = 50; commit(); });

  console.log('\n[1] Falar, conferir e aprovar');
  await tap('#fab');
  const bx = await p.locator(`${M} [data-voz]`).boundingBox();
  check(bx.height >= 60 && bx.width > 300, 'microfone grande no "+"');
  check(await p.locator(`${M} [data-save]`).isVisible() && await p.locator(`${M} #cap-t`).isVisible(), 'digitar e salvar continuam à vista');
  await p.screenshot({ path: OUT + '/voz-1-mais.png' }); await fits('"+"');
  await p.keyboard.press('Escape'); await W();
  fala = 'Marca dentista amanhã às dez, uma hora, e leva o exame';
  itens = [{ tipo: 'compromisso', titulo: 'Dentista amanhã às 10h', data: '2026-11-12', hora: '10:00', duracao: 60, situacao: 'futuro', observacao: 'Levar o exame', trechos: [{ fonte: 1, texto: 'Marca dentista amanhã às dez' }] }];
  await falar(); await p.screenshot({ path: OUT + '/voz-2-gravando.png' });
  check(await p.locator(`${M} .gv-clock`).count() === 1 && await p.locator(M).count() === 1, 'um toque já grava, com o tempo correndo');
  demora = 600; await tap(`${M} [data-vz=pronto]`);
  check((await p.locator(`${M} .vz`).innerText()).includes('Transcrevendo'), 'mostra que está transcrevendo');
  await previa(); demora = 0;
  let v = await p.locator(`${M} .vz`).innerText();
  check(v.includes('Dentista') && !v.includes('Dentista amanhã') && v.includes('12 de novembro') && v.includes('10:00') && v.includes('Levar o exame') && v.includes('Marca dentista'), 'prévia: título limpo, dia por extenso, hora, observação e o que foi dito');
  check(await p.evaluate(() => !S.events.length && !S.tasks.some(x => x.audioId)), 'nada salvo antes de confirmar');
  check(/pedido que .* falou/.test(pedido), 'a IA sabe que é um pedido falado pela própria pessoa');
  await p.screenshot({ path: OUT + '/voz-3-previa.png' }); await fits('Prévia');
  await tap(`${M} [data-act=pcAprovar]`);
  check(await p.locator(M).count() === 0 && await p.evaluate(() => S.events.some(e => e.title === 'Dentista' && e.date === '2026-11-12' && e.time === '10:00')), 'aprovou: salvo e a janela fecha');
  check(await p.evaluate(async () => { const e = S.events.find(x => x.audioId); return (await AudioDB.all('partes', [e.audioId])).length === 1; }), 'o áudio original fica guardado, ligado ao que foi criado');
  await W(500); await p.locator('.toast button', { hasText: 'Desfazer' }).tap(); await W(400);
  check(await p.evaluate(() => !S.events.length) && await p.locator(`${M} .vz .rl-it`).count() === 1, 'Desfazer tira e volta para a prévia');
  await tap(`${M} [data-act=pcAprovar]`); await limpa();
  await p.evaluate(() => App.go('gravacoes')); await W();
  check(await p.locator('.gv-vozes summary').count() === 1 && !await p.locator('.gv-vozes .gv-card').isVisible(), 'em Gravações, o áudio já resolvido fica recolhido');
  await p.evaluate(() => App.go('dashboard')); await W();

  console.log('\n[2] Só o horário, dia escolhido, texto junto, IA fora do ar');
  fala = 'Ligar para o fornecedor às três da tarde'; itens = [{ tipo: 'tarefa', titulo: 'Ligar para o fornecedor', hora: '15:00', situacao: 'futuro', trechos: [{ fonte: 1, texto: 'Ligar para o fornecedor às três da tarde' }] }];
  await falar(); await tap(`${M} [data-vz=pronto]`); await previa(); v = await p.locator(`${M} .vz`).innerText();
  check(v.includes('pus hoje') && v.includes('Mudar para amanhã'), 'sem dia dito: usa hoje, avisa e oferece amanhã');
  await tap(`${M} [data-act=pcFora]`); check(await p.locator(M).count() === 0 && await p.locator('.toast', { hasText: 'Descartado' }).count() === 1, 'descartar fecha e dá para trazer de volta');
  await limpa(); await p.evaluate(() => Capture.open({ k: '2026-11-20' })); await W(300); await p.locator(`${M} #cap-t`).fill('no bloco B');
  fala = 'Trocar a câmera'; itens = [{ tipo: 'tarefa', titulo: 'Trocar a câmera no bloco B', situacao: 'futuro', trechos: [{ fonte: 1, texto: 'Trocar a câmera' }, { fonte: 2, texto: 'no bloco B' }] }];
  await tap(`${M} [data-voz]`); await espera(() => Gravador.cur, 'gravar'); await W(900); await tap(`${M} [data-vz=pronto]`); await previa(); v = await p.locator(`${M} .vz`).innerText();
  check(v.includes('20 de novembro') && v.includes('Anotação') && pedido.includes('no bloco B'), 'vale o dia escolhido no calendário, e o texto digitado vai junto');
  await tap(`${M} [data-act=pcAprovar]`);
  iaCai = true; fala = 'Pagar a conta sexta às dez e meia';
  await falar(); await tap(`${M} [data-vz=pronto]`); await previa(); v = await p.locator(`${M} .vz`).innerText(); iaCai = false;
  check(await p.locator(`${M} .ia-falta`).count() === 0, 'com chave: sem aviso');
  check(await p.evaluate(() => { const i = Voz.local([{ n: 1, dia: '2026-11-11', texto: 'Visita no cliente amanhã às dez, observação: levar a escada' }])[0]; return i.observacao === 'levar a escada' && !/escada|observa/i.test(i.titulo) && i.hora === '10:00' && Pacote.itemHtml(i, { id: 'x', partes: [{}], itens: [i] }).includes('Observação: levar a escada'); }), 'a observação falada aparece na prévia, também quando a IA não responde');
  check(v.includes('Pagar a conta') && v.includes('13 de novembro') && v.includes('10:30') && v.includes('IA não respondeu'), 'se a IA falhar na leitura, o próprio app lê e avisa');
  await tap(`${M} [data-act=pcAprovar]`);

  console.log('\n[3] Descartar, silêncio, sem internet e sem chave');
  let q = await p.evaluate(() => S.gravacoes.length), tr = n.tr;
  await falar(); await tap(`${M} [data-vz=descartar]`); await tap(`${M} [data-yes]`); await W(500);
  check(await p.evaluate(() => S.gravacoes.length) === q && n.tr === tr, 'descartar a gravação: não guarda nem envia para a IA');
  fala = ''; await falar(); await tap(`${M} [data-vz=pronto]`); await p.waitForSelector(`${M} [data-vz=denovo]`);
  check((await p.locator(`${M} .vz`).innerText()).includes('Não reconheci'), 'silêncio: avisa e oferece gravar de novo');
  await tap(`${M} [data-vz=denovo]`); await espera(() => Gravador.cur, 'gravar de novo'); await W(900);
  await ctx.setOffline(true); fala = 'Comprar pilhas amanhã'; itens = [{ tipo: 'tarefa', titulo: 'Comprar pilhas', data: '2026-11-12', situacao: 'futuro', trechos: [{ fonte: 1, texto: 'Comprar pilhas amanhã' }] }];
  await tap(`${M} [data-vz=pronto]`); await W(500); v = await p.locator(`${M} .vz`).innerText();
  check(v.includes('Sem internet') && v.includes('salvo neste aparelho'), 'sem internet: diz que o áudio está salvo e continua depois');
  await p.screenshot({ path: OUT + '/voz-4-sem-internet.png' });
  await tap(`${M} [data-vz=fechar]`); await ctx.setOffline(false);
  await p.evaluate(() => Gravador.processar()); await espera(() => { const g = S.gravacoes[S.gravacoes.length - 1]; return g.status === 'pronta' && g.itens.length === 1; }, 'fila');
  check(await p.evaluate(() => !S.tasks.some(x => x.title === 'Comprar pilhas')), 'voltou a internet: transcreve sozinho e espera a aprovação');
  await p.evaluate(() => { S.settings.ia.key = ''; }); await falar();
  check(/ainda não está configurada.*Leitura por IA \(Gemini\)/.test(await p.textContent(`${M} .ia-falta`)) && await p.evaluate(() => { const a = document.querySelector('.vz .ia-falta').getBoundingClientRect(), r = document.querySelector('.vz .gv-clock').getBoundingClientRect(); return a.bottom <= r.top; }), 'sem chave: avisa no topo enquanto a pessoa ainda fala'); await p.screenshot({ path: OUT + '/voz-5-sem-chave.png' }); await fits('Aviso sem chave');
  await tap(`${M} [data-vz=pronto]`); await W(500);
  check((await p.locator(`${M} .vz`).innerText()).includes('Falta a chave da IA') && await p.locator(`${M} [data-vz=chave]`).count() === 1, 'sem chave: guarda, explica e leva para cadastrar');
  await tap(`${M} [data-vz=fechar]`); await p.evaluate(() => { S.settings.ia.key = 'chave-falsa'; });

  console.log('\n[4] App fechado no meio da fala');
  await falar(); await W(4500); const id = await p.evaluate(() => Gravador.cur.g.id);
  await p.reload(); await espera(i => { const g = S.gravacoes.find(x => x.id === i); return g && g.status === 'pronta' && g.itens.length; }, 'recuperar', id);
  check(true, 'recupera o que já tinha sido falado e transcreve');

  check(!errs.length, 'sem erros no console' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
