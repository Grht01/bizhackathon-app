"""Turns tools/app.src.css into app.css: puts the real color in place of every $name.
Plain colors, not CSS variables, because the browser in Android 6 does not know those.
Usage: python3 tools/build_css.py"""
import pathlib, re
ROOT = pathlib.Path(__file__).resolve().parents[1]
COLORS = {
 'navy': '#0B1736', 'navy2': '#14264B', 'orange': '#FF6B1A', 'peach': '#FFF0E7', 'bg': '#F7F8FA', 'white': '#FFFFFF',
 'ink': '#172033', 'soft': '#697386', 'line': '#E6E9EF', 'good': '#16A36A', 'warn': '#E6A23C', 'bad': '#DC4C4C',
 # Darker or paler partners, so words stay easy to read on the colors above
 'field': '#8D96A8', 'goodink': '#0B6B45', 'goodbg': '#E7F6EF', 'warnink': '#7A4E0B', 'warnbg': '#FDF4E3',
 'badink': '#B83232', 'badbg': '#FDEEEE', 'hotink': '#A33C05', 'press': '#F05E0E', 'fill': '#EDF0F5', 'onnavy': '#B9C3D9',
 # Chart colors, checked for color-blind viewers
 'academic': '#2F5FD0', 'mentor': '#E8590C', 'student': '#0E9F8E', 'volunteer': '#697386',
}
src = re.sub(r'/\* Edit.*?\*/\n', '', (ROOT / 'tools/app.src.css').read_text(), flags=re.S)
out = '/* Made by tools/build_css.py from tools/app.src.css. Do not edit here. */\n' + re.sub(r'\$(\w+)', lambda m: COLORS[m[1]], src)
(ROOT / 'app.css').write_text(out)
