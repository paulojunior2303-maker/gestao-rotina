// Gmail (js/gmail.js): só lê, propõe um por um, nada entra calado, não repete, liga e desliga. Google simulado; e a caixa inventada do site de teste.
const OUT = require('path').join(__dirname, 'output'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright'), F = require('./fake-fire'), { gis } = require('./fake-gcal');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
const AGORA = '2026-11-11T09:00:00-03:00', DIA = 86400000;   // quarta-feira
const g = { msgs: [], calls: [], off: null, cair: false, email: 'lider@exemplo.com', token: 'tok-cal', cair1: '' };
const b64 = t => Buffer.from(t).toString('base64url');
const M = (id, de, assunto, texto, o = {}) => ({ id, threadId: o.conversa || 't' + id, internalDate: String(Date.parse(o.em || AGORA) - 60000), payload: { mimeType: 'multipart/mixed', body: {}, headers: [{ name: 'From', value: de }, { name: 'Subject', value: assunto }, ...(o.lista ? [{ name: 'List-Unsubscribe', value: 'x' }] : [])],
  parts: [{ mimeType: 'text/plain', filename: '', body: { data: b64(texto) } }, ...(o.ics ? [{ mimeType: 'text/calendar', filename: '', body: { data: b64(o.ics) } }] : [])] } });
const rota = route => {
  const q = route.request(), u = new URL(q.url());
  if (u.hostname !== 'gmail.googleapis.com') return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
  const p = u.pathname.replace('/gmail/v1/users/me', ''); g.calls.push(`${q.method()} ${p}${u.search}`);
  const erro = (s, message, reason) => route.fulfill({ status: s, json: { error: { code: s, message, errors: [{ reason }] } } });
  if (g.cair || (g.cair1 && p.endsWith(g.cair1))) return route.abort('internetdisconnected');
  if ((q.headers().authorization || '') !== 'Bearer ' + g.token) return erro(401, 'Invalid Credentials', 'authError');
  if (g.off) return erro(...g.off);
  if (p === '/profile') return route.fulfill({ json: { emailAddress: g.email } });
  if (p === '/messages') { const n = Number(u.searchParams.get('pageToken') || 0), l = g.msgs.slice(n, n + 2); return route.fulfill({ json: { ...(l.length ? { messages: l.map(m => ({ id: m.id })) } : {}), ...(n + 2 < g.msgs.length ? { nextPageToken: String(n + 2) } : {}) } }); }
  const m = g.msgs.find(x => p === '/messages/' + x.id); return m ? route.fulfill({ json: m }) : erro(404, 'Not Found', 'notFound');
};
(async () => {
  const b = await chromium.launch(), errs = [], J = '.modal-wrap.open', EU = { uid: 'u1', email: 'eu@teste.com', name: 'Eu' };
  const pagina = async (url = 'http://localhost:8765/', { tema } = {}) => {
    const ctx = await b.newContext({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
    await ctx.route(/googleapis\.com|accounts\.google\.com/, rota); await ctx.addInitScript(gis);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.clock.install({ time: new Date(AGORA) }); await p.goto(url); await p.waitForTimeout(400);
    if (tema) await p.evaluate(t => { S.settings.theme = t; commit(); }, tema); return p;
  };
  const W = (p, ms = 300) => p.waitForTimeout(ms), txt = async (p, s) => (await p.textContent(s)).replace(/\s+/g, ' ').trim();
  const cfg = async p => { await p.evaluate(() => { App.ui.cfgOpen = {}; location.hash = '#gravacoes'; }); await W(p, 150); await p.evaluate(() => Actions.cfgJump({ id: 'gmail' })); await W(p); };
  const hoje = async p => { await p.evaluate(() => { location.hash = '#dashboard'; App.render(); }); await W(p, 200); };
  const cabe = async (p, m) => check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.modal-wrap.open .modal-body, #cfg-gmail')].every(e => e.scrollWidth <= e.clientWidth + 1) && [...document.querySelectorAll('.gm-rev .btn, .gm-rev summary, .gm-rev .link, #cfg-gmail .row-actions .btn:not(.sm)')].filter(e => e.offsetHeight).every(e => e.getBoundingClientRect().height >= 43.5)), m + ': cabe em 393 px, toques de 44 px');
  const ler = async p => { await p.evaluate(() => Gmail.sync()); await W(p, 80); }, n = p => p.evaluate(() => S.tasks.length + S.events.length + S.occurrences.length), pend = p => p.evaluate(() => Gmail.pendentes().map(i => i.titulo));
  const no = (p, t) => p.locator(`${J} .rl-it`, { hasText: t }).first();
  const FAT = M('m1', 'Luz Clara <f@luz.exemplo>', 'Sua fatura chegou', 'Vencimento: 20/11/2026\nValor: R$ 187,45', { lista: 1 });

  console.log('\n[1] Ligar: permissão clara, só leitura');
  g.msgs = [FAT, M('m2', 'Carla <carla@x.exemplo>', 'Relatório da vistoria', 'Pode me enviar o relatório até sexta-feira?\n<img src=x onerror="window.__mau=1">'), M('m3', 'Clínica <a@cl.exemplo>', 'Consulta agendada', 'Sua consulta está agendada para 19/11 às 14h30.'),
    M('m4', 'Super <p@s.exemplo>', '40% OFF', 'Cupom válido até 12/11.', { lista: 1 }), M('m5', 'Paula <p@x.exemplo>', 'Re: fotos', 'Recebi, valeu!')];
  const p = await pagina(); await cfg(p);
  check((await txt(p, '#cfg-gmail h3 small')) === 'Desligado' && !g.calls.length && !(await p.locator('.cx-sim').count()), 'começa desligado, sem ler nada; a simulação não existe no app oficial');
  const antes = await txt(p, '#cfg-gmail-c'); check(/Só lê/.test(antes) && /Nada entra sozinho/.test(antes) && /sem IA/.test(antes) && /Gmail inteiro/.test(antes), 'antes de ligar: diz o que lê, o que guarda e o tamanho da permissão');
  await p.screenshot({ path: OUT + '/gmail-1-desligado.png' }); await cabe(p, 'Configurações, desligado');
  await p.evaluate(() => { window.__gisNega = true; }); await p.tap('[data-act=gmLigar]'); await W(p); check(!(await p.evaluate(() => Gmail.ligado())) && !g.calls.length, 'fechou a janela do Google: continua desligado');
  await p.evaluate(() => { window.__gisNega = false; }); await p.tap('[data-act=gmLigar]'); await W(p, 700);
  check((await p.evaluate(() => window.__gis.pop().scope)) === 'https://www.googleapis.com/auth/gmail.readonly', 'pede uma permissão só: ler');
  check(g.calls.every(c => c.startsWith('GET')) && g.calls.some(c => decodeURIComponent(c).includes('in:inbox newer_than:7d -category:promotions')), 'só consulta, e só a caixa de entrada dos últimos 7 dias');
  check((await txt(p, '#cfg-gmail h3 small')) === 'Ligado, 3 para conferir' && (await txt(p, '.toast')).includes('3 e-mails pedem uma ação sua'), 'cinco e-mails, três pedem ação'); await p.screenshot({ path: OUT + '/gmail-2-ligado.png' }); await cabe(p, 'Configurações, ligado');
  check(await n(p) === 0, 'nada entrou em tarefas nem no calendário');
  check(await p.evaluate(() => ![JSON.stringify(S), JSON.stringify(Transfer.semChave(S)), localStorage.getItem(STORAGE_KEY), JSON.stringify(Fire.split(S))].some(t => /Luz Clara|vistoria|187,45/.test(t))), 'e-mail não aprovado não vai para os dados, a conta nem o backup');

  console.log('\n[2] Revisar um por um');
  await hoje(p); check((await txt(p, '.cx-linha')).includes('3 e-mails pedem ação') && (await txt(p, '.in-resumo')) === '0 hoje' && !/40% OFF|fotos/.test(await txt(p, '#view')), 'Hoje: uma linha só, fora da conta do dia; o que não é ação não aparece');
  await p.screenshot({ path: OUT + '/gmail-3-hoje.png' }); await p.tap('.cx-linha'); await W(p);
  const rev = await txt(p, J); check(rev.includes('Veio do Gmail, de Luz Clara (f@luz.exemplo)') && rev.includes('Pagar fatura: Luz Clara') && rev.includes('Valor: R$ 187,45') && !rev.includes('Aprovar tudo') && !/40% OFF|falou|falado/i.test(rev), 'origem com o endereço de quem mandou, valor e dia; um por um');
  await no(p, 'Luz Clara').locator('summary').tap(); await W(p); check(await no(p, 'Luz Clara').locator('.pre').isVisible() && /^https:\/\/mail\.google\.com\/mail\/\?authuser=lider%40exemplo\.com#all\/m1$/.test(await no(p, 'Luz Clara').locator('a.link').getAttribute('href')), 'o e-mail como chegou, e o link para o original');
  await p.screenshot({ path: OUT + '/gmail-4-revisao.png' }); await cabe(p, 'Revisão');
  await no(p, 'Luz Clara').locator('[data-act=pcAprovar]').tap(); await W(p);
  let t = await p.evaluate(() => S.tasks[0]);
  check(t.title === 'Pagar fatura: Luz Clara' && t.dueDate === '2026-11-20' && t.description === 'Valor: R$ 187,45' && t.veio.via === 'gmail' && t.veio.id === 'm1' && !JSON.stringify(t).includes('Vencimento:'), 'aprovado: vira tarefa com a origem, sem o texto do e-mail');
  await p.tap('.toast button'); await W(p); check(await n(p) === 0 && (await pend(p)).length === 3 && !(await p.evaluate(() => Object.keys(S.meta.apagados || {}).some(k => k.startsWith('gm-')))), 'Desfazer: sai do app e volta para a revisão');
  await no(p, 'Luz Clara').locator('[data-act=pcAprovar]').tap(); await W(p);
  await no(p, 'Consulta').locator('[data-act=pcEditar]').tap(); await W(p); await p.locator(`${J} [name=titulo]`).last().fill('Consulta do joelho'); await p.locator(`${J} [data-submit]`).last().tap(); await W(p);
  await no(p, 'Consulta do joelho').locator('[data-act=pcAprovar]').tap(); await W(p);
  check(await p.evaluate(() => S.events.length === 1 && S.events[0].title === 'Consulta do joelho' && S.events[0].time === '14:30' && S.events[0].veio.via === 'gmail'), 'editar antes; com dia e hora vira compromisso');
  await no(p, 'vistoria').locator('[data-act=pcFora]').tap(); await W(p, 350);
  check(!(await p.locator(J).count()) && (await txt(p, '.toast')).includes('não volta a aparecer') && await p.locator('.cx-linha').count() === 0, 'descartou o último: a janela fecha e a linha some de Hoje');
  await p.tap('.toast button'); await W(p); check(await p.locator(J).count() === 1 && (await pend(p)).join() === 'Relatório da vistoria', 'Desfazer descarte: volta');
  await no(p, 'vistoria').locator('[data-act=pcFora]').tap(); await W(p, 350);
  check(!(await p.evaluate(() => window.__mau)), 'e-mail com HTML é só texto');

  console.log('\n[3] A origem depois de aprovado; excluir');
  await p.evaluate(() => Tasks.form(S.tasks[0])); await W(p); const f = await txt(p, J); check(f.includes('do Gmail') && f.includes('Veio do Gmail, de Luz Clara, hoje às 08:59') && f.includes('Sua fatura chegou') && await p.locator(`${J} .tk-origem a[href*="mail.google.com"]`).count() === 1, 'a tarefa diz de onde veio e abre o original'); await p.keyboard.press('Escape'); await W(p);
  await p.evaluate(() => Events.view(S.events[0])); await W(p); check((await txt(p, J)).includes('Veio do Gmail, de Clínica'), 'o compromisso também'); await p.keyboard.press('Escape'); await W(p);
  await p.evaluate(() => Actions.gmVer({ tudo: '1' })); await W(p); const viu = await txt(p, J); check(viu.includes('Já resolvidos (3)') && viu.includes('descartado') && viu.includes('Trazer de volta') && viu.includes('Desfazer este'), 'Ver o que foi lido: aprovados e descartados, com volta'); await p.screenshot({ path: OUT + '/gmail-5-resolvidos.png' }); await cabe(p, 'Já resolvidos');
  await no(p, 'joelho').locator('[data-act=pcVoltar]').tap(); await W(p); check(await p.evaluate(() => S.events.length) === 0 && (await pend(p)).length === 1, 'Desfazer este tira o compromisso'); await no(p, 'joelho').locator('[data-act=pcAprovar]').tap(); await W(p); await p.keyboard.press('Escape'); await W(p);
  await p.evaluate(() => { S.tasks = []; commit(); }); g.calls = []; await ler(p); check(!(await pend(p)).length && !g.calls.some(c => /messages\/m/.test(c)), 'excluída no app, não volta; e-mail já lido não é baixado de novo');

  console.log('\n[4] Não repete');
  g.msgs.push(M('m6', 'Luz Clara <aviso@luz.exemplo>', 'Lembrete da fatura', 'Vencimento: 20/11/2026. Valor: R$ 187,45'), M('m7', 'Carla <carla@x.exemplo>', 'Re: Relatório da vistoria', 'Lembrando: preciso até sexta-feira.', { conversa: 'tm2' }));
  await ler(p); check(!(await pend(p)).length, 'segundo aviso da mesma conta e mesma conversa com o mesmo dia: nada novo');
  g.msgs.push(M('m8', 'Carla <carla@x.exemplo>', 'Re: Relatório da vistoria', 'Pode ser até 18/11.', { conversa: 'tm2' })); await ler(p);
  check((await pend(p)).length === 1 && await p.evaluate(() => Gmail.pendentes()[0].data === '2026-11-18' && /mesma|desta conversa/.test(Gmail.pendentes()[0].pergunta)), 'mudou o dia na conversa: volta a propor, dizendo por quê');
  g.msgs.push(M('m9', 'Carla <carla@x.exemplo>', 'Re: Relatório da vistoria', 'Melhor até 19/11.', { conversa: 'tm2', em: '2026-11-11T09:00:30-03:00' })); await ler(p); check((await pend(p)).length === 1 && await p.evaluate(() => Gmail.pendentes()[0].data) === '2026-11-19', 'mudou de novo antes de revisar: fica só a mais nova');
  const ICS = (uid, m, d, tt) => `BEGIN:VCALENDAR\nMETHOD:${m}\nBEGIN:VEVENT\nUID:${uid}\nSUMMARY:${tt}\nDTSTART;TZID=America/Sao_Paulo:${d}\nEND:VEVENT\nEND:VCALENDAR`;
  await p.evaluate(() => { S.events.push({ id: 'ev', title: 'Alinhamento da obra', date: '2026-11-12', time: '10:00' }); commit(); });
  g.msgs.push(M('m10', 'R <r@x.exemplo>', 'Convite', 'x', { ics: ICS('u1', 'REQUEST', '20261112T100000', 'Alinhamento da obra') }), M('m11', 'R <r@x.exemplo>', 'Convite', 'x', { ics: ICS('u2', 'REQUEST', '20261113T100000', 'Visita ao cliente') })); await ler(p);
  check((await pend(p)).join('|').includes('Visita ao cliente') && !(await pend(p)).join().includes('Alinhamento'), 'convite que já está no app não aparece');
  await p.evaluate(() => Gmail.janela(true)); await W(p); check((await txt(p, J)).includes('já está no calendário'), 'mas a lista diz por quê, e dá para mostrar'); await no(p, 'Alinhamento').locator('[data-act=gmMostrar]').tap(); await W(p); check((await pend(p)).includes('Alinhamento da obra'), 'Mostrar traz para a revisão'); await p.keyboard.press('Escape'); await W(p);
  g.msgs.push(M('m12', 'R <r@x.exemplo>', 'Cancelado', 'x', { ics: ICS('u2', 'CANCEL', '20261113T100000', 'Visita ao cliente') })); await ler(p); check(!(await pend(p)).includes('Visita ao cliente'), 'convite cancelado antes da revisão sai sozinho');

  console.log('\n[5] Sem internet, autorização vencida, erros');
  check(await p.evaluate(async () => { for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (/googleapis/.test(r.url)) return false; return true; }), 'o navegador não guarda cópia das respostas do Google');
  g.cair = true; const q = (await pend(p)).length; await ler(p); await hoje(p);
  check((await pend(p)).length === q && q > 0 && await p.evaluate(() => Gmail.state) === 'offline', 'sem internet: o que já foi lido continua');
  await p.evaluate(() => { Actions.gmVer({}); }); await W(p); await p.locator(`${J} [data-act=pcAprovar]`).first().tap(); await W(p); check((await pend(p)).length === q - 1, 'e dá para aprovar sem internet'); await p.keyboard.press('Escape');
  await cfg(p); check((await txt(p, '#gm-st')).includes('Sem internet'), 'Configurações diz que está sem internet'); g.cair = false;
  g.msgs.push(M('m13', 'Beto <beto@x.exemplo>', 'Fotos do poste', 'Preciso das fotos até 16/11.'), M('m14', 'Beto <beto@x.exemplo>', 'Chave do portão', 'Preciso da chave até 17/11.')); g.cair1 = '/m14'; await ler(p); check((await pend(p)).includes('Fotos do poste') && !(await pend(p)).includes('Chave do portão'), 'caiu no meio: guarda o que leu'); g.cair1 = ''; await ler(p); check((await pend(p)).includes('Chave do portão') && await p.evaluate(() => Gmail.state) === 'ok', 'e busca o resto depois');
  g.off = [403, 'Gmail API has not been used in project 1 before or it is disabled.', 'accessNotConfigured']; await ler(p); await cfg(p); check((await txt(p, '#gm-st')).includes('A Gmail API não está ativada'), 'API não ativada: diz isso, sem erro técnico'); g.off = null;
  g.token = 'outro'; await ler(p); await hoje(p); check(await p.locator('.gc-aviso').count() === 0 && await p.locator('.cx-linha').count() === 1, 'autorização vencida com propostas: só a linha delas');
  await p.tap('.cx-linha'); await W(p); check(await p.locator('.gm-rev .gc-aviso').count() === 1 && await p.locator('.gm-rev .rl-it').count() > 0, 'e a revisão avisa, com o botão de continuar'); await p.evaluate(() => Gmail.m.close()); await W(p);
  await p.evaluate(() => { Gmail.pendentes().forEach(i => { i.fora = true; Gmail.decidir([i]); }); commit(); }); await W(p); check((await txt(p, '.gc-aviso')).includes('O Google pede um toque'), 'sem propostas: um aviso pequeno pede o toque');
  await p.evaluate(() => { const l = GCal.ligado; GCal.ligado = () => true; GCal.state = 'needs-auth'; App.render(); GCal.ligado = l; GCal.state = 'off'; }); check(await p.locator('.gc-aviso').count() === 1, 'Google Calendar também vencido: um pedido por vez');
  g.token = 'tok-cal'; await p.evaluate(() => App.render()); await p.tap('[data-act=gmSync]'); await W(p, 500); check(await p.evaluate(() => Gmail.state) === 'ok' && await p.locator('.gc-aviso').count() === 0, 'um toque resolve');

  console.log('\n[6] Só o marcador; dias que passam; desligar');
  await cfg(p); g.calls = []; await p.selectOption('#gm-fonte', 'marcador'); await W(p, 500); check(g.calls.some(c => decodeURIComponent(c).includes('label:FlowFire newer_than:30d')) && (await pend(p)).join() === '40% OFF,Fotos', 'só o que tem o marcador FlowFire, e aí todos aparecem: ' + (await pend(p)).join());
  await cfg(p); await p.selectOption('#gm-fonte', 'entrada'); await W(p, 500);
  g.msgs.push(M('m15', 'Loja <a@l.exemplo>', 'Pedido enviado', 'Previsão de entrega: 12/11.'), M('m16', 'Tel <a@t.exemplo>', 'Boleto', 'Vencimento 12/11.')); await ler(p); check((await pend(p)).filter(x => /Loja|Tel/.test(x)).length === 2, 'entrega e boleto de amanhã');
  await p.clock.setFixedTime(new Date(Date.parse(AGORA) + 2 * DIA)); check((await pend(p)).filter(x => /Loja|Tel/.test(x)).join() === 'Pagar boleto: Tel', 'passou o dia: a entrega sai, a conta continua');
  await cfg(p); await p.tap('[data-act=gmDesligar]'); await W(p); check(/apaga daqui/.test(await txt(p, J)) && /continua no app/.test(await txt(p, J)), 'desligar explica o que some e o que fica'); await p.screenshot({ path: OUT + '/gmail-6-desligar.png' });
  const ev = await n(p); await p.tap(`${J} [data-yes]`); await W(p);
  check(await p.evaluate(() => !Object.keys(localStorage).some(k => /^ff-gmail/.test(k)) && !Object.keys(sessionStorage).some(k => /gmail/.test(k)) && !/Tel <|Vencimento 12/.test(JSON.stringify(localStorage))) && await n(p) === ev && ev > 0, 'apaga o que leu deste aparelho; o aprovado fica');
  g.calls = []; await p.evaluate(() => Gmail.auto(true)); await W(p); check(!g.calls.length, 'desligado não lê mais'); await p.tap('[data-act=gmLigar]'); await W(p, 800); check(!(await pend(p)).join().includes('Luz Clara') && !(await pend(p)).join().includes('Fotos do poste'), 'ligou de novo: aprovados e descartados não voltam');

  console.log('\n[7] Dois aparelhos da mesma conta');
  const A = await F.device(b, EU), B = await F.device(b, EU), itens = l => l.map(i => ({ ...i, em: Date.now() }));
  for (const d of [A, B]) { await d.evaluate(() => Fire.connect()); await d.waitForTimeout(900); await d.evaluate(() => { Gmail.setInfo({ on: true, vez: 'v' }); Gmail.sync = async () => {}; const k = U.addDays(U.today(), 9); for (const [t, n] of [['a', 'Um'], ['b', 'Dois']]) Gmail.entrar({ tipo: 'tarefa', especie: 'prazo', titulo: n, data: k, hora: '', duracao: 0, observacao: '', pergunta: '', trecho: n, mail: { id: t, thread: t, em: Date.now(), de: { nome: 'X', end: 'x@x' }, assunto: n, texto: n } }); }); }
  await A.evaluate(() => { const [i, j] = Gmail.pendentes(); Actions.pcAprovar({ id: 'gmail', it: i.id }); Actions.pcFora({ id: 'gmail', it: j.id }); }); await A.evaluate(() => Fire.push && Fire.push()); await B.waitForTimeout(3500);
  check((await pend(B)).length === 0 && await B.evaluate(() => S.tasks.filter(x => x.title === 'Um').length) === 1, 'aprovado e descartado num, resolvido no outro, sem repetir');

  console.log('\n[8] Site de teste: caixa inventada, sem conta');
  g.calls = []; const s = await pagina('http://localhost:8765/dist/gestao-rotina-teste.html', { tema: 'claro' }); await cfg(s); await s.tap('[data-act=gmSimLigar]'); await W(s, 900);
  const l = await pend(s); check(l.join('|') === 'Pagar fatura: Luz Clara Energia|Relatório da vistoria|Receber entrega: Loja Ferramenta Boa|Consulta agendada|Alinhamento da obra|Confirmar: Orçamento das câmeras', 'doze e-mails inventados, seis propostas: ' + l.join(' | '));
  await s.screenshot({ path: OUT + '/gmail-7-simular.png', fullPage: true }); await cabe(s, 'Simular'); await hoje(s); await s.tap('.cx-linha'); await W(s); await s.screenshot({ path: OUT + '/gmail-8-sim-revisao.png' }); check(await s.locator(`${J} a[href*="mail.google"]`).count() === 0, 'e-mail inventado não leva ao Gmail');
  await no(s, 'Luz Clara').locator('[data-act=pcAprovar]').tap(); await W(s); await no(s, 'vistoria').locator('[data-act=pcFora]').tap(); await W(s); await s.keyboard.press('Escape'); await cfg(s);
  await s.tap('[data-act=gmSimMais]'); await W(s, 500); check((await pend(s)).length === 4, 'segundo aviso da mesma fatura: não repete'); await s.tap('[data-act=gmSimMais]'); await W(s, 500); check((await pend(s)).length === 5, 'a conversa mudou de dia: propõe de novo');
  await s.tap('[data-act=gmSimNet]'); await W(s, 500); check((await txt(s, '#gm-st')).includes('Sem internet'), 'cortar a internet'); await s.tap('[data-act=gmSimMais]'); await W(s, 500); check((await pend(s)).length === 5, 'sem ela, nada novo chega'); await s.tap('[data-act=gmSimNet]'); await W(s, 500); check((await pend(s)).length === 6 && await s.locator('[data-act=gmSimMais]').count() === 0, 'voltou: chega o que faltava');
  await s.tap('[data-act=gmSimVence]'); await W(s); check((await txt(s, '#gm-st')).includes('pede um toque'), 'autorização vencida'); await s.tap('[data-act=gmSync]'); await W(s, 500); check(await s.evaluate(() => Gmail.state) === 'ok', 'um toque resolve'); check(!g.calls.length, 'a simulação não fala com o Google');
  check(!errs.length && !A.errs.concat(B.errs).length, 'sem erros ' + errs.concat(A.errs, B.errs)); await b.close();
})().catch(e => { console.error(e.message.startsWith('FALHOU') ? e.message : 'ERRO ' + e.stack); process.exit(1); });
