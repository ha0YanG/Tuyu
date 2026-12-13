import {themes,paletteFor} from './map.js'

const byId=id=>document.getElementById(id)
const fields={base:'陆地',park:'绿地',road:'主路',minor:'支路',water:'水域',shine:'水面高光',blocks:'建筑',text:'文字'}
const storageKey='tuyu.palettes.v1'
export function packPalette(view){
  if(!view.custom)return view.theme
  return [view.theme,view.custom.name,Object.keys(fields).map(key=>view.custom[key].slice(1)).join('')]
}
export function readPalette(data){
  const theme=Array.isArray(data)?data[0]:data
  if(!Number.isInteger(theme)||!themes[theme])throw new Error('未知配色')
  if(!Array.isArray(data))return {theme,custom:null}
  const [,name,colors]=data
  if(data.length!==3||typeof name!=='string'||name.length>20||typeof colors!=='string'||!/^[\da-f]{48}$/i.test(colors))throw new Error('无效配色')
  const custom={...themes[theme],name}
  Object.keys(fields).forEach((key,index)=>custom[key]='#'+colors.slice(index*6,index*6+6))
  return {theme,custom}
}

export function setupPalettes(current,notify,redraw){
  const panel=byId('palettePanel'),library=byId('library'),name=byId('paletteName'),remove=byId('removePalette')
  const inputs=new Map()
  let saved=[]
  try{
    const records=JSON.parse(localStorage.getItem(storageKey)||'[]')
    saved=records.filter(record=>Array.isArray(record)&&readPalette(record).custom.name)
  }catch{saved=[]}
  function persist(next){
    try{localStorage.setItem(storageKey,JSON.stringify(next))}
    catch{notify('浏览器无法保存，请用快速分享复制特征码备份');return false}
    saved=next
    return true
  }
  function sync(){
    const view=current()
    panel.hidden=!view.custom
    if(view.custom){
      library.replaceChildren(new Option('我的配色 · 选择已保存方案',''))
      library.options[0].disabled=true
      saved.forEach((record,index)=>library.add(new Option(record[1],String(index))))
      const record=packPalette(view)
      library.selectedIndex=saved.findIndex(item=>item.every((part,index)=>part===record[index]))+1
      remove.disabled=library.selectedIndex===0
      name.value=view.custom.name
      for(const [key,input] of inputs)input.value=view.custom[key]
    }
    redraw()
  }
  for(const [key,label] of Object.entries(fields)){
    const row=document.createElement('label'),input=document.createElement('input')
    input.type='color';input.id='color-'+key;input.setAttribute('aria-label',label+'颜色')
    row.append(input,label);byId('colors').append(row);inputs.set(key,input)
    input.oninput=()=>{
      const view=current()
      view.custom={...view.custom,[key]:input.value}
      redraw()
    }
  }
  name.oninput=()=>{
    const view=current()
    view.custom={...view.custom,name:name.value.trim()}
  }
  library.onchange=()=>{
    Object.assign(current(),readPalette(saved[library.selectedIndex-1]))
    sync()
  }
  byId('savePalette').onclick=()=>{
    const view=current(),record=packPalette(view)
    if(!record[1]){name.focus();notify('请先输入方案名称');return}
    const index=saved.findIndex(item=>item[1]===record[1])
    if(index!==-1&&!confirm('覆盖同名配色「'+record[1]+'」？'))return
    if(!persist([record,...saved.filter((item,position)=>position!==index)]))return
    sync();notify('已在本机保存「'+record[1]+'」')
  }
  remove.onclick=()=>{
    const index=library.selectedIndex-1
    if(!saved[index]||!confirm('删除本机配色「'+saved[index][1]+'」？当前画面不变。'))return
    if(persist(saved.filter((item,position)=>position!==index)))sync()
  }
  return {
    sync,
    choose(index){
      const view=current()
      if(index===themes.length){
        if(!view.custom)view.custom={...paletteFor(view),name:''}
        sync();panel.scrollIntoView({block:'nearest'})
      }else{
        view.theme=index;view.custom=null;sync()
      }
    }
  }
}
