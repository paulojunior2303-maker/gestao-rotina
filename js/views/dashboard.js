'use strict';
/* Hoje: executar o dia. Agora e próxima, Foco, a linha do tempo (rotina, compromissos e Google; abre com um toque), atrasadas e resto de hoje.
   Cada tarefa aparece uma vez só, e só aqui: Tarefas cuida do que não é de hoje (caixa de entrada, próximos dias e o Mês). */
Views.dashboard = {
  title: 'Hoje', icon: 'calendar', nav: 'Hoje',
  fab() { return { act: 'quickAdd', label: 'Adicionar', data: { k: U.today() } }; },
  /* Barra de cima: saudação no lugar do título (a hora fica à direita) */
  /* Bom dia das 5h às 11h59, boa tarde do meio-dia às 17h59 e boa noite das 18h às 4h59 (madrugada é noite) */
  saudacao(h = new Date().getHours()) { return h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite'; },
  hero() {
    const greet = this.saudacao();
    const eu = (S.settings.usuario || '').trim().split(' ')[0];
    return `<span class="th-greet">${greet}${eu ? ', ' + U.esc(eu) : ''}</span>`;
  },
  /* Carga em números. Hoje e atrasadas estão nesta tela; "até domingo" abre Tarefas com a mesma lista, então o número bate */
  carga() {
    const t = U.today(), ab = S.tasks.filter(x => OPEN(x.status));
    return { hoje: ab.filter(x => x.dueDate === t).length, semana: Tasks.ateDomingo().total, atrasadas: ab.filter(D.taskLate).length };
  },
  topo() {
    const t = U.today(), d = U.parse(t), c = this.carga();
    return `<section class="in-topo">
      <div class="in-data"><span class="in-n">${d.getDate()}</span><span class="in-dia"><b>${U.WD[U.weekday(t)].toLowerCase()}</b><small>${U.MONTHS[d.getMonth()].toLowerCase()} de ${d.getFullYear()}</small></span><button class="in-imp" data-act="capture" data-type="imprevisto">${U.icon('alert', 16)} Imprevisto</button></div>
      <div class="in-carga">
        <button data-act="hjIr" data-g="hoje"><b>${c.hoje}</b> ${c.hoje === 1 ? 'tarefa hoje' : 'tarefas hoje'}</button>
        <button data-act="goTasks" data-status="abertas" data-period="semana"><b>${c.semana}</b> até domingo</button>
        <button class="${c.atrasadas ? 'r' : ''}" data-act="hjIr" data-g="atrasadas"><b>${c.atrasadas}</b> ${c.atrasadas === 1 ? 'atrasada' : 'atrasadas'}</button>
      </div>
    </section>`;
  },
  /* Agora (rotina, compromisso ou tarefa neste horário, e tudo o que está em execução) e a próxima com horário */
  agora() {
    const t = U.today(), n = U.nowMin(), run = S.tasks.filter(x => x.status === 'andamento');
    // Imprevisto em andamento fica em Agora até ser resolvido, mesmo depois do tempo previsto
    const oc = D.dayBlocks(t).filter(b => b.occurrenceId && !D.blockDone(b)).map(b => ({ b, o: S.occurrences.find(o => o.id === b.occurrenceId) })).filter(({ b, o }) => o && o.status === 'andamento' && U.toMin(b.start) <= n)
      .map(({ b, o }) => ({ id: o.id, title: b.title, s: U.toMin(b.start), e: U.toMin(b.end), fim: true, bloco: true, oc: true, correndo: true }));
    const com = [
      // Imprevisto aberto que não está em andamento fica só no quadro vermelho, com o botão Começar
      ...D.dayBlocks(t).filter(b => !D.isBreak(b) && !D.exemplo(b) && !D.blockDone(b) && !Occ.aberto(b)).map(b => ({ bid: b.id, title: b.title, s: U.toMin(b.start), e: U.toMin(b.end), fim: true, bloco: true, oc: !!b.occurrenceId })),
      ...Relogio.itens(t).filter(i => !i.done && !run.some(x => x.id === i.id)).filter(i => { const e = i.tipo === 'agenda' && S.events.find(y => y.id === i.id); return !e || (!e.registro && !e.gravacaoId); }),
    ].sort((a, b) => a.s - b.s || a.e - b.e);
    return { run, agora: [...oc, ...com.filter(i => i.s <= n && n < i.e)], prox: com.find(i => i.s > n) || null };
  },
  agoraHtml({ run, agora, prox }) {
    const n = U.nowMin();
    const linha = (tag, i, x) => {
      const nome = x ? x.title : i.title, late = x && D.taskLate(x);
      const quando = !i ? [x.dueDate === U.today() && x.dueTime ? `marcada para ${x.dueTime}` : '', x.responsible ? U.esc(x.responsible) : ''].filter(Boolean).join(' · ')
        : `${U.fromMin(i.s)}${i.fim ? ' – ' + U.fromMin(i.e) : ''} · ${i.s > n ? Relogio.falta(i, n) : i.fim && n >= i.e ? `passou ${U.fmtDur(Math.max(1, n - i.e))} do previsto` : i.fim ? `termina em ${U.fmtDur(Math.max(1, i.e - n))}` : i.s === n ? 'começa agora' : `começou há ${U.fmtDur(n - i.s)}`}`;
      const alvo = x ? `data-act="tkEdit" data-id="${x.id}"` : i.bloco ? `data-act="goAgenda" data-d="${U.today()}"` : `data-act="${i.act}" data-id="${i.id}"`;
      return `<div class="hj-ag ${tag === 'Próxima' ? 'prox' : ''} ${i && i.oc ? 'oc' : ''}">${x ? Tasks.botao(x, late) : `<span class="hj-ic">${U.icon(i.oc ? 'alert' : i.bloco ? 'clock' : 'calendar', 17)}</span>`}
        <div class="hj-ag-tx" role="button" tabindex="0" ${alvo}><span class="hj-tag">${tag}${late ? ' · <span class="dl-late">atrasada</span>' : ''}${x && !i ? ` ${Tasks.tempoTxt(x).replace(/^c/, '· c')}` : ''}${x && i && Tasks.estado(x) ? ` · ${Tasks.estado(x)}` : ''}</span><strong>${U.esc(nome)}</strong>${quando || (x && x.repeat) ? `<small>${[quando, x ? Tasks.selo(x) : ''].filter(Boolean).join(' · ')}</small>` : ''}</div>${x ? Tasks.iniciar(x) + `<button class="icon-btn tk-mais" data-act="tkMore" data-id="${x.id}" title="Mais opções" aria-label="Mais opções">${U.icon('more', 16)}</button>` : i.correndo ? `<button class="oc-btn ok" data-act="occStatus" data-id="${i.id}" data-s="concluida">${U.icon('check', 16)} Resolvido</button>` : ''}</div>`;
    };
    const tk = i => i.tipo === 'tarefa' ? S.tasks.find(x => x.id === i.id) : null;
    const l = [...run.map(x => linha('Em execução', null, x)), ...agora.map(i => linha('Agora', i, tk(i))), ...(prox ? [linha('Próxima', prox, tk(prox))] : [])];
    return l.length ? `<section class="hj-agora" aria-label="Agora e próxima">${l.join('')}</section>` : '';
  },
  /* Linha do tempo compacta: os próximos com horário que não estão em Agora e Próxima. Aberta, mostra o dia inteiro */
  tempoHtml(fora) {
    const t = U.today(), on = !!App.ui.hjTl, { itens, mais } = Agenda.proximos(t, fora);
    const dica = on ? 'Rotina e compromissos por horário' : itens.length ? (mais ? `Mais ${mais} depois` : 'Rotina e compromissos') : 'Nada mais com horário hoje';
    return `<section class="hj-tl" id="hj-tl" aria-label="Linha do tempo"><button class="hj-tl-h" data-act="hjDobra" data-k="hjTl" aria-expanded="${on}">${U.icon('clock', 17)}<span><strong>Linha do tempo</strong><small>${dica}</small></span><em>${on ? 'Fechar' : 'Ver o dia inteiro'}</em>${U.icon(on ? 'up' : 'down', 16)}</button>
      ${GCal.aviso()}
      ${on ? Agenda.linhaTempo(t) : itens.map(i => `<div class="hj-tl-i" style="--c:${i.cor}"><b>${i.h || 'dia todo'}</b><span>${U.esc(i.t)}${i.tipo ? `<small>${i.tipo}</small>` : ''}</span></div>`).join('')}</section>`;
  },
  hojeHtml() {
    const t = U.today(), ag = this.agora();
    const usados = new Set([...ag.run, ...ag.agora, ...(ag.prox ? [ag.prox] : [])].flatMap(i => [i.id, i.bid]).filter(Boolean));
    const painel = Occ.painel(usados), tempo = this.tempoHtml(usados), foco = Tasks.foco(usados);
    foco.itens.forEach(x => usados.add(x.id));
    const P = x => PRIORITY_RANK[x.priority] ?? 2;
    const ab = S.tasks.filter(x => OPEN(x.status) && !usados.has(x.id));
    const atr = ab.filter(D.taskLate).sort((a, b) => P(a) - P(b) || a.dueDate.localeCompare(b.dueDate) || (a.dueTime || '99').localeCompare(b.dueTime || '99'));
    // De hoje: primeiro o que tem horário, em ordem; depois as sem horário, as importantes antes
    const deHoje = ab.filter(x => x.dueDate === t && !D.taskLate(x)).sort((a, b) => (a.dueTime || '99').localeCompare(b.dueTime || '99') || P(a) - P(b));
    // Rápidas (até 15 min, sem horário) ficam juntas, para os intervalos
    const rapidas = deHoje.filter(Tasks.rapida), hoje = deHoje.filter(x => !Tasks.rapida(x));
    const feitas = S.tasks.filter(x => x.status === 'concluida' && x.completedAt && U.key(new Date(x.completedAt)) === t).sort((a, b) => b.completedAt.localeCompare(a.completedAt));
    const grupo = (k, nome, l) => l.length ? `<div class="tk-grp g-${k}">${nome}<span>${l.length}</span></div>${l.map(x => Tasks.linha(x)).join('')}` : '';
    const dobra = (k, ic, nome, l) => { const on = !!App.ui[k]; return l.length ? `<div class="hj-dobra"><button class="hj-dobra-b" data-act="hjDobra" data-k="${k}" aria-expanded="${on}">${U.icon(ic, 17)}<span><strong>${nome}</strong></span><b class="hj-n">${l.length}</b>${U.icon(on ? 'up' : 'down', 16)}</button>${on ? `<div class="task-list">${l.map(x => Tasks.linha(x)).join('')}</div>` : ''}</div>` : ''; };
    // Atrasada que já está em Agora, Próxima ou Foco leva o selo lá; aqui ficam as "Outras atrasadas", para somar com o número do topo
    // O topo conta todas as tarefas de hoje; aqui ficam as que não estão em Agora, Próxima, Foco ou Atrasadas: por isso "Resto de hoje"
    const c = this.carga(), cima = painel + this.agoraHtml(ag) + Tasks.focoHtml(foco);
    const lista = grupo('atrasadas', c.atrasadas > atr.length ? 'Outras atrasadas' : 'Atrasadas', atr) + grupo('hoje', c.hoje === deHoje.length && !cima ? 'Hoje' : 'Resto de hoje', hoje) + grupo('rapidas', `<b>${U.icon('bolt', 13)} Rápidas · até 15 min</b>`, rapidas);
    const nome = U.esc((S.settings.usuario || '').trim().split(' ')[0]), nCaixa = S.tasks.filter(x => OPEN(x.status) && !Tasks.deHoje(x) && !x.dueDate).length;
    const vazio = !cima && !lista ? `<div class="vazio-menor">${H.vazio('Nada para hoje.', nome ? `Pode respirar, ${nome}.` : 'Dia livre.', nCaixa ? 'Se quiser adiantar algo, <button class="link" data-act="tkSemData">abra a Caixa de entrada</button> em Tarefas.' : 'Toque em <strong>+</strong> e escreva o que precisa fazer.')}</div>` : '';
    return `<div class="hj ${lista ? 'duas' : ''}"><div class="hj-col">${vazio}${cima}${tempo}</div><div class="hj-col">${lista ? `<div class="task-list hj-lista">${lista}</div>` : ''}
      ${dobra('hjFeitas', 'check', 'Concluídas hoje', feitas)}
      ${S.occurrences.length ? `<a class="link hj-hist" href="#imprevistos">Histórico de imprevistos (${U.plural(S.occurrences.filter(o => !OPEN(o.status)).length, 'encerrado')})</a>` : ''}</div></div>`;
  },
  /* Avisos de configuração (somem depois de respondidos): no fim, para não passar na frente do dia */
  avisos() {
    return `${this.iphoneCard()}
    ${Reminders.webCard()}
    ${(S.settings.usuario || '').trim() ? '' : `<form class="card eu-card" data-submit="euNome">
      <div><strong>Como você se chama?</strong><small>Seu nome vai no relatório do dia, nas atas e na saudação. O que você disser que vai fazer entra na sua agenda.</small></div>
      <div class="eu-row"><input name="nome" placeholder="Seu nome" maxlength="40" autocomplete="name" required><button class="btn primary">Salvar</button></div></form>`}`;
  },
  render() {
    return `
    ${Updater.banner()}
    ${this.topo()}
    <div class="in-painel">${this.hojeHtml()}${this.avisos()}</div>`;
  },
  /* iPhone no Safari (ainda não instalado): ensina a pôr na Tela de Início. Some ao tocar em "Entendi" (vale por aparelho). */
  ehIphone() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); },
  instalado() { return navigator.standalone === true || !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches); },
  iphoneCard() {
    if (!this.ehIphone() || this.instalado() || Native.available() || Cloud.available()) return '';
    try { if (localStorage.getItem('ff-iphone-ok')) return ''; } catch (e) { /* sem LocalStorage: mostra */ }
    return `<div class="card eu-card ios-card"><div><strong>Use como app no iPhone</strong>
      <small>No Safari, toque em ${U.icon('upload', 14)} <b>Compartilhar</b> e depois em <b>Adicionar à Tela de Início</b>. O FlowFire abre em tela cheia, com ícone próprio, e seus dados ficam guardados.</small></div>
      <div><button class="btn sm ghost" data-act="iosOk">Entendi</button></div></div>`;
  },
};
Object.assign(Actions, {
  /* Números do topo: levam até a parte da lista (ou ao começo, quando as tarefas estão em Agora, Próxima ou Foco) */
  hjIr({ g }) { const el = document.querySelector(`.hj-lista .g-${g}`) || document.querySelector('.hj-ag, .tk-foco, .hj-lista'); if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); },
  hjDobra({ k }) { App.ui[k] = !App.ui[k]; App.render(); },
  iosOk() { try { localStorage.setItem('ff-iphone-ok', '1'); } catch (e) { /* ignora */ } App.render(); },
  euNome(_, form) { const v = form.elements.nome.value.trim().replace(/\s+/g, ' '); if (!v) return; S.settings.usuario = v; commit(); UI.toast(`Prazer, ${v.split(' ')[0]}! Dá para mudar em Configurações → Você.`); },
});
