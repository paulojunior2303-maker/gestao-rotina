'use strict';
/* Pacote: um ou vários áudios e textos, na ordem em que foram mandados, lidos como uma conversa só.
   1. Pacote.editor: junta as peças (áudios e textos) e deixa acertar a ordem; Gravador.importarPedido guarda tudo e transcreve.
   2. IA.recado lê a conversa inteira (correção posterior vence, pedido espalhado vira um item, repetidos se fundem).
   3. Pacote.conferir confere no aparelho o que a IA devolveu: dia ou horário que ninguém disse sai, e o que faltar vira pergunta.
   4. Pacote.revisaoHtml: a revisão. NADA entra em Hoje, Tarefas ou no calendário sem a pessoa aprovar; cada item mostra o trecho de onde saiu.
   A mesma revisão serve ao relatório do dia e aos combinados de uma reunião gravada. Os originais ficam na gravação (g).
   Item: { id, tipo, titulo, data, hora, duracao, responsavel, situacao, observacao, repete, dias, trechos: [{ fonte, texto }], pergunta, sel, fora, aplicado } */
const Pacote = {
  TIPOS: { tarefa: 'Tarefa', imprevisto: 'Imprevisto', compromisso: 'Compromisso' },
  FEITO: { tarefa: 'em Tarefas', imprevisto: 'nos imprevistos', compromisso: 'no calendário' },

  /* ---------- Peças: ordem e data de envio pelo nome do arquivo (WhatsApp) ---------- */
  /* "PTT-20261110-WA0003.opus" ou "WhatsApp Ptt 2026-11-10 at 10.02.03.ogg" → { dia, ordem }. Nome de outro tipo: null */
  doNome(nome) {
    let m = /(?:PTT|AUD)-(20\d{2})(\d{2})(\d{2})-WA(\d+)/i.exec(nome || '');
    if (m) return { dia: `${m[1]}-${m[2]}-${m[3]}`, ordem: `${m[1]}${m[2]}${m[3]} a ${m[4].padStart(8, '0')}` };
    m = /WhatsApp .*?(20\d{2})-(\d{2})-(\d{2}) (?:at|às|as|a la\(s\)) (\d{1,2})[.:](\d{2})[.:]?(\d{2})?/i.exec(nome || '');
    return m ? { dia: `${m[1]}-${m[2]}-${m[3]}`, ordem: `${m[1]}${m[2]}${m[3]} b ${m[4].padStart(2, '0')}${m[5]}${m[6] || '00'}` } : null;
  },
  /* Dia em que cada peça foi mandada: o do nome do arquivo; texto e áudio sem data seguem o da peça vizinha; sem nenhuma, hoje */
  dias(pecas) {
    const hoje = U.today(), l = pecas.map(p => { const d = p.f && this.doNome(p.f.name); return d && d.dia <= hoje ? d.dia : ''; });
    return l.map((d, i) => d || l.slice(0, i).reverse().find(Boolean) || l.slice(i).find(Boolean) || hoje);
  },
  /* Só arruma sozinho quando todos os nomes dizem a ordem, e do mesmo jeito; senão fica como veio e a pessoa acerta */
  ordenar(arqs) {
    const c = arqs.map(f => [f, this.doNome(f.name)]);
    if (arqs.length < 2 || c.some(([, d]) => !d) || new Set(c.map(([, d]) => d.ordem.split(' ')[1])).size > 1) return arqs;
    return c.sort((a, b) => a[1].ordem.localeCompare(b[1].ordem)).map(([f]) => f);
  },

  aberto: null,   // editor aberto: o que for compartilhado agora entra nele
  editor({ arquivos = [], texto = '', de = '' } = {}) {
    if (this.aberto) { this.aberto.add(arquivos, texto); return this.aberto.m; }
    const st = { pecas: [], de }, G = Gravador;
    const temAlgo = () => st.pecas.some(p => p.f || p.texto.trim());
    const ler = () => { box.querySelectorAll('[data-tx]').forEach(t => { st.pecas[+t.dataset.tx].texto = t.value; }); const d = box.querySelector('[name=pdDe]'); if (d) st.de = d.value; };
    const poeTexto = t => { const vazio = st.pecas.find(p => !p.f && !p.texto.trim()); if (vazio) vazio.texto = t; else st.pecas.push({ texto: t }); };
    const add = (list, tx) => {
      const avisos = [], novos = [];
      [...list].forEach(f => {
        if (!G.ehAudio(f)) return avisos.push(`"${f.name}" não é um áudio`);
        if (f.size > G.MAX_ARQ) return avisos.push(`"${f.name}" é grande demais (máx. ~19 MB)`);
        if (f.size < 300) return avisos.push(`"${f.name}" está vazio`);
        if (![...st.pecas.map(p => p.f).filter(Boolean), ...novos].some(x => x.name === f.name && x.size === f.size)) novos.push(f);
      });
      this.ordenar(novos).forEach(f => st.pecas.push({ f }));
      if (tx && !st.pecas.some(p => !p.f && p.texto.trim() === tx.trim())) poeTexto(tx);
      if (avisos.length) UI.toast(avisos.join('; ') + '.', 'warn');
    };
    let certo = false;
    const m = UI.modal({ title: 'Montar pacote', body: '<div class="pd"></div>',
      footer: `<span class="grow"></span><button class="btn ghost" data-no>Cancelar</button><button class="btn primary" data-go>${IA.ready() ? 'Ler e revisar' : 'Guardar pacote'}</button>`,
      canClose: () => { ler(); if (certo || !temAlgo()) return true; UI.confirm('Fechar sem ler? O que você juntou aqui não fica guardado (os originais continuam no WhatsApp ou no celular).', () => { certo = true; m.close(); }, { danger: true, okLabel: 'Fechar sem ler' }); return false; },
      onClose: () => { this.aberto = null; } });
    const box = m.el.querySelector('.pd');
    const paint = () => {
      const kb = n => n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB', N = st.pecas.length, dias = this.dias(st.pecas), mandado = i => dias[i] === U.today() ? '' : 'mandado em ' + U.fmtShort(dias[i]);
      box.innerHTML = `${IA.avisoChave('Pode montar o pacote: ele fica guardado em Gravações.', '<button type="button" class="link" data-chave>Configurar agora</button>')}
        <p class="muted small">Junte os áudios e os textos do pedido, <strong>na ordem em que foram mandados</strong>. O app lê tudo como uma conversa só, e a última correção vale.</p>
        ${N ? `<ol class="pd-list">${st.pecas.map((p, i) => { const nome = p.f ? U.esc(p.f.name) : 'texto ' + (i + 1); return `<li><b class="pd-n">${i + 1}</b>${p.f ? `<span>${U.icon('mic', 14)} ${nome}<small>${kb(p.f.size)}${mandado(i) ? ' · ' + mandado(i) : ''}</small></span>`
          : `<textarea data-tx="${i}" name="pdTexto" class="cap-in" rows="3" placeholder="Cole ou escreva o texto" aria-label="Texto ${i + 1}">${U.esc(p.texto)}</textarea>${mandado(i) ? `<small class="pd-dia">${mandado(i)}, como os áudios</small>` : ''}`}
          <span class="pd-mv">${N > 1 ? `<button type="button" class="icon-btn" data-mv="${i}" data-d="-1" ${i ? '' : 'disabled'} aria-label="Subir ${nome}">${U.icon('up', 16)}</button><button type="button" class="icon-btn" data-mv="${i}" data-d="1" ${i < N - 1 ? '' : 'disabled'} aria-label="Descer ${nome}">${U.icon('down', 16)}</button>` : ''}<button type="button" class="icon-btn" data-rm="${i}" aria-label="Tirar ${nome}">${U.icon('x', 15)}</button></span></li>`; }).join('')}</ol>` : ''}
        <div class="pd-bts"><button type="button" class="btn ghost" data-add>${U.icon('mic', 16)} ${st.pecas.some(p => p.f) ? 'Mais áudios' : 'Escolher áudios'}</button><button type="button" class="btn ghost" data-txt>${U.icon('chat', 16)} ${st.pecas.some(p => !p.f) ? 'Mais um texto' : 'Colar ou escrever texto'}</button></div>
        ${N > 1 && st.pecas.filter(p => p.f).length > 1 ? '<small class="hint">Confira a ordem: as setas mudam. Os do WhatsApp já vêm na ordem do nome do arquivo.</small>' : N ? '' : '<small class="hint">No app instalado: no WhatsApp, selecione os áudios, toque em Compartilhar e escolha FlowFire. Com esta janela aberta, dá para ir ao WhatsApp e mandar mais.</small>'}
        <label class="cap-l" for="pd-de">De quem é? (opcional)</label>
        <input id="pd-de" name="pdDe" class="cap-in" value="${U.esc(st.de)}" placeholder="Ex.: meu chefe, Carlos, cliente X" list="pd-dl" autocomplete="off"><datalist id="pd-dl">${D.techNames().map(n => `<option value="${U.esc(n)}">`).join('')}</datalist>
        <div class="form-error" hidden></div>`;
    };
    const guardar = async (b, depois) => {
      b.disabled = true;
      try { const g = await G.importarPedido({ pecas: st.pecas.filter(p => p.f || p.texto.trim()), de: st.de }); certo = true; m.close(true); depois(g); }
      catch (err) { b.disabled = false; UI.toast('Não foi possível guardar: ' + err.message, 'error'); }
    };
    this.aberto = { m, add: (l, t) => { ler(); add(l, t); paint(); } };
    add(arquivos, texto); paint();
    m.el.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.rm !== undefined) { ler(); st.pecas.splice(+b.dataset.rm, 1); paint(); return; }
      if (b.dataset.mv !== undefined) {
        ler(); const i = +b.dataset.mv, j = i + +b.dataset.d; [st.pecas[i], st.pecas[j]] = [st.pecas[j], st.pecas[i]]; paint();
        const f = box.querySelector(`[data-mv="${j}"][data-d="${b.dataset.d}"]:not(:disabled)`) || box.querySelector(`[data-mv="${j}"]:not(:disabled)`); if (f) f.focus({ preventScroll: true });
        return;
      }
      if (b.hasAttribute('data-add')) {
        ler();
        const inp = document.createElement('input');
        inp.type = 'file'; inp.multiple = true; inp.style.display = 'none';   // sem "accept": o Android abre o gerenciador de arquivos (não só câmera/gravador)
        document.body.appendChild(inp);
        inp.addEventListener('change', () => { ler(); add(inp.files || []); inp.remove(); paint(); });
        inp.click(); return;
      }
      if (b.hasAttribute('data-txt')) { ler(); if (!st.pecas.some(p => !p.f && !p.texto.trim())) st.pecas.push({ texto: '' }); paint(); const l = [...box.querySelectorAll('[data-tx]')].find(t => !t.value.trim()); if (l) l.focus(); return; }
      if (b.hasAttribute('data-no')) { m.tryClose(); return; }
      if (b.hasAttribute('data-go')) {
        ler();
        const pecas = st.pecas.filter(p => p.f || p.texto.trim());
        if (!pecas.length || (pecas.every(p => !p.f) && pecas.map(p => p.texto.trim()).join('').length < 3)) { const er = box.querySelector('.form-error'); er.textContent = 'Escolha pelo menos um áudio ou cole um texto.'; er.hidden = false; return; }
        await guardar(b, g => Actions.gvOpen({ id: g.id }));
      }
      if (b.hasAttribute('data-chave')) {   // o que já foi montado não se perde
        ler();
        if (temAlgo()) await guardar(b, () => { Actions.cfgJump({ id: 'ia' }); UI.toast('O pacote está guardado em Gravações. Ele é lido quando a chave estiver salva.'); });
        else { m.close(true); Actions.cfgJump({ id: 'ia' }); }
      }
    });
    return m;
  },

  /* ---------- Fontes: cada áudio ou texto, numerado na ordem ---------- */
  rotulo(g, n) { const p = g.partes[n - 1]; return !p ? (n === g.partes.length + 1 && g.notas ? 'Anotação' : '') : p.rotulo || (g.partes.length > 1 ? `Parte ${n}` : g.origem === 'texto' ? 'Texto' : 'Áudio'); },
  async fontes(g) {
    const by = new Map((await AudioDB.all('textos', [g.id])).map(x => [x.n, x.text]));
    const l = g.partes.map(p => ({ n: p.n + 1, rotulo: this.rotulo(g, p.n + 1), texto: (by.get(p.n) || '').trim(), dia: p.quando || g.date, escrito: !!p.texto || g.origem === 'texto' }));
    if ((g.notas || '').trim()) l.push({ n: l.length + 1, rotulo: 'Anotação', texto: g.notas.trim(), dia: g.date, escrito: true, nota: true });
    return l;
  },
  /* O texto que a IA lê: "[2] ÁUDIO, mandado em terça-feira, 10/11/2026" + transcrição */
  conversa(fontes) {
    return fontes.map(f => `[${f.n}] ${f.nota ? 'ANOTAÇÃO de quem usa o app, feita em' : f.escrito ? 'TEXTO, mandado em' : 'ÁUDIO, mandado em'} ${U.WD[U.weekday(f.dia)].toLowerCase()}, ${U.fmtDate(f.dia)}:\n${f.texto || '(sem fala reconhecida)'}`).join('\n\n');
  },

  /* ---------- Conferência no aparelho: a IA pode errar; o que ninguém disse não passa ---------- */
  DIA_RE: /\b(?:hoje|amanha|ontem|segunda|terca|quarta|quinta|sexta|sabado|domingo|dias?|semanas?|mes(?:es)?|todo|toda|feriado|natal|vespera|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|diariamente|agora|daqui|proxim[ao]s?|amanhazinha|mensal\w*|semanal\w*)\b|\b\d{1,2}\/\d{1,2}\b/,
  HORA_RE: /\b\d{1,2} ?(?:h|hs|horas?|:\d{2})\b|\b\d{1,2}h\d{2}\b|\b(?:as|a partir das|ate as|pelas|das|umas) (?:\d{1,2}|uma|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte)\b|\b(?:meio|meia)[ -](?:dia|noite)\b|\bhoras?\b|\bda (?:manha|tarde|noite)\b/,
  /* extra: o que mais a IA leu (o dia já registrado no app, no relatório) */
  conferir(itens, fontes, extra = '') {
    const nf = fontes.map(f => ({ ...f, k: Capture.norm(f.texto).replace(/\s+/g, ' ') })), tudo = nf.map(f => f.k).join('\n') + '\n' + Capture.norm(extra);
    const limpo = s => Capture.norm(s).replace(/[“”"'.,;:!?…]+/g, '').replace(/\s+/g, ' ').trim();
    const out = [];
    for (const i of itens) {
      // Trecho citado tem de existir na fonte dita (ou em outra); senão não é mostrado como se fosse fala da pessoa
      i.trechos = (i.trechos || []).map(t => { const q = limpo(t.texto); if (q.length < 2) return null; const f = nf.find(x => x.n === t.fonte && limpo(x.k).includes(q)) || nf.find(x => limpo(x.k).includes(q)); return f ? { fonte: f.n, texto: String(t.texto).trim().slice(0, 240) } : null; })
        .filter((t, n, l) => t && l.findIndex(o => o && o.fonte === t.fonte && o.texto === t.texto) === n).sort((a, b) => a.fonte - b.fonte);
      const citadas = nf.filter(f => i.trechos.some(t => t.fonte === f.n)).map(f => f.k).join('\n') || tudo, duv = [];
      const ouve = (re, campo, nome) => {
        if (!i[campo] || re.test(citadas)) return;
        if (re.test(tudo)) { duv.push(`Confira ${nome}: não está no trecho deste pedido.`); if (campo === 'data') i.diaIncerto = true; } else { i[campo] = ''; duv.push(`${nome[0].toUpperCase() + nome.slice(1)} não foi dito.`); }
      };
      ouve(this.HORA_RE, 'hora', 'o horário'); ouve(this.DIA_RE, 'data', 'o dia');
      // O último trecho com dia é o que vale: se a IA ficou com outro, pergunta em vez de escolher calada
      const ditos = i.repete ? [] : i.trechos.map(t => { const f = nf.find(x => x.n === t.fonte), p = Capture.parse(this.digitos(t.texto), f.dia); return p.repeat ? '' : p.date; }).filter(Boolean);
      const ult = ditos[ditos.length - 1];
      if (ult && i.data && ult !== i.data) { i.outraData = ult; duv.push(`Pelo trecho, parece ser ${Capture.dia(ult)}.`); }
      if (duv.length) i.pergunta = [...duv, i.pergunta].filter(Boolean).join(' ');
      // Nome limpo: dia, hora e repetição já aparecem nos campos deles
      const base = (nf.filter(f => i.trechos.some(t => t.fonte === f.n)).pop() || nf[0] || { dia: U.today() }).dia, p = Capture.parse(i.titulo, base);
      if (p.titulo && ((p.date && p.date === i.data) || (p.time && p.time === i.hora) || (p.repeat && i.repete))) i.titulo = p.titulo;
      i.titulo = i.titulo.replace(/[\s.;,]+$/, '') || i.titulo; i.titulo = i.titulo[0].toUpperCase() + i.titulo.slice(1);
      // O mesmo pedido duas vezes vira um só (junta trechos e completa o que faltava)
      const igual = out.find(o => limpo(o.titulo) === limpo(i.titulo) && o.situacao === i.situacao && o.responsavel === i.responsavel && (!o.data || !i.data || o.data === i.data) && (!o.hora || !i.hora || o.hora === i.hora));
      if (!igual) { out.push(i); continue; }
      ['data', 'hora', 'duracao', 'repete', 'dias', 'pergunta'].forEach(c => { if (!igual[c] || (Array.isArray(igual[c]) && !igual[c].length)) igual[c] = i[c]; });
      if (i.observacao && !limpo(igual.observacao).includes(limpo(i.observacao))) igual.observacao = [igual.observacao, i.observacao].filter(Boolean).join('. ');
      igual.trechos = [...igual.trechos, ...i.trechos].filter((t, n, l) => l.findIndex(o => o.fonte === t.fonte && o.texto === t.texto) === n);
    }
    return out;
  },
  /* A fala vem por extenso ("às dez e meia"): passa para números, para o leitor de datas entender */
  digitos(s) {
    const H = { uma: 1, duas: 2, 'três': 3, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20 };
    const MIN = { meia: 30, dez: 10, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, 'cinquenta': 50, cinco: '05' };
    return String(s || '').replace(new RegExp(`((?:^|\\s)(?:às|as|das|pelas|até as|até às) )(${Object.keys(H).join('|')})(?: e (${Object.keys(MIN).join('|')}))?(?: horas)?(?= |[.,;!?]|$)`, 'gi'), (m, a, h, mi) => `${a}${H[h.toLowerCase()]}h${mi ? MIN[mi.toLowerCase()] : ''}`);
  },

  /* Itens novos da IA entram na revisão; os já anotados e os descartados continuam como estão */
  receber(g, itens) {
    const fica = (g.itens || []).filter(i => i.aplicado || i.fora), nome = i => Capture.norm(i.titulo);
    itens.forEach(i => { i.sel = i.situacao !== 'feito' || (g.tipo === 'relatorio' && i.tipo === 'imprevisto'); });
    g.itens = [...fica, ...itens.filter(i => !fica.some(f => nome(f) === nome(i)))];
  },

  /* ---------- Revisão ---------- */
  pendentes(g) { return (g.itens || []).filter(i => !i.aplicado && !i.fora); },
  marcados(g) { return this.pendentes(g).filter(i => i.sel); },
  aprovados(g) { return (g.itens || []).filter(i => i.aplicado); },
  quando(i, g) {
    if (i.situacao === 'feito') return `feito ${Capture.dia(i.data || g.date).replace(/^(?=[^ho])/, 'em ')}`;
    const x = this.campos(i, g);
    return `${Capture.extenso(x)}${this.tipoFinal(i, g) === 'tarefa' && x.dueTime && x.dur ? ` (${U.fmtDur(x.dur)}${i.duracao ? '' : ', duração padrão'})` : ''}${x.repeat ? `, repete ${Tasks.repeatLabel(x.repeat, x.repeatDias).toLowerCase()}` : ''}`;
  },
  /* Dia, horário e repetição com que o item entra. Sem dia dito: Caixa de entrada; nada de dia inventado */
  campos(i, g) {
    const dias = i.dias || [], base = i.data || (i.repete ? g.date : '');
    const dueDate = i.repete ? Tasks.primeiroDia(base, i.repete, dias) : base;
    const dueTime = dueDate ? i.hora || '' : '';
    return { dueDate, dueTime, dur: dueTime ? i.duracao || 30 : i.duracao || 0, repeat: i.repete || '', ...(i.repete === 'dias' ? { repeatDias: dias } : {}) };
  },
  /* No calendário, compromisso tem dia e não se repete; sem dia ou com repetição, entra como tarefa */
  tipoFinal(i, g) {
    const x = this.campos(i, g);
    return i.tipo === 'imprevisto' ? 'imprevisto' : i.tipo === 'compromisso' && !x.repeat && (x.dueDate || i.situacao === 'feito') ? 'compromisso' : 'tarefa';
  },
  /* O que falta ou merece atenção, com atalhos de um toque */
  faltas(i, g) {
    if (i.situacao === 'feito') return [];
    const t = U.today(), x = this.campos(i, g), l = [], am = U.addDays(t, 1);
    if (i.pergunta) l.push({ msg: U.esc(i.pergunta), ops: [...(i.outraData && i.outraData !== i.data ? [[`Mudar para ${Capture.dia(i.outraData)}`, i.outraData]] : []), ...(i.diaIncerto && i.data ? [['Tirar o dia', '']] : [])] });
    if (!x.dueDate) l.push({ msg: i.hora ? `Falou ${i.hora}, mas não o dia. Que dia?` : i.tipo === 'compromisso' ? 'Não falou o dia. Sem dia, vai como tarefa para a Caixa de entrada.' : 'Não falou o dia: vai para a Caixa de entrada.', ops: [['Hoje', t], ['Amanhã', am]] });
    else if (x.dueDate < t || (x.dueDate === t && x.dueTime && U.toMin(x.dueTime) < U.nowMin())) l.push({ msg: `${x.dueDate < t ? 'Esse dia' : 'Esse horário'} já passou: entra como atrasada.`, ops: [...(x.dueDate < t ? [['Hoje', t]] : []), ['Amanhã', am]] });
    else if (i.tipo === 'compromisso' && !x.dueTime) l.push({ msg: 'Não falou o horário.', ops: [] });
    if (i.trechos && !i.trechos.length && !i.meu) l.push({ msg: 'Não achei o trecho exato: confira nos originais.', ops: [] });
    return l;
  },
  itemHtml(i, g) {
    const ids = `data-id="${g.id}" data-it="${i.id}"`, nome = U.esc(i.titulo);
    const tre = (i.trechos || []).map(t => `<q>${U.esc(t.texto)}</q> <small>${U.esc(t.fonte ? this.rotulo(g, t.fonte) : t.rotulo || '')}</small>`);
    const de = tre.length ? `<div class="rl-de">${tre.slice(0, 4).map(h => `<p>${h}</p>`).join('')}${tre.length > 4 ? `<details><summary>e mais ${U.plural(tre.length - 4, 'trecho')}</summary>${tre.slice(4).map(h => `<p>${h}</p>`).join('')}</details>` : ''}</div>` : '';
    const cab = (extra = '') => `<strong>${nome}</strong><small>${extra}${this.TIPOS[i.aplicado ? i.aplicado.kind : this.tipoFinal(i, g)] || 'Tarefa'} · ${this.quando(i, g)}${i.responsavel ? ' · ' + U.esc(i.responsavel) : g.itens.some(o => o.responsavel) && i.situacao !== 'feito' ? ' · com você' : ''}</small>${i.observacao ? `<small class="rl-obs">Observação: ${U.esc(i.observacao)}</small>` : ''}`;
    if (i.aplicado) return `<li class="rl-it done"><div class="rl-main">${cab(`${U.icon('check', 13)} anotado ${this.FEITO[i.aplicado.kind] || ''} · `)}</div>${de}<div class="rl-ac"><button class="btn sm ghost" data-act="pcVoltar" ${ids} aria-label="Desfazer: ${nome}">Desfazer este</button></div></li>`;
    if (i.fora) return `<li class="rl-it off"><div class="rl-main"><s>${nome}</s><small>descartado</small></div><div class="rl-ac"><button class="btn sm ghost" data-act="pcFora" ${ids} aria-label="Trazer de volta: ${nome}">Trazer de volta</button></div></li>`;
    return `<li class="rl-it ${i.sel ? '' : 'so'}"><div class="rl-main">${cab()}</div>
      ${this.faltas(i, g).map(f => `<div class="rl-falta">${U.icon('info', 14)}<span>${f.msg}</span>${f.ops.map(([r, d]) => `<button class="cap-chip" data-act="pcDia" ${ids} data-d="${d}">${r}</button>`).join('')}</div>`).join('')}${de}
      <div class="rl-ac"><button class="btn sm ${i.sel ? 'primary' : 'ghost'}" data-act="pcAprovar" ${ids} aria-label="Aprovar: ${nome}">${i.sel ? 'Aprovar' : 'Anotar mesmo assim'}</button><button class="btn sm ghost" data-act="pcEditar" ${ids} aria-label="Editar: ${nome}">Editar</button><button class="btn sm ghost" data-act="pcFora" ${ids} aria-label="Descartar: ${nome}">Descartar</button></div></li>`;
  },
  revisaoHtml(g) {
    const l = g.itens || [], n = this.marcados(g).length, ap = this.aprovados(g).length, so = this.pendentes(g).length - n;
    if (!l.length) return `<p class="muted small">Não achei nenhum pedido, compromisso ou imprevisto. ${g.origem === 'texto' ? '' : 'Ouça o áudio e leia a transcrição para conferir.'}</p>`;
    const grupo = k => l.filter(k).map(i => this.itemHtml(i, g)).join('');
    return `<p class="muted small">${n > 1 ? 'Nada foi anotado ainda. Confira e aprove: tudo de uma vez ou um por um.' : n ? `${ap ? 'Falta um' : 'Nada foi anotado ainda'}. Confira e aprove.` : ap ? 'Revisão terminada.' : 'Nada para anotar.'}${so ? ' O que já foi feito só entra se você quiser.' : ''}</p>
      ${n > 1 ? `<button class="btn primary rl-go" data-act="pcTudo" data-id="${g.id}">${U.icon('check', 16)} Aprovar tudo (${n})</button>` : ''}
      <ul class="rl-list">${grupo(i => !i.aplicado && !i.fora && i.sel)}${grupo(i => !i.aplicado && !i.fora && !i.sel)}${grupo(i => i.aplicado)}${grupo(i => i.fora && !i.aplicado)}</ul>
      ${ap ? `<button class="btn ghost rl-go" data-act="pcDesfazer" data-id="${g.id}">${U.icon('undo', 16)} Desfazer ${ap > 1 ? `tudo o que foi anotado (${ap})` : 'o que foi anotado'}</button>` : ''}`;
  },

  /* ---------- Aprovar e desfazer ---------- */
  aprovar(g, itens) {
    const now = new Date().toISOString(), t = U.today();
    itens.filter(i => !i.aplicado && !i.fora).forEach(i => {
      const feito = i.situacao === 'feito', id = U.uid(), x = this.campos(i, g), kind = this.tipoFinal(i, g), resp = i.responsavel || '';
      // Nada do que foi dito se perde: o que não tem campo próprio vai para a observação
      const obs = [i.observacao, i.hora && !x.dueDate && kind !== 'imprevisto' && !feito ? `Horário falado: ${i.hora}, sem dizer o dia.` : '', kind === 'compromisso' && i.duracao ? `Duração: ${U.fmtDur(i.duracao)}.` : ''].filter(Boolean).join('\n');
      const liga = { audioId: g.id, audioItem: i.id };
      if (kind === 'tarefa') S.tasks.push({ id, title: i.titulo, description: obs, category: g.tipo === 'feedback' ? 'equipe' : 'administrativo', priority: 'media', status: feito ? 'concluida' : 'pendente', responsible: resp, createdAt: now, completedAt: feito ? now : null, startDate: t, notes: '', ...(feito ? { dueDate: i.data || g.date, dueTime: '', dur: 0, repeat: '' } : x), ...liga });
      else if (kind === 'imprevisto') S.occurrences.push({ id, createdAt: now, scheduled: null, title: i.titulo, description: obs, priority: 'alta', status: feito ? 'concluida' : 'pendente', ...(feito ? { resolvedAt: now } : {}), date: feito ? (i.data || g.date) : g.date, time: i.hora || '', dueDate: feito ? '' : (i.data || ''), dueTime: '', responsible: resp, notes: '', ...liga });
      else S.events.push({ id, title: i.titulo, date: x.dueDate || i.data || g.date, time: i.hora || '', pautas: [], notes: obs, ...(resp ? { participantes: resp } : {}), ...liga });
      i.aplicado = { kind, id, date: kind === 'imprevisto' ? g.date : x.dueDate || (feito ? i.data || g.date : '') };
    });
  },
  /* Tira do app o que saiu destes itens (com as próximas ocorrências das repetidas). Os originais ficam e os itens voltam para a revisão */
  desfazer(g, itens) {
    const ids = new Set(itens.filter(i => i.aplicado).flatMap(i => [i.id, i.aplicado.id])), fica = x => !(ids.has(x.id) || (x.audioId === g.id && ids.has(x.audioItem)));
    const saiu = S.occurrences.filter(o => !fica(o));
    S.tasks = S.tasks.filter(fica); S.events = S.events.filter(fica); S.occurrences = S.occurrences.filter(fica);
    saiu.forEach(o => { const d = o.scheduled && S.days[o.scheduled.date]; if (d) S.days[o.scheduled.date] = d.filter(b => b.id !== o.scheduled.blockId); });
    itens.forEach(i => { delete i.aplicado; });
  },
  /* Aprovou: diz onde ficou, com Desfazer; "Ver" leva ao lugar certo */
  aviso(g, itens) {
    const ids = itens.map(i => i.id), n = ids.length, um = itens[0], d = itens.map(i => i.aplicado.kind === 'tarefa' ? i.aplicado.date : i.aplicado.date || U.today()), todosSem = d.every(k => !k);
    const msg = n === 1 ? `Anotado: “${um.titulo}”. ${um.situacao === 'feito' ? 'Registrado como feito.' : um.aplicado.kind === 'imprevisto' ? 'Está nos imprevistos, em Hoje.' : d[0] ? `Fica para ${Capture.onde({ dueDate: d[0], dueTime: um.hora })}.` : 'Está na Caixa de entrada.'}`
      : `${n} itens anotados${todosSem ? ' na Caixa de entrada' : ''}.`;
    UI.toast(msg, 'ok', { label: n === 1 ? 'Desfazer' : 'Desfazer pacote', feito: `Desfeito: ${n === 1 ? `“${um.titulo}” voltou` : `${n} itens voltaram`} para a revisão.`, onClick: () => { const h = Gravador.find(g.id); if (h) { Pacote.desfazer(h, h.itens.filter(i => ids.includes(i.id))); Pacote.salvar(); if (h.voz) Voz.janela(h.id); } } },
      [{ label: 'Ver', on: false, onClick: () => { const k = d.filter(Boolean).sort().find(x => x >= U.today()) || ''; if (um.aplicado && um.aplicado.kind === 'imprevisto' && n === 1) App.go('dashboard'); else if (todosSem) Actions.tkSemData({}); else Agenda.abrir(k || U.today()); } }]);
  },
  salvar() { commit(); Voz.paint(); },
  achar(id, it) { const g = Gravador.find(id); return g ? [g, (g.itens || []).find(i => i.id === it)] : []; },

  editar(g, i) {
    const x = this.campos(i, g);
    let dias = (i.dias || []).slice();
    const m = UI.form({
      title: 'Editar antes de anotar', submitLabel: 'Pronto',
      fields: [
        { name: 'titulo', label: 'O que é?', required: true, value: i.titulo },
        { name: 'tipo', label: 'Tipo', type: 'select', options: Object.entries(this.TIPOS), value: this.TIPOS[i.tipo] ? i.tipo : 'tarefa', half: true },
        { name: 'duracao', label: 'Duração', type: 'select', options: Tasks.DURS, value: String(i.duracao || (i.hora ? 30 : '')), half: true },
        { name: 'data', label: 'Dia (opcional)', type: 'date', value: x.dueDate, half: true },
        { name: 'hora', label: 'Horário (opcional)', type: 'time', value: i.hora, half: true },
        { name: 'responsavel', label: 'Quem faz?', value: i.responsavel, list: D.techNames(), placeholder: 'Você', half: true },
        { name: 'repete', label: 'Repetir', type: 'select', options: Tasks.REPEAT, value: i.repete || '', half: true },
        { type: 'html', html: '<div class="tk-dias" hidden></div>' },
        { name: 'observacao', label: 'Observação', type: 'textarea', rows: 2, value: i.observacao || '', placeholder: 'Opcional' },
      ],
      onSubmit(v) {
        const [, a] = Pacote.achar(g.id, i.id); if (!a || a.aplicado) return;
        if (i.situacao === 'feito' && v.data > U.today()) a.situacao = 'futuro';
        Object.assign(a, { titulo: v.titulo.trim(), tipo: v.tipo, duracao: Number(v.duracao) || 0, data: v.data, hora: v.hora, responsavel: v.responsavel, repete: v.repete, dias: v.repete === 'dias' ? dias : [], observacao: v.observacao, pergunta: '', outraData: '', diaIncerto: false, sel: true, meu: true });
        if (a.hora && !a.data) a.data = U.today();
        Pacote.salvar();
      },
    });
    const f = m.el.querySelector('form'), cx = m.el.querySelector('.tk-dias');
    const pinta = () => { cx.hidden = cx.parentElement.hidden = f.elements.repete.value !== 'dias'; if (!dias.length) dias = [U.weekday(f.elements.data.value || U.today())]; cx.innerHTML = Tasks.diasHtml(dias); };
    pinta(); f.elements.repete.addEventListener('change', pinta);
    cx.addEventListener('click', e => { const b = e.target.closest('[data-dia]'); if (b) { dias = Tasks.trocaDia(dias, +b.dataset.dia); pinta(); } });
  },

  /* Combinados de uma reunião ou feedback gravado: viram itens da mesma revisão (dia e horário só se estiverem escritos no combinado) */
  dosCombinados(g) {
    const feitos = (g.itens || []).filter(i => i.aplicado || i.fora), tem = t => feitos.some(i => i.combinado === t);
    g.itens = [...feitos, ...(g.combinados || []).filter(t => !tem(t)).map(t => {
      const p = Capture.parse(t, g.date);
      return { id: U.uid(), combinado: t, tipo: 'tarefa', titulo: t, data: p.repeat ? '' : p.date || '', hora: p.time || '', duracao: p.dur || 0, responsavel: g.tipo === 'feedback' ? g.pessoa : p.who || '', situacao: 'futuro', observacao: '', repete: p.repeat || '', dias: p.repeatDias || [], trechos: [{ rotulo: g.tipo === 'feedback' ? 'Acordo do feedback' : 'Combinado da reunião', texto: t }], pergunta: '', sel: true };
    })];
  },

  /* ---------- Tarefa ↔ áudio de onde saiu ---------- */
  origemHtml(x) {
    if (!x || !x.audioId) return '';
    const [g, i] = this.achar(x.audioId, x.audioItem);
    if (!g) return '<div class="tk-origem"><p class="muted small">Veio de um áudio ou texto que já foi excluído.</p></div>';
    const tre = ((i && i.trechos) || []).map(t => `<p><q>${U.esc(t.texto)}</q> <small>${U.esc(t.fonte ? this.rotulo(g, t.fonte) : t.rotulo || '')}</small></p>`).join('');
    return `<div class="tk-origem"><span class="lbl">${U.icon(g.origem === 'texto' ? 'chat' : 'mic', 14)} De onde saiu</span><div class="rl-de">${tre}</div><div class="tk-audio" data-tk-audio="${g.id}"></div>
      <button type="button" class="link" data-ver-origem="${g.id}">Abrir ${g.origem === 'texto' ? 'o texto' : 'o áudio e a transcrição'}</button></div>`;
  },
  /* Player do original dentro do formulário da tarefa (só dos áudios citados; sem citação, todos) */
  montarOrigem(m, x) {
    const cx = m.el.querySelector('[data-tk-audio]'), bt = m.el.querySelector('[data-ver-origem]');
    if (bt) bt.addEventListener('click', () => { m.close(); Actions.gvOpen({ id: bt.dataset.verOrigem }); });
    if (!cx) return;
    const [g, i] = this.achar(x.audioId, x.audioItem); if (!g || g.origem === 'texto') return;
    if (!g.audio) { cx.innerHTML = '<p class="muted small">O áudio foi apagado; a transcrição continua.</p>'; return; }
    if (Gravador.deFora(g)) { cx.innerHTML = '<p class="muted small">O áudio está no aparelho onde foi gravado ou recebido.</p>'; return; }
    const cit = new Set(((i && i.trechos) || []).map(t => t.fonte)), ps = g.partes.filter(p => !p.texto && (!cit.size || !g.partes.some(q => !q.texto && cit.has(q.n + 1)) || cit.has(p.n + 1)));
    Promise.all(ps.map(p => AudioDB.get('partes', [g.id, p.n]).then(a => [p, a]))).then(l => {
      cx.innerHTML = '';
      l.forEach(([p, a]) => { if (!a || !a.blob) return; const u = URL.createObjectURL(a.blob), el = document.createElement('audio'); el.controls = true; el.preload = 'none'; el.src = u; el.setAttribute('aria-label', this.rotulo(g, p.n + 1)); cx.append(el); });
    });
  },
};

Object.assign(Actions, {
  pcTudo({ id }) { const g = Gravador.find(id); if (!g) return; const l = Pacote.marcados(g); if (!l.length) return; Pacote.aprovar(g, l); Pacote.salvar(); Pacote.aviso(g, l); },
  pcAprovar({ id, it }) { const [g, i] = Pacote.achar(id, it); if (!i || i.aplicado) return; Pacote.aprovar(g, [i]); Pacote.salvar(); Pacote.aviso(g, [i]); },
  pcEditar({ id, it }) { const [g, i] = Pacote.achar(id, it); if (i && !i.aplicado) Pacote.editar(g, i); },
  pcFora({ id, it }) { const [g, i] = Pacote.achar(id, it); if (!i || i.aplicado) return; i.fora = !i.fora; Pacote.salvar(); if (g.voz && i.fora && !Pacote.pendentes(g).length) UI.toast('Descartado. O áudio continua em Gravações.', 'ok', { label: 'Trazer de volta', onClick: () => { Actions.pcFora({ id, it }); Voz.janela(id); } }); },
  pcDia({ id, it, d }) { const [, i] = Pacote.achar(id, it); if (!i || i.aplicado) return; Object.assign(i, { data: d, pergunta: '', outraData: '', diaIncerto: false }); Pacote.salvar(); },
  pcVoltar({ id, it }) { const [g, i] = Pacote.achar(id, it); if (!i || !i.aplicado) return; Pacote.desfazer(g, [i]); Pacote.salvar(); UI.toast(`Desfeito: “${i.titulo}” voltou para a revisão.`); },
  pcDesfazer({ id }) {
    const g = Gravador.find(id); if (!g) return; const n = Pacote.aprovados(g).length;
    UI.confirm(`Tirar do app ${n > 1 ? `os ${n} itens que saíram daqui` : 'o item que saiu daqui'}, mesmo que você tenha mudado ou concluído depois?<br><small class="muted">O áudio, os textos e a lista de revisão continuam guardados.</small>`, () => { const h = Gravador.find(id); if (!h) return; Pacote.desfazer(h, Pacote.aprovados(h)); Pacote.salvar(); UI.toast(`Desfeito: ${U.plural(n, 'item voltou', 'itens voltaram')} para a revisão.`); }, { danger: true, okLabel: 'Desfazer' });
  },
});
