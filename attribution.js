const defaults={x:100,y:100,size:100}
const storage='tuyu.creditLayout.v1'
const clamp=(number,min,max)=>Math.max(min,Math.min(max,number))

function wrap(context,text,width){
  const lines=[]
  let line=''
  for(const word of text.split(/\s+/)){
    const next=line?line+' '+word:word
    if(context.measureText(next).width<=width){line=next;continue}
    if(line)lines.push(line)
    line=''
    for(const char of word){
      if(line&&context.measureText(line+char).width>width){lines.push(line);line=''}
      line+=char
    }
  }
  if(line)lines.push(line)
  return lines
}

export function layoutCredits(context,notices,[width,height],position){
  if(!notices.length)return null
  const short=Math.min(width,height),margin=Math.ceil(short*.025)
  const size=Math.max(11,Math.round(Math.max(13,short*.024)*position.size/100))
  const pad=Math.ceil(size*.53),step=Math.ceil(size*1.32)
  const font='500 '+size+'px system-ui, sans-serif'
  context.font=font
  const lines=notices.flatMap(text=>wrap(context,text,width*.8-pad*2))
  const wide=Math.ceil(Math.max(...lines.map(line=>context.measureText(line).width)))+pad*2
  const tall=step*lines.length+pad*2
  const dx=width-wide-2*margin,dy=height-tall-2*margin
  const left=margin+Math.round(dx*position.x/100),top=margin+Math.round(dy*position.y/100)
  return {left,top,wide,tall,lines,pad,step,font,size,width,height,dx,dy,overflow:dx<0||dy<0}
}

export function paintCredits(context,notices,dimensions,position){
  context.save()
  try{
    const box=layoutCredits(context,notices,dimensions,position)
    if(!box||box.overflow)return box
    context.scale(context.canvas.width/box.width,context.canvas.height/box.height)
    context.fillStyle='rgba(12,18,24,.82)'
    context.fillRect(box.left,box.top,box.wide,box.tall)
    context.fillStyle='white';context.textAlign='left';context.textBaseline='middle'
    box.lines.forEach((line,index)=>context.fillText(line,box.left+box.pad,box.top+box.pad+(index+.5)*box.step))
    return box
  }finally{context.restore()}
}

export function setupCreditLayout(redraw){
  const byId=id=>document.getElementById(id),fields=Object.keys(defaults)
  let position={...defaults},drag
  function sync(){
    for(const key of fields){
      const input=byId('credit-'+key)
      input.value=position[key]
      input.style.setProperty('--val',100*(input.value-input.min)/(input.max-input.min)+'%')
      byId('credit-'+key+'-value').textContent=input.value+'%'
    }
  }
  function persist(){
    try{localStorage.setItem(storage,JSON.stringify(position))}catch{}
  }
  let saved
  try{saved=JSON.parse(localStorage.getItem(storage))}catch{}
  for(const key of fields){
    const input=byId('credit-'+key)
    if(Number.isInteger(saved?.[key]))position[key]=clamp(saved[key],+input.min,+input.max)
    input.oninput=()=>{position={...position,[key]:+input.value};sync();redraw()}
    input.onchange=persist
  }
  byId('credit-reset').onclick=()=>{position={...defaults};sync();persist();redraw()}
  sync()
  return {
    get position(){return position},
    start(event,box){
      if(!box||box.overflow)return false
      const rect=event.currentTarget.getBoundingClientRect()
      const sx=box.width/rect.width,sy=box.height/rect.height
      const x=(event.clientX-rect.left)*sx-box.left,y=(event.clientY-rect.top)*sy-box.top
      if(x<0||x>box.wide||y<0||y>box.tall)return false
      drag={id:event.pointerId,x:event.clientX,y:event.clientY,sx,sy,box,position}
      return true
    },
    move(event){
      if(!drag||drag.id!==event.pointerId)return false
      const {box,x,y,sx,sy,position:original}=drag
      position={...position,
        x:clamp(Math.round(original.x+(event.clientX-x)*sx*100/Math.max(1,box.dx)),0,100),
        y:clamp(Math.round(original.y+(event.clientY-y)*sy*100/Math.max(1,box.dy)),0,100)}
      sync();redraw();return true
    },
    end(){if(drag){drag=null;persist()}}
  }
}
