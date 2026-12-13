import {themes,paletteFor,clamp,wrap,project,degrees,format,surface,clearTiles,extent,load,paint,caption,vectors} from './map.js'
import {setupServices} from './settings.js'
import {credits,preset,eox2016} from './providers.js'
import {thumbnailDemo} from './demo.js'
import {withCredits} from './png.js'
import {setupCreditLayout,layoutCredits,paintCredits} from './attribution.js'
import {defaultFont,setupFonts} from './fonts.js'
import {setupPalettes} from './palettes.js'
import {setupSharing,isWatch,isDuo,ratios,watches,duoScreens,nativeSize} from './sharing.js'

const byId=id=>document.getElementById(id)
const icons={
  layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  share:'M12 15V2m-5 5 5-5 5 5M7 10H4v11h16V10h-3',copy:'M9 8h11v13H9zM15 5V3H4v13h2',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4.5 2.6Q12 12.5 12 14M12 17h.01',
  reset:'M3 4v6h6M3 10a9 9 0 1 1 1 7',save:'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
  search:'M17.5 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',locate:'M3 10 21 3l-7 18-3-8z',
  minus:'M5 12h14',plus:'M5 12h14M12 5v14',fit:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  expand:'M14 4h6v6m0-6-6 6M4 14v6h6m-6 0 6-6',close:'M6 6l12 12M18 6 6 18',
  cross:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 2v5m0 10v5M2 12h5m10 0h5',info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10h.01',
  rotate:'M4 10V6q0-2 2-2h12l-3-3m3 3-3 3M20 14v4q0 2-2 2H6l3 3m-3-3 3-3',
  type:'M5 7V4h14v3M12 4v16m-4 0h8',pin:'M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  roads:'M3 21 8 3m8 0 5 18M12 3v3m0 5v3m0 5v2',terrain:'M2 20 10 4l8 16H2M14 11l3-5 6 14h-5M7 11l3 2 3-2',
  texture:'M3 21V9h6m0 12V3h9v18M18 12h3v9H3m9-14h3m-3 4h3m-3 4h3',check:'M4 12l5 5L20 6'
}
function icon(name,size=18){return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name==='check'?3:1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`}
document.querySelectorAll('[data-icon]').forEach(node=>node.insertAdjacentHTML('afterbegin',icon(node.dataset.icon,['position','rotate','sources'].includes(node.id)?15:18)))
const origin={...project(120.5827,30.079),name:'绍兴',city:'SHAOXING'}
const fictional={cx:.5,cy:.5,name:'云津',city:'YUNJIN'}
const defaults={...origin,zoom:1,ratio:ratios[0][1],ratioId:0,flipped:false,watch:0,duo:0,theme:0,custom:null,roads:84,terrain:86,texture:85,label:true,coords:true,placement:.77,font:defaultFont,k:4}
let view={...defaults},home=origin,scene,version=0,loading=true,refreshTimer,toastTimer,renderFrame,exporting=false
const screen=byId('screen'),display=screen.getContext('2d'),stage=byId('stage'),board=byId('board'),paper=byId('paper'),status=byId('status'),save=byId('save')
const search=byId('search'),results=byId('results'),dialog=document.querySelector('dialog')
const controls=[['roads','道路亮度'],['terrain','地形阴影'],['texture','城市纹理']]
const vertical=byId('vertical'),placement=byId('placement')
let captionBox,dragLabel,fontBusy=false
let creditBox=null
const creditLayout=setupCreditLayout(draw)
const fonts=setupFonts(font=>{view.font=font;draw()},toast,busy=>{fontBusy=busy;byId('share').disabled=busy;lock()})
function toast(message){
  clearTimeout(toastTimer);byId('toast').textContent=message;byId('toast').hidden=false
  toastTimer=setTimeout(()=>byId('toast').hidden=true,2800)
}
function choice(group,html,action){
  const button=document.createElement('button');button.innerHTML=html;button.onclick=action;byId(group).append(button)
  return button
}
function selected(group,index){Array.from(byId(group).children).forEach((button,position)=>button.setAttribute('aria-pressed',position===index))}
function dimensions(long,ratio=view.ratio){return ratio>=1?[long,Math.round(long/ratio)]:[Math.round(long*ratio),long]}
function exportSize(settings){
  return settings.k===0?nativeSize(settings):dimensions(settings.k*1024,settings.ratio)
}
function updateSize(){
  selected('sizes',view.k===0?4:view.k-1)
  byId('pixels').textContent=exportSize(view).join(' × ')+' px'
  draw()
}
function aspect(){
  const watch=isWatch(view),native=nativeSize(view)
  view.ratio=native?native[0]/native[1]:view.flipped?1/ratios[view.ratioId][1]:ratios[view.ratioId][1]
  byId('rotate').disabled=watch||view.ratio===1
  byId('watchRow').hidden=!watch;byId('watch').value=String(view.watch)
  byId('duoRow').hidden=!isDuo(view);byId('duo').value=String(view.duo)
  byId('nativeSize').hidden=!native;byId('sizes').classList.toggle('nativeSizes',!!native)
  selected('ratios',view.ratioId)
  Array.from(byId('ratios').children).forEach((button,index)=>{
    const [name,ratio]=ratios[index],flip=view.flipped&&index===view.ratioId
    const [wide,tall]=dimensions(22,flip?1/ratio:ratio)
    const label=flip&&index>=2?name.split(':').reverse().join(':'):name
    const symbol=index===0?`<path d="M10.5 ${10+tall/2}h3"/>`:index===1&&!flip?'<path d="M10 19v3h4v-3m-7 3h10"/>':''
    button.innerHTML=`<svg viewBox="0 0 24 24" width="23" height="23" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"><rect x="${12-wide/2}" y="${12-tall/2}" width="${wide}" height="${tall}" rx="2"/>${symbol}</svg>${label}`
    if(index===5){
      button.title='Apple Watch';button.setAttribute('aria-label','Apple Watch')
      button.innerHTML='<svg viewBox="0 0 24 24" width="23" height="23" stroke="currentColor" stroke-width="1.5" fill="none" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="4"/><path d="M8 5l1-4h6l1 4m0 14-1 4H9l-1-4m5-9v3"/></svg>Watch'
    }
    if(index===6){
      button.title='iPhone Duo';button.setAttribute('aria-label','iPhone Duo')
      button.innerHTML='<svg viewBox="0 0 24 24" width="23" height="23" stroke="currentColor" stroke-width="1.5" fill="none" aria-hidden="true"><rect x="1.5" y="4.5" width="21" height="15" rx="3"/><path d="M12 5v14" stroke-dasharray="2 1.5"/></svg>Duo'
    }
  })
  normalize();updateSize();resize();refresh(0)
}
ratios.forEach((entry,index)=>choice('ratios','',()=>{
  view.ratioId=index;view.flipped=false;view.k=nativeSize(view)?0:view.k||4;aspect()
}))
duoScreens.forEach(([model,width,height],index)=>byId('duo').add(new Option(`${model} · ${width}×${height}`,String(index))))
byId('duo').onchange=()=>{view.duo=+byId('duo').value;view.flipped=false;aspect()}
watches.forEach(([model,width,height],index)=>byId('watch').add(new Option(`${model} · ${width}×${height}`,String(index))))
byId('watch').onchange=()=>{view.watch=+byId('watch').value;view.k=0;aspect()}
byId('rotate').onclick=()=>{view.flipped=!view.flipped;aspect()}
for(const size of [1,2,3,4])choice('sizes',size+'K',()=>{view.k=size;updateSize()})
choice('sizes','原生',()=>{view.k=0;updateSize()}).id='nativeSize'
let thumbMap
function thumbnail(button,theme){
  if(!thumbMap)return
  const context=button.querySelector('canvas').getContext('2d')
  context.setTransform(1,0,0,1,0,0)
  context.fillStyle=theme.base;context.fillRect(0,0,420,224);context.translate(-15,-69);context.scale(.114,.114)
  vectors(context,thumbMap,theme,14,1,.64,theme.water)
}
const palettes=setupPalettes(()=>view,toast,()=>{
  selected('themes',view.custom?themes.length:view.theme)
  const button=byId('customTheme')
  button.classList.toggle('editing',!!view.custom)
  if(view.custom)thumbnail(button,view.custom)
  draw()
})
const cards=[...themes,{name:'自定义'}].map((theme,index)=>choice('themes',`<canvas width="420" height="224"></canvas>${theme.name}<b>${icon('check',13)}</b>`,()=>palettes.choose(index)))
cards[themes.length].id='customTheme'
thumbMap=thumbnailDemo()
themes.forEach((theme,index)=>thumbnail(cards[index],theme))
function slider(key){
  byId(key).value=view[key];byId(key).style.setProperty('--val',view[key]+'%');byId(key+'Val').textContent=view[key]+'%'
}
for(const [key,name] of controls){
  const label=document.createElement('label')
  label.innerHTML=`<i>${icon(key,17)}</i><span>${name}</span><input type="range" min="0" max="100" id="${key}" aria-label="${name}"><output id="${key}Val"></output>`
  byId('controls').append(label)
  byId(key).oninput=event=>{
    const previous=view[key];view[key]=+event.target.value;slider(key);draw()
    if(key!=='roads'&&(!previous||!view[key]))refresh(180)
  }
}
byId('label').onchange=()=>{view.label=byId('label').checked;byId('typography').hidden=!view.label;draw()}
byId('coords').onchange=()=>{view.coords=byId('coords').checked;draw()}
function positionLabel(value){
  view.placement=clamp(Math.round(value*1000)/1000,0,1)
  draw()
}
placement.onchange=()=>positionLabel(+placement.value)
vertical.oninput=()=>positionLabel(+vertical.value/100)
function updatePlacement(){
  vertical.disabled=!captionBox
  vertical.min=captionBox?.min??0;vertical.max=captionBox?.max??100
  const actual=captionBox?.position??view.placement
  vertical.value=(actual*100).toFixed(1)
  vertical.style.setProperty('--val',100*(vertical.value-vertical.min)/(vertical.max-vertical.min)+'%')
  byId('verticalVal').textContent=+vertical.value+'%'
  placement.value=[.77,.5,.21].includes(actual)?String(actual):''
}
byId('city').oninput=()=>{view.city=byId('city').value;draw()}
function resize(){
  const mobile=matchMedia('(max-width:760px)').matches,full=document.body.classList.contains('full')
  const wide=stage.clientWidth,tall=stage.clientHeight
  if(!wide||!tall)return
  const margin=mobile?14:Math.min(54,wide*.05),bottom=mobile?(view.demo?58:87):88
  let top=mobile?62:30
  if(!mobile&&(wide-(tall-top-bottom)*view.ratio)/2<300)top=90
  board.style.inset=full?'10px':`${top}px ${margin}px ${bottom}px`
  const width=Math.min(board.clientWidth,board.clientHeight*view.ratio)
  paper.style.width=width+'px';paper.style.height=width/view.ratio+'px'
  const long=clamp(Math.round(Math.max(width,width/view.ratio)*Math.max(2,devicePixelRatio)),960,2304)
  const [pixelWidth,pixelHeight]=dimensions(long)
  if(screen.width!==pixelWidth||screen.height!==pixelHeight){screen.width=pixelWidth;screen.height=pixelHeight;draw()}
}
new ResizeObserver(resize).observe(stage)
function compose(context,source,settings,config,position){
  paint(context,source,settings)
  const box=layoutCredits(context,credits(config,settings,source.missing,true),exportSize(settings),position)
  const title=caption(context,settings,box)
  paintCredits(context,box,paletteFor(settings).paper)
  return {box,title}
}
function draw(){
  if(renderFrame)return
  renderFrame=requestAnimationFrame(()=>{
    renderFrame=0
    byId('scale').textContent=+(view.zoom*100).toFixed(view.zoom<.1?1:0)+'%'
    byId('position').querySelector('span').textContent=format(view).replace('   |   ','  ')
    if(!scene)return
    const rendered=compose(display,scene,view,provider.config,creditLayout.position)
    creditBox=rendered.box
    captionBox=rendered.title
    updatePlacement()
    byId('creditLayout').hidden=!creditBox
    byId('creditHint').classList.toggle('problem',!!creditBox?.overflow)
    if(creditBox)byId('creditHint').textContent=creditBox.overflow?'署名空间不足，请移动署名、调小字号或增大导出尺寸。':'可直接拖动署名。导出字号 '+creditBox.size+' px。'
    lock()
  })
}
function lock(){save.disabled=fontBusy||exporting||loading||!scene||scene.missing.has('map')||!!creditBox?.overflow}
function announce(text,retry=false){
  status.textContent=text;status.hidden=!text
  if(retry){
    const button=document.createElement('button');button.textContent='重试';button.onclick=()=>refresh(0);status.append(button)
  }
}
function refresh(delay=160){
  const ticket=++version;clearTimeout(refreshTimer);loading=true;lock();draw()
  const active=()=>ticket===version
  announce('')
  refreshTimer=setTimeout(async()=>{
    const wait=setTimeout(()=>{if(active())announce('正在加载地图…')},230)
    const start=performance.now()
    try{
      const next=await load(provider,{...view},active,(done,total)=>{if(performance.now()-start>250)announce(`正在加载地图  ${Math.round(100*done/total)}%`)},partial=>{
        if(performance.now()-start>250){scene=partial;draw()}
      })
      if(!next)return
      scene=next;loading=false;lock();draw();updateSources()
      if(scene.missing.has('map'))announce('路网加载失败，请检查地图服务或切回虚构演示',true)
      else if(scene.missing.size)announce([...scene.missing].map(key=>key==='sat'?'城市纹理':'地形').join('、')+'未加载，导出将不含该图层',true)
      else announce('')
    }catch(error){if(active())announce('加载失败，请使用新版浏览器并检查网络',true);console.error(error)}
    finally{clearTimeout(wait)}
  },delay)
}
function normalize(){
  if(view.demo){
    view.zoom=clamp(view.zoom,.65,8)
    const limit=extent(view).reduce((largest,side)=>Math.max(largest,side),0)*view.zoom*.44
    view.cx=clamp(view.cx,.5-limit,.5+limit);view.cy=clamp(view.cy,.5-limit,.5+limit)
    return
  }
  const border=extent(view)[1]/2
  view.cx=wrap(view.cx);view.cy=clamp(view.cy,border,1-border)
}
function move(deltaX,deltaY){
  const [width,height]=extent(view),rect=screen.getBoundingClientRect()
  view.cx-=deltaX/rect.width*width;view.cy-=deltaY/rect.height*height;normalize();refresh()
}
function zoom(factor,anchorX=.5,anchorY=.5){
  const before=extent(view)
  view.zoom=clamp(view.zoom*factor,1/400,128)
  const after=extent(view)
  view.cx+=(anchorX-.5)*(before[0]-after[0]);view.cy+=(anchorY-.5)*(before[1]-after[1]);normalize();refresh(220)
}
byId('more').onclick=()=>zoom(1.25);byId('less').onclick=()=>zoom(.8);byId('scale').onclick=()=>zoom(1/view.zoom)
byId('recenter').onclick=()=>{view.cx=home.cx;view.cy=home.cy;view.zoom=1;normalize();refresh(0)}
screen.addEventListener('wheel',event=>{
  event.preventDefault()
  const rect=screen.getBoundingClientRect(),speed=event.deltaMode===1?.055:event.ctrlKey?.009:.002
  zoom(Math.exp(clamp(-event.deltaY*speed,-.5,.5)),(event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height)
},{passive:false})
const pointers=new Map()
function overLabel(event){
  if(!captionBox||!view.label)return false
  const rect=screen.getBoundingClientRect(),margin=event.pointerType==='touch'?10:5
  const offset=event.clientY-rect.top
  return Math.abs(event.clientX-rect.left-rect.width/2)<=captionBox.halfWidth*rect.width+margin&&
    offset>=captionBox.top*rect.height-margin&&offset<=captionBox.bottom*rect.height+margin
}
function gesture(){
  const [first,second=first]=pointers.values()
  return {midX:(first.clientX+second.clientX)/2,midY:(first.clientY+second.clientY)/2,distance:Math.hypot(first.clientX-second.clientX,first.clientY-second.clientY)}
}
screen.onpointerdown=event=>{
  if(event.button!==0)return
  screen.setPointerCapture(event.pointerId);pointers.set(event.pointerId,event)
  if(pointers.size===1&&creditLayout.start(event,creditBox)){screen.classList.add('drag');return}
  if(pointers.size>1)creditLayout.end()
  dragLabel=pointers.size===1&&overLabel(event)?{start:event.clientY,position:captionBox.position}:null
  screen.classList.toggle('labelMove',!!dragLabel)
  screen.classList.toggle('drag',!dragLabel)
}
screen.onpointermove=event=>{
  if(!pointers.size)screen.classList.toggle('labelMove',overLabel(event))
  if(!pointers.has(event.pointerId))return
  const before=gesture();pointers.set(event.pointerId,event);const after=gesture()
  if(creditLayout.move(event))return
  if(dragLabel){
    positionLabel(dragLabel.position+(event.clientY-dragLabel.start)/screen.getBoundingClientRect().height)
    return
  }
  move(after.midX-before.midX,after.midY-before.midY)
  if(before.distance>2&&after.distance>2){
    const rect=screen.getBoundingClientRect()
    zoom(after.distance/before.distance,(after.midX-rect.left)/rect.width,(after.midY-rect.top)/rect.height)
  }
}
screen.onlostpointercapture=event=>{
  creditLayout.end()
  pointers.delete(event.pointerId);dragLabel=null
  if(!pointers.size)screen.classList.remove('drag','labelMove')
}
screen.onkeydown=event=>{
  const shift={ArrowUp:[0,32],ArrowDown:[0,-32],ArrowRight:[-32,0],ArrowLeft:[32,0]}[event.key]
  if(shift){event.preventDefault();move(...shift)}
  if(['+','='].includes(event.key))zoom(1.25)
  if(event.key==='-')zoom(.8)
}
function full(on){document.body.classList.toggle('full',on);byId('exit').hidden=!on;requestAnimationFrame(resize)}
byId('preview').onclick=()=>full(true);byId('exit').onclick=()=>full(false)
document.addEventListener('keydown',event=>{if(event.key==='Escape'){results.hidden=true;if(!dialog.open)full(false)}})
byId('position').onclick=async()=>{
  if(view.demo)return byId('services').click()
  const pair=degrees(view).map(value=>value.toFixed(6)).join(', ')
  try{await navigator.clipboard.writeText(pair);toast('已复制中心坐标')}catch{prompt('中心坐标（经度，纬度）',pair)}
}
function jump(place){
  home=place;view.cx=place.cx;view.cy=place.cy;view.city=place.city;view.zoom=1
  byId('city').value=place.city;search.value=place.name;results.hidden=true;search.blur();normalize();refresh(0)
}
let cities=[],focusIndex=0
const popular=[origin,...[['杭州','Hangzhou',120.1551,30.2741],['上海','Shanghai',121.49,31.234],['北京','Beijing',116.39,39.91],['深圳','Shenzhen',114.059,22.545],['东京','Tokyo',139.76,35.68],['纽约','New York',-73.97,40.75],['伦敦','London',-.12,51.51]].map(([name,title,lon,lat])=>({name,city:title.toUpperCase(),...project(lon,lat)}))]
const regions=new Intl.DisplayNames(['zh-CN'],{type:'region'})
const services=setupServices(applyServices,toast)
let provider=services.provider
services.cities.then(list=>{cities=list;updateSources();if(!results.hidden)listPlaces()})
function availableLayers(){
  return {
    terrain:view.demo||provider.config.terrain.enabled,
    texture:true
  }
}
function updateSources(){
  const config=provider.config,line=byId('sourceLine')
  line.hidden=view.demo
  line.replaceChildren()
  const missing=scene?.missing??new Set()
  const notices=credits(config,view,missing)
  byId('currentSources').textContent=view.demo?'云津由程序生成，与真实地区无关。':notices.join(' · ')+(cities.length?' · 城市索引改编自 GeoNames https://www.geonames.org/ (CC BY 4.0 https://creativecommons.org/licenses/by/4.0/)':'')
  byId('publication').hidden=view.demo
  byId('copySources').textContent='复制当前署名'
  if(view.demo)return
  function link(text,url){
    const anchor=document.createElement('a')
    anchor.href=url;anchor.target='_blank';anchor.rel='noreferrer';anchor.textContent=text
    line.append(anchor)
  }
  if(config.vector.url===preset.vector.url){
    link('OpenFreeMap','https://openfreemap.org/');link('© OpenMapTiles','https://openmaptiles.org/');link('© OpenStreetMap contributors','https://www.openstreetmap.org/copyright')
  }else line.append(config.vector.attribution)
  if(view.terrain&&config.terrain.enabled&&!missing.has('dem')){
    if(config.terrain.url===preset.terrain.url)link('Mapzen · USGS / NOAA','https://github.com/tilezen/joerd/blob/master/docs/attribution.md')
    else line.append(' · '+config.terrain.attribution)
  }
  if(view.texture&&config.satellite.enabled&&!missing.has('sat')){
    if(config.satellite.url===eox2016.url)link('EOxCloudless 2016','https://cloudless.eox.at')
    else line.append(' · '+config.satellite.attribution)
  }
  if(cities.length)link('GeoNames','https://www.geonames.org/')
  line.title=byId('currentSources').textContent
}
function syncMode(){
  byId('searchForm').hidden=view.demo
  byId('demoSwitch').hidden=!view.demo
  byId('position').title=view.demo?'配置地图服务':'复制中心坐标'
  byId('coords').parentElement.lastChild.textContent=view.demo?'显示虚构标识':'显示经纬度'
  stage.classList.toggle('realMap',!view.demo)
  for(const [key,enabled] of Object.entries(availableLayers())){
    byId(key).disabled=!enabled
    if(!enabled){view[key]=0;byId(key).parentNode.title='请先在地图服务中启用该图层'}
    else byId(key).parentNode.title=''
  }
  updateSources()
}
function applyServices(next,list){
  const wasDemo=view.demo,previous=provider.config
  provider.abort();provider=next;clearTiles();cities=list;scene=null
  display.clearRect(0,0,screen.width,screen.height)
  const demo=provider.config.mode==='demo'
  if(wasDemo!==demo){
    const place=demo?fictional:origin
    if(view.city===home.city||view.city===origin.city||view.city===fictional.city)byId('city').value=view.city=place.city
    home=place;view.cx=place.cx;view.cy=place.cy;view.zoom=1;search.value=place.name
  }
  view.demo=demo
  if(!previous.terrain.enabled)view.terrain=defaults.terrain
  syncMode();controls.forEach(([key])=>slider(key));normalize();resize();refresh(0)
}
function listPlaces(all=false){
  focusIndex=0;results.replaceChildren();results.hidden=false
  const text=all?'':search.value.trim().toLowerCase().replace(/市$/,''),term=text.replaceAll(' ','')
  const pair=text.split(/[,，\s]+/).map(Number)
  let choices=[]
  if(pair.length===2&&pair.every(Number.isFinite)&&Math.abs(pair[0])<=180&&Math.abs(pair[1])<=85.0511&&!/^[,，]|[,，]$/.test(text)){
    choices=[{name:pair.join(', '),city:'',...project(...pair)}]
  }else if(!term)choices=popular
  else{
    choices=popular.filter(place=>place.name.includes(term)||place.city.toLowerCase().replaceAll(' ','').includes(term))
    const exact=[],partial=[]
    for(const place of cities){
      if(!place.index.includes(term))continue
      if(place.index.split('|').includes(term))exact.push(place)
      else if(partial.length<14)partial.push(place)
    }
    for(const item of [...exact,...partial]){
      if(choices.length>=8)break
      const coords=project(item.lon,item.lat)
      if(choices.some(place=>Math.abs(place.cx-coords.cx)<.0005&&Math.abs(place.cy-coords.cy)<.0005))continue
      choices.push({...item,...coords,name:item.index.split('|').find(alias=>alias.includes(term)&&/[\u3400-\u9fff]/.test(alias))||item.name})
    }
  }
  if(!choices.length)results.innerHTML='<p>未找到城市。也可输入经度和纬度，如 120.58, 30.05。</p>'
  for(const place of choices){
    const button=choice('results',icon('pin',15)+'<span></span><small></small>',()=>jump(place))
    button.querySelector('span').textContent=place.name
    button.querySelector('small').textContent=place.region?regions.of(place.region):place.city||'坐标'
    button.title=place.city+' · '+degrees(place).map(value=>value.toFixed(3)).join(', ')
  }
  results.querySelector('button')?.classList.add('active')
}
search.onfocus=()=>{search.select();listPlaces(true)};search.oninput=()=>listPlaces()
search.onkeydown=event=>{
  if(event.isComposing||!['ArrowDown','ArrowUp'].includes(event.key))return
  event.preventDefault();const nodes=results.querySelectorAll('button');if(!nodes.length)return
  nodes[focusIndex].classList.remove('active');focusIndex=(focusIndex+(event.key==='ArrowDown'?1:-1)+nodes.length)%nodes.length
  nodes[focusIndex].classList.add('active');nodes[focusIndex].scrollIntoView({block:'nearest'})
}
byId('searchForm').onsubmit=event=>{event.preventDefault();if(results.hidden)listPlaces();results.querySelector('button.active')?.click()}
document.addEventListener('pointerdown',event=>{if(!byId('searchBox').contains(event.target)){results.hidden=true;search.value=home.name}})
byId('locate').onclick=()=>{
  results.hidden=true
  if(!navigator.geolocation)return toast('此浏览器不支持定位，请搜索城市')
  const selectedProvider=provider
  navigator.geolocation.getCurrentPosition(point=>{if(provider===selectedProvider&&!view.demo)jump({name:'我的位置',city:'',...project(point.coords.longitude,point.coords.latitude)})},()=>toast('无法定位，请检查浏览器权限或搜索城市'),{timeout:9000})
}
function help(credits){
  byId('dialogName').textContent=credits?'地图数据与许可':'使用帮助';byId('credits').hidden=!credits;byId('guide').hidden=credits
  dialog.querySelectorAll('a').forEach(link=>{link.target='_blank';link.rel='noopener noreferrer'})
  dialog.showModal();dialog.scrollTop=0
}
byId('help').onclick=()=>help(false);byId('sources').onclick=()=>help(true);byId('dismiss').onclick=()=>dialog.close()
byId('copySources').onclick=async()=>{
  const value=byId('currentSources').textContent
  try{
    await navigator.clipboard.writeText(value)
    byId('copySources').textContent='已复制署名'
  }catch{prompt('复制当前署名',value)}
}
dialog.onclick=event=>{
  const rect=dialog.getBoundingClientRect()
  if(event.target===dialog&&(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom))dialog.close()
}
save.onclick=async()=>{
  if(save.disabled)return
  const snapshot={...view},source=scene,sourceConfig=provider.config,position=creditLayout.position
  exporting=true;lock();save.querySelector('span').textContent='正在导出…'
  try{
    await new Promise(resolve=>setTimeout(resolve,32))
    const output=surface(...exportSize(snapshot))
    const {box}=compose(output,source,snapshot,sourceConfig,position)
    if(box?.overflow)return toast('署名空间不足，请移动署名、调小字号或增大导出尺寸')
    const blob=await new Promise(resolve=>output.canvas.toBlob(resolve,'image/png'))
    if(!blob)throw new Error('PNG')
    const link=document.createElement('a'),url=URL.createObjectURL(withCredits(blob,credits(sourceConfig,snapshot,source.missing)))
    const name=(snapshot.label&&snapshot.city.trim()||'地图').replace(/[\\/:*?"<>|]/g,'-')
    const scheme=(paletteFor(snapshot).name||'自定义').replace(/[\\/:*?"<>|]/g,'-')
    link.href=url;link.download=`${name}-${scheme}-${output.canvas.width}x${output.canvas.height}.png`
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
    toast(snapshot.k?`${snapshot.k}K PNG 已生成`:(isDuo(snapshot)?'iPhone Duo':'Apple Watch')+' 原生尺寸 PNG 已生成')
  }catch{toast('导出失败，请降低分辨率后重试')}
  finally{exporting=false;lock();save.querySelector('span').textContent='导出壁纸'}
}
function restore(settings,font){
  view={...defaults,...settings,demo:provider.config.mode==='demo'};home={cx:view.cx,cy:view.cy,name:view.name,city:view.city}
  syncMode()
  search.value=home.name;results.hidden=true
  palettes.sync();controls.forEach(([key])=>slider(key))
  byId('label').checked=view.label;byId('coords').checked=view.coords;byId('typography').hidden=!view.label
  byId('city').value=view.city
  const matched=fonts.restore(font)
  aspect()
  return matched
}
setupSharing(()=>({view,place:home.name,font:fonts.describe()}),settings=>{
  if(settings.demo!==view.demo)return toast(settings.demo?'请先切换到虚构演示，再应用此码':'请先配置在线地图，再应用真实取景码')
  const {font,...state}=settings
  const matched=restore(state,font)
  if(matched)toast('已应用分享设置')
  else if(font[0]==='local')toast('已应用，若本机缺少「'+font[1]+'」将使用默认字体')
  else toast('已应用，暂用默认字体。请导入「'+font[1]+'」')
})
function reset(){restore(provider.config.mode==='demo'?fictional:origin,['preset','默认字体'])}
byId('reset').onclick=reset
reset()
