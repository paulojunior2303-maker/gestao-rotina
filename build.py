"""Gera dist/gestao-rotina.html: um único arquivo com CSS e JS embutidos (abre com duplo clique).
   python3 build.py --teste  → dist/gestao-rotina-teste.html (canal de teste: dados separados, sem Google Drive).
   python3 build.py --enxuto → dist/gestao-rotina-enxuto.html (cópia enxuta: calendário + gravar; dados separados).
   python3 build.py --essencial → dist/gestao-rotina-essencial.html (FlowFire Essencial: app à parte, dados separados)."""
import re, base64, pathlib, sys
ESSENCIAL = '--essencial' in sys.argv
ENXUTO = '--enxuto' in sys.argv and not ESSENCIAL
TESTE = '--teste' in sys.argv and not ENXUTO and not ESSENCIAL
root = pathlib.Path(__file__).parent
html = (root / 'index.html').read_text(encoding='utf-8')
css = (root / 'css/styles.css').read_text(encoding='utf-8')
# Fontes embutidas (o arquivo único precisa funcionar sem internet, no APK e no link do Claude)
css = re.sub(r"url\('\.\./fonts/([^']+)'\)", lambda m: "url(data:font/woff2;base64," + base64.b64encode((root / 'fonts' / m.group(1)).read_bytes()).decode() + ")", css)
html = html.replace('<link rel="stylesheet" href="css/styles.css">', f'<style>\n{css}\n</style>')
html = html.replace('<link rel="manifest" href="manifest.webmanifest">\n', '')
icon = base64.b64encode((root / ('icon-essencial.svg' if ESSENCIAL else 'icon.svg')).read_bytes()).decode()   # Essencial: labaredas lilás em fundo claro
html = html.replace('href="icon.svg"', f'href="data:image/svg+xml;base64,{icon}"')
# Ícone do iPhone (Adicionar à Tela de Início). Site de teste: cópia em teste/icon-180.png (tools/publicar-teste.sh); os outros: endereço completo do site oficial
if ESSENCIAL:   # cópia em essencial/icon-180.png (tools/publicar-essencial.sh), gerada por android-app/tools/icones-essencial.js
    html = html.replace('href="icon-180.png"', 'href="https://paulojunior2303-maker.github.io/gestao-rotina/essencial/icon-180.png"')
elif not TESTE:
    html = html.replace('href="icon-180.png"', 'href="https://paulojunior2303-maker.github.io/gestao-rotina/icon-180.png"')
def inline(m):
    js = (root / m.group(1)).read_text(encoding='utf-8').replace('</script', '<\\/script')
    return f'<script>/* {m.group(1)} */\n{js}\n</script>'
html = re.sub(r'<script src="([^"]+)"></script>', inline, html)
if TESTE:
    html = html.replace('<title>FlowFire</title>', '<title>FlowFire (TESTE)</title>')
    html = html.replace('<script>/* js/utils.js */', "<script>window.APP_CHANNEL = 'teste';</script>\n<script>/* js/utils.js */", 1)
if ENXUTO:
    html = html.replace('<title>FlowFire</title>', '<title>FlowFire Enxuto (TESTE)</title>')
    html = html.replace('<script>/* js/utils.js */', "<script>window.APP_CHANNEL = 'enxuto';</script>\n<script>/* js/utils.js */", 1)
if ESSENCIAL:
    html = html.replace('<title>FlowFire</title>', '<title>FlowFire Essencial</title>')
    html = html.replace('<meta name="apple-mobile-web-app-title" content="FlowFire">', '<meta name="apple-mobile-web-app-title" content="Essencial">')
    html = html.replace('<div><strong>FlowFire</strong>', '<div><strong>FlowFire <span class="brand-ess">Essencial</span></strong>', 1)
    html = html.replace('<script>/* js/utils.js */', "<script>window.APP_CHANNEL = 'essencial';</script>\n<script>/* js/utils.js */", 1)
(root / 'dist').mkdir(exist_ok=True)
out = 'dist/gestao-rotina-essencial.html' if ESSENCIAL else 'dist/gestao-rotina-enxuto.html' if ENXUTO else 'dist/gestao-rotina-teste.html' if TESTE else 'dist/gestao-rotina.html'
(root / out).write_text(html, encoding='utf-8')
print(out, len(html) // 1024, 'KB')
