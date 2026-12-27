// Leitor de e-mails (js/emails.js): o que vira ação e o que fica de fora, com e-mails inventados. Sem Google: só a leitura.
const { chromium } = require('playwright');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('ok -', m); };
const L = '2026-11-11T09:00:00-03:00';   // quarta-feira
// [nome, de, assunto, texto, esperado (null = fora), extras]
const CASOS = [
  ['fatura com rótulo em outra linha', 'Luz Clara <f@luz.exemplo>', 'Sua fatura chegou', 'Conta de luz\nVencimento\n20/11/2026\nValor\nR$ 187,45', { especie: 'conta', data: '2026-11-20', titulo: 'Pagar fatura: Luz Clara', observacao: 'Valor: R$ 187,45' }, { lista: 1 }],
  ['boleto com data por extenso', 'Escola <a@escola.exemplo>', 'Boleto de novembro', 'O boleto vence em 15 de novembro.', { especie: 'conta', data: '2026-11-15' }],
  ['"caso já tenha pago" não esconde a conta', 'Água <a@agua.exemplo>', 'Conta de água', 'Vencimento: 18/11. Caso já tenha efetuado o pagamento, comprovante em mãos, desconsidere.', { especie: 'conta', data: '2026-11-18' }],
  ['boleto sem vencimento: entra perguntando', 'Condomínio <a@c.exemplo>', 'Boleto do condomínio', 'Segue em anexo.', { especie: 'conta', data: '', pergunta: 'Não achei o vencimento no e-mail.' }],
  ['cobrança: mantém o acento', 'Net <a@net.exemplo>', 'Cobrança em aberto', 'Pagar até 13/11.', { titulo: 'Pagar cobrança: Net', data: '2026-11-13' }],
  ['vence no ano que vem', 'IPVA <a@ipva.exemplo>', 'IPVA 2027', 'Vencimento 05/01', { data: '2027-01-05' }],
  ['pagamento confirmado', 'Banco <a@b.exemplo>', 'Pagamento confirmado', 'Recebemos seu pagamento do boleto com vencimento em 20/11.', null],
  ['débito automático', 'Tel <a@t.exemplo>', 'Sua fatura', 'Vencimento 20/11. Será pago por débito automático.', null],
  ['prazo pedido por uma pessoa', 'Carla <carla@x.exemplo>', 'Relatório', 'Oi! Pode me enviar o relatório até sexta-feira?', { especie: 'prazo', data: '2026-11-13', titulo: 'Relatório' }],
  ['pedido com amanhã, contado do dia do e-mail', 'Beto <beto@x.exemplo>', 'Fotos', 'Preciso das fotos amanhã.', { data: '2026-11-12' }, { em: '2026-11-11T08:00:00-03:00' }],
  ['prazo com hora: a hora vai na observação', 'Edital <a@g.exemplo>', 'Documentos', 'O prazo termina em 16/11/2026 às 18h.', { especie: 'prazo', data: '2026-11-16', hora: '', observacao: 'Horário escrito no e-mail: 18:00' }],
  ['prazo que já passou', 'Carla <carla@x.exemplo>', 'Relatório', 'O prazo era até 09/11/2026.', null],
  ['entrega prevista', 'Loja <a@loja.exemplo>', 'Pedido enviado', 'Previsão de entrega: 14 nov.', { especie: 'entrega', data: '2026-11-14', titulo: 'Receber entrega: Loja' }, { lista: 1 }],
  ['entrega em dias úteis', 'Loja <a@loja.exemplo>', 'Pedido enviado', 'Seu pedido chega em até 3 dias úteis.', { especie: 'entrega', data: '2026-11-16' }, { lista: 1 }],
  ['saiu para entrega hoje', 'Correio <a@c.exemplo>', 'Seu pacote', 'O pacote saiu para entrega.', { especie: 'entrega', data: '2026-11-11' }],
  ['retirada', 'Loja <a@loja.exemplo>', 'Pedido pronto', 'Retire seu pedido até 17/11.', { titulo: 'Retirar pedido: Loja', data: '2026-11-17' }],
  ['pedido já entregue', 'Loja <a@loja.exemplo>', 'Pedido entregue', 'Seu pedido foi entregue em 10/11.', null, { lista: 1 }],
  ['consulta com dia e hora', 'Clínica <a@cl.exemplo>', 'Consulta agendada', 'Sua consulta está agendada para 19/11 às 14h30.', { especie: 'horario', tipo: 'compromisso', data: '2026-11-19', hora: '14:30' }],
  ['data e hora em linhas separadas', 'Clínica <a@cl.exemplo>', 'Exame marcado', 'Seu exame\nData: 20/11/2026\nHorário: 08:15', { tipo: 'compromisso', data: '2026-11-20', hora: '08:15' }],
  ['pede para confirmar, sem dia', 'Marina <m@x.exemplo>', 'Orçamento', 'Segue o orçamento. Aguardo sua confirmação.', { especie: 'confirmar', titulo: 'Confirmar: Orçamento', data: '' }],
  ['promoção com prazo', 'Super <p@s.exemplo>', '40% OFF', 'Cupom válido, prazo até 12/11.', null, { lista: 1 }],
  ['propaganda disfarçada no texto', 'Curso <news@c.exemplo>', 'Última chamada', 'Oferta expira em 12/11. Aproveite!', null, { lista: 1 }],
  ['código de verificação', 'Conta <no-reply@c.exemplo>', 'Código de verificação', 'Seu código expira hoje às 23h.', null],
  ['notícia com data', 'Jornal <news@j.exemplo>', 'Notícias', 'O evento aconteceu em 05/11. Leia mais.', null, { lista: 1 }],
  ['conversa sem pedido', 'Paula <p@x.exemplo>', 'Re: fotos', 'Recebi, ficou ótimo!', null],
  ['"segunda via" não é segunda-feira', 'Tel <a@t.exemplo>', 'Segunda via', 'Precisa da segunda via? Acesse o site.', null],
  ['telefone, protocolo e preço não são datas', 'Loja <a@l.exemplo>', 'Atendimento', 'Protocolo 12/3456. Ligue 11 98888-1212. Preço 10.11 por item. Preciso de retorno.', null],
  ['citação antiga embaixo não conta', 'Ana <a@x.exemplo>', 'Re: obra', 'Combinado, obrigada!\n\nEm qua., 4 de nov. de 2026 às 10:00, Eu <eu@x.exemplo> escreveu:\n> Preciso disso até 20/11', null],
];
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date(L) }); await p.goto('http://localhost:8765/'); await p.waitForTimeout(400);
  const ler = (o, ops) => p.evaluate(([o, ops]) => Emails.ler({ id: 'a', thread: 'a', ics: '', ...o, de: Emails.remetente(o.de), texto: Emails.limpo(o.texto), em: Date.parse(o.em) }, ops), [{ em: L, ...o }, ops]);
  const bate = (r, q) => q === null ? r === null : !!r && Object.entries(q).every(([k, v]) => r[k] === v);
  let ruins = [];
  for (const [nome, de, assunto, texto, q, o = {}] of CASOS) { const r = await ler({ de, assunto, texto, lista: !!o.lista, em: o.em || L }); if (bate(r, q)) console.log('ok -', nome); else ruins.push(`${nome}: ${JSON.stringify(r && { especie: r.especie, tipo: r.tipo, titulo: r.titulo, data: r.data, hora: r.hora, observacao: r.observacao, pergunta: r.pergunta })}`); }
  check(!ruins.length, 'todos os casos\n' + ruins.join('\n'));

  const ics = (x, m = 'REQUEST') => `BEGIN:VCALENDAR\r\nMETHOD:${m}\r\nBEGIN:VTIMEZONE\r\nDTSTART:19700101T000000\r\nEND:VTIMEZONE\r\nBEGIN:VEVENT\r\nUID:u1@google.com\r\n${x}\r\nEND:VEVENT\r\nEND:VCALENDAR`;
  const conv = (x, m) => ler({ de: 'R <r@x.exemplo>', assunto: 'Convite', texto: 'x', ics: ics(x, m) });
  let r = await conv('SUMMARY:Alinhamento\\, obra\r\n  norte\r\nLOCATION:Sala 2\r\nDTSTART;TZID=America/Sao_Paulo:20261112T100000\r\nDTEND;TZID=America/Sao_Paulo:20261112T113000');
  check(r.tipo === 'compromisso' && r.titulo === 'Alinhamento, obra norte' && r.data === '2026-11-12' && r.hora === '10:00' && r.duracao === 90 && r.observacao === 'Local: Sala 2', 'convite: nome, dia, hora, duração e local');
  r = await conv('SUMMARY:X\r\nDTSTART:20261112T010000Z'); check(r.data === '2026-11-11' && r.hora === '22:00', 'convite em horário universal: passa para o nosso');
  r = await conv('SUMMARY:X\r\nDTSTART;TZID="America/New_York":20261112T090000'); check(r.hora === '11:00', 'convite em outro fuso');
  r = await conv('SUMMARY:X\r\nDTSTART;TZID=Fuso Estranho:20261112T090000'); check(r.hora === '09:00' && /fuso/.test(r.pergunta), 'fuso desconhecido: avisa');
  r = await conv('SUMMARY:X\r\nDTSTART;VALUE=DATE:20261115\r\nRRULE:FREQ=WEEKLY'); check(r.data === '2026-11-15' && !r.hora && /se repete/.test(r.pergunta), 'dia inteiro, repetido: diz que entra só uma data');
  check((await conv('SUMMARY:X\r\nDTSTART:20261112T100000', 'CANCEL')).cancela === 'u1@google.com', 'convite cancelado');
  check(await conv('SUMMARY:X\r\nDTSTART:20261112T100000', 'REPLY') === null && await conv('SUMMARY:X\r\nDTSTART:20261101T100000') === null, 'resposta de convidado e convite passado: fora');
  r = await ler({ de: 'Paula <p@x.exemplo>', assunto: 'Ver depois', texto: 'Olha isso.' }, { marcado: true }); check(r.especie === 'marcado' && r.titulo === 'Ver depois' && r.data === '', 'e-mail com o marcador: entra mesmo sem dia, sem inventar');

  // Formato da API: HTML, letras em outro padrão, anexo .ics, nada executado
  const aberto = await p.evaluate(async () => {
    const b64 = u => btoa(String.fromCharCode(...u)), enc = t => new TextEncoder().encode(t), H = (...l) => l.map(([name, value]) => ({ name, value }));
    const html = '<html><head><style>.x{}</style><title>t</title></head><body><script>window.__mau=1</script><img src="https://rastreio.exemplo/x.png" onerror="window.__mau=2"><table><tr><td>Vencimento</td></tr><tr><td>20/11/2026</td></tr></table></body></html>';
    const a = await Emails.abrir({ id: '1', threadId: '2', internalDate: '5', payload: { mimeType: 'text/html', headers: H(['From', '"Luz, Clara" <F@Luz.exemplo>'], ['Subject', 'Sua\u202e fatura'], ['List-Unsubscribe', 'x']), body: { data: b64(enc(html)) } } });
    const l1 = await Emails.abrir({ id: '1', payload: { mimeType: 'text/plain', headers: H(['From', 'x@y.exemplo'], ['Content-Type', 'text/plain; charset=iso-8859-1']), body: { data: b64([80, 114, 97, 122, 111, 32, 97, 116, 233]) } } });
    const an = await Emails.abrir({ id: '1', payload: { mimeType: 'multipart/mixed', headers: [], parts: [{ mimeType: 'application/ics', filename: 'invite.ics', body: { attachmentId: 'z' } }] } }, async id => ({ data: b64(enc('ICS ' + id)) }));
    return { a, l1: l1.texto, ics: an.ics, de: l1.de, mau: window.__mau };
  });
  check(/Vencimento\s*\n\s*20\/11\/2026/.test(aberto.a.texto) && !/__mau|\.x\{/.test(aberto.a.texto) && !aberto.mau, 'HTML vira só texto; nada roda');
  check(aberto.a.de.nome === 'Luz, Clara' && aberto.a.de.end === 'f@luz.exemplo' && aberto.a.assunto === 'Sua fatura' && aberto.a.lista, 'remetente, assunto (sem letras invisíveis) e lista');
  check(aberto.l1 === 'Prazo até' && aberto.ics === 'ICS z' && aberto.de.nome === 'x', 'outro padrão de letras e convite em anexo');
  check(!errs.length, 'sem erros ' + errs); await b.close();
})().catch(e => { console.error(e.message.startsWith('FALHOU') ? e.message : 'ERRO ' + e.stack); process.exit(1); });
