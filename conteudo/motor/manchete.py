# Motor de posts do Via Pesados no formato "manchete" (aprovado pelo dono em 26/11/2026):
# foto grande no alto escurecendo até o preto, título Inter 900 em CAIXA ALTA com o fim em laranja, texto embaixo.
# Roda no Mac e na nuvem (Linux): só precisa de Python 3 com playwright (chromium) e Pillow.
#
# Uso: python3 conteudo/motor/manchete.py conteudo/posts/<pasta-do-post>
#   lê   <pasta>/roteiro.json
#   grava <pasta>/slides/slide-NN.jpg (o que vai para a fila), prancha.jpg (revisão) e capa-360.jpg
# Caminhos no roteiro: "@fotos/x.jpg" = biblioteca conteudo/fotos; qualquer outro é relativo à pasta do post.
import json, pathlib, re, sys
from playwright.sync_api import sync_playwright
from PIL import Image

MOTOR = pathlib.Path(__file__).resolve().parent
MARCA = MOTOR.parent / 'marca'
FOTOS = MOTOR.parent / 'fotos'
if len(sys.argv) < 2: sys.exit('Uso: python3 conteudo/motor/manchete.py <pasta-do-post>')
AQUI = pathlib.Path(sys.argv[1]).resolve()
W, H = 1080, 1350
roteiro = json.loads((AQUI / 'roteiro.json').read_text())

def cor(txt, classe='or'):
    txt = txt.replace('R$ ', 'R$\u00a0').replace('+R$', '+R$').replace(' mil', '\u00a0mil')
    return re.sub(r'\*(.+?)\*', rf'<span class="{classe}">\1</span>', txt)

CSS = f"""
@font-face {{ font-family: Inter; src: url('{(MARCA/'Inter-latin.woff2').as_uri()}'); font-weight: 100 900; }}
* {{ margin:0; padding:0; box-sizing:border-box; }}
body {{ width:{W}px; height:{H}px; overflow:hidden; font-family: Inter; -webkit-font-smoothing:antialiased; }}
.s {{ position:relative; width:{W}px; height:{H}px; overflow:hidden; padding:0 64px; display:flex; flex-direction:column; }}
.claro {{ background:#F5F3EF; color:#0B0B0C; }}
.escuro {{ background:#060607; color:#F5F3EF; }}
.or {{ color:#FF6E00; }}
.escuro .cr {{ color:#F3DFB4; }} .claro .cr {{ color:#FF6E00; }}
.topo {{ height:96px; display:flex; align-items:center; justify-content:space-between; font-size:21px; font-weight:500; letter-spacing:-0.005em; opacity:.85; flex:none; }}
.topo span {{ flex:1; }} .topo span:nth-child(2) {{ text-align:center; }} .topo span:nth-child(3) {{ text-align:right; }}
h2 {{ font-size:84px; font-weight:700; letter-spacing:-0.035em; line-height:1.02; margin-top:22px; }}
.regua {{ height:2px; background:currentColor; opacity:.16; margin:40px 0 36px; flex:none; }}
.corpo {{ font-size:50px; font-weight:500; letter-spacing:-0.022em; line-height:1.2; }}
.corpo b {{ font-weight:700; }}
.lista {{ list-style:none; font-size:48px; font-weight:500; letter-spacing:-0.02em; line-height:1.25; }}
.lista li {{ margin-top:14px; }}
.lista b, .corpo b {{ font-weight:700; white-space:nowrap; }}
.rot {{ font-size:38px; font-weight:700; text-decoration:underline; text-underline-offset:8px; text-decoration-thickness:2px; margin-bottom:6px; }}
.fecha {{ font-size:50px; font-weight:600; letter-spacing:-0.022em; line-height:1.2; }}
.foto {{ width:100%; border-radius:6px; background-size:cover; flex:none; margin-top:36px; }}
.empurra {{ flex:1; }}
.base {{ padding-bottom:64px; }}
/* capa */
.capa {{ background:#060607; color:#fff; padding:0; }}
.capa .img {{ position:absolute; inset:0; background-size:cover; filter:brightness(.82) contrast(1.08) saturate(.9); }}
.capa .sombra {{ position:absolute; inset:0; background:linear-gradient(180deg, rgba(6,6,7,.55) 0%, rgba(6,6,7,0) 22%, rgba(6,6,7,0) 34%, rgba(6,6,7,.78) 52%, #060607 74%); }}
.capa .topo {{ position:relative; padding:0 64px; opacity:.9; }}
.capa .miolo {{ position:absolute; left:0; right:0; bottom:70px; padding:0 60px; text-align:center; }}
.perfil {{ display:inline-flex; align-items:center; gap:16px; font-size:32px; font-weight:600; letter-spacing:-0.01em; margin-bottom:30px; }}
.perfil i {{ width:62px; height:62px; border-radius:50%; background:#FF6E00 url('{(MARCA/'logo-reduzida.svg').as_uri()}') center/72% no-repeat; display:block; }}
.manchete {{ font-size:104px; font-weight:900; text-transform:uppercase; letter-spacing:-0.045em; line-height:.93; }}
.sub {{ margin-top:34px; font-size:33px; font-weight:700; text-transform:uppercase; letter-spacing:-0.005em; line-height:1.22; }}
.sub .or {{ margin-right:8px; }}
/* tela do sistema */
.tela {{ position:absolute; left:50%; width:560px; margin-left:-280px; border-radius:56px; border:12px solid #1B1B1E; box-shadow:0 40px 90px rgba(0,0,0,.35); overflow:hidden; }}
.tela img {{ display:block; width:100%; }}
.logo {{ height:46px; }}
/* lâmina cheia: igual à capa */
.cheio {{ background:#060607; color:#fff; padding:0; }}
.cheio .img {{ position:absolute; left:0; right:0; top:0; height:820px; background-size:cover; filter:brightness(.82) contrast(1.08) saturate(.9); }}
.cheio .sombra {{ position:absolute; inset:0; background:linear-gradient(180deg, rgba(6,6,7,.55) 0px, rgba(6,6,7,0) 150px, rgba(6,6,7,0) 560px, rgba(6,6,7,.85) 720px, #060607 820px); z-index:2; }}
.cheio .topo {{ position:relative; z-index:3; padding:0 64px; opacity:.9; }}
.cheio .baixo {{ position:absolute; left:60px; right:60px; bottom:70px; z-index:3; text-align:center; }}
.cheio .tit {{ font-size:92px; font-weight:900; text-transform:uppercase; letter-spacing:-0.045em; line-height:.93; }}
.cheio .corpo {{ font-size:40px; font-weight:500; margin-top:30px; color:#E9E6E0; line-height:1.22; }}
.cheio .lista {{ font-size:42px; margin-top:24px; }}
.cheio .lista li {{ margin-top:8px; }}
.cheio .rot {{ display:none; }}
.cheio .fecha {{ font-size:33px; color:#fff; font-weight:700; text-transform:uppercase; letter-spacing:-0.005em; line-height:1.22; margin-top:34px; }}
.cheio .fecha .seta {{ color:#FF6E00; margin-right:8px; }}
.cheio .tela {{ z-index:1; }}
.cartao {{ position:absolute; left:90px; right:90px; z-index:3; background:rgba(245,243,239,.97); color:#0B0B0C; border-radius:28px; padding:34px 40px 26px; box-shadow:0 40px 100px rgba(0,0,0,.55); }}
.cartao .ct {{ font-size:22px; font-weight:700; letter-spacing:.12em; text-transform:uppercase; color:#8A857D; margin-bottom:10px; }}
.cartao .ln {{ display:flex; align-items:center; justify-content:space-between; padding:20px 0; border-top:1.5px solid rgba(0,0,0,.08); }}
.cartao .ln:first-of-type {{ border-top:none; }}
.cartao .nm {{ font-size:32px; font-weight:700; letter-spacing:-0.02em; line-height:1.1; }}
.cartao .nm small {{ display:block; font-size:22px; font-weight:500; color:#8A857D; margin-top:4px; letter-spacing:0; }}
.cartao .vl {{ font-size:40px; font-weight:800; letter-spacing:-0.03em; text-align:right; white-space:nowrap; }}
.cartao .vl small {{ display:block; font-size:20px; font-weight:600; color:#8A857D; letter-spacing:0; }}
.cartao .vl.r {{ color:#E04A00; }} .cartao .vl.v {{ color:#1F8A4C; }}
"""

