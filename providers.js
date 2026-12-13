import example from './providers.example.json' with {type:'json'}

export const kinds={map:'vector',dem:'terrain',sat:'satellite'}
export const labels={map:'矢量路网',dem:'地形高程',sat:'卫星纹理'}
export const formats={
  map:{tilejson:'TileJSON → OpenMapTiles',mvt:'MVT · OpenMapTiles'},
  dem:{terrarium:'Terrarium · 256 px PNG'},
  sat:{xyz:'XYZ · JPEG / PNG'}
}
export const preset=example
const eoxNotice='EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)'
export const eox2016={
  enabled:true,type:'xyz',visible:true,
  url:'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',
  attribution:eoxNotice+' · Recolored · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/'
}
export function isEox(url){
  try{return /(^|\.)eox\.at\.?$/i.test(new URL(url).hostname)}catch{return false}
}
export const blankKeys=()=>({map:'',dem:'',sat:''})
const storageKey='tuyu.public.services.v1'
const tags=['{z}','{x}','{y}']
function checkTemplate(url,template){
  if(typeof url!=='string'||url.length>1600||/[\s\\#]/.test(url)||!/^https:\/\/[^/{}?@]+\/./i.test(url))throw new Error('请填写完整的 HTTPS 地址，不能含账号或片段')
  const parsed=new URL(url)
  if(parsed.username||parsed.password||parsed.hash)throw new Error('请移除地址中的账号或密码')
  const path=url.split('?')[0]
  if(path.includes('{key}')||/[{}]/.test(url.replace(/\{(x|y|z|key)\}/g,'')))throw new Error('仅支持 {z}、{x}、{y}，密钥须放在查询参数中')
  for(const [key,value] of parsed.searchParams){
    if(!/^[\w.-]+$/.test(key)||![...tags,'{key}'].includes(value))throw new Error('不要在网址里填写真实密钥，请使用 ?key={key} 等占位参数')
  }
  if(template&&!tags.every(tag=>url.includes(tag)))throw new Error('模板必须含 {z}、{x}、{y}')
  if(!template&&tags.some(tag=>url.includes(tag)))throw new Error('TileJSON 请填写索引地址，直接瓦片请选择 MVT')
}
export function validateLayer(kind,value){
  if(!value||typeof value.enabled!=='boolean'||!Object.hasOwn(formats[kind],value.type))throw new Error('不支持的图层格式')
  if(kind==='map'&&!value.enabled)throw new Error('在线模式需要矢量路网')
  const {enabled,type}=value
  if(typeof value.url!=='string'||typeof value.attribution!=='string'||typeof type!=='string')throw new Error('地址、类型和署名须为文字')
  const url=value.url.trim()
  const attribution=url===eox2016.url?eox2016.attribution:value.attribution.trim()
  if(enabled||url)checkTemplate(url,type!=='tilejson')
  if(value.visible!==undefined&&typeof value.visible!=='boolean')throw new Error('画面署名开关必须为布尔值')
  if(enabled&&isEox(url)&&!(/EOxCloudless/i.test(attribution)&&/EOX IT Services GmbH/i.test(attribution)&&/Copernicus Sentinel data 20\d\d/i.test(attribution)))throw new Error('请按 EOX 要求填写完整署名，包括数据年份')
  if((enabled&&!attribution)||attribution.length>600||/[\x00-\x1f]/.test(attribution))throw new Error('请填写有效的数据署名（最多 600 字）')
  return {enabled,type,url,attribution,visible:isEox(url)||value.visible===true}
}
export function validateConfig(raw){
  if(raw?.version!==1||!['demo','online'].includes(raw.mode))throw new Error('请选择图屿 v1 服务配置文件')
  const config={version:1,mode:raw.mode}
  for(const [kind,key] of Object.entries(kinds)){
    try{config[key]=validateLayer(kind,raw[key])}
    catch(error){throw new Error(labels[kind]+'：'+(error instanceof TypeError?'无效的 HTTPS 地址':error.message))}
  }
  if(raw.geocoding?.type!=='geonames-local'||typeof raw.geocoding.enabled!=='boolean')throw new Error('城市搜索仅支持 GeoNames 本地索引')
  config.geocoding={enabled:raw.geocoding.enabled,type:'geonames-local'}
  return config
}
export function readConfig(){
  try{return validateConfig(JSON.parse(localStorage.getItem(storageKey)))}catch{return {...preset,mode:'demo'}}
}
export function writeConfig(config){
  try{localStorage.setItem(storageKey,JSON.stringify(validateConfig(config)));return true}
  catch{return false}
}
export function requiresKey(layer){return layer.enabled&&layer.url.includes('{key}')}
// Only shorten an exact preset. Custom wording can carry additional licence conditions.
const vectorNotice='© OpenMapTiles.org © OpenStreetMap openstreetmap.org/copyright'
// Keep the known originals independent of the editable providers.example.json.
const vectorURL='https://tiles.openfreemap.org/planet'
const terrainURL='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
const displayNotices=[
  [eox2016.url,eox2016.attribution,eoxNotice],
  [vectorURL,'OpenFreeMap · © OpenMapTiles https://openmaptiles.org/ · © OpenStreetMap contributors (ODbL) https://www.openstreetmap.org/copyright',vectorNotice],
  [vectorURL,'OpenFreeMap · © OpenMapTiles · © OpenStreetMap contributors (ODbL) https://www.openstreetmap.org/copyright',vectorNotice],
  [terrainURL,'Mapzen Terrain Tiles · USGS / NOAA and regional providers: https://github.com/tilezen/joerd/blob/master/docs/attribution.md','Mapzen · USGS / NOAA']
]
function displayNotice(layer){
  const match=displayNotices.find(([url,full])=>url===layer.url&&full===layer.attribution)
  return match?match[2]:layer.attribution
}
export function credits(config,view,missing,visibleOnly=false){
  if(config.mode==='demo')return visibleOnly?[]:['Tuyu · Fictional cartography / procedural demonstration']
  const list=[config.vector]
  if(config.terrain.enabled&&view.terrain&&!missing.has('dem'))list.push(config.terrain)
  if(config.satellite.enabled&&view.texture&&!missing.has('sat'))list.push(config.satellite)
  return list.filter(layer=>!visibleOnly||layer.visible||isEox(layer.url)).map(layer=>visibleOnly?displayNotice(layer):layer.attribution)
}
async function request(url,signal,limit){
  const controller=new AbortController()
  const abort=()=>controller.abort()
  signal.throwIfAborted()
  signal.addEventListener('abort',abort,{once:true})
  const timer=setTimeout(abort,14000)
  try{
    const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:controller.signal,cache:'no-store'})
    if(!response.ok)throw new Error('HTTP '+response.status)
    if(+response.headers.get('content-length')>limit)throw new Error('响应过大')
    const bytes=new Uint8Array(await response.arrayBuffer())
    if(bytes.length>limit)throw new Error('响应过大')
    return bytes
  }catch(error){
    if(controller.signal.aborted)throw new Error('请求超时或已取消')
    if(error instanceof TypeError)throw new Error('网络、证书、重定向或跨域访问受限')
    throw error
  }finally{clearTimeout(timer);signal.removeEventListener('abort',abort)}
}
export function createProvider(config,keys){
  const controller=new AbortController(),signal=controller.signal
  let manifest
  function address(layer,key){
    if(requiresKey(layer)&&!key)throw new Error('需要填写本次使用的 API Key')
    return layer.url.replaceAll('{key}',encodeURIComponent(key))
  }
  async function template(kind){
    const layer=config[kinds[kind]],key=keys[kind]
    const url=address(layer,key)
    if(layer.type!=='tilejson')return url
    if(!manifest)manifest=request(url,signal,1024*1024).then(bytes=>{
      const data=JSON.parse(new TextDecoder().decode(bytes))
      const tile=data.tiles?.[0]
      if(typeof tile!=='string'||!tags.every(tag=>tile.includes(tag))||data.scheme==='tms')throw new Error('索引缺少 XYZ 模板或使用了 TMS')
      const endpoint=new URL(tile)
      if(endpoint.origin!==new URL(url).origin||endpoint.username||endpoint.password)throw new Error('索引指向其他域名，请改用已确认的 MVT 直连模板')
      if(data.vector_layers&&!data.vector_layers.some(item=>item.id==='transportation'))throw new Error('索引缺少 transportation 道路图层')
      return tile.replaceAll('{key}',encodeURIComponent(key))
    }).catch(error=>{manifest=null;throw error})
    return manifest
  }
  return {
    config,abort:()=>controller.abort(),
    async get(kind,level,col,row){
      if(config.mode!=='online'||!config[kinds[kind]].enabled)throw new Error('服务没有启用')
      const url=(await template(kind)).replaceAll('{z}',level).replaceAll('{x}',col).replaceAll('{y}',row)
      return request(url,signal,12*1024*1024)
    }
  }
}
