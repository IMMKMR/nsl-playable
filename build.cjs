const fs=require('node:fs')
const path=require('node:path')
const zlib=require('node:zlib')

const images=Object.fromEntries(fs.readdirSync('assets').map(name=>[name,'data:image/webp;base64,'+fs.readFileSync('assets/'+name,'base64')]))
const rewardsJs=fs.readFileSync('rewards.js','utf8')

// Minimal CRC32 + ZIP writer using Node built-ins so Meta ZIP bundles require no external tools.
const crcTable=new Uint32Array(256)
for(let i=0;i<256;i++){
 let c=i
 for(let k=0;k<8;k++)c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1)
 crcTable[i]=c>>>0
}
function crc32(buf){
 let c=0xffffffff
 for(let i=0;i<buf.length;i++)c=crcTable[(c^buf[i])&0xff]^(c>>>8)
 return (c^0xffffffff)>>>0
}
function writeZip(outPath,filename,text){
 const data=Buffer.from(text,'utf8')
 const comp=zlib.deflateRawSync(data,{level:9})
 const name=Buffer.from(filename,'utf8')
 const crc=crc32(data)
 const lfh=Buffer.alloc(30+name.length)
 lfh.writeUInt32LE(0x04034b50,0)
 lfh.writeUInt16LE(20,4)
 lfh.writeUInt16LE(0,6)
 lfh.writeUInt16LE(8,8)
 lfh.writeUInt32LE(crc,14)
 lfh.writeUInt32LE(comp.length,18)
 lfh.writeUInt32LE(data.length,22)
 lfh.writeUInt16LE(name.length,26)
 name.copy(lfh,30)
 const cdh=Buffer.alloc(46+name.length)
 cdh.writeUInt32LE(0x02014b50,0)
 cdh.writeUInt16LE(20,4)
 cdh.writeUInt16LE(20,6)
 cdh.writeUInt16LE(0,8)
 cdh.writeUInt16LE(8,10)
 cdh.writeUInt32LE(crc,16)
 cdh.writeUInt32LE(comp.length,20)
 cdh.writeUInt32LE(data.length,24)
 cdh.writeUInt16LE(name.length,28)
 name.copy(cdh,46)
 const eocd=Buffer.alloc(22)
 eocd.writeUInt32LE(0x06054b50,0)
 eocd.writeUInt16LE(1,8)
 eocd.writeUInt16LE(1,10)
 eocd.writeUInt32LE(cdh.length,12)
 eocd.writeUInt32LE(lfh.length+comp.length,16)
 fs.writeFileSync(outPath,Buffer.concat([lfh,comp,cdh,eocd]))
}

function buildSeedMatch(){
 const html=fs.readFileSync('index.html','utf8')
  .replace(/assets\/(\w+\.webp)/g,(_,file)=>images[file])
  .replace('<script>','<script>const images='+JSON.stringify({...images,'hazards.webp':undefined,'farm.webp':undefined,'tractor.webp':undefined})+';')
  .replace('<script src="rewards.js"></script>',()=>'<script>'+rewardsJs+'</script>')
  .replace(/<a id="switch".*?<\/a>/,'')
  .replaceAll("assets/'+(kind?'p':'c')+key+'.webp","'+images[(kind?'p':'c')+key+'.webp']+'")
  .replaceAll("'assets/'+k+i+'.webp'","images[k+i+'.webp']")
 if(html.includes('assets/'))throw Error('Unbundled asset in Seed Match')
 return html
}

function buildTractor(){
 return fs.readFileSync('tractor.html','utf8')
  .replace('assets/logo.webp',images['logo.webp'])
  .replace('href="index.html"','href="nsl_playable.html"')
  .replace('href="index.html"','href="nsl_playable.html"')
  .replace(/<script src="(rewards|tractor).js"><\/script>/g,(_,name)=>
   '<script>'+(name==='rewards'?rewardsJs:fs.readFileSync('tractor.js','utf8'))
    .replace('assets/hazards.webp',images['hazards.webp'])
    .replace('assets/farm.webp',images['farm.webp'])
    .replace('assets/tractor.webp',images['tractor.webp'])
    .replace("'assets/p'+i+'.webp'",()=>JSON.stringify(Array.from({length:6},(_,i)=>images['p'+i+'.webp']))+'[i]')+'</script>')
}

