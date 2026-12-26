import { readFileSync, writeFileSync } from 'node:fs'
const png = (name) =>
  'data:image/png;base64,' + readFileSync('review/' + name + '.png').toString('base64')
const shots = [
  ['Steam', 'pass2/before-5_1_0_1.45', 'pass2/final-5_1_0_1.45'],
  ['Phone coast', 'pass2/before-phone-18', 'pass2/final-phone-18'],
  ['Phone steam', 'pass2/before-phone-5_1_0_1.45', 'pass2/final-phone-5_1_0_1.45'],
  ['Ascent', 'pass2/before-18', 'pass2/final-18'],
  ['Max Q', 'pass2/before-22', 'pass2/final-22'],
  ['Return', 'pass2/before-171', 'pass2/final-171'],
].map(([title, a, b]) => [title, png(a), png(b)])
writeFileSync(
  'review/Upgrades.html',
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Starbase — Render comparison</title>
<style>
body{margin:0;background:#0a111b;color:white;font-family:system-ui,sans-serif;display:flex;align-items:center;flex-direction:column}
header,nav{width:min(1100px,90vw);display:flex;align-items:center;justify-content:space-between;gap:8px}
header{margin:3vh 0 2vh}
h1{font-size:clamp(17px,2vw,24px);margin:0;letter-spacing:-.04em}
small,span{font:600 11px monospace;letter-spacing:.14em}
small{color:#ff7648}
nav{flex-wrap:wrap;justify-content:center;margin:18px 0 10px}
button{background:#192635;border:0;color:#dce3ec;border-radius:6px;padding:10px 14px;font-size:14px;cursor:pointer}
button.active{background:#ef5622;color:white}
article{position:relative;width:min(1100px,90vw,116vh);border-radius:9px;overflow:hidden;--cut:47%;background:#14202f}
article.phone{width:min(88vw,34vh)}
img{width:100%;display:block}
#after{position:absolute;top:0;clip-path:inset(0 0 0 var(--cut))}
#bar{position:absolute;left:var(--cut);top:0;height:100%;width:2px;background:white;box-shadow:0 0 9px #0009}
#bar:after{content:"↔";position:absolute;top:50%;left:1px;transform:translate(-50%,-50%);background:#fff;color:#111a23;border-radius:50%;font-size:22px;width:38px;line-height:38px;text-align:center}
input{position:absolute;inset:0;width:100%;height:100%;cursor:ew-resize;opacity:0;touch-action:none;margin:0}
span{position:absolute;top:12%;background:#0b121cdb;padding:7px 10px;border-radius:4px}
p{color:#b9c4d1;font-size:14px;text-align:center;max-width:90vw}
@media(max-width:560px){button{font-size:12px;padding:10px 8px}span{font-size:9px}small{font-size:9px}article.phone{width:min(82vw,32vh)}}
</style></head><body>
<header><h1>Render comparison</h1><small>STARBASE / FLIGHT 16</small></header>
<article><img id="before" alt="Previous release"><img id="after" alt="Final rendering">
<span style="left:4%">BEFORE</span><span style="right:4%">AFTER</span><div id="bar"></div>
<input type="range" value="47" aria-label="Before and after slider" min="0" max="100"></article><nav></nav>
<p>Drag across the image to compare releases at the same time and camera settings.</p>
<script>
const shots=${JSON.stringify(shots)},el=s=>document.querySelector(s),article=el('article'),slider=el('input');
slider.oninput=()=>article.style.setProperty('--cut',slider.value+'%')
shots.forEach(([name,a,b],i)=>{
 const button=document.createElement('button')
 button.textContent=name
 button.onclick=()=>{
  document.querySelectorAll('button').forEach(btn=>btn.classList.toggle('active',btn===button))
  el('#before').src=a;el('#after').src=b;article.classList.toggle('phone',i===1||i===2)
 }
 el('nav').append(button)
})
document.querySelectorAll('button')[innerWidth<560?1:0].click()
</script></body></html>`,
)
