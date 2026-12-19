"""blender -b --factory-startup --python-exit-code 1 --python tools/actors.py -- assets/actors/blender [kate lingna buwen yukino captain]
Game joints use Y up, +Z forward. Blender meshes are Z up and face -Y.
No camera, light, render or baking operations.
"""
import bpy,sys,os,json,struct
from math import pi,sin,cos,sqrt,exp
from mathutils import Vector
from functools import lru_cache
out=sys.argv[sys.argv.index('--')+1]
os.makedirs(out,exist_ok=True)
@lru_cache(None)
def rgb(c):
    return tuple(((v/255+.055)/1.055)**2.4 for v in bytes.fromhex(c))
skin='ffe6dd'; ink='332633'; boot='302f3d'; white='fff5ef'; gold='dcb377'
styles={
 'kate':('f89ab6','fff1fa','373241','f792ae','ffbb65'),
 'lingna':('fa8947','fff0cf','fff3ea','ff9755','fc759e'),
 'buwen':('d8c68e','ffffdc','fff5e2','53735a','92ba74'),
 'yukino':('975f52','efbfa7','483743','34518a','7ba8ea'),
 'captain':('372c36','807071','34404a','6da399','86afba'),
 'guard':('302d34','574b46','495952','867957','594337')}
def ring(c,rows,n=12,fold=0):
    # Each loft runs from bottom to top. The centreline may sweep in X and Z.
    for j,row in enumerate(rows):
        y,a,b,x,z=(*row,0,0)[:5]
        base=len(V)
        for i in range(n):
            t=i*2*pi/n
            f=1+fold*cos(12*t)
            V.append((x+max(a,.00015)*sin(t)*f,-z-max(b,.00015)*cos(t)*f,y))
            C.append((*[min(1,v*(.86+.12*cos(t)+.07*sin(t*3+j*.2))) for v in rgb(c)],1))
            if j:
                k=base+i;l=base+(i+1)%n
                F.extend([(k-n,l-n,k),(k,l-n,l)])
        if not j:F.append(tuple(reversed(range(base,base+n))))
    F.append(tuple(range(base,base+n)))
def oval(c,x,y,z,w,h,d,n=10,m=6):
    ring(c,[(y-h*cos(pi*i/m),w*sin(pi*i/m),d*sin(pi*i/m),x,z) for i in range(m+1)],n)
def line(c,points,r=.006,n=6):
    pts=list(map(Vector,points))
    for j,p in enumerate(pts):
        v=(pts[min(len(pts)-1,j+1)]-pts[max(0,j-1)]).normalized()
        a=v.cross(Vector((0,0,1)))
        if a.length<.05:a=v.cross(Vector((1,0,0)))
        a.normalize();b=v.cross(a)
        base=len(V)
        for i in range(n):
            t=i*2*pi/n
            x,y,z=p+(a*cos(t)+b*sin(t))*(r[j] if isinstance(r,list) else r)
            V.append((x,-z,y));C.append((*rgb(c),1))
            if j:
                k=base+i;l=base+(i+1)%n
                F.extend([(k-n,l-n,k),(k,l-n,l)])
def jewel(x,y,z,r):
    for color,s,d in [(gold,r,0),(trim,r*.72,.006)]:
        ring(color,[(y-s*1.46,0,0,x,z+d),(y,s,s*.49,x,z+d),(y+1.46*s,0,0,x,z+d)],4)
    oval(white,x-r*.16,y+r*.29,z+r*.44+.006,.003,.006,.002,5,3)
def flower(x,y,z,r):
    for j in range(6):
        a=pi*j/3
        line(white,[(x,y,z),(x+.63*r*cos(a),y+.63*r*sin(a),z+.008),(x+r*cos(a),y+r*sin(a),z+.001)],[.003,.27*r,.001])
    oval(gold,x,y,z+.012,.19*r,.19*r,.01)
