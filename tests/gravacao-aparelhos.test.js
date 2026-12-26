// Gravação feita no celular com a mesma conta aberta no PC (nuvem e IA simuladas): só quem tem o áudio mexe na gravação.
const { chromium } = require('playwright');
const F = require('./fake-fire');
let pass = 0, fail = 0;
const check = (c, m) => { if (c) { pass++; console.log('  ok -', m); } else { fail++; console.log('  XX -', m); } };
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const W = (p, ms = 300) => p.waitForTimeout(ms);
  const M = '.modal-wrap.open';
  const aparelho = async ia => {
    const p = await F.device(b, { uid: 'u1', email: 'ana@teste.com', name: 'Ana' });
    await p.context().grantPermissions(['microphone'], { origin: 'http://localhost:8765' });
    await p.context().route('https://generativelanguage.googleapis.com/**', r => {
      if (ia.fora) return r.abort('internetdisconnected');
      ia.n = (ia.n || 0) + 1;
      const ata = JSON.stringify(r.request().postDataJSON()).includes('Tarefa: /ata');
      return r.fulfill({ json: { candidates: [{ content: { parts: [{ text: ata ? JSON.stringify({ tratados: [], combinados: [], ata: 'ATA: escala do sábado' }) : '— Falamos da escala do sábado.' }] } }] } });
    });
    return p;
  };
  const espera = async (p, fn, arg, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.evaluate(fn, arg).catch(() => false)) return true; await W(p, 250); } return false; };
  const g = (p, i = 0) => p.evaluate(i => { const x = S.gravacoes[i]; return x && { status: x.status, vazia: !!x.vazia, resumo: x.resumo, st: x.partes.map(y => y.st).join() }; }, i);
  const processar = p => p.evaluate(() => Gravador.processar());
  const abrir = async p => { await p.reload(); await W(p, 1500); await processar(p); await W(p, 1800); };   // 1,8 s: o que mudou aqui já subiu
  const gravar = async p => { await p.evaluate(() => { Gravador.SEG_MS = 3000; Gravador.SLICE_MS = 500; Gravador.start().then(g => { delete g.pilha; g.tipo = 'reuniao'; App.render(); }); }); await W(p, 1500); };
  const encerrar = async p => { await p.click('.gv-bar'); await p.click(`${M} [data-stop]`); await W(p, 600); await p.evaluate(() => Voz.j && Voz.j.m.close()); await W(p, 300); };

  const iaCel = { fora: true }, iaPc = {};
  const cel = await aparelho(iaCel), pc = await aparelho(iaPc);
  await cel.evaluate(() => { S.settings.ia.key = 'chave-de-teste'; commit(); Actions.fireEntrar(); }); await W(cel, 1200);
  await pc.evaluate(() => Actions.fireEntrar()); await W(pc, 1200);

  console.log('\n[1] A gravação espera no celular e o FlowFire é aberto no PC');
  await gravar(cel); await encerrar(cel);
  check(await espera(pc, () => (S.gravacoes[0] || {}).status === 'pendente'), 'o PC recebe a gravação esperando');
  await abrir(pc);
  let x = await g(pc);
  check(x.status === 'pendente' && ['pend', 'erro'].includes(x.st), `o PC não mexe na gravação (${x.status}, partes: ${x.st})`);
  check(!(await g(cel)).vazia && !(await g(cel)).st.includes('perdida'), 'no celular ela continua esperando, com o áudio');
  await pc.evaluate(() => { App.go('gravacoes'); }); await W(pc);
  check(!(await pc.locator('[data-act=gvRetry]').count()) && (await pc.textContent('#view')).includes('outro aparelho'), 'lista no PC: diz que o áudio está em outro aparelho, sem "Tentar agora"');
  await pc.evaluate(() => Actions.gvOpen({ id: S.gravacoes[0].id })); await W(pc);
  check(!(await pc.locator('[data-act=gvRetry], [data-act=gvDelAudio]').count()) && (await pc.textContent('.gv-status')).includes('outro aparelho'), 'detalhe no PC: a mesma explicação');
  check(await pc.evaluate(() => document.documentElement.scrollWidth) <= 390, 'a tela cabe no celular');
  await pc.screenshot({ path: require('path').join(__dirname, 'output/gravacao-outro-aparelho.png') });
  await cel.evaluate(() => { App.go('gravacoes'); }); await W(cel);
  check(await cel.locator('[data-act=gvRetry]').count() === 1, 'no celular continua o "Tentar agora"');

  console.log('\n[2] A internet volta no celular');
  iaCel.fora = false; await processar(cel);
  check(await espera(cel, () => S.gravacoes[0].status === 'pronta'), 'o celular transcreve e resume');
  check((await g(cel)).resumo.includes('escala do sábado'), 'com o resumo certo');
  check(await espera(pc, () => S.gravacoes[0].status === 'pronta' && S.gravacoes[0].resumo.includes('escala')), 'o resumo chega no PC');
  check(!iaPc.n, 'o PC não usou a IA');

  console.log('\n[3] Refazer o resumo no PC, que não tem a transcrição');
  await pc.evaluate(() => Actions.gvOpen({ id: S.gravacoes[0].id })); await W(pc);
  check(!(await pc.locator('[data-act=gvRedo]').count()), 'o PC não oferece "Refazer resumo"');
  await pc.evaluate(() => { S.gravacoes[0].status = 'processando'; commit(); }); await processar(pc); await W(pc, 1800);
  check((await g(pc)).resumo.includes('escala'), 'e o resumo não é apagado se a gravação voltar para a fila');
  await processar(cel);
  check(await espera(cel, () => S.gravacoes[0].status === 'pronta' && S.gravacoes[0].resumo.includes('escala')), 'quem refaz é o celular');

  console.log('\n[4] Gravação que uma versão antiga já tinha dado como perdida');
  await cel.evaluate(() => { const y = S.gravacoes[0]; y.partes.forEach(p => { p.st = 'perdida'; }); Object.assign(y, { status: 'pronta', vazia: true, resumo: '' }); delete y.dev; commit(); }); await W(cel, 1800);
  await abrir(pc);
  check((await g(pc)).st.includes('perdida'), 'o PC, sem o áudio, não tenta recuperar');
  await cel.reload();
  check(await espera(cel, () => { const y = S.gravacoes[0]; return y.status === 'pronta' && !y.vazia && y.resumo.includes('escala'); }), 'o celular acha o áudio e refaz a transcrição e o resumo');
  check(await cel.evaluate(() => S.events.filter(e => e.gravacaoId === S.gravacoes[0].id).length) === 1, 'sem duplicar a reunião');

  console.log('\n[5] Gravando no celular enquanto o PC é aberto e usado');
  await gravar(cel); await W(cel, 1800);
  await abrir(pc);
  check((await g(pc, 1)).status === 'gravando' && !(await g(pc, 1)).st.includes('perdida'), 'o PC não encerra a gravação do celular');
  await pc.evaluate(() => { S.tasks.push({ id: 'pc1', title: 'Tarefa do PC', status: 'pendente', priority: 'media', category: 'equipe', createdAt: new Date().toISOString() }); commit(); });
  check(await espera(cel, () => S.tasks.some(t => t.id === 'pc1')), 'a tarefa criada no PC chega no celular durante a gravação');
  await W(cel, 3500); await encerrar(cel);
  check(await espera(cel, () => { const y = S.gravacoes[1]; return y.status === 'pronta' && y.partes.length >= 3 && y.partes.every(p => p.st === 'ok' || (p.st === 'perdida' && !p.dur)); }), `encerrada: todas as partes transcritas (${JSON.stringify(await cel.evaluate(() => S.gravacoes[1].partes.map(p => [p.st, p.dur])))})`);

  console.log('\n[6] Gravação antiga, sem a marca do aparelho');
  iaCel.fora = true; await gravar(cel); await encerrar(cel);
  await cel.evaluate(() => { delete S.gravacoes[2].dev; commit(); }); await W(cel, 1800);
  await abrir(pc);
  check(!(await g(pc, 2)).st.includes('perdida') && !(await g(pc, 2)).vazia, 'o PC também não mexe');
  iaCel.fora = false; await processar(cel);
  check(await espera(cel, () => S.gravacoes[2].status === 'pronta' && !!S.gravacoes[2].resumo), 'e o celular transcreve');

  const errs = F.pages.flatMap(p => p.errs);
  check(!errs.length, 'nenhum erro de JavaScript' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(`\nRESULTADO: ${pass} ok, ${fail} falhas`);
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('ERRO NO TESTE:', e.message); process.exit(1); });
