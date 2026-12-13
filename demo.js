const span=9.42/4096
let seed=82571
function random(){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  return seed/4294967296
}
const roads={},bridges={},fields={}
function path(group,key){return group[key]??=new Path2D()}
function channel(position){
  return 115*Math.sin(position/260)-position*.28+37*Math.cos(position/96)
}
function district(cx,cy,angle,cols,rows,pitch){
  const local={},transform=new DOMMatrix().translate(cx,cy).rotate(angle)
  for(let col=0;col<=cols;col++){
    const xpos=(col-cols/2)*pitch,road=path(local,col%6?'alley':'street')
    road.moveTo(xpos,-rows*pitch/2);road.lineTo(xpos,rows*pitch/2)
    if(col===cols)continue
    for(let row=0;row<rows;row++){
      const ypos=(row-rows/2)*pitch
      if(random()<.06)path(local,'park').rect(xpos+1,ypos+1,pitch-2,pitch-2)
      else if(random()<.75){
        const count=1+Math.floor(random()*4),gap=(pitch-3)/count
        for(let block=0;block<count;block++){
          const size=2+random()*(pitch-5)
          path(local,'building').rect(xpos+1.5+block*gap,ypos+1.5,gap*.75,size)
        }
      }
    }
  }
  for(let row=0;row<=rows;row++){
    const ypos=(row-rows/2)*pitch,road=path(local,row%5?'alley':'street')
    road.moveTo(-cols*pitch/2,ypos);road.lineTo(cols*pitch/2,ypos)
  }
  for(const [key,shape] of Object.entries(local))path(roads,key).addPath(shape,transform)
}
function build(){
  for(let row=-8;row<=8;row++)for(let col=-9;col<=9;col++){
    const ypos=row*124+random()*12,xpos=col*112+Math.sin(row*.91)*21
    const distance=Math.hypot(xpos+75,(ypos+105)*.72)
    if(distance>320&&random()<Math.min(.87,(distance-300)/320))continue
    const angle=12*Math.sin((row+col)*.8)+random()*6+(xpos<0?-19:9)
    const pitch=distance<200?5.8:7.4
    district(xpos,ypos,angle,Math.round(108/pitch),Math.round(120/pitch),pitch)
  }
  for(const side of [-1,1])for(const margin of [42,58,116]){
    const bank=path(roads,margin===42?'main':'street')
    for(let height=-1200;height<=1200;height+=3){
      const center=channel(height)+side*(margin+13*Math.cos(height/110))
      bank.lineTo(center,height)
    }
  }
  for(let index=0;index<60;index++){
    const track=path(roads,index%6?'alley':'street')
    let xpos=random()*1800-900,ypos=random()*1600-800,angle=random()*Math.PI*2
    track.moveTo(xpos,ypos)
    for(let step=0;step<65;step++){
      angle+=random()*.7-.35
      xpos+=Math.cos(angle)*13;ypos+=Math.sin(angle)*13
      track.lineTo(xpos,ypos)
    }
  }
  for(let index=0;index<14;index++){
    const angle=index*.4488,cosa=Math.cos(angle),sina=Math.sin(angle)
    const road=path(roads,index%3?'street':'main')
    road.moveTo(28,55);road.bezierCurveTo(cosa*300,sina*190,cosa*620-175,sina*760,cosa*1550,sina*1510)
  }
  for(const radius of [140,260,377,665]){
    const ring=path(roads,'main')
    ring.moveTo(radius+45,32);ring.ellipse(45,32,radius,radius*.82,0,0,Math.PI*2)
  }
  const river=path(fields,'water')
  for(const side of [1,-1])for(let step=-1250;step<=1250;step+=2){
    const position=step*side
    river.lineTo(channel(position)+side*(29+13*Math.cos(position/110)),position)
  }
  river.closePath()
  for(const height of [-493,-300,-112,34,216,393,632]){
    const center=channel(height),bridge=path(bridges,'highway')
    bridge.moveTo(center-190,height+23);bridge.lineTo(center+162,height-19)
    bridge.moveTo(center+69,height-6);bridge.arc(center+61,height-6,8,0,Math.PI*2)
  }
  for(let index=0;index<36;index++){
    const pond=path(fields,'water'),xpos=random()*1700-850,ypos=random()*1900-950
    const wide=9+random()*33,tall=5+random()*13
    for(let vertex=0;vertex<26;vertex++){
      const angle=vertex/26*2*Math.PI,variation=.6+random()*.5
      const pointX=xpos+Math.cos(angle)*wide*variation,pointY=ypos+Math.sin(angle)*tall*variation
      if(vertex===0)pond.moveTo(pointX,pointY)
      else pond.lineTo(pointX,pointY)
    }
    pond.closePath()
  }
}
build()
export const demoThumb={...roads,...fields,...bridges}
const scale=new DOMMatrix().translate(2048,2048).scale(4)
export function thumbnailDemo(){
  const result={}
  for(const [key,shape] of Object.entries(demoThumb))path(result,key).addPath(shape,scale)
  return result
}
const noise=Float32Array.from({length:65536},random)
function sample(col,row){
  const left=Math.floor(col),top=Math.floor(row),horizontal=col-left,vertical=row-top
  const blend=offset=>noise[offset&65535]*(1-horizontal)+noise[(offset+1)&65535]*horizontal
  return blend(top*256+left)*(1-vertical)+blend((top+1)*256+left)*vertical
}
let texture,textureKey
function relief(palette,intensity){
  const key=[palette.base,palette.light,intensity].join(':')
  if(textureKey===key)return texture
  const size=1152
  texture=document.createElement('canvas');texture.width=texture.height=size
  const context=texture.getContext('2d'),image=context.createImageData(size,size)
  const base=palette.base.match(/\w\w/g).map(value=>parseInt(value,16))
  const heights=new Float32Array(size*size)
  for(let row=0;row<size;row++)for(let col=0;col<size;col++){
    let value=0
    const shift=sample(col/37,row/37)*16
    for(let pitch=128;pitch>=2; pitch/=2)value+=Math.abs(sample((col+row*.3+shift)/pitch,(row+shift)/pitch)-.5)*pitch**.78
    heights[row*size+col]=value
  }
  for(let index=0;index<heights.length;index++){
    const dist=Math.hypot(index%size-size/2,index/size-size/2)
    const amount=Math.min(1,.12+dist*dist/63000)*intensity/100
    const shade=Math.tanh((heights[index]-(heights[index-size-1]??heights[index]))*.48)*amount
    for(let channel=0;channel<3;channel++)image.data[index*4+channel]=Math.max(base[channel]*.25,base[channel]+shade*palette.light[channel])
    image.data[index*4+3]=255
  }
  context.putImageData(image,0,0);textureKey=key
  return texture
}
export function paintDemo(context,view,palette,vectors){
  const {width,height}=context.canvas,factor=Math.max(width,height)/1000*view.zoom
  const offsetX=(view.cx-.5)/span*1000,offsetY=(view.cy-.5)/span*1000
  context.save()
  context.translate(width/2-offsetX*factor,height/2-offsetY*factor);context.scale(factor,factor)
  context.drawImage(relief(palette,view.terrain),-1240,-1240,2480,2480)
  const water=context.createLinearGradient(-480,-370,480,520)
  water.addColorStop(0,palette.shine);water.addColorStop(1,palette.water)
  for(const group of [roads,fields,bridges])vectors(context,group,palette,.71/Math.sqrt(view.zoom),view.roads/86,view.texture/100,water)
  context.restore()
}
