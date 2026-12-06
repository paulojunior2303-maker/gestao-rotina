// Ícones do FlowFire Essencial: as mesmas labaredas do FlowFire, em lilás sobre fundo claro (pedido do usuário, para distinguir no celular).
// Gera os arquivos que o workflow essencial-apk.yml copia por cima do app Android (android-app/essencial/res),
// o ícone do site (icon-essencial.svg, embutido pelo build.py --essencial) e o do iPhone (android-app/essencial/icon-180.png).
// Uso (na raiz do repositório): node android-app/tools/icones-essencial.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const OUT = path.join(__dirname, '../essencial');
const RES = path.join(OUT, 'res');
const BG = '#f4eeff', FLAME = '#9a6cf0';
// Labaredas (mesmo desenho do icon.svg), k = escala em volta do centro (256,256)
const mark = (k = 1) => `<g transform="translate(256 256) scale(${k}) translate(-256 -256)"><g transform="translate(5.2 -16.0) scale(0.8000)"><path d="M352 128 C 395 175 398 240 360 282 C 330 315 280 340 252 378 C 232 405 225 445 222 480 C 190 455 175 405 188 365 C 205 315 255 285 300 255 C 340 228 360 185 352 128 Z" fill="${FLAME}"/><path d="M425 275 C 452 330 445 380 405 412 C 370 440 330 455 308 490 C 296 510 288 530 285 552 C 262 520 262 470 290 438 C 318 405 368 390 398 360 C 424 335 432 305 425 275 Z" fill="${FLAME}"/></g></g>`;
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 512 512" preserveAspectRatio="xMidYMid slice">${body}</svg>`;
const ICON = { full: `<rect width="512" height="512" rx="112" fill="${BG}"/>${mark(1)}`, round: `<circle cx="256" cy="256" r="256" fill="${BG}"/>${mark(.92)}`, fg: mark(.62), square: `<rect width="512" height="512" fill="${BG}"/>${mark(1)}` };
const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const mk = d => fs.mkdirSync(d, { recursive: true });
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const shot = async (w, h, html, file) => {
    mk(path.dirname(file));
    await p.setViewportSize({ width: w, height: h });
    await p.setContent(`<html><body style="margin:0;background:transparent">${html}</body></html>`);
    await p.screenshot({ path: file, omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
  };
  for (const [d, f] of Object.entries(DENS)) {
    const s = 48 * f, fg = 108 * f;
    await shot(s, s, svg(s, s, ICON.full), `${RES}/mipmap-${d}/ic_launcher.png`);
    await shot(s, s, svg(s, s, ICON.round), `${RES}/mipmap-${d}/ic_launcher_round.png`);
    await shot(fg, fg, svg(fg, fg, ICON.fg), `${RES}/mipmap-${d}/ic_launcher_foreground.png`);
  }
  // Telas de abertura: fundo claro com as labaredas no centro
  const splash = (w, h) => `<div style="width:${w}px;height:${h}px;background:${BG};display:grid;place-items:center"><svg width="${Math.round(Math.min(w, h) * .3)}" height="${Math.round(Math.min(w, h) * .3)}" viewBox="0 0 512 512">${mark(1)}</svg></div>`;
  const sizes = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] };
  for (const [d, [w, h]] of Object.entries(sizes)) {
    await shot(w, h, splash(w, h), `${RES}/drawable-port-${d}/splash.png`);
    await shot(h, w, splash(h, w), `${RES}/drawable-land-${d}/splash.png`);
  }
  await shot(480, 320, splash(480, 320), `${RES}/drawable/splash.png`);
  // iPhone (Adicionar à Tela de Início): quadrado sem cantos (o iOS arredonda)
  await shot(180, 180, svg(180, 180, ICON.square), `${OUT}/icon-180.png`);
  await b.close();
  // Ícone do site (favicon), embutido pelo build.py --essencial
  fs.writeFileSync(path.join(ROOT, 'icon-essencial.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${ICON.full}</svg>`);
  console.log('ícones do Essencial gerados');
})();