def topo(s):
    t = roteiro['topo']
    return f'<div class="topo"><span>{t[0]}</span><span>{t[1]}</span><span>{t[2]}</span></div>'

def foto_url(p):
    if p.startswith('@fotos/'): f = FOTOS / p[len('@fotos/'):]
    elif p.startswith('logo-'): f = MARCA / p
    else: f = AQUI / p
    if not f.exists(): sys.exit(f'Arquivo não encontrado: {p}')
    return f.as_uri()

def slide(s, i):
    tipo = s['tipo']
    if tipo == 'capa':
        return f'''<div class="s capa"><div class="img" style="background-image:url('{foto_url(s['foto'])}');background-position:{s.get('pos','50% 50%')}"></div>
        <div class="sombra"></div>{topo(s)}
        <div class="miolo"><div class="perfil"><i></i>@viapesados</div>
        <div class="manchete">{cor(s['manchete'])}</div>
        <div class="sub"><span class="or">→</span>{s['sub']}</div></div></div>'''
    if tipo == 'cheio':
        b = [f'<div class="tit">{cor(s["titulo"])}</div>']
        if s.get('corpo'): b.append(f'<div class="corpo">{cor(s["corpo"])}</div>')
        if s.get('rotulo'): b.append(f'<div class="rot">{s["rotulo"]}</div>')
        if s.get('lista'): b.append('<ul class="lista">' + ''.join(f'<li><span class="or">→</span> {cor(x)}</li>' for x in s['lista']) + '</ul>')
        if s.get('fecha'): b.append(f'<div class="fecha"><span class="seta">→</span>{cor(s["fecha"])}</div>')
        img = f'<div class="img" style="background-image:url(\'{foto_url(s["foto"])}\');background-position:{s.get("pos","50% 50%")}"></div>' if s.get('foto') else ''
        tela = f'<div class="tela" style="top:{s.get("tela_y",130)}px"><img src="{foto_url(s["tela"])}" style="margin-top:-{s.get("tela_corte",0)}px"></div>' if s.get('tela') else ''
        if s.get('cartao'):
            c = s['cartao']
            linhas = ''.join(f'<div class="ln"><div class="nm">{a}<small>{b}</small></div><div class="vl {k}">{v}<small>{u}</small></div></div>' for a,b,v,u,k in c['linhas'])
            tela += f'<div class="cartao" style="top:{c.get("y",150)}px"><div class="ct">{c["titulo"]}</div>{linhas}</div>'
        lg = f'<img src="{foto_url("logo-negativa.svg")}" style="position:absolute;right:64px;top:110px;height:50px;z-index:4">' if s.get('logo_canto') else ''
        return f'<div class="s cheio">{img}{tela}<div class="sombra"></div>{topo(s)}<div class="baixo">{"".join(b)}</div>{lg}</div>'
    tema = s['tema']
    partes = [topo(s), f'<h2>{cor(s["titulo"])}</h2>']
    if s.get('foto'):
        partes.append(f'''<div class="foto" style="height:{s.get('foto_h',400)}px;background-image:url('{foto_url(s['foto'])}');background-position:{s.get('pos','50% 50%')}"></div>''')
    else:
        partes.append('<div class="regua"></div>')
    if s.get('corpo_alto'):
        partes.append(f'<div class="corpo" style="margin-top:36px">{cor(s["corpo_alto"])}</div>')
    partes.append('<div class="empurra"></div>')
    baixo = []
    if s.get('rotulo'): baixo.append(f'<div class="rot">{s["rotulo"]}</div>')
    if s.get('lista'): baixo.append('<ul class="lista">' + ''.join(f'<li><span class="or">→</span> {cor(x)}</li>' for x in s['lista']) + '</ul>')
    if s.get('corpo'): baixo.append(f'<div class="corpo">{cor(s["corpo"])}</div>')
    if s.get('fecha'): baixo.append(f'<div class="fecha cr" style="margin-top:{40 if baixo else 0}px">{s["fecha"]}</div>')
    if s.get('logo'):
        lg = 'logo-negativa.svg' if tema == 'escuro' else 'logo-positiva.svg'
        baixo.append(f'<img class="logo" style="margin-top:56px" src="{foto_url(lg)}">')
    partes.append(f'<div class="base">{"".join(baixo)}</div>')
    extra = ''
    if s.get('tela'):
        extra = f'<div class="tela" style="top:{s.get("tela_y",560)}px"><img src="{foto_url(s["tela"])}" style="margin-top:-{s.get("tela_corte",0)}px"></div>'
    if s.get('logo_canto'):
        lg = 'logo-negativa.svg' if tema == 'escuro' else 'logo-positiva.svg'
        extra += f'<img src="{foto_url(lg)}" style="position:absolute;left:64px;bottom:64px;height:54px">'
    return f'<div class="s {tema}">{"".join(partes)}{extra}</div>'

