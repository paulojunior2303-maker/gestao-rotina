const OUT = require('path').join(__dirname, 'output'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const useRoutine12 = require('./rotina-exemplo');
const assert = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage(); await p.clock.install({ time: new Date('2026-11-11T10:02:00-03:00') });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const B = 'http://localhost:8765/';
  const go = async r => { await p.goto(B + '#/' + r); await p.waitForTimeout(150); };
  const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('gestao-rotina-wibicam:v1') || 'null'));
  const submit = async () => { await p.click('.modal-wrap.open [data-submit]'); await p.waitForTimeout(250); };
  const fill = async (name, v) => p.fill(`.modal-wrap.open [name="${name}"]`, v);
  // Botão flutuante "+": abre a lista e escolhe o item (no Início e na Agenda)
  const fab = async label => { await p.click('#fab'); await p.waitForTimeout(250); if (label) { await p.click(`.sheet-item:has-text("${label}")`); await p.waitForTimeout(250); } };
  const today = await p.evaluate(() => { const d = new Date(); return d.toISOString().slice(0,10); });
  await p.goto(B);
  await p.waitForTimeout(500); if (await p.locator('.tour-wrap').count()) { await p.locator('[data-tour=skip]').click(); await p.waitForTimeout(300); }

  // ---- Agenda (intervalo em horário fixo)
  assert(!(await p.locator('#bottom-nav').isVisible()), 'no computador a barra de baixo fica escondida (menu lateral fixo)');
  await go('config');
  assert(await p.locator('#cfg-rotina tbody tr').count() === 1 && (await p.textContent('#cfg-rotina')).includes('(exemplo)'), 'instalação nova: rotina com uma atividade de exemplo só');
  await p.click('#cfg-rotina [data-act=cfgAbre]');
  await p.click('[data-act=rtClear]'); await p.waitForTimeout(200); await p.click('.modal-wrap.open [data-yes]'); await p.waitForTimeout(250);
  assert((await state()).routine.length === 0 && await p.locator('#cfg-rotina .rt-empty').count() === 1, '"Limpar rotina" deixa em branco');
  await p.click('.toast .link'); await p.waitForTimeout(250);
  assert((await state()).routine.length === 1, '"Desfazer" devolve a rotina apagada');
  await p.click('[data-act=rtClear]'); await p.waitForTimeout(200); await p.click('.modal-wrap.open [data-cancel], .modal-wrap.open [data-no]'); await p.waitForTimeout(250);
  assert((await state()).routine.length === 1, 'cancelar a confirmação não apaga nada');
  await useRoutine12(p);
  await p.evaluate(() => { S.settings.breakMode = 'fixo'; commit(); });
  await go('agenda');
  assert(await p.locator('.in-topo').count() === 1 && await p.locator('.timeline').count() === 1 && await p.evaluate(() => location.hash) === '#dashboard', 'endereço antigo #agenda abre a linha do tempo em Hoje');
  assert(await p.locator('#fab').isVisible(), 'botão flutuante + visível em Hoje');
  assert(await p.locator('.hj-ev.t-rotina').count() === 11, 'Horários traz as 11 atividades da rotina (fora o intervalo)');
  await p.locator('.hj-ev.t-rotina').first().locator('[data-s=concluida]').click(); await p.waitForTimeout(150);
  let s = await state(); const tk = Object.keys(s.days)[0];
  assert(s.days[tk].find(b => b.title.startsWith('Abertura')).status === 'concluida', 'concluir bloco persiste no LocalStorage');
  // editar Acompanhamento operacional 09:00-10:30 -> 09:00-11:00 com deslocamento
  await p.locator('.hj-ev .tk-body', { hasText: 'Acompanhamento operacional' }).click(); await p.waitForTimeout(200);
  await fill('end', '11:00'); await submit();
  s = await state(); const day = s.days[tk]; const f = t => day.find(b => b.title === t);
  assert(f('Atividades administrativas').start === '11:00' && f('Atividades administrativas').end === '12:00', 'atividade seguinte deslocada para 11:00–12:00');
  assert(f('Intervalo').start === '12:00' && f('Intervalo').end === '13:00', 'intervalo permanece fixo');
  assert(f('Resolução de pendências').start === '13:00', 'bloco que cairia no intervalo pula para 13:00');
  assert(f('Gestão de projetos').start === '13:30', 'blocos da tarde deslocados em sequência');
  assert(f('Fechamento do expediente').end === '18:30', 'último bloco ultrapassa a saída (alerta esperado)');
  // mover último para próximo dia útil
  await p.locator('.hj-ev', { hasText: 'Fechamento do expediente' }).locator('[data-act=agMore]').click(); await p.waitForTimeout(200);
  await p.click('.sheet-item:has-text("Mover para o próximo dia útil")'); await p.waitForTimeout(200);
  s = await state();
  assert(!s.days[tk].find(b => b.title === 'Fechamento do expediente'), 'bloco removido do dia atual');
  assert(Object.values(s.days).some(d => d.some(b => b.title === 'Fechamento do expediente' && b.notes.includes('Remanejada'))), 'bloco movido para o próximo dia útil com nota');
  // nova atividade da rotina (formulário completo; o + agora cria tarefa)
  await p.evaluate(() => Actions.agNew()); await p.waitForTimeout(250);
  await fill('title', 'Visita técnica cliente X'); await fill('start', '07:00'); await fill('end', '07:30');
  await p.selectOption('.modal-wrap.open [name=category]', 'campo'); await submit();
  assert(await p.locator('.hj-ev', { hasText: 'Visita técnica cliente X' }).count() === 1, 'nova atividade criada');
  // validação horário inválido
  await p.evaluate(() => Actions.agNew()); await p.waitForTimeout(250);
  await fill('title', 'x'); await fill('start', '10:00'); await fill('end', '09:00'); await submit();
  assert(await p.locator('.modal-wrap.open .form-error:not([hidden])').count() === 1, 'validação de horário fim < início');
  await p.click('.modal-wrap.open [data-cancel]'); await p.waitForTimeout(200);

  // ---- Intervalo flexível (padrão): marcado na hora e empurra o resto do dia
  await p.evaluate(() => { S.settings.breakMode = 'flexivel'; commit(); });
  await go('agenda');
  const nextDay = await p.evaluate(() => { let k = U.addDays(U.today(), 7); while (!D.isWorkday(k)) k = U.addDays(k, 1); Agenda.abrir(k); return k; }); await p.waitForTimeout(200);
  assert(await p.locator('.blk').count() === 11 && await p.locator('.blk-break').count() === 0, 'intervalo flexível: dia começa sem o bloco de intervalo');
  await p.click('.ag-btns [data-act=agBreak]'); await p.waitForTimeout(250);
  await fill('start', '11:30'); await p.selectOption('.modal-wrap.open [name=dur]', '60'); await submit();
  s = await state(); const dfx = s.days[nextDay]; const g = t => dfx.find(b => b.title === t);
  assert(g('Intervalo').start === '11:30' && g('Intervalo').end === '12:30' && g('Intervalo').category === 'intervalo', '"Fazer intervalo" marca o almoço no horário escolhido');
  assert(g('Resolução de pendências').start === '12:30', 'atividade que caía no almoço vai para depois dele');
  assert(await p.locator('[data-act=agBreak]').count() === 0, '"Intervalo" some do topo da Agenda depois de marcar o intervalo do dia');
  await go('config');
  assert(await p.inputValue('#cfg-break') === 'flexivel', 'Configurações → Jornada: intervalo flexível, fixo ou sem intervalo');

  // ---- Imprevisto com encaixe
  await go('imprevistos');
  await p.evaluate(() => Actions.occNew()); await p.waitForTimeout(400);
  await fill('title', 'NVR sem gravação no cliente Y'); await fill('responsible', 'João');
  await p.check('.modal-wrap.open [name=schedule]'); await submit(); await p.waitForTimeout(300);
  assert(await p.locator('.modal-wrap.open h2', { hasText: 'Encaixar imprevisto' }).count() === 1, 'diálogo de encaixe aberto');
  await fill('start', '15:00'); await fill('duration', '30'); await submit();
  s = await state();
  const occ = s.occurrences[0];
  assert(occ.scheduled && occ.scheduled.date, 'imprevisto vinculado à agenda');
  const ob = s.days[occ.scheduled.date].find(x => x.id === occ.scheduled.blockId);
  assert(ob && ob.start === '15:00' && ob.end === '15:30', 'bloco do imprevisto criado 15:00–15:30');
  await p.click('[data-act=occFilter][data-v=abertas]'); await p.click('[data-act=occStatus][data-s=concluida]'); await p.waitForTimeout(200);
  s = await state();
  assert(s.days[occ.scheduled.date].find(x => x.id === occ.scheduled.blockId).status === 'concluida', 'resolver imprevisto conclui o bloco da agenda');

  // ---- Tarefas
  await go('tarefas'); await p.click('.in-tab[data-v=lista]'); await p.waitForTimeout(150);
  await p.evaluate(() => Tasks.form(null)); await p.waitForTimeout(200);
  await fill('title', 'Cobrar relatório do técnico'); await fill('dueDate', '2026-11-05'); await fill('dueTime', '09:00');
  await p.selectOption('.modal-wrap.open [name=priority]', 'alta'); await submit();
  assert(await p.locator('.task').count() === 0, 'tarefa vencida não fica em Tarefas');
  await go('dashboard');
  assert(await p.locator('.hj-atr .dl-late').count() === 1, 'tarefa vencida exibe alerta Atrasada em Hoje, na faixa vermelha');
  await p.evaluate(() => { S.tasks.find(x => x.title === 'Cobrar relatório do técnico').dueDate = '2026-11-25'; commit(); }); await go('tarefas');
  await p.evaluate(() => Tasks.form(null)); await p.waitForTimeout(200);
  await fill('title', 'Atualizar planilha de materiais'); await fill('dueDate', '2026-12-20'); await fill('dueTime', '10:00'); await submit();
  await p.click('[data-act=tkFiltros]'); await p.waitForTimeout(150);   // no computador também ficam atrás do botão
  await p.selectOption('select[data-k=priority]', 'alta'); await p.click('[data-ver]'); await p.waitForTimeout(400);
  assert(await p.locator('.task').count() === 1, 'filtro por prioridade');
  await p.click('[data-act=tkClear]'); await p.waitForTimeout(150);
  await p.fill('[data-input=tkSearch]', 'planilha'); await p.waitForTimeout(500);
  assert(await p.locator('.task').count() === 1 && await p.evaluate(() => document.activeElement.dataset.input) === 'tkSearch', 'busca filtra e mantém o foco');
  await p.fill('[data-input=tkSearch]', ''); await p.waitForTimeout(500);
  // Fase 3 (issue #2): antes daqui verificava que a tarefa parada não tinha botão de concluir ("Comece a tarefa")
  await p.locator('.task', { hasText: 'Cobrar relatório' }).locator('[data-act=tkSet][data-s=concluida]').click(); await p.waitForTimeout(200);
  assert((await state()).tasks.find(t => t.title === 'Cobrar relatório do técnico').status === 'concluida', 'um clique no círculo conclui uma tarefa que nunca foi começada');
  await p.locator('.toast', { hasText: 'Tarefa concluída' }).last().locator('.link').click(); await p.waitForTimeout(200);
  assert((await state()).tasks.find(t => t.title === 'Cobrar relatório do técnico').status === 'pendente', '"Desfazer" volta como estava: sem começar');
  await p.locator('.task', { hasText: 'Cobrar relatório' }).locator('.tk-mais').click(); await p.waitForTimeout(300); await p.locator('.sheet-item', { hasText: 'Começar' }).click(); await p.waitForTimeout(200);
  assert((await state()).tasks.find(t => t.title === 'Cobrar relatório do técnico').status === 'andamento', '▶ continua existindo para quem quer começar');
  await go('dashboard'); await p.locator('.task', { hasText: 'Cobrar relatório' }).locator('[data-act=tkSet][data-s=concluida]').click(); await p.waitForTimeout(200); await go('tarefas');
  s = await state();
  assert(s.tasks.find(t => t.title === 'Cobrar relatório do técnico').status === 'concluida' && s.tasks.find(t => t.title === 'Cobrar relatório do técnico').completedAt, 'concluir tarefa registra data de conclusão');
  await p.click('[data-act=tkStatusF][data-v=concluida]'); await p.waitForTimeout(150);
  assert(await p.locator('.task').count() === 0 && (await p.textContent('.tk-conta')).includes('1 concluída hoje'), 'a concluída hoje fica em Hoje');
  await p.evaluate(() => { S.tasks.find(x => x.status === 'concluida').completedAt = '2026-11-10T12:00:00Z'; commit(); }); await p.waitForTimeout(150);
  assert(await p.locator('.task').count() === 1, 'filtro por status concluída (dias anteriores)');
  await p.locator('.task').first().locator('[data-act=tkMore]').click(); await p.waitForTimeout(250); await p.click('.sheet-item.danger:has-text("Excluir")'); await p.waitForTimeout(200);
  await p.click('.modal-wrap.open [data-yes]'); await p.waitForTimeout(200);
  assert((await state()).tasks.length === 1, 'excluir tarefa');

  // ---- Endereços antigos e calendário (Tarefas → Mês)
  for (const h of ['semanal', 'mensal']) { await go(h); assert(await p.locator('.timeline').count() === 1 && await p.evaluate(() => location.hash) === '#dashboard', `endereço antigo #${h} abre a linha do tempo em Hoje`); }
  await go('jornada');
  assert(await p.locator('.in-topo').count() === 1, 'telas retiradas (Jornada etc.) voltam para a tela inicial');
  await go('tarefas'); await p.click('.in-tab[data-v=mes]');
  await p.evaluate(() => Events.form(null, U.today())); await p.waitForTimeout(250);   // compromisso: o + agora só cria tarefa/imprevisto
  await fill('title', 'Reunião com fornecedor'); await fill('date', '2026-11-20'); await fill('time', '10:00'); await submit();
  assert(await p.locator('.cal-home .calx-d[data-k="2026-11-20"] .calx-dots i.t-evento').count() === 1, 'compromisso aparece no calendário');
  await p.click('.cal-home .calx-d[data-k="2026-11-20"]'); await p.waitForTimeout(200);
  assert(await p.locator('.calx-day .calx-it', { hasText: 'Reunião com fornecedor' }).count() === 1, 'tocar no dia mostra a lista do dia ao lado');
  assert(await p.locator('.cal-home .calx-grid .calx-d').count() >= 28, 'calendário do mês inteiro');
  await p.click('.cal-home [data-act=calNav][data-n="1"]'); await p.waitForTimeout(200);
  assert(await p.locator('.cal-home [data-act=calToday]').count() === 1, 'fora do mês atual aparece "Hoje"');
  await p.click('.cal-home [data-act=calToday]'); await p.waitForTimeout(200);
  assert(await p.locator('.cal-home .calx-d.today.sel').count() === 1, '"Hoje" volta e seleciona o dia atual');
  await p.click('.in-tab[data-v=lista]');

  // ---- Migração do visual v2: modelo antigo sai, itens do usuário ficam
  const mig = await p.evaluate(() => {
    const old = JSON.parse(JSON.stringify(S)); delete old.meta.v2; old.settings.theme = 'claro';
    old.weekly.focus = [{ day: 1, title: 'Planejamento', items: [{ id: 'x1', text: 'Distribuir atividades' }, { id: 'x2', text: 'Meu item' }] }, { day: 2, title: 'Operação', items: [{ id: 'x3', text: 'Acompanhar instalações' }] }];
    old.monthly.cycles[0] = { n: 1, title: 'Diagnóstico', items: [{ id: 'y1', text: 'Análise de produtividade' }] };
    old.settings.categories.find(c => c.id === 'operacional').color = '#0284c7';
    const m = Store.migrate(old);
    return { focus: m.weekly.focus, c1: m.monthly.cycles[0], theme: m.settings.theme, op: m.settings.categories.find(c => c.id === 'operacional').color, v2: m.meta.v2 };
  });
  assert(mig.focus.length === 1 && mig.focus[0].items.length === 1 && mig.focus[0].items[0].text === 'Meu item' && mig.focus[0].title === '', 'migração: remove o modelo antigo e mantém o item criado pelo usuário');
  assert(mig.c1.title === '' && mig.c1.items.length === 0, 'migração: ciclo mensal padrão fica em branco');
  assert(mig.theme === 'escuro' && mig.op === '#7b3fe4' && mig.v2, 'migração: tema escuro e nova paleta de cores');

  // ---- App genérico (para qualquer equipe): nome da empresa opcional; quem já usava mantém o seu
  assert((await p.textContent('#brand-sub')).trim() === 'Calma Pae!' && !(await p.content()).includes('Wi-bicam'), 'instalação nova sem marca de empresa');
  const v4 = await p.evaluate(() => { const old = JSON.parse(JSON.stringify(S)); delete old.meta.v4; delete old.meta.v5; old.settings.empresa = 'Wi-bicam, CFTV IP'; old.settings.metricNames = {}; const m = Store.migrate(old); return [m.settings.empresa, m.settings.metricNames.pontosCamera]; });
  assert(v4[0] === '' && v4[1] === 'Pontos de câmera instalados', 'migração: tira "Wi-bicam, CFTV IP" de quem já usava e mantém os nomes dos indicadores');
  await go('config');
  await p.click('#cfg-geral [data-act=cfgAbre]'); await p.fill('[data-change=cfgEmpresa]', 'Equipe Alfa'); await p.press('[data-change=cfgEmpresa]', 'Tab'); await p.waitForTimeout(200);
  assert((await p.textContent('#brand-sub')).trim() === 'Equipe Alfa', 'nome da empresa aparece no menu');

  // ---- Configurações
  await go('config');
  await p.click('#cfg-ia [data-act=cfgAbre]'); await p.fill('#ia-agent', 'texto sem salvar');
  for (const id of ['jornada', 'tecnicos', 'categorias']) await p.click(`#cfg-${id} [data-act=cfgAbre]`);
  assert(await p.inputValue('#ia-agent') === 'texto sem salvar', 'abrir outro ajuste não apaga o que estava sendo digitado');
  await p.fill('form[data-submit=cfgJornada] [name=workEnd]', '17:30'); await p.click('form[data-submit=cfgJornada] button'); await p.waitForTimeout(150);
  assert((await state()).settings.workEnd === '17:30', 'jornada editável');
  await p.fill('form[data-submit=tecAdd] input', 'Carlos'); await p.click('form[data-submit=tecAdd] button'); await p.waitForTimeout(150);
  await p.fill('form[data-submit=catAdd] [name=name]', 'Treinamentos'); await p.click('form[data-submit=catAdd] button'); await p.waitForTimeout(150);
  s = await state(); assert(s.settings.technicians.some(t => t.name === 'Carlos') && s.settings.categories.some(c => c.name === 'Treinamentos'), 'técnico e categoria cadastrados');
  await p.click('[data-act=rtNew]'); await p.waitForTimeout(200);
  await fill('title', 'Reunião mensal de resultados'); await fill('start', '16:00'); await fill('end', '17:00');
  await p.selectOption('.modal-wrap.open [name=freq]', 'mensal'); await p.waitForTimeout(100);
  assert(await p.locator('.modal-wrap.open [data-showif="freq=semanal"]').evaluate(e => e.style.display) === 'none', 'campo de dias oculto para frequência mensal');
  await fill('monthDay', '10'); await submit();
  s = await state(); assert(s.routine.some(r => r.freq === 'mensal' && r.monthDay === 10), 'atividade recorrente mensal cadastrada');

  // ---- Demo carregar/remover
  await p.click('#cfg-dados [data-act=cfgAbre]'); await p.click('#cfg-risco summary'); await p.click('[data-act=demoLoad]'); await p.waitForTimeout(150);
  s = await state(); const nTasks = s.tasks.length;
  await p.click('.view [data-act=demoRemove] >> nth=0'); await p.waitForTimeout(150); await p.click('.modal-wrap.open [data-yes]'); await p.waitForTimeout(150);
  s = await state(); assert(s.tasks.length === nTasks - 4 && !s.tasks.some(t => t.demo) && !s.settings.technicians.some(t => t.demo) && s.settings.technicians.some(t => t.name === 'Carlos'), `remover demonstração preserva dados reais (${s.tasks.length}/${nTasks} tarefas, equipe: ${s.settings.technicians.map(t => t.name).join(', ')})`);

  // ---- Persistência após recarregar
  await p.reload(); await go('tarefas');
  assert(await p.locator('.task', { hasText: 'Atualizar planilha' }).count() === 1, 'dados preservados após recarregar');

  // ---- Backup JSON
  await go('config');
  await p.click('#cfg-dados [data-act=cfgAbre]');
  const [bk] = await Promise.all([p.waitForEvent('download'), p.click('[data-act=dataExport]')]);
  await bk.saveAs(OUT + '/backup.json'); console.log('ok - backup:', bk.suggestedFilename());

  console.log(errs.length ? 'ERROS NO CONSOLE:\n' + errs.join('\n') : 'Sem erros de console.');
  await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
