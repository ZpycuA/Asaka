"""blender -b --factory-startup --python-exit-code 1 --python tools/actors.py -- assets/actors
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
skin='ffdfd3'; ink='332633'; boot='302f3d'; white='fff5ef'; gold='dcb377'
styles={
 'kate':('ed91ae','ffdfec','343342','ef91ac','d77437'),
 'lingna':('e58044','ffd995','fff0df','f49145','cd4861'),
 'buwen':('c9bb82','fff1c3','fff5e2','667e51','6f9262'),
 'yukino':('80574e','cb9981','453642','344779','567abc'),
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
    doc['nodes'].append(dict(name=name,mesh=len(doc['meshes']),translation=position))
    doc['meshes'].append(dict(name=name,primitives=[prim]))
    V.clear();F.clear();C.clear()
def head():
    ring(skin if hero else 'b8896a',[
      (-.211,.008,.018,0,.069),(-.197,.061,.078,0,.054),(-.164,.112,.13,0,.027),
      (-.114,.157,.164,0,.011),(-.063,.181,.193),(-.021,.19,.199),(.022,.194,.198),(.08,.19,.191),
      (.135,.161,.163),(.191,.114,.115),(.22,.039,.039),(.221,0,0)],40 if hero else 14)
    finish('head',(0,2.1,0))
    for s in [-1,1]:
        x=s*.078
        oval(white,x,0,.184,.049,.031,.014,20,9)
        oval(ink,x,.001,.197,.026,.032,.008,16)
        oval(iris,x,-.002,.201,.023,.028,.008,16)
        oval(ink,x,.006,.208,.011,.021,.004)
        oval(white,x-.009,.014,.212,.007,.007,.003)
        oval(light,x+.008,-.015,.209,.005,.003,.002)
        line(ink,[(s*a,b,c) for a,b,c in [(.033,.007,.202),(.051,.026,.204),(.084,.034,.203),(.115,.025,.193),(.139,.037,.175)]],[.001,.004,.006,.008,.001])
        line(ink,[(s*.054,-.022,.20),(s*.09,-.03,.195),(s*.118,-.013,.184)],[.0006,.002,.001])
    finish('eyes',(0,2.079,0))
    if not hero:
        ring(boot,[(-.19,.114,.152,0,.028),(-.08,.19,.208),(-.047,.195,.208)],14)
        for j in range(3):line(coat,[(-.068,-.10-j*.018,.192),(0,-.10-j*.018,.201),(.068,-.10-j*.018,.192)],.005)
        ring(hair,[(.055,.199,.205),(.11,.18,.18),(.218,.06,.06),(.23,0,0)])
        finish('fringe',(0,2.1,0));return
    for s in [-1,1]:
        line(hair,[(s*.035,.035,.199),(s*.089,.053,.183),(s*.135,.043,.144)],[.002,.006,.001])
        oval(skin,s*.188,-.043,.003,.024,.044,.021)
        for k in range(3):line('efa698',[(s*(.098+k*.009),-.073,.164-k*.005),(s*(.106+k*.009),-.064,.163-k*.005)],.0016,4)
    oval(skin,0,-.067,.19,.012,.014,.014)
    smiling=id in ('kate','yukino')
    line('9c5156',[(-.034,-.116,.174),(0,-.125 if smiling else -.116,.177),(.034,-.112,.174)],[.0006,.0028,.0006])
    ring(hair,[(.063,.213,.215),(.112,.206,.207),(.183,.162,.161),(.225,.104,.108),(.248,.034,.032),(.249,0,0)],40)
    for i in range(-8,9):
        u=i/8
        x=u*.19
        tip=.018+.024*sin(i*3.4)-.093*abs(u)**5
        rows=[]
        for j in range(10):
            t=j/9
            y=tip+(.24-tip)*t
            a=x*(1-t**2)+.029*sin(t*4+i*.17)-.009
            z=sqrt(max(.002,.224**2-a*a-(y-.023)**2))+.011*sin(t*3)+.004*cos(i*2)
            rows.append((y,.032*sin(t*pi)**.65,.016*sin(t*pi),a,z))
        ring(hair if i%4 else highlight,rows,9)
        line(light,[(a,y,z+b) for y,w,b,a,z in rows[3:7]],[.0003,.0017,.001,.0002],4)
    for s in [-1,1]:
        if id!='buwen':
            h=.36 if id=='lingna' else .319
            for c,offset,scale in [(hair,.012,1),(light,.065,.67),(white,.082,.4)]:
                ring(c,[(.125,.093*scale,.071*scale,s*.15,offset),(.18,.076*scale,.06*scale,s*.166,offset),(.19+(h-.19)*scale,.001,.002,s*.212,offset)],12)
        flower(s*.188,.109,.134,.049 if id!='kate' else .031)
        for k in range(3):
            line(trim if k==1 else light,[(s*.19,.102,.124),(s*(.225+.011*k),.05,.105),(s*(.248+.025*k),-.11-.047*k,.06)],[.009,.018,.001])
        line(gold,[(s*.18,.096,.154),(s*.226,-.073,.127),(s*.224,-.151,.114)],.0026)
        jewel(s*.224,-.157,.114,.014)
    if id=='buwen':
        line(gold,[(.208*cos(i*pi/24),.319+.046*sin(i*pi/24),.115*sin(i*pi/24)) for i in range(49)],.007)
    if id=='yukino':
        for j in range(-5,6):
            a=j*.22;oval(white,.192*sin(a),.216*cos(a)+.032,.079,.034,.045,.029)
    if id=='kate':
        for j in range(2):line(boot,[(.104,.09+j*.016,.197),(.172,.061+j*.016,.158)],.006)
    finish('fringe',(0,2.1,0))
    for i in range(31):
        a=pi*(.27+1.46*i/30);side=sin(a)
        length=(.88 if id=='kate' else 1.14 if id=='buwen' else 1.02)*(.85+.15*cos(i*4))
        rows=[]
        for j in range(17):
            t=j/16
            wave=sin(8*t+i*.63)
            w=(.043+.016*cos(i*5))*sin(t*pi)**.55
            radius=.215+.16*(1-t)**2+.038*wave-.11*t**9
            z=cos(a)*radius-.105*(1-t)+.035*sin(11*t+i)
            rows.append((.207-(1-t)*length,w,.68*w,side*radius+.04*(1-t)*wave,z))
        ring(highlight if i%4==1 else hair,rows,9)
        line(light,[(x,y,z+(.88 if z>0 else -.88)*d) for y,w,d,x,z in rows[1:16]],[.0024*sin(j*pi/14) for j in range(15)],4)
    finish('back-hair',(0,2.1,0))
def outfit():
    n=32 if hero else 12
    ring(skin if hero else coat,[(1,.215,.145),(1.18,.218,.15),(1.36,.156,.112),(1.55,.183,.127),(1.69,.218,.14),(1.81,.226,.127),(1.859,.23,.118),(1.896,.087,.076),(1.99,.07,.071)],n)
    ring(white if hero else coat,[(1.462,.189,.133),(1.52,.217,.158,0,.013),(1.62,.24,.18,0,.028),(1.699,.242,.171,0,.02),(1.791,.23,.143),(1.854,.25,.123),(1.889,.11,.085)],n)
    ring(boot,[(1.885,.087,.087),(1.94,.087,.087)],n)
    ring(gold,[(1.888,.089,.088),(1.897,.089,.088)],n)
    ring(coat,[(.964,.266,.18),(1.11,.25,.172),(1.222,.212,.148),(1.25,.201,.14)],n)
    if dress or not hero:
        ring(coat,[(1.15,.248,.172),(1.29,.197,.152),(1.36,.182,.148),(1.47,.199,.166),(1.537,.225,.179)],n)
    ring(boot,[(1.447,.202,.172),(1.518,.226,.183)],n)
    ring(boot,[(1.146,.252,.189),(1.223,.228,.164)],n)
    for s in [-1,1]:
        pts=[(s*.19,1.47,.085),(s*.217,1.65,.113),(s*.179,1.833,.107),(s*.145,1.876,.047),(s*.147,1.85,-.10),(s*.164,1.19,-.15)]
        line(coat if dress else boot,pts,.028,8)
        line(gold if dress else trim,[(x,y,z+.028) for x,y,z in pts],.004)
        for i in range(3):
            x=s*(.089+i*.063);z=.188-i*.025
            ring(boot,[(1.086,.035,.031,x,z),(1.22,.036,.033,x,z)],6)
            ring(trim,[(1.17,.037,.034,x,z),(1.207,.037,.034,x,z)],6)
            oval(gold,x,1.18,z+.034,.007,.008,.004,6,4)
    if hero:
        jewel(0,1.876,.113,.029)
        for y,z in [(1.182,.19),(1.489,.183)]:
            line(gold,[(-.04,y-.029,z),(.04,y-.029,z),(.04,y+.029,z),(-.04,y+.029,z),(-.04,y-.029,z)],.006)
        for s in [-1,1]:
            line(gold if dress else boot,[(s*.02,1.83,.144),(s*.08,1.77,.173),(s*.19,1.73,.135)],.009)
            if dress:
                for k in range(5):line(gold,[(s*.066,1.24+k*.046,.15),(0,1.27+k*.046,.165),(s*-.064,1.30+k*.046,.16)],.003)
                for i in range(7):
                    x=s*(.205+.023*i);z=.058-.049*i
                    h=.98+.082*i+.068*sin(i*2)
                    rows=[]
                    for j in range(11):
                        t=j/10;w=(.094+.057*(1-t))*sin(.04+3.08*t)**.55
                        rows.append((1.84-h*(1-t),w,.024,x+.18*(1-t)+.055*sin(4*t),z-.176*(1-t)+.04*sin(t*6+i)))
                    ring(white if i%3==1 else coat,rows,10)
                    line(gold,[(a+s*b,y,c) for y,b,d,a,c in rows],.004)
                    jewel(rows[0][3],rows[0][0],rows[0][4],.016)
            else:
                for i in range(3):
                    x=s*(.217+.03*i)
                    ring(coat if i%2==0 else trim,[(.66-.08*i,.006,.012,x+.06,-.175),(.95,.089,.058,x+.045,-.127),(1.254,.033,.029,x,-.078)],10)
        if dress:
            ring(coat,[(.856,.356,.251),(.938,.324,.237),(1.126,.245,.187),(1.166,.236,.178)],72,.062)
            ring(white,[(.819,.359,.251),(.878,.357,.254)],72,.062)
            ring(gold,[(.858,.359,.255),(.872,.358,.255)],72,.062)
            for k in range(-4,5):
                a=k*.32
                jewel(.34*sin(a),.919,.253*cos(a),.017)
            for y in [1.66,1.70]:
                line(gold,[(.21*sin(i*.11),y-.14*cos(i*.11),.03+.19*cos(i*.11)) for i in range(-11,12)],.003)
            jewel(0,1.55,.229,.027)
        elif id=='lingna':
            flower(.117,1.77,.164,.028)
    else:
        ring(boot,[(1.245,.222,.178),(1.71,.272,.192),(1.81,.25,.16)],10)
        for i in range(4):line(trim,[(-.17,1.32+i*.085,.168),(0,1.32+i*.085,.2),(.17,1.32+i*.085,.168)],.012)
    finish('uniform')
    for s in [-1,1]:
        key='l' if s<0 else 'r'
        ring(skin if hero else coat,[(-.36,.065,.072),(-.25,.073,.074),(-.083,.092,.089),(-.015,.094,.091),(.045,.063,.067),(.064,.016,.019)],n)
        ring(coat,[(-.35,.093,.091),(-.29,.117,.101),(-.24,.105,.096),(-.20,.119,.098),(-.162,.092,.092)],n)
        ring(trim,[(-.203,.119,.099),(-.182,.111,.099)],n)
        if hero:
            flower(0,-.195,.107,.034)
            ring(boot,[(-.15,.094,.093),(-.112,.095,.095)],n)
        finish(key+'arm',(s*.34,1.87,0))
        ring(coat,[(-.36,.059,.066),(-.24,.073,.073),(-.17,.081,.082),(-.126,.09,.094),(-.11,.077,.078),(-.03,.092,.093),(.012,.083,.08)],n)
        for y in [-.311,-.27]:
            ring(trim,[(y,.075,.076),(y+.023,.076,.077)],n)
        if hero:jewel(0,-.25,.079,.02)
        finish(key+'arm-distal',(s*.34,1.54,0))
        ring(skin if hero else coat,[(-.52,.079,.081),(-.465,.085,.087),(-.421,.09,.093),(-.305,.105,.101),(-.195,.115,.113),(-.081,.118,.118),(.068,.088,.104)],n)
        ring(coat,[(-.105,.126,.128),(.032,.124,.132)],n)
        ring(trim,[(-.117,.126,.126),(-.095,.127,.129)],n)
        ring(boot,[(-.227,.119,.119),(-.179,.123,.123)],n)
        if hero:
            jewel(s*.052,-.205,.11,.016)
            if s==1:ring(boot,[(-.31,.042,.064,.115,0),(-.164,.043,.071,.118,0)],7)
        finish(key+'leg',(s*.14,1,0))
        ring(skin if hero else coat,[(-.425,.062,.072),(-.275,.07,.072),(-.142,.089,.09),(-.096,.089,.089),(.005,.082,.086)],n)
        h=-.111 if dress else -.245
        ring(coat,[(-.488,.092,.164,0,.064),(-.438,.095,.167,0,.064),(-.395,.093,.149,0,.048),(-.37,.085,.097),(-.34,.09,.09),(h,.095,.104)],n)
        ring(boot,[(-.519,.095,.176,0,.065),(-.479,.102,.178,0,.065),(-.47,.097,.174,0,.065)],n)
        ring(trim,[(h-.034,.098,.108),(h,.096,.108)],n)
        if hero:
            for k in range(5):
                y=-.39+.023*k;z=.111+max(0,-y-.358)*1.64
                for sign in [-1,1]:
                    line(gold if dress else white,[(sign*.043,y,z),(-sign*.043,y+.022,z-.01)],.004,5)
            jewel(0,h-.012,.109,.016)
        finish(key+'leg-distal',(s*.14,.52,0))
for id,(hair,light,coat,trim,iris) in styles.items():
    bpy.data.batch_remove(list(bpy.data.objects)+list(bpy.data.meshes))
    hero=id!='guard';dress=id in ('buwen','yukino')
    highlight=bytes((a*2+b)//3 for a,b in zip(bytes.fromhex(hair),bytes.fromhex(light))).hex()
    blob=bytearray();V=[];F=[];C=[]
    doc=dict(asset=dict(version='2.0',generator='Asaka / Blender '+bpy.app.version_string),scene=0,scenes=[],nodes=[],meshes=[],bufferViews=[],accessors=[])
    head();outfit()
    doc['scenes']=[dict(nodes=list(range(len(doc['nodes']))))]
    doc['buffers']=[dict(byteLength=len(blob))]
    data=json.dumps(doc,separators=(',',':')).encode();data+=b' '*(-len(data)%4)
    with open(os.path.join(out,id+'.glb'),'wb') as f:
        f.write(struct.pack('<4sIII4s',b'glTF',2,28+len(data)+len(blob),len(data),b'JSON'))
        f.write(data);f.write(struct.pack('<I4s',len(blob),b'BIN\0'));f.write(blob)
    print(id,len(blob),sum(len(o.data.loop_triangles) for o in bpy.context.scene.objects),flush=True)
