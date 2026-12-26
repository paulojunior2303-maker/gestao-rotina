// Conversa com o app dentro do emulador (WebView do APK debug) pelo protocolo do Chrome. Usado por emulador.sh.
const { execSync } = require('child_process');
const adb = c => execSync('adb ' + c, { encoding: 'utf8' }).trim();
const dorme = ms => new Promise(r => setTimeout(r, ms));
async function conectar() {
  for (let i = 0; i < 40; i++) {
    try {
      const pid = adb('shell pidof app.gestaorotina.lideranca').split(/\s+/)[0];
      adb(`forward tcp:9333 localabstract:webview_devtools_remote_${pid}`);
      const l = await (await fetch('http://127.0.0.1:9333/json')).json();
      const alvo = l.find(x => x.type === 'page' && /localhost/.test(x.url));
      if (alvo) {
        const ws = new WebSocket(alvo.webSocketDebuggerUrl.replace(/ws:\/\/[^/]+/, 'ws://127.0.0.1:9333'));
        await new Promise((r, x) => { ws.onopen = r; ws.onerror = () => x(new Error('sem conexão')); });
        let n = 0; const esp = new Map();
        ws.onmessage = m => { const d = JSON.parse(m.data); if (esp.has(d.id)) esp.get(d.id)(d.result); };
        const js = expr => new Promise((r, x) => { const id = ++n; esp.set(id, d => d.exceptionDetails ? x(new Error(d.exceptionDetails.exception.description)) : r(d.result.value)); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } })); });
        if (await js("typeof S !== 'undefined' && !!S && !!document.querySelector('#view > *')")) return { js, fim: () => ws.close() };
        ws.close();
      }
    } catch (e) { /* o app ainda está abrindo */ }
    await dorme(1500);
  }
  throw new Error('o app não abriu no emulador');
}
const PASSOS = {
  async itens(js) {
    await js(`(() => { const t = U.today(); S.settings.workStart = '08:00'; S.settings.workEnd = '18:00';
      const tk = (id, title, x) => S.tasks.push({ id, title, status: 'pendente', priority: 'media', category: 'administrativo', createdAt: new Date().toISOString(), dueDate: t, ...x });
      S.events.push({ id: 'e1', date: t, time: '08:30', title: 'Reunião cedo', reuniao: true }, { id: 'e2', date: t, time: '14:00', title: 'Visita ao cliente' }, { id: 'e3', date: t, time: '19:30', title: 'Jantar' });
      tk('t1', 'Conferir escala', { dueTime: '11:00', dur: 60 }); tk('t2', 'Ligar para o fornecedor', { dueTime: '16:00', dur: 30 }); tk('t3', 'Comprar luvas', {}); tk('t4', 'Responder e-mails', {});
      tk('t5', 'Enviar relatório', { dueDate: '2026-11-20' }); tk('t6', 'Pagar fornecedor', { dueDate: '2026-11-10' }); tk('t7', 'Feita', { dueDate: '2026-11-05', status: 'concluida' });
      S.events.push({ id: 'e4', date: '2026-11-17', time: '09:00', title: 'Treinamento' }, { id: 'e5', date: '2026-10-14', time: '09:00', title: 'Visita de outubro' }); commit(); })()`);
    await dorme(3000);
    return js('!!Widget.plugin() && Widget.timer === null');
  },
  async agenda(js) { await dorme(2500); const ok = await js("App.route === 'dashboard' && App.ui.hjTl === true && !!document.querySelector('.timeline')"); await js("location.hash = '#tarefas'"); await dorme(800); return ok; },
  async 'agenda-aberta'(js) { await dorme(1500); return js("App.route === 'dashboard' && App.ui.hjTl === true"); },
  async dia(js) { await dorme(1500); return js("App.route === 'tarefas' && App.ui.tkAba === 'mes' && Cal.st().sel === '2026-11-20'"); },
  // A folha abre preenchida, uma vez só, e nada é gravado; depois fecha
  async captura(js) { await dorme(2500); const ok = await js("document.querySelectorAll('.modal-wrap.open').length === 1 && document.querySelector('#cap-t').value === 'Comprar luvas amanhã' && !S.tasks.some(x => x.veio)"); await js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))"); await dorme(500); return ok; },
};
module.exports = { adb, dorme, conectar };
if (require.main === module) (async () => {
  const p = process.argv[2], { js, fim } = await conectar();
  const ok = await PASSOS[p](js); fim();
  console.log(ok ? '  ok -' : '  XX -', p);
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e.message); process.exit(1); });
