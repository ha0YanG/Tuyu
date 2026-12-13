import {crc32} from './png.js'
import {packPalette,readPalette} from './palettes.js'
import {paletteFor} from './map.js'

export const ratios=[['iPhone',9/19.5],['Mac',1.6],['1:1',1],['16:9',16/9],['4:3',4/3],['Watch',416/496],['Duo',2670/1878]]
export const duoScreens=[['内屏 · 展开',2670,1878],['外屏 · 折叠',1398,2034]]
export const watches=[
  ['Series 10–12 · 46 mm',416,496],['Series 10–12 · 42 mm',374,446],
  ['Ultra 3–4',422,514],['Ultra / Ultra 2',410,502],
  ['Series 7–9 · 45 mm',396,484],['Series 7–9 · 41 mm',352,430],
  ['SE / Series 4–6 · 44 mm',368,448],['SE / Series 4–6 · 40 mm',324,394],
  ['Series 1–3 · 42 mm',312,390],['Series 1–3 · 38 mm',272,340]
]
export const isWatch=view=>view.ratioId===5
export const isDuo=view=>view.ratioId===6
export function nativeSize(view){
  const model=isWatch(view)?watches[view.watch]:isDuo(view)?duoScreens[view.duo]:null
  if(!model)return null
  const [,width,height]=model
  return view.flipped?[height,width]:[width,height]
}
const byId=id=>document.getElementById(id)
function encode(view,place,font){
  const data=[view.cx,view.cy,view.zoom,place,view.ratioId,view.flipped,isDuo(view)?view.duo:view.watch,view.k,
    packPalette(view),view.roads,view.terrain,view.texture,view.label,view.coords,view.city,view.placement,font]
  const bytes=new TextEncoder().encode(JSON.stringify(data))
  const body=btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
  return (view.demo?'TYD1-':'TY1-')+body+'.'+crc32(bytes).toString(16).padStart(8,'0')
}
function decode(raw){
  const match=/^TYD?1-([a-zA-Z0-9_-]{1,4000})\.([a-f0-9]{8})$/.exec(raw.replace(/\s/g,''))
  if(!match)throw new Error('格式错误')
  const bytes=Uint8Array.from(atob(match[1].replaceAll('-','+').replaceAll('_','/')),char=>char.charCodeAt(0))
  if(crc32(bytes)!==parseInt(match[2],16))throw new Error('校验失败')
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
  if(!Array.isArray(data)||data.length!==17)throw new Error('格式错误')
  const [cx,cy,zoom,place,ratioId,flipped,variant,k,colors,roads,terrain,texture,label,coords,city,placement,font]=data
  const duo=isDuo({ratioId}),variants=duo?duoScreens:watches
  const number=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max
  const integer=(value,min,max)=>Number.isInteger(value)&&number(value,min,max)
  const text=(value,limit)=>typeof value==='string'&&value.length<=limit&&!/[\x00-\x1f]/.test(value)
  if(!number(cx,0,1)||!number(cy,0,1)||!number(zoom,1/400,128)||!text(place,256)||
    !integer(ratioId,0,ratios.length-1)||!integer(variant,0,variants.length-1)||!integer(k,duo||isWatch({ratioId})?0:1,4)||
    (flipped&&(ratioId===5||ratioId===2))||![flipped,label,coords].every(flag=>typeof flag==='boolean')||
    ![roads,terrain,texture].every(value=>integer(value,0,100))||!text(city,100)||!number(placement,0,1)||
    !Array.isArray(font)||font.length!==2||!['preset','local','file'].includes(font[0])||!text(font[1],256))throw new Error('无效设置')
  return {demo:match[0].startsWith('TYD1-'),cx,cy,zoom,name:place,ratioId,flipped,watch:duo?0:variant,duo:duo?variant:0,k,...readPalette(colors),roads,terrain,texture,label,coords,city,placement,font}
}

export function setupSharing(current,apply){
  const dialog=byId('shareDialog'),out=byId('shareOut'),input=byId('shareIn'),copy=byId('copyCode')
  const error=byId('shareError'),submit=byId('applyCode')
  const copyLabel=copy.lastChild
  byId('share').onclick=()=>{
    const {view,place,font}=current()
    out.value=encode(view,place,font)
    const device=isWatch(view)?'Watch '+watches[view.watch][0]:isDuo(view)?'iPhone Duo '+duoScreens[view.duo][0]:byId('ratios').children[view.ratioId].textContent
    byId('summary').textContent=[place,device,
      paletteFor(view).name||'自定义',byId('pixels').textContent].join(' · ')
    input.value='';error.hidden=true;submit.disabled=true;copyLabel.textContent='复制特征码'
    dialog.showModal()
  }
  byId('closeShare').onclick=()=>dialog.close()
  out.onclick=()=>out.select()
  copy.onclick=async()=>{
    out.select()
    try{
      await navigator.clipboard.writeText(out.value)
      copyLabel.textContent='已复制'
    }catch{
      out.focus();out.select()
      copyLabel.textContent=document.execCommand?.('copy')?'已复制':'已选中，请手动复制'
    }
  }
  input.oninput=()=>{error.hidden=true;submit.disabled=!input.value.trim()}
  submit.onclick=()=>{
    let settings
    try{settings=decode(input.value)}catch{
      error.textContent='特征码不完整、已损坏或版本不支持。请重新复制，当前设置未改变。'
      error.hidden=false;return
    }
    dialog.close();apply(settings)
  }
}
