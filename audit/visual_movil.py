# Prueba visual headless (390x844 y 844x390): ventanas dentro de pantalla, sin desbordes, arrastre, errores de consola.
# Uso: python3 audit/visual_movil.py ui/dist/stationfall.html [iteraciones]
import sys,random,json
from playwright.sync_api import sync_playwright
f=sys.argv[1];N=int(sys.argv[2]) if len(sys.argv)>2 else 500
JS_CHECK="""()=>{const W=innerWidth,H=innerHeight,out=[];
 const els=[...document.querySelectorAll('#modal,#modal *,#bar,#bar *,.win,.popup,.dlg')];
 for(const e of els){const cs=getComputedStyle(e);if(cs.display==='none'||cs.visibility==='hidden')continue;const r=e.getBoundingClientRect();if(r.width<2||r.height<2)continue;
  const top=e.id==='modal'||e.id==='bar'||e.classList.contains('win')||e.classList.contains('popup')||e.classList.contains('dlg');
  if(top&&(r.left<-1||r.top<-1||r.right>W+1||r.bottom>H+1))out.push({id:e.id||e.className,l:Math.round(r.left),t:Math.round(r.top),r:Math.round(r.right),b:Math.round(r.bottom)});
 }
 const sw=document.documentElement.scrollWidth>W+1;return {W,H,out:out.slice(0,6),hscroll:sw};}"""
res={}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for name,(w,h) in {'vertical 390x844':(390,844),'horizontal 844x390':(844,390)}.items():
        random.seed(7)
        pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True);pg.add_init_script('window.__noRender=true')
        errs=[];pg.on('pageerror',lambda e:errs.append('PAGEERR '+str(e)))
        pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
        pg.goto('file://'+f);pg.wait_for_timeout(1500)
        bad=[];checks=0;drag=None
        try:
            pg.select_option('#np','4');pg.click('text=Empezar partida');pg.wait_for_timeout(800)
        except Exception as e:errs.append('NOSTART '+str(e)[:80])
        for it in range(N):
            sels=['#modal .x','#modal .btns .btn','#modal .btn.opt','#modal .btn.pick','#bar .btn.opt','#bar .btns .btn','#setup .btn.big']
            random.shuffle(sels[1:4])
            for s in sels:
                loc=pg.locator(s)
                if loc.count():
                    try:loc.nth(random.randrange(loc.count())).click(timeout=1200)
                    except Exception:pass
                    break
            if it%10==0:
                r=pg.evaluate(JS_CHECK);checks+=1
                if r['out'] or r['hscroll']:bad.append((it,r))
                if drag is None and pg.locator('#modal:visible').count():
                    box=pg.locator('#modal').bounding_box()
                    if box:
                        hd=pg.locator('#modal .hd,#modal h3,#modal .title').first
                        hb=hd.bounding_box() if hd.count() else None
                        if hb:
                            x0,y0=hb['x']+hb['width']/2,hb['y']+hb['height']/2
                            pg.mouse.move(x0,y0);pg.mouse.down();pg.mouse.move(x0-20,y0+15,steps=4);pg.mouse.up()
                            nb=pg.locator('#modal').bounding_box();drag=bool(nb and (abs(nb['x']-box['x'])>3 or abs(nb['y']-box['y'])>3))
            pg.wait_for_timeout(20)
        st=pg.evaluate("()=>window.__sf&&window.__sf.S?{min:window.__sf.S.minute,over:window.__sf.S.over,phase:window.__sf.S.phase}:null")
        pg.screenshot(path='/tmp/bd/vm_%s.png'%w)
        res[name]={'iter':N,'comprobaciones':checks,'fuera_de_pantalla':len(bad),'ejemplos':bad[:3],'arrastre_ventana':drag,'estado':st,'errores_consola':[e for e in errs if 'GL Driver' not in e][:5]}
        pg.close()
    b.close()
print(json.dumps(res,ensure_ascii=False,indent=1))
