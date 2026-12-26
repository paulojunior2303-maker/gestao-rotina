// Pacote de áudios e textos: ordem, leitura como uma conversa só, conferência no aparelho, revisão, aprovar, editar, descartar, desfazer e fila.
// A IA é simulada (transcrição e itens escritos aqui): isto testa o que o app manda, confere e mostra, não a qualidade da IA de verdade.
const OUT = require('path').join(__dirname, 'output'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.clock.install({ time: new Date('2026-11-11T10:02:00-03:00') });   // quarta-feira
  // Cada áudio falso é um byte repetido: a transcrição simulada sai da tabela "falas"
  const falas = { a: 'Faz a visita lá no Jardins amanhã, tá?', b: 'Não, amanhã não dá. Vai na sexta.', c: 'E compra as luvas também.', d: 'Segue o combinado da reunião.' };
  let resposta = { resumo: '', itens: [] }, pedido = null; const chamadas = { tr: 0, recado: 0 };
  await ctx.route('https://generativelanguage.googleapis.com/**', async r => {
    const j = r.request().postDataJSON(), txt = JSON.stringify(j), ok = text => r.fulfill({ json: { candidates: [{ content: { parts: [{ text }] } }] } });
    if (txt.includes('Transcreva fielmente')) { chamadas.tr++; const d = Buffer.from(j.contents[0].parts.find(x => x.inlineData).inlineData.data, 'base64').toString(); return ok(falas[d[0]] || '[silêncio]'); }
    if (txt.includes('Tarefa: /recado')) { chamadas.recado++; pedido = { sis: JSON.stringify(j.systemInstruction || j.system_instruction || ''), txt: j.contents[0].parts.map(x => x.text).join('') }; return ok(JSON.stringify(resposta)); }
    if (txt.includes('Tarefa: /ata')) return ok(JSON.stringify({ tratados: [], combinados: ['Carlos monta a escala do sábado', 'Comprar luvas até quarta'], ata: 'ATA DE REUNIÃO' }));
    return ok('ok');
  });
  const W = (ms = 250) => p.waitForTimeout(ms), M = '.modal-wrap.open', V = '#view';
  const tap = async s => { await p.locator(s).first().tap(); await W(); };
  const espera = async (fn, m, a) => { await p.waitForFunction(fn, a, { timeout: 15000 }).catch(() => { throw new Error('FALHOU: esperando ' + m); }); };
  const fits = async n => check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${n}: cabe em 393 px`);
  const audio = (l, name) => ({ name, mimeType: '', buffer: Buffer.alloc(3000, l) });
  const escolher = async fs => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator(`${M} [data-add]`).tap()]); await fc.setFiles(fs); await W(350); };
  const it = t => p.locator('.rl-it', { hasText: t });
  const mais = t => p.evaluate(() => { document.querySelectorAll('.toast').forEach(x => x.remove()); });
  const pronto = () => espera(() => { const g = S.gravacoes[S.gravacoes.length - 1]; return g && g.status === 'pronta'; }, 'pacote lido');
  const ult = () => p.evaluate(() => S.gravacoes[S.gravacoes.length - 1]);
  await p.goto('http://localhost:8765/'); await W(500);
  await p.evaluate(() => { S.settings.ia = { key: 'chave-falsa' }; S.settings.usuario = 'Fulano'; IA.RETRY_PAUSE = 50; commit(); });

  console.log('\n[1] Juntar as peças, na ordem');
  await p.evaluate(() => App.go('gravacoes')); await W();
  await tap('[data-act=gvArq]');
  await escolher([audio('b', 'PTT-20261110-WA0008.opus'), audio('a', 'PTT-20261110-WA0007.opus')]);
  const nomes = () => p.locator(`${M} .pd-list li`).allInnerTexts();
  check((await nomes())[0].includes('WA0007') && (await nomes())[1].includes('WA0008'), 'áudios do WhatsApp entram na ordem do nome do arquivo, mesmo escolhidos ao contrário');
  check((await nomes())[0].includes('mandado em 10/11'), 'mostra o dia em que o áudio foi mandado (ontem)');
  await tap(`${M} [data-txt]`); await p.locator(`${M} [data-tx]`).fill('Leva a escada');
  await escolher([audio('c', 'gravacao solta.m4a')]);
  check(await p.locator(`${M} [data-tx]`).inputValue() === 'Leva a escada', 'escolher mais áudios não apaga o texto escrito');
  await tap(`${M} [data-mv="3"][data-d="-1"]`);
  check((await nomes())[2].includes('gravacao solta') && await p.locator(`${M} li:nth-child(4) textarea`).count() === 1, 'as setas mudam a ordem');
  await tap(`${M} [data-mv="3"][data-d="-1"]`);
  await p.evaluate(() => Gravador.compartilhado({ id: 5, texto: 'Ah, e a escada é a grande', arquivos: [] })); await W(600);
  check(await p.locator(M).count() === 1 && await p.locator(`${M} .pd-list li`).count() === 5, 'compartilhar com a janela aberta junta no mesmo pacote (não abre outra)');
  await p.locator(`${M} [name=pdDe]`).fill('meu chefe');
  await p.screenshot({ path: OUT + '/pacote-1-pecas.png' }); await fits('Peças');
  const alvos = await p.evaluate(() => [...document.querySelectorAll('.modal-wrap.open .pd button')].every(x => x.getBoundingClientRect().height >= 43.5));
  check(alvos, 'botões de pelo menos 44 px');
  await p.keyboard.press('Escape'); await W();
  check(await p.locator(`${M}`).count() === 2, 'fechar sem ler pede confirmação'); await tap(`${M} [data-no] >> nth=-1`);

  console.log('\n[2] Correção, pedido espalhado, repetido e o que faltou');
  resposta = { resumo: '• Visita no Jardins na sexta, levando a escada.\n• Comprar luvas.', itens: [
    { tipo: 'tarefa', titulo: 'Fazer a visita no Jardins na sexta', data: '2026-11-13', situacao: 'futuro', observacao: 'Levar a escada grande', trechos: [{ fonte: 1, texto: 'Faz a visita lá no Jardins amanhã' }, { fonte: 2, texto: 'Vai na sexta' }, { fonte: 3, texto: 'Leva a escada' }, { fonte: 5, texto: 'a escada é a grande' }] },
    { tipo: 'tarefa', titulo: 'Comprar as luvas', data: '2026-11-12', hora: '09:00', situacao: 'futuro', trechos: [{ fonte: 4, texto: 'compra as luvas também' }] },
    { tipo: 'tarefa', titulo: 'comprar as luvas.', situacao: 'futuro', trechos: [{ fonte: 4, texto: 'frase que ninguém disse' }] },
  ] };
  await tap(`${M} [data-go]`); await pronto(); await W(400);
  check(chamadas.tr === 3 && chamadas.recado === 1, '3 áudios transcritos e uma leitura só, do pacote inteiro');
  const pos = ['[1] ÁUDIO, mandado em terça-feira, 10/11/2026', 'amanhã, tá?', '[2] ÁUDIO', 'Vai na sexta', '[3] TEXTO', 'Leva a escada', '[4] ÁUDIO', 'luvas', '[5] TEXTO', 'a grande'].map(x => pedido.txt.indexOf(x));
  check(pos.every((x, i) => x >= 0 && (!i || x > pos[i - 1])), 'a IA recebe tudo junto, numerado, na ordem e com o dia do envio');
  check(/corrige o que foi dito antes/.test(pedido.sis) && /Não invente/.test(pedido.sis) && /Pedidos diferentes são itens separados/.test(pedido.sis), 'as regras de correção, junção e não inventar vão no pedido');
  let g = await ult();
  check(g.itens.length === 2, 'pedido repetido virou um item só');
  check((await p.evaluate(() => S.tasks.length + S.events.length)) === await p.evaluate(() => S.tasks.filter(x => !x.audioId).length + S.events.length), 'nada foi anotado antes da revisão');
  const vis = await it('visita no Jardins').innerText();
  check(vis.includes('sexta-feira, 13 de novembro') && vis.includes('Observação: Levar a escada grande') && !/Jardins na sexta/.test(vis), 'visita: um item, na sexta por extenso, escada na observação e nome limpo');
  check(vis.includes('Vai na sexta') && vis.includes('Áudio 2') && vis.includes('Texto 1'), 'cada item mostra os trechos e de onde saíram');
  const luv = await it('Comprar as luvas').innerText();
  check(luv.includes('não foi dito') && !luv.includes('09:00') && !luv.includes('ninguém disse'), 'horário que ninguém falou sai, com aviso; trecho inventado não aparece');
  check(luv.includes('Confira o dia'), 'dia que está em outro pedido fica marcado para conferir');
  await it('Comprar as luvas').locator('[data-act=pcDia]', { hasText: 'Tirar o dia' }).tap(); await W();
  check(await it('Comprar as luvas').locator('[data-act=pcDia]').count() === 2, 'sem dia: pergunta, com Hoje e Amanhã a um toque');
  await p.screenshot({ path: OUT + '/pacote-2-revisao.png', fullPage: true }); await fits('Revisão');

  console.log('\n[3] Editar, descartar, aprovar e desfazer');
  await it('Comprar as luvas').locator('[data-act=pcFora]').tap(); await W();
  check(await p.locator('.rl-it.off').count() === 1 && await p.locator('[data-act=pcTudo]').count() === 0 && await p.locator('[data-act=pcAprovar]').count() === 1, 'descartado sai da aprovação');
  await tap('.rl-it.off [data-act=pcFora]');
  await it('Comprar as luvas').locator('[data-act=pcEditar]').tap(); await W();
  await p.locator(`${M} [name=titulo]`).fill('Comprar luvas nitrílicas'); await p.locator(`${M} [name=data]`).fill('2026-11-12'); await tap(`${M} [data-submit]`);
  check((await it('luvas nitrílicas').innerText()).includes('amanhã') && await it('luvas nitrílicas').locator('.rl-falta').count() === 0, 'editado: nome e dia novos, sem pergunta');
  await tap('[data-act=pcTudo]');
  let s = await p.evaluate(() => S.tasks.filter(x => x.audioId));
  check(s.length === 2 && s.some(x => x.dueDate === '2026-11-13' && x.description === 'Levar a escada grande') && s.some(x => x.title === 'Comprar luvas nitrílicas' && x.dueDate === '2026-11-12'), 'aprovar tudo cria os dois, como na revisão');
  await W(500);   // proteção contra toque duplo
  await p.locator('.toast button', { hasText: 'Desfazer pacote' }).tap(); await W();
  check(await p.evaluate(() => S.tasks.filter(x => x.audioId).length) === 0 && await p.locator('[data-act=pcTudo]').count() === 1, 'Desfazer pacote tira tudo e os itens voltam para a revisão');
  await mais(); await it('visita no Jardins').locator('[data-act=pcAprovar]').tap(); await W();
  check(await p.evaluate(() => S.tasks.filter(x => x.audioId).length) === 1 && await p.locator('.rl-it.done').count() === 1, 'dá para aprovar um por um');
  await mais(); await tap('[data-act=pcAprovar]'); await mais();
  await p.evaluate(() => { const x = S.tasks.find(y => y.title.includes('visita')); Tasks.setStatus(x, 'concluida'); commit(); });
  await tap('[data-act=pcDesfazer]'); await tap(`${M} [data-yes]`);
  check(await p.evaluate(() => S.tasks.filter(x => x.audioId).length) === 0, '"Desfazer tudo" continua na tela depois que o aviso some');
  check(await p.evaluate(id => AudioDB.all('partes', [id]).then(l => l.length), g.id) === 3 && await p.evaluate(id => AudioDB.all('textos', [id]).then(l => l.length), g.id) === 5, 'os originais (áudios, textos e transcrições) continuam guardados');

  console.log('\n[4] A tarefa sabe de onde saiu');
  await mais(); await tap('[data-act=pcTudo]'); await mais();
  await p.evaluate(() => Actions.tkEdit ? Actions.tkEdit({ id: S.tasks.find(x => x.title.includes('visita')).id }) : Tasks.form(S.tasks.find(x => x.title.includes('visita')))); await W(500);
  check(await p.locator(`${M} .tk-origem audio`).count() === 2 && (await p.locator(`${M} .tk-origem`).innerText()).includes('Vai na sexta'), 'editar tarefa: ouve os áudios de onde ela saiu e lê os trechos');
  await p.locator(`${M} .tk-origem`).scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + '/pacote-3-origem.png' }); await fits('Origem');
  await tap(`${M} [data-submit]`);
  check(await p.evaluate(() => { const x = S.tasks.find(y => y.title.includes('visita')); return !!x.audioId && !!x.audioItem; }), 'salvar a edição mantém a ligação com o áudio');

  console.log('\n[5] Conferência no aparelho');
  const conf = (itens, fontes, extra) => p.evaluate(([i, f, e]) => Pacote.conferir(IA.itensNorm(i), f, e), [itens, fontes, extra]);
  const F = (...l) => l.map((texto, i) => ({ n: i + 1, texto, dia: '2026-11-11' }));
  let c = await conf([{ titulo: 'Fazer a visita', data: '2026-11-12', situacao: 'futuro', trechos: [{ fonte: 1, texto: 'visita amanhã' }, { fonte: 2, texto: 'não, sexta' }] }], F('faz a visita amanhã', 'não, sexta'));
  check(c[0].outraData === '2026-11-13' && /sexta/.test(c[0].pergunta), 'IA que ignorou a correção é pega: a revisão pergunta se é sexta');
  c = await conf([{ titulo: 'Ligar para o Carlos', data: '2026-11-12', hora: '10:00', situacao: 'futuro', trechos: [{ fonte: 1, texto: 'liga pro Carlos amanhã às dez' }] }], F('liga pro Carlos amanhã às dez'));
  check(c[0].hora === '10:00' && c[0].data === '2026-11-12' && !c[0].pergunta, 'horário dito por extenso ("às dez") é aceito');
  c = await conf([{ titulo: 'Conferir a DVR', data: '2026-11-13', hora: '14:00', situacao: 'futuro', trechos: [{ fonte: 1, texto: 'confere a DVR' }] }, { titulo: 'Reunião', situacao: 'futuro', trechos: [{ fonte: 2, texto: 'reunião sexta às 14h' }] }], F('confere a DVR', 'reunião sexta às 14h'));
  check(c[0].data === '2026-11-13' && /Confira o dia/.test(c[0].pergunta) && /Confira o horário/.test(c[0].pergunta), 'dia e horário de outro pedido ficam marcados para conferir');
  c = await conf([{ titulo: 'Regar a planta', repete: 'dias', dias: [1, 3, 9], situacao: 'futuro', trechos: [{ fonte: 1, texto: 'rega a planta segunda e quarta' }] }, { titulo: 'Ver', repete: 'xpto', situacao: 'futuro', trechos: 'lixo' }], F('rega a planta segunda e quarta'));
  check(c[0].repete === 'dias' && c[0].dias.join() === '1,3' && c[1].repete === '', 'repetição válida passa; valor estranho é ignorado');
  check(await p.evaluate(() => Pacote.quando({ repete: 'dias', dias: [1], titulo: 'x' }, { date: '2026-11-11', itens: [] })).then(x => /16 de nov/.test(x) && /segunda/i.test(x)), 'repetida começa no primeiro dia certo');
  check(await p.evaluate(() => Pacote.digitos('às dez e meia e às três da tarde')) === 'às 10h30 e às 3h da tarde', 'números por extenso viram horário');
  check(await p.evaluate(() => { const g = { id: 'zz', date: U.today(), tipo: 'audio', partes: [], itens: [{ id: 'i1', titulo: 'Entrega', tipo: 'compromisso', data: '', hora: '10:00', situacao: 'futuro' }] }; Pacote.aprovar(g, g.itens); const x = S.tasks.find(y => y.audioId === 'zz'); S.tasks = S.tasks.filter(y => y !== x); return x && !x.dueDate && !x.dueTime && x.description.includes('10:00'); }), 'compromisso com hora e sem dia vai para a Caixa de entrada com a hora na observação');

  console.log('\n[6] Sem internet e sem chave: nada se perde');
  await mais(); await ctx.setOffline(true);
  await p.evaluate(() => { App.ui.gvId = null; App.go('gravacoes'); App.render(); }); await W(); await tap('[data-act=gvArq]');
  resposta = { resumo: 'x', itens: [{ tipo: 'tarefa', titulo: 'Fazer a visita', data: '2026-11-12', situacao: 'futuro', trechos: [{ fonte: 1, texto: 'Faz a visita' }] }] };
  await escolher([audio('a', 'um.opus')]); await tap(`${M} [data-go]`); await W(500);
  check((await p.textContent(V)).includes('Sem internet') && (await ult()).status === 'pendente', 'sem internet: fica na fila, com aviso claro');
  await p.evaluate(() => { S.settings.ia.key = ''; }); await ctx.setOffline(false); await W(300); await p.evaluate(() => Gravador.processar()); await W(400);
  check((await p.textContent(V)).includes('Falta a chave da IA'), 'sem chave: diz o que falta e que o áudio está guardado');
  await p.reload(); await W(600);
  await p.evaluate(() => { S.settings.ia = { key: 'chave-falsa' }; commit(); Gravador.processar(); }); await pronto();
  g = await ult(); check(g.itens.length === 1 && g.itens[0].data === '2026-11-12', 'com internet e chave de volta (mesmo fechando o app), lê sozinho');

  // Sem chave: avisa no topo ANTES de montar, deixa montar, guarda e fecha limpo
  await p.evaluate(() => { S.settings.ia.key = ''; App.ui.gvId = null; App.render(); }); await tap('[data-act=gvArq]');
  check(await p.locator(`${M} .pd > :first-child.ia-falta`).count() === 1 && /ainda não está configurada.*fica guardado em Gravações.*Leitura por IA \(Gemini\)/.test(await p.textContent(`${M} .ia-falta`)), 'sem chave: o aviso é a primeira coisa da tela, antes de montar');
  check((await p.textContent(`${M} [data-go]`)) === 'Guardar pacote' && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'o botão diz o que vai acontecer, e cabe em 393 px');
  await p.screenshot({ path: OUT + '/pacote-sem-chave.png' });
  let nG = await p.evaluate(() => S.gravacoes.length);
  await tap(`${M} [data-txt]`); await p.locator(`${M} [data-tx]`).fill('Visita no cliente na sexta');
  await p.evaluate(() => { window.__sobra = null; new MutationObserver(() => { if (window.__sobra === null && document.querySelector('#view .ps-head')) window.__sobra = document.querySelectorAll('.modal-wrap').length; }).observe(document.body, { childList: true, subtree: true }); });
  await tap(`${M} [data-go]`); await W(400);
  check(await p.evaluate(() => S.gravacoes.length) === nG + 1 && await p.evaluate(() => window.__sobra) === 0, `guardou, e a janela já tinha saído quando a tela abriu (${await p.evaluate(() => window.__sobra)})`);
  await p.evaluate(() => { App.ui.gvId = null; App.render(); }); await tap('[data-act=gvArq]'); await tap(`${M} [data-txt]`); await p.locator(`${M} [data-tx]`).fill('Comprar luvas'); await tap(`${M} [data-chave]`); await W(500);
  check(await p.evaluate(() => S.gravacoes.length) === nG + 2 && await p.evaluate(() => App.route) === 'config' && await p.locator('#ia-key').isVisible(), '"Configurar agora" guarda o que já foi montado e abre o lugar da chave');
  await p.evaluate(() => { S.gravacoes = S.gravacoes.slice(0, -2); S.settings.ia.key = 'chave-falsa'; commit(); App.go('gravacoes'); }); await W(400); await tap('[data-act=gvArq]');
  check(await p.locator(`${M} .ia-falta`).count() === 0 && (await p.textContent(`${M} [data-go]`)) === 'Ler e revisar', 'com chave: sem aviso'); await p.keyboard.press('Escape'); await W(400);

  console.log('\n[7] Combinados de reunião passam pela mesma revisão');
  await p.evaluate(() => { S.gravacoes.push({ id: 'reu', at: '2026-11-11T12:00:00Z', date: '2026-11-11', time: '09:00', dur: 1800, status: 'pronta', partes: [], tipo: 'reuniao', titulo: 'Equipe', resumo: 'ATA', combinados: ['Carlos monta a escala do sábado', 'Comprar luvas até quarta'], audio: false, dev: Fire.dev }); commit(); Actions.gvOpen({ id: 'reu' }); }); await W(400);
  const antes = await p.evaluate(() => S.tasks.length);
  await tap('[data-act=gvTasks]'); await W(400);
  check(await p.evaluate(() => S.tasks.length) === antes && await p.locator('.rl-it').count() === 2, '"Virar tarefas" abre a revisão; nada entra sem aprovar');
  await tap('[data-act=pcTudo]');
  check(await p.evaluate(() => S.tasks.filter(x => x.audioId === 'reu').length) === 2, 'aprovado: as duas viram tarefas');

  check(!errs.length, 'sem erros no console' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
