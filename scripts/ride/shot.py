"""Take pictures of the ride. All views in one call share one page load, so ask for several at once.
  python shot.py out_prefix [--query "only=sky,ground"] [--mobile] view [view ...]
view = landmark id | "x,z,heading" | "cam:x,y,z,tx,ty,tz" (free camera at x,y,z looking at tx,ty,tz). Prints errors and frame stats."""
import argparse, json, sys, math
from browser import ride
a = argparse.ArgumentParser(); a.add_argument("out"); a.add_argument("views", nargs="+"); a.add_argument("--query", default=""); a.add_argument("--mobile", action="store_true"); a.add_argument("--size", default="1280x720"); a.add_argument("--wait", type=float, default=1.2)
o = a.parse_args(); size = (844, 390) if o.mobile else tuple(map(int, o.size.split("x")))
with ride(o.query, size, mobile=o.mobile) as g:
    for n, v in enumerate(o.views):
        g.evaluate("""v=>{const R=RIDE,c=R.cam;c.custom=null;if(v.startsWith('cam:')){const p=v.slice(4).split(',').map(Number);R.rider.reset(p[3],p[5],0);c.custom=k=>{k.position.set(p[0],p[1],p[2]);k.lookAt(p[3],p[4],p[5])};return}
          const l=R.world.landmarks.find(l=>l.id===v);if(l){let b=null;for(const e of R.world.streets.edges){if(e[2]>5)continue;const p=e[8];for(let i=0;i<p.length;i+=2){const d=Math.hypot(p[i]-l.x,p[i+1]-l.z);if(d>l.r*.7&&(!b||d<b[0]))b=[d,p[i],p[i+1]]}}R.rider.reset(b[1],b[2],Math.atan2(l.x-b[1],l.z-b[2]));return}
          const p=v.split(',').map(Number);R.rider.reset(p[0],p[1],p[2]||0)}""", v)
        g.wait_for_function("(window._t??=RIDE.time,RIDE.time-_t>%f)&&(RIDE.stream.near(RIDE.rider.x,RIDE.rider.z,500)||RIDE.time-_t>8)" % o.wait, timeout=20000); g.evaluate("window._t=undefined")
        f = f"{o.out}_{n}.png"; g.screenshot(path=f)
        print(f, v, json.dumps(g.evaluate("({calls:RIDE.renderer.info.render.calls,tris:RIDE.renderer.info.render.triangles,pos:[RIDE.rider.x,RIDE.rider.z].map(Math.round)})")))
    print(json.dumps(g.evaluate("({t:RIDE.status.t,modules:RIDE.status.modules,cost:RIDE.status.cost,errors:[...new Set(RIDE.status.errors)].slice(0,12)})")))
