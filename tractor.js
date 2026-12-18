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
let steady=0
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
 const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:640,height:480},audio:false})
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
 if(Math.abs(a)<.085)return 0
 if(Math.abs(a)>.16)return Math.sign(a)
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
 const blend=face&&Math.hypot(cx-face.cx,cy-face.cy)<gap*.1?.5:1
 const mix=(key,value)=>face?face[key]+blend*(value-face[key]):value
 face={cx:mix('cx',cx),cy:mix('cy',cy),gap:mix('gap',gap)}
 portraitCtx.save()
 portraitCtx.clearRect(0,0,180,200)
 portraitCtx.translate(90,86)
 const scale=72/face.gap
 portraitCtx.scale(-scale,scale)
 portraitCtx.rotate(roll)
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
 angle=.55*angle+.45*(roll-neutral)
 if(mode==='run')lane=tilt(angle)
 seen=now
}
function track(now){
 if(!stream||now-check<45)return
 check=now
 if(video.readyState>=2){
 const list=detector.detectForVideo(video,now).detections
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
 lane=x=score=hit=angle=0
 life=3
 found=new Set()
 coins=new Set()
 until=-5
 rows=[]
 const order=[0,1,2,3,4,5]
 for(let i=5;i;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
 const flip=Math.random()<.5?-1:1
 for(let n=0;n<24;n++){
 const safe=[0,1,-1,0,1,-1,0,-1,1,0,-1,1][n%12]*flip*(n<12?1:-1)
 const danger=[-1,0,1].filter(v=>v!==safe)
 // Rotate the blocked lane and keep a second escape lane early in the ride.
 rows.push({at:2.3+n*1.65,safe,id:order[Math.floor(n/2)%6],coin:n%2===1,
 bad:n>=12?danger:[danger[n%2]],done:false})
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
 row.done=true
 const pos=Math.round(x/108)
 if(row.bad.includes(pos)){
 life--
 hit=.35
 tone(125,.38,.12)
 message=(row.coin?'Crop disease':'Wilted crop')+'  −1 life'
 if(!life)return finish('Three hits ended your ride. Dodge the red signs.')
 }else if(pos===row.safe){
 const set=row.coin?coins:found
 const gain=set.has(row.id)?25:row.coin?150:100
 set.add(row.id)
 score+=gain
 message='+'+gain+'  '+benefits[row.id][row.coin?1:0]
 tone(row.coin?988:740)
 }else message='Missed it! Keep going.'
 until=time+1.35
 if(row===rows.at(-1))finish(found.size===6?'You brought all six seed varieties home.':'The field ended. Collect all six different packs to win.')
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
 lane=Math.min(1,Math.max(-1,n))
}
canvas.onpointerdown=e=>manual(Math.floor(e.offsetX/canvas.clientWidth*3)-1)
onkeydown=e=>{
 if(e.key==='ArrowLeft')manual(lane-1)
 if(e.key==='ArrowRight')manual(lane+1)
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
function landscape(){
 const sky=c.createLinearGradient(0,0,0,270)
 sky.addColorStop(0,'#71d5fa');sky.addColorStop(1,'#fff4bf')
 rect(0,0,400,290,sky)
 oval(317,171,47,47,'#fff3a3')
 for(const [a,b] of [[53,137],[355,106],[119,164]]){
 for(let i=-1;i<=1;i++)oval(a+i*19,b-i*i*-6,23,i?10:18,'#ffffffab')
 }
 for(let i=-1;i<5;i++)oval(110*i,259,115,64+18*Math.sin(i*4),'#629b60')
 rect(0,242,400,530,'#90bf36')
 for(let i=0;i<18;i++){
 const a=i*24
 rect(a,213,5,33,'#846032')
 oval(a,213,14,18+i%3*5,'#397342')
 }
 rect(45,214,58,38,'#d34e27')
 poly('#863829',35,215,74,187,113,215)
 rect(65,224,18,28,'#fff6cc')
 rect(68,227,12,25,'#833b28')
 poly('#a26536',71,248,329,248,490,760,-90,760)
 poly('#e6ad66',79,248,321,248,478,760,-78,760)
 for(const side of [-1,1]){
 for(let i=0;i<19;i++){
 const t=((i/19-time*.24)%1+1)%1, y=248+t*512
 const a=200+side*(135+t*160)
 oval(a,y,13+t*9,7+t*10,'#448522',side*.6)
 oval(a+side*14,y-5,14+t*9,6+t*6,'#d7e84c',-side*.7)
 rect(200+side*(45+t*38)-2,y,5,11+t*14,'#fff2bb',2)
 oval(200+side*(90+t*58),y,6,2,'#c98c49')
 }
 }
}
function tractor(){
 c.save()
 c.translate(200+x,333+Math.sin(time*16)*1.6)
 c.rotate((lane*108-x)*.0005)
 oval(0,13,73,15,'#663c2770')
 for(const d of [-1,1]){
 rect(d*49-16,-65,32,79,'#17282c',10)
 for(let i=0;i<6;i++)rect(d*49-15,-63+i*12+((time*52)%12+12)%12,30,5,'#38474b',2)
 rect(d*49-21,-71,42,12,'#bc261a',5)
 rect(d*49-19,-71,38,5,'#ff6b38',3)
 }
 rect(-38,-93,76,48,'#08785e',19)
 poly('#f64a20',-18,-91,17,-91,1,-68)
 oval(0,-62,28,13,'#22272a')
 oval(0,-62,23,9,'#098766')
 for(const d of [-1,1])oval(d*27,-64,9,9,'#bd6938')
 c.save()
 c.translate(0,-119)
 oval(0,0,40,44,'#4d301f')
 oval(0,1,36,40,'#dc9051')
 if(face&&stream){
 c.save()
 c.beginPath();c.ellipse(0,0,37,41,0,0,7);c.clip()
 c.drawImage(portrait,-40.5,-45,81,90)
 c.restore()
 }else if(stream){
 oval(0,0,37,41,'#214837')
 oval(0,-4,13,14,'#cce4bf')
 oval(0,25,24,13,'#cce4bf')
 }else{
 for(const d of [-1,1]){
 oval(13*d,-1,4,6,'#321f1b')
 oval(13*d-1,-3,1.4,1.4,'white')
 oval(10*d,15,13,5,'#41251d',d*.25)
 }
 oval(0,23,7,3,'#fff5cf')
 }
 rect(-32,-54,64,29,'#efa838',14)
 rect(-31,-37,62,10,'#b23821')
 oval(0,-27,52,7,'#ffca51')
 c.restore()
 rect(32,-111,9,71,'#394246',4)
 rect(29,-115,15,10,'#222928',3)
 rect(-39,-57,78,74,'#a7271a',13)
 rect(-36,-58,72,64,'#ef4126',12)
 rect(-28,-53,56,7,'#ff9366',4)
 rect(-20,-36,40,39,'#232d33',6)
 for(let j=-2;j<=2;j++)rect(j*7-1,-32,3,30,'#838e8a',2)
 for(const d of [-1,1]){
 oval(d*29,-29,9,10,'#6d2416')
 oval(d*29,-30,7,7,'#fff7bd')
 }
 rect(-41,7,82,12,'#33464b',4)
 rect(-22,4,44,16,'#ffdc64',3)
 text('NSL',0,17,14,'#19392b')
 c.restore()
}
function item(pos,y,kind,id){
 c.save()
 c.translate(200+pos*(108+(y-360)*.085),y)
 const scale=1+(y-360)*.00065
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
 oval(0,0,31,31,'#af2325')
 oval(0,0,26,26,'#fff3df')
 if(kind==='rot'){
 rect(-2,-15,4,34,'#685224')
 for(const d of [-1,1])oval(d*10,-4,6,13,'#99612c',-d*.7)
 }else{
 for(let i=0;i<8;i++)oval(Math.cos(i*.785)*16,Math.sin(i*.785)*16,4,4,'#753482')
 oval(0,0,15,15,'#89388d')
 text('×',0,7,23)
 }
 rect(-26,22,52,16,'#af2325',5)
 text(kind==='rot'?'WILT':'DISEASE',0,34,11)
 }
 c.restore()
}
function frame(now){
 const dt=Math.min(.1,(now-last)/1000)
 last=now
 requestAnimationFrame(frame)
 if(mode==='end')return
 if(mode==='home'){
 landscape();tractor();return
 }
 if(mode!=='paused'&&stream){
 try{track(now)}catch{release();mode='run';message='Tracking stopped. Tap a lane.';until=time+3}
 }
 const lost=mode==='align'
 if(mode==='run'&&!lost){
 time+=dt
 x+=(lane*108-x)*(1-Math.exp(-14*dt))
 if(time>=0)music()
 for(const row of rows)if(!row.done&&time>=row.at){
 resolve(row)
 if(mode==='end')return
 }
 }
 landscape()
 for(const row of rows){
 const y=360+(row.at-time)*175
 if(row.done||y>830)continue
 item(row.safe,y,row.coin?'coin':'pack',row.id)
 for(const bad of row.bad)item(bad,y,row.coin?'disease':'rot')
 }
 tractor()
 if(hit>0){rect(0,0,400,760,'#ff282842');hit-=dt}
 if(time<0||mode==='paused'||lost){
 rect(28,412,344,109,'#113e30f2',20)
 text(mode==='paused'?'Paused':lost?(face?'Hold still':'Face the camera'):Math.ceil(-time),200,461,34)
 text(mode==='paused'?'Tap ▶ to resume':lost?'Look straight or tap for touch controls':stream?'Tilt left • Straight • Tilt right':'Tap left, centre or right',200,496,16)
 }
 $('pts').textContent=score+' pts · '+found.size+'/6 packs'
 $('life').textContent='♥'.repeat(life)+'  '+Math.max(0,Math.ceil(rows.at(-1).at-Math.max(0,time)))+'s'
 $('msg').textContent=lost?'Centre your face and look straight':stream&&time<0?'Face locked ✓':time<until?message:stream?'Tilt to steer · Tap for touch mode':'Choose a lane · '+coins.size+' / 6 USPs'
}
requestAnimationFrame(frame)