function validateMeta(name,html){
 if(html.includes('assets/'))throw Error(`Unbundled asset in Meta ${name}`)
 if(/https?:\/\//i.test(html))throw Error(`External URL found in Meta ${name}`)
 if(html.includes('getUserMedia'))throw Error(`Camera call found in Meta ${name}`)
 if(!html.includes('FbPlayableAd.onCTAClick()'))throw Error(`Missing FbPlayableAd.onCTAClick() in Meta ${name}`)
}

const seedHtml=buildSeedMatch()
fs.writeFileSync('nsl_playable.html',seedHtml)
writeZip('nsl_playable.zip','index.html',seedHtml)

const tractorHtml=buildTractor()
fs.writeFileSync('tractor_playable.html',tractorHtml)

// Build Meta Ads Manager Playable versions (App Promotion compatible).
fs.mkdirSync('meta',{recursive:true})

const metaSeed=seedHtml
 .replace('#visit{color:white;padding:6px}','#again{color:white;background:none;box-shadow:none;text-decoration:underline;padding:6px}')
 .replace('<script>','<script>window.__META_PLAYABLE__=true;')
 .replace(/<a id="visit"[^>]*>.*?<\/a>/,'<button hidden class="action" id="visit">Install Now ↗</button>')
 .replace("$('start').onclick=$('again').onclick=start",
  "$('start').onclick=$('again').onclick=start\n$('visit').onclick=()=>{if(typeof FbPlayableAd!=='undefined')FbPlayableAd.onCTAClick()}")

validateMeta('seed_match',metaSeed)
fs.writeFileSync(path.join('meta','seed_match_playable.html'),metaSeed)
writeZip(path.join('meta','seed_match_playable.zip'),'index.html',metaSeed)

const metaTractorScript=fs.readFileSync('tractor.js','utf8')
 .replace('assets/hazards.webp',images['hazards.webp'])
 .replace('assets/farm.webp',images['farm.webp'])
 .replace('assets/tractor.webp',images['tractor.webp'])
 .replace("'assets/p'+i+'.webp'",()=>JSON.stringify(Array.from({length:6},(_,i)=>images['p'+i+'.webp']))+'[i]')
 .replace(/function release\(\)\{[\s\S]*?\n\$\('touch'\)\.onclick=\(\)=>\{release\(\);sound\(\);start\(\)\}/,
  "function release(){}\n$('touch').onclick=()=>{sound();start()}")
 .replace(/function lockFace\([\s\S]*?\nfunction start\(\)/,'function start()')
 .replace(/\$\('touchOnly'\)\.onclick=\(\)=>\{[\s\S]*?\n\}\r?\n/,'')
 .replace("$('touchOnly').hidden=!lost",'')
 .replace("if(mode!=='paused'&&mode!=='coast'&&stream){", 'if(false){')
 + "\n$('cta').onclick=()=>{if(typeof FbPlayableAd!=='undefined')FbPlayableAd.onCTAClick()}\n"

const metaTractor=fs.readFileSync('tractor.html','utf8')
 .replace('assets/logo.webp',images['logo.webp'])
 .replace('</style>', '.secondary{background:none;box-shadow:none;text-decoration:underline;color:#113d29;padding:8px}\n#menu #touch{background:#ffcd46;box-shadow:0 3px #c89017}\n</style>')
 .replace('<button id="touchOnly" hidden>Turn off camera and use touch</button>','')
 .replace(/<button id="camera">[\s\S]*?<button id="touch">[^<]*<\/button>\s*<a href="index\.html">[^<]*<\/a>/,
  '<button id="touch">Play now →</button>')
 .replace(/<section id="end" hidden>[\s\S]*?<\/section>/,
  '<section id="end" hidden><h1 id="outcome"></h1><div id="why"></div><div id="prize"></div><button id="cta">Install Now ↗</button><button id="again" class="secondary">Ride again ↻</button></section>')
 .replace('<video id="video" playsinline muted hidden></video>','')
 .replace('<script src="rewards.js"></script>','<script>window.__META_PLAYABLE__=true;\n'+rewardsJs+'</script>')
 .replace('<script src="tractor.js"></script>','<script>'+metaTractorScript+'</script>')

validateMeta('tractor_rush',metaTractor)
fs.writeFileSync(path.join('meta','tractor_rush_playable.html'),metaTractor)
writeZip(path.join('meta','tractor_rush_playable.zip'),'index.html',metaTractor)

console.log('Built Meta playables:', fs.readdirSync('meta'))
