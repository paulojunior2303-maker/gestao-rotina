"""Gera dist/gestao-rotina.html: um único arquivo com CSS e JS embutidos (abre com duplo clique).
   python3 build.py --teste  → dist/gestao-rotina-teste.html (site de teste: mesmo código, dados separados)."""
import re, base64, pathlib, sys
TESTE = '--teste' in sys.argv
root = pathlib.Path(__file__).parent
html = (root / 'index.html').read_text(encoding='utf-8')
css = (root / 'css/styles.css').read_text(encoding='utf-8')
# Fontes embutidas (o arquivo único precisa funcionar sem internet, no APK e no link do Claude)
css = re.sub(r"url\('\.\./fonts/([^']+)'\)", lambda m: "url(data:font/woff2;base64," + base64.b64encode((root / 'fonts' / m.group(1)).read_bytes()).decode() + ")", css)
html = html.replace('<link rel="stylesheet" href="css/styles.css">', f'<style>\n{css}\n</style>')
html = html.replace('<link rel="manifest" href="manifest.webmanifest">\n', '')
icon = base64.b64encode((root / 'icon.svg').read_bytes()).decode()
html = html.replace('href="icon.svg"', f'href="data:image/svg+xml;base64,{icon}"')
# Ícone do iPhone (Adicionar à Tela de Início). Site de teste: cópia em teste/icon-180.png (tools/publicar-teste.sh); os outros: endereço completo do site oficial
if not TESTE:
    html = html.replace('href="icon-180.png"', 'href="https://paulojunior2303-maker.github.io/gestao-rotina/icon-180.png"')
if TESTE:   # caixa de e-mails inventados, para testar o Gmail sem conta; não entra no app oficial
    html = html.replace('<script src="js/gmail.js"></script>', '<script src="js/gmail.js"></script>\n  <script src="js/gmail-simulado.js"></script>')
def inline(m):
    js = (root / m.group(1)).read_text(encoding='utf-8').replace('</script', '<\\/script')
    return f'<script>/* {m.group(1)} */\n{js}\n</script>'
html = re.sub(r'<script src="([^"]+)"></script>', inline, html)
if TESTE:
    html = html.replace('<title>FlowFire</title>', '<title>FlowFire (TESTE)</title>')
    html = html.replace('<script>/* js/utils.js */', "<script>window.APP_CHANNEL = 'teste';</script>\n<script>/* js/utils.js */", 1)
(root / 'dist').mkdir(exist_ok=True)
out = 'dist/gestao-rotina-teste.html' if TESTE else 'dist/gestao-rotina.html'
(root / out).write_text(html, encoding='utf-8')
print(out, len(html) // 1024, 'KB')