out = AQUI / 'slides'; out.mkdir(exist_ok=True)
arqs = []
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': W, 'height': H})
    for i, s in enumerate(roteiro['slides'], 1):
        tmp = out / '_lamina.html'
        tmp.write_text(f'<html><head><meta charset="utf-8"><style>{CSS}</style></head><body>{slide(s, i)}</body></html>')
        pg.goto(tmp.as_uri()); pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(300)
        f = out / f'slide-{i:02d}.png'
        pg.screenshot(path=str(f)); arqs.append(f)
        rect = pg.evaluate("(() => { const b = document.querySelector('.baixo, .miolo'); return b ? b.getBoundingClientRect().top : 9999 })()")
        if rect < 380: print('AVISO: texto alto demais no slide', i, '(sobe em cima da foto)')
        # aviso: texto passando do fim do slide
        estouro = pg.evaluate("document.querySelector('.base') ? document.querySelector('.base').getBoundingClientRect().bottom > 1352 || document.querySelector('.s').scrollHeight > 1352 : false")
        if estouro: print('AVISO: texto passou do fim no slide', i)
    b.close()

(out / '_lamina.html').unlink(missing_ok=True)
for old in out.glob('slide-*.jpg'): old.unlink()
ims = [Image.open(f).convert('RGB') for f in arqs]
for f, im in zip(arqs, ims):
    im.save(f.with_suffix('.jpg'), quality=92); f.unlink()
k = 0.3; w, h = int(W*k), int(H*k); cols = 5; rows = (len(ims)+cols-1)//cols
pr = Image.new('RGB', (cols*w + (cols+1)*16, rows*h + (rows+1)*16), (40, 40, 44))
for n, im in enumerate(ims):
    pr.paste(im.resize((w, h), Image.LANCZOS), (16 + (n % cols)*(w+16), 16 + (n//cols)*(h+16)))
pr.save(out / 'prancha.jpg', quality=90)
ims[0].resize((360, 450), Image.LANCZOS).save(out / 'capa-360.jpg', quality=90)
print('ok', len(ims), 'slides')
