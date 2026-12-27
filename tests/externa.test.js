// Captura pelo WhatsApp via Dito (js/externa.js): link de texto, arquivo com áudio, foto e vários itens, origem, Desfazer, repetida, desligar e abuso. IA simulada.
const OUT = require('path').join(__dirname, 'output'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
const B = 'http://localhost:8765/', M = '.modal-wrap.open';
(async () => {
  const b = await chromium.launch(), errs = [];
  const nova = async (extra = {}) => {
    const ctx = await b.newContext({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', ...extra });
    ctx.setDefaultTimeout(8000);
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await p.clock.install({ time: new Date('2026-11-11T10:02:00-03:00') });   // quarta-feira
    return { ctx, p };
  };
  const { ctx, p } = await nova(), W = (ms = 300) => p.waitForTimeout(ms);
  let resposta = { resumo: '', itens: [] }, pedido = ''; const lidos = { audio: 0, foto: 0 }, tipos = [];
  await ctx.route('https://generativelanguage.googleapis.com/**', async r => {
    const j = r.request().postDataJSON(), txt = JSON.stringify(j), ok = text => r.fulfill({ json: { candidates: [{ content: { parts: [{ text }] } }] } }), d = j.contents[0].parts.find(x => x.inlineData);
    if (txt.includes('Transcreva fielmente')) { lidos.audio++; return ok('Compra as luvas amanhã.'); }
    if (txt.includes('Leia esta foto')) { lidos.foto++; tipos.push(d.inlineData.mimeType); return ok('Trocar a fonte da câmera 7\nNa foto: um bilhete.'); }
    if (txt.includes('Tarefa: /recado')) { pedido = JSON.stringify(j.systemInstruction) + j.contents[0].parts.map(x => x.text).join(''); return ok(JSON.stringify(resposta)); }
    return ok('ok');
  });
  const link = (ts, id, em) => '#capturar' + ts.map(t => '&t=' + encodeURIComponent(t)).join('') + (id ? '&id=' + id : '') + (em ? '&em=' + encodeURIComponent(em) : '');
  const abre = async h => { await p.evaluate(x => { location.hash = x; }, h); await W(450); };
  const txt = s => p.textContent(s), n = () => p.evaluate(() => S.tasks.length + S.events.length + S.occurrences.length + S.gravacoes.length);
  const fecha = async () => { await p.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))); await W(); };
  const cabe = async m => check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), m + ': cabe em 393 px');

  console.log('\n[1] Link com um texto: preenche o "+", não grava nada sozinho');
  await p.goto(B + link(['Ligar para o fornecedor amanhã às 10h'], 'wa-1', '2026-11-11T09:58:00-03:00')); await W(700);
  check(await p.inputValue('#cap-t') === 'Ligar para o fornecedor amanhã às 10h', 'app fechado: o link abre a folha já preenchida');
  check((await txt('.cap-lido')).includes('amanhã, quinta-feira, 12 de novembro, das 10:00 às 10:30'), 'com a mesma prévia do "+"');
  check((await txt(`${M} .cap-veio`)).includes('Veio do WhatsApp via Dito, mandado hoje às 09:58'), 'diz de onde veio e quando foi mandado');
  check(await p.evaluate(() => location.hash) === '#dashboard' && await n() === 0, 'o texto sai do endereço e nada foi gravado');
  await p.screenshot({ path: OUT + '/externa-1-link.png' }); await cabe('Folha');
  await p.tap(`${M} [data-save]`); await W();
  let x = await p.evaluate(() => S.tasks[0]);
  check(x.title === 'Ligar para o fornecedor' && x.dueDate === '2026-11-12' && x.dueTime === '10:00', 'Salvar cria a tarefa como no "+"');
  check(x.veio.via === 'dito' && x.veio.id === 'wa-1' && x.veio.texto === 'Ligar para o fornecedor amanhã às 10h', 'com a origem e o texto original guardados');
  await p.tap('.toast button'); await W(); check(await n() === 0, 'Desfazer tira a tarefa');
  await abre(link(['Comprar luvas'], 'wa-2')); check((await txt('.cap-lido')).includes('Caixa de entrada'), 'texto sem dia: Caixa de entrada');
  await p.tap(`${M} [data-save]`); await W();
  await p.evaluate(() => App.go('tarefas')); await W(400);
  check((await txt('.task.cx')).includes('via Dito'), 'a lista mostra "via Dito"'); await cabe('Caixa de entrada');
  await p.tap('.task.cx .tk-body'); await W(); check((await txt(M)).includes('via Dito'), 'Editar resume a origem em Mais detalhes');
  check((await txt(`${M} .tk-origem`)).includes('Veio do WhatsApp via Dito') && (await txt(`${M} .tk-origem .rl-de`)).trim() === 'Comprar luvas', 'e mostra o texto como foi mandado'); await fecha();

  console.log('\n[2] Repetida, vazia, fechar sem salvar');
  await abre(link(['Comprar luvas'], 'wa-2')); check(await p.locator(M).count() === 0 && (await txt('.toast')).includes('já está no FlowFire'), 'o mesmo link de novo não duplica');
  await p.tap('.toast button'); await W(450); check(await p.inputValue('#cap-t') === 'Comprar luvas', 'mas dá para pôr de novo');
  await fecha(); check((await txt('.toast')).includes('não foi salva') && await n() === 1, 'fechar sem salvar avisa e não grava');
  await p.tap('.toast button'); await W(450); check(await p.inputValue('#cap-t') === 'Comprar luvas', 'com "Abrir de novo"'); await fecha();
  await abre('#capturar'); check(await p.locator(M).count() === 0 && (await txt('.toast')).includes('vazia'), 'link sem texto: só avisa');

  console.log('\n[3] Mandado em outro dia');
  const ler = (t, em) => p.evaluate(([t, em]) => { const r = Capture.ler(t, U.today(), null, null, Externa.ref({ em })); return { d: r.x.dueDate, h: r.x.dueTime, av: r.avisos.map(a => a.msg).join('|') }; }, [t, em]);
  let r = await ler('Visita amanhã às 15h', '2026-11-10T21:40:00-03:00'); check(r.d === '2026-11-11' && r.h === '15:00', '"amanhã" mandado ontem é hoje');
  r = await ler('Ligar hoje', '2026-11-10T21:40:00-03:00'); check(r.d === '2026-11-10' && /já passou/.test(r.av), '"hoje" mandado ontem: avisa que passou, com atalhos');
  r = await ler('Tomar remédio todo dia às 20h', '2026-11-09T21:40:00-03:00'); check(r.d === '2026-11-11', 'repetição mandada antes começa hoje, não atrasada');
  r = await ler('Conferir daqui a 2 horas', '2026-11-11T09:00:00-03:00'); check(r.h === '11:00', '"daqui a 2 horas" conta da hora em que foi mandado');
  r = await ler('Visita amanhã', '2027-01-01T00:00:00-03:00'); check(r.d >= '2026-11-12', 'data de envio no futuro não puxa o dia para trás');
  check(await p.evaluate(() => Externa.lerLink('#capturar&t=a&em=2027-01-01T00:00:00Z').veio.em) === '', 'e o link com data no futuro perde a data');

  console.log('\n[4] Outros tipos e texto hostil');
  await abre(link(['Reunião com o fornecedor sexta às 9h'], 'wa-3')); await p.tap(`${M} [data-save]`); await W();
  check(await p.evaluate(() => S.events[0].veio.id) === 'wa-3', 'reunião escrita também guarda a origem');
  await p.evaluate(() => Events.view(S.events[0])); await W(); check((await txt(M)).includes('Veio do WhatsApp via Dito'), 'e mostra no detalhe'); await fecha();
  await abre(link(['Imprevisto: câmera caiu'], 'wa-4')); await p.tap(`${M} [data-save]`); await W();
  check(await p.evaluate(() => S.occurrences[0].veio.id) === 'wa-4' && (await txt('.oc-card')).includes('via Dito'), 'imprevisto: origem no quadro de Hoje');
  await abre(link(['<img src=x onerror="window.furou=1"> teste'], '"><b>x')); await p.tap(`${M} [data-save]`); await W();
  await p.evaluate(() => App.go('tarefas')); await W(400);
  check(!(await p.evaluate(() => window.furou)) && await p.locator('#view img[src=x]').count() === 0 && await p.evaluate(() => /^[\w-]*$/.test(S.tasks.slice(-1)[0].veio.id)), 'HTML no link aparece como texto e o id é limpo');
  check(await p.evaluate(() => { const l = Externa.lerLink('#capturar' + '&t=' + 'a'.repeat(9000) + '&t=b'.repeat(50)); return l.itens.length === 20 && l.itens[0].texto.length === 4000; }), 'limites de tamanho e de itens');
  await p.tap('#fab'); await W(); await p.fill('#cap-t', 'Minha anotação'); await abre(link(['Do Dito'], 'wa-5'));
  check(await p.inputValue('#cap-t') === '' && (await p.locator(`${M} .pl-list li`).allInnerTexts()).join('|').replace(/\s+/g, ' ').includes('Minha anotação') && (await txt(`${M} .pl-list`)).includes('via Dito'), 'com a folha em uso, soma na pilha sem apagar o que estava escrito');
  await p.locator(`${M} [data-rm]`).first().tap(); await W(); await p.locator(`${M} [data-rm]`).first().tap(); await W(); await fecha();

  console.log('\n[5] Arquivo: texto, áudio e foto');
  const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 120; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 300, 120); g.fillStyle = '#000'; g.font = '20px sans-serif'; g.fillText('Trocar a fonte da câmera 7', 10, 60); return c.toDataURL('image/png').split(',')[1]; });
  const cap = (o = {}) => ({ flowfire: 'captura', v: 1, id: 'wa-9', em: '2026-11-10T21:40:00-03:00', itens: [{ tipo: 'texto', texto: 'Ver isso com o Carlos' }, { tipo: 'audio', nome: 'audio.ogg', mime: 'audio/ogg', dados: Buffer.alloc(3000, 'a').toString('base64') }, { tipo: 'foto', nome: 'bilhete.png', mime: 'image/png', dados: png }], ...o });
  const arq = o => ({ name: 'captura.flowfire.json', mimeType: 'application/json', buffer: Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)) });
  const anexa = async f => { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); if (!(await p.locator(M).count())) { await p.tap('#fab'); await W(); } const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.tap(`${M} [data-add]`)]); await fc.setFiles(f); await W(500); };
  const antes = await p.evaluate(() => S.tasks.length);
  await anexa(arq(cap())); check(await p.locator(`${M} .pl-list li`).count() === 3 && await p.locator(`${M} .pl-list li small`, { hasText: 'via Dito' }).count() === 3, 'os três caem na pilha do "+", na ordem, marcados');
  await p.screenshot({ path: OUT + '/externa-2-pilha.png' }); await cabe('Pilha');
  await p.tap(`${M} [data-save]`); await W(500);
  check((await txt(M)).includes('Falta a chave da IA') && await p.evaluate(() => S.gravacoes[0].status) === 'pendente', 'sem a chave: fica em Gravações, esperando'); await fecha();
  check(await p.evaluate(() => S.tasks.length) === antes, 'e nada entrou nas tarefas');
  resposta = { resumo: '', itens: [{ tipo: 'tarefa', titulo: 'Comprar as luvas', data: '2026-11-11', situacao: 'futuro', trechos: [{ fonte: 2, texto: 'Compra as luvas amanhã' }] }, { tipo: 'tarefa', titulo: 'Trocar a fonte da câmera 7', situacao: 'futuro', trechos: [{ fonte: 3, texto: 'Trocar a fonte da câmera 7' }] }] };
  await p.evaluate(() => { S.settings.ia = { key: 'chave-falsa' }; IA.RETRY_PAUSE = 50; commit(); Gravador.processar(); });
  await p.waitForFunction(() => S.gravacoes[0].status === 'pronta', null, { timeout: 15000 });
  check(lidos.audio === 1 && lidos.foto === 1 && tipos[0] === 'image/png', 'com a chave: áudio transcrito e foto lida, uma vez cada');
  check(/FOTO mandada por quem usa o app/.test(pedido) && /ÁUDIO gravado por quem usa o app/.test(pedido) && /TEXTO escrito por quem usa o app em terça-feira, 10\/11\/2026/.test(pedido) && !/\(de outra pessoa\)/.test(pedido), 'a IA sabe que quem fala é a pessoa, e em que dia mandou');
  await p.evaluate(() => Actions.gvOpen({ id: S.gravacoes[0].id })); await W(500);
  const tela = await txt('#view'); check(tela.includes('Do WhatsApp via Dito: 1 áudio, 1 foto e 1 texto') && tela.includes('mandado em 10/11 às 21:40'), 'Gravações diz a origem e o que tem dentro');
  check(await p.locator('.gv-audio audio').count() === 1 && await p.evaluate(() => { const i = document.querySelector('.gv-audio img'); return i && i.naturalWidth === 300; }), 'originais guardados: o áudio toca e a foto aparece');
  await p.screenshot({ path: OUT + '/externa-3-gravacao.png', fullPage: true }); await cabe('Gravação');
  check(await p.locator('.rl-it').count() === 2 && await p.evaluate(() => S.tasks.length) === antes, 'dois itens para revisar; nada entrou ainda');
  await p.locator('[data-act=pcAprovar]').first().tap(); await W();
  x = await p.evaluate(() => S.tasks.slice(-1)[0]); check(x.title === 'Comprar as luvas' && x.dueDate === '2026-11-11' && x.veio.via === 'dito' && !!x.audioId, 'aprovar um cria só ele, com a origem');
  await p.evaluate(() => Tasks.form(S.tasks.slice(-1)[0])); await W(500); check(/Veio do WhatsApp via Dito, mandado em 10\/11/.test(await txt(`${M} .tk-origem`)), 'a tarefa leva de volta ao original'); await fecha();
  await p.locator('[data-act=pcDesfazer]').tap(); await W(); await p.tap(`${M} [data-yes]`); await W(); check(await p.evaluate(() => S.tasks.length) === antes, 'Desfazer tira do app');
  await anexa(arq(cap())); check((await txt('.toast')).includes('já está no FlowFire'), 'o mesmo arquivo de novo não duplica'); await fecha();

  console.log('\n[6] Arquivo errado');
  await anexa(arq('{quebrado')); check((await txt('.toast')).includes('Não consegui ler'), 'arquivo quebrado: avisa');
  await anexa(arq({ state: { tasks: [] } })); check((await txt('.toast')).includes('cópia de segurança'), 'backup não entra por aqui');
  await anexa(arq({ flowfire: 'captura', v: 9, itens: [] })); check((await txt('.toast')).includes('Atualize'), 'formato mais novo: pede atualização');
  await anexa(arq(cap({ id: 'wa-10', itens: [{ tipo: 'foto', nome: 'x.svg', mime: 'image/svg+xml', dados: 'PHN2Zz4=' }, { tipo: 'texto', texto: 'Este vale' }] })));
  check((await txt('.toast')).includes('Não deu para ler o item 1') && await p.inputValue('#cap-t') === 'Este vale', 'item que não é foto nem áudio é recusado; o resto entra'); await fecha();

  console.log('\n[7] Compartilhar do Android');
  const comp = o => p.evaluate(o => Gravador.compartilhado(o), o);
  await comp({ id: 901, texto: 'legenda do WhatsApp', arquivos: [{ nome: 'DOC-1.json', tipo: 'application/json', dados: Buffer.from(JSON.stringify(cap({ id: 'wa-11' }))).toString('base64') }] }); await W(600);
  check(await p.locator(`${M} .pl-list li`).count() === 3, 'o arquivo do Dito compartilhado com o app cai na pilha, sem a legenda'); 
  await p.tap(`${M} [data-save]`); await W(600); await p.waitForFunction(() => S.gravacoes.slice(-1)[0].status === 'pronta', null, { timeout: 15000 }); await fecha();
  await comp({ id: 902, arquivos: [{ nome: 'IMG-1.jpg', tipo: 'image/jpeg', dados: Buffer.alloc(900, 7).toString('base64') }] }); await W(500);
  check(await p.locator(`${M} .pl-list li`).count() === 1 && !(await txt(`${M} .pl-list`)).includes('via Dito'), 'foto compartilhada direto entra como foto, sem a marca do Dito'); await p.locator(`${M} [data-rm]`).tap(); await W(); await fecha();

  console.log('\n[8] Desligar');
  await p.evaluate(() => Actions.cfgJump({ id: 'externa' })); await W(500);
  check((await txt('#cfg-externa h3 small')) === 'Ligada', 'Configurações: ligada por padrão'); await p.screenshot({ path: OUT + '/externa-4-config.png' }); await cabe('Configurações');
  await p.tap('#cfg-externa [data-change=extOn]'); await W();
  check((await txt('#cfg-externa h3 small')) === 'Desligada' && await p.evaluate(() => S.settings.capturaExterna) === false, 'um toque desliga');
  await abre(link(['Não entra'], 'wa-12')); check(await p.locator(M).count() === 0 && (await txt('.toast')).includes('desligados'), 'desligada: o link não abre o "+" e diz por quê');
  await comp({ id: 903, arquivos: [{ nome: 'c.json', tipo: 'application/json', dados: Buffer.from(JSON.stringify(cap({ id: 'wa-13' }))).toString('base64') }] }); await W(500);
  check(await p.locator(M).count() === 0, 'nem o arquivo');
  await p.reload(); await W(600); check(await p.evaluate(() => !Externa.ligada()), 'continua desligada ao reabrir');

  console.log('\n[9] App instalado');
  const a = await nova({ userAgent: 'Mozilla/5.0 (Linux; Android 15; Redmi Note 12) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36' });
  await a.p.goto(B + link(['Conferir a escada & o cinto'], 'wa-20')); await a.p.waitForTimeout(700);
  const h = await a.p.getAttribute(`${M} [data-no-app]`, 'href');
  check(h.startsWith('intent://capturar?t=Conferir') && h.includes('package=app.gestaorotina.lideranca;') && h.includes('S.browser_fallback_url='), 'no navegador do Android, oferece abrir no app instalado');
  const url = h.replace(/^intent/, 'flowfire').split('#Intent')[0];
  await a.p.evaluate(u => { document.querySelector('.modal-wrap.open') && document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); Native.abrirUrl(u); Native.abrirUrl(u); }, url); await a.p.waitForTimeout(500);
  check(await a.p.inputValue('#cap-t') === 'Conferir a escada & o cinto' && await a.p.locator(M).count() === 1, 'o app recebe o mesmo texto, uma vez só, mesmo se o Android entregar duas');
  check(await p.evaluate(() => Externa.paraApp('#capturar&t=a')) === '', 'no iPhone e no computador essa opção não aparece');
  check(await a.p.evaluate(() => [Externa.abrir('flowfire://agenda'), Externa.abrir('flowfire://dia/2026-11-20'), Externa.abrir('#tarefas')].every(v => v === false)), 'widgets e telas continuam com os endereços deles');

  if (errs.length) throw new Error('FALHOU: erros no console: ' + errs.join(' | '));
  console.log('ok - sem erros no console');
  await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
