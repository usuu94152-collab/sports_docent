import json
sh=[]
def S(id,plane,box=None,tone="#808080",form="flat",pattern="none",role="mass",**kw):
    d=dict(id=id,plane=plane,tone=tone,form=form,pattern=pattern,role=role)
    if box is not None: d['box']=box
    d.update(kw); sh.append(d)
# back wall + ceiling (mid plane)
S('wall','mid',[0,0,1,0.82],'#8a8478',pattern={"kind":"courses","cell":0.045})
S('ceil','mid',[0,0,1,0.07],'#3a3d44',form={"kind":"plane","pitch":-50},pattern={"kind":"panels","cell":0.08})
S('tube','mid',[0.3,0.035,0.4,0.012],'#f4f8ff',role='light',emis=110,cast='none')
# floor + bench
S('floor','play',[0,0.8,1,0.2],'#38443f',form={"kind":"plane","pitch":62,"horizon":0.62},pattern={"kind":"tiles","cell":0.05})
S('bench','play',[0.06,0.745,0.88,0.035],'#b07a48',pattern={"kind":"boards","cell":0.03},z=0.30)
for i,x in enumerate([0.12,0.84]):
    S(f'leg{i}','play',[x,0.78,0.02,0.05],'#2a2a2e')
# lockers
L=[0.02,0.20,0.40,0.60,0.80]; W=0.18; top=0.10; H=0.66
feat={1:'fos',2:'fak',3:'hak'}
for i,x in enumerate(L):
    k=feat.get(i)
    # frame (always)
    S(f'frame{i}','play',[x,top,W,H],'#2d4468',form={"kind":"relief"},pattern={"kind":"panels","cell":0.3},group='locker')
    door=[x+0.008,top+0.01,W-0.016,H-0.02]
    def closed(pfx):
        S(f'{pfx}door{i}','play',door,'#3b5a8a',pattern={"kind":"panels","cell":0.16},group='door')
        for j in range(4):
            S(f'{pfx}vent{i}_{j}','play',[x+0.04,top+0.07+j*0.022,W-0.08,0.008],'#141c2a',role='opening',cast='none')
        S(f'{pfx}plate{i}','play',[x+0.05,top+0.17,W-0.1,0.03],'#e9e3d2',unlit=True,cast='none')
        S(f'{pfx}handle{i}','play',[x+W-0.035,top+0.32,0.01,0.07],'#c9ccd2',gloss=0.6)
    if not k:
        closed('')
        continue
    closed('c_')
    # open state
    S(f'o_cav{i}','play',door,'#161b26',role='opening',pattern="none")
    S(f'o_shelf{i}','play',[x+0.012,top+0.17,W-0.024,0.012],'#6a7484')
    S(f'o_lamp{i}','play',[x+0.05,top+0.02,W-0.10,0.01],'#ffe2a8',role='light',emis=120,cast='none')
    # swung door: thin strip on the right edge, nearer
    S(f'o_swing{i}','play',None,'#4a6a9c',outline=[[x+W-0.004,top+0.005],[x+W+0.03,top-0.02],[x+W+0.03,top+H+0.03],[x+W-0.004,top+H-0.005]],
      form={"kind":"plane","yaw":-70},z=0.31)
    if k=='fak':
        # mouse on shelf
        S('o_mouse','play',[x+0.035,top+0.137,0.04,0.033],'#5a5f6e',form={"kind":"round","of":"dome"},gloss=0.5,kind='ellipse')
        S('o_led','play',[x+0.045,top+0.16,0.02,0.006],'#ff3b4a',unlit=True,cast='none')
        S('o_pad','play',[x+0.025,top+0.165,0.12,0.006],'#2a2e3a',cast='none')
        S('o_hook','play',[x+0.085,top+0.2,0.01,0.03],'#c9ccd2')
        S('o_jersey','play',None,'#c8262d',outline=[[x+0.05,top+0.23],[x+0.075,top+0.225],[x+0.09,top+0.24],[x+0.105,top+0.225],[x+0.13,top+0.23],[x+0.16,top+0.29],[x+0.145,top+0.30],[x+0.135,top+0.28],[x+0.135,top+0.50],[x+0.045,top+0.50],[x+0.045,top+0.28],[x+0.035,top+0.30],[x+0.02,top+0.29]],
          form={"kind":"relief"},pattern={"kind":"none"})
        sw=0.012; ny=top+0.31; nh=0.1
        S('o_n1','play',[x+0.06,ny,sw,nh],'#f2efe6',cast='form')
        ox=x+0.08; ow=0.04
        S('o_n0a','play',[ox,ny,ow,0.02],'#f2efe6',cast='form')
        S('o_n0b','play',[ox,ny+nh-0.02,ow,0.02],'#f2efe6',cast='form')
        S('o_n0c','play',[ox,ny,sw,nh],'#f2efe6',cast='form')
        S('o_n0d','play',[ox+ow-sw,ny,sw,nh],'#f2efe6',cast='form')
        S('o_trim','play',[x+0.045,top+0.255,0.09,0.01],'#1a1a1e',cast='form')
    if k=='hak':
        S('o_ball','play',[x+0.025,top+0.31,0.13,0.09],'#8a5730',form={"kind":"round","of":"sphere"},pattern={"kind":"none"},kind='ellipse')
        S('o_lace','play',[x+0.07,top+0.325,0.04,0.008],'#f0ece2',cast='form')
        S('o_seam','play',[x+0.088,top+0.316,0.004,0.08],'#5e3a1e',cast='form')
        S('o_towel','play',[x+0.02,top+0.19,0.14,0.035],'#e8e4da',form={"kind":"relief"},pattern={"kind":"weave","cell":0.01})
        S('o_boot','play',None,'#22252c',outline=[[x+0.05,top+0.56],[x+0.13,top+0.585],[x+0.14,top+0.625],[x+0.045,top+0.625]],form={"kind":"relief"})
        S('o_stud','play',[x+0.055,top+0.623,0.08,0.006],'#d8dbe0',cast='form')
    if k=='fos':
        S('o_bar','play',None,'#efe9de',outline=[[x+0.03,top+0.62],[x+0.045,top+0.625],[x+0.15,top+0.20],[x+0.137,top+0.195]],form={"kind":"round","of":"cylinder"})
        for j,t in enumerate([0.3,0.5,0.7]):
            # red bands along the bar
            cx=x+0.03+(0.15-0.03)*t; cy=top+0.62+(0.20-0.62)*t
            S(f'o_band{j}','play',None,'#d23a2c',outline=[[cx-0.012,cy+0.03],[cx,cy+0.035],[cx+0.012,cy-0.01],[cx,cy-0.015]],cast='form')
        S('o_shoe','play',None,'#f2f2f2',outline=[[x+0.07,top+0.58],[x+0.15,top+0.6],[x+0.16,top+0.63],[x+0.065,top+0.63]],form={"kind":"relief"})
        S('o_spike','play',[x+0.075,top+0.627,0.08,0.006],'#2a7de1',cast='form')
