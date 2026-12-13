import {crc32} from './png.js'

async function unzip(bytes){
  const data=new DataView(bytes.buffer)
  const end=bytes.length-22
  if(end<0||data.getUint32(end,true)!==0x06054b50||data.getUint16(end+10,true)!==1)throw new Error('请解压后选取 cities15000.txt')
  const center=data.getUint32(end+16,true)
  const length=data.getUint32(center+24,true),method=data.getUint16(center+10,true)
  if(length>24000000||![0,8].includes(method))throw new Error('文件过大或 ZIP 压缩格式不支持')
  const start=30+data.getUint16(26,true)+data.getUint16(28,true)
  const body=bytes.subarray(start,start+data.getUint32(center+20,true))
  const output=new Uint8Array(length)
  if(method===0)output.set(body)
  else{
    const reader=new Blob([body]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
    let count=0
    while(true){
      const {value,done}=await reader.read()
      if(done)break
      if(count+value.length>length){await reader.cancel();throw new Error('城市库大小异常')}
      output.set(value,count);count+=value.length
    }
  }
  if(crc32(output)!==data.getUint32(center+16,true))throw new Error('ZIP 校验失败')
  return output
}
export async function parseCities(file){
  if(file.size>24000000)throw new Error('请选择小于 24 MB 的 cities15000 文件')
  let bytes=new Uint8Array(await file.arrayBuffer())
  if(bytes[0]===80&&bytes[1]===75)bytes=await unzip(bytes)
  const list=[]
  for(const line of new TextDecoder().decode(bytes).split('\n')){
    const fields=line.split('\t')
    if(fields.length<15||fields[6]!=='P'||!/^[A-Z]{2}$/.test(fields[8])||!fields[2])continue
    const lon=Number(fields[5]),lat=Number(fields[4])
    if(!(Math.abs(lon)<=180&&Math.abs(lat)<=85.0511))continue
    const aliases=[...new Set(fields[3].split(',').filter(name=>/^[\u3400-\u9fff]{2,12}$/.test(name)).map(name=>name.replace(/市$/,'')))]
    const city=fields[2].slice(0,100).toUpperCase()
    list.push({name:aliases.at(-1)||city,city,region:fields[8],lon,lat,population:+fields[14]||0,index:[city,...aliases].join('|').toLowerCase().replaceAll(' ','')})
  }
  if(!list.length)throw new Error('未发现 GeoNames 城市记录，请检查文件格式')
  return list.sort((first,second)=>second.population-first.population)
}
export async function cityStore(records){
  const database=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('tuyu-places',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('indexes')
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
  try{
    return await new Promise((resolve,reject)=>{
      const transaction=database.transaction('indexes',records?'readwrite':'readonly')
      const store=transaction.objectStore('indexes')
      const query=!records?store.get('cities'):records.length?store.put(records,'cities'):store.delete('cities')
      transaction.oncomplete=()=>resolve(query.result||[])
      transaction.onabort=()=>reject(transaction.error)
    })
  }finally{database.close()}
}
