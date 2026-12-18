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
let heldTilt=0
function tilt(a){
 // A held tilt must not undo a tap. Re-arm after straightening or tilting the other way.
 if(Math.abs(a)<.05||Math.sign(a)!==heldTilt)heldTilt=0
 if(!heldTilt&&Math.abs(a)>.095)return Math.sign(a)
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
 if(steady>=9){angle=heldTilt=0;mode='run'}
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
 let safe=-1,at=2.5
 const switches=[2,5,7,8,10,11,13,15,16,17,18,20,21,22,23]
 if(Math.random()<.5)switches.splice(1,1,4)
 if(Math.random()<.5)switches.splice(11,1,19)
 for(let n=0;n<24;n++){
 if(switches.includes(n))safe*=-1
 if(n)at+=1.96-.044*n
 rows.push({at,safe,id:order[Math.floor(n/2)%6],coin:n%2===1,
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
 if(stream)heldTilt=Math.abs(angle)>.05?Math.sign(angle):0
 steer(n<0?-1:1)
}
$('touchOnly').onclick=()=>{
 if(mode!=='align')return
 release()
 mode='run'
 angle=heldTilt=0
}
canvas.onpointerdown=e=>manual(e.offsetX<canvas.clientWidth/2?-1:1)
onkeydown=e=>{
 if(e.key==='ArrowLeft')manual(-1)
 if(e.key==='ArrowRight')manual(1)
}
$('again').onclick=()=>{
 resetPlayer()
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
const farm=new Image(),vehicle=new Image()
farm.onload=vehicle.onload=()=>{homeDrawn=false}
farm.src='assets/farm.webp'
vehicle.src='assets/tractor.webp'
// Integrated speed keeps rows and soil moving together as the ride accelerates.
function distance(t){return 154*t+1.86*Math.max(0,t)**2}
let scenery,road
function landscape(){
 if(!farm.naturalWidth){rect(0,0,400,760,'#b8dfed');return}
 if(!scenery){
 // Blend the road edges once, then scroll the texture below the fixed horizon.
 scenery=document.createElement('canvas')
 scenery.width=800;scenery.height=1520
 const ctx=scenery.getContext('2d')
 ctx.drawImage(farm,96,0,720,1725,0,0,800,1520)
 road=document.createElement('canvas')
 road.width=800;road.height=1040
 const r=road.getContext('2d')
 r.drawImage(scenery,0,480,800,1040,0,0,800,1040)
 const fade=(context,y,h)=>{
 const g=context.createLinearGradient(0,y,0,y+h)
 g.addColorStop(0,'#0000');g.addColorStop(1,'#000')
 context.globalCompositeOperation='destination-out'
 context.fillStyle=g;context.fillRect(0,y,800,h)
 }
 fade(r,940,100)
 r.globalCompositeOperation='destination-over'
 r.drawImage(scenery,0,380,800,100,0,940,800,100)
 fade(ctx,380,120)
 ctx.clearRect(0,500,800,1020)
 }
 const top=190-Math.round(distance(Math.max(0,time)))%520
 for(let y=top;y<760;y+=520)c.drawImage(road,0,y,400,520)
 c.drawImage(scenery,0,0,800,500,0,0,400,250)
}
function tractor(){
 if(!vehicle.naturalWidth)return
 c.save()
 c.translate(200+x,332+Math.sin(time*15)*1.3)
 if(mode==='home')c.scale(1.12,1.12)
 else c.scale(1-.03*turn,1+.03*turn)
 oval(0,20,82,14,'#42230d70')
 oval(0,21,70,9,'#30160572')
 rect(-35,-107,70,53,shade(0,-107,0,53,'#258865','#00614e','#00372b'),18)
 poly('#ffbe3d',-19,-103,21,-103,1,-78)
 poly('#ce351c',-18,-99,21,-97,1,-87)
 c.save()
 c.translate(0,-132)
 c.scale(.87,.87)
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

 c.drawImage(vehicle,-78,-128,156,156)
 for(const side of [-1,1]){
 oval(side*18,-94,6,6,'#9a492b')
 oval(side*18,-96,5,4,'#e89b60')
 }
 rect(-17,-17,34,11,'#ffda58',2)
 text('NSL',0,-8,10,'#19392b')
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
 $('touchOnly').hidden=!lost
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
 const y=360+distance(row.at)-distance(time)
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
 text(mode==='paused'?'Tap ▶ to resume':lost?'Hold still to lock your face':stream?'Tilt or tap to switch lanes':'Tap left or right',200,496,16)
 }
 write('pts',score+' pts · '+found.size+'/6 packs')
 write('speed',time<rows[7].at?'1 · Easy':time<rows[15].at?'2 · Fast':'3 · Rush')
 write('life','♥'.repeat(life)+'  '+Math.max(0,Math.ceil(rows.at(-1).at-Math.max(0,time)))+'s')
 write('msg',lost?'Centre your face and look straight':stream&&time<0?'Face locked ✓':time<until?message:stream?'Tilt or tap to steer':'Choose a lane · '+coins.size+' / 6 USPs')
}
requestAnimationFrame(frame)