lamps=[{"x":0.5,"y":0.06,"radius":0.95,"color":"#dfe8ff","plane":"mid"}]
for i in (1,2,3):
    lamps.append({"x":L[i]+W/2,"y":top+0.05,"radius":0.22,"color":"#ffc070","plane":"play"})
brief={"size":[480,270],"scene":[1,1],"planes":["mid"],"backdrop":False,"shapes":sh,
 "light":{"key":{"azimuth":105,"elevation":60,"behind":False,"color":"#eef2ff","intensity":0.9},
   "fill":{"near":0.38,"far":0.45},"haze":{"color":"#2c3442","from":0.4,"to":0.7},"lamps":lamps,"mirrors":[]},
 "motion":[],
 "regions":[{"name":"wall","box":[0,0.07,1,0.03],"shape":"wall"},
   {"name":"faker","box":[0.42,0.32,0.14,0.28],"shape":"o_jersey"},
   {"name":"haka","box":[0.625,0.41,0.13,0.09],"shape":"o_ball"},
   {"name":"bench","box":[0.06,0.745,0.88,0.035],"shape":"bench"},
   {"name":"floor","box":[0,0.82,1,0.18],"shape":"floor"},
   {"name":"locker","box":[0.82,0.11,0.16,0.64],"shape":"door4"}]}
json.dump(brief,open('brief.json','w'),indent=1)
print(len(sh),'shapes')
