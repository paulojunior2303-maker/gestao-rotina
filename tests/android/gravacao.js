// Gravação fora do app num Android de verdade (emulador), com a notificação e os botões reais. Chamado por emulador.sh, com o APK debug.
// Confere: sair do app, apagar a tela e tirar dos recentes não param a gravação; Pausar, Continuar e Encerrar na notificação;
// o Android matando o app no meio; e que a notificação nunca sobra. O microfone do emulador grava silêncio: a voz só se prova no aparelho.
const { execSync } = require('child_process');
const { adb, dorme, conectar } = require('./app.js');
const PKG = 'app.gestaorotina.lideranca', DIR = 'no_backup/gravacoes';
let falhas = 0;
const check = (c, m) => { if (!c) falhas++; console.log(c ? '  ok -' : '  XX -', m); };
const sh = c => adb(`shell "${c}"`), tenta = f => { try { return f(); } catch (e) { return ''; } };
const tam = () => tenta(() => sh(`run-as ${PKG} sh -c 'cat ${DIR}/*.aac' | wc -c`)) * 1;
const cresce = async (s = 4) => { const a = tam(); await dorme(s * 1000); return tam() - a; };
const notas = () => tenta(() => sh('dumpsys notification --noredact')).split('NotificationRecord(').slice(1).filter(x => x.includes(`pkg=${PKG}`) && /id=730[12]/.test(x.slice(0, 200)));
const nota = id => notas().find(x => x.slice(0, 200).includes(`id=${id}`)) || '';
const titulo = id => (/android\.title=\w+ \((.*?)\)\n/.exec(nota(id).replace(/\r/g, '')) || [])[1] || '';
const ate = async (f, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms; await dorme(500)) { const r = await f(); if (r) return r; } return false; };
const servico = () => /GravacaoService/.test(tenta(() => sh(`dumpsys activity services ${PKG}`)));
const abrir = url => sh(`am start -W ${url ? `-a android.intent.action.VIEW -d ${url}` : ''} -n ${PKG}/.MainActivity`);
const prazo = (f, ms, nome) => { let t; return Promise.race([f, new Promise((_, x) => { t = setTimeout(() => x(new Error('sem resposta: ' + nome)), ms); })]).finally(() => clearTimeout(t)); };
const app = async js => { const c = await prazo(conectar(), 90000, 'abrir o app'); try { return await prazo(c.js(js), 30000, js.slice(0, 120)); } finally { c.fim(); } };
const segundos = t => { const m = /(\d+):(\d\d)/.exec(t || ''); return m ? m[1] * 60 + +m[2] : -1; };
const texto = id => (/android\.text=\w+ \((.*?)\)\n/.exec(nota(id).replace(/\r/g, '')) || [])[1] || '';
const gravar = () => app("(async () => { await Gravador.pronto; const g = await Gravador.start(); delete g.pilha; App.go('dashboard'); return Gravador.cur && Gravador.cur.nativa ? g.id : ''; })()");
// O que está na tela, lido por Tela.java (o "uiautomator dump" não serve: ele espera a tela parar, e o tempo da notificação não para)
const tela = () => sh(`CLASSPATH=/system/framework/uiautomator.jar:${apkTeste} app_process /system/bin ${PKG}.Tela`).split(/\r?\n/).map(l => /^(-?\d+) (-?\d+) (-?\d+) (-?\d+) (.*)$/.exec(l)).filter(Boolean).map(m => ({ x: (+m[1] + +m[3]) / 2 | 0, y: (+m[2] + +m[4]) / 2 | 0, t: m[5] }));
const foto = nome => tenta(() => console.log(`IMAGEM ${nome}.png ` + execSync('adb exec-out screencap -p', { maxBuffer: 3e7 }).toString('base64')));
async function tocar(texto) {   // abre a gaveta de notificações e toca no botão, como uma pessoa
  sh('cmd statusbar expand-notifications'); await dorme(1500);
  let q = null, l = [];
  for (let i = 0; i < 4 && !q; i++) {
    l = tela(); q = l.find(x => x.t.toLowerCase() === texto.toLowerCase());
    if (!q) { const n = l.find(x => /^(FlowFire está gravando|Gravação pausada)/.test(x.t)); if (n) sh(`input swipe ${n.x} ${n.y} ${n.x} ${n.y + 500} 400`); await dorme(1200); }
  }
  foto('notificacao-' + texto.toLowerCase());
  if (!q) { check(false, `botão "${texto}" na notificação; na tela: ${l.map(x => x.t).join(' | ')}`); sh('cmd statusbar collapse'); return; }
  sh(`input tap ${q.x} ${q.y}`); await dorme(1500); sh('cmd statusbar collapse'); await dorme(600);
}
const tarefa = () => (/taskId=(\d+)/.exec(sh('dumpsys activity activities').split('\n').filter(l => l.includes(PKG)).join('\n')) || /#(\d+)/.exec(sh('dumpsys activity activities').split('\n').filter(l => l.includes('Task{') && l.includes(PKG)).join('\n')) || [])[1];
const tirarDosRecentes = async () => { sh('input keyevent 3'); await dorme(1500); const t = tarefa(); console.log('  tarefa', t); sh(`am stack remove ${t}`); await dorme(2500); };
// O áudio que chegou ao app abre num tocador e dura o que a tela diz
const audio = id => app(`(async () => { const g = Gravador.find('${id}'), l = await AudioDB.all('partes', ['${id}']); let s = 0; for (const x of l) s += (await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await x.blob.arrayBuffer())).duration; return { dur: g.dur, real: s, status: g.status, rec: !!g.recuperada, partes: g.partes.map(p => p.st).join(), gravando: !!Gravador.cur }; })()`);
// Espera o app terminar de abrir e de buscar o áudio, e diz quanto levou
const chegou = async id => { const t = Date.now(); const ok = await ate(() => app(`!Gravador.cur && Gravador.find('${id}').status !== 'gravando'`), 30000); console.log(`   áudio no app em ${Date.now() - t} ms`, ok ? '' : await app(`JSON.stringify({ sinc: !!Gravador.sinc, abrindo: !!Gravador.abrindo, ids: !!AudioDB.ids, visivel: document.visibilityState, g: Gravador.find('${id}') })`)); return audio(id); };

// Uma parte que quebra não esconde o resultado das outras
const parte = async (nome, f) => { console.log(nome); try { await f(); } catch (e) { check(false, `parou no meio: ${e.stack}`); } };
let apkTeste = '';

(async () => {
  apkTeste = sh(`pm path ${PKG}.test`).replace(/^package:/, '');
  sh('settings put system screen_off_timeout 600000'); sh('locksettings set-disabled true || true');
  sh(`am force-stop ${PKG}`); abrir();
  let id, n, a;
  await parte('[1] Sair do app e apagar a tela', async () => {
    id = await gravar(); check(!!id, 'o serviço do Android começou a gravar'); await dorme(2500);
    check(titulo(7301) === 'FlowFire está gravando' && /"Pausar"/.test(nota(7301)) && /"Encerrar"/.test(nota(7301)), `notificação fixa com os botões (${titulo(7301)})`);
    sh('input keyevent 3'); await dorme(1000); n = await cresce(); check(n > 5000, `na tela inicial do celular: continua gravando (+${n} bytes)`);
    sh('input keyevent 26'); await dorme(1500); n = await cresce(6); check(n > 5000, `com a tela apagada: continua gravando (+${n} bytes)`);
    sh('input keyevent 224'); sh('wm dismiss-keyguard'); await dorme(1000);
  });

  await parte('[2] Botões da notificação', async () => {
    const antes = tam(); await tocar('Pausar'); n = await cresce(3); check(/^Gravação pausada em \d/.test(titulo(7301)) && /"Continuar"/.test(nota(7301)) && n === 0, `Pausar: a notificação diz "${titulo(7301)}" e nada é gravado (+${n})`);
    check(await app('Gravador.pausada()'), 'o app mostra a mesma coisa');
    await tocar('Continuar'); n = await cresce(3); check(titulo(7301) === 'FlowFire está gravando' && n > 3000, `Continuar: volta a gravar (+${n} bytes)`);
    check(tam() > antes + n, `o que foi gravado antes da pausa continua lá (${antes} -> ${tam()} bytes)`);
  });

  await parte('[3] Tirar o app da lista de recentes', async () => {
    await tirarDosRecentes(); n = await cresce(); check(servico() && titulo(7301) === 'FlowFire está gravando' && n > 5000, `a tela do app acabou e a gravação segue (+${n} bytes)`);
    abrir('flowfire://gravacao'); n = Date.now();
    check(await ate(() => app(`!!Gravador.cur && Gravador.cur.g.id === '${id}' && !!document.querySelector('.gv-tela')`), 30000), 'tocar na notificação: o app reassume a mesma gravação e mostra a tela dela'); console.log(`   em ${Date.now() - n} ms`);
    sh('input keyevent 3'); await dorme(800); await tocar('Encerrar');
    check(await ate(() => !nota(7301) && !servico()) && titulo(7302) === 'Gravação salva', 'Encerrar: a notificação de gravando some e fica o aviso "Gravação salva"');
    const total = segundos(texto(7302)); abrir(); a = await chegou(id);
    check(!a.gravando && a.status !== 'gravando' && a.real > 30 && Math.abs(a.real - a.dur) <= 2 && Math.abs(a.real - total) <= 2, `o áudio chegou ao app inteiro e toca (${total} s na notificação; ${JSON.stringify(a)})`);
    check(await ate(() => !nota(7302) && !tam()), 'aviso dispensado ao abrir; a cópia do Android só saiu depois de guardada');
  });

  await parte('[4] O Android mata o app no meio', async () => {
    id = await gravar(); await dorme(7000); sh('input keyevent 3'); await dorme(800);
    adb('root'); sh(`kill -9 ${sh(`pidof ${PKG}`).split(/\s+/)[0]}`); const morto = Date.now();
    // Quem tira a notificação de um processo morto é o Android: no emulador cheio pode passar de 1,5 s. O tempo fica no registro
    const sumiu = await ate(() => titulo(7301) !== 'FlowFire está gravando', 10000); check(sumiu, `a notificação de gravando não sobra (${Date.now() - morto} ms)`);
    check(await ate(() => titulo(7302) === 'A gravação parou', 40000), 'o aviso diz que a gravação parou');
    console.log('  ', texto(7302));
    abrir(); a = await chegou(id);
    check(a.rec && !a.gravando && a.status !== 'gravando' && a.real > 4 && Math.abs(a.real - a.dur) <= 1, `o áudio até ali foi salvo e toca (${JSON.stringify(a)})`);
  });

  await parte('[5] Gravação dentro de um formulário (era a notificação presa)', async () => {
    await app('Recorder.start(() => {}).then(() => true)'); await ate(() => nota(7301)); check(/gravando/.test(titulo(7301)) && !/"Pausar"/.test(nota(7301)), 'aviso fixo, sem botões que não funcionariam');
    await tirarDosRecentes(); check(await ate(() => !nota(7301) && !servico()), 'a tela fechou: o aviso some junto');
  });
  console.log(falhas ? `${falhas} falhas` : 'Gravação: tudo certo.'); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e.stack); process.exit(1); });
