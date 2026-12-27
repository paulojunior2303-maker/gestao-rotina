// Caixa postal do Dito (js/caixa.js): chega sozinho à revisão, nada entra calado, não duplica, liga e desliga. Nuvem simulada (tests/fake-fire.js).
// As regras do banco e a biblioteca real do Firebase são conferidas em tests/regras/caixa.test.mjs.
const OUT = require('path').join(__dirname, 'output'); require('fs').mkdirSync(OUT, { recursive: true });
const fs = require('fs'), path = require('path'), { chromium } = require('playwright'), F = require('./fake-fire');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
const EXEMPLO = fs.readFileSync(path.join(__dirname, '../exemplos/captura-exemplo.json'), 'utf8');
(async () => {
  const b = await chromium.launch(), EU = { uid: 'u1', email: 'eu@teste.com', name: 'Eu' }, M = '.modal-wrap.open';
  const W = (p, ms = 350) => p.waitForTimeout(ms), txt = async (p, s) => (await p.textContent(s)).replace(/\s+/g, ' ').trim();
  const cfg = async p => { await p.evaluate(() => { App.ui.cfgOpen = { externa: true }; App.ui.cfgJump = 'externa'; location.hash = '#config'; App.render(); }); await W(p); };
  const hoje = async p => { await p.evaluate(() => { App.ui.gvId = null; location.hash = '#dashboard'; App.render(); }); await W(p); };
  const cabe = async (p, m) => check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), m + ': cabe na tela');
  const chaves = () => Object.keys(F.docs), msgs = () => chaves().filter(k => k.includes('/mensagens/')), caixa = () => F.docs[chaves().find(k => /caixas\/[^/]+$/.test(k))], raiz = () => chaves().find(k => /caixas\/[^/]+$/.test(k));
  // O que o remetente faz: corta o JSON em pedaços. so = manda só alguns
  const manda = async (id, itens, { em = new Date().toISOString(), de = 1, so = null, cru = null } = {}) => {
    const t = cru || JSON.stringify({ flowfire: 'captura', v: 1, id, em, itens }), tam = Math.ceil(t.length / de);
    for (let n = 0; n < de; n++) if (!so || so.includes(n)) F.docs[`${raiz()}/mensagens/${id}.${n}`] = { chave: caixa().chave, id, n, de, dados: t.slice(n * tam, (n + 1) * tam) };
    for (const p of F.pages) await p.evaluate(() => window.__ffNotify()).catch(() => {}); await W(F.pages[0], 700);
  };
  const T = texto => ({ tipo: 'texto', texto });

  console.log('\n[1] Ligar: conta, regras, criar');
  const p = await F.device(b, EU);
  await cfg(p);
  check((await txt(p, '#cx-corpo')).includes('Precisa da Conta FlowFire') && await p.locator('.cx-sim').count() === 0, 'sem conta: diz o que falta; simulação não existe no app oficial');
  await p.evaluate(() => { window.__ffSemRegras = true; }); await p.evaluate(() => Fire.connect()); await W(p, 900); await cfg(p);
  check((await txt(p, '#cx-corpo')).includes('falta publicar as regras novas'), 'regras não publicadas: diz isso, sem erro técnico');
  await p.evaluate(() => { window.__ffSemRegras = false; }); await p.tap('[data-act=cxTentar]'); await W(p);
  check(await p.locator('[data-act=cxCriar]').isVisible() && !raiz(), 'regras publicadas: oferece criar; nada é criado sozinho');
  await p.tap('[data-act=cxCriar]'); await W(p, 600);
  const cx = caixa();
  check(cx.dono === 'u1' && cx.ligada && cx.chave.length >= 40 && /^canais\/oficial\/caixas\/[\w-]{20}$/.test(raiz()) && (await txt(p, '#cfg-externa h3 small')) === 'Caixa postal ligada', 'criada: do dono, com chave sorteada');
  check(await p.evaluate(() => { const c = Caixa.cx.chave; return ![JSON.stringify(S), JSON.stringify(localStorage), JSON.stringify(Transfer.semChave(S)), document.documentElement.innerHTML].some(t => t.includes(c)); }), 'a chave não vai para os dados, o backup, o aparelho nem a tela');
  check(await p.evaluate(() => { const l = Caixa.dados().split('\n'); return /^FLOWFIRE_CAIXA_URL=https:\/\/firestore\.googleapis\.com\/v1\/projects\/.+\/caixas\/[\w-]+\/mensagens$/.test(l[0]) && l[1] === 'FLOWFIRE_CAIXA_CHAVE=' + Caixa.cx.chave; }), 'os dados para o Dito: endereço e chave');
  await p.screenshot({ path: OUT + '/caixa-1-config.png' }); await cabe(p, 'Configurações');

  console.log('\n[2] Um texto: chega sozinho, sem IA, e espera a revisão');
  await hoje(p); await manda('wa-1', [T('Ligar para o fornecedor amanhã às 10h')]);
  const amanha = await p.evaluate(() => U.addDays(U.today(), 1));
  check(await p.evaluate(() => S.tasks.length + S.events.length + S.occurrences.length) === 0, 'nada entrou em tarefas, calendário ou imprevistos');
  check((await txt(p, '.cx-linha')).includes('1 mensagem do Dito') && (await txt(p, '.toast')).includes('Chegou uma mensagem do Dito'), 'Hoje avisa que chegou');
  check(!msgs().length, 'recolhida, sai da nuvem'); await p.screenshot({ path: OUT + '/caixa-2-hoje.png' }); await cabe(p, 'Hoje');
  await p.tap('.cx-linha'); await W(p);
  const rev = await txt(p, '#view, main');
  check(rev.includes('Veio do WhatsApp via Dito') && rev.includes('Ligar para o fornecedor') && rev.includes('das 10:00 às 10:30') && rev.includes('Nada foi anotado ainda'), 'a revisão mostra origem, dia e hora');
  await p.screenshot({ path: OUT + '/caixa-3-revisao.png', fullPage: true }); await cabe(p, 'Revisão');
  await p.tap('[data-act=pcAprovar]'); await W(p);
  const t = await p.evaluate(() => S.tasks[0]);
  check(t.title === 'Ligar para o fornecedor' && t.dueDate === amanha && t.dueTime === '10:00' && t.veio.id === 'wa-1', 'aprovado: vira tarefa com a origem');
  await hoje(p); check(await p.locator('.cx-linha').count() === 0, 'revisado: o aviso some de Hoje');
  await p.evaluate(() => { App.ui.gvId = 'cx-wa-1'; location.hash = '#gravacoes'; App.render(); }); await W(p);
  await p.tap('[data-act=pcVoltar], [data-act=pcDesfazer]'); await W(p); if (await p.locator(`${M} [data-yes]`).count()) { await p.tap(`${M} [data-yes]`); await W(p); }
  check(await p.evaluate(() => S.tasks.length) === 0 && await p.evaluate(() => Pacote.pendentes(Gravador.find('cx-wa-1')).length) === 1, 'Desfazer tira a tarefa e devolve o item à revisão');

  console.log('\n[3] Não duplica');
  await manda('wa-1', [T('Ligar para o fornecedor amanhã às 10h')]);
  check(await p.evaluate(() => S.gravacoes.length) === 1 && !msgs().length, 'a mesma mensagem de novo: continua uma só');
  await p.evaluate(async () => { await Gravador.excluir(Gravador.find('cx-wa-1')); }); await manda('wa-1', [T('Ligar para o fornecedor amanhã às 10h')]);
  check(await p.evaluate(() => S.gravacoes.length) === 0 && !msgs().length, 'excluída, não volta');
  const D = await F.device(b, EU); await D.evaluate(() => Fire.connect()); await W(D, 1200);
  check(await D.evaluate(() => Caixa.cx && Caixa.cx.id) === raiz().split('/').pop(), 'outro aparelho da conta usa a mesma caixa');
  await manda('wa-2', [T('Conferir a escada')]); await W(p, 1800);
  check(await p.evaluate(() => S.gravacoes.length) === 1 && await D.evaluate(() => S.gravacoes.length) === 1 && !msgs().length, 'dois aparelhos abertos: uma só, nos dois');
  await D.evaluate(() => { Caixa.volta = async () => {}; });   // daqui em diante só o primeiro recolhe

  console.log('\n[4] "Amanhã" conta do dia do envio; vários tipos de texto');
  const ontem = new Date(Date.now() - 86400000).toISOString();
  await manda('wa-3', [T('Pagar a conta amanhã')], { em: ontem });
  check(await p.evaluate(() => Gravador.find('cx-wa-3').itens[0].data === U.today()), 'mandado ontem com "amanhã": é hoje');
  await manda('wa-4', [T('Comprar fita'), T('Reunião com a equipe amanhã às 15h'), T('Perdi 30min com o portão travado')]);
  check(await p.evaluate(() => Gravador.find('cx-wa-4').itens.map(i => i.tipo).join()) === 'tarefa,compromisso,imprevisto', 'três textos, três itens para revisar, cada um com o tipo certo');
  await hoje(p); check((await txt(p, '.cx-linha')).includes('mensagens do Dito'), 'várias: a linha conta todas');

  console.log('\n[5] Áudio, foto e texto juntos, em pedaços');
  await manda('ex-1', null, { cru: EXEMPLO, de: 3, so: [0, 2] });
  check(!await p.evaluate(() => Gravador.find('cx-ex-1')) && msgs().length === 2, 'faltando um pedaço: espera na caixa');
  await cfg(p); check((await txt(p, '#cx-corpo')).includes('1 pela metade'), 'Configurações diz que chegou pela metade');
  await manda('ex-1', null, { cru: EXEMPLO, de: 3, so: [1] });
  let g = await p.evaluate(async () => { const x = Gravador.find('cx-ex-1'); return { n: x.partes.length, st: x.status, bytes: (await AudioDB.all('partes', [x.id])).map(a => a.blob.size) }; });
  check(g.n === 3 && g.st === 'pendente' && g.bytes.length === 2 && g.bytes.every(x => x > 1000) && !msgs().length, 'completou: áudio, foto e texto guardados, esperando a chave da IA');
  let resposta = { resumo: 'Material', itens: [{ tipo: 'tarefa', titulo: 'Separar o material', data: '', hora: '', trechos: [{ fonte: 1, texto: 'Separar o material' }] }, { tipo: 'tarefa', titulo: 'Conferir as luvas', data: '', hora: '', trechos: [{ fonte: 2, texto: 'Conferir as luvas' }] }] };
  await p.context().route('https://generativelanguage.googleapis.com/**', r => { const s = JSON.stringify(r.request().postDataJSON()), ok = x => r.fulfill({ json: { candidates: [{ content: { parts: [{ text: x }] } }] } }); return ok(s.includes('Transcreva fielmente') ? 'Conferir as luvas.' : s.includes('Leia esta foto') ? 'Bilhete' : s.includes('/recado') ? JSON.stringify(resposta) : 'ok'); });
  await p.evaluate(() => { S.settings.ia = { ...(S.settings.ia || {}), key: 'chave-de-teste' }; commit(); Gravador.processar(); });
  await p.waitForFunction(() => Gravador.find('cx-ex-1').status === 'pronta', null, { timeout: 15000 });
  check(await p.evaluate(() => Gravador.find('cx-ex-1').itens.length) === 2 && await p.evaluate(() => S.tasks.length) === 0, 'com a chave: a IA lê e os itens esperam a revisão, um a um');
  await p.evaluate(() => Actions.gvOpen({ id: 'cx-ex-1' })); await W(p); await p.locator('[data-act=pcAprovar]').first().tap(); await W(p); await p.locator('[data-act=pcFora]').first().tap(); await W(p);
  check(await p.evaluate(() => S.tasks.length) === 1 && await p.locator('.gv-foto, [data-gv-audio] img').count() > 0, 'aprovar um e descartar outro; os originais continuam ali');

  console.log('\n[6] Mensagem com defeito e mensagem maldosa');
  await manda('ruim-1', null, { cru: '{isto não é json' });
  check(msgs().length === 1 && (await txt(p, '.toast')).includes('com defeito'), 'com defeito: avisa e não apaga'); await cfg(p);
  check((await txt(p, '#cx-corpo')).includes('1 com defeito'), 'aparece em Configurações');
  await p.tap('[data-act=cxEsvaziar]'); await W(p); await p.tap(`${M} [data-yes]`); await W(p); check(!msgs().length, 'Apagar esvazia a caixa');
  await manda('mau-1', [T('<img src=x onerror="window.__mau=1"> amanhã')]); await p.evaluate(() => Actions.gvOpen({ id: 'cx-mau-1' })); await W(p); await hoje(p);
  check(!await p.evaluate(() => window.__mau), 'texto com HTML é só texto');

  console.log('\n[7] Desligar, com mensagem esperando, e ligar de novo');
  await cfg(p); await p.tap('[data-change=cxOn]'); await W(p);
  check(caixa().ligada === false && (await txt(p, '#cfg-externa h3 small')) === 'Ligada' && (await txt(p, '#cx-corpo')).includes('não consegue deixar mensagens novas'), 'um toque desliga na nuvem, para todos os aparelhos');
  await manda('wa-9', [T('Estava a caminho')]);
  check(!await p.evaluate(() => Gravador.find('cx-wa-9')) && (await txt(p, '#cx-corpo')).includes('chegam se você ligar de novo'), 'o que já estava na caixa fica guardado, sem entrar');
  await p.tap('[data-change=cxOn]'); await W(p, 900);
  check(caixa().ligada === true && !!await p.evaluate(() => Gravador.find('cx-wa-9')) && !msgs().length, 'ligou de novo: chega');
  await p.evaluate(() => { const u = Fire.api.d.update; Fire.api.d.update = () => Promise.reject(new Error('unavailable')); window.__volta = () => { Fire.api.d.update = u; }; });
  await p.tap('[data-change=cxOn]'); await W(p); await manda('wa-10', [T('Sem internet')]);
  check(caixa().ligada === true && !await p.evaluate(() => Gravador.find('cx-wa-10')) && (await txt(p, '#cx-corpo')).includes('quando a internet voltar'), 'desligar sem internet: este aparelho para na hora');
  await p.evaluate(() => { window.__volta(); window.__ffNotify(); }); await W(p, 600);
  check(caixa().ligada === false, 'e a caixa fecha quando a internet volta');
  const velha = caixa().chave; await cfg(p); await p.tap('[data-act=cxChave]'); await W(p); await p.tap(`${M} [data-yes]`); await W(p); check(caixa().chave !== velha && caixa().chave.length >= 40, 'trocar a chave');
  await p.evaluate(() => Fire.disconnect()); await W(p); check(await p.evaluate(() => Caixa.cx === undefined && !Caixa.unsubs.length), 'saiu da conta: para de ouvir');

  console.log('\n[8] Site de teste: simular sem conta');
  const s = await F.device(b, EU, 'http://localhost:8765/dist/gestao-rotina-teste.html'); await cfg(s);
  await s.tap('[data-act=cxSimTexto]'); await W(s, 600);
  check(await s.evaluate(() => S.gravacoes.length) === 1 && await s.evaluate(() => S.tasks.length) === 0, 'texto de exemplo chega à revisão'); await s.screenshot({ path: OUT + '/caixa-4-simular.png' });
  await s.tap('[data-act=cxSimDeNovo]'); await W(s); check(await s.evaluate(() => S.gravacoes.length) === 1 && (await txt(s, '.toast')).includes('já tinha chegado'), 'repetir a última: não duplica');
  await s.setInputFiles('[data-change=cxSimArq]', path.join(__dirname, '../exemplos/captura-exemplo.json')); await W(s, 700);
  check(await s.evaluate(() => Gravador.find('cx-exemplo-1').partes.length) === 3, 'arquivo de exemplo: texto, áudio e foto'); await cabe(s, 'Simular');
  const errs = [p, D, s].flatMap(x => x.errs); check(!errs.length, 'sem erros no console ' + errs);
  await b.close();
})().catch(e => { console.error(e.message.startsWith('FALHOU') ? e.message : 'ERRO ' + e.message); process.exit(1); });
