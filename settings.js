import {preset,eox2016,isEox,blankKeys,labels,formats,kinds,readConfig,writeConfig,validateConfig,validateLayer,createProvider,requiresKey} from './providers.js'
import {decodeTile} from './map.js'
import {parseCities,cityStore} from './cities.js'

const byId=id=>document.getElementById(id)
const dialog=byId('serviceDialog'),message=byId('serviceFeedback'),panel=byId('serviceLayers')
const save=byId('useServices'),cityInput=byId('citiesFile'),configInput=byId('configFile')
const kindsList=Object.keys(kinds)
const hosts={map:'OpenFreeMap',dem:'AWS Terrain',sat:'待配置'}
export function setupServices(onApply,notify){
  let config=readConfig(),keys=blankKeys(),mode,cityChange=null,generation=0
  let records=[]
  const importing=cityStore().then(data=>{records=data}).catch(()=>{})
  const tests=new Map()
  function feedback(text,error=false){
    message.textContent=text;message.hidden=!text;message.classList.toggle('problem',error)
  }
  function cancel(kind){
    tests.get(kind)?.abort();tests.delete(kind)
    byId('test-'+kind).disabled=false
    byId('result-'+kind).textContent=''
  }
  function selectMode(next){
    mode=next
    byId('demoMode').setAttribute('aria-pressed',mode==='demo')
    byId('onlineMode').setAttribute('aria-pressed',mode==='online')
    byId('demoInfo').hidden=mode!=='demo';byId('onlineInfo').hidden=mode!=='online'
    if(mode==='demo')kindsList.forEach(cancel)
    byId('serviceBody').scrollTop=0;feedback('')
  }
  function updateLabel(kind){
    const url=byId('url-'+kind).value
    const enabled=byId('enable-'+kind).checked
    byId('tag-'+kind).textContent=!enabled?'已关闭':url===preset[kinds[kind]].url?hosts[kind]:'自定义'
    byId('fields-'+kind).hidden=!enabled
    const visible=byId('visible-'+kind),required=isEox(url)
    visible.disabled=required
    if(required)visible.checked=true
    byId('mandatory-'+kind).hidden=!required
    byId('credit-'+kind).readOnly=url.trim()===eox2016.url
    if(url.trim()===eox2016.url){
      byId('tag-'+kind).textContent=enabled?'EOxCloudless 2016':'已关闭'
      byId('credit-'+kind).value=eox2016.attribution
    }
    cancel(kind)
  }
  function setLayer(kind,value,key=''){
    byId('url-'+kind).value=value.url
    byId('type-'+kind).value=value.type
    byId('credit-'+kind).value=value.attribution
    byId('enable-'+kind).checked=value.enabled
    byId('visible-'+kind).checked=!!value.visible
    byId('key-'+kind).value=key
    updateLabel(kind)
  }
  function getLayer(kind){
    const value={enabled:byId('enable-'+kind).checked,type:byId('type-'+kind).value,url:byId('url-'+kind).value,attribution:byId('credit-'+kind).value}
    value.visible=byId('visible-'+kind).checked
    const key=byId('key-'+kind).value.trim()
    if(key.length>=6&&(value.url.includes(key)||value.attribution.includes(key)))throw new Error('请勿在地址或署名里填写 API Key')
    return validateLayer(kind,value)
  }
  function draft(){
    const next={version:1,mode,geocoding:{enabled:byId('enableCities').checked,type:'geonames-local'}}
    for(const [kind,id] of Object.entries(kinds)){
      try{next[id]=getLayer(kind)}
      catch(error){
        if(mode==='demo'){next[id]=config[id];continue}
        byId('group-'+kind).open=true
        throw new Error(labels[kind]+'：'+error.message)
      }
    }
    return next
  }
  function fill(source,credentials=blankKeys()){
    for(const [kind,id] of Object.entries(kinds)){
      setLayer(kind,source[id],credentials[kind])
      byId('group-'+kind).open=kind==='map'
    }
    byId('enableCities').checked=source.geocoding.enabled
    byId('placesBox').open=false
    selectMode(source.mode)
  }
  async function test(kind){
    cancel(kind)
    const result=byId('result-'+kind),button=byId('test-'+kind)
    let probe
    try{
      const layer=getLayer(kind)
      const next={...preset,[kinds[kind]]:layer}
      const token=byId('key-'+kind).value.trim()
      probe=createProvider(next,{...blankKeys(),[kind]:token})
      tests.set(kind,probe)
      button.disabled=true;result.className='';result.textContent='正在读取并解码…'
      const started=performance.now()
      const bytes=await probe.get(kind,12,3430,1673)
      await decodeTile(bytes,kind,12,1673,true)
      if(tests.get(kind)!==probe)return
      result.className='success';result.textContent='通过 · '+Math.round(performance.now()-started)+' ms · '+(kind==='map'?'已识别道路':kind==='dem'?'256 px PNG':'影像可读')
    }catch(error){
      if(probe&&tests.get(kind)!==probe)return
      result.className='problem';result.textContent='失败：'+(error instanceof SyntaxError?'TileJSON 无效':error.message)
    }finally{
      if(tests.get(kind)===probe){tests.delete(kind);button.disabled=false}
    }
  }
  for(const kind of kindsList){
    const group=document.createElement('details')
    group.id='group-'+kind
    group.innerHTML=`<summary>${labels[kind]} <span id="tag-${kind}"></span></summary>
      <label><input type="checkbox" id="enable-${kind}" ${kind==='map'?'disabled':''}> ${kind==='map'?'必需 · OpenMapTiles 图层结构':'启用此图层'}</label>
      <div id="fields-${kind}" class="layerFields">
        ${kind==='sat'?'<p>请确认影像允许重着色和导出。未启用影像时仍可调节建筑与用地纹理。</p><button id="useEox">填入 EOxCloudless 2016</button>':''}
        <label>格式<select id="type-${kind}"></select></label>
        <label>地址<input type="url" id="url-${kind}" maxlength="1600" spellcheck="false" autocomplete="off"></label>
        <label>API Key<input type="password" id="key-${kind}" placeholder="可选，用 {key} 代替密钥" autocomplete="off" maxlength="512"></label>
        <label>署名<input id="credit-${kind}" maxlength="600" autocomplete="off"></label>
        <label class="visibleCredit"><input type="checkbox" id="visible-${kind}"> 在壁纸上显示署名</label>
        <p id="mandatory-${kind}" hidden>EOX 要求画面内署名，已自动开启。可在右侧或底部的「图源署名」调整位置与字号。</p>
        <div class="row"><button id="test-${kind}">测试连接</button><button id="reset-${kind}">还原预设</button></div>
        <output id="result-${kind}" aria-live="polite"></output>
      </div>`
    panel.append(group)
    for(const [value,label] of Object.entries(formats[kind]))byId('type-'+kind).add(new Option(label,value))
    byId('test-'+kind).onclick=()=>test(kind)
    if(kind==='sat')byId('useEox').onclick=()=>setLayer(kind,eox2016)
    byId('reset-'+kind).onclick=()=>setLayer(kind,preset[kinds[kind]])
    byId('url-'+kind).oninput=()=>{
      byId('key-'+kind).value=''
      const original=preset[kinds[kind]],credit=byId('credit-'+kind)
      if(byId('url-'+kind).value===original.url)credit.value=original.attribution
      else if(credit.value===original.attribution||credit.value===eox2016.attribution)credit.value=''
    }
    group.oninput=()=>{updateLabel(kind);feedback('')}
  }
  function citiesLabel(){
    const total=(cityChange??records).length
    byId('cityStatus').textContent=(cityChange!==null?'待保存：':'')+(total?total.toLocaleString('zh-CN')+' 个城市':'未导入城市库')
    byId('clearCities').disabled=!total
  }
  function fileBusy(busy){
    for(const id of ['loadConfig','loadCities','clearCities','useServices','defaults'])byId(id).disabled=busy
    byId('serviceBody').inert=busy
    byId('modeTabs').inert=busy
  }
  byId('loadCities').onclick=()=>cityInput.click()
  byId('clearCities').onclick=()=>{cityChange=[];citiesLabel()}
  cityInput.onchange=async()=>{
    const file=cityInput.files[0],ticket=generation
    cityInput.value='';if(!file)return
    fileBusy(true);feedback('正在解析本地文件…')
    try{
      const next=await parseCities(file)
      if(ticket!==generation)return
      cityChange=next;byId('enableCities').checked=true;citiesLabel();feedback('已解析城市库，保存并应用后生效')
    }catch{if(ticket===generation)feedback('城市库无效，请选择 GeoNames cities15000.txt 或原始 ZIP（≤24 MB）',true)}
    finally{if(ticket===generation)fileBusy(false)}
  }
  byId('loadConfig').onclick=()=>configInput.click()
  configInput.onchange=async()=>{
    const file=configInput.files[0],ticket=generation
    configInput.value='';if(!file)return
    try{
      if(file.size>32768)throw new Error('配置文件不能超过 32 KB')
      const next=validateConfig(JSON.parse(await file.text()))
      if(ticket!==generation)return
      fill(next);feedback('已读取，尚未应用新配置。请核对每个服务地址并按需填写密钥，再保存。')
    }catch(error){if(ticket===generation)feedback(error instanceof SyntaxError?'无效的 JSON 文件':error.message,true)}
  }
  byId('saveConfig').onclick=()=>{
    try{
      const data=draft()
      const link=document.createElement('a')
      link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
      link.download='tuyu-providers.json';link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);feedback('已导出服务配置，不含 API Key、城市库或取景位置')
    }catch(error){feedback(error.message,true)}
  }
  byId('defaults').onclick=()=>{fill(preset);feedback('已填入在线预设，保存后才会使用')}
  byId('demoMode').onclick=()=>selectMode('demo')
  byId('onlineMode').onclick=byId('connect').onclick=()=>selectMode('online')
  save.onclick=async()=>{
    try{
      const next=draft(),credentials=blankKeys()
      if(mode==='online')for(const [kind,id] of Object.entries(kinds)){
        if(!requiresKey(next[id]))continue
        const key=byId('key-'+kind).value.trim()
        if(!key){byId('group-'+kind).open=true;throw new Error(labels[kind]+'需要填写 API Key')}
        credentials[kind]=key
      }
      let persistent=true
      if(cityChange!==null){
        fileBusy(true)
        byId('closeServices').disabled=true
        try{await cityStore(cityChange)}catch{persistent=false}
        records=cityChange
      }
      config=next;keys=credentials
      persistent=writeConfig(config)&&persistent
      dialog.close();onApply(createProvider(config,keys),config.geocoding.enabled?records:[])
      notify(persistent?'地图服务设置已保存':'部分设置仅在本次有效，请导出配置备份')
    }catch(error){feedback(error.message,true)}
    finally{fileBusy(false);byId('closeServices').disabled=false}
  }
  function open(){
    cityChange=null;fill(config,keys);citiesLabel();fileBusy(false);dialog.showModal()
    importing.then(()=>{if(dialog.open)citiesLabel()})
  }
  byId('services').onclick=byId('demoSwitch').onclick=open
  byId('closeServices').onclick=()=>dialog.close()
  dialog.oncancel=event=>{if(byId('closeServices').disabled)event.preventDefault()}
  dialog.onclose=()=>{generation++;kindsList.forEach(cancel)}
  const missing=config.mode==='online'&&Object.values(kinds).some(key=>requiresKey(config[key]))
  if(missing)notify('服务需要密钥，请在「地图服务」补填后应用')
  return {provider:createProvider(missing?{...config,mode:'demo'}:config,keys),cities:importing.then(()=>config.geocoding.enabled?records:[])}
}
