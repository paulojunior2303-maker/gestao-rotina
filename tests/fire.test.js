// Conta FlowFire (Firebase): sincronização entre dois "aparelhos" com uma nuvem simulada (sem internet).
const { chromium } = require('playwright');
const useRoutine12 = require('./rotina-exemplo');
const F = require('./fake-fire');
let pass = 0, fail = 0;
const check = (c, m) => { if (c) { pass++; console.log('  ok -', m); } else { fail++; console.log('  XX -', m); } };
(async () => {
  const b = await chromium.launch();
  const VICTOR = { uid: 'u1', email: 'victor@teste.com', name: 'Victor' };
  const device = name => F.device(b, VICTOR), nuvem = F.nuvem, pages = F.pages;
  const W = (p, ms = 300) => p.waitForTimeout(ms);
  const titles = p => p.evaluate(() => S.tasks.map(t => t.title).sort().join('|'));

  console.log('\n[1] Primeiro aparelho: entra e envia os dados');
  const A = await device('A');
  await useRoutine12(A);
  await A.evaluate(() => { S.tasks.push({ id: 'a1', title: 'Tarefa do celular', status: 'pendente', priority: 'media', category: 'equipe', createdAt: new Date().toISOString() }); commit(); App.ui.cfgOpen = { dados: true }; location.hash = '#config'; App.render(); });
  await W(A);
  check(await A.locator('#cfg-conta [data-act=fireEntrar]').count() === 1, 'Configurações → Conta FlowFire com "Entrar com Google"');
  await A.click('[data-act=fireEntrar]'); await W(A, 800);
  check(nuvem.u1 && nuvem.u1.core && nuvem.u1.tasks && JSON.parse(nuvem.u1.tasks.v).items.some(t => t.title === 'Tarefa do celular'), 'nuvem vazia: os dados deste aparelho sobem (core, tarefas…)');
  check((await A.textContent('#fire-status')).includes('victor@teste.com') && (await A.textContent('#storage-status')).includes('Salvo no aparelho e na sua conta'), 'mostra a conta conectada e o status no menu');
  const rt = await A.evaluate(() => { const j = Fire.join(Fire.parse(Fire.split(S))); return ['tasks', 'routine', 'settings', 'days', 'missoes', 'events', 'feedbacks'].every(k => JSON.stringify(j[k]) === JSON.stringify(S[k])); });
  check(rt, 'dividir e juntar os documentos preserva os dados');

  console.log('\n[2] Segundo aparelho (vazio): entra e recebe tudo');
  const B = await device('B');
  await B.evaluate(() => { App.ui.cfgOpen = { dados: true }; location.hash = '#config'; App.render(); }); await W(B);
  await B.click('[data-act=fireEntrar]'); await W(B, 800);
  check(await titles(B) === 'Tarefa do celular' && await B.evaluate(() => S.routine.length) === 12, 'aparelho novo recebe as tarefas e a rotina da nuvem');

  console.log('\n[3] Ao vivo: o que muda num aparelho aparece no outro');
  await A.evaluate(() => { S.tasks.push({ id: 'a2', title: 'Cobrar relatório', status: 'pendente', priority: 'alta', category: 'equipe', createdAt: new Date().toISOString() }); commit(); });
  await W(A, 1800);
  check((await titles(B)).includes('Cobrar relatório'), 'tarefa criada no aparelho A aparece no B sozinha');
  await B.evaluate(() => { const t = S.tasks.find(x => x.id === 'a2'); Tasks.setStatus(t, 'concluida'); commit(); });
  await W(B, 1800);
  check(await A.evaluate(() => S.tasks.find(x => x.id === 'a2').status) === 'concluida', 'concluir no B reflete no A');
  await B.evaluate(() => { location.hash = '#tarefas'; }); await W(B);
  check(await A.evaluate(() => Store.load ? JSON.parse(localStorage.getItem(STORAGE_KEY)).tasks.length : 0) === 2, 'o que chega da nuvem também fica salvo no aparelho (funciona sem internet)');

  console.log('\n[4] Aparelho com dados diferentes: pergunta, e o padrão é juntar');
  const C = await device('C');
  await C.evaluate(() => { S.tasks.push({ id: 'c1', title: 'Tarefa só do computador', status: 'pendente', priority: 'media', category: 'equipe', createdAt: new Date().toISOString() }); commit(); App.ui.cfgOpen = { dados: true }; location.hash = '#config'; App.render(); });
  await W(C);
  await C.click('[data-act=fireEntrar]'); await W(C, 800);
  check(await C.locator('.modal-wrap.open .btn.primary[data-juntar]').count() === 1, 'mostra "Juntar os dados", com juntar em destaque');
  await C.screenshot({ path: require('path').join(__dirname, 'output/conta-juntar.png') });
  await C.click('.modal-wrap.open [data-nuvem]'); await W(C, 800);
  check(await titles(C) === 'Cobrar relatório|Tarefa do celular', '"Usar a da nuvem" troca os dados deste aparelho pelos da conta');

  check((await C.evaluate(async () => (await Copias.ler((await Copias.listar()).find(x => x.motivo === 'juntar').id)).tasks[0].title)) === 'Tarefa só do computador', 'a versão que saiu fica nas cópias de segurança');
  const E = await device('E');
  await E.evaluate(t => { S.tasks.push(t); S.settings.technicians.push({ id: 'p9', name: 'Pessoa do E' }); S.settings.workStart = '05:00'; commit(); App.ui.cfgOpen = { dados: true }; location.hash = '#config'; App.render(); }, { id: 'e1', title: 'Tarefa do E', status: 'pendente', priority: 'media', category: 'equipe', createdAt: new Date().toISOString() });
  await W(E); await E.click('[data-act=fireEntrar]'); await W(E, 800);
  await E.click('.modal-wrap.open [data-juntar]'); await W(E, 1000);
  check(await titles(E) === 'Cobrar relatório|Tarefa do E|Tarefa do celular' && nuvem.u1.tasks.v.includes('Tarefa do E'), '"Juntar os dois" fica com as tarefas dos dois lados e sobe o resultado');
  check(await E.evaluate(() => S.routine.length === 12 && S.settings.workStart === '08:00' && S.settings.technicians.some(t => t.name === 'Pessoa do E')), 'rotina e configurações são as da nuvem; as pessoas da equipe se somam');
  await E.evaluate(() => { S.tasks = S.tasks.filter(t => t.id !== 'e1'); commit(); }); await W(E, 1800);
  check(await titles(A) === 'Cobrar relatório|Tarefa do celular', 'apagar depois de juntar vale nos outros aparelhos');

  console.log('\n[5] Sair e reabrir');
  await C.reload(); await W(C, 1200);
  check(await C.evaluate(() => Fire.connected()) && (await C.evaluate(() => S.tasks.length)) === 2, 'ao reabrir, continua conectado e sincronizado');
  await C.evaluate(() => { App.ui.cfgOpen = { dados: true }; location.hash = '#config'; App.render(); }); await W(C);
  await C.click('[data-act=fireSair]'); await C.click('.modal-wrap.open [data-yes]'); await W(C, 500);
  check(!(await C.evaluate(() => Fire.connected())) && (await C.evaluate(() => S.tasks.length)) === 2, 'sair mantém os dados no aparelho');
  check(await C.locator('#cfg-conta [data-act=fireEntrar]').count() === 1, 'volta a mostrar "Entrar com Google"');

  console.log('\n[6] Abrir o app depois de usar outro aparelho: junta sozinho, sem perguntar');
  const mk = (id, title) => ({ id, title, status: 'pendente', priority: 'media', category: 'equipe', createdAt: new Date().toISOString() });
  await B.evaluate(() => Fire.detach());   // B "fechado"
  await A.evaluate(t => { S.tasks.push(t); commit(); }, mk('a8', 'Feita no A com o B fechado')); await W(A, 1800);
  await B.reload(); await W(B, 1500);
  check(await B.locator('.modal-wrap.open').count() === 0 && (await titles(B)).includes('Feita no A com o B fechado'), 'só a nuvem mudou: o aparelho recebe sem perguntar "qual versão manter"');
  await B.evaluate(() => Fire.detach());
  await B.evaluate(t => { S.tasks.push(t); commit(); }, mk('b9', 'Feita no B sem internet'));
  await A.evaluate(t => { S.tasks.push(t); S.tasks.find(x => x.id === 'a8').status = 'concluida'; commit(); }, mk('a9', 'Feita no A enquanto isso')); await W(A, 1800);
  await B.reload(); await W(B, 2000);
  const tb = await titles(B);
  check(await B.locator('.modal-wrap.open').count() === 0 && tb.includes('Feita no B sem internet') && tb.includes('Feita no A enquanto isso'), 'mudou nos dois: junta as tarefas dos dois aparelhos, nada some');
  await W(A, 800);
  const ta = await titles(A);
  check(ta.includes('Feita no B sem internet') && ta === tb, 'o outro aparelho recebe a versão juntada');
  check(JSON.parse(nuvem.u1.tasks.v).items.length === (await B.evaluate(() => S.tasks.length)), 'a nuvem fica igual aos aparelhos');
  const md = await B.evaluate(() => [Fire.mergeDoc('tasks', JSON.stringify({ items: [{ id: '1', t: 'aqui' }, { id: '2' }] }), JSON.stringify({ items: [{ id: '1', t: 'nuvem' }, { id: '3' }] }), 'r'), Fire.mergeDoc('days-2026-11', JSON.stringify({ days: { '2026-11-01': [1] } }), JSON.stringify({ days: { '2026-11-02': [2] } }), 'l')]);
  check(JSON.parse(md[0]).items.map(x => x.id + (x.t || '')).join() === '1nuvem,3,2' && Object.keys(JSON.parse(md[1]).days).length === 2, 'junção item por item: no empate vale o lado mais novo; dias diferentes ficam os dois');

  console.log('\n[7] Apagado num aparelho não volta');
  await B.evaluate(() => Fire.detach());
  await B.evaluate(() => { S.tasks = S.tasks.filter(x => x.id !== 'a9'); commit(); });   // B apaga sem internet
  await A.evaluate(t => { S.tasks.push(t); commit(); }, mk('a10', 'Outra do A')); await W(A, 1800);   // A mexe na mesma lista
  await B.reload(); await W(B, 2000);
  const t7 = await titles(B);
  check(!t7.includes('Feita no A enquanto isso') && t7.includes('Outra do A'), 'tarefa apagada no B não volta, e a nova do A chega');
  await W(A, 800);
  check(!(await titles(A)).includes('Feita no A enquanto isso'), 'o outro aparelho também apaga');

  console.log('\n[8] Internet ruim não apaga nem perde nada');
  const n8 = await A.evaluate(() => S.tasks.length);
  await A.evaluate(() => __ffLista({})); await W(A);
  check(await A.evaluate(() => S.tasks.length) === n8 && await A.evaluate(() => S.routine.length) === 12, 'lista vazia vinda da nuvem não apaga os dados do aparelho');
  await A.evaluate(t => { window.__ffRecusa = true; S.tasks.push(t); commit(); }, mk('r1', 'Recusada pela nuvem')); await W(A, 1800);
  check(await A.evaluate(() => Fire.state === 'error' && Fire.pendente && Fire.last.tasks !== Fire.split(S).tasks), 'envio recusado: o app sabe que a tarefa ainda não subiu');
  check((await A.textContent('#sync-st')).trim() !== 'Salvo' && await A.locator('#sync-st').isVisible(), 'e o topo avisa, sem dizer "Salvo"');
  await A.reload(); await W(A, 2000);
  check((await titles(A)).includes('Recusada pela nuvem') && nuvem.u1.tasks.v.includes('Recusada pela nuvem'), 'fechou e abriu depois da falha: a tarefa continua no aparelho e sobe');
  await A.evaluate(t => { window.__ffCai = true; S.tasks.push(t); commit(); }, mk('r2', 'Feita sem internet')); await W(A, 1600);
  await A.evaluate(t => { S.tasks.push(t); commit(); }, mk('r3', 'Outra sem internet')); await W(A, 1600);
  check(!nuvem.u1.tasks.v.includes('Outra sem internet') && await A.evaluate(() => Fire.pendente), 'sem internet: fica no aparelho, esperando');
  const selo = () => A.textContent('#sync-st');
  check((await selo()).includes('Sincronizando'), 'topo: "Sincronizando…" enquanto não sobe');
  await A.context().setOffline(true); await W(A);
  check((await selo()).includes('Sem conexão') && (await selo()).includes('salvo no aparelho'), 'topo: "Sem conexão, salvo no aparelho"');
  await A.evaluate(() => { location.hash = '#dashboard'; }); await W(A);
  check(await A.evaluate(() => { const t = document.querySelector('.topbar'); return t.scrollWidth <= t.clientWidth && document.documentElement.scrollWidth <= 390 && document.querySelector('.topbar h1').getBoundingClientRect().right <= document.getElementById('sync-st').getBoundingClientRect().left; }), 'o aviso cabe no topo da tela Hoje, no celular');
  await A.screenshot({ path: require('path').join(__dirname, 'output/status-sem-conexao.png') });
  await A.context().setOffline(false);
  await A.evaluate(() => { window.__ffCai = false; }); await W(A, 3000);
  check(nuvem.u1.tasks.v.includes('Feita sem internet') && nuvem.u1.tasks.v.includes('Outra sem internet') && !(await A.evaluate(() => Fire.pendente)), 'a internet voltou: as duas sobem sozinhas');
  await W(B, 500); check((await titles(B)).includes('Outra sem internet'), 'e chegam no outro aparelho');
  const guarda = nuvem.u1.tasks.v; nuvem.u1.tasks.v = '{quebrado';
  const n9 = await A.evaluate(() => S.tasks.length);
  await A.reload(); await W(A, 1500);
  check(await A.evaluate(() => S.tasks.length) === n9 && await A.evaluate(() => Fire.state) === 'error', 'documento ilegível na nuvem: o app avisa e não mexe nos dados do aparelho');
  nuvem.u1.tasks.v = guarda; await A.evaluate(() => Fire.retomar()); await W(A, 1200);
  check(await A.evaluate(() => Fire.state) === 'on', 'com a nuvem normal de novo, volta a sincronizar');
  check((await selo()).trim() === 'Salvo', 'topo: "Salvo" quando está tudo na nuvem');

  const errs = pages.flatMap(p => p.errs);
  check(!errs.length, 'nenhum erro de JavaScript' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(`\nRESULTADO: ${pass} ok, ${fail} falhas`);
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('ERRO NO TESTE:', e.message); process.exit(1); });
