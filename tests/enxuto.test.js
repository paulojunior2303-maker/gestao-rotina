// Telas enxutas e gravador: gravar com um toque, transcrever, resumir (no build de teste).
// Microfone falso do Chromium, IA simulada, partes de 3 s (no app são 10 min), queda de internet e app fechado no meio.
const OUT = require('path').join(__dirname, 'output'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctx = await b.newContext({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', permissions: ['microphone'] });
  let tr = 0, nat = 'reuniao', quem = ''; const ia = { ata: 0, fb: 0 }; let amanha = '';
  await ctx.route('https://generativelanguage.googleapis.com/**', r => {
    const txt = JSON.stringify(r.request().postDataJSON());
    const ok = text => r.fulfill({ json: { candidates: [{ content: { parts: [{ text }] } }] } });
    if (txt.includes('Transcreva fielmente')) { tr++; return ok(`— Trecho ${tr}: falamos da escala do sábado e da compra de luvas. Amanhã às 9h tem visita e às 14h o orçamento.`); }
    if (txt.includes('Tarefa: /recado') && txt.includes('para o próprio aplicativo')) { ia.nat = (ia.nat || 0) + 1; return ok(JSON.stringify({ resumo: '', natureza: nat, pessoa: quem, itens: [{ tipo: 'tarefa', titulo: 'Comprar luvas', situacao: 'futuro' }] })); }
    if (txt.includes('Tarefa: /recado') && txt.includes('MENSAGEM ESCRITA RECEBIDA')) { ia.msg = txt; return ok(JSON.stringify({ resumo: '• Instalar 2 câmeras na portaria até sexta.\n• Visita técnica quinta às 10h.', itens: [
      { tipo: 'tarefa', titulo: 'Instalar 2 câmeras na portaria', data: amanha, situacao: 'futuro' },
      { tipo: 'compromisso', titulo: 'Visita técnica ao condomínio Jardins', data: amanha, hora: '10:00', situacao: 'futuro' },
    ] })); }
    if (txt.includes('Tarefa: /recado')) { ia.recado = txt; return ok(JSON.stringify({ resumo: '• Enviar o orçamento da câmera 360 até amanhã.\n• Reunião com a diretoria amanhã às 15h.', itens: [
      { tipo: 'tarefa', titulo: 'Enviar o orçamento da câmera 360', data: amanha, responsavel: '', situacao: 'futuro' },
      { tipo: 'compromisso', titulo: 'Reunião com a diretoria', data: amanha, hora: '15:00', situacao: 'futuro' },
      { tipo: 'tarefa', titulo: 'Conferir as câmeras do bloco C', responsavel: 'Carlos Souza', situacao: 'futuro' },
    ] })); }
    if (txt.includes('Tarefa: /relatorio') && txt.includes('Paulo J')) { ia.relEu = txt; return ok(JSON.stringify({ relatorio: 'RELATÓRIO DIÁRIO\nResponsável: Paulo Júnior\n\nPlanejamento para o próximo dia:\n• Ligar para o fornecedor de cabos.', itens: [
      { tipo: 'tarefa', titulo: 'Ligar para o fornecedor de cabos', data: amanha, responsavel: 'Paulo Júnior', situacao: 'futuro' },
      { tipo: 'tarefa', titulo: 'Revisar as câmeras do bloco A', data: amanha, responsavel: 'Carlos Souza', situacao: 'futuro' },
    ] })); }
    if (txt.includes('Tarefa: /relatorio')) { ia.rel = (ia.rel || 0) + 1; ia.relCtx = txt.includes('Contexto do app'); return ok(JSON.stringify({ relatorio: `RELATÓRIO DIÁRIO\nData: hoje\n\nAtividades realizadas:\n• Ajustei o NVR do cliente X.\n\nPlanejamento para o próximo dia:\n• Visita ao cliente Jardins às 9h.`, itens: [
      { tipo: 'imprevisto', titulo: 'Câmera 4 do bloco B parou', situacao: 'feito' },
      { tipo: 'tarefa', titulo: 'Ajustar o NVR do cliente X', situacao: 'feito' },
      { tipo: 'tarefa', titulo: 'Trocar a fonte da câmera 12', data: amanha, responsavel: 'Carlos Souza', situacao: 'futuro' },
      { tipo: 'compromisso', titulo: 'Visita ao cliente Jardins', data: amanha, hora: '09:00', situacao: 'futuro' },
      { tipo: 'agenda', titulo: 'Revisar o orçamento', data: amanha, hora: '14:00', duracao: 60, situacao: 'futuro' },
      { tipo: 'agenda', titulo: 'Organizar o almoxarifado', situacao: 'pendente' },
    ] })); }
    if (txt.includes('Tarefa: /feedback')) { ia.fb++; return ok(JSON.stringify({ resumo: 'Carlos teve boa evolução nas entregas.\n\nAcordos:\n• Carlos revisa os conectores.', acordos: ['Carlos revisa os conectores do bloco B'] })); }
    if (txt.includes('Tarefa: /ata')) { ia.ata++; return ok(JSON.stringify({ tratados: [], combinados: ['Carlos monta a escala do sábado', 'Comprar luvas até quarta'], ata: 'ATA DE REUNIÃO\nData: 11/11/2026\n\n1. Escala do sábado\n• Carlos fica no dia 14.' })); }
    return ok('ok');
  });
  const p = await ctx.newPage();
  p.on('dialog', d => d.accept().catch(() => {}));
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const W = (ms = 250) => p.waitForTimeout(ms);
  const M = '.modal-wrap.open';
  const tap = async sel => { await p.locator(sel).first().tap(); await W(); };
  const go = async r => { await p.evaluate(r => { location.hash = '#' + r; }, r); await W(); };
  const gravacoes = () => tap('#bottom-nav a[href="#gravacoes"]');
  const limpa = () => p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  const falar = async () => { await limpa(); await tap('#fab'); await tap(`${M} [data-voz]`); await espera(() => Gravador.cur, 8000, 'gravando'); await W(); };
  const gravar = async () => { await falar(); await tap(`${M} [data-solta]`); };   // gravação longa: segue na barra vermelha
  const encerrar = async () => { await limpa(); await tap('.gv-bar'); await tap(`${M} [data-stop]`); await W(500); };
  const pronta = (tipo, n = 1) => espera(([t, n]) => S.gravacoes.filter(g => g.tipo === t && g.status === 'pronta').length >= n, 20000, `${tipo} pronta`, [tipo, n]);
  const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('gestao-rotina-wibicam:v1:teste')));
  const rapido = () => p.evaluate(() => { Gravador.SEG_MS = 3000; Gravador.SLICE_MS = 500; });
  const espera = async (fn, ms = 20000, msg = '', arg) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.evaluate(fn, arg).catch(() => false)) return true; await W(300); } throw new Error('FALHOU (tempo esgotado): ' + msg); };
  const fits = async n => { const w = await p.evaluate(() => Math.max(document.documentElement.scrollWidth, ...[...document.querySelectorAll('.modal-wrap.open .modal')].map(m => m.scrollWidth))); check(w <= 393, `${n}: cabe em 393 px (${w}px)`); };
  const URL = 'http://localhost:8765/dist/gestao-rotina-teste.html';
  await p.goto(URL); await W(600);
  await rapido();
  await p.evaluate(() => { S.settings.ia.key = 'chave-de-teste'; S.settings.technicians = [{ id: 't1', name: 'Carlos Souza' }]; commit(); });

  console.log('\n[1] Telas enxutas');
  check(await p.locator('.teste-tag', { hasText: 'TESTE' }).count() === 1, 'marca TESTE no topo (dados separados)');
  check(await p.locator('.in-topo').count() === 1 && await p.locator('.cal-home, .gv-list').count() === 0, 'abre em Hoje, sem calendário nem gravações');
  await tap('#bottom-nav a[href="#tarefas"]'); await tap('.in-tab[data-v=mes]');
  check(await p.locator('.cal-home .calx-grid .calx-d').count() >= 28, 'Tarefas → Mês é o calendário do mês inteiro');
  await fits('Calendário'); await p.screenshot({ path: OUT + '/enxuto-1-calendario.png' });
  await tap('#bottom-nav a[href="#gravacoes"]');
  check(await p.locator('#view button').count() === 0 && (await p.textContent('#view')).includes('Toque no +'), 'Gravações na barra é só arquivo: nenhum botão de gravar; a tela vazia aponta para o +');
  const menu = await p.$$eval('#nav a', as => as.map(a => a.getAttribute('href')));
  check(!menu.some(h => /jornada|indicadores|projetos|equipe|checklists|pessoas|semana|reunioes/.test(h)) && menu.length === 4, `menu enxuto (${menu.length} telas): ${menu.join(' ')}`);
  await go('jornada'); check(await p.locator('.in-topo').count() === 1, 'telas retiradas voltam para a tela inicial');
  check(await p.locator('.jg-card').count() === 0, 'sem cartão do jogo');

  console.log('\n[2] Gravar uma reunião pelo "+"');
  await falar();
  check((await p.textContent(`${M} .pl-rec`)).includes('reunião, feedback ou relatório do dia'), 'no "+", Falar serve para tudo: 2 toques e grava, sem escolher o tipo');
  await fits('Gravando na folha'); await p.screenshot({ path: OUT + '/enxuto-0-folha.png' });
  await tap(`${M} [data-solta]`);
  check(await p.locator(M).count() === 0 && await p.evaluate(() => Gravador.recording()) && await p.locator('.gv-bar').count() === 1, '"Continuar gravando e usar o app": a folha fecha e a gravação segue na barra vermelha');
  await limpa(); await tap('.gv-bar'); check(await p.locator(`${M} .gv-clock`).count() === 1, 'tocar na barra abre a gravação');
  await espera(() => Gravador.cur && Gravador.cur.g.partes.length >= 3, 15000, 'três partes');
  await espera(() => Gravador.cur.g.partes.filter(p => p.st === 'ok').length >= 2, 15000, 'partes transcritas durante a gravação');
  check(true, 'partes fechadas e transcritas enquanto grava');
  await p.screenshot({ path: OUT + '/enxuto-2-gravando.png' }); await fits('Gravando');
  await tap(`${M} [data-min]`);
  check(await p.locator('.gv-bar .gv-bar-t').count() === 1 && await p.locator('.gv-bar').evaluate(e => { window.scrollTo(0, 400); const r = e.getBoundingClientRect(), t = document.querySelector('.topbar').getBoundingClientRect(); const ok = r.top >= t.bottom - 1 && r.top < 200; window.scrollTo(0, 0); return ok; }), 'dá para usar o app gravando (barra vermelha com o tempo)');
  await go('tarefas'); await tap('.gv-bar');
  await tap(`${M} [data-stop]`); await W(800);
  check(await p.locator('.gv-bar').count() === 0, 'encerrou: a barra "Gravando" some na hora, em qualquer tela');
  await pronta('reuniao');
  await p.waitForSelector(`${M} .gv-lido`);
  check((await p.textContent(`${M} .gv-lido`)).includes('Lido como: Reunião') && await p.locator(`${M} .rl-it`).count() === 2, 'o app separou sozinho: "Lido como: Reunião", com os combinados para revisar');
  check(await p.evaluate(() => !S.events.length && !S.tasks.some(x => x.audioId)), 'antes de você confirmar, nada entrou no app');
  await p.screenshot({ path: OUT + '/enxuto-3-lido-como.png' }); await fits('Lido como');
  await tap(`${M} [data-act=gvCerto]`); await W(400);
  check(await p.locator(`${M} [data-act=gvCerto]`).count() === 0, '"Está certo" confirma e o botão some');
  await tap(`${M} [data-close]`);
  let s = await st(); let g = s.gravacoes[0];
  check(g.partes.every(x => x.st === 'ok') && g.resumo.startsWith('ATA DE REUNIÃO') && g.combinados.length === 2, `transcrição completa (${g.partes.length} partes) e resumo no fim`);
  const ev = s.events.find(e => e.gravacaoId === g.id);
  check(ev && ev.reuniao && ev.registro.ata.includes('Escala') && ev.registro.transcricao.includes('Trecho 1'), 'reunião criada com resumo e transcrição');
  const nAudio = await p.evaluate(id => AudioDB.all('partes', [id]).then(l => l.length), g.id);
  check(nAudio === g.partes.length, `áudio guardado no aparelho (${nAudio} partes)`);
  await go('dashboard'); await p.evaluate(() => { App.ui.hjTl = true; App.render(); });
  check(!(await p.textContent('#view')).includes(await p.evaluate(id => S.gravacoes.find(x => x.id === id).titulo || 'Reunião', g.id)), 'a gravação não se repete em Hoje: fica em Gravações');
  await go('gravacoes'); await tap(`[data-act=gvOpen][data-id="${g.id}"]`);
  check(await p.locator('.ata.pre', { hasText: 'Escala do sábado' }).count() === 1, 'detalhe com o resumo');
  await p.locator('.gv-tx summary').tap(); await W(400);
  check((await p.textContent('.gv-tx-body')).includes('[0:00]'), 'transcrição completa com o tempo de cada parte');
  check(await p.locator('.gv-part audio').count() === g.partes.length, 'dá para ouvir cada parte do áudio');
  await p.screenshot({ path: OUT + '/enxuto-4-detalhe.png', fullPage: true }); await fits('Detalhe');
  check(await p.locator('.rl-it').count() === 2 && await p.locator('[data-act=gvTasks]').count() === 0, 'os combinados já estão em revisão no detalhe');
  await tap('[data-act=pcTudo]'); s = await st();
  check(s.tasks.filter(x => x.audioId === g.id).length === 2, 'combinados aprovados viram tarefas');

  console.log('\n[3] Corrigir o tipo: era feedback');
  await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));   // aviso por cima da barra
  await gravacoes();
  check(await p.locator('.gv-card').count() === 1, 'Gravações volta para a lista');
  await tap('.gv-card');
  await tap('[data-act=gvDesc]');
  await p.locator(`${M} input[name=tipo][value=feedback]`).check(); await W(150);
  await p.locator(`${M} [name=pessoa]`).fill('Carlos Souza');
  await tap(`${M} [data-submit]`);
  await espera(() => S.gravacoes[0].status === 'pronta' && S.gravacoes[0].ref && S.gravacoes[0].ref.kind === 'fb', 15000, 'resumo refeito como feedback');
  s = await st(); g = s.gravacoes[0];
  check(ia.fb === 1 && s.feedbacks.some(f => f.gravacaoId === g.id && f.pessoa === 'Carlos Souza' && f.resumo.includes('boa evolução')), 'vira feedback do Carlos (resumo refeito no padrão de feedback)');
  check(!s.events.some(e => e.gravacaoId === g.id), 'a reunião provisória sai');

  console.log('\n[4] Sem internet: o áudio espera e transcreve quando volta');
  const tr0 = tr;
  await ctx.setOffline(true);
  await go('dashboard'); await gravar();
  await espera(() => Gravador.cur && Gravador.cur.g.partes.length >= 2, 10000, 'gravando sem internet');
  await encerrar(); await tap(`${M} [data-vz=fechar]`);
  s = await st(); g = s.gravacoes.find(x => x.id !== s.gravacoes[0].id) || s.gravacoes[1];
  g = s.gravacoes.sort((a, c) => c.at.localeCompare(a.at))[0];
  check(g.status === 'pendente' && /internet/i.test(g.motivo) && tr === tr0, 'sem internet: fica esperando, com o motivo');
  check(await p.evaluate(id => AudioDB.all('partes', [id]).then(l => l.length), g.id) >= 2, 'o áudio está guardado no aparelho');
  await go('gravacoes');
  check(await p.locator('.alert', { hasText: 'esperando' }).count() === 1, 'a tela avisa o que está esperando');
  await ctx.setOffline(false);
  await espera(id => S.gravacoes.find(x => x.id === id).status === 'pronta', 20000, 'transcreveu sozinho quando a internet voltou', g.id);
  check(true, 'internet voltou: transcreveu e resumiu sozinho');

  console.log('\n[5] App fechou no meio da gravação');
  await go('dashboard'); await gravar();
  await espera(() => Gravador.cur && Gravador.cur.g.partes.length >= 2, 10000, 'segunda parte começando');
  await W(1600);   // pedaços da parte em andamento já salvos
  const gid = await p.evaluate(() => Gravador.cur.g.id);
  await p.reload(); await W(800); await rapido();
  await espera(id => { const g = S.gravacoes.find(x => x.id === id); return g && g.recuperada && g.status === 'pronta'; }, 20000, 'gravação recuperada e processada', gid);
  s = await st(); g = s.gravacoes.find(x => x.id === gid);
  const partesAudio = await p.evaluate(id => AudioDB.all('partes', [id]).then(l => l.length), gid);
  check(g.partes.length >= 2 && partesAudio === g.partes.filter(x => x.st !== 'perdida').length && g.partes.filter(x => x.st === 'ok').length >= 2, `nada se perdeu: ${partesAudio} partes recuperadas, incluindo a que estava gravando`);
  check(await p.evaluate(id => AudioDB.all('pedacos', [id]).then(l => l.length), gid) === 0, 'pedaços soltos foram juntados');

  console.log('\n[6] Apagar o áudio só quando quiser');
  await go('gravacoes'); await p.evaluate(() => { App.ui.gvId = null; App.render(); }); await p.locator('.gv-card').first().tap(); await W(400);
  await tap('[data-act=gvDelAudio]'); await tap(`${M} [data-yes]`); await W(400);
  const g6 = await p.evaluate(() => S.gravacoes.find(x => x.id === App.ui.gvId));
  check(!g6.audio && await p.evaluate(id => AudioDB.all('partes', [id]).then(l => l.length), g6.id) === 0 && (await p.textContent('.view')).includes('O áudio foi apagado'), '"Apagar o áudio" tira só o áudio; transcrição e resumo ficam');

  console.log('\n[7] Relatório do dia por voz');
  amanha = await p.evaluate(() => D.nextWorkday(U.today()));
  await p.evaluate(() => { App.ui.gvId = null; location.hash = '#gravacoes'; App.render(); }); await W(300);
  await p.evaluate(() => { S.events.push({ id: 'ctx', title: 'Alinhamento', date: U.today(), time: '08:00' }); commit(); });
  nat = 'relatorio'; await gravar();
  await espera(() => Gravador.cur && Gravador.cur.g.partes.length >= 2, 10000, 'gravando o relatório');
  await encerrar(); await pronta('relatorio'); await p.waitForSelector(`${M} .gv-lido`);
  check((await p.textContent(`${M} .gv-lido`)).includes('Relatório do dia'), 'o app viu que era o relatório do dia'); await tap(`${M} [data-close]`);
  check(ia.rel === 1 && ia.relCtx, 'a IA recebe o relato e o que o app já sabe do dia');
  await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  await gravacoes();
  await p.locator('.gv-card', { hasText: 'Relatório do dia' }).tap(); await W(400);
  check((await p.textContent('.ata.pre')).includes('RELATÓRIO DIÁRIO') && await p.locator('a[href^="https://wa.me/?text=REL"]').count() === 1, 'relatório pronto para enviar pelo WhatsApp ou copiar');
  check(await p.locator('.rl-it').count() === 6 && await p.locator('.rl-it:not(.so)').count() === 5, '6 itens identificados; o que já foi feito (menos imprevisto) fica desmarcado');
  const alm = await p.locator('.rl-it', { hasText: 'Organizar o almoxarifado' }).textContent();
  check(alm.includes('Não falou o dia') && alm.includes('Caixa de entrada'), 'item sem dia avisa e diz para onde vai, sem inventar');
  await p.screenshot({ path: OUT + '/enxuto-6-relatorio.png', fullPage: true }); await fits('Relatório');
  await tap('[data-act=pcTudo]');
  s = await st();
  const tf = s.tasks.find(x => x.title === 'Trocar a fonte da câmera 12');
  check(tf && tf.dueDate === amanha && tf.responsible === 'Carlos Souza' && tf.status === 'pendente', 'tarefa criada para amanhã, com o responsável');
  check(s.events.some(e => e.title === 'Visita ao cliente Jardins' && e.date === amanha && e.time === '09:00'), 'compromisso no calendário de amanhã às 09:00');
  check(s.tasks.some(x => x.title === 'Revisar o orçamento' && x.dueDate === amanha && x.dueTime === '14:00' && x.dur === 60) && !(s.days[amanha] || []).some(b => b.title === 'Revisar o orçamento'), '"agenda" com horário vira tarefa de amanhã 14:00 (1 h), sem bloco duplicado');
  check(s.occurrences.some(o => o.title === 'Câmera 4 do bloco B parou' && o.status === 'concluida'), 'imprevisto do dia registrado como resolvido');
  check(s.tasks.some(x => x.title === 'Organizar o almoxarifado' && !x.dueDate), 'pendência sem dia vai para a Caixa de entrada');
  check(!s.tasks.some(x => x.title === 'Ajustar o NVR do cliente X'), 'o que já foi feito (desmarcado) fica só no relatório');
  check(await p.locator('.rl-it.done').count() === 5 && await p.locator('[data-act=pcTudo]').count() === 0, 'itens marcados como anotados (não duplica)');
  await tap('#bottom-nav a[href="#gravacoes"]');
  check(await p.locator('[data-act=gvOpen]', { hasText: 'Relatório do dia' }).count() === 1, 'o relatório fica em Gravações');

  console.log('\n[8] Gravar feedback');
  await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  nat = 'feedback'; quem = ''; const nFb = await p.evaluate(() => S.feedbacks.length);
  await gravar(); await W(1500); await encerrar(); await pronta('feedback', 2); await p.waitForSelector(`${M} .gv-lido`);
  check(await p.evaluate(() => S.feedbacks.length) === nFb, 'feedback sem o nome da pessoa: ainda não registra nada');
  await tap(`${M} [data-act=gvCerto]`);
  check(await p.locator(`${M} [name=pessoa]`).isVisible(), '"Está certo" pergunta com quem foi');
  await p.locator(`${M} [name=pessoa]`).fill('Carlos Souza'); await tap(`${M} [data-submit]`);
  await espera(n => S.feedbacks.length === n + 1, 15000, 'feedback registrado', nFb);
  await p.evaluate(() => Voz.j && Voz.j.m.close()); await W();
  nat = 'pedido'; await falar(); await W(1500); await tap(`${M} [data-save]`); await p.waitForSelector(`${M} .rl-it`);
  check((await p.textContent(`${M} .gv-lido`)).includes('Pedido ou recado') && (await p.textContent(`${M} .rl-it`)).includes('Comprar luvas'), 'pedido comum continua indo direto para a revisão');
  await tap(`${M} [data-close]`); await p.evaluate(() => Gravador.excluir(S.gravacoes.find(g => g.tipo === 'audio')));
  check(await p.evaluate(() => S.gravacoes.some(g => g.tipo === 'feedback' && g.pessoa === 'Carlos Souza' && g.status !== 'gravando')), 'feedback salvo com a pessoa');

  console.log('\n[9] Seu nome');
  await go('gravacoes'); await tap('#bottom-nav a[href="#dashboard"]');
  check(await p.locator('.eu-card').count() === 1, 'sem nome: a tela inicial pergunta "Como você se chama?"');
  await p.screenshot({ path: OUT + '/enxuto-7-nome.png' });
  await p.locator('.eu-card input[name=nome]').fill('Paulo  Júnior'); await tap('.eu-card button');
  check(await p.evaluate(() => S.settings.usuario) === 'Paulo Júnior' && await p.locator('.eu-card').count() === 0, 'nome salvo e o cartão some');
  check((await p.textContent('.th-greet')).includes(', Paulo'), 'saudação com o seu nome');
  await go('config');
  check(await p.inputValue('[data-change=cfgUsuario]') === 'Paulo Júnior', 'Configurações → Você mostra o nome (dá para mudar)');
  await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  nat = 'relatorio'; await go('dashboard'); await gravar();
  await espera(() => Gravador.cur && Gravador.cur.g.partes.length >= 1, 8000, 'gravando relatório com nome'); await W(1200);
  await encerrar(); await pronta('relatorio', 2); await p.waitForSelector(`${M} .gv-lido`); await tap(`${M} [data-close]`);
  check(ia.relEu.includes('Quem usa o aplicativo e grava') && ia.relEu.includes('Responsável pelo relatório (quem está falando): Paulo Júnior'), 'a IA sabe que quem fala é você (nome no cabeçalho e na primeira pessoa)');
  const gEu = await p.evaluate(() => { const l = S.gravacoes.filter(g => g.tipo === 'relatorio').sort((a, b) => b.at.localeCompare(a.at)); return l[0]; });
  check(gEu.itens[0].responsavel === '' && gEu.itens[1].responsavel === 'Carlos Souza', 'o que você vai fazer fica sem responsável (é seu); o do Carlos fica com ele');
  await p.evaluate(id => { App.ui.gvId = id; location.hash = '#gravacoes'; App.render(); }, gEu.id); await W(400);
  check((await p.locator('.rl-it', { hasText: 'fornecedor de cabos' }).textContent()).includes('com você'), 'na lista aparece "com você"');
  await tap('[data-act=pcTudo]');
  s = await st();
  const tEu = s.tasks.find(x => x.title === 'Ligar para o fornecedor de cabos');
  check(tEu && tEu.responsible === '' && tEu.dueDate === amanha, 'entra na sua agenda de amanhã (tarefa sua, sem delegar)');
  check(s.tasks.find(x => x.title === 'Revisar as câmeras do bloco A').responsible === 'Carlos Souza', 'a do Carlos vai com ele de responsável');

  console.log('\n[10] Áudio ou texto: vários áudios e texto juntos');
  await p.evaluate(() => { App.ui.gvId = null; location.hash = '#dashboard'; App.render(); document.querySelectorAll('.toast').forEach(t => t.remove()); }); await W(300);
  await tap('#fab');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator(`${M} [data-add]`).tap()]);
  check(fc.isMultiple() && !(await fc.element().getAttribute('accept')), 'escolher áudios: vários de uma vez, pelo gerenciador de arquivos (sem limitar a câmera/gravador)');
  await fc.setFiles([{ name: 'PTT-20261115-WA0007.opus', mimeType: '', buffer: Buffer.alloc(9000, 7) }, { name: 'AUD-20261115-WA0008.m4a', mimeType: 'audio/mp4', buffer: Buffer.alloc(9000, 8) }, { name: 'planilha.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.alloc(9000, 9) }]); await W(400);
  check(await p.locator(`${M} .pl-list li`).count() === 2 && await p.locator('.toast', { hasText: 'planilha.xlsx' }).count() === 1, '2 áudios na lista; a planilha é recusada com aviso');
  await p.locator(`${M} #cap-t`).fill('Bom dia! Preciso que instale 2 câmeras na portaria até sexta. E marca a visita técnica no Jardins quinta às 10h.');
  await p.screenshot({ path: OUT + '/enxuto-8-pedido.png' }); await fits('Áudio ou texto');
  await tap(`${M} [data-save]`); await p.waitForSelector(`${M} .rl-it`); await tap(`${M} [data-vz=ver]`);
  await espera(() => { const g = S.gravacoes.find(x => x.tipo === 'audio'); return g && g.status === 'pronta'; }, 20000, 'pedido analisado');
  const ga = await p.evaluate(() => S.gravacoes.find(x => x.tipo === 'audio'));
  const mimes = await p.evaluate(id => Promise.all([AudioDB.get('partes', [id, 0]), AudioDB.get('partes', [id, 1])]).then(l => l.map(a => a && a.mime)), ga.id);
  check(mimes[0] === 'audio/ogg' && mimes[1] === 'audio/mp4', 'os 2 áudios guardados no aparelho (.opus como ogg, .m4a como mp4)');
  check(ia.msg.includes('2 ÁUDIOS RECEBIDOS') && ia.msg.includes('MENSAGEM ESCRITA') && ia.msg.includes('[1] ÁUDIO') && ia.msg.includes('[3] TEXTO') && ia.msg.includes('Paulo Júnior'), 'a IA analisa tudo de uma vez: os 2 áudios transcritos + a mensagem');
  check(ga.itens.length === 2 && ga.resumo.includes('portaria'), 'resumo único do pedido com os itens');
  await p.evaluate(id => { App.ui.gvId = id; location.hash = '#gravacoes'; App.render(); }, ga.id); await W(400);
  check(await p.locator('.ps-head h2', { hasText: '2 áudios e mensagem recebidos' }).count() === 1 && await p.locator('.gv-part audio').count() === 2, 'tela do pedido: nome claro e os 2 áudios para ouvir');
  await p.screenshot({ path: OUT + '/enxuto-9-pedido-pronto.png', fullPage: true });
  await tap('[data-act=pcTudo]');
  s = await st();
  check(s.tasks.some(x => x.title === 'Instalar 2 câmeras na portaria' && x.dueDate === amanha) && s.events.some(e => e.title === 'Visita técnica ao condomínio Jardins' && e.time === '10:00'), 'pedidos anotados na agenda');

  console.log('\n[11] Compartilhar do WhatsApp (app instalado, simulado)');
  await p.evaluate(() => { App.ui.gvId = null; location.hash = '#dashboard'; App.render(); document.querySelectorAll('.toast').forEach(t => t.remove()); }); await W(300);
  await p.evaluate(() => Gravador.compartilhado({ id: 77, texto: '', arquivos: [
    { nome: 'PTT-20261115-WA0010.opus', tipo: 'application/octet-stream', tamanho: 6000, dados: btoa('a'.repeat(6000)) },
    { nome: 'PTT-20261115-WA0011.opus', tipo: '', tamanho: 6000, dados: btoa('b'.repeat(6000)) },
    { nome: 'video.mp4x', tipo: 'video/mp4', tamanho: 6000, dados: btoa('c'.repeat(6000)) },
  ] })); await W(700);
  check(await p.textContent('#page-title') !== 'Gravações' && await p.locator(`${M} .pl-list li`).count() === 2, 'compartilhou 2 áudios do WhatsApp: caem direto na pilha');
  await p.evaluate(() => Gravador.compartilhado({ id: 77, arquivos: [{ nome: 'x.opus', dados: btoa('z'.repeat(900)) }] })); await W(300);
  check(await p.locator('.modal-wrap.open').count() === 1, 'o mesmo compartilhamento não abre duas vezes');
  await tap(`${M} [data-save]`);
  await espera(() => S.gravacoes.filter(x => x.tipo === 'audio' && x.status === 'pronta').length === 2, 20000, 'áudios compartilhados analisados');
  const gc = await p.evaluate(() => S.gravacoes.filter(x => x.tipo === 'audio').sort((a, b) => b.at.localeCompare(a.at))[0]);
  await p.waitForSelector(`${M} .rl-it`); await tap(`${M} [data-close]`);
  check(gc.partes.length === 2 && gc.itens.length === 3 && ia.recado.includes('2 ÁUDIOS RECEBIDOS'), 'os dois áudios viram um pedido só, analisado de uma vez');
  check(!ia.recado.includes('ATA DE REUNIÃO'), 'recado curto continua em poucas linhas (sem ata)');
  await p.evaluate(() => IA.recado({ date: U.today(), conversa: 'Bom, pessoal, vamos falar da nova escala e do checklist diário. '.repeat(30) }));
  check(ia.recado.includes('ATA DE REUNIÃO') && ia.recado.includes('NÃO faça um resumo em tópicos soltos') && ia.recado.includes('Sem outros assuntos'), 'reunião ou áudio longo: sempre vira ata detalhada (seções numeradas, pontos definidos, encerramento)');
  const arrumada = await p.evaluate(() => IA.tidy('ATA DE REUNIÃO\n\n1. Escala\n• Folga fixa\n\n8. Considerações finais:\nTexto final.'));
  check(arrumada.includes('8. Considerações finais:'), 'a arrumação do texto não separa o número do título "8. Considerações finais:"');
  await p.evaluate(() => Gravador.compartilhado({ id: 78, texto: 'Me liga amanhã às 9h para falar do orçamento', arquivos: [] })); await W(700);
  check((await p.textContent(`${M} .pl-list`)).includes('Me liga amanhã'), 'texto compartilhado do WhatsApp entra na pilha');
  await p.keyboard.press('Escape'); await W(500); check(await p.evaluate(() => S.gravacoes.some(g => g.origem === 'texto')), 'fechar sem mandar guarda em Gravações');

  check(!errs.length, 'sem erros no console' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
