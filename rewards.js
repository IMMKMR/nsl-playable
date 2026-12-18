const benefits=[
 ['NPH-X4','Bold paddy grains'],
 ['Kranthi','Strong maize husks'],
 ['Asha','Big cotton bolls for easy picking'],
 ['Varsha','F1 hybrid chilli'],
 ['Mithili','Firm red tomatoes, 85–90 g'],
 ['Ashish','Compact, round cabbage heads']
]
const player=document.getElementById('player')
const playerSlot=player.parentElement
function resetPlayer(){
 player.oninput=null
 playerSlot.append(player)
}
function rewards(host,game,score,summary,ids){
 const name=player.value.trim().replace(/\s+/g,' ')
 if(host.previousElementSibling!==player)host.before(player)
 player.oninput=()=>rewards(host,game,score,summary,ids)
 const card=document.createElement('canvas')
 card.width=900
 card.height=380+Math.max(1,ids.length)*86+(name?68:0)
 card.style='width:min(100%,410px);display:block;margin:auto;border-radius:18px'
 const ctx=card.getContext('2d')
 ctx.fillStyle='#11462e'
 ctx.fillRect(0,0,900,card.height)
 function label(value,x,y,size,color='white'){
 ctx.fillStyle=color
 ctx.font='bold '+size+'px system-ui'
 ctx.fillText(value,x,y,810)
 }
 label('NUZIVEEDU SEEDS   /   '+game.toUpperCase(),44,65,33,'#ffe28a')
 if(name){
 label(name,44,134,52)
 ctx.translate(0,68)
 }
 label(score+' pts',40,172,94)
 label(summary,44,232,37)
 label('SEED BENEFITS  •  '+ids.length+' / 6',44,307,30,'#ffe28a')
 if(!ids.length)label('Play again to unlock seed benefits!',44,396,36)
 ids.forEach((id,i)=>{
 const y=342+i*86
 ctx.fillStyle=i%2?'#f3f2de':'#fffbee'
 ctx.fillRect(32,y,836,86)
 const pack=document.querySelector('img[data-pack="'+id+'"]')
 if(pack?.naturalWidth)ctx.drawImage(pack,47,y+5,59,76)
 label(benefits[id][0],125,y+55,36,'#124832')
 label(benefits[id][1],320,y+55,32,'#124832')
 })
 card.setAttribute('aria-label',[game,name,score+' points',summary,...ids.map(i=>benefits[i].join(' '))].filter(Boolean).join(', '))
 const share=document.createElement('button')
 share.textContent='Share scorecard ↗'
 share.style='margin:12px auto;background:#ffce46;color:#123e2c;padding:12px 24px;border-radius:28px;font:bold 17px system-ui;border:0;cursor:pointer'
 const save=document.createElement('a')
 save.textContent='Save PNG'
 save.style='margin-left:14px;text-decoration:underline;font:bold 14px system-ui'
 save.download=game.replace(' ','-')+'.png'
 save.href=card.toDataURL()
 const file=new File([Uint8Array.from(atob(save.href.split(',')[1]),c=>c.charCodeAt(0))],save.download,{type:'image/png'})
 share.onclick=async()=>{
 try{
 if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:game})
 else if(navigator.share)await navigator.share({text:card.getAttribute('aria-label'),title:game})
 else save.click()
 }catch(e){if(e.name!=='AbortError')save.click()}
 }
 if(window.__META_PLAYABLE__)host.replaceChildren(card)
 else host.replaceChildren(card,share,save)
}
