const byId=id=>document.getElementById(id)
export const defaultFont="'Avenir Next','Helvetica Neue',sans-serif"
const presets=[
  ['默认字体',defaultFont],
  ['系统黑体',"system-ui,'PingFang SC','Microsoft YaHei',sans-serif"],
  ['经典宋体',"Georgia,'Songti SC',SimSun,serif"],
  ['楷体',"'Kaiti SC',KaiTi,STKaiti,serif"],
  ['等宽字体',"Menlo,Consolas,monospace"],
  ['圆体',"'Arial Rounded MT Bold','Yuanti SC','Hiragino Maru Gothic ProN',sans-serif"]
]

export function setupFonts(change,notify,busy){
  const select=byId('font'),picker=byId('fontDialog'),search=byId('fontSearch')
  const results=byId('fontResults'),hint=byId('fontHint'),file=byId('fontFile')
  const local=byId('localFonts'),upload=byId('importFont')
  let families=[],serial=0,reading=false
  const chosen=new Map()
  function add(label,stack,kind='preset'){
    const option=new Option(label,stack)
    option.dataset.kind=kind
    option.style.fontFamily=stack
    select.add(option)
  }
  for(const [name,stack] of presets)add(name,stack)
  function use(stack){
    select.value=stack
    select.title=select.selectedOptions[0].text
    change(stack)
    picker.close()
  }
  select.onchange=()=>use(select.value)
  function waiting(value){
    reading=value
    local.disabled=upload.disabled=select.disabled=value
    busy(value)
  }
  function list(){
    const term=search.value.trim().toLowerCase()
    const matches=families.filter(name=>name.toLowerCase().includes(term))
    results.replaceChildren()
    for(const name of matches){
      const item=document.createElement('button'),sample=document.createElement('span')
      item.type='button';item.textContent=name
      sample.textContent='图屿 Aa';sample.style.fontFamily=JSON.stringify(name)
      item.append(sample);item.onclick=()=>chooseLocal(name)
      results.append(item)
    }
    results.scrollTop=0
    if(families.length)hint.textContent=matches.length?'匹配到 '+matches.length+' 个字体家族，点击即可应用。':'没有匹配项，可输入完整字体名称后点击「使用」。'
  }
  async function chooseLocal(name){
    if(!name||reading)return
    if(chosen.has(name))return use(chosen.get(name))
    const stack=JSON.stringify(name)+", sans-serif"
    if(families.includes(name)){
      chosen.set(name,stack);add(name,stack,'local');use(stack)
      return
    }
    waiting(true)
    try{
      const face=new FontFace('MapLocal'+(++serial),'local('+JSON.stringify(name)+')')
      await face.load()
      if(!picker.open)return
      document.fonts.add(face)
      const loaded=face.family+', sans-serif'
      chosen.set(name,loaded);add(name,loaded,'local');use(loaded)
    }catch{hint.textContent='未能加载该字体。请检查完整名称，或改为导入字体文件。'}
    finally{waiting(false)}
  }
  local.onclick=async()=>{
    let message='浏览器不支持列出字体。可输入已安装字体的完整名称，或关闭此窗口后导入字体文件。'
    if(!families.length&&window.queryLocalFonts){
      local.disabled=true
      try{
        const fonts=await window.queryLocalFonts()
        families=[...new Set(fonts.map(font=>font.family).filter(Boolean))].sort(new Intl.Collator('zh-CN').compare)
        message='未获字体访问权限，可输入已安装字体的完整名称，或改为导入字体文件。'
      }catch{message='无法读取本机字体列表，可输入完整字体名称，或改为导入字体文件。'}
      finally{local.disabled=false}
    }
    hint.textContent=message;search.value='';list();picker.showModal();search.focus()
  }
  search.oninput=list
  byId('fontForm').onsubmit=event=>{
    event.preventDefault()
    const name=search.value.trim()
    if(!name)return search.focus()
    const exact=families.find(family=>family.toLowerCase()===name.toLowerCase())
    chooseLocal(exact||(results.childElementCount===1?results.firstChild.firstChild.textContent:name))
  }
  byId('closeFonts').onclick=()=>picker.close()
  upload.onclick=()=>file.click()
  file.onchange=async()=>{
    const selected=file.files[0]
    file.value=''
    if(!selected)return
    if(!/\.(ttf|otf|woff2?)$/i.test(selected.name))return notify('请选择 TTF、OTF、WOFF 或 WOFF2 字体文件')
    waiting(true);upload.textContent='载入中…'
    try{
      const face=new FontFace('MapImport'+(++serial),await selected.arrayBuffer())
      await face.load()
      document.fonts.add(face)
      const stack=face.family+', sans-serif'
      add(selected.name.replace(/\.[^.]+$/,''),stack,'file');use(stack)
      notify('字体已应用，仅在本次打开期间有效')
    }catch{notify('无法读取字体，请检查文件格式或尝试其他字体')}
    finally{waiting(false);upload.textContent='导入字体'}
  }
  return {
    describe(){
      const option=select.selectedOptions[0]
      return [option.dataset.kind,option.text]
    },
    restore([kind,name]){
      const match=Array.from(select.options).find(option=>option.dataset.kind===kind&&option.text===name)
      if(match){use(match.value);return true}
      if(kind==='local'&&name){
        const stack=JSON.stringify(name)+', '+defaultFont
        add(name,stack,'local');use(stack)
        return families.includes(name)
      }
      use(defaultFont)
      return false
    }
  }
}
