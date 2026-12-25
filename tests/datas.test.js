// Leitor de datas do "+": frases reais, nada interpretado em silêncio, nome limpo e prévia completa (rodada de correções do teste geral)
const { chromium } = require('playwright');
let falhas = 0;
const check = (c, m) => { if (!c) falhas++; console.log(c ? 'ok -' : 'XX -', m); };
(async () => {
  const b = await chromium.launch();
  const nova = async quando => {
    const ctx = await b.newContext({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
    const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.clock.install({ time: new Date(quando) });
    await p.goto('http://localhost:8765/'); await p.waitForTimeout(500);
    await p.evaluate(() => { S.routine = []; S.days = {}; S.settings.technicians = [{ name: 'Carlos Souza' }]; commit(); });
    return p;
  };
  const ler = (p, l) => p.evaluate(l => l.map(s => { const r = Capture.ler(s, U.today()); return { ...r.x, titulo: r.titulo, nao: r.nao, av: r.avisos.map(a => a.msg + ' [' + a.ops.map(o => o.rot).join(' / ') + ']').join(' ') }; }), l);
  const M = '.modal-wrap.open';

  // Quinta-feira, 12/11/2026, 14:30
  const p = await nova('2026-11-12T14:30:00-03:00');
  const T = {   // frase: [dia, hora, duração, repetição, nome, não entendido]
    'Renovar documento daqui a 3 dias': ['2026-11-15', '', 0, '', 'Renovar documento'],
    'Renovar documento daqui a 3 dias às 10h': ['2026-11-15', '10:00', 30, '', 'Renovar documento'],
    'Revisar contrato daqui a duas semanas': ['2026-11-26', '', 0, '', 'Revisar contrato'],
    'Pagar guia daqui a uma semana': ['2026-11-19', '', 0, '', 'Pagar guia'],
    'Cobrar o fornecedor em 5 dias': ['2026-11-17', '', 0, '', 'Cobrar o fornecedor'],
    'Conferir backup daqui a 2 dias úteis': ['2026-11-16', '', 0, '', 'Conferir backup'],
    'Ligar para o cliente daqui a 2 horas': ['2026-11-12', '16:30', 30, '', 'Ligar para o cliente'],
    'Entregar documento ontem às 9h': ['2026-11-11', '09:00', 30, '', 'Entregar documento'],
    'Devolver escada anteontem': ['2026-11-10', '', 0, '', 'Devolver escada'],
    'Regar plantas todo dia às 18h': ['2026-11-12', '18:00', 30, 'todo', 'Regar plantas'],
    'Regar plantas todo dia às 8h': ['2026-11-13', '08:00', 30, 'todo', 'Regar plantas'],
    'Bater ponto todo dia útil às 18h': ['2026-11-12', '18:00', 30, 'diaria', 'Bater ponto'],
    'Conferir painel de segunda a sexta': ['2026-11-12', '', 0, 'dias:1,2,3,4,5', 'Conferir painel'],
    'Treino toda segunda, quarta e sexta às 7h': ['2026-11-13', '07:00', 30, 'dias:1,3,5', 'Treino'],
    'Aula às terças e quintas às 19h': ['2026-11-12', '19:00', 30, 'dias:2,4', 'Aula'],
    'Relatório toda segunda': ['2026-11-16', '', 0, 'semanal', 'Relatório'],
    'Pagar aluguel todo dia 5': ['2026-12-05', '', 0, 'mensal', 'Pagar aluguel'],
    'Backup todo mês dia 20': ['2026-11-20', '', 0, 'mensal', 'Backup'],
    'Lavar o carro todo fim de semana': ['2026-11-14', '', 0, 'dias:0,6', 'Lavar o carro'],
    'Revisar proposta hoje às 16h': ['2026-11-12', '16:00', 30, '', 'Revisar proposta'],
    'Revisar proposta hoje às 9h': ['2026-11-13', '09:00', 30, '', 'Revisar proposta'],
    'Revisar proposta às 9h': ['2026-11-13', '09:00', 30, '', 'Revisar proposta'],
    'Reunião das 15h às 16h30': ['2026-11-12', '15:00', 90, '', 'Reunião'],
    'Reunião amanhã 14h às 15h': ['2026-11-13', '14:00', 60, '', 'Reunião'],
    'Ligar para o banco às 4 da tarde': ['2026-11-12', '16:00', 30, '', 'Ligar para o banco'],
    'Almoço amanhã ao meio-dia': ['2026-11-13', '12:00', 30, '', 'Almoço'],
    'amanhã ligar pro Carlos às 10 horas': ['2026-11-13', '10:00', 30, '', 'ligar pro Carlos'],
    'Vistoria amanhã às 10h, 45 min': ['2026-11-13', '10:00', 45, '', 'Vistoria'],
    'Vistoria sexta às 10h, vai levar 1h30': ['2026-11-13', '10:00', 90, '', 'Vistoria'],
    'Entregar projeto 20 de novembro': ['2026-11-20', '', 0, '', 'Entregar projeto'],
    'Entregar projeto dia 5 do mês que vem': ['2026-12-05', '', 0, '', 'Entregar projeto'],
    'Levar escada até sexta-feira': ['2026-11-13', '', 0, '', 'Levar escada'],
    'Conferir NVR semana que vem': ['2026-11-16', '', 0, '', 'Conferir NVR'],
    // Continua sem data, e o nome fica inteiro
    'Pedir segunda via do boleto': ['', '', 0, '', 'Pedir segunda via do boleto'],
    'Trocar as 3 câmeras do portão': ['', '', 0, '', 'Trocar as 3 câmeras do portão'],
    'Comprar 2 fontes de 12 V': ['', '', 0, '', 'Comprar 2 fontes de 12 V'],
    'Trocar a quarta câmera': ['', '', 0, '', 'Trocar a quarta câmera'],
    // Só a data escrita: o nome é o próprio texto, nunca vazio
    'amanhã às 10h': ['2026-11-13', '10:00', 30, '', 'amanhã às 10h'],
    // Parte não entendida fica no nome e é destacada
    'Ligar amanhã à tarde': ['2026-11-13', '', 0, '', 'Ligar à tarde', 'à tarde'],
    'Pagar imposto mês que vem': ['', '', 0, '', 'Pagar imposto mês que vem', 'mês que vem'],
    'Entregar 31/02': ['', '', 0, '', 'Entregar 31/02', '31/02'],
    'Ligar às 25h': ['', '', 0, '', 'Ligar às 25h', 'às 25h'],
    'Regar a cada 3 dias': ['', '', 0, '', 'Regar a cada 3 dias', 'a cada 3 dias'],
    'Ligar amanhã ou sexta': ['2026-11-13', '', 0, '', 'Ligar ou sexta', 'sexta'],
    'Enviar relatório de ontem': ['', '', 0, '', 'Enviar relatório de ontem', 'de ontem'],
    'Trocar a fonte quando der': ['', '', 0, '', 'Trocar a fonte quando der', 'quando der'],
    'Ligar para o contador assim que possível': ['', '', 0, '', 'Ligar para o contador assim que possível', 'assim que possível'],
    'Organizar cabos qualquer dia desses': ['', '', 0, '', 'Organizar cabos qualquer dia desses', 'qualquer dia desses'],
    'Ver isso depois': ['', '', 0, '', 'Ver isso depois', 'depois'],
    'Comprar pilha depois do almoço': ['', '', 0, '', 'Comprar pilha depois do almoço', 'depois do almoço'],
    'Quando eu tiver tempo, limpar o depósito': ['', '', 0, '', 'Quando eu tiver tempo, limpar o depósito', 'Quando eu tiver tempo'],
    'Avisar quando der erro no gravador': ['', '', 0, '', 'Avisar quando der erro no gravador'],
    'Avisar o cliente depois de trocar a câmera': ['', '', 0, '', 'Avisar o cliente depois de trocar a câmera'],
    'Ligar depois de amanhã': ['2026-11-14', '', 0, '', 'Ligar'],
    'Beber água 3 vezes por dia': ['', '', 0, '', 'Beber água 3 vezes por dia', '3 vezes por dia'],
  };
  const fr = Object.keys(T), R = await ler(p, fr);
  fr.forEach((f, i) => {
    const r = R[i], [d, h, du, rep, nome, nao = ''] = T[f], tem = [r.dueDate, r.dueTime, r.dur, r.repeat + (r.repeatDias ? ':' + r.repeatDias : ''), r.titulo, r.nao.join('|')];
    check(tem.join(' # ') === [d, h, du, rep, nome, nao].join(' # '), `"${f}" → ${tem.join(' # ')}`);
  });
  const av = f => R[fr.indexOf(f)].av;
  check(av('Entregar documento ontem às 9h').includes('atrasada') && av('Entregar documento ontem às 9h').includes('Amanhã'), 'ontem: avisa que entra atrasada e oferece hoje/amanhã');
  check(av('Revisar proposta às 9h').includes('já passou, então vai para amanhã') && av('Revisar proposta às 9h').includes('Hoje mesmo'), 'horário que já passou: vai para amanhã, avisando');
  check(av('Revisar proposta hoje às 9h').includes('09:00 de hoje já passou, então vai para amanhã') && av('Revisar proposta hoje às 9h').includes('Hoje mesmo'), '"hoje" escrito com horário passado: também vai para amanhã, avisando');
  check(av('Regar plantas todo dia às 8h').includes('começa amanhã'), 'repetição com horário passado começa na próxima vez, avisando');
  check((await ler(p, ['Pagar boleto 05/11']))[0].av.includes('05/11/2026 (atrasada)'), 'dd/mm que acabou de passar: diz que foi para o ano que vem e oferece o deste ano');
  check((await ler(p, ['Reunião às 3h amanhã']))[0].av.includes('[15:00]'), '"às 3h": avisa que é madrugada e oferece 15:00');

  // Prévia e gravação, pela tela
  const abrir = async (p, txt) => { await p.tap('#fab'); await p.waitForTimeout(200); await p.locator(`${M} #cap-t`).fill(txt); await p.waitForTimeout(150); return (await p.textContent(`${M} .cap-lido`)).replace(/\s+/g, ' ').trim(); };
  const salvar = async p => { await p.tap(`${M} [data-save]`); await p.waitForTimeout(250); return p.evaluate(() => S.tasks[S.tasks.length - 1]); };
  let v = await abrir(p, 'Revisar proposta hoje às 16h');
  check(v.includes('hoje, quinta-feira, 12 de novembro, das 16:00 às 16:30') && v.includes('30 min, duração padrão'), `prévia por extenso, com início, fim e a duração assumida: ${v}`);
  check(v.includes('Nome: Revisar proposta'), 'a prévia mostra o nome que vai ficar');
  check((await salvar(p)).title === 'Revisar proposta', 'a tarefa é salva com o nome limpo');
  v = await abrir(p, 'Regar plantas todo dia às 18h');
  check(v.includes('repete todo dia, inclusive fim de semana'), `prévia diz a repetição: ${v}`);
  await p.locator(`${M} #cap-t`).fill('Ligar amanhã à tarde'); await p.waitForTimeout(150);
  check(await p.textContent(`${M} .cap-lido mark`) === 'à tarde' && (await p.textContent(`${M} .cap-lido`)).includes('Não entendi'), 'trecho não entendido destacado na prévia');
  await p.locator(`${M} #cap-t`).fill('Revisar proposta às 9h'); await p.waitForTimeout(150);
  await p.locator(`${M} .cap-lido button`, { hasText: 'Hoje mesmo' }).tap(); await p.waitForTimeout(150);
  check((await p.textContent(`${M} .cap-lido`)).includes('hoje, quinta-feira') && await p.locator(`${M} .cap-lido button`, { hasText: 'Voltar' }).count() === 1, 'um toque na prévia troca o dia, e dá para voltar');
  check((await p.locator(`${M} .cap-lido button`).first().boundingBox()).height >= 44, 'botões da prévia com 44 px');
  check(/atrasada/.test(await p.textContent(`${M} .cap-lido`)), '"Hoje mesmo" diz que a tarefa entra como atrasada');
  check((await salvar(p)).dueDate === '2026-11-12', 'salva o dia escolhido na prévia');
  check((await p.locator('.toast').last().textContent()).includes('já passou'), 'o aviso de salvo também diz que o horário já passou');
  v = await abrir(p, 'Testar câmera hoje às 10h');
  check(v.includes('amanhã, sexta-feira, 13 de novembro, das 10:00') && v.includes('já passou') && await p.locator(`${M} .cap-lido button`, { hasText: 'Hoje mesmo' }).count() === 1, `"hoje às 10h" depois das 10h: ${v}`);
  check((await salvar(p)).dueDate === '2026-11-13' && (await p.locator('.toast').last().textContent()).includes('amanhã'), 'sem tocar em nada, salva amanhã e o aviso confirma');
  check(await p.evaluate(() => document.documentElement.scrollWidth) <= 393, 'cabe em 393 px');

  // Sexta-feira, 13/11/2026, 10:00
  const q = await nova('2026-11-13T10:00:00-03:00');
  v = await abrir(q, 'Pedir segunda via na sexta');
  check(v.includes('hoje, sexta-feira, 13 de novembro') && v.includes('Próxima sexta, 20/11'), `"na sexta" numa sexta: diz que é hoje e oferece a próxima: ${v}`);
  await q.locator(`${M} .cap-lido button`, { hasText: 'Próxima sexta' }).tap(); await q.waitForTimeout(150);
  const s = await salvar(q);
  check(s.dueDate === '2026-11-20' && s.title === 'Pedir segunda via', 'a próxima sexta é salva, com o nome certo');
  const Q = await ler(q, ['Reunião sexta às 8h', 'Visita sexta que vem', 'Visita na próxima sexta', 'Visita sexta passada', 'Visita segunda da semana que vem']);
  check(Q.map(x => x.dueDate).join() === '2026-11-20,2026-11-20,2026-11-20,2026-11-06,2026-11-16', `sexta com hora passada, que vem, próxima, passada, segunda da semana que vem → ${Q.map(x => x.dueDate)}`);
  check(!p.errs.length && !q.errs.length, 'sem erros ' + [...p.errs, ...q.errs]);
  await b.close();
  if (falhas) { console.log(`${falhas} falhas`); process.exit(1); }
})().catch(e => { console.error('ERRO', e.message); process.exit(1); });
