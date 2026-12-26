'use strict';
/* Pedido falado no "+": toca no microfone, fala ("marca dentista amanhã às dez"), confere e aprova.
   Usa o mesmo motor das gravações (Gravador): o áudio vai para o aparelho a cada 5 s, entra na fila, espera internet e chave, e se recupera
   se o app fechar. É uma gravação com voz: true, tipo 'audio', origem 'voz'; o que já estava escrito no "+" vai junto em g.notas.
   Só esta janela é própria: ela acompanha a gravação até a prévia, que é a mesma revisão dos pacotes (Pacote.revisaoHtml). */
const Voz = {
  j: null,   // janela aberta: { id, m, visto }
  pode() { return Gravador.supported(); },

  async gravar({ dia = '', texto = '' } = {}) {
    const g = await Gravador.start({ tipo: 'audio', voz: true, dia: dia > U.today() ? dia : '', notas: texto.trim() });
    if (!g) return false;   // sem microfone: o aviso já apareceu
    this.janela(g.id); return true;
  },

  /* Sem a chave da IA: avisa ANTES de pedir o microfone. Não bloqueia; fechar volta para o "+" com o que estava escrito */
  antes({ dia = '', texto = '' } = {}) {
    let foi = false;
    const m = UI.modal({ title: 'Falar o pedido', onClose: () => { if (!foi) Capture.open({ k: dia || undefined, texto }); },
      body: `<div class="vz">${IA.avisoChave('Pode falar: o áudio fica guardado em Gravações.', this.CONFIG)}
        ${texto.trim() ? `<p class="muted small">Junto com o que você escreveu: “${U.esc(texto.trim())}”</p>` : ''}
        <button class="btn primary vz-pronto" data-vz="gravar">${U.icon('mic', 20)} Falar e guardar</button><button class="btn ghost" data-vz="voltar">Voltar e escrever</button></div>` });
    m.setFooter(''); m.el.classList.add('vz-modal');
    m.el.addEventListener('click', async e => {
      const b = e.target.closest('[data-vz]'); if (!b) return;
      if (b.dataset.vz === 'voltar') m.close(true);
      if (b.dataset.vz === 'chave') { foi = true; const g = Capture.guardarRascunho(texto.trim()); m.close(true); Actions.cfgJump({ id: 'ia' }); if (g) UI.toast('O que você escreveu está guardado: volta quando você tocar no +.'); }
      if (b.dataset.vz === 'gravar') { b.disabled = true; foi = await this.gravar({ dia, texto }); if (foi) m.close(true); else b.disabled = false; }   // sem microfone: continua aqui
    });
  },
  CONFIG: '<button type="button" class="link" data-vz="chave">Configurar agora</button>',

  janela(id) {
    if (this.j) { if (this.j.id === id) return; this.j.m.close(); }
    const m = UI.modal({
      title: 'Falar o pedido', body: '<div class="vz"></div>',
      // Fechar no meio não perde nada: encerra, guarda e segue sozinho em Gravações
      onClose: () => {
        this.j = null; const g = Gravador.find(id);
        if (Gravador.cur && Gravador.cur.g.id === id && !Gravador.cur.g.descartada) Gravador.stop();
        if (g && !g.descartada && !g.vazia && (g.status !== 'pronta' || Pacote.marcados(g).length)) UI.toast('O pedido falado está guardado em Gravações.', 'ok', { label: 'Abrir', onClick: () => Actions.gvOpen({ id }) });
      },
    });
    m.setFooter(''); m.el.classList.add('vz-modal');
    this.j = { id, m };
    m.el.addEventListener('click', e => { const b = e.target.closest('[data-vz]'); if (b) this.acao(b.dataset.vz, b); });
    this.paint();
  },
  async acao(a, b) {
    const { id, m } = this.j || {}, g = Gravador.find(id); if (!g) return;
    if (a === 'pronto') { b.disabled = true; await Gravador.stop(); this.paint(); }
    if (a === 'tentar') Actions.gvRetry();
    if (a === 'chave') { m.close(); Actions.cfgJump({ id: 'ia' }); }
    if (a === 'fechar') m.close();
    if (a === 'descartar') UI.confirm('Descartar este áudio? Ele não vai ser transcrito nem guardado.', () => this.descartar(id), { danger: true, okLabel: 'Descartar' });
    if (a === 'denovo') { const { notas: texto, dia } = g; await this.descartar(id, true); this.gravar({ dia, texto }); }
  },
  async descartar(id, denovo) {
    const g = Gravador.find(id); if (!g) return;
    g.descartada = true;   // nem vai para a transcrição
    if (Gravador.cur && Gravador.cur.g === g) await Gravador.stop();
    if (this.j) this.j.m.close();
    await Gravador.excluir(g);
    if (!denovo && g.notas) Capture.open({ k: g.dia || undefined, texto: g.notas });   // o que estava escrito volta para o "+"
  },

  /* Chamada a cada segundo da gravação e sempre que os dados mudam */
  paint() {
    if (!this.j) return;
    const { id, m } = this.j, g = Gravador.find(id); if (!g) return m.close();
    const box = m.el.querySelector('.vz'), titulo = t => { m.el.querySelector('.modal-head h2').textContent = t; m.el.querySelector('.modal').setAttribute('aria-label', t); };
    const viva = Gravador.cur && Gravador.cur.g.id === id;
    if (viva && box.querySelector('.gv-clock')) { box.querySelector('.gv-clock').textContent = Gravador.fmt(Gravador.elapsed()); return; }
    if (g.status === 'pronta' && !g.vazia && !Pacote.pendentes(g).length) return m.close();   // tudo resolvido
    let h;
    if (viva) {
      titulo('Falar o pedido');
      h = `${IA.avisoChave('Pode falar: o áudio fica guardado em Gravações.', this.CONFIG)}<div class="gv-big"><span class="gv-dot lg"></span><span class="gv-clock">${Gravador.fmt(Gravador.elapsed())}</span></div>
        <p>Pode falar. Ex.: <strong>“marca dentista amanhã às dez”</strong>. Dá para dizer duração, repetição e detalhes, e mais de um pedido.</p>
        ${g.notas ? `<p class="muted small">Junto com o que você escreveu: “${U.esc(g.notas)}”</p>` : ''}
        ${AudioDB.persistente() ? '' : '<p class="c-yellow small">Este navegador não deixa guardar o áudio: não feche o app até terminar.</p>'}
        <button class="btn primary vz-pronto" data-vz="pronto">${U.icon('check', 20)} Pronto, já falei</button><button class="btn ghost" data-vz="descartar">Descartar</button>`;
    } else if (g.status === 'pendente') {
      const chave = !IA.ready();
      titulo('Áudio guardado');
      h = `<p><strong>${chave ? 'Falta a chave da IA para transcrever.' : U.esc(g.motivo || 'Esperando para transcrever.')}</strong></p>
        <p class="muted">Seu áudio está salvo neste aparelho. ${chave ? 'Assim que você cadastrar a chave, ele é transcrito.' : 'Pode fechar.'} O pedido aparece em Gravações para você conferir.</p>
        ${chave ? '<button class="btn primary" data-vz="chave">Cadastrar a chave</button>' : '<button class="btn primary" data-vz="tentar">Tentar agora</button>'}<button class="btn ghost" data-vz="fechar">Fechar</button>`;
    } else if (g.status !== 'pronta') {
      titulo('Entendendo o pedido');
      h = `<p class="vz-esp"><span class="spinner"></span> ${g.partes.every(p => p.st === 'ok') ? 'Separando dia, horário e detalhes…' : 'Transcrevendo o que você falou…'}</p><p class="muted small">Se fechar, continua sozinho e aparece em Gravações.</p>`;
    } else if (g.vazia) {
      titulo('Não ouvi nada');
      h = '<p>Não reconheci nenhuma fala neste áudio. Tente mais perto do microfone.</p><button class="btn primary" data-vz="denovo">Gravar de novo</button><button class="btn ghost" data-vz="fechar">Guardar assim mesmo</button>';
    } else {
      titulo('Confira antes de salvar');
      h = `<div class="vz-rev">${Pacote.revisaoHtml(g)}</div>${Pacote.aprovados(g).length ? '' : `<button class="btn ghost" data-vz="denovo">${U.icon('mic', 16)} Falar de novo</button>`}`;
    }
    if (this.j.h !== h) { this.j.h = h; box.innerHTML = h; }
  },

  /* ---------- Entender ---------- */
  async entender(g, fs) {
    let itens;
    try { itens = Pacote.conferir((await IA.recado({ date: g.date, conversa: Pacote.conversa(fs), equipe: D.techNames(), voz: true })).itens, fs); }
    catch (e) { itens = []; }
    if (!itens.length) itens = this.local(fs);   // já está transcrito: não faz a pessoa esperar pela IA
    return itens.map(i => this.dia(i, g));
  },
  /* Reserva sem IA: o leitor de datas do "+" lê a transcrição */
  local(fs) {
    const tudo = fs.map(f => f.texto.replace(/^— /gm, '')).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    const { txt, obs } = Capture.obs(tudo), p = Capture.parse(Pacote.digitos(txt), fs[0].dia);
    const tit = (p.titulo || txt).replace(/[\s.,;]+$/, ''), curto = tit.length > 90 ? tit.slice(0, 88).trim() + '…' : tit;
    return [{ id: U.uid(), tipo: 'tarefa', titulo: curto[0].toUpperCase() + curto.slice(1), data: p.repeat ? '' : p.date || '', hora: p.time || '', duracao: p.dur || 0, responsavel: p.who || '', situacao: 'futuro', observacao: [tit.length > 90 ? txt : '', obs].filter(Boolean).join(' '),
      repete: p.repeat || '', dias: p.repeatDias || [], trechos: [{ fonte: fs[0].n, texto: tudo.slice(0, 240) }], pergunta: 'A IA não respondeu; li do jeito simples. Confira.' }];
  },
  /* Falou só o horário: vale a regra do "+" (hoje; se já passou, amanhã), sempre dito na prévia. Com um dia escolhido no Mês, é nele */
  dia(i, g) {
    if (i.data || i.repete || i.situacao === 'feito') return i;
    if (g.dia) return { ...i, data: g.dia };
    if (!i.hora) return i;
    const passou = U.toMin(i.hora) <= U.toMin(g.time);
    return { ...i, data: passou ? U.addDays(g.date, 1) : g.date, pergunta: [i.pergunta, passou ? 'Você não falou o dia e esse horário já passou: pus amanhã.' : 'Você não falou o dia: pus hoje.'].filter(Boolean).join(' '), ...(passou ? {} : { outraData: U.addDays(g.date, 1) }) };
  },
};