def finish(name,position=(0,0,0)):
    me=bpy.data.meshes.new(name);me.from_pydata(V,[],F);me.update()
    ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob)
    x,y,z=position;ob.location=(x,-z,y)
    attr=me.color_attributes.new(name="Color",type='FLOAT_COLOR',domain='POINT')
    attr.data.foreach_set("color",[k for c in C for k in c])
    if UV:
        layer=me.uv_layers.new(name='Weave')
        layer.data.foreach_set('uv',[f for l in me.loops for f in UV.get(l.vertex_index,(0,0))])
    me.polygons.foreach_set("use_smooth",[True]*len(me.polygons))
    # Fixed one primitive per joint, indexed with compact linear vertex colours.
    me.calc_loop_triangles()
    def xyz(p):return (p.x,p.z,-p.y)
    pos=[xyz(v.co) for v in me.vertices];norm=[xyz(v.normal) for v in me.vertices]
    ids=[i for t in me.loop_triangles for i in t.vertices]
    def buf(values,fmt,code,kind,count,**kwargs):
        data=struct.pack('<%d%s'%(len(values),fmt),*values)
        k=len(doc['accessors'])
        doc['bufferViews'].append(dict(buffer=0,byteOffset=len(blob),byteLength=len(data)))
        blob.extend(data);blob.extend(bytes(-len(blob)%4))
        doc['accessors'].append(dict(bufferView=k,componentType=code,type=kind,count=count,**kwargs))
        return k
    def vector(v,**kw):return buf([f for row in v for f in row],'f',5126,'VEC3',len(v),**kw)
    p=vector(pos,min=list(map(min,zip(*pos))),max=list(map(max,zip(*pos))))
    col=buf([round(65535*f) for row in C for f in row],'H',5123,'VEC4',len(C),normalized=True)
    prim=dict(attributes=dict(POSITION=p,NORMAL=vector(norm),COLOR_0=col),indices=buf(ids,'H',5123,'SCALAR',len(ids)))
    if UV:
        prim['attributes']['TEXCOORD_0']=buf([val for i in range(len(V)) for val in UV.get(i,(0,0))],'f',5126,'VEC2',len(V))
    extras={}
    if shapes:
        ob.shape_key_add(name='Basis')
        prim['targets']=[]
        extras['targetNames']=list(shapes)
        for k,fn in shapes.items():
            sk=ob.shape_key_add(name=k)
            delta=[fn(i,*p) for i,p in enumerate(pos)]
            sk.data.foreach_set('co',[v for (x,y,z),(a,b,c) in zip(pos,delta) for v in (x+a,-z-c,y+b)])
            prim['targets'].append({'POSITION':vector(delta,min=list(map(min,zip(*delta))),max=list(map(max,zip(*delta))))})
    UV.clear();shapes.clear()
    doc['nodes'].append(dict(name=name,mesh=len(doc['meshes']),translation=position))
    doc['meshes'].append(dict(name=name,primitives=[prim],extras=extras))
    V.clear();F.clear();C.clear()
# Hand-built facial planes and irregular, individually tapered locks.
UV={};shapes={}
def mix(a,b,k):
    if isinstance(a,str):a=rgb(a)
    if isinstance(b,str):b=rgb(b)
    t=max(0,min(k,1))
    return tuple(x+(y-x)*t for x,y in zip(a,b))
