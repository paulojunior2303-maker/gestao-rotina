'use strict';
/* Capturar (botão "+" de todas as telas). Uma folha só, uma porta só: escrever, falar e anexar.
   - Um texto curto: abriu, escreveu, salvou (Enter). O texto é lido aqui mesmo, sem internet: datas ("amanhã", "sexta", "20/11"),
     horário ("às 15h"), duração ("30 min"), repetição ("toda segunda"), nomes da equipe e o tipo (Capture.tipo). O que não foi escrito não é cobrado.
   - Áudio, arquivo ou mais de um item: formam uma pilha (Pacote.pilha), lida pela IA como uma conversa só, e tudo passa pela revisão.
   type: 'imprevisto' (botão Imprevisto de Hoje) abre a mesma folha no imprevisto: começa AGORA e empurra de verdade as tarefas com horário
   e a rotina (Capture.plano), com "Desfazer". */
const Capture = {
  /* Texto comprido (colado) é conversa, não o nome de uma tarefa: vale a pena a IA ler */
  LONGO: 200,
  longo(t) { t = String(t || '').trim(); return t.length > this.LONGO || t.split('\n').filter(l => l.trim()).length > 3; },
  /* O que um texto digitado é. Só muda de tarefa quando o texto diz com clareza; a prévia mostra e deixa voltar para tarefa.
     p: o que Capture.parse leu; x: dia, horário e repetição que valem */
  tipo(txt, p, x) {
    const n = Capture.norm(txt).trim(), corta = re => txt.trim().replace(re, '').trim();
    const fb = /^feedback (?:com|para|pra|d[eoa])\s+([^:]{2,40}):\s*(\S[\s\S]*)$/i.exec(txt.trim());
    if (fb) return { kind: 'feedback', nome: 'Feedback', pessoa: p.who || fb[1].trim(), titulo: fb[2].trim() };
    const gasto = /\b(?:perd(?:i|emos)|gast(?:ei|amos)|tomou|levou|atrasou|custou|fi(?:quei|camos) parad[oa]s?|par(?:ei|amos))\b[^,.;]*(?:\d ?(?:min|h\b|hora)|\b(?:meia|uma|duas|tres) horas?)/.test(n);
    const imp = /^imprevisto\b\s*[:,.-]?\s*(?=\S)/i;
    if (!x.repeat && !(x.dueDate > U.today()) && (imp.test(txt.trim()) || (gasto && p.dur && !p.time))) return { kind: 'imprevisto', nome: 'Imprevisto', feito: gasto && !!p.dur, titulo: corta(imp) };
    if (x.dueDate && !x.repeat && /^(?:(?:reuniao|call|videochamada|compromisso|consulta|entrevista|audiencia|dentista|medic[oa]|aniversario|palestra|treinamento)\b|(?:almoco|cafe|jantar) com\b)/.test(n)) {
      const reuniao = /^(?:reuniao|call|videochamada)/.test(n);
      return { kind: 'compromisso', nome: reuniao ? 'Reunião' : 'Compromisso', reuniao, titulo: Capture.nomeEvento(txt, p).replace(/^compromisso\s*[:,-]?\s*(?=\S)/i, '') };
    }
    return { kind: 'tarefa', nome: 'Tarefa' };
  },
  /* Reunião e compromisso têm só dia e hora: repetição ou duração escritas continuam no nome, para não sumirem */
  nomeEvento: (txt, p) => p.repeat || p.dur ? Capture.obs(txt).txt.trim() : p.titulo,
  DURS: [[15, '15 min'], [30, '30 min'], [60, '1 h'], [120, '2 h']],
  WD: ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'],

  /* "segunda via", "quarta câmera", "a segunda visita": número de ordem, não dia da semana. Coisas (ORDEM) valem sempre;
     o que também cabe num dia (EVENTO: "sexta visita técnica", "sexta sala 3") só conta como ordem depois de artigo ou "minha", "outra"… */
  ORDEM: /^(?:vias?|vez|cameras?|lentes?|telas?|fontes?|placas?|caixas?|portas?|antenas?|baterias?|gravadora|partes?|etapas?|fases?|tarefas?|opcao|opcoes|versao|copia|remessa|parcelas?|linha|pagina|fileira|prateleira|semana|quinzena|tentativa|chamada|proposta|nota|pessoa|chance|mao)$/,
  EVENTO: /^(?:unidade|loja|torre|sala|rua|visitas?|reuniao|entrega|vistoria|instalacao|manutencao|ligacao|conversa|turma|equipe|revisao|cobranca|consulta|aula|prova)$/,
  norm: s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(),

  /* Leitor de datas (regra: nunca interpretar em silêncio). Devolve o que entendeu e, à parte, o que não entendeu:
     { date, time, dur, who, repeat, repeatDias, titulo, nao, … }. O que foi entendido sai do nome da tarefa ("titulo");
     o que parece data ou hora e não foi usado vai em "nao", para a prévia destacar. Marcas para a prévia:
     diaHoje (escreveu o dia da semana de hoje), proxima, anoQueVem (dd/mm que já passou), madrugada ("às 3h"). */
  NUM: { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, quinze: 15, vinte: 20, trinta: 30 },
  MES: ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'],
  /* agora: minuto a partir do qual se conta "daqui a 2 horas" (captura externa: a hora em que a mensagem foi mandada) */
  parse(text, base = U.today(), agora = U.nowMin()) {
    const orig = String(text || '').normalize('NFC').replace(/\s+/g, ' ').trim();
    let t = orig.split('').map(c => Capture.norm(c)[0] || ' ').join('');   // mesma posição letra a letra: dá para achar o trecho no original
    const out = {}, usados = [];
    const N = '(\\d{1,3}|' + Object.keys(Capture.NUM).join('|') + ')', num = s => Capture.NUM[s] || +s;
    const DIA = '(?:segunda|terca|quarta|quinta|sexta|sabado|domingo)', FEIRA = '(?:[ -]feira)?', MESES = Capture.MES.join('|');
    const PRE = '(?:\\b(?:a partir d[eoa]|antes d[eoa]|ainda|ate(?: [oa])?|para(?: [oa])?|pr[ao]|n[oa]|em|d[eoa]|nest[ea]|ness[ea]|est[ea]|ess[ea]|pel[oa]) )?';
    /* Usa o primeiro trecho que a função aceitar e o risca do texto, para nenhuma outra regra ler de novo */
    const usar = (re, fn) => {
      for (const m of t.matchAll(new RegExp(re, 'g'))) {
        if (fn(m) === false) continue;
        usados.push([m.index, m.index + m[0].length]);
        t = t.slice(0, m.index) + '|'.repeat(m[0].length) + t.slice(m.index + m[0].length);
        return true;
      }
      return false;
    };
    const ordem = (antes, depois) => Capture.ORDEM.test(depois) || (Capture.EVENTO.test(depois) && /^(?:a|as|da|pela|uma|minha|sua|nossa|essa|esta|outra)$/.test(antes));
    const vizinhos = m => [(t.slice(0, m.index).match(/(\w+) $/) || [])[1] || '', (t.slice(m.index + m[0].length).match(/^ (\w+)/) || [])[1] || ''];
    const wd = s => Capture.WD.indexOf(s.replace(/s$/, ''));
    const proximoDia = (d, k = base) => { while (U.weekday(k) !== d) k = U.addDays(k, 1); return k; };
    const valida = (y, mo, d) => mo >= 1 && mo <= 12 && d >= 1 && d <= +U.monthEnd(`${y}-${U.pad(mo)}`).slice(8, 10) ? `${y}-${U.pad(mo)}-${U.pad(d)}` : null;
    const hm = (h, mi, parte) => {
      h = +h; mi = +(mi || 0);
      if ((parte === 'tarde' || parte === 'noite') && h < 12) h += 12;
      return h <= 23 && mi <= 59 ? `${U.pad(h)}:${U.pad(mi)}` : null;
    };

    // "daqui a 2 horas", "daqui a 30 min"
    usar(`\\b(?:daqui a|daqui|dentro de) (?:un?s |umas )?(?:${N} ?(h|hs|horas?|min|mins|minutos?)|(meia hora))\\b`, m => {
      const n = agora + (m[3] ? 30 : num(m[1]) * (m[2][0] === 'h' ? 60 : 1));
      out.date = U.addDays(base, Math.floor(n / 1440)); out.time = U.fromMin(n % 1440);
    });

    // Repetição ("todo dia", "toda segunda e quarta", "todo mês", "todo dia 5")
    let repDias = null;
    const rep = r => () => { out.repeat = r; };
    usar(`\\b(?:tod[oa]s?(?: [oa]s)?|cada|aos|nos|nas|as) ${DIA}s?${FEIRA}(?:(?:, | e |, e )${DIA}s?${FEIRA})*(?! ?\\w*via)`, m => {
      const l = m[0].match(new RegExp(DIA + 's?', 'g')), todo = /^(?:tod|cada)/.test(m[0]);
      if (!todo && !/s$/.test(l[0])) return false;   // "as segunda" não é repetição; "às segundas" é
      if (l.length === 1 && !/s$/.test(l[0]) && ordem('', vizinhos(m)[1])) return false;
      repDias = [...new Set(l.map(wd))].sort();
    }) || usar('\\b(?:de |d[ao] )?(?:segunda|seg)(?:-feira)? (?:a|ate) (?:a )?(?:sexta|sex)(?:-feira)?\\b', () => { repDias = [1, 2, 3, 4, 5]; })
      || usar('\\btodos?(?: os)? (?:fim|fins|final|finais) de semana\\b', () => { repDias = [0, 6]; })
      || usar('\\b(?:(?:em )?todos?(?: os)? dias? (?:util|uteis)|(?:nos|em) dias uteis|cada dia util)\\b', rep('diaria'))
      || usar('\\btodo dia (?=\\d{1,2}\\b(?! ?(?:h|:|/)))|\\b(?:todo mes|mensalmente|todos os meses)\\b', rep('mensal'))
      || usar('\\b(?:todos os dias|todo (?:santo )?dia|diariamente|cada dia)\\b(?! \\d{1,2}\\b(?! ?[h:]))', rep('todo'))
      || usar('\\b(?:a cada (?:2|duas) semanas|a cada (?:15|quinze) dias|quinzenalmente|quinzenal)\\b', rep('quinzenal'))
      || usar('\\b(?:toda semana|todas as semanas|semanalmente)\\b', rep('semanal'));
    if (repDias) { out.repeat = repDias.length === 1 ? 'semanal' : repDias.length === 7 ? 'todo' : 'dias'; if (out.repeat === 'dias') out.repeatDias = repDias; }

    // Data: vale a primeira regra que servir
    const outroMes = (d, mk) => { for (let i = 0; i < 4; i++, mk = U.addMonths(mk, 1)) { const [y, mo] = mk.split('-').map(Number), k = valida(y, mo, d); if (k && k >= base) return k; } return null; };
    const diaMes = (d, mo, ano) => {
      let y = ano ? +ano : +base.slice(0, 4); if (y < 100) y += 2000;
      let k = valida(y, mo, d) || (!ano && valida(y + 1, mo, d));
      if (!k) return false;
      if (!ano && k < base) { const prox = valida(y + 1, mo, d); if (prox) { if (U.diffDays(k, base) <= 120) out.anoQueVem = k; k = prox; } }
      out.date = k;
    };
    if (!out.date) {
      usar('\\b(?:para |pra )?depois de amanha\\b', () => { out.date = U.addDays(base, 2); })
      || usar(PRE + '\\bamanha\\b', () => { out.date = U.addDays(base, 1); })
      || usar(PRE + '\\bhoje\\b', () => { out.date = base; })
      || usar(`\\b(?:daqui a|daqui|dentro de|em) (?:uns |umas )?${N} (dias? uteis|dia util|dias?|semanas?|mes(?:es)?)\\b`, m => {
        const n = num(m[1]); let k = base;
        if (/ute|util/.test(m[2])) for (let i = 0; i < Math.min(n, 400); i++) k = D.nextWorkday(k);
        else if (m[2][0] === 'd') k = U.addDays(base, n);
        else if (m[2][0] === 's') k = U.addDays(base, n * 7);
        else { const mk = U.addMonths(base.slice(0, 7), n); k = `${mk}-${U.pad(Math.min(+base.slice(8, 10), +U.monthEnd(mk).slice(8, 10)))}`; }
        out.date = k;
      })
      || usar(`${PRE}(?:\\bdia )?\\b(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?\\b(?!/)`, m => diaMes(+m[1], +m[2], m[3]))
      || usar(`${PRE}(?:\\bdia )?\\b(\\d{1,2}|primeiro) de (${MESES})(?: de (\\d{4}))?\\b`, m => diaMes(m[1] === 'primeiro' ? 1 : +m[1], Capture.MES.indexOf(m[2]) + 1, m[3]))
      || usar(PRE + `(?:\\bproxim[oa] )?\\b(${DIA})${FEIRA}(?: (que vem|proxim[oa]|passad[oa]|da semana que vem|da proxima semana|da outra semana|agora))?\\b`, m => {
        const d = wd(m[1]), [antes, depois] = vizinhos(m), fds = d === 0 || d === 6;
        const pre = m[0].slice(0, m[0].indexOf(m[1])).trim().split(' ').pop();
        if (!fds && !/-feira| feira/.test(m[0]) && !m[2] && ordem(pre || antes, depois)) return false;
        const qual = (m[2] || '') + (/proxim[oa] /.test(m[0].slice(0, m[0].indexOf(m[1]))) ? ' proxima' : '');
        if (/passad/.test(qual)) { let k = U.addDays(base, -1); while (U.weekday(k) !== d) k = U.addDays(k, -1); out.date = k; return; }
        if (/semana/.test(qual)) { out.date = proximoDia(d, U.addDays(U.weekStart(base), 7)); return; }
        const outra = /que vem|proxim/.test(qual);
        out.date = proximoDia(d, outra ? U.addDays(base, 1) : base);
        if (outra) out.proxima = U.weekday(base) !== d; else if (out.date === base) out.diaHoje = true;
      })
      || usar(PRE + '\\b(?:semana que vem|proxima semana)\\b', () => { out.date = U.addDays(U.weekStart(base), 7); })
      || usar(`\\b(?:(?:ate|para|pra|no|em) (?:o )?)?dia (\\d{1,2})(?: (?:do mes que vem|do proximo mes|(deste mes)))?\\b(?! ?(?:h|:|/))`, m => {
        const mk = base.slice(0, 7), k = outroMes(+m[1], /que vem|proximo/.test(m[0]) ? U.addMonths(mk, 1) : mk);
        if (!k) return false; out.date = k;
      })
      || (out.repeat === 'mensal' && usar('(?<=\\|)\\d{1,2}\\b', m => { const k = outroMes(+m[0], base.slice(0, 7)); if (!k) return false; out.date = k; }))
      || usar('(?<!\\b(?:d[eoa]|fim) )\\b(?:anteontem|ontem)\\b', m => { out.date = U.addDays(base, m[0] === 'ontem' ? -1 : -2); });   // "relatório de ontem" é o nome da tarefa
      if (!out.date) usar('\\b(?:neste |nesse |no |este )?(?:fim|final) de semana\\b', () => { out.date = proximoDia(6); });
    }
    if (out.repeat && !out.date) {
      out.date = repDias ? [0, 1, 2, 3, 4, 5, 6].map(i => U.addDays(base, i)).find(k => repDias.includes(U.weekday(k)))
        : out.repeat === 'diaria' && !D.isWorkday(base) ? D.nextWorkday(base) : base;
      out.inicioLivre = true;   // a pessoa não escreveu quando começa
    }

    // Horário: "das 14h às 15h30", "às 15h", "às 3 da tarde", "15:30", "meio-dia"
    const H1 = '(\\d{1,2})(?:(?:h|:) ?(\\d{2})(?!\\d))?', PARTE = '(?: da (manha|tarde|noite|madrugada))?';
    const SEGUE = `(?=$| ?[,.;:!?)|-]| (?:da (?:manha|tarde|noite|madrugada)|de|do|da|com|no|na|em|para|pra|pro|e|ou|por|uns|umas|leva|vai|sobre|${DIA}|\\||\\())`;
    if (!out.time) {
      const faixa = (a, b) => { if (!a || !b || U.toMin(b) <= U.toMin(a)) return false; out.time = a; out.dur = U.toMin(b) - U.toMin(a); };
      const poe = (h, mi, parte, escrito) => { const v = hm(h, mi, parte); if (!v) return false; out.time = v; if (!parte && +h >= 1 && +h <= 5 && !/^0/.test(escrito)) out.madrugada = true; };
      usar(`\\b(?:das|de) ${H1} ?(?:h|hs|horas)? (?:as|ate as|ate|a) ${H1} ?(?:h|hs|horas)?\\b(?= ?(?:$|[^\\w ])| \\D)`, m => (/^de /.test(m[0]) && !/[h:]|horas/.test(m[0])) ? false : faixa(hm(m[1], m[2]), hm(m[3], m[4])))
      || usar(`\\b(\\d{1,2})(?:h|:)(\\d{2})? ?(?:as|ate|a|-) ?(\\d{1,2})(?:h|:)(\\d{2})?\\b`, m => faixa(hm(m[1], m[2]), hm(m[3], m[4])))
      || usar('\\b(?:ao |ate (?:o )?|pro |para o )?meio[ -]dia(?: e (meia))?\\b', m => { out.time = m[1] ? '12:30' : '12:00'; })
      || usar('\\b(?:a )?meia[ -]noite\\b', () => { out.time = '00:00'; if (out.date) out.meiaNoite = true; })
      || usar(`\\b(?:a partir das|ate as|ate|para as|pras|la pelas|pelas|umas|por volta das|as|a) ${H1}(?: ?(h|hs|horas?)\\b)?(?: e (meia)\\b)?${PARTE}`, m => {
        const claro = m[2] || m[3] || m[4] || m[5];
        if (/^(?:a|umas|ate) /.test(m[0]) && !claro) return false;
        if (/^umas/.test(m[0]) && !m[2] && !m[5]) return false;   // "umas 2 horas" é duração
        // "trocar as 3 câmeras" não é horário: sem "h" nem acento, só vale no fim da frase ou antes de ligação
        if (!claro && !/^às/i.test(orig.slice(m.index)) && !new RegExp('^' + SEGUE).test(t.slice(m.index + m[0].length))) return false;
        return poe(m[1], m[2] || (m[4] ? 30 : 0), m[5], m[1]);
      })
      || usar(`\\b(\\d{1,2})(?:h|:)?(\\d{2})? ?(?:h|horas)? da (manha|tarde|noite|madrugada)\\b`, m => poe(m[1], m[2], m[3], m[1]))
      || usar('\\b(\\d{1,2}):(\\d{2})\\b(?!:)', m => poe(m[1], m[2], '', '0'));
    }
    // Duração: "30 min", "meia hora", "levar 2h", "1 hora e meia"
    if (!out.dur) {
      const DP = '(?:, )?(?:\\b(?:vai levar|vai durar|deve levar|leva|levar|dura|durante|por|cerca de|mais ou menos|coisa de|com|de) )?(?:un?s |umas )?';
      const poeDur = n => { if (!(n > 0 && n <= 720)) return false; out.dur = n; };
      const cada = m => /\ba cada $/.test(t.slice(0, m.index)) ? false : null;
      usar(DP + '\\bmeia hora\\b', m => cada(m) ?? poeDur(30))
      || usar(DP + '\\b(\\d{1,3}) ?(?:min|mins|minutos?)\\b', m => cada(m) ?? poeDur(+m[1]))
      || usar(DP + '\\b(\\d{1,2}|uma|duas|tres) horas?(?: e (meia)| e (\\d{1,2})(?: ?min(?:utos)?)?)?\\b', m => cada(m) ?? poeDur(num(m[1]) * 60 + (m[2] ? 30 : +(m[3] || 0))))
      || usar('(?:, )?\\b(?:vai levar|vai durar|deve levar|leva|levar|dura|durante|por|cerca de|mais ou menos|coisa de|uns|umas) (?:uns |umas )?(\\d{1,2}) ?hs?(\\d{2})?\\b', m => poeDur(+m[1] * 60 + +(m[2] || 0)));
    }
    if (!out.time) usar('\\b(\\d{1,2})h(\\d{2})?\\b', m => { const v = +m[1] >= 6 && hm(m[1], m[2]); if (!v) return false; out.time = v; });

    // Pessoa da equipe citada no texto (nome completo primeiro, depois o primeiro nome). O nome continua no texto
    const limpo = Capture.norm(orig), has = n => n && new RegExp(`\\b${Capture.norm(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(limpo);
    const names = D.techNames();
    out.who = names.find(has) || names.find(n => has(n.split(' ')[0]));
    if (!out.who) delete out.who;

    // O que parece data ou hora e não foi usado
    const nao = [];
    const DUV = new RegExp(['(?:de )?\\b(?:anteontem|ontem|hoje|amanha)\\b', '\\b(?:toda |a |de |da |na |pela )(?:manha|tarde|noite|madrugada)\\b', '\\b(?:mais tarde|logo mais|cedinho|cedo)\\b',
      // "quando" vago: não é dia nenhum, e a pessoa precisa saber que vai para a Caixa de entrada ("quando der erro" é outra coisa)
      '\\bquando (?:(?:eu |voce |a gente )?(?:puder|conseguir)|(?:eu )?(?:tiver|sobrar) (?:um )?(?:tempo|tempinho)|for possivel|possivel|der(?: tempo)?)\\b(?! (?:erro|problema|defeito|falha|pau|ruim|certo|errado|alarme|queda|sinal))',
      '\\b(?:assim|logo) que (?:der|puder|possivel|for possivel)\\b', '\\b(?:(?:qualquer|algum|outro) dia(?: desses)?|um dia desses)(?=$| ?[,.;!?])', '\\b(?:qualquer|outra|uma) hora(?: dess?as)?(?=$| ?[,.;!?])',
      '\\b(?:em breve|sem pressa|mais (?:pra|para a?) ?frente)\\b', '\\b(?:depois|antes) d[oa] (?:almoco|cafe|jantar|expediente|servico|trabalho|feriado|natal|ano novo|carnaval)\\b', '\\b(?:depois|logo)(?=$| ?[,.;!?])',
      '\\b(?:n?o )?(?:fim|final|comeco|inicio|meio) d[eoa] (?:dia|mes|semana|ano|expediente|tarde|manha)\\b', '\\b(?:semana|mes|ano|quinzena) (?:que vem|passad[oa]|seguinte|retrasad[oa])\\b', '\\bproxim[oa]s? (?:\\w+ )?(?:dias?|semanas?|mes(?:es)?|ano|quinzena)\\b',
      '\\bdaqui(?: a)?(?: \\w+){1,2}', `\\ba cada ${N}? ?(?:dias?|semanas?|mes(?:es)?|horas?|h|min(?:utos)?)\\b`, `\\b${N} vezes (?:por|ao|na) (?:dia|semana|mes)\\b`, '\\btod[oa]s?(?: [oa]s)? (?:dias?|semanas?|mes(?:es)?|anos?)\\b',
      '\\bdia \\d{1,2}\\b', '\\b\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?\\b', '\\b(?:as )?\\d{1,2}(?:h(?:\\d{2})?|:\\d{2})\\b', `\\b\\d{1,2} de (?:${MESES})\\b`].join('|'), 'g');
    for (const m of t.matchAll(DUV)) nao.push([m.index, m.index + m[0].length]);
    for (const m of t.matchAll(new RegExp(`\\b${DIA}${FEIRA}`, 'g'))) if (!nao.some(([a, z]) => m.index < z && m.index >= a) && !ordem(...vizinhos(m))) nao.push([m.index, m.index + m[0].length]);
    out.nao = nao.sort((a, b) => a[0] - b[0]).map(([a, z]) => orig.slice(a, z).trim());

    // Nome limpo: sem os trechos entendidos (eles já aparecem na data, no horário e na repetição)
    let nome = '', pos = 0;
    for (const [a, z] of usados.sort((x, y) => x[0] - y[0])) { nome += orig.slice(pos, a) + '\u0001'; pos = z; }
    nome += orig.slice(pos);
    if (usados.length) {
      nome = nome.replace(/[(\[]\s*\u0001[\s\u0001]*[)\]]/g, '\u0001').replace(/(?:\s*[,;–-])?\s*\u0001[\s\u0001]*(?=[,.;:!?]|$)/g, '').replace(/^\s*\u0001[\s\u0001]*/, '').replace(/[\s\u0001]*\u0001[\s\u0001]*/g, ' ')
        .replace(/\s+/g, ' ').replace(/^[\s,.;:–-]+|[\s,;:–-]+$/g, '').replace(/\s(?:e|ou|de|do|da|para|pra|pro|no|na|em|até|ate|às|as|a partir)$/i, '').trim();
      if (nome && /^\p{Lu}/u.test(orig)) nome = nome[0].toUpperCase() + nome.slice(1);
    }
    out.titulo = /[\p{L}\p{N}]{2}/u.test(nome) ? nome : orig;
    return out;
  },

  /* O que a tarefa vai ser, com avisos para a prévia. k: dia escolhido no Calendário/Agenda; esc: o que a pessoa tocou na prévia ({ date, time }).
     Data do texto > dia escolhido (se não for hoje) > hoje, quando há horário ou repetição > Caixa de entrada.
     Horário que já passou nunca é salvo calado: vai para amanhã (ou para a próxima vez) e a prévia diz; quem quer atrasada de propósito toca em "Hoje mesmo". */
  /* rep: o que foi tocado em "Repetir" ({ repeat, dias }); vale mais que o texto */
  /* "…, observação: levar o contrato": o que vem depois é a observação, não o nome. Precisa de pontuação antes ou de dois-pontos depois:
     "fazer observação técnica" continua sendo o nome */
  obs(text) {
    const m = /^(.*?\S.*?)(?:\s*[,;.\n]\s*(?:com a |com |e a |na )?(?:observaç(?:ão|ões)|observac(?:ao|oes)|obs)\b\s*[:,.-]?|\s+(?:com a |com )?(?:observaç(?:ão|ões)|observac(?:ao|oes)|obs)\s*:)\s*(\S[\s\S]*)$/i.exec(text || '');
    return m ? { txt: m[1], obs: m[2].trim() } : { txt: text, obs: '' };
  },
  /* ref: { dia, min } em que a mensagem foi mandada (captura externa): "amanhã" e "hoje" são contados dali */
  ler(tudo, k, esc, rep, ref) {
    const { txt: text, obs } = Capture.obs(tudo);
    const t = U.today(), am = U.addDays(t, 1), base = ref && ref.dia < t ? ref.dia : t, p = Capture.parse(text, base, ref ? ref.min : undefined), avisos = [];
    if (p.inicioLivre && p.date < t) { const h = Capture.parse(text, t); p.date = h.date; }   // repetição mandada em outro dia: começa na próxima vez, não atrasada
    if (rep) {
      if (p.inicioLivre) delete p.date;   // o dia vinha da repetição escrita, que foi trocada
      delete p.repeatDias; p.repeat = rep.repeat; if (rep.repeat === 'dias') p.repeatDias = rep.dias;
      if (rep.repeat) p.date = Tasks.primeiroDia(p.date || (k && k !== t ? k : t), rep.repeat, rep.dias);
    }
    const x = { dueDate: p.date || (k && k !== t ? k : p.time ? base : p.repeat ? t : ''), dueTime: p.time || '', dur: p.dur || (p.time ? 30 : 0), responsible: p.who || '', repeat: p.repeat || '' };
    if (p.repeatDias) x.repeatDias = p.repeatDias;
    const dia = d => Capture.dia(d), as = x.dueTime ? ` às ${x.dueTime}` : '';
    if (esc) {
      if (esc.date) x.dueDate = esc.date; if (esc.time) x.dueTime = esc.time;
      const atras = x.dueDate && (x.dueDate < t || (x.dueDate === t && x.dueTime && U.toMin(x.dueTime) < U.nowMin()));
      avisos.push({ msg: `Trocado por você${atras ? ': entra como atrasada' : ''}.`, ops: [{ rot: 'Voltar ao que escrevi', volta: true }] });
    } else {
      const wdN = U.WD[U.weekday(t)].toLowerCase(), curto = wdN.replace('-feira', '');
      const passou = x.dueDate === t && x.dueTime && U.toMin(x.dueTime) < U.nowMin();
      if (passou && x.repeat) {
        x.dueDate = Tasks.nextDue({ ...x, dueDate: t });
        avisos.push({ msg: `${x.dueTime} de hoje já passou: começa ${dia(x.dueDate)}.`, ops: [{ rot: 'Começar hoje', date: t }] });
      } else if (passou && p.diaHoje) {
        x.dueDate = U.addDays(t, 7);
        avisos.push({ msg: `Hoje é ${wdN}, mas ${x.dueTime} já passou: vai para a próxima ${curto}.`, ops: [{ rot: 'Amanhã' + as, date: am }, { rot: 'Hoje mesmo', date: t }] });
      } else if (passou) { x.dueDate = am; avisos.push({ msg: `${x.dueTime} de hoje já passou, então vai para amanhã.`, alerta: true, ops: [{ rot: 'Hoje mesmo', date: t }] }); }
      else if (x.dueDate && x.dueDate < t) avisos.push({ msg: 'Esse dia já passou: entra como atrasada.', alerta: true, ops: [{ rot: 'Hoje', date: t }, { rot: 'Amanhã', date: am }] });
      else if (p.diaHoje && !x.repeat) avisos.push({ msg: `Hoje é ${wdN}.`, ops: [{ rot: `${/^[ds]/.test(curto) && U.weekday(t) % 6 === 0 ? 'Próximo' : 'Próxima'} ${curto}, ${U.fmtShort(U.addDays(t, 7))}`, date: U.addDays(t, 7) }] });
      else if (p.proxima) avisos.push({ msg: 'É a mais perto.', ops: [{ rot: `A seguinte, ${U.fmtShort(U.addDays(x.dueDate, 7))}`, date: U.addDays(x.dueDate, 7) }] });
      if (p.anoQueVem) avisos.push({ msg: `${U.fmtShort(p.anoQueVem)} já passou neste ano: vai para ${x.dueDate.slice(0, 4)}.`, ops: [{ rot: `${U.fmtDate(p.anoQueVem)} (atrasada)`, date: p.anoQueVem }] });
      if (p.madrugada && x.dueTime) avisos.push({ msg: `${x.dueTime} é de madrugada.`, ops: [{ rot: U.fromMin(U.toMin(x.dueTime) + 720), time: U.fromMin(U.toMin(x.dueTime) + 720) }] });
    }
    return { x, obs, tipo: Capture.tipo(tudo, p, x), titulo: p.titulo, nao: p.nao, avisos, durPadrao: !!x.dueTime && !p.dur };
  },
  destino(text, k, esc, rep, ref) { return Capture.ler(text, k, esc, rep, ref).x; },
  /* "hoje", "amanhã", "ontem" ou "sexta, 13/11" */
  dia(k) { const n = U.diffDays(U.today(), k); return n === 0 ? 'hoje' : n === 1 ? 'amanhã' : n === -1 ? 'ontem' : `${U.WD[U.weekday(k)].replace('-feira', '').toLowerCase()}, ${U.fmtShort(k)}`; },
  /* Data por extenso, com começo e fim: "amanhã, quinta-feira, 12 de novembro, das 10:00 às 10:30" */
  extenso(x) {
    if (!x.dueDate) return 'Caixa de entrada';
    const d = U.parse(x.dueDate), n = U.diffDays(U.today(), x.dueDate), fim = Cal.fimTarefa(x);
    return `${n === 0 ? 'hoje, ' : n === 1 ? 'amanhã, ' : n === -1 ? 'ontem, ' : ''}${U.WD[d.getDay()].toLowerCase()}, ${d.getDate()} de ${U.MONTHS[d.getMonth()].toLowerCase()}${x.dueDate.slice(0, 4) !== U.today().slice(0, 4) ? ` de ${d.getFullYear()}` : ''}${x.dueTime ? (fim ? `, das ${x.dueTime} às ${fim}` : `, às ${x.dueTime}`) : ''}`;
  },
  /* O dia (e a hora) da tarefa em poucas letras (avisos e título da janela): "Caixa de entrada" ou "amanhã, 12/11, às 10:00" */
  onde(x) {
    if (!x.dueDate) return 'Caixa de entrada';
    const n = U.diffDays(U.today(), x.dueDate);
    const dia = n === 0 ? 'hoje' : n === 1 ? 'amanhã' : n === -1 ? 'ontem' : U.WD[U.weekday(x.dueDate)].replace('-feira', '').toLowerCase();
    return `${dia}, ${U.fmtShort(x.dueDate)}${x.dueTime ? `, às ${x.dueTime}` : ''}`;
  },

  /* Texto do "+" guardado no aparelho enquanto a pessoa vai cadastrar a chave da IA: volta na próxima vez que o "+" abrir. Ler apaga */
  RASC: 'ff-cap-rascunho' + CANAL_SUF,
  guardarRascunho(t) { try { if (t) localStorage.setItem(this.RASC, t); return !!t; } catch (e) { return false; } },
  rascunho() { try { const t = localStorage.getItem(this.RASC) || ''; localStorage.removeItem(this.RASC); return t; } catch (e) { return ''; } },
  /* Abre a anotação rápida. type: 'imprevisto' abre direto no imprevisto; sem type é tarefa. k: dia escolhido no Calendário/Agenda */
  aberta: null,   // folha aberta: { m, relogio, receber }
  relogio() { if (this.aberta) this.aberta.relogio(); },
  /* Compartilhado do Android: entra na folha aberta; sem folha, abre uma */
  receber({ arquivos = [], texto = '' }) { if (!this.aberta) this.open({ pilha: true }); this.aberta.receber(arquivos, texto); },
  /* Veio de fora (js/externa.js): um texto só preenche a folha; mais de um item, áudio ou foto vão para a pilha. Folha já em uso: soma na pilha */
  externa({ veio, itens }, { link = '' } = {}) {
    const um = itens.length === 1 && itens[0].texto;
    if (um && (!this.aberta || this.aberta.vazia())) return this.open({ texto: um, veio, link });
    if (!this.aberta) this.open({ pilha: true });
    this.aberta.somar(itens.map(i => ({ ...i, veio })));
  },
  open({ type, k, texto = '', gravar = false, pilha = false, veio = null, link = '' } = {}) {
    if (this.aberta) this.aberta.m.close();
    const t = U.today(); k = k || t;
    if (!texto && type !== 'imprevisto' && !pilha) texto = Capture.rascunho();
    const st = { type: type === 'imprevisto' ? 'imprevisto' : 'tarefa', dur: 30, det: false, who: '', oprio: 'urgente', obs: '', soTarefa: false, rep: null, reps: false, touched: {}, veio, original: texto };
    const ref = () => Externa.ref(st.veio);
    const btn = (attr, v, label, on) => `<button type="button" class="cap-chip ${on ? 'on' : ''}" data-${attr}="${v}" aria-pressed="${on}">${label}</button>`;

    // Tarefa: o que o app entendeu, antes de salvar: dia por extenso, começo e fim, repetição, nome que vai ficar, avisos e o que não foi entendido
    const lidoHtml = () => {
      const r = Capture.ler(ta.value, k, st.esc, st.rep, ref()), x = r.x, tp = st.soTarefa ? { kind: 'tarefa' } : r.tipo;
      const volta = `<div><button type="button" class="link cap-volta" data-sotarefa="1">Salvar como tarefa</button></div>`;
      if (tp.kind === 'imprevisto') return `<div class="cap-vai">${U.icon('alert', 14)} <span><strong>Imprevisto de hoje</strong>, ${tp.feito ? 'já resolvido' : 'em aberto'}<small>Nome: ${U.esc(tp.titulo)}</small></span></div>${volta}`;
      if (tp.kind === 'feedback') return `<div class="cap-vai">${U.icon('chat', 14)} <span><strong>Feedback com ${U.esc(tp.pessoa)}</strong>, de hoje<small>Registro: ${U.esc(tp.titulo)}</small></span></div>${volta}`;
      const ev = tp.kind === 'compromisso'; if (ev) Object.assign(r, { titulo: tp.titulo, durPadrao: false }), Object.assign(x, { dur: 0 });
      const extra = [x.dur ? U.fmtDur(x.dur) + (r.durPadrao ? ', duração padrão' : '') : '', x.repeat ? `repete ${Tasks.repeatLabel(x.repeat, x.repeatDias).toLowerCase()}` : '', x.responsible ? `quem faz: ${U.esc(x.responsible)}` : ''].filter(Boolean);
      return `<div class="cap-vai">${U.icon('calendar', 14)} <span>Vai para: <strong>${Capture.extenso(x)}</strong>${ev ? ` · <b class="cap-tp">${tp.nome}</b>` : ''}${extra.length ? ' · ' + extra.join(' · ') : ''}${r.titulo !== ta.value.replace(/\s+/g, ' ').trim() ? `<small>Nome: ${U.esc(r.titulo)}</small>` : ''}${r.obs ? `<small>Observação: ${U.esc(r.obs)}</small>` : ''}</span></div>
        ${r.avisos.map(a => `<div class="cap-av ${a.alerta ? 'alerta' : ''}"><span>${a.msg}</span>${a.ops.map(o => `<button type="button" class="cap-chip" data-esc="${o.volta ? '' : `${o.date || ''}|${o.time || ''}`}">${o.rot}</button>`).join('')}</div>`).join('')}
        ${r.nao.length ? `<div class="cap-nao">${U.icon('info', 14)} <span>Não entendi ${r.nao.map(n => `<mark>${U.esc(n)}</mark>`).join(', ')} como dia ou hora. Fica no nome da tarefa.</span></div>` : ''}${ev ? volta : ''}`;
    };
    // Imprevisto: só o que aconteceu e quanto tempo toma. O resto é opcional ("Acrescentar detalhes")
    const prevHtml = () => {
      const a = U.nowMin(), pl = Capture.plano(t, a, a + st.dur);
      return `${U.icon('clock', 14)} <span>Começa agora, das <strong>${U.fromMin(a)}</strong> às <strong>${U.fromMin(a + st.dur)}</strong>. ${pl.mudam.length ? `Novos horários:<ul class="cap-novos">${pl.mudam.slice(0, 4).map(i => `<li>${U.esc(i.title)}: <s>${U.fromMin(i.a)}</s> <strong>${U.fromMin(i.para)}</strong></li>`).join('')}</ul>${pl.mudam.length > 4 ? `e mais ${pl.mudam.length - 4}.` : ''}` : 'Nenhum horário precisa mudar.'}${pl.ficam.length ? `<br>Não muda (é compromisso): ${pl.ficam.map(f => `${U.esc(f.title)}, ${U.fromMin(f.a)}`).join(' · ')}.` : ''}</span>`;
    };
    const impHtml = () => {
      const det = st.det ? `<label class="cap-l" for="cap-who">Quem resolve?</label><input id="cap-who" class="cap-in" value="${U.esc(st.who)}" placeholder="Você ou alguém da equipe" list="cap-dl" autocomplete="off"><datalist id="cap-dl">${D.techNames().map(n => `<option value="${U.esc(n)}">`).join('')}</datalist>
        <label><span class="cap-l">Prioridade</span><select id="cap-oprio" name="priority" class="cap-sel">${UI.opts(H.prioOptions(), st.oprio)}</select></label>
        <label class="cap-l" for="cap-obs">Observação</label><textarea id="cap-obs" class="cap-obs" rows="1" placeholder="Opcional">${U.esc(st.obs)}</textarea>`
        : `<button type="button" class="link cap-det" data-det>Acrescentar detalhes</button>${st.who ? `<span class="muted small">Quem resolve: ${U.esc(st.who)}</span>` : ''}`;
      if (k !== t) return `<p class="muted small">O imprevisto fica registrado com a data de hoje. Para reservar um horário em ${U.fmtShort(k)}, use <strong>Encaixar na agenda</strong> no histórico de imprevistos (fim da tela Hoje), em Abertos.</p>${det}`;
      return `<span class="cap-l">Vai tomar quanto tempo?</span>
        <div class="cap-chips">${Capture.DURS.map(([v, l]) => btn('dur', v, l, st.dur === v)).join('')}${Capture.DURS.some(([v]) => v === st.dur) || !st.dur ? '' : btn('dur', st.dur, U.fmtDur(st.dur), true)}${btn('dur', 0, 'Só anotar', !st.dur)}</div>
        ${st.dur ? `<div class="cap-prev">${prevHtml()}</div>` : ''}
        ${det}`;
    };
    // Repetir: um chip que diz o que está valendo (do texto ou do toque) e abre as opções
    const repHtml = () => {
      const x = Capture.destino(ta.value, k, st.esc, st.rep, ref()), nome = x.repeat === 'dias' ? Tasks.repeatLabel('dias', x.repeatDias) : x.repeat ? Tasks.REPS.find(r => r[0] === x.repeat)[1] : 'Repetir';
      return `<button type="button" class="cap-chip cap-rep ${x.repeat ? 'on' : ''}" data-reps aria-expanded="${st.reps}">${U.icon('repeat', 15)}${nome}</button>
        ${st.reps ? `<div class="cap-chips">${Tasks.REPS.map(([v, l]) => btn('rep', v, l, x.repeat === v)).join('')}</div>${x.repeat === 'dias' ? Tasks.diasHtml(x.repeatDias) : ''}` : ''}`;
    };
    const outroHtml = () => st.type === 'imprevisto' ? '<button type="button" class="link" data-type="tarefa">É uma tarefa</button>' : '';
    const podeIA = IA.supported(), q = Pacote.pilha(() => { if (m.el.isConnected) paint(); });
    /* Vai para a IA: há pilha ou o texto é uma conversa inteira. Texto comprido sem chave continua sendo salvo como tarefa */
    const usaIA = () => st.type === 'tarefa' && podeIA && (!q.vazia() || (IA.ready() && Capture.longo(ta.value)));
    const ladoHtml = () => st.type !== 'tarefa' || !podeIA ? '' : `${Voz.pode() ? `<button type="button" class="cap-bt mic" data-voz ${Gravador.recording() ? 'disabled' : ''} aria-label="${Gravador.recording() ? 'Microfone em uso' : 'Falar'}">${U.icon('mic', 22)}<span>Falar</span></button>` : ''}
      <button type="button" class="cap-bt" data-add aria-label="Anexar áudio, foto ou arquivo">${U.icon('upload', 20)}<span>Anexar</span></button>`;
    const titulo = () => st.type === 'imprevisto' ? 'Registrar imprevisto' : k === t ? 'Capturar' : `Capturar em ${Capture.onde({ dueDate: k })}`;
    const saveLabel = () => st.type === 'imprevisto' ? 'Registrar' : usaIA() ? 'Entender e organizar' : 'Salvar';
    const ph = () => st.type === 'imprevisto' ? 'O que aconteceu? Ex.: câmeras offline no cliente X' : 'O que precisa fazer? Ex.: ligar para o cliente amanhã às 10h';

    // Com a janela aberta o tempo passa: a prévia acompanha (vale sempre a hora de registrar)
    const rel = setInterval(() => { const c = m.el.querySelector('.cap-prev'); if (c) c.innerHTML = prevHtml(); lido(); }, 5000);
    const m = UI.modal({
      title: k === t ? 'Capturar' : 'Capturar em', onClose: () => { clearInterval(rel); this.aberta = null; if (!st.foi) sair(); },
      body: `<div class="cap">
        <div class="cap-aviso"></div>
        <div class="cap-veio" hidden></div>
        <div class="cap-linha"><textarea id="cap-t" class="cap-text" rows="2" enterkeyhint="done" placeholder="${ph()}" aria-label="O que precisa fazer?" aria-describedby="cap-lido"></textarea><div class="cap-lado"></div></div>
        <div class="cap-pilha"></div>
        <div class="cap-junta"></div>
        <div class="cap-lido" id="cap-lido" aria-live="polite"></div>
        <div class="cap-reps"></div>
        <div class="cap-opts"></div>
        <div class="form-error" hidden></div>
        <div class="cap-outro"></div>
      </div>`,
      footer: `<button type="button" class="btn primary cap-salvar" data-save>Salvar</button>`,
    });
    const $ = s => m.el.querySelector(s);
    const ta = $('#cap-t');
    const rep = () => { const c = $('.cap-reps'); c.hidden = st.type !== 'tarefa' || usaIA() || (!st.soTarefa && Capture.ler(ta.value, k, st.esc, st.rep, ref()).tipo.kind !== 'tarefa'); const h = c.hidden ? '' : repHtml(); if (c.dataset.h !== h) { c.dataset.h = h; c.innerHTML = h; } };
    const lido = () => { rep(); rodape(); const l = $('.cap-lido'); l.hidden = st.type !== 'tarefa' || usaIA(); if (!l.hidden) { const h = lidoHtml(); if (l.dataset.h !== h) { l.dataset.h = h; l.innerHTML = h; } } };
    // Botão final e, quando há texto escrito junto de uma pilha ou texto comprido, a outra saída
    const rodape = () => {
      const b = $('[data-save]'), l = saveLabel(); if (b.textContent !== l) b.textContent = l;
      const tx = ta.value.trim(), h = st.type !== 'tarefa' || !podeIA || !tx ? '' : usaIA() && q.vazia() ? '<button type="button" class="link" data-simples>Salvar como uma tarefa só</button>' : `<button type="button" class="link" data-junta>${U.icon('plus', 15)} Pôr na pilha e juntar mais</button>`;
      const c = $('.cap-junta'); if (c.dataset.h !== h) { c.dataset.h = h; c.innerHTML = h; }
    };
    /* Fechou com coisas na pilha (ou falando): guarda e lê, sem perguntar. Nada entra no app sem a revisão */
    const sair = async () => {
      if (q.vazia()) {
        if (st.veio && ta.value.trim()) { const p = { veio: st.veio, itens: [{ texto: st.original }] }; UI.toast('A mensagem do WhatsApp não foi salva.', 'warn', { label: 'Abrir de novo', onClick: () => Capture.externa(p, { link }) }); }
        return q.limparFora();
      }
      const tx = ta.value.trim(); await q.parar(); if (tx) q.addTexto(tx, st.veio);
      const g = await q.guardar(k);
      UI.toast('Guardado em Gravações para você revisar.', 'ok', { label: 'Descartar', feito: 'Descartado.', onClick: () => { const h = Gravador.find(g.id); if (h) { h.descartada = true; Gravador.excluir(h); } } });
    };
    const mandar = async (b, depois) => {
      b.disabled = true; st.foi = true;
      try { const tx = ta.value.trim(); await q.parar(); if (tx) q.addTexto(tx, st.veio); const g = await q.guardar(k); m.close(true); depois(g); }
      catch (e) { st.foi = false; b.disabled = false; UI.toast('Não foi possível guardar: ' + e.message, 'error'); }
    };
    const subir = () => { const tx = ta.value.trim(); if (tx) { ta.value = ''; st.esc = null; const v = st.veio; st.veio = null; q.addTexto(tx, v); } };
    const veioHtml = () => {
      if (!st.veio) return '';
      const app = Externa.paraApp(link);
      return `${U.icon('chat', 15)} <span>${U.esc(Externa.frase(st.veio))}. Confira e toque em Salvar.</span>${app ? `<a class="link" href="${U.esc(app)}" data-no-app>Abrir no app instalado</a>` : ''}`;
    };
    const pintaVeio = () => { const c = $('.cap-veio'); c.innerHTML = veioHtml(); c.hidden = !c.innerHTML; };
    const gravarJa = async () => { err(''); subir(); const ok = await q.gravar(); if (!ok) paint(); };
    const paint = () => {
      const imp = st.type === 'imprevisto';
      $('.cap-opts').innerHTML = imp ? impHtml() : ''; $('.cap-opts').hidden = !imp;
      $('.cap-aviso').innerHTML = imp ? '' : IA.aviso();
      $('.cap-lado').innerHTML = ladoHtml(); $('.cap-lado').hidden = !$('.cap-lado').innerHTML;
      $('.cap-pilha').innerHTML = imp ? '' : q.html(); $('.cap-pilha').hidden = !$('.cap-pilha').innerHTML.trim();
      $('.cap-outro').innerHTML = outroHtml();
      $('.modal-head h2').textContent = titulo(); $('.modal').setAttribute('aria-label', titulo());
      pintaVeio();
      ta.placeholder = ph(); ta.setAttribute('aria-label', imp ? 'O que aconteceu?' : 'O que precisa fazer?');
      lido();
    };
    const err = msg => { const e = $('.form-error'); e.textContent = msg || ''; e.hidden = !msg; };
    ta.value = texto;
    this.aberta = { m, vazia: () => q.vazia() && !ta.value.trim(),
      somar: l => { st.type = 'tarefa'; subir(); l.forEach(i => i.texto ? q.addTexto(i.texto, i.veio) : q.addArquivos([i.f], i.veio)); paint(); },
      pinta: () => paint(), parar: () => q.parar(),
      relogio: () => { const c = $('.gv-clock'); if (c) c.textContent = Gravador.fmt(Gravador.elapsed()); }, receber: (arqs, tx) => { if (st.type !== 'tarefa') { st.type = 'tarefa'; } subir(); q.addArquivos(arqs); if (tx) q.addTexto(tx); paint(); } };
    paint();

    // O texto preenche sozinho; no imprevisto, não troca o que foi mexido à mão
    ta.addEventListener('input', () => {
      err(''); st.esc = null; if (!ta.value.trim()) { st.soTarefa = false; if (st.veio) { st.veio = null; pintaVeio(); } }   // mudou o texto: vale o que está escrito
      const rf = ref(), p = Capture.parse(ta.value, rf && rf.dia < t ? rf.dia : t), T = st.touched; let ch = false;
      if (st.type === 'imprevisto' && !T.type && (p.repeat || (p.date && p.date > t))) { st.type = 'tarefa'; ch = true; }
      if (!T.dur && p.dur && st.dur !== p.dur) { st.dur = p.dur; ch = true; }
      if (!T.who && p.who && st.who !== p.who) { st.who = p.who; ch = true; }
      if (ch) { const f = document.activeElement; paint(); if (f === ta) ta.focus(); } else lido();
    });
    m.el.addEventListener('click', e => {
      if (e.target.closest('[data-no-app]')) { st.foi = true; setTimeout(() => m.close(true), 400); return; }   // segue no app: aqui não fica uma segunda cópia para salvar
      const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-voz')) { b.disabled = true; gravarJa(); return; }
      if (b.dataset.pausa) { b.disabled = true; Gravador.pausar(b.dataset.pausa === '1').then(paint); return; }
      if (b.hasAttribute('data-parar')) { b.disabled = true; q.parar(); return; }
      if (b.hasAttribute('data-solta')) { st.foi = true; q.soltar(k, ta.value.trim()); m.close(true); App.render(); UI.toast('Gravando. A barra vermelha leva de volta à gravação.'); return; }
      if (b.hasAttribute('data-larga')) { UI.confirm('Descartar este áudio? Ele não vai ser transcrito nem guardado.', () => q.descartarGravacao(), { danger: true, okLabel: 'Descartar' }); return; }
      if (b.hasAttribute('data-add')) {
        const inp = document.createElement('input');
        inp.type = 'file'; inp.multiple = true; inp.style.display = 'none';   // sem "accept": o Android abre o gerenciador de arquivos (não só câmera/gravador)
        document.body.appendChild(inp);
        inp.addEventListener('change', () => { const l = [...inp.files || []]; inp.remove(); if (l.length) { subir(); q.addArquivos(l); } });
        inp.click(); return;
      }
      if (b.hasAttribute('data-junta')) { subir(); ta.focus(); return; }
      if (b.dataset.rm !== undefined) { q.tirar(+b.dataset.rm); return; }
      if (b.dataset.mv !== undefined) {
        const i = +b.dataset.mv, d = +b.dataset.d; q.mover(i, d);
        const f = $(`[data-mv="${i + d}"][data-d="${d}"]:not(:disabled)`) || $(`[data-mv="${i + d}"]:not(:disabled)`); if (f) f.focus({ preventScroll: true });
        return;
      }
      if (b.hasAttribute('data-chave')) {   // o que já foi escrito ou falado não se perde
        const ir = () => Actions.cfgJump({ id: 'ia' });
        if (!q.vazia()) { mandar(b, () => { ir(); UI.toast('Está guardado em Gravações. É lido quando a chave estiver salva.'); }); return; }
        const g = Capture.guardarRascunho(ta.value.trim()); st.foi = true; m.close(true); ir(); if (g) UI.toast('O que você escreveu está guardado: volta quando você tocar no +.'); return;
      }
      if (b.dataset.sotarefa) { st.soTarefa = true; lido(); ta.focus({ preventScroll: true }); return; }
      if (b.dataset.esc !== undefined) { const [date, time] = b.dataset.esc.split('|'); st.esc = date || time ? { date, time } : null; lido(); ta.focus({ preventScroll: true }); return; }
      if (b.dataset.type) { st.type = b.dataset.type; st.touched.type = true; err(''); paint(); ta.focus(); return; }
      if (b.hasAttribute('data-reps')) { st.reps = !st.reps; lido(); return; }
      if (b.dataset.rep !== undefined || b.dataset.dia) {
        const x = Capture.destino(ta.value, k, null, st.rep, ref()), dias = x.repeatDias || [U.weekday(x.dueDate || t)];
        st.rep = b.dataset.dia ? { repeat: 'dias', dias: Tasks.trocaDia(dias, +b.dataset.dia) } : { repeat: b.dataset.rep, dias };
        st.esc = null; lido(); return;
      }
      if (b.hasAttribute('data-det')) { st.det = true; paint(); $('#cap-who').focus({ preventScroll: true }); return; }
      if (b.dataset.dur !== undefined) { st.dur = +b.dataset.dur; st.touched.dur = true; paint(); return; }
      if (b.hasAttribute('data-save') && usaIA()) { mandar(b, g => Voz.janela(g.id)); return; }
      if (b.hasAttribute('data-save') || b.hasAttribute('data-simples')) { const msg = Capture.save(st, ta, k); if (msg) { err(msg); ta.focus(); } else { st.veio = null; m.close(); } return; }   // salvou: ao fechar não há o que avisar
    });
    m.el.addEventListener('input', e => {
      if (e.target.id === 'cap-who') { st.who = e.target.value.trim(); st.touched.who = true; }
      if (e.target.id === 'cap-obs') st.obs = e.target.value;
      if (e.target.id === 'cap-oprio') st.oprio = e.target.value;
    });
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (usaIA() && !q.vazia() && ta.value.trim()) subir(); else $('[data-save]').click(); } });   // com pilha, Enter junta o texto
    if (gravar) gravarJa(); else if (!pilha) setTimeout(() => { if (q.vazia()) ta.focus(); }, 80);
    return m;
  },

  /* Grava. Devolve uma mensagem de erro (string) ou nada. Só o texto é obrigatório. */
  save(st, ta, k) {
    const title = ta.value.trim().replace(/\s+/g, ' ');
    if (!title) return 'Escreva em poucas palavras o que é.';
    const t = U.today(), veio = st.veio ? { veio: Externa.marca(st.veio, st.original) } : {};
    if (st.type === 'imprevisto') {
      const now = !!st.dur && k === t;
      const o = { id: U.uid(), createdAt: new Date().toISOString(), scheduled: null, title, description: (st.obs || '').trim(), priority: st.oprio || 'urgente', status: now ? 'andamento' : 'pendente', date: t, time: U.nowTime(), dueDate: '', dueTime: '', responsible: st.who, notes: '', ...veio };
      S.occurrences.push(o);
      if (!now) { commit(); UI.toast('Imprevisto registrado.', 'ok', { label: 'Pôr na agenda', onClick: () => Agenda.scheduleDialog(o) }); return; }
      const pausa = Tasks.pausarTodas();   // imprevisto vem antes de tudo: pausa as tarefas em execução
      const r = Capture.encaixarAgora(o, st.dur);
      commit();
      UI.toast(`Imprevisto das ${r.start} às ${r.end}. ${r.texto}${pausa.texto}`, r.passam ? 'warn' : 'ok', { label: 'Desfazer imprevisto', onClick: () => { r.undo(); pausa.desfazer(); S.occurrences = S.occurrences.filter(x => x.id !== o.id); commit(); UI.toast(`Desfeito: o imprevisto “${title}” saiu e os horários voltaram.`); } });
      return;
    }
    const r = Capture.ler(title, k, st.esc, st.rep, Externa.ref(st.veio));
    if (!st.soTarefa && r.tipo.kind !== 'tarefa') return Capture.outroTipo(r, veio);
    const x = { id: U.uid(), createdAt: new Date().toISOString(), completedAt: null, title: r.titulo, category: 'administrativo', priority: 'media', status: 'pendente', startDate: t, notes: '', description: r.obs, ...r.x, ...veio };
    S.tasks.push(x);
    commit();
    Capture.aviso(x.id);
  },

  /* Texto que o app reconheceu como reunião, compromisso, imprevisto ou feedback */
  outroTipo({ tipo: tp, x, obs }, veio = {}) {
    const now = new Date().toISOString(), t = U.today(), id = U.uid();
    let msg, tira;
    if (tp.kind === 'compromisso') {
      S.events.push({ id, title: tp.titulo, date: x.dueDate, time: x.dueTime, pautas: [], notes: obs, ...(tp.reuniao ? { reuniao: true } : {}), ...(x.responsible ? { participantes: x.responsible } : {}), ...veio });
      msg = `${tp.nome} ${tp.reuniao ? 'salva' : 'salvo'}: ${Capture.onde(x)}.`; tira = () => { S.events = S.events.filter(e => e.id !== id); };
    } else if (tp.kind === 'imprevisto') {
      S.occurrences.push({ id, createdAt: now, scheduled: null, title: tp.titulo, description: '', priority: 'urgente', status: tp.feito ? 'concluida' : 'pendente', ...(tp.feito ? { resolvedAt: now } : {}), date: t, time: U.nowTime(), dueDate: '', dueTime: '', responsible: x.responsible, notes: '', ...veio });
      msg = tp.feito ? 'Imprevisto registrado como resolvido.' : 'Imprevisto registrado.'; tira = () => { S.occurrences = S.occurrences.filter(o => o.id !== id); };
    } else {
      FB.list().push({ id, createdAt: now, pessoa: tp.pessoa, date: t, tipo: 'feedback', tom: 'neutro', notas: tp.titulo, resumo: tp.titulo, acordos: '', ...veio });
      msg = `Feedback com ${tp.pessoa} registrado.`; tira = () => { S.feedbacks = FB.list().filter(f => f.id !== id); };
    }
    commit(); UI.toast(msg, 'ok', { label: 'Desfazer criação', feito: 'Desfeito.', onClick: () => { tira(); commit(); } });
  },
  /* Trocar o tipo de algo já salvo (campo "Tipo" na edição). O que saiu de um áudio continua ligado a ele */
  TIPOS: [['tarefa', 'Tarefa'], ['compromisso', 'Compromisso'], ['imprevisto', 'Imprevisto']],
  trocarTipo(de, id, para) {
    const lista = { tarefa: 'tasks', compromisso: 'events', imprevisto: 'occurrences' }, o = S[lista[de]].find(y => y.id === id); if (!o || de === para) return;
    const now = new Date().toISOString(), t = U.today(), dia = o.dueDate || (de === 'tarefa' ? '' : o.date) || '', hora = o.dueTime || (de === 'tarefa' ? '' : o.time) || '';
    const base = { id: U.uid(), title: o.title, ...(o.audioId ? { audioId: o.audioId, audioItem: o.audioItem } : {}), ...(o.veio ? { veio: o.veio } : {}) }, obs = [o.description, o.notes].filter(Boolean).join('\n'), quem = o.responsible || o.participantes || '';
    if (de === 'imprevisto' && o.scheduled && S.days[o.scheduled.date]) S.days[o.scheduled.date] = S.days[o.scheduled.date].filter(b => b.id !== o.scheduled.blockId);
    S[lista[de]] = S[lista[de]].filter(y => y !== o);
    if (para === 'tarefa') S.tasks.push({ ...base, createdAt: now, completedAt: null, description: obs, notes: '', category: 'administrativo', priority: o.priority || 'media', status: 'pendente', startDate: t, dueDate: dia, dueTime: hora, dur: hora ? 30 : 0, repeat: '', responsible: quem });
    else if (para === 'compromisso') S.events.push({ ...base, date: dia || t, time: hora, pautas: [], notes: obs, ...(quem ? { participantes: quem } : {}) });
    else S.occurrences.push({ ...base, createdAt: now, scheduled: null, description: obs, priority: o.priority || 'alta', status: 'pendente', date: t, time: U.nowTime(), dueDate: dia > t ? dia : '', dueTime: '', responsible: quem, notes: '' });
  },

  /* Aviso depois de salvar: igual para toda tarefa criada. Diz onde ela foi parar e tem só "Desfazer" (mudar o dia: na própria linha) */
  aviso(id) {
    const achar = () => S.tasks.find(y => y.id === id), x = achar(); if (!x) return;
    const t = U.today(), nb = x.dueDate >= t && x.dueTime && x.dur ? Cal.batem(x.dueDate, { start: x.dueTime, end: Cal.fimTarefa(x) }).length : 0;
    UI.toast(`Tarefa salva: ${Capture.onde(x)}${x.repeat ? ` · ${Tasks.repeatLabel(x.repeat, x.repeatDias).toLowerCase()}` : ''}.${x.dueDate === t && x.dueTime && U.toMin(x.dueTime) < U.nowMin() ? ' Esse horário já passou.' : ''}${nb ? ' Bate com a rotina.' : ''}`, nb ? 'warn' : 'ok',
      { label: 'Desfazer criação', feito: `Desfeito: “${x.title}” não foi salva.`, onClick: () => { const i = S.tasks.findIndex(y => y.id === id); if (i >= 0) { S.tasks.splice(i, 1); commit(); } } });
  },

  /* Como o dia fica se algo ocupar das "s" às "e" (minutos): só calcula. Entram as atividades da rotina e as tarefas com horário que ainda
     iam acontecer; elas andam em ordem, só o necessário (a folga entre elas absorve). Não mudam: compromissos, Google, intervalo e horário fixo.
     mudam: [{ tipo, id, title, a, para, ate }]; ficam: compromissos que caem em cima; naoCouberam: não cabem mais no dia. */
  plano(k, s, e, fora) {
    const cinco = (m, i) => i.tipo === 'tarefa' ? Math.ceil(m / 5) * 5 : m;   // tarefa ganha hora redonda; a rotina emenda, para continuar cabendo antes do intervalo
    const bl = D.dayBlocks(k).filter(b => b.id !== fora && !D.blockDone(b) && !D.exemplo(b));
    const comp = [...S.events.filter(x => x.date === k && x.time && !x.gravacaoId).map(x => ({ title: x.title, a: U.toMin(x.time), b: U.toMin(x.time) + 60 })), ...GCal.ocupados(k).map(o => ({ title: o.title, a: U.toMin(o.start), b: U.toMin(o.end) }))];
    const presos = [...comp, ...bl.filter(b => b.fixed || D.isBreak(b)).map(b => ({ a: U.toMin(b.start), b: U.toMin(b.end) }))];
    const fila = [
      ...bl.filter(b => !b.fixed && !D.isBreak(b)).map(b => ({ tipo: 'bloco', id: b.id, title: b.title, a: U.toMin(b.start), b: U.toMin(b.end) })),
      ...S.tasks.filter(x => OPEN(x.status) && x.dueDate === k && x.dueTime).map(x => ({ tipo: 'tarefa', id: x.id, title: x.title, a: U.toMin(x.dueTime), b: U.toMin(x.dueTime) + (Number(x.dur) || 30) })),
    ].filter(i => i.b > s).sort((x, y) => x.a - y.a || x.b - y.b);
    const mudam = [], naoCouberam = [];
    let livre = e;
    for (const i of fila) {
      if (i.a >= livre) break;   // daqui para a frente ninguém é alcançado
      const dur = i.tipo === 'bloco' && i.a < s ? i.b - s : i.b - i.a;   // a atividade interrompida continua com o que faltava
      let n = cinco(livre, i);
      for (let g = 0; g < 40; g++) { const h = presos.find(f => n < f.b && n + dur > f.a); if (!h) break; n = cinco(h.b, i); }
      if (n + dur > 1439) { naoCouberam.push(i); continue; }
      mudam.push({ ...i, para: n, ate: n + dur }); livre = n + dur;
    }
    return { mudam, naoCouberam, ficam: comp.filter(f => f.a < e && f.b > s && f.a >= s) };
  },
  /* Aplica o plano. Devolve o texto com os novos horários e como voltar atrás (agenda do dia e horário das tarefas) */
  empurrar(k, s, e, fora) {
    const pl = Capture.plano(k, s, e, fora), day = D.ensureDay(k), hs = [];
    for (const i of pl.mudam) {
      if (i.tipo === 'tarefa') { const x = S.tasks.find(y => y.id === i.id); hs.push([x.id, x.dueTime, U.fromMin(i.para)]); x.dueTime = U.fromMin(i.para); continue; }
      const b = day.find(y => y.id === i.id);
      if (i.a < s) b.notes = [b.notes, `Pausada às ${U.fromMin(s)} por um imprevisto`].filter(Boolean).join(' · ');
      b.start = U.fromMin(i.para); b.end = U.fromMin(i.ate);
    }
    const fim = U.toMin(S.settings.workEnd || '18:00'), passam = pl.mudam.filter(i => i.ate > fim).length, n = pl.mudam.length, curto = x => x.length > 32 ? x.slice(0, 31).trim() + '…' : x;
    return {
      moved: n, passam,
      texto: (n ? `Novos horários: ${pl.mudam.slice(0, 3).map(i => `“${curto(i.title)}” ${U.fromMin(i.para)}`).join(', ')}${n > 3 ? ` e mais ${n - 3}` : ''}.` : 'Nenhum outro horário mudou.')
        + (passam ? ` ${U.plural(passam, 'passa', 'passam')} do fim do expediente.` : '') + (pl.naoCouberam.length ? ` Não ${pl.naoCouberam.length === 1 ? 'cabe' : 'cabem'} mais hoje: ${pl.naoCouberam.map(i => `“${curto(i.title)}”`).join(', ')}.` : ''),
      voltar() { hs.forEach(([id, de, para]) => { const x = S.tasks.find(y => y.id === id); if (x && x.dueTime === para) x.dueTime = de; }); },
    };
  },

  /* Põe o imprevisto na agenda de hoje, a partir de agora (o minuto exato), e empurra os horários seguintes.
     undo() devolve a agenda e as tarefas; tirar ou não o imprevisto fica com quem chamou. */
  encaixarAgora(o, dur) {
    const k = U.today(), tinha = !!S.days[k], day = D.ensureDay(k), snap = JSON.stringify(day), sch = o.scheduled;
    const s = U.nowMin(), e = Math.min(1439, s + dur);
    if (o.date === k && o.status === 'andamento' && !sch) o.time = U.fromMin(s);
    day.forEach(b => { if (b.status === 'andamento' && !D.isBreak(b)) b.status = 'pendente'; });
    const r = Capture.empurrar(k, s, e);
    const b = { id: U.uid(), start: U.fromMin(s), end: U.fromMin(e), title: 'Imprevisto: ' + o.title, category: 'imprevistos', priority: o.priority, status: 'andamento', notes: '', fixed: false, occurrenceId: o.id };
    day.push(b);
    o.scheduled = { date: k, blockId: b.id };
    return { start: b.start, end: b.end, ...r, undo() { if (tinha) S.days[k] = JSON.parse(snap); else delete S.days[k]; r.voltar(); o.scheduled = sch; } };
  },

  /* Tempo que os imprevistos tomaram da agenda num dia (minutos) */
  minutesOn(k) {
    return D.dayBlocks(k).filter(b => b.occurrenceId && b.status !== 'cancelada').reduce((a, b) => a + (U.toMin(b.end) - U.toMin(b.start)), 0);
  },
};

Object.assign(Actions, {
  capture({ type, k }) { Capture.open({ type, k }); },
});
