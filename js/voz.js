'use strict';
/* O que foi mandado pelo "+" (Capture.open + Pacote.pilha): a janela que acompanha a leitura até a revisão (Pacote.revisaoHtml).
   Fechar não perde nada: a leitura continua sozinha e a revisão espera em Gravações. Pedido falado (g.voz) tem duas regras próprias,
   entender() e dia(): se a IA falhar, o leitor do "+" lê a transcrição; só o horário dito quer dizer hoje. */
const Voz = {
  j: null,   // janela aberta: { id, m }
  pode() { return Gravador.supported(); },

  janela(id) {
    if (this.j) { if (this.j.id === id) return; this.j.m.close(); }
    const m = UI.modal({
      title: 'Entendendo', body: '<div class="vz"></div>',
      onClose: () => {
        this.j = null; const g = Gravador.find(id);
        if (g && !g.descartada && !g.vazia && (g.status !== 'pronta' || g.palpite || Pacote.marcados(g).length)) UI.toast('Está guardado em Gravações.', 'ok', { label: 'Abrir', onClick: () => Actions.gvOpen({ id }) });
      },
    });
    m.setFooter(''); m.el.classList.add('vz-modal');
    this.j = { id, m };
    m.el.addEventListener('click', e => { const b = e.target.closest('[data-vz]'); if (b) this.acao(b.dataset.vz, b); });
    this.paint();
  },
  async acao(a, b) {
    const { id, m } = this.j || {}, g = Gravador.find(id); if (!g) return;
    if (a === 'tentar') Actions.gvRetry();
    if (a === 'chave') { m.close(); Actions.cfgJump({ id: 'ia' }); }
    if (a === 'fechar') m.close();
    if (a === 'ver') { m.close(); Actions.gvOpen({ id }); }
    if (a === 'denovo') { const { dia } = g; m.close(true); await Gravador.excluir(g); Capture.open({ k: dia || undefined, gravar: true }); }
  },

  /* Chamada sempre que os dados mudam */
  paint() {
    if (!this.j) return;
    const { id, m } = this.j, g = Gravador.find(id); if (!g) return m.close();
    const box = m.el.querySelector('.vz'), titulo = t => { m.el.querySelector('.modal-head h2').textContent = t; m.el.querySelector('.modal').setAttribute('aria-label', t); };
    if (g.status === 'pronta' && !g.vazia && (g.itens || []).length && !Pacote.pendentes(g).length) return m.close();   // tudo resolvido
    let h;
    if (g.status === 'pendente') {
      const chave = !IA.ready();
      titulo('Guardado em Gravações');
      h = `<p><strong>${chave ? 'Falta a chave da IA para ler.' : U.esc(g.motivo || 'Esperando para transcrever.')}</strong></p>
        <p class="muted">Está tudo salvo neste aparelho. ${chave ? 'Assim que você cadastrar a chave, o app lê.' : 'Pode fechar: o app tenta de novo sozinho.'} O que ele entender aparece em Gravações para você revisar.</p>
        ${chave ? '<button class="btn primary" data-vz="chave">Cadastrar a chave</button>' : navigator.onLine ? '<button class="btn primary" data-vz="tentar">Tentar agora</button>' : ''}<button class="btn ghost" data-vz="fechar">Fechar</button>`;
    } else if (g.status !== 'pronta') {
      titulo('Entendendo');
      h = `<p class="vz-esp"><span class="spinner"></span> ${g.partes.every(p => p.st === 'ok') ? 'Separando dia, horário e detalhes…' : 'Transcrevendo…'}</p><p class="muted small">Se fechar, continua sozinho e aparece em Gravações.</p>`;
    } else if (g.vazia) {
      titulo(g.partes.some(p => p.foto) ? 'Nada para anotar' : 'Não ouvi nada');
      h = !g.voz ? '<p>Não achei fala nem texto que desse para anotar.</p><button class="btn ghost" data-vz="ver">Ver os originais</button><button class="btn ghost" data-vz="fechar">Guardar assim mesmo</button>' : '<p>Não reconheci nenhuma fala neste áudio. Tente mais perto do microfone.</p><button class="btn primary" data-vz="denovo">Gravar de novo</button><button class="btn ghost" data-vz="fechar">Guardar assim mesmo</button>';
    } else {
      titulo('Confira antes de salvar');
      const so = Gravador.pedido(g) || (g.itens || []).length;   // ata sem combinados: não há o que revisar aqui
      h = `${g.voz ? Gravador.tipoHtml(g) : ''}${g.veio ? `<p class="cap-veio">${U.icon('chat', 15)} <span>${U.esc(Externa.frase(g.veio))}.</span></p>` : ''}<div class="vz-rev">${so ? Pacote.revisaoHtml(g) : '<p class="muted small">Está pronto. Nenhum combinado para anotar.</p>'}</div>${Gravador.pedido(g) && g.partes.length === 1 && !Pacote.aprovados(g).length ? `<button class="btn ghost" data-vz="denovo">${U.icon('mic', 16)} Falar de novo</button>` : ''}<button class="btn ghost" data-vz="ver">${g.tipo === 'relatorio' ? 'Ver o relatório' : g.resumo ? 'Ver o resumo e os originais' : 'Ver os originais'}</button>`;
    }
    if (this.j.h !== h) { this.j.h = h; box.innerHTML = h; }
  },

  /* ---------- Entender ---------- */
  async entender(g, fs) {
    const conversa = Pacote.conversa(fs);
    let itens;
    try {
      const r = await IA.recado({ date: g.date, conversa, equipe: D.techNames(), voz: true });
      // Só uma gravação sozinha pode ser reunião, feedback ou relatório; e nunca contra o que a pessoa já escolheu ou aprovou
      if (r.natureza && !g.decidido && !g.partes.some(p => p.rotulo) && !Pacote.aprovados(g).length) return { natureza: r.natureza, pessoa: r.pessoa };
      itens = Pacote.conferir(r.itens, fs);
    } catch (e) { if (conversa.length > IA.ATA_MIN) throw e; itens = []; }   // conversa longa não cabe no leitor simples: espera e tenta de novo
    if (!itens.length) itens = this.local(fs);   // já está transcrito: não faz a pessoa esperar pela IA
    return { itens: itens.map(i => this.dia(i, g)) };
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
