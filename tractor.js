const $=id=>document.getElementById(id)
const canvas=$('field'), c=canvas.getContext('2d'), video=$('video')
c.scale(2,2)
const packs=benefits.map((entry,i)=>{
 const img=new Image()
 img.src='assets/p'+i+'.webp'
 img.dataset.pack=i
 img.alt=entry[0]
 $('packs').append(img)
 return img
})
let mode='home',lane=0,x=0,time=0,life,score,found,coins,rows,message,until,last=0,hit=0
let detector,stream,face,angle=0,neutral=0,seen=0,check=0,attempt=0
const portrait=document.createElement('canvas')
portrait.width=180
portrait.height=200
const portraitCtx=portrait.getContext('2d')
let steady=0,videoStamp=-1,interval=42,turn=0
const offset=86
const hazards=new Image()
hazards.src='assets/hazards.webp'
const hazardNames=['Wilt','Leaf spot','Fruit rot','Cob rot']
function steer(side){
 if(lane!==side)turn=1
 lane=side
 x=side*offset
}
let audio,enabled=true
function tone(f,d=.2,v=.06){
 if(!enabled||!audio)return
 const o=audio.createOscillator(),g=audio.createGain()
 o.frequency.value=f
 g.gain.value=v
 g.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+d)
 o.connect(g).connect(audio.destination)
 o.start()
 o.stop(audio.currentTime+d)
}
function sound(){
 if(window.AudioContext){audio??=new AudioContext();audio.resume()}
}
$('mute').onclick=()=>{
 enabled=!enabled
 $('mute').textContent=enabled?'♫ On':'♫ Off'
 tone(600)
}
let beat=-1
function music(){
 const n=Math.floor(time*4)
 if(n===beat)return
 beat=n
 if(n%2===0)tone([196,147,165,175][Math.floor(n/8)%4],.35,.045)
 const f=[392,494,587,0,659,587,494,0,440,0,494,587,392,0,330,0][n%16]
 if(f)tone(f,.24,.026)
}
function release(){
 attempt++
 stream?.getTracks().forEach(t=>t.stop())
 stream=face=video.srcObject=null
 portraitCtx.clearRect(0,0,180,200)
 steady=0
 $('camera').disabled=false
}
function fallback(){
 release()
 $('status').textContent='Camera or tracking unavailable. Try again with good light or use touch.'
}
$('camera').onclick=async()=>{
 sound()
 const id=++attempt
 $('camera').disabled=true
 $('status').textContent='Allow camera access and look straight ahead…'
 try{
 const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:480},height:{ideal:360},frameRate:{ideal:30,max:30}},audio:false})
 if(id!==attempt){s.getTracks().forEach(t=>t.stop());return}
 stream=s
 video.srcObject=s
 await video.play()
 $('status').textContent='Loading face tracking… You can switch to touch anytime.'
 const timer=setTimeout(()=>{if(id===attempt&&mode==='home')fallback()},22000)
 if(!detector){
 const url='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14'
 const {FaceDetector,FilesetResolver}=await import(url+'/vision_bundle.mjs')
 const files=await FilesetResolver.forVisionTasks(url+'/wasm')
 detector=await FaceDetector.createFromOptions(files,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite'},runningMode:'VIDEO',minDetectionConfidence:.55})
 }
 clearTimeout(timer)
 if(id===attempt)start()
 }catch{if(id===attempt)fallback()}
}
$('touch').onclick=()=>{release();sound();start()}
function tilt(a){
 // A straight head holds the current lane. Cross the opposite threshold to switch.
 if(Math.abs(a)>.135)return Math.sign(a)
 return lane
}
function lockFace(source,eyes,now){
 const [l,r]=eyes.slice(0,2).sort((a,b)=>a.x-b.x)
 const w=source.videoWidth||source.width,h=source.videoHeight||source.height
 const dx=(r.x-l.x)*w,dy=(r.y-l.y)*h
 const gap=Math.hypot(dx,dy),roll=-Math.atan2(dy,dx)
 const cx=(r.x+l.x)*w/2,cy=(r.y+l.y)*h/2
 if(gap<20||Math.abs(roll)>.95||cx<gap||w-cx<gap||cy<gap*.8||h-cy<gap*1.32)return
 // Keep both eyes level beneath the brim. Steering uses the uncorrected roll.
 const elapsed=Math.min(150,now-seen)
 const movement=face?Math.hypot(cx-face.cx,cy-face.cy)/gap:1
 const blend=1-Math.exp(-elapsed/(movement>.14?14:65))
 const mix=(key,value)=>face?face[key]+blend*(value-face[key]):value
 face={cx:mix('cx',cx),cy:mix('cy',cy),gap:mix('gap',gap),roll:mix('roll',roll)}
 portraitCtx.save()
 portraitCtx.clearRect(0,0,180,200)
 portraitCtx.translate(90,86)
 const scale=72/face.gap
 portraitCtx.scale(-scale,scale)
 portraitCtx.rotate(face.roll)
 portraitCtx.drawImage(source,-face.cx,-face.cy)
 portraitCtx.restore()
 if(mode==='align'){
 if(Math.abs(roll)>.15||now-seen>220)steady=0
 else{
 neutral=steady?neutral*.8+roll*.2:roll
 steady++
 }
 if(steady>=9){angle=0;mode='run'}
 }
 angle+=(roll-neutral-angle)*(1-Math.exp(-elapsed/62))
 if(mode==='run')steer(tilt(angle))
 seen=now
}
function track(now){
 if(!stream||now-check<interval)return
 check=now
 if(video.readyState>=2&&video.currentTime!==videoStamp){
 videoStamp=video.currentTime
 const before=performance.now()
 const list=detector.detectForVideo(video,now).detections
 interval=Math.min(90,Math.max(36,interval*.8+(performance.now()-before)*.8))
 const distance=d=>{
 const box=d.boundingBox
 return Math.hypot(box.originX+box.width/2-(face?.cx??video.videoWidth/2),
 box.originY+box.height*.4-(face?.cy??video.videoHeight/2))
 }
 const candidate=list.sort((a,b)=>distance(a)-distance(b))[0]
 if(candidate&&(!face||distance(candidate)<face.gap*1.5))lockFace(video,candidate.keypoints,now)
 }
 if(now-seen>350){face=null;steady=0;mode='align'}
}
function start(){
 $('home').hidden=$('end').hidden=true
 $('hud').hidden=false
 $('pause').textContent='Ⅱ'
 mode=stream?'align':'run'
 time=-3
 score=hit=angle=steady=0
 steer(-1)
 turn=0
 life=3
 found=new Set()
 coins=new Set()
 until=-5
 rows=[]
 const order=[0,1,2,3,4,5]
 for(let i=5;i;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
 const flip=Math.random()<.5?-1:1
 for(let n=0;n<24;n++){
 const safe=[-1,1,1,-1,1,-1,-1,1,-1,1,1,-1][n%12]*flip*(n<12?1:-1)
 rows.push({at:2.3+n*1.65,safe,id:order[Math.floor(n/2)%6],coin:n%2===1,
 bad:[-safe],hazard:n%4,done:false})
 }
 tone(523)
}
function finish(reason){
 mode='end'
 release()
 $('hud').hidden=true
 $('msg').textContent=''
 $('end').hidden=false
 $('outcome').textContent=life===0?'Game over':found.size===6?'Harvest complete!':'Missed the harvest'
 $('why').textContent=reason
 rewards($('prize'),'Tractor Rush',score,found.size+' / 6 packs   •   '+coins.size+' USP coins',[...coins])
 tone(life&&found.size===6?880:145,.6)
}
function resolve(row){
 if(row.done)return
 row.done=true
 row.touched=lane
 const pos=lane
 if(row.bad.includes(pos)){
 life--
 hit=.35
 tone(125,.38,.12)
 message=hazardNames[row.hazard]+'  −1 life'
 }else if(pos===row.safe){
 const set=row.coin?coins:found
 const gain=set.has(row.id)?25:row.coin?150:100
 set.add(row.id)
 score+=gain
 message='+'+gain+'  '+benefits[row.id][row.coin?1:0]
 tone(row.coin?988:740)
 }else message='Missed it! Keep going.'
 until=time+1.35
 if(!life||row===rows.at(-1)){
 mode='coast'
 $('pause').disabled=true
 }
}
function pause(){
 if(!['run','paused'].includes(mode))return
 mode=mode==='paused'?'run':'paused'
 $('pause').textContent=mode==='paused'?'▶':'Ⅱ'
}
$('pause').onclick=pause
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='run')pause()})
addEventListener('pagehide',()=>{release();if(mode!=='home'&&mode!=='end')mode='paused'})
function manual(n){
 if(!['run','align'].includes(mode))return
 if(stream){release();mode='run'}
 steer(n<0?-1:1)
}
canvas.onpointerdown=e=>manual(e.offsetX<canvas.clientWidth/2?-1:1)
onkeydown=e=>{
 if(e.key==='ArrowLeft')manual(-1)
 if(e.key==='ArrowRight')manual(1)
}
$('again').onclick=()=>{
 mode='home'
 $('home').hidden=false
 $('end').hidden=true
 $('status').textContent='Choose head tilt or touch to ride again.'
 x=angle=time=0
}
function rect(x,y,w,h,color,r=0){
 c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()
}
function oval(x,y,w,h,color,rot=0){
 c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,rot,0,7);c.fill()
}
function text(s,x,y,size,color='#fff'){
 c.fillStyle=color;c.font='900 '+size+'px system-ui';c.textAlign='center';c.fillText(s,x,y)
}
function poly(color,...p){
 c.fillStyle=color;c.beginPath()
 for(let i=0;i<p.length;i+=2)c.lineTo(p[i],p[i+1])
 c.fill()
}
function shade(x,y,w,h,...colors){
 const g=c.createLinearGradient(x,y,x+w,y+h)
 colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
 return g
}
function path(d,color){
 c.fillStyle=color
 c.fill(new Path2D(d))
}
let scenery
function landscape(){
 if(!scenery){
 rect(0,0,400,290,shade(0,0,0,248,'#64c8ee','#c1edf7','#fff1c1'))
 oval(288,166,51,51,'#fff4b2')
 oval(288,166,39,39,'#fffbd9')
 for(const [a,b] of [[37,145],[372,113],[203,170]]){
 for(let i=-2;i<=2;i++)oval(a+i*18,b+Math.abs(i)*5,22,19-Math.abs(i)*5,'#fffdf1')
 }
 path('M0 160 Q68 122 180 202 Q250 174 400 138 V270 H0Z','#80b99a')
 path('M0 171 Q125 171 235 225 Q350 150 400 162 V280 H0Z','#50996b')
 rect(0,216,400,544,shade(0,210,0,260,'#ebce4b','#85ad2d','#507e20'))
 for(let i=0;i<20;i++){
 const a=i*22
 rect(a,206,4,21,'#6d4e30')
 oval(a,207,13,10+i%4*5,i%2?'#327443':'#246047')
 oval(a-3,201,9,7+i%4*4,'#649e39')
 }
 rect(168,188,64,41,'#b2442c')
 poly('#803e29',159,192,175,172,201,162,225,172,241,192)
 poly('#fff4c8',160,193,175,173,201,163,225,173,240,193,225,180,200,169,177,180)
 rect(187,199,26,30,'#ffeac1')
 rect(190,201,20,28,'#632f24')
 for(const d of [-1,1])rect(198+20*d,198,6,10,'#ffe8a1')
 rect(0,242,400,518,shade(0,242,0,518,'#b6c84a','#70912c','#4b7627'))
 for(const d of [-1,1]){
 c.save()
 c.translate(200,0);c.scale(d,1)
 poly('#704721',4,242,162,242,212,760,10,760)
 poly(shade(0,242,0,518,'#efc887','#d79355','#b06a3b'),6,242,159,242,208,760,13,760)
 for(const j of [28,136]){
 poly('#8b441633',j-10,242,j+10,242,(j+10)*1.32,760,(j-10)*1.32,760)
 poly('#ffde9645',j-11,242,j-9,242,(j-9)*1.32,760,(j-11)*1.32,760)
 }
 // Seeded gravel stays off the central pickup path.
 for(let i=0;i<170;i++){
 const t=(i*0.618034)%1
 const a=(i%2?42:100)+(i*37%23)
 oval(a*(1+.32*t),242+t*518,1+i%4,.55+t,i%3?'#84341628':'#ffe39264',i%4*.2)
 }
 c.restore()
 }
 scenery=document.createElement('canvas')
 scenery.width=canvas.width;scenery.height=canvas.height
 scenery.getContext('2d').drawImage(canvas,0,0)
 }
 c.drawImage(scenery,0,0,400,760)
 for(let i=0;i<17;i++){
 const t=((i/17-time*.29)%1+1)%1,y=242+t*518
 const k=1+.32*t
 oval(200,y,4+t*4,3+t*3,'#365f23')
 oval(198,y-3,2+t,5+t*4,'#c6db53',-.55)
 oval(202,y-2,2+t,4+t*4,'#8eb739',.7)
 for(const d of [-1,1]){
 const a=200+d*(167+t*52)
 if(a>-32&&a<432){
 oval(a,y,17,8,'#29562580')
 for(const k of [-1,1]){
 oval(a+k*10,y-8,16,7,k===1?'#569122':'#9bc829',-k*.6)
 oval(a+k*5,y-16,13,5,'#c9d83b',-k*1.12)
 }
 }
 for(const j of [28,136]){
 const u=200+d*j*k
 for(const side of [-1,1]){
 const edge=u+side*9*k
 poly('#70341138',u,y,edge,y-5*k,edge,y-k,u,y+4*k)
 poly('#ffdf9e42',u,y+4*k,edge,y-k,edge,y,u,y+5*k)
 }
 }
 }
 }
 if(mode!=='home')oval(200+x,357,75,12,'#fff3a36b')
}
function tractor(){
 c.save()
 c.translate(200+x,332+Math.sin(time*15)*1.3)
 if(mode==='home')c.scale(1.14,1.14)
 else c.scale(1-.045*turn,1+.045*turn)
 const steel=shade(-32,0,64,0,'#485460','#e3eddf','#697785','#f7f8dc','#45404a')
 const red=shade(-40,0,80,0,'#851616','#fb4521','#ff6939','#df200e','#831015')
 oval(0,23,79,13,'#5d301b70')
 rect(-58,-27,116,42,'#27222b',9)
 for(const d of [-1,1]){
 c.save();c.scale(d,1)
 rect(40,-68,37,86,shade(40,0,37,0,'#080f1a','#48404a','#171821'),12)
 for(let i=0;i<7;i++){
 const y=-65+i*11+((time*68%11)+11)%11
 poly('#0c1420',41,y,58,y+6,76,y,76,y+6,58,y+12,41,y+6)
 poly('#56535a',41,y,58,y+6,76,y,58,y+8)
 }
 path('M31 -45 L38 -76 Q40 -83 66 -80 Q78 -79 80 -63 L80 -56 L41 -56Z',shade(0,-83,0,28,'#ff9a54','#e8210b','#811716'))
 rect(43,-74,30,4,'#ffad63',2)
 rect(54,-68,15,8,'#75221c',3)
 rect(56,-67,11,5,'#ffd046',2)
 c.restore()
 }
 rect(34,-126,9,66,shade(34,0,9,0,'#28222c','#8b8684','#151826'),3)
 rect(31,-132,15,14,'#272430',4)
 rect(31,-129,15,2,'#737275')
 rect(-38,-96,76,53,shade(0,-96,0,53,'#3cac95','#00614e','#00372b'),20)
 poly('#ffce54',-19,-96,21,-96,3,-68)
 poly('#ec551b',-19,-94,18,-89,1,-77)
 oval(0,-61,31,15,'#1a1b22')
 oval(0,-61,26,10,'#0d705b')
 for(const d of [-1,1]){
 oval(d*30,-64,10,10,'#9a492b')
 oval(d*30,-67,9,7,'#f2aa6b')
 }
 c.save()
 c.translate(0,-123)
 c.rotate(mode==='home'?-.045:Math.max(-.14,Math.min(.14,angle*.45)))
 for(const d of [-1,1])oval(d*38,2,8,11,'#c26839')
 oval(0,0,42,46,'#51291c')
 oval(0,1,38,42,shade(0,-33,0,72,'#ae512a','#f9b873','#d67440'))
 if(face&&stream){
 c.save()
 c.beginPath();c.ellipse(0,0,38,42,0,0,7);c.clip()
 c.drawImage(portrait,-40.5,-45,81,90)
 c.restore()
 }else if(stream){
 oval(0,0,37,41,'#214837')
 oval(0,-4,13,14,'#cce4bf')
 oval(0,25,24,13,'#cce4bf')
 }else{
 for(const d of [-1,1]){
 oval(15*d,-2,8,10,'#fff2d8')
 oval(14*d,-1,5.5,7.5,'#341d18')
 oval(14*d-2,-4,2,2,'white')
 oval(16*d,-15,10,3,'#422317',d*.19)
 oval(24*d,10,8,4,'#df774a')
 }
 oval(0,6,8,6,'#e28a55')
 path('M-16 18 Q0 25 16 18 Q2 43 -16 18','#5d261b')
 path('M-12 20 Q0 24 12 20 Q1 31 -12 20','#fff6d9')
 for(const d of [-1,1]){
 c.save();c.scale(d,1)
 path('M-1 15 Q3 5 14 11 Q24 18 30 10 Q23 28 0 18Z','#43231c')
 c.restore()
 }
 }
 oval(0,-24,43,7,'#5c260d50')
 rect(-35,-60,70,36,shade(-35,0,70,0,'#bd7019','#ffcf60','#e19222'),15)
 rect(-35,-41,70,12,'#a62014',4)
 rect(-35,-40,70,3,'#f95120')
 oval(0,-29,56,8,'#9e5017')
 oval(0,-32,56,7,shade(-55,0,110,0,'#e99023','#ffdd79','#fba72e'))
 c.restore()
 rect(-43,-59,86,79,'#721c1d',15)
 rect(-41,-61,82,75,red,14)
 rect(-32,-57,64,5,'#ff9a67',3)
 rect(-26,-42,52,51,steel,9)
 rect(-23,-39,46,45,'#171c25',7)
 for(let j=-3;j<=3;j++)rect(j*6-1,-35,2,37,'#626d70',1)
 oval(0,-45,8,6,'#ffde73')
 for(const d of [-1,1]){
 c.save();c.scale(d,1)
 oval(38,-31,13,14,'#67161a')
 oval(38,-32,11,11,'#d7d3b8')
 oval(38,-32,8,8,'#ffeb8c')
 oval(36,-34,5,5,'#fffdeb')
 rect(32,-11,22,41,'#151923',7)
 for(let j=0;j<5;j++)rect(33,-9+j*7+(time*54%7+7)%7,20,3,'#414148',1)
 c.restore()
 }
 rect(-39,8,78,14,'#292e38',5)
 rect(-36,9,72,3,steel,2)
 rect(-22,6,44,17,'#ffda58',3)
 text('NSL',0,19,14,'#19392b')
 c.restore()
}
function item(pos,y,kind,id){
 c.save()
 const depth=Math.max(0,(360-y)/128)
 c.globalAlpha=Math.min(1,(1-depth)*2)
 c.translate(200+pos*(offset+(y-360)*.034),y)
 const scale=(1+(y-360)*.00065)*(1-depth*.72)
 c.scale(scale,scale)
 oval(0,32,30,6,'#71451f44')
 if(kind==='pack'){
 rect(-28,-35,56,70,'#fff8cb',10)
 if(packs[id].naturalWidth)c.drawImage(packs[id],-24,-31,48,62)
 }else if(kind==='coin'){
 oval(0,0,31,32,'#b96c08')
 oval(0,-3,30,30,'#ffe577')
 oval(0,-3,24,24,'#ffbd20')
 text('USP',0,3,19,'#73410f')
 text(benefits[id][0],0,48,14,'#462c12')
 }else{
 oval(0,1,38,37,'#a51b19')
 oval(0,0,35,34,'#fff4d9')
 if(hazards.naturalWidth){
 c.drawImage(hazards,id%2*224,Math.floor(id/2)*224,224,224,-35,-42,70,71)
 }else text('!',0,12,42,'#a51b19')
 rect(-39,23,78,20,'#ae191a',7)
 text(hazardNames[id].toUpperCase(),0,37,12)
 }
 c.restore()
}
let homeDrawn=false
function write(id,value){
 const el=$(id)
 if(el.textContent!==value)el.textContent=value
}
function frame(now){
 const dt=Math.min(.1,(now-last)/1000)
 last=now
 requestAnimationFrame(frame)
 if(mode==='end')return
 if(mode==='home'){
 if(!homeDrawn){landscape();tractor();homeDrawn=true}
 return
 }
 homeDrawn=false
 if(mode!=='paused'&&mode!=='coast'&&stream){
 try{track(now)}catch{release();mode='run';message='Tracking stopped. Tap a lane.';until=time+3}
 }
 const lost=mode==='align'
 if(mode==='coast'){
 time+=dt
 if(time>=until-.59){
 $('pause').disabled=false
 finish(!life?'Three hits ended your ride. Dodge the red signs.':found.size===6?'You brought all six seed varieties home.':'The field ended. Collect all six different packs to win.')
 return
 }
 }else if(mode==='run'&&!lost){
 time+=dt
 turn=Math.max(0,turn-dt*5)
 if(time>=0)music()
 for(const row of rows)if(!row.done&&time>=row.at){
 resolve(row)
 if(mode==='end')return
 }
 }
 landscape()
 for(const row of rows){
 const y=360+(row.at-time)*175
 if(mode==='coast'&&!row.done)continue
 if(y<=232||y>830)continue
 if(row.touched!==row.safe)item(row.safe,y,row.coin?'coin':'pack',row.id)
 for(const bad of row.bad)if(row.touched!==bad)item(bad,y,'hazard',row.hazard)
 }
 tractor()
 if(hit>0){rect(0,0,400,760,'#ff282842');hit-=dt}
 if(time<0||mode==='paused'||lost){
 rect(28,412,344,109,'#113e30f2',20)
 text(mode==='paused'?'Paused':lost?(face?'Hold still':'Face the camera'):Math.ceil(-time),200,461,34)
 text(mode==='paused'?'Tap ▶ to resume':lost?'Look straight or tap for touch controls':stream?'Tilt to switch • Straight to stay':'Tap left or right',200,496,16)
 }
 write('pts',score+' pts · '+found.size+'/6 packs')
 write('life','♥'.repeat(life)+'  '+Math.max(0,Math.ceil(rows.at(-1).at-Math.max(0,time)))+'s')
 write('msg',lost?'Centre your face and look straight':stream&&time<0?'Face locked ✓':time<until?message:stream?'Tilt to steer · Tap for touch mode':'Choose a lane · '+coins.size+' / 6 USPs')
}
requestAnimationFrame(frame)

