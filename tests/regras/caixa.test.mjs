// Caixa postal do Dito (js/caixa.js) com as regras reais, o remetente real (exemplos/mandar-caixa.mjs) e o app aberto no navegador com a biblioteca real do Firebase.
// Uso: veja tests/regras/LEIA.md
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where } from 'firebase/firestore';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { execFile } from 'child_process';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const RAIZ = new URL('../../', import.meta.url), FB = process.env.FIREBASE_DIR || fileURLToPath(new URL('node_modules/firebase/', import.meta.url));
let ok = 0, falhas = 0;
const c = (v, nome) => { v ? ok++ : falhas++; console.log((v ? '  ok - ' : '  XX - ') + nome); };
const t = async (nome, p) => { try { await p; c(true, nome); } catch (e) { c(false, `${nome} → ${e.message}`); } };
const env = await initializeTestEnvironment({ projectId: 'demo-flowfire', firestore: { rules: readFileSync(new URL('firestore.rules', RAIZ), 'utf8'), host: '127.0.0.1', port: 8181 } });
await env.clearFirestore();
const db = uid => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();
const A = db('dono'), B = db('outro'), N = db(null), CX = 'canais/teste/caixas/cx1', CH = 'k'.repeat(48);
const caixa = (x = {}) => ({ dono: 'dono', chave: CH, ligada: true, criadaEm: 1, ...x }), msg = (x = {}) => ({ chave: CH, id: 'm1', n: 0, de: 1, dados: '{}', ...x });

console.log('[a caixa]');
await t('sem login NÃO cria caixa', assertFails(setDoc(doc(N, CX), caixa())));
await t('NÃO cria caixa em nome de outro', assertFails(setDoc(doc(B, CX), caixa())));
await t('chave curta é recusada', assertFails(setDoc(doc(A, CX), caixa({ chave: 'curta' }))));
await t('canal desconhecido é recusado', assertFails(setDoc(doc(A, 'canais/x/caixas/cx1'), caixa())));
await t('dono cria a caixa', assertSucceeds(setDoc(doc(A, CX), caixa())));
await t('dono acha a própria caixa', assertSucceeds(getDocs(query(collection(A, 'canais/teste/caixas'), where('dono', '==', 'dono')))));
await t('sem login NÃO lê a caixa (nem a chave)', assertFails(getDoc(doc(N, CX))));
await t('outra conta NÃO lê a caixa', assertFails(getDoc(doc(B, CX))));
await t('ninguém lista caixas dos outros', assertFails(getDocs(collection(B, 'canais/teste/caixas'))));
await t('outra conta NÃO muda a caixa', assertFails(updateDoc(doc(B, CX), { ligada: false })));
await t('a caixa NÃO troca de dono', assertFails(updateDoc(doc(A, CX), { dono: 'outro' })));

console.log('[quem tem a chave, sem login: só deixa]');
const M = CX + '/mensagens/';
await t('deixa uma mensagem', assertSucceeds(setDoc(doc(N, M + 'm1.0'), msg())));
await t('NÃO lê a mensagem que deixou', assertFails(getDoc(doc(N, M + 'm1.0'))));
await t('NÃO lista as mensagens', assertFails(getDocs(collection(N, CX + '/mensagens'))));
await t('NÃO altera nem troca a mensagem', assertFails(setDoc(doc(N, M + 'm1.0'), msg({ dados: 'x' }))));
await t('NÃO apaga', assertFails(deleteDoc(doc(N, M + 'm1.0'))));
await t('NÃO lê os dados do app', assertFails(getDoc(doc(N, 'canais/teste/usuarios/dono/docs/core'))));
await t('NÃO grava nos dados do app', assertFails(setDoc(doc(N, 'canais/teste/usuarios/dono/docs/core'), { v: '{}' })));
await t('chave errada é recusada', assertFails(setDoc(doc(N, M + 'm2.0'), msg({ id: 'm2', chave: 'z'.repeat(48) }))));
await t('caixa que não existe é recusada', assertFails(setDoc(doc(N, 'canais/teste/caixas/nao/mensagens/m1.0'), msg())));
await t('nome que não bate com o id é recusado', assertFails(setDoc(doc(N, M + 'outro.0'), msg())));
await t('id com caracteres estranhos é recusado', assertFails(setDoc(doc(N, M + 'a b.0'), msg({ id: 'a b' }))));
await t('pedaço fora da conta é recusado', assertFails(setDoc(doc(N, M + 'm3.1'), msg({ id: 'm3', n: 1 }))));
await t('mais de 40 pedaços é recusado', assertFails(setDoc(doc(N, M + 'm3.0'), msg({ id: 'm3', de: 41 }))));
await t('pedaço grande demais é recusado', assertFails(setDoc(doc(N, M + 'm3.0'), msg({ id: 'm3', dados: 'a'.repeat(900001) }))));
await t('campo a mais é recusado', assertFails(setDoc(doc(N, M + 'm3.0'), msg({ id: 'm3', extra: 1 }))));

