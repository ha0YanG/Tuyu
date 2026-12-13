import {VectorTile} from '@mapbox/vector-tile'
import {PbfReader} from 'pbf'
import {kinds} from './providers.js'
import {paintDemo} from './demo.js'

export const themes=[
  {name:'夜幕鎏金',base:'#1b1d25',light:[66,70,82],city:[88,120,166],water:'#586464',shine:'#a2968b',road:'#ed9c44',minor:'#b98658',text:'#f5a234',blocks:'#7295c1',park:'#0d141a'},
  {name:'冰川蓝调',base:'#0e273d',light:[45,90,119],city:[49,103,142],water:'#081725',shine:'#123045',road:'#c2eaff',minor:'#76b4d6',text:'#d6f3ff',blocks:'#5486ab',park:'#173448'},
  {name:'古典羊皮',base:'#efe1c5',light:[81,70,54],city:[-44,-55,-63],water:'#95afb0',shine:'#afc7c0',road:'#9d4b29',minor:'#9a7350',text:'#743c26',blocks:'#af8b65',park:'#a1a283',paper:true},
  {name:'雾隐青山',base:'#c4d1bf',light:[65,81,69],city:[-47,-52,-38],water:'#376566',shine:'#598483',road:'#fff7dd',minor:'#fbf4dc',text:'#173934',blocks:'#628c7a',park:'#638775',paper:true},
  {name:'中华风',base:'#143937',light:[74,120,94],city:[88,90,54],water:'#28737b',shine:'#8ab9af',road:'#f2cc83',minor:'#da7350',text:'#ffe1a0',blocks:'#d86742',park:'#0a252c'}
]
export const paletteFor=view=>view.custom??themes[view.theme]
export const clamp=(value,min,max)=>Math.min(max,Math.max(min,value))
export const wrap=value=>value-Math.floor(value)
export const project=(lon,lat)=>({cx:wrap(lon/360+.5),cy:clamp(.5-Math.asinh(Math.tan(lat*Math.PI/180))/(2*Math.PI),0,1)})
export const degrees=({cx,cy})=>[wrap(cx)*360-180,Math.atan(Math.sinh(Math.PI*(1-2*cy)))*180/Math.PI]
export function format(view){
  if(view.demo)return 'FICTIONAL CITY   |   云津 · 虚构城市'
  const [lon,lat]=degrees(view)
  return `${lon<0?'W':'E'} ${Math.abs(lon).toFixed(4)}°   |   ${lat<0?'S':'N'} ${Math.abs(lat).toFixed(4)}°`
}
export function surface(width,height){
  const canvas=document.createElement('canvas'); canvas.width=width; canvas.height=height
  return canvas.getContext('2d')
}
let cache=new Map(),pending=new Map()
export function clearTiles(){cache=new Map();pending=new Map()}
function paths(bytes,testing=false){
  const tile=new VectorTile(new PbfReader(bytes)),groups={}
  if(testing&&!tile.layers.transportation?.length)throw new Error('样点缺少 transportation，请核对 OpenMapTiles 格式及覆盖范围')
  for(const key of ['landcover','landuse','building','water','waterway','transportation']){
    const layer=tile.layers[key]
    if(!layer)continue
    for(let index=0;index<layer.length;index++){
      const item=layer.feature(index),type=item.properties.class
      let group=key
      if(key==='landcover'){
        if(!['wood','grass','forest'].includes(type))continue
        group='park'
      }
      if(key==='landuse' && !['residential','commercial','industrial','retail','school','university','hospital'].includes(type))continue
      if(key==='transportation'){
        if(item.type!==2||['ferry','aerialway','pier'].includes(type))continue
        group=['motorway','trunk'].includes(type)?'highway':type==='primary'?'main':type==='secondary'||type==='tertiary'?'street':type==='rail'||type==='transit'?'rail':'alley'
      }
      if(key==='waterway' && item.type!==2)continue
      const path=groups[group]??=new Path2D(),scale=4096/item.extent
      for(const part of item.loadGeometry()){
        if(!part.length)continue
        path.moveTo(part[0].x*scale,part[0].y*scale)
        for(let vertex=1;vertex<part.length;vertex++)path.lineTo(part[vertex].x*scale,part[vertex].y*scale)
        if(item.type===3)path.closePath()
      }
    }
  }
  return groups
}
async function raster(bytes,kind,level,row){
  const image=await createImageBitmap(new Blob([bytes],{type:kind==='dem'?'image/png':'image/jpeg'}),{colorSpaceConversion:'none'})
  if(kind==='dem'&&(image.width!==256||image.height!==256)){
    image.close();throw new Error('Terrarium 需要 256 × 256 PNG')
  }
  const context=surface(256,256)
  context.drawImage(image,0,0,256,256);image.close()
  const pixels=context.getImageData(0,0,256,256).data,field=new Float32Array(65536)
  const dist=40075016.7/(2**level*256*Math.cosh(Math.PI*(1-2*(row+.5)/2**level)))
  for(let index=0;index<65536;index++){
    const offset=index*4,red=pixels[offset],green=pixels[offset+1],blue=pixels[offset+2]
    if(kind==='dem')field[index]=red*256+green+blue/256-32768
    else{
      const strength=clamp((blue*.7+green*.3-76)/137,0,1)
      const cool=clamp(1+(blue-red)*.023+(blue-green)*.026,0,1.15)
      field[index]=strength**1.65*cool
    }
  }
  const result=new Float32Array(65536)
  for(let index=0;index<65536;index++){
    const left=field[index-(index%256?1:0)],right=field[index+(index%256<255?1:0)]
    const up=field[index-(index>=256?256:0)],down=field[index+(index<65280?256:0)]
    if(kind==='sat'){
      const detail=field[index]-(left+right+up+down)/4
      result[index]=clamp(field[index]*.88+detail*.95,0,1)
    }else{
      const east=(right-left)/dist,south=(down-up)/dist
      const slope=Math.sqrt(east*east+south*south)
      const shade=((east*.79+south*.61)*1.4+.58)/Math.sqrt(1+1.96*slope*slope)-.58
      result[index]=shade*.87-Math.min(.19,Math.max(0,field[index])/1800)
    }
  }
  return result
}
export async function decodeTile(bytes,kind,level,row,testing=false){
  if(!bytes.length)throw new Error('瓦片内容为空')
  if(kind==='map'){
    if(bytes[0]===31&&bytes[1]===139){
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
      bytes=new Uint8Array(await new Response(stream).arrayBuffer())
    }
    return paths(bytes,testing)
  }
  const png=bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71
  if(!png&&(kind==='dem'||bytes[0]!==255||bytes[1]!==216))throw new Error('不是所选格式的图片')
  return raster(bytes,kind,level,row)
}
function tile(provider,kind,level,col,row){
  const key=[kind,level,col,row].join('-')
  if(cache.has(key)){
    const value=cache.get(key);cache.delete(key);cache.set(key,value);return Promise.resolve(value)
  }
  if(!pending.has(key)){
    const target=cache,queue=pending
    const task=(async()=>{
      const bytes=await provider.get(kind,level,col,row)
      const value=await decodeTile(bytes,kind,level,row)
      target.set(key,value)
      if(target.size>315)target.delete(target.keys().next().value)
      return value
    })().finally(()=>queue.delete(key))
    pending.set(key,task)
  }
  return pending.get(key)
}
export function extent(view){
  const size=9.42/4096/view.zoom
  return [size*Math.min(1,view.ratio),size*Math.min(1,1/view.ratio)]
}
function grid(view,level){
  const [width,height]=extent(view),count=2**level
  const west=(view.cx-width/2)*count,north=(view.cy-height/2)*count
  const jobs=[]
  for(let row=Math.floor(north);row<Math.ceil(north+height*count);row++){
    for(let col=Math.floor(west);col<Math.ceil(west+width*count);col++){
      jobs.push({level,col:(col%count+count)%count,row,across:col})
    }
  }
  return jobs
}
export async function load(provider,view,active,report,preview){
  if(view.demo)return {view,missing:new Set()}
  const level=clamp(12+Math.floor(Math.log2(view.zoom)+.16),3,14)
  const scene={view,land:grid(view,Math.min(level,12)),lines:grid(view,level),missing:new Set()}
  const jobs=[],counts={map:0,sat:0,dem:0},completed={map:0,sat:0,dem:0}
  for(const kind of ['map','dem','sat']){
    if(!provider.config[kinds[kind]].enabled||kind==='sat'&&!view.texture||kind==='dem'&&!view.terrain)continue
    for(const cell of kind==='map'?scene.lines:scene.land)jobs.push({kind,cell})
  }
  const total=jobs.length
  let done=0
  async function worker(){
    while(jobs.length&&active()){
      const {kind,cell}=jobs.shift()
      if(counts[kind]<4){
        try{cell[kind]=await tile(provider,kind,cell.level,cell.col,cell.row)}
        catch{
          counts[kind]++
          if(active()&&navigator.onLine&&counts[kind]<4){
            try{cell[kind]=await tile(provider,kind,cell.level,cell.col,cell.row)}catch{scene.missing.add(kind)}
          }else scene.missing.add(kind)
        }
      }
      completed[kind]++
      if(kind==='map'&&completed.map===scene.lines.length&&active()&&!scene.missing.has('map'))preview({...scene,land:[]})
      if(active())report(++done,total)
    }
  }
  await Promise.all(Array.from({length:8},worker))
  if(!active())return null
  for(const kind of scene.missing){
    if(scene.missing.has('map'))break
    for(const cell of kind==='map'?scene.lines:scene.land)delete cell[kind]
  }
  return scene
}
function colorize(cell,view,palette){
  const key=[palette.base,palette.light,palette.city,view.terrain,view.texture].join(':')
  if(cell.renderKey===key)return cell.bitmap
  const context=surface(256,256),image=context.createImageData(256,256)
  const base=palette.base.match(/\w\w/g).map(value=>parseInt(value,16))
  for(let index=0;index<65536;index++){
    const light=(cell.dem?.[index]||0)*view.terrain/100,city=(cell.sat?.[index]||0)*view.texture/82
    for(let channel=0;channel<3;channel++){
      image.data[index*4+channel]=Math.max(base[channel]*.23,base[channel]+light*palette.light[channel]+palette.city[channel]*city)
    }
    image.data[index*4+3]=255
  }
  context.putImageData(image,0,0);cell.renderKey=key;cell.bitmap=context.canvas
  return cell.bitmap
}
export function vectors(context,groups,palette,unit,roads,texture,water){
  const area=(name,color,alpha)=>{
    if(!groups[name])return
    context.fillStyle=color;context.globalAlpha=alpha;context.fill(groups[name])
  }
  const line=(name,color,width,alpha)=>{
    if(!groups[name]||alpha<=0)return
    context.strokeStyle=color;context.lineWidth=unit*width;context.globalAlpha=Math.min(1,alpha);context.stroke(groups[name])
  }
  area('park',palette.park,.29*texture);area('landuse',palette.blocks,.19*texture);area('building',palette.blocks,.69*texture)
  line('waterway',palette.water,.74,.89);area('water',water,1)
  context.lineJoin='round';context.lineCap='round'
  const weight=.58+roads*.56
  line('rail',palette.minor,.64*weight,.62*roads)
  line('alley',palette.minor,.64*weight,.91*roads)
  line('street',palette.road,.72*weight,.76*roads)
  line('main',palette.road,.94*weight,.86*roads)
  line('highway',palette.road,1.22*weight,.98*roads)
  context.globalAlpha=1
}
export function paint(context,scene,view){
  const {width,height}=context.canvas,palette=paletteFor(view),long=Math.max(width,height)
  const [span,vertical]=extent(view)
  const center=view.cx+Math.round(scene.view.cx-view.cx)
  function box(cell){
    const count=2**cell.level,side=width/span/count
    const left=(cell.across-center*count)*side+width/2,top=(cell.row-view.cy*count)*side+height/2
    return [Math.round(left),Math.round(top),Math.round(left+side)-Math.round(left),Math.round(top+side)-Math.round(top)]
  }
  context.fillStyle=palette.base;context.fillRect(0,0,width,height)
  if(view.demo)return paintDemo(context,view,palette,vectors)
  context.imageSmoothingQuality='high'
  for(const cell of scene.land){
    const rect=box(cell)
    context.drawImage(colorize(cell,view,palette),...rect)
  }
  for(const cell of scene.lines){
    if(!cell.map)continue
    const [left,top,wide,tall]=box(cell)
    context.save();context.beginPath();context.rect(left,top,wide,tall);context.clip()
    context.translate(left,top);context.scale(wide/4096,tall/4096)
    const water=context.createLinearGradient(-left*4096/wide,-top*4096/tall,(width-left)*4096/wide,(height-top)*4096/tall)
    water.addColorStop(0,palette.shine);water.addColorStop(.54,palette.water);water.addColorStop(1,palette.water)
    const unit=4096/wide*(long/1640)*clamp((Math.max(span,vertical)*2**cell.level/9.42)**-.6,.8,2.6)
    vectors(context,cell.map,palette,unit,view.roads/86,view.texture/100,water)
    context.restore()
  }
  const vignette=context.createRadialGradient(width/2,height*.45,long*.1,width/2,height*.5,long*.67)
  vignette.addColorStop(0,'#00000000');vignette.addColorStop(1,palette.paper?'#37270d12':'#03050b55')
  context.fillStyle=vignette;context.fillRect(0,0,width,height)
}
export function caption(context,view,credit){
  const {width,height}=context.canvas,palette=paletteFor(view),short=Math.min(width,height)
  const title=view.city.trim()
  if(!view.label||(!title&&!view.coords))return null
  context.save();context.textAlign='center';context.textBaseline='middle'
  const size=short*(width<height?.077:.084),lines=[]
  function line(text,font,limit,offset){
    context.font=font
    const metrics=context.measureText(text)
    lines.push({text,font,limit,offset,wide:Math.min(metrics.width,limit),
      top:offset-metrics.actualBoundingBoxAscent,bottom:offset+metrics.actualBoundingBoxDescent})
  }
  if(title){
    const font=`600 ${size}px ${view.font}`
    context.font=font
    line(title,font,Math.min(width*.87,context.measureText(title).width*.89),0)
  }
  if(view.coords)line(format(view),`500 ${size*.39}px ${view.font}`,width*.86,title?size*.97:0)
  const top=Math.min(...lines.map(row=>row.top)),bottom=Math.max(...lines.map(row=>row.bottom))
  const min=Math.ceil((size*.3-top)/height*1000),max=Math.floor((height-size*.3-bottom)/height*1000)
  let target=clamp(Math.round(view.placement*1000),min,max)
  const halfWidth=Math.max(...lines.map(row=>row.wide))/(2*width)
  if(credit&&!credit.overflow&&credit.left/credit.width<.5+halfWidth&&(credit.left+credit.wide)/credit.width>.5-halfWidth){
    const above=Math.floor(1000*(credit.top/credit.height-(bottom+size*.24)/height))
    const below=Math.ceil(1000*((credit.top+credit.tall)/credit.height+(size*.24-top)/height))
    if(target>above&&target<below){
      const options=[above,below].filter(value=>value>=min&&value<=max)
      if(options.length)target=options.sort((a,b)=>Math.abs(a-target)-Math.abs(b-target))[0]
      else credit.overflow=true
    }
  }
  const position=target/1000,middle=height*position
  const haze=context.createRadialGradient(width/2,middle,0,width/2,middle,size*5)
  haze.addColorStop(0,palette.paper?'#fff8e38a':'#0003097d');haze.addColorStop(1,palette.paper?'#fff8e300':'#00030900')
  context.fillStyle=haze;context.fillRect(0,0,width,height)
  context.shadowColor=palette.paper?'#fffaee99':'#040607';context.shadowBlur=size*.14;context.fillStyle=palette.text
  for(const row of lines){
    context.font=row.font
    context.fillText(row.text,width/2,middle+row.offset,row.limit)
  }
  context.restore()
  return {min:min/10,max:max/10,position,top:(middle+top)/height,bottom:(middle+bottom)/height,halfWidth}
}
