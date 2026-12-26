// Anotação rápida (botão +): leitura do texto, imprevisto que empurra o dia, tarefa e atividade
const OUT = require('path').join(__dirname, 'output'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const useRoutine12 = require('./rotina-exemplo');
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
  const M = '.modal-wrap.open';
  const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('gestao-rotina-wibicam:v1')));
  const go = async r => { await p.evaluate(r => { location.hash = '#' + r; }, r); await W(); };
  await p.goto('http://localhost:8765/'); await W(500);
  if (await p.locator('.tour-wrap').count()) { await p.locator('[data-tour=skip]').click(); await W(); }
  await useRoutine12(p);
  await p.evaluate(() => { S.settings.technicians = [{ name: 'Carlos Souza' }, { name: 'João' }]; S.settings.breakMode = 'fixo'; S.days = {}; commit(); });
  const today = '2026-11-11';

  // ---- Leitura do texto (sem internet)
  const P = await p.evaluate(() => [
    Capture.parse('trocar câmera amanhã às 15h com o Carlos'),
    Capture.parse('relatório até sexta'),
    Capture.parse('visita dia 20 às 9h30'),
    Capture.parse('NVR travou, vai levar 2h'),
    Capture.parse('cliente ligou, uns 30 min'),
    Capture.parse('entregar 05/01'),
    Capture.parse('ligar pro joão 14:30'),
    Capture.parse('câmera offline no bloco B'),
  ]);
  // Observação escrita no "+": separada do nome, na prévia e na tarefa salva
  const O = await p.evaluate(() => ['Visita às dez, observação levar a escada', 'fazer observação técnica no local', 'ligar obs: ramal 12'].map(t => Capture.obs(t)));
  check(O[0].obs === 'levar a escada' && O[1].obs === '' && O[2].txt === 'ligar' && O[2].obs === 'ramal 12', 'observação: precisa de pontuação; "observação técnica" continua no nome');
  await p.evaluate(() => Capture.open({})); await W(); await p.locator(`${M} #cap-t`).fill('ligar pro cliente amanhã às 10h, observação: levar o contrato sexta'); await W(100);
  const lido = await p.locator(`${M} .cap-lido small`).allTextContents();
  check(lido.join('|') === 'Nome: ligar pro cliente|Observação: levar o contrato sexta', `prévia com a observação em linha própria: ${lido.join('|')}`);
  await p.screenshot({ path: OUT + '/captura-observacao.png' });
  await p.tap(`${M} [data-save]`); await W(400);
  check(await p.evaluate(() => { const x = S.tasks.pop(); commit(); return x.title === 'ligar pro cliente' && x.description === 'levar o contrato sexta' && x.dueDate === '2026-11-12' && x.dueTime === '10:00'; }), 'salva no campo Observação, sem mexer no dia');
  check(P[0].date === '2026-11-12' && P[0].time === '15:00' && P[0].who === 'Carlos Souza', '"amanhã às 15h com o Carlos" → data, horário e pessoa');
  check(P[1].date === '2026-11-13', '"até sexta" → sexta desta semana');
  check(P[2].date === '2026-11-20' && P[2].time === '09:30', '"dia 20 às 9h30"');
  check(P[3].dur === 120 && !P[3].time, '"vai levar 2h" é duração, não horário');
  check(P[4].dur === 30, '"uns 30 min" → 30 minutos');
  check(P[5].date === '2027-01-05', '"05/01" já passou este ano → próximo ano');
  check(P[6].who === 'João' && P[6].time === '14:30', 'nome sem acento e "14:30"');
  check(!P[7].date && !P[7].time && !P[7].dur && !P[7].who, 'texto comum não inventa nada');

  // Número de ordem não é dia da semana (hoje é quarta, 11/11)
  const dia = l => p.evaluate(l => l.map(x => Capture.parse(x).date || ''), l);
  const ORD = ['Pedir segunda via do boleto', 'Trocar a quarta câmera', 'Limpar a quinta lente', 'Segunda tarefa', 'trocar cabo na sexta câmera do bloco B', 'Fazer a segunda etapa', 'Preparar a segunda visita ao cliente', 'ligar pela segunda vez'];
  const lidos = await dia(ORD);
  check(lidos.every(x => !x), `"segunda via", "quarta câmera", "segunda tarefa"… ficam sem data (${lidos.map((x, i) => x && ORD[i]).filter(Boolean).join('; ') || 'todas'})`);
  const DIAS = { 'reunião segunda': 16, 'segunda às 9h visita': 16, 'segunda-feira ligar para o cliente': 16, 'ligar na quinta para o João': 12, 'sexta visita técnica no cliente': 13, 'segunda reunião com a diretoria': 16, 'entregar até quarta': 11, 'relatório toda segunda': 16, 'na segunda trocar câmera': 16, 'sexta: câmera do portão': 13, 'pedir segunda via na sexta': 13, 'reunião sexta sala 3': 13, 'segunda via do boleto dia 20': 20 };
  const dd = await dia(Object.keys(DIAS));
  check(Object.values(DIAS).every((d, i) => dd[i] === `2026-11-${d}`), `o dia da semana de verdade continua valendo (${dd.map((x, i) => x === `2026-11-${Object.values(DIAS)[i]}` ? '' : Object.keys(DIAS)[i] + ' → ' + x).filter(Boolean).join('; ') || 'todos'})`);

  // ---- Início: + abre um campo só (issue #2, Fase 1). Antes abria cinco abas de tipo e um formulário com dia, horário, prioridade,
  //      duração, repetir, quem faz e observação; por isso as verificações daqueles campos no "+" foram trocadas.
  await go('dashboard');
  await p.tap('#fab'); await W();
  check(await p.locator(`${M} #cap-t`).isVisible(), '+ abre a anotação rápida com campo de texto');
  check(await p.locator(`${M} input:visible, ${M} select:visible, ${M} textarea:visible`).count() === 1 && (await p.textContent(`${M} [data-save]`)) === 'Salvar', 'um campo só e o botão Salvar (nada de dia, horário, prioridade…)');
  check((await p.textContent(`${M} .cap-lido`)).trim() === 'Vai para: Sem data', 'hoje escolhido e nada escrito: vai para "Sem data"');
  check(await p.locator(`${M} [data-type]`).count() === 0 && await p.locator(`${M} [data-outro]`).isVisible(), 'os outros tipos ficam atrás do link "Outro tipo"');
  await p.tap(`${M} [data-outro]`); await W(100);
  check((await p.locator(`${M} [data-type]`).evaluateAll(l => l.map(b => b.dataset.type))).join() === 'imprevisto,reuniao,compromisso,feedback', '"Outro tipo": Imprevisto, Reunião, Compromisso e Feedback');
  await p.tap(`${M} [data-type=imprevisto]`); await W(100);
  await p.tap(`${M} [data-save]`); await W(150);
  check(await p.locator(`${M} .form-error:not([hidden])`).count() === 1, 'sem texto não grava');
  await p.locator(`${M} #cap-t`).fill('Câmeras offline no cliente X, uns 30 min, Carlos vai junto');
  await W(150);
  check(await p.locator(`${M} [data-dur="30"].on`).count() === 1, 'o "30 min" do texto já marca a duração');
  check((await p.textContent(`${M} .cap-opts`)).includes('Quem resolve: Carlos Souza'), 'o nome citado vira o responsável');
  check((await p.textContent(`${M} .cap-prev`)).includes('Acompanhamento operacional') && (await p.textContent(`${M} [data-save]`)) === 'Registrar', 'a prévia mostra o novo horário da atividade atual');
  await p.screenshot({ path: OUT + '/captura-imprevisto.png' });
  await p.tap(`${M} [data-save]`); await W();
  let s = await st();
  const o = s.occurrences.find(x => x.title.startsWith('Câmeras offline'));
  check(o && o.status === 'andamento' && o.responsible === 'Carlos Souza' && o.priority === 'urgente', 'imprevisto registrado em andamento');
  const day = s.days[today]; const g = t => day.find(x => x.title === t);
  const ib = day.find(x => x.id === o.scheduled.blockId);
  check(ib && ib.start === '10:02' && ib.end === '10:32' && ib.status === 'andamento', 'começa no minuto em que registrou (10:02–10:32; antes arredondava para trás)');
  check(g('Acompanhamento operacional').start === '10:32' && g('Acompanhamento operacional').end === '11:00' && g('Acompanhamento operacional').notes.includes('Pausada'), 'atividade interrompida continua depois com o tempo que faltava');
  check(g('Atividades administrativas').start === '11:00' && g('Intervalo').start === '12:00', 'o resto do dia é empurrado e o intervalo fica no lugar');
  // Desfazer
  await p.tap('.toast .link'); await W();
  s = await st();
  check(!s.occurrences.some(x => x.title.startsWith('Câmeras offline')) && (await p.evaluate(() => D.dayBlocks(U.today()).find(x => x.title === 'Acompanhamento operacional').start)) === '09:00', '"Desfazer" volta a agenda e apaga o imprevisto');

  // ---- Imprevistos: + já abre como imprevisto; "Só registrar" não mexe na agenda
  await go('imprevistos');
  check(await p.getAttribute('#fab', 'data-act') === 'capture', 'na tela de Imprevistos o + abre a anotação rápida');
  await p.tap('#fab'); await W();
  check(await p.locator(`${M} .cap-others`).count() === 0, 'sem a lista de outras opções na tela de Imprevistos');
  await p.locator(`${M} #cap-t`).fill('Cliente Y sem acesso remoto'); await p.tap(`${M} [data-dur="0"]`); await p.locator(`${M} #cap-t`).focus();
  await p.keyboard.press('Enter'); await W();
  s = await st();
  const o2 = s.occurrences.find(x => x.title === 'Cliente Y sem acesso remoto');
  check(o2 && o2.status === 'pendente' && !o2.scheduled, '"Só anotar" + Enter registra sem encaixar');
  await p.tap('#fab'); await W();
  check((await p.textContent(`${M} .modal-head h2`)) === 'Registrar imprevisto', 'na tela de Imprevistos o + já abre no imprevisto');
  await p.locator(`${M} #cap-t`).fill('Mandar relatório amanhã'); await W(150);
  check((await p.textContent(`${M} [data-save]`)) === 'Salvar' && (await p.textContent(`${M} .cap-lido`)).includes('amanhã, quinta-feira, 12 de novembro'), 'data futura no texto troca para Tarefa');
  await p.keyboard.press('Escape'); await W();
  await p.tap('#fab'); await W();
  await p.locator(`${M} #cap-t`).fill('DVR travado na portaria');
  await p.tap(`${M} [data-dur="60"]`); await p.tap(`${M} [data-save]`); await W();
  await go('dashboard'); await go('imprevistos');
  check((await p.textContent('.occ-today')).includes('2 imprevistos') && (await p.textContent('.occ-today')).includes('1h tomados da agenda'), 'resumo de hoje: quantos imprevistos e quanto tempo tomaram');
  // Tudo numa tela só, sem "Mais detalhes"
  await p.tap('#fab'); await W();
  await p.tap(`${M} [data-dur="0"]`); await p.tap(`${M} [data-det]`); await W(100);   // rodada de correções: formulário mínimo, detalhes num toque
  check(await p.locator(`${M} [data-more]`).count() === 0 && await p.locator(`${M} #cap-oprio`).isVisible() && await p.locator(`${M} #cap-odue`).count() === 0 && await p.locator(`${M} #cap-obs`).isVisible(), 'imprevisto: "Acrescentar detalhes" mostra quem, prioridade e observação (sem prazo: imprevisto não tem prazo)');
  await p.locator(`${M} #cap-t`).fill('Falta de energia no cliente Z');
  await p.selectOption(`${M} #cap-oprio`, 'alta'); await p.locator(`${M} #cap-obs`).fill('Aguardando a concessionária');
  await p.tap(`${M} [data-save]`); await W();
  const oz = (await st()).occurrences.find(x => x.title === 'Falta de energia no cliente Z');
  check(oz && oz.priority === 'alta' && !oz.dueDate && oz.description === 'Aguardando a concessionária', 'imprevisto gravado com prioridade, prazo e observação');
  await p.locator('[data-act=occFilter][data-v=abertas]').tap(); await p.waitForTimeout(200);
  await p.locator('.occ', { hasText: 'Falta de energia' }).locator('[data-act=occEdit]').tap(); await W(400);
  check(await p.locator(`${M} [data-more-tg]`).count() === 0 && await p.locator(`${M} [name=status]`).count() === 0 && await p.locator(`${M} [name=dueDate]`).count() === 0 && await p.inputValue(`${M} [name=description]`) === 'Aguardando a concessionária', 'Editar imprevisto: tudo à vista, sem "Mais opções"');
  await p.tap(`${M} [data-cancel]`); await W();

  // ---- Tarefa com data do texto
  await go('dashboard');
  await p.tap('#fab'); await W();
  await p.locator(`${M} #cap-t`).fill('Enviar orçamento pro João amanhã às 15h');
  await W(150);
  check((await p.textContent(`${M} .cap-lido`)).includes('Vai para: amanhã, quinta-feira, 12 de novembro, das 15:00 às 15:30') && (await p.textContent(`${M} .cap-lido`)).includes('quem faz: João'), 'a linha mostra o que o app entendeu, por extenso: amanhã, das 15:00 às 15:30, João');
  await p.screenshot({ path: OUT + '/captura-tarefa.png' });
  await p.tap(`${M} [data-save]`); await W();
  s = await st();
  const tk = s.tasks.find(x => x.title.startsWith('Enviar orçamento'));
  check(tk && tk.dueDate === '2026-11-12' && tk.dueTime === '15:00' && tk.responsible === 'João' && tk.status === 'pendente', 'tarefa criada com prazo, horário e responsável');
  // Os botões do aviso não apagam sem querer a data que veio do texto
  const orc = async () => { const x = (await st()).tasks.find(x => x.title.startsWith('Enviar orçamento')); return x ? `${x.dueDate} ${x.dueTime}`.trim() : 'apagada'; };
  const aviso = () => p.locator('.toast.com-chips').last();
  const chip = async n => { await W(500); await aviso().locator('.toast-chip', { hasText: n }).tap(); await W(); };
  check((await aviso().textContent()).includes('Tarefa salva: amanhã, 12/11, às 15:00') && (await aviso().locator('.toast-chip').allTextContents()).join().startsWith('Hoje,Amanhã,Sem data') && (await aviso().locator('.toast-chip.on').textContent()) === 'Amanhã', 'o aviso diz onde a tarefa foi parar e marca Amanhã');
  await chip('Amanhã');
  check(await orc() === '2026-11-12 15:00', 'tocar no botão já marcado não muda nada');
  await chip('Hoje');
  check(await orc() === '2026-11-11 15:00' && (await aviso().textContent()).includes('Mudou para hoje, 11/11, às 15:00'), 'Hoje troca só o dia e mantém o horário do texto');
  await chip('Sem data');
  check(await orc() === '' && (await aviso().textContent()).includes('Mudou para Sem data (saiu o horário 15:00)'), '"Sem data" avisa que o horário saiu');
  await W(500); await aviso().locator('.link').tap(); await W();
  check(await orc() === '2026-11-12 15:00', '"Desfazer" depois do botão devolve o dia e o horário do texto (a tarefa continua)');
  await p.evaluate(() => { const x = S.tasks.find(t => t.title.startsWith('Enviar orçamento')); Capture.aviso(x.id, { dueDate: x.dueDate, dueTime: x.dueTime }); });   // o aviso de "desfeito" não tem mais botões (rodada de correções)
  await chip('Sem data'); await chip('Amanhã');
  check(await orc() === '2026-11-12 15:00', 'de "Sem data" para Amanhã o horário do texto também volta');
  await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));

  // ---- Duas tarefas seguidas, sem esperar o aviso sumir. Antes o aviso ficava por cima do "+": o toque caía em "Sem data" e tirava
  //      a data da tarefa recém-salva. Os toques aqui são na posição da tela, como o dedo faz.
  const cx = l => l.evaluate(e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; });
  const bate = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  const dedo = async l => { const r = await cx(l); await p.touchscreen.tap(r.l + r.w / 2, r.t + r.h / 2); };
  const salvar = async txt => { await p.locator(`${M} #cap-t`).fill(txt); await dedo(p.locator(`${M} [data-save]`)); };
  const nAntes = (await st()).tasks.length;
  for (const [larg, hora, bateRotina] of [[393, '20h', false], [394, '10h', true], [360, '20h', false], [361, '10h', true]]) {   // às 10h bate com a rotina: aviso maior, com Reorganizar
    await p.setViewportSize({ width: larg, height: larg > 390 ? 873 : 740 }); await go('tarefas');
    await dedo(p.locator('#fab')); await W();
    await salvar(`Primeira ${larg} amanhã às ${hora}`); await W(500);
    const av = await cx(aviso()), bts = await Promise.all((await aviso().locator('button').all()).map(cx));
    check(!bate(av, await cx(p.locator('#fab'))) && !bate(av, await cx(p.locator('.bottom-nav'))) && (await Promise.all((await p.locator('.bottom-nav a, .bottom-nav button, .bottom-nav .bn-ic').all()).map(cx))).every(r => !bate(av, r)), `${larg} px: o aviso não cobre o + nem a barra de baixo`);
    check(bts.length === (bateRotina ? 5 : 4) && bts.every(r => r.h >= 44 && r.w >= 44 && r.l >= av.l && r.r <= av.r) && bts.every((r, i) => bts.every((q, j) => i === j || !bate(r, q))) && new Set(bts.slice(1, 4).map(r => Math.round(r.t))).size === 1, `${larg} px: Desfazer, Hoje, Amanhã e Sem data com 44 px ou mais, sem se encostar`);
    // Rolando até o fim, a última linha da lista fica acima do aviso (dá para concluir)
    await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await W();
    const ult = await cx(p.locator('#view .task:visible').last());
    check(ult.b <= (await cx(aviso())).t, `${larg} px: a última tarefa da lista não fica presa atrás do aviso`);
    await p.evaluate(() => window.scrollTo(0, 0)); await W(400);
    // O "+" logo em seguida
    await dedo(p.locator('#fab')); await W();
    check(await p.locator(`${M} #cap-t`).isVisible() && await p.locator('.toast').count() === 0, `${larg} px: o + abre com o aviso ainda na tela, e o aviso sai (os botões dele não ficam sobre a janela nova)`);
    if (larg === 393) await p.screenshot({ path: OUT + '/captura-seguidas.png' });
    await salvar(`Outra ${larg}`); await W(500);
    const ts = (await st()).tasks, um = ts.find(x => x.title.startsWith(`Primeira ${larg}`)), dois = ts.find(x => x.title === `Outra ${larg}`);
    check(um && um.dueDate === '2026-11-12' && um.dueTime === hora.replace('h', ':00') && dois && dois.dueDate === '', `${larg} px: as duas foram salvas e a data da primeira não mudou`);
    check(await p.locator('.toast.com-chips').count() === 1 && (await aviso().textContent()).includes('Sem data'), `${larg} px: fica só o aviso da última (não empilha por cima da lista)`);
    await dedo(aviso().locator('.link')); await W();
    check((await st()).tasks.every(x => x.title !== `Outra ${larg}`) && (await st()).tasks.some(x => x.title.startsWith(`Primeira ${larg}`)), `${larg} px: Desfazer tira só a segunda`);
    await p.evaluate(w => { document.querySelectorAll('.toast').forEach(t => t.remove()); S.tasks = S.tasks.filter(x => !x.title.startsWith(`Primeira ${w}`)); commit(); }, larg);
  }
  // Concluir a tarefa recém-salva com o aviso ainda na tela, numa lista comprida (rolando até ela, se for preciso)
  await p.setViewportSize({ width: 393, height: 873 }); await go('tarefas');
  await p.evaluate(() => { for (let i = 0; i < 12; i++) S.tasks.push({ id: 'ch' + i, title: 'Lista cheia ' + i, status: 'pendente', priority: 'media', category: 'administrativo', dueDate: '', dueTime: '', createdAt: '' }); commit(); }); await W();
  await dedo(p.locator('#fab')); await W(); await salvar('Acabei de salvar'); await W(500);
  const linha = p.locator('.task', { hasText: 'Acabei de salvar' });
  await p.evaluate(() => { const t = [...document.querySelectorAll('.task')].find(x => x.textContent.includes('Acabei de salvar')); window.scrollBy(0, t.getBoundingClientRect().bottom - 560); }); await W();
  check(await aviso().count() === 1, 'o aviso ainda está na tela na hora de concluir');
  await dedo(linha.locator('.tk-ck')); await W();
  check((await st()).tasks.find(x => x.title === 'Acabei de salvar').status === 'concluida', 'dá para concluir a tarefa recém-salva sem esperar o aviso sumir');
  await p.evaluate(() => { document.querySelectorAll('.toast').forEach(t => t.remove()); S.tasks = S.tasks.filter(x => !x.id.startsWith('ch') && x.title !== 'Acabei de salvar'); commit(); });
  await p.setViewportSize({ width: 393, height: 873 }); await go('dashboard');
  check((await st()).tasks.length === nAntes, 'as tarefas do teste de duas seguidas foram retiradas');

  // ---- Horário e duração no texto (sem data escrita, horário quer dizer hoje)
  await p.tap('#fab'); await W();
  await p.locator(`${M} #cap-t`).fill('Ligar para fornecedor às 16:15, 15 min');
  await W(150);
  check((await p.textContent(`${M} .cap-lido`)).includes('hoje, quarta-feira, 11 de novembro, das 16:15 às 16:30 · 15 min'), 'só o horário no texto: hoje, com a duração');
  await p.keyboard.press('Enter'); await W();
  s = await st();
  const ab = s.tasks.find(x => x.title.startsWith('Ligar para fornecedor'));
  check(ab && ab.dueDate === today && ab.dueTime === '16:15' && ab.dur === 15 && ab.priority === 'media' && !(s.days[today] || []).some(x => x.title.startsWith('Ligar')), 'Enter salva: tarefa de hoje 16:15 com 15 min (sem bloco duplicado na agenda)');

  // ---- Dia e horário NÃO são obrigatórios (antes o "+" recusava salvar sem horário; a regra mudou na issue #2, Fase 1)
  await p.tap('#fab'); await W();
  await p.locator(`${M} #cap-t`).fill('Revisar contrato');
  await p.tap(`${M} [data-save]`); await W();
  const rev = async () => (await st()).tasks.find(x => x.title === 'Revisar contrato');
  check(await p.locator(M).count() === 0 && (await rev()).dueDate === '' && (await rev()).dueTime === '' && !(await rev()).dur, 'abriu, digitou, salvou: vai para "Sem data", sem cobrar nada');
  check((await aviso().textContent()).includes('Tarefa salva: Sem data'), 'o aviso diz "Sem data"');
  // Toque duplo no Salvar: o segundo toque não pode cair num botão do aviso
  await p.evaluate(() => { document.querySelectorAll('.toast').forEach(t => t.remove()); const x = S.tasks.find(t => t.title === 'Revisar contrato'); Capture.aviso(x.id, { dueDate: '', dueTime: '' }); document.querySelector('.toast-chip').click(); document.querySelector('.toast .link').click(); });
  check((await rev()) && (await rev()).dueDate === '', 'toque duplo no Salvar não aciona os botões do aviso');
  await chip('Hoje');
  check((await rev()).dueDate === today && !(await rev()).dueTime, 'um toque em Hoje põe a tarefa em hoje, sem horário');
  await W(500); await aviso().locator('.link').tap(); await W();
  check((await rev()).dueDate === '' && await p.locator('.toast .link').count() === 0, '"Desfazer mudança de dia" volta para Sem data, sem outro Desfazer sem nome');
  await p.evaluate(() => { const x = S.tasks.find(t => t.title === 'Revisar contrato'); Capture.aviso(x.id, { dueDate: '', dueTime: '' }); });
  await W(500); await aviso().locator('.link').tap(); await W();
  check(!(await rev()), '"Desfazer" logo depois de salvar tira a tarefa');
  // Aparece na lista de Tarefas, em "Sem data"; editar não obriga dia nem horário e não inventa um
  await go('tarefas'); await p.tap('#fab'); await W();
  await p.locator(`${M} #cap-t`).fill('Revisar contrato'); await p.tap(`${M} [data-save]`); await W();
  check(await p.locator('.tk-grp.g-semdata ~ .task', { hasText: 'Revisar contrato' }).count() === 1, 'a tarefa aparece em Tarefas, na Caixa de entrada');
  await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  await p.locator('.task', { hasText: 'Revisar contrato' }).locator('.tk-body').tap(); await W(400);
  check(await p.inputValue(`${M} [name=dueDate]`) === '' && await p.locator(`${M} .tk-livres`).isHidden(), 'editar tarefa sem data: o dia abre vazio');
  await p.selectOption(`${M} [name=priority]`, 'alta'); await p.fill(`${M} [name=description]`, 'Pedir prazo'); await p.tap(`${M} [data-submit]`); await W();
  check((await rev()).dueDate === '' && !(await rev()).dur && (await rev()).priority === 'alta' && (await rev()).description === 'Pedir prazo', 'salvar a edição sem dia nem horário funciona');
  // Horários livres (saíram do "+") continuam no formulário de editar
  await p.evaluate(() => { const x = S.tasks.find(t => t.title === 'Revisar contrato'); Tasks.form(x); }); await W(400);
  await p.fill(`${M} [name=dueDate]`, today); await p.locator(`${M} [name=dueDate]`).dispatchEvent('change'); await W(150);
  const livres = await p.locator(`${M} [data-livre]`).allTextContents();
  check(livres.length > 0 && !livres.some(h => h.startsWith('16:15')), `mostra horários livres e não oferece o horário já ocupado (${livres.join(', ')})`);
  await p.locator(`${M} [data-livre]`).first().tap(); await W(150);
  check((await p.inputValue(`${M} [name=dueTime]`)) === livres[0].replace('•', '').trim(), 'tocar num horário livre preenche o horário');
  await p.fill(`${M} [name=dueDate]`, ''); await p.locator(`${M} [name=dueDate]`).dispatchEvent('change');
  check(await p.inputValue(`${M} [name=dueTime]`) === '', 'apagou o dia: o horário sai junto, à vista');
  await p.fill(`${M} [name=dueTime]`, '17:00'); await p.locator(`${M} [name=dueTime]`).dispatchEvent('change');
  check(await p.inputValue(`${M} [name=dueDate]`) === today, 'horário sem dia: o dia vira hoje, à vista');
  await p.tap(`${M} [data-submit]`); await W();
  check((await rev()).dueDate === today && (await rev()).dueTime === '17:00' && (await rev()).dur === 30, 'tarefa salva no dia e horário escolhidos');

  // Outra tarefa sem data
  await p.evaluate(() => { S.tasks.push({ id: 'sd1', title: 'Organizar o almoxarifado', status: 'pendente', dueDate: '', dueTime: '', priority: 'media', category: 'administrativo', createdAt: new Date().toISOString() }); commit(); });
  // Tarefa atrasada (de ontem)
  await p.evaluate(() => { S.tasks.push({ id: 'atr1', title: 'Relatório atrasado', status: 'pendente', dueDate: '2026-11-10', dueTime: '', priority: 'media', category: 'administrativo', createdAt: new Date().toISOString() }); commit(); });

  // ---- Tudo aparece na Agenda e no Calendário de hoje
  await go('dashboard'); await p.evaluate(() => { App.ui.hjTl = true; App.render(); }); await W();
  const hjTxt = await p.textContent('.hj'), agTxt = await p.textContent('.timeline');
  check(hjTxt.split('Ligar para fornecedor').length === 2 && agTxt.includes('16:15 – 16:30') && !agTxt.includes('Ligar para fornecedor'), 'Hoje mostra a tarefa com horário uma vez; a linha do tempo só diz que 16:15–16:30 está ocupado');
  check(!hjTxt.includes('Organizar o almoxarifado') && (await p.textContent('.g-atrasadas ~ .task')).includes('Relatório atrasado'), 'Hoje mostra a atrasada; a sem data fica em Tarefas');
  await p.screenshot({ path: OUT + '/captura-agenda-tarefas.png', fullPage: true });
  // Fase 3 (issue #2): antes o imprevisto em andamento impedia começar ("Resolva primeiro o imprevisto"); agora só avisa
  const ocRun = await p.evaluate(() => (S.occurrences.find(o => o.status === 'andamento') || {}).title || '');
  check(ocRun && await p.locator('.hj-ag.oc').count() === 1, 'imprevisto em andamento aparece em destaque no topo de Hoje');
  await p.tap('.task:has-text("Relatório atrasado") .tk-ini'); await W();
  check((await st()).tasks.find(x => x.id === 'atr1').status === 'andamento' && await p.locator('.hj-ag:has-text("Relatório atrasado")').count() === 1, 'com imprevisto em andamento, ▶ em Hoje começa a tarefa e ela vai para Agora');
  check((await p.locator('.toast').last().textContent()).includes(`O imprevisto “${ocRun}” continua aberto`), '…e o aviso curto só lembra do imprevisto');
  await p.tap('.hj-ag:has-text("Relatório atrasado") .tk-ck'); await W();
  s = await st();
  check(s.tasks.find(x => x.id === 'atr1').status === 'concluida' && s.occurrences.some(o => o.status === 'andamento'), 'círculo em Hoje conclui a tarefa com o imprevisto ainda aberto');
  await p.tap('.hj-ag.oc [data-act=occStatus][data-s=concluida]'); await W();
  check(!(await p.textContent('.hj')).includes('Relatório atrasado'), 'tarefa atrasada concluída sai de hoje');
  // Outro dia: a tarefa aparece no Mês, com ▶ e círculo afastados
  await p.evaluate(() => { const x = S.tasks.find(t => t.title.includes('Ligar para fornecedor')); x.dueDate = '2026-11-12'; commit(); Agenda.abrir('2026-11-12'); }); await W();
  const calTxt = await p.textContent('.calx-day');
  check(calTxt.includes('Ligar para fornecedor') && !calTxt.includes('Organizar o almoxarifado'), 'Mês mostra a tarefa no dia dela, e nada sem data');
  const area = await p.locator('.calx-it:has-text("Ligar para fornecedor")').evaluate(e => { const c = e.querySelector('.tk-ck').getBoundingClientRect(), i = e.querySelector('.tk-ini').getBoundingClientRect(); return Math.round((c.left - 10) - (i.right + 4)); });
  check(area >= 6, `Mês tem o ▶ para começar, com espaço vazio (${area} px) entre as áreas de toque dele e do círculo`);
  await p.tap('.calx-it:has-text("Ligar para fornecedor") .tk-ck'); await W();   // Fase 3: antes precisava do ▶ primeiro
  check((await st()).tasks.find(x => x.title.includes('Ligar para fornecedor')).status === 'concluida' && await p.locator(`${M}`).count() === 0, 'um toque no círculo do Mês conclui sem começar antes e sem abrir o formulário');
  await p.evaluate(() => { const x = S.tasks.find(t => t.title.includes('Ligar para fornecedor')); x.dueDate = U.today(); App.ui.tkAba = 'lista'; commit(); Agenda.abrir(); }); await W();
  check(await p.locator('[data-act=agBreak]').count() === 0, 'intervalo fixo: sem botão de intervalo');
  await p.evaluate(() => { S.settings.breakMode = 'flexivel'; S.days = {}; commit(); App.render(); });
  check(await p.locator('.ag-btns [data-act=agBreak]').count() === 1, 'intervalo flexível: "Intervalo agora" na linha do tempo');
  await p.evaluate(() => { S.settings.breakMode = 'fixo'; S.days = {}; commit(); App.render(); });

  // ---- Outro dia escolhido: salva naquele dia e mostra a data no título (o texto, se tiver data, vale mais)
  await p.evaluate(() => Agenda.abrir('2026-11-16')); await W();
  await p.tap('#fab'); await W();
  check((await p.textContent(`${M} .modal-head h2`)) === 'Adicionar em segunda, 16/11' && (await p.textContent(`${M} .cap-lido`)).includes('segunda-feira, 16 de novembro'), 'dia futuro: a data aparece no título e na linha');
  await p.locator(`${M} #cap-t`).fill('Conferir NVR amanhã'); await W(100);
  check((await p.textContent(`${M} .cap-lido`)).includes('amanhã, quinta-feira, 12 de novembro'), 'a data escrita vale mais que o dia escolhido');
  await p.locator(`${M} #cap-t`).fill('Conferir NVR às 9h'); await p.tap(`${M} [data-save]`); await W();
  const nvr = (await st()).tasks.find(x => x.title === 'Conferir NVR');
  check(nvr.dueDate === '2026-11-16' && nvr.dueTime === '09:00' && (await aviso().textContent()).includes('segunda, 16/11, às 09:00') && await aviso().locator('.toast-chip.on').count() === 0, 'salva naquele dia, com o horário do texto');
  await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));

  // ---- Cabe em 393 px
  await go('dashboard'); await p.tap('#fab'); await W();
  const wide = await p.evaluate(() => document.querySelector('.modal-wrap.open .modal').scrollWidth);
  check(wide <= 393, `anotação cabe na largura do celular (${wide}px)`);
  check(await p.locator(`${M} [data-save]`).isVisible(), 'botão de salvar visível');

  check(!errs.length, 'sem erros no console' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
