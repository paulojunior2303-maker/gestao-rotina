// Deixa uma captura na caixa postal do FlowFire (docs/captura-externa.md). Só precisa do Node 18 ou mais novo.
//   node mandar-caixa.mjs captura.json          (arquivo no formato da captura: textos, áudios e fotos)
//   node mandar-caixa.mjs "Comprar luvas amanhã" [id-da-mensagem]
// O endereço e a chave vêm de FLOWFIRE_CAIXA_URL e FLOWFIRE_CAIXA_CHAVE, guardados no cofre de segredos de quem envia.
// Nunca escreva a chave aqui, no repositório, num link nem no texto da mensagem.
import { readFileSync, existsSync } from 'node:fs';
const { FLOWFIRE_CAIXA_URL: url, FLOWFIRE_CAIXA_CHAVE: chave } = process.env, [oque, idDado] = process.argv.slice(2);
if (!url || !chave || !oque) { console.error('Faltou FLOWFIRE_CAIXA_URL, FLOWFIRE_CAIXA_CHAVE ou o que mandar.'); process.exit(2); }

const captura = /\.json$/i.test(oque) && existsSync(oque) ? JSON.parse(readFileSync(oque, 'utf8')) : { flowfire: 'captura', v: 1, em: new Date().toISOString(), itens: [{ tipo: 'texto', texto: oque }] };
const id = captura.id = String(idDado || captura.id || 'msg-' + Date.now()).replace(/[^\w-]/g, '').slice(0, 64);
// Só letras simples (\u00e9 no lugar de é): cada letra vale 1 byte e o pedaço nunca passa do limite do Firestore (1 MiB)
const txt = JSON.stringify(captura).replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const TAM = 700000, de = Math.ceil(txt.length / TAM);
if (de > 40) { console.error('Grande demais: até 25 MB por mensagem.'); process.exit(2); }

for (let n = 0; n < de; n++) {
  const body = JSON.stringify({ fields: { chave: { stringValue: chave }, id: { stringValue: id }, n: { integerValue: n }, de: { integerValue: de }, dados: { stringValue: txt.slice(n * TAM, (n + 1) * TAM) } } });
  let r;
  for (let t = 0; t < 4; t++) {   // internet instável ou servidor ocupado: espera e tenta de novo; repetir não duplica
    r = await fetch(`${url}?documentId=${id}.${n}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).catch(() => null);
    if (r && r.status < 500 && r.status !== 429) break;
    await new Promise(k => setTimeout(k, 1000 * 2 ** t));
  }
  if (r && r.status === 409) continue;   // este pedaço já está na caixa
  if (!r || !r.ok) { console.error(!r ? 'Sem conexão. Tente de novo com o mesmo id.' : r.status === 403 ? 'Recusado: caixa desligada, chave trocada ou regras não publicadas.' : `Erro ${r.status}.`); process.exit(1); }
}
console.log(`Entregue: ${id} (${de} ${de > 1 ? 'pedaços' : 'pedaço'}).`);
