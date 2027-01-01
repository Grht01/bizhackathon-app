"""Turns tools/app.src.css into app.css. Usage: python3 tools/build_css.py"""
import pathlib, re
ROOT = pathlib.Path(__file__).resolve().parents[1]
#        light      dark
COLORS = {
 'bg':      ('#FFFFFF', '#161412'), 'surface': ('#FFFFFF', '#24201D'), 'field':  ('#FFFFFF', '#24201D'),
 'ink':     ('#1A1A1A', '#F7F3F0'), 'soft':    ('#5F5751', '#B9AFA8'), 'line':   ('#E4DCD6', '#3D3732'),
 'outline': ('#8A817A', '#8F857D'), 'tint':    ('#FFF1EA', '#33241B'), 'link':   ('#B83D08', '#FF8A57'),
 'btn':     ('#B83D08', '#FF8A57'), 'btnink':  ('#FFFFFF', '#1A1A1A'), 'off':    ('#E4DCD6', '#3D3732'),
 'ok':      ('#1F7A4D', '#6FD3A0'), 'err':     ('#A3123A', '#FF93A8'), 'danger': ('#A3123A', '#B3204A'),
 'bar':     ('#DDD3CC', '#4F4740'), 'onbar':   ('#F56726', '#B83D08'), 'focus':  ('#1A1A1A', '#F7F3F0'),
}
src = (ROOT / 'tools/app.src.css').read_text()
def rule(m):
    decl = m.group(0)
    light = re.sub(r'\$(\w+)', lambda k: COLORS[k[1]][0], decl)
    return light + ';' + re.sub(r'\$(\w+)', lambda k: f'var(--{k[1]})', decl)
body = re.sub(r'[\w-]+:[^;{}]*\$\w+[^;{}]*', rule, re.sub(r'/\* Edit.*?\*/\n', '', src, flags=re.S))
names = lambda i: ''.join(f'--{k}:{v[i]};' for k, v in COLORS.items())
out = f'/* Made by tools/build_css.py from tools/app.src.css. Do not edit here. */\n:root{{{names(0)}color-scheme:light}}\n@media(prefers-color-scheme:dark){{:root{{{names(1)}color-scheme:dark}}}}\n/* The sign-in page stays white, because the event logo is dark blue. */\nhtml.plain{{{names(0)}color-scheme:light}}\n' + body
assert '$' not in out
(ROOT / 'app.css').write_text(out)