console.log('[o dono recolhe]');
await t('outra conta NÃO lê as mensagens', assertFails(getDocs(collection(B, CX + '/mensagens'))));
await t('outra conta NÃO apaga', assertFails(deleteDoc(doc(B, M + 'm1.0'))));
await t('dono lista as mensagens', assertSucceeds(getDocs(collection(A, CX + '/mensagens'))));
await t('dono reserva para um aparelho', assertSucceeds(updateDoc(doc(A, M + 'm1.0'), { dev: 'cel', devEm: 1 })));
await t('nem o dono muda o conteúdo', assertFails(updateDoc(doc(A, M + 'm1.0'), { dados: 'x' })));
await t('dono apaga', assertSucceeds(deleteDoc(doc(A, M + 'm1.0'))));
await t('dono desliga', assertSucceeds(updateDoc(doc(A, CX), { ligada: false })));
await t('desligada: nem com a chave certa', assertFails(setDoc(doc(N, M + 'm4.0'), msg({ id: 'm4' }))));
await t('dono troca a chave e religa', assertSucceeds(updateDoc(doc(A, CX), { ligada: true, chave: 'n'.repeat(48) })));
await t('a chave antiga para na hora', assertFails(setDoc(doc(N, M + 'm4.0'), msg({ id: 'm4' }))));