def patch(nx,ny,sample,tile=-1,flip=False):
    start=len(V)
    for j in range(ny+1):
        v=j/ny
        for i in range(nx+1):
            u=i/nx
            x,y,z,c=sample(u,v)
            k=len(V);V.append((x,-z,y));C.append((*(rgb(c) if isinstance(c,str) else c),1))
            if tile>=0:UV[k]=(.006+.5*(tile%2)+.488*u,.006+.5*(tile//2)+.488*(1-v))
            if i and j:
                a=k-nx-2
                F.extend([(a,k,k-nx-1),(a,k-1,k)] if flip else [(a,k-nx-1,k),(a,k,k-1)])
    return start
def profile(rows,y):
    for a,b in zip(rows,rows[1:]):
        if y<=b[0]:
            t=max(0,(y-a[0])/(b[0]-a[0]))
            return [x+t*(z-x) for x,z in zip(a[1:],b[1:])]
    return rows[-1][1:]
jaw=[(-.201,.002,.002,.082),(-.195,.032,.034,.079),(-.171,.076,.091,.056),(-.14,.116,.127,.035),(-.109,.145,.155,.02),(-.075,.165,.174,.01),(-.036,.174,.184,.004),(.012,.179,.192,0),(.066,.18,.188,0),(.13,.16,.162,0),(.18,.126,.13,0),(.222,.06,.068,0),(.23,.002,.004,0)]
def depth(x,y):
    rx,rz,z=profile(jaw,y)
    return z+rz*sqrt(max(0,1-(x/rx)**2))+.014*exp(-(x/.017)**2-((y+.078)/.026)**2)
def face():
    def cheek(u,v):
        t=(u-.5)*2*pi;y=-.201+.431*v
        rx,rz,z=profile(jaw,y);x=rx*sin(t)
        c=mix(skin,'db9293',max(0,(y-.012)*4)+.3*max(0,-cos(t)))
        if cos(t)>0:
            flush=exp(-((abs(x)-.099)/.047)**2-((y+.077)/.026)**2)
            c=mix(c,'fa888a',(.07 if id=="captain" else .46)*flush+.19*exp(-(x/.02)**2-((y+.08)/.015)**2))
            return x,y,depth(x,y),c
        return x,y,z+rz*cos(t),c
    patch(64,54,cheek)
    for s in [-1,1]:
        oval(skin,s*.17,-.044,.009,.024,.045,.019)
        for j in range(4):
            x=s*(.085+j*.009)
            line('f29e9a',[(x-.003,-.081,depth(x-.003,-.081)+.0015),(x+.003,-.072,depth(x+.003,-.072)+.0015)],.0007,4)
    line('dc9a90',[(-.004,-.084,.196),(.0001,-.086,.196),(.005,-.084,.195)],[.0003,.001,.0003])
    finish('head',(0,2.1,0))
    # Blink, expressions and speech are independent blend shapes on one draw call.
    male=id in ('guard','captain')
    eyeH=.74 if male else .95 if id in ('lingna','yukino') else 1
    def at(x,y,z,c):return (x,y,depth(x,y-.021)+z,c)
    for s in [-1,1]:
        def rim(u,upper):
            bow=sin(pi*u)**.76;slant=(u-.5)*(.019 if id in ('lingna','yukino') else .009)
            return (slant+bow*(.025 if upper else -.021))*eyeH
        def sclera(u,v):
            x=s*(.031+.098*u)
            y=rim(u,False)*(1-v)+rim(u,True)*v
            return at(x,y,.002,mix('fffcfb','bb929d',.64*v**4))
        patch(22,5,sclera,flip=s<0)
        def pupil(u,v):
            a=2*pi*u;r=.0001+.9999*v
            x=s*(.076+.022*r*sin(a));y=.001+.021*r*cos(a)*eyeH
            f=(.5-.5*r*cos(a))
            c=mix('523349',iris,f**.78)
            c=mix(c,'fff6c9',max(0,f-.71)*1.84)
            c=mix(c,ink,max((.39-r)*12,(r-.83)*6))
            if .5<r<.82:c=mix(c,white,.11*(.5+.5*sin(19*a)))
            return at(x,y,.0035,c)
        patch(40,14,pupil,flip=s<0)
        for dx,dy,r in [(-.01,.011,.0059),(.01,-.012,.0032),(.013,.007,.0019)]:
            x=s*.076+dx
            oval('ffffff',x,dy,depth(x,dy-.021)+.005,r,r*1.12,.0019,8,4)
        for upper in [True,False]:
            def lash(u,v):
                y=rim(u,upper)+(v-.5)*(.001+(.0078 if upper else .0018)*sin(pi*u*.86))
                return at(s*(.031+.098*u),y,.006,ink if upper else '8b565b')
            patch(26,2,lash,flip=s<0)
        for j in range(3):
            x=.116+j*.005;y=rim((x-.031)/.098,True)
            line(ink,[at(s*x,y,.006,ink)[:3],at(s*(x+.013),y+.014-j*.003,.005,ink)[:3]],[.0038,.00015],5)
        patch(18,2,lambda u,v:at(s*(.038+.085*u),.041+.009*sin(pi*u)+.003*u+.002*v,.002,'dfa69e'),flip=s<0)
    brow=len(V)
    for s in [-1,1]:
        patch(20,2,lambda u,v:at(s*(.036+.087*u),.058+.011*sin(pi*u)-.003*u+.005*v*(1-u*u),.002,mix(ink,hair,.32)),flip=s<0)
    mouth=len(V)
    def lip(u,v):
        x=(u-.5)*.062
        y=-.101+sin(pi*u)*(-.003+(v-.5)*.003)
        return at(x,y,.002,'a25460')
    patch(24,6,lip)
    def deform(i,x,y,z,blink=0,smile=0,anger=0,talk=0):
        if i<brow:
            dy=blink*(-.003-.97*y)+anger*(-.2*y+.085*(abs(x)-.074))
        elif i<mouth:
            dy=anger*(abs(x)-.083)*.38+smile*.005
        else:
            u=(x/.031+1)*.5
            dy=smile*(.011*(2*u-1)**2-.003)+talk*sin(pi*u)*(((i-mouth)//25)/6-.8)*.026
        return 0,dy,depth(x,y-.021+dy)-depth(x,y-.021)+(.0006*blink if i<brow else 0)
    for key in ['blink','smile','anger','talk']:
        shapes[key]=lambda i,x,y,z,k=key:deform(i,x,y,z,**{k:1})
    finish('eyes',(0,2.079,0))
def haircut():
    male=id=='captain'
    part={'kate':.14,'lingna':-.37,'yukino':.26,'buwen':-.12,'captain':-.26}[id]
    def cap(u,v):
        a=2*pi*u
        b=(1-v)*(2.54-1.23*max(0,cos(a))**2)
        return .198*sin(a)*sin(b),.013+.23*cos(b),.205*cos(a)*sin(b),mix(ink,hair,.8)
    patch(56,18,cap,0)
    for j in range(-10,11):
        t=j*.164
        end=1.44+.44*abs(t)**2+.103*sin(8*j)+.058*cos(11*j)
        if abs(t)<.78:end=min(end,1.70 if abs(t)<.24 else 1.59)
        if male:end=min(1.81,end)
        def bang(u,v):
            w=.16*(.92+.18*cos(j*17))*min(1,.004+(v*4)**.79)
            a=t+(part-t)*.32*v+(u*2-1)*w+(.052 if t<part else -.052)*sin(pi*v)+.06*cos(j*4)*(1-v)**3
            b=.013+(end-.013)*(1-v)
            f=sin(b)*(1.035+.03*sin(pi*u)+.023*cos(j*8)+.09*(1-v)**4)
            c=mix(hair,light,.12+.38*exp(-((b-1.03)/.11)**2)*sin(pi*u)**2+.095*cos(j*3)+.08*v)
            return .202*sin(a)*f,.013+.24*cos(b),.21*cos(a)*f,c
        patch(7,22,bang,0)
        if j%2:line(highlight,[bang(.84,v/16)[:3] for v in range(13)],[.0001+.0012*sin(pi*v/12) for v in range(13)],4)
    for s in [-1,1]:
        if id in ('kate','yukino','lingna'):
            ring(hair,[(.09,.046,.04,s*.159,.035),(.15,.076,.066,s*.157,.026),(.21,.059,.051,s*.181,.003),(.248,.029,.022,s*.19,-.02)],20)
            h=.37 if id=='lingna' else .324
            for inner in [False,True]:
                def ear(u,v):
                    x=.151+.055*v+(.072 if inner else .09)*(u*2-1)*(1-v)**.73
                    y=.11+.036*u+v*(h-.11-.036*u-(.03 if inner else 0))
                    z=.086-.099*v+(.026 if inner else 0)+.027*cos(pi*u)
                    return s*x,y,z,mix('f5a7a2' if inner else hair,white if inner else ink,.73*v**3)
                patch(10,12,ear,0,s<0)
            for k in range(6):
                x=s*(.124+.013*k)
                line(white,[(x,.151,.132),(x+s*.017,.186,.117),(x+s*.022,.216+.015*cos(k*5),.085)],[.012,.01,.0001])
        if id=='buwen' or id=='yukino':
            for i in range(6):
                a=.135+i*.22
                x=s*.208*sin(a);y=.185-.064*a*a;z=.158*cos(a)+.018
                flower(x,y,z,.025+.008*sin(i*4))
                if i%2:jewel(x,y-.018,z+.006,.009)
        if not male:
            x=s*.195
            for d in [-1,1]:
                patch(7,9,lambda u,v:(x+s*(.087*v-.014*u),.108+d*(.028+.038*u)*v,.09+.032*sin(pi*v),trim if id!='lingna' else white),1)
            for i in [-1,1]:
                line(white,[(x,.112,.119),(x+s*.027,.044,.113),(x+s*(.022+.025*i),-.029,.128),(x+s*(.052+.026*i),-.106+.026*i,.121)],[.011,.012,.009,.001])
            flower(x,.114,.142,.042)
            jewel(x,.11,.155,.012)
            line(gold,[(x,.094,.126),(x+s*.008,.04,.134),(x,.013,.137)],.0015)
            jewel(x,.013,.137,.009)
    if id=='kate':
        for y in [.062,.083]:
            line(ink,[(.118,y,.213),(.157,y+.01,.177),(.18,y+.022,.144)],.004)
    for s in [-1,1]:
        for j in range(4):
            def wisp(u,v):
                t=1-v
                x=.041+j*.025+t*(.084+.008*j)+.012*sin(pi*t)
                z=sqrt(max(.005,.051-x*x-(.158-t*.175)**2))
                return s*(x+(.015+.006*j)*(u-.5)*min(1,v*5)),.158-t*(.128+.051*j),z+.016+.006*sin(pi*u),mix(hair,light,.08+.28*u)
            patch(4,15,wisp,0,s<0)
    finish('fringe',(0,2.1,0))
    for j in range(23):
        a=1.04+4.21*j/22
        side=1 if j<11 else -1
        length=(.23+.07*sin(j*7) if male else 1.19+.18*cos(j*5)-.29*abs(cos(a/2)))
        def lock(u,v):
            t=1-v
            b=a+.286*(u-.5)*2*min(1,.002+(v*4)**.72)+.105*sin(t*7+j)
            r=.207+.023*sin(pi*u)+.017*cos(j*5)
            if male:r*=1-.43*t**3
            r+=t*(.2+.048*sin(j*6+t*7))*(not male)
            c=mix(hair,light,.08+.12*cos(3*j)+.47*t**3+.13*sin(u*pi))
            return r*sin(b)+.054*t*sin(t*9+j),.082-length*t,r*cos(b)-t*.24,c
        patch(7,22,lock,0)
        if j%2==0:line(highlight,[lock(.12,k/18)[:3] for k in range(19)],[.0001+.0017*sin(k*pi/18) for k in range(19)],4)
    if not male:
        for s in [-1,1]:
            for j in range(3):
                def curl(u,v):
                    t=1-v
                    x=.182+.017*j+.063*t+.037*t*sin(9*t+j)
                    return s*(x+(u-.5)*.071*min(1,v*6)),.065-t*(.56+.095*cos(j*8+s)),.117+.111*t+.017*sin(pi*u)-.021*j,mix(hair,light,.18+.42*t*t)
                patch(6,23,curl,0,s<0)
        shapes['sway']=lambda i,x,y,z:(.09*min(y,0)**2,0,-.041*min(y,0)**2)
    finish('back-hair',(0,2.1,0))
def fabric(c,rows,tile=3,fold=.02,n=48):
    def sample(u,v):
        t=2*pi*u;y=rows[0][0]+v*(rows[-1][0]-rows[0][0]);a,b=profile(rows,y)
        f=1+fold*(cos(14*t+3*v)*.4+sin(29*v+3*cos(3*t)+u)*sin(pi*v)**2)
        return a*f*sin(t),y,b*f*cos(t),mix(c,ink,max(0,(1-f)*4))
    patch(n,max(12,len(rows)*3),sample,tile)
def outfit():
    male=id=='captain';maid=id=='yukino';tactical=not dress
    metal=gold if dress else 'ada7ad'
    ox=.301 if male else .266
    base=coat if dress or male else white
    ring(skin,[(1.72,.12,.088),(1.84,.072,.071),(1.99,.069,.07)],24)
    ring(boot if tactical or maid else trim,[(1.852,.078,.078),(1.888,.075,.075)],32)
    jewel(0,1.864,.08,.016)
    top=[(1.12,.21,.132),(1.22,.203,.121),(1.36,.187 if male else .149,.106),(1.46,.185 if male else .157,.116),(1.59,.22,.151),(1.65,.227,.164),(1.705,.22,.146),(1.775,.246,.115),(1.81,.219,.102),(1.849,.078,.073)]
    fabric(base,top,2 if dress else 1,.032,64)
    fabric(boot if tactical else trim,[(1.155,.223,.148),(1.235,.219,.14),(1.26,.204,.13)])
    for s in [-1,1]:
        def strap(u,v):
            y=1.26+v*.57;a,b=profile(top,y)
            x=.087+.093*v+.022*(2*u-1)
            return s*x,y,b*sqrt(max(.04,1-(x/a)**2))+.012,boot if tactical else trim
        patch(5,26,strap,3,s<0)
        for u in [.08,.92]:
            line(metal,[strap(u,k/22)[:3] for k in range(23)],.0016,4)
        for y in [1.47,1.73]:
            x,_,z,_=strap(.5,(y-1.26)/.57)
            line(metal,[(x+a,y+b,z+.01) for a,b in [(-.027,-.016),(.027,-.016),(.027,.016),(-.027,.016),(-.027,-.016)]],.004)
        if tactical:
            for j in range(2):
                x=s*(.136+j*.061);z=.112-j*.044
                ring(boot,[(1.114,.034,.023,x,z),(1.13,.042,.034,x,z),(1.248,.04,.03,x,z)],8)
                ring(coat,[(1.19,.044,.039,x,z),(1.242,.043,.035,x,z)],8)
                oval(metal,x,1.207,z+.04,.006,.006,.003)
        else:
            for k in range(2):
                line(gold,[(s*.16*i/16,1.66+.13*(i/16)**2+.036*k,.18-.093*(i/16)**2) for i in range(17)],.002)
            patch(8,8,lambda u,v:(s*(.01+v*.089),1.79+(.077*u-.034)*v,.132+.025*sin(pi*v),trim),1,s<0)
    if male:
        for i in range(6):
            ring(boot,[(1.31+.068*i,.23,.166),(1.36+.068*i,.23,.166)],16)
    if tactical and not male:
        for i in range(3):
            y=1.318+.042*i
            line('b7a0a0',[(.143*j/12,y+.02*sin(j*.21+i),.121*sqrt(1-(j/14)**2)) for j in range(-12,13)],[.0001+.002*sin(pi*k/24) for k in range(25)],5)
        for s in [-1,1]:
            line(trim,[(s*.14,1.788,.108),(s*.077,1.752,.141),(0,1.724,.154)],.005)
            line(ink,[(s*.152,1.791,.108),(s*.078,1.763,.14),(0,1.733,.154)],.003)
        jewel(0,1.732,.166,.014)
    if tactical:
        for y,r,d in [(1.51,.204,.148),(1.72,.23,.151)]:
            fabric(ink,[(y,r,d),(y+.026,r,d)])
        fabric(boot,[(.977,.218,.135),(1.052,.234,.15),(1.17,.219,.142)])
    else:
        def skirt(u,v):
            t=2*pi*u
            r=.218+.122*(1-v)+(.038-.028*v)*cos(18*t)
            y=.869+.305*v+.007*cos(18*t)
            color=white if maid and cos(t)>.61 else coat
            if v<.07 or .117<v<.15:color=gold if not maid else white
            return r*sin(t),y,(r*.67+.011)*cos(t),color
        patch(144,30,skirt,1)
        for v in [.068,.148]:
            line(gold,[skirt(i/144,v)[:3] for i in range(145)],.003)
        if maid:
            for s in [-1,1]:
                for k in range(13):
                    x,y,z,_=skirt(s*.148,k/13)
                    oval(white,x,y,z,.018,.021,.014,8,5)
            fabric(white,[(1.153,.231,.161),(1.177,.23,.159)])
        jewel(0,1.78,.158,.031)
    jewel(0,1.21,.153,.028)
    if not male:
        for s in [-1,1]:
            def panel(u,v):
                a=.85+2.38*u+.44*sin(pi*v)
                t=1-v
                r=.217+.282*t**2+.017*cos(u*28+v*2)
                y=1.733-(1.42-.25*cos(3*pi*u)-.33*(1-u)**4)*t
                c=coat if not dress or maid else trim
                return s*r*sin(a),y,(r-.053)*cos(a)-.128*t,c if u>.065 else (gold if dress else trim)
            patch(56,23,panel,2 if dress else 1,s<0)
            for v in [.006,.034]:
                line(gold if dress else trim,[panel(k/56,v)[:3] for k in range(57)],.005)
            for i in range(1,12):
                x,y,z,_=panel(i/12,0)
                if dress:jewel(x,y-.012,z,.012)
    finish('uniform')
    for s,key in [(-1,'l'),(1,'r')]:
        ring(coat if male else skin,[(-.38,.051,.053),(-.255,.063,.068),(-.12,.073,.073),(-.041,.079,.082),(.019,.066,.067),(.043,.026,.028),(.045,0,0)],24)
        if male:
            oval(coat,0,-.014,0,.101,.088,.104,22,12)
            ring(boot,[(-.087,.103,.109),(-.055,.107,.113)],24)
        fabric(coat,[(-.37,.073,.08),(-.225,.082,.092),(-.153,.094,.092),(-.103,.096,.094),(.03 if male else -.077,.082,.083)],3,.042)
        ring(trim,[(-.132,.099,.099),(-.109,.099,.099)],24)
        jewel(0,-.194,.094,.017)
        finish(key+'arm',(s*ox,1.77,0))
        fabric(coat,[(-.315,.053,.061),(-.26,.064,.071),(-.16,.08,.077),(-.058,.08,.087),(.045,.07,.077)],1,.043)
        for y in [-.316,-.29]:
            ring(trim,[(y,.066,.073),(y+.019,.066,.073)],24)
        ring(boot if tactical or maid else white,[(-.414,.028,.038),(-.382,.037,.055),(-.323,.041,.049),(-.285,.046,.052)],16)
        for i in range(4):
            z=.038-.025*i;y=-.47+.009*abs(i-1)
            line(skin if tactical else white,[(0,-.387,z),(0,-.424,z),(-s*.014,y+.014,z),(-s*.024,y,z)],[.014,.012,.01,.004],8)
            oval(metal,s*.033,-.372,z*.82,.004,.009,.008)
        line(boot if tactical or maid else white,[(0,-.344,.033),(-s*.026,-.366,.065),(-s*.034,-.401,.056)],[.021,.016,.009],8)
        finish(key+'arm-distal',(s*ox,1.44,0))
        ring(coat if male else skin,[(-.547,0,0),(-.51,.063,.067),(-.466,.074,.081),(-.36,.081,.089),(-.22,.102,.114),(-.147,.108,.126),(.046,.111,.126),(.096,0,0)],32)
        if tactical and not male:
            fabric(boot,[(-.128,.114,.138),(-.034,.116,.145),(.078,.11,.14)])
        for y,r in [(-.197,.112),(-.251,.105)]:
            ring(boot if tactical or maid else trim,[(y,r,r+.016),(y+.029,r+.002,r+.017)],32)
        jewel(s*.062,-.186,.12,.018)
        if male:
            fabric(coat,[(-.52,.09,.094),(-.25,.121,.139),(.086,.119,.146)])
            oval(boot,0,-.461,.084,.072,.091,.036,12,7)
        finish(key+'leg',(s*.115,1,0))
        h=-.133 if tactical else -.061
        fabric(boot if tactical or maid else white,[(-.46,.074,.082),(-.367,.056,.069),(-.244,.07,.076),(h,.079,.089),(.018,.071,.078)])
        for y in [h,h-.033,-.36]:
            ring(trim if tactical else gold,[(y,.083,.093),(y+.019,.084,.094)],24)
        ring(boot,[(-.518,.081,.143,0,.047),(-.491,.089,.149,0,.047),(-.46,.083,.143,0,.047)],24)
        ring(coat,[(-.469,.086,.147,0,.047),(-.432,.082,.138,0,.047),(-.41,.074,.112,0,.03),(-.369,.064,.083)],24)
        for j in range(5):
            y=-.341+j*.039
            for d in [-1,1]:line(metal,[(d*.039,y,.073),(-d*.039,y+.034,.084)],.0035,5)
        jewel(0,h,.098,.018)
        finish(key+'leg-distal',(s*.115,.52,0))
for id,(hair,light,coat,trim,iris) in styles.items():
    if id=="guard" or len(sys.argv)>sys.argv.index("--")+2 and id not in sys.argv[sys.argv.index("--")+2:]:continue
    bpy.data.batch_remove(list(bpy.data.objects)+list(bpy.data.meshes))
    dress=id in ('buwen','yukino')
    highlight=bytes((a*2+b)//3 for a,b in zip(bytes.fromhex(hair),bytes.fromhex(light))).hex()
    blob=bytearray();V=[];F=[];C=[]
    doc=dict(asset=dict(version='2.0',generator='Asaka / Blender '+bpy.app.version_string),scene=0,scenes=[],nodes=[],meshes=[],bufferViews=[],accessors=[])
    face();haircut();outfit()
    doc['scenes']=[dict(nodes=list(range(len(doc['nodes']))))]
    doc['buffers']=[dict(byteLength=len(blob))]
    data=json.dumps(doc,separators=(',',':')).encode();data+=b' '*(-len(data)%4)
    with open(os.path.join(out,id+'.glb'),'wb') as f:
        f.write(struct.pack('<4sIII4s',b'glTF',2,28+len(data)+len(blob),len(data),b'JSON'))
        f.write(data);f.write(struct.pack('<I4s',len(blob),b'BIN\0'));f.write(blob)
    print(id,len(blob),sum(len(o.data.loop_triangles) for o in bpy.context.scene.objects),flush=True)