console.log('[de ponta a ponta: remetente → Firestore → app no navegador]');
await env.clearFirestore();
const { chromium } = createRequire(import.meta.url)('playwright');
const http = createRequire(import.meta.url)('http');
const srv = http.createServer((q, r) => { const f = new URL('.' + (q.url.split(/[?#]/)[0] === '/' ? '/index.html' : q.url.split(/[?#]/)[0]), RAIZ); if (!existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': /\.js$/.test(f.pathname) ? 'text/javascript' : /\.css$/.test(f.pathname) ? 'text/css' : 'text/html' }); r.end(/fire\.js$/.test(f.pathname) ? readFileSync(f, 'utf8').replace("projectId: 'gestao-de-rotina-514301'", "projectId: 'demo-flowfire'") : readFileSync(f)); }).listen(8766);
const b = await chromium.launch();
const aparelho = async () => {
  const p = await (await b.newContext({ viewport: { width: 393, height: 873 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })).newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (process.env.VER) console.log('    [app]', m.text().slice(0, 300)); });
  await p.addInitScript(() => { try { localStorage.setItem('flowfire-conta', '1'); } catch (e) { /* ok */ } });
  await p.route('https://www.gstatic.com/firebasejs/**', r => {
    const n = r.request().url().split('/').pop(), js = body => r.fulfill({ contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body });
    if (n === 'firebase-auth.js') return js("export const getAuth=()=>({});export const onAuthStateChanged=(a,cb)=>{setTimeout(()=>cb({uid:'dono',email:'dono@teste.com',displayName:'Dono'}),0);return()=>{}};export const signOut=async()=>{};");
    if (n === 'firebase-firestore.js') return js("export * from './real-firestore.js';import {getFirestore as g,connectFirestoreEmulator as c} from './real-firestore.js';export const getFirestore=a=>{const d=g(a);c(d,'127.0.0.1',8181,{mockUserToken:{sub:'dono',user_id:'dono'}});return d};");
    return js(readFileSync(FB + (n === 'real-firestore.js' ? 'firebase-firestore.js' : n), 'utf8'));
  });
  await p.goto('http://localhost:8766/'); await p.waitForFunction(() => Fire.unsub && Caixa.cx !== undefined, null, { timeout: 20000 }); return p;
};
const manda = (cx, oque, id) => new Promise(r => execFile('node', [fileURLToPath(new URL('exemplos/mandar-caixa.mjs', RAIZ)), oque, ...(id ? [id] : [])], { env: { ...process.env, ...cx } }, (e, so, se) => r({ cod: e ? e.code : 0, txt: so + se })));
const ate = (p, f, a) => p.waitForFunction(f, a, { timeout: 15000 }).then(() => true, () => false);
const naCaixa = async () => { let n; await env.withSecurityRulesDisabled(async x => { const l = await getDocs(collection(x.firestore(), 'canais/oficial/caixas')); n = (await getDocs(collection(x.firestore(), 'canais/oficial/caixas', l.docs[0].id, 'mensagens'))).size; }); return n; };
const esvaziou = async () => { for (let i = 0; i < 50; i++) { if (!await naCaixa()) return true; await new Promise(r => setTimeout(r, 200)); } return false; };
try {
  const p = await aparelho();
  c(await p.evaluate(() => Caixa.cx) === null, 'conta sem caixa: o app sabe pelo servidor');
  await p.evaluate(() => Caixa.criar()); c(await ate(p, () => Caixa.ligada()), 'o app cria a caixa com as regras reais');
  const cx = Object.fromEntries((await p.evaluate(() => Caixa.dados())).split('\n').map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  cx.FLOWFIRE_CAIXA_URL = cx.FLOWFIRE_CAIXA_URL.replace('https://firestore.googleapis.com', 'http://127.0.0.1:8181');
  let r = await manda(cx, 'Ligar para o fornecedor amanhã às 10h', 'ponta-1');
  c(r.cod === 0, 'o remetente entrega um texto: ' + r.txt.trim());
  c(await ate(p, () => { const g = Gravador.find('cx-ponta-1'); return g && g.status === 'pronta' && g.itens.length === 1; }) && await p.evaluate(() => S.tasks.length) === 0, 'chega sozinho à revisão, sem tarefa criada');
  c(await esvaziou(), 'depois de guardado, sai da nuvem');
  const D = await aparelho(); await ate(D, () => !!Gravador.find('cx-ponta-1'));
  r = await manda(cx, 'Ligar para o fornecedor amanhã às 10h', 'ponta-1'); await esvaziou(); await new Promise(k => setTimeout(k, 1500));
  c(await p.evaluate(() => S.gravacoes.length) === 1 && await D.evaluate(() => S.gravacoes.length) === 1, 'a mesma mensagem de novo, com dois aparelhos abertos: continua uma só');
  // Arquivo grande: 2,5 MB de áudio viram vários pedaços
  const arq = JSON.parse(readFileSync(new URL('exemplos/captura-exemplo.json', RAIZ), 'utf8')); arq.id = 'ponta-2'; arq.itens[1].dados = Buffer.alloc(2500000, 7).toString('base64');
  writeFileSync('/tmp/ponta-2.json', JSON.stringify(arq)); r = await manda(cx, '/tmp/ponta-2.json');
  c(r.cod === 0 && /[4-9] pedaços/.test(r.txt), 'texto, áudio de 2,5 MB e foto: ' + r.txt.trim());
  const onde = async () => { for (const q of [p, D]) if (await q.evaluate(async () => (await AudioDB.all('partes', ['cx-ponta-2'])).length)) return q; };
  await ate(p, () => !!Gravador.find('cx-ponta-2')); await ate(D, () => !!Gravador.find('cx-ponta-2')); await esvaziou(); const q = await onde();
  c(await q.evaluate(async () => { const l = await AudioDB.all('partes', ['cx-ponta-2']); return l.length === 2 && l[0].blob.size === 2500000; }), 'o áudio chega inteiro, byte por byte, com a foto');
  c([p, D].filter(x => x !== q).length === 1 && !(await [p, D].find(x => x !== q).evaluate(async () => (await AudioDB.all('partes', ['cx-ponta-2'])).length)) && await p.evaluate(() => S.gravacoes.length) === 2, 'só um aparelho recolheu; o outro recebe a lista pela conta');
  await p.evaluate(() => Caixa.mandarLigada(false)); await ate(D, () => !Caixa.ligada());
  r = await manda(cx, 'Não pode entrar', 'ponta-3'); c(r.cod === 1 && /desligada/.test(r.txt), 'caixa desligada: o remetente é avisado');
  c(!p.errs.length && !D.errs.length, 'sem erros no console ' + p.errs + D.errs);
} catch (e) { c(false, 'erro inesperado: ' + e.message); }
await b.close(); srv.close(); await env.cleanup();
console.log(`RESULTADO: ${ok} ok, ${falhas} falhas`); process.exit(falhas ? 1 : 0);
