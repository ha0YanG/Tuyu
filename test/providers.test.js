import test from 'node:test'
import assert from 'node:assert/strict'
import {blankKeys,createProvider,credits,preset,readConfig,validateConfig,validateLayer,eox2016} from '../providers.js'
import {layoutCredits,paintCredits} from '../attribution.js'
import {withCredits,crc32} from '../png.js'

test('新环境仅加载虚构演示，禁止取图',async t=>{
  const storage=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>null}})
  t.after(()=>{if(storage)Object.defineProperty(globalThis,'localStorage',storage);else delete globalThis.localStorage})
  const network=t.mock.method(globalThis,'fetch',()=>{throw new Error('unexpected request')})
  const config=readConfig()
  assert.equal(config.mode,'demo')
  assert.equal(config.satellite.enabled,false)
  assert.equal(config.satellite.url,'')
  const provider=createProvider(config,blankKeys())
  await assert.rejects(provider.get('map',12,3430,1673),/没有启用/)
  assert.equal(network.mock.callCount(),0)
})

test('配置只保留支持的字段，密钥只能作为占位参数',()=>{
  const copy=structuredClone(preset)
  copy.vector.key='test-only'
  copy.unexpected=true
  assert.deepEqual(validateConfig(copy),preset)
  const vector={...preset.vector,type:'mvt',url:'https://example.org/{z}/{x}/{y}.pbf'}
  for(const url of [vector.url.replace('https:','http:'),vector.url+'?key=test-only',vector.url.replace('{y}','1')]){
    assert.throws(()=>validateLayer('map',{...vector,url}))
  }
  assert.throws(()=>validateLayer('map',{...vector,enabled:false}))
  assert.throws(()=>validateLayer('sat',{enabled:true,type:'xyz',url:'https://tiles.maps.eox.at/{z}/{x}/{y}.jpg',attribution:'EOX'}),/署名/)
})

test('直连瓦片使用本次密钥，不发送 Cookie 或跟随跳转',async t=>{
  const network=t.mock.method(globalThis,'fetch',async()=>new Response(new Uint8Array([1])))
  const vector={...preset.vector,type:'mvt',url:'https://example.org/{z}/{x}/{y}?token={key}'}
  const config=validateConfig({...preset,vector})
  await assert.rejects(createProvider(config,blankKeys()).get('map',3,2,1),/API Key/)
  await createProvider(config,{...blankKeys(),map:'a+b'}).get('map',3,2,1)
  assert.equal(network.mock.callCount(),1)
  const [url,options]=network.mock.calls[0].arguments
  assert.equal(url,'https://example.org/3/2/1?token=a%2Bb')
  assert.equal(options.credentials,'omit')
  assert.equal(options.redirect,'error')
  assert.equal(options.referrerPolicy,'no-referrer')
  assert.equal(config.vector.url,vector.url)
})

test('TileJSON 不自动转向其他站点',async t=>{
  const network=t.mock.method(globalThis,'fetch',async()=>Response.json({tiles:['https://example.org/{z}/{x}/{y}']}))
  await assert.rejects(createProvider(preset,blankKeys()).get('map',3,2,1),/其他域名/)
  assert.equal(network.mock.callCount(),1)
})

test('署名随实际图层变化，保留自定义影像支持',()=>{
  const view={terrain:80,texture:60}
  const sat={enabled:true,type:'xyz',url:'https://example.org/{z}/{x}/{y}.png',attribution:'自有影像'}
  const config=validateConfig({...preset,satellite:sat})
  assert.deepEqual(credits(config,view,new Set()),[preset.vector.attribution,preset.terrain.attribution,sat.attribution])
  assert.deepEqual(credits(config,view,new Set(['sat','dem'])),[preset.vector.attribution])
  assert.deepEqual(credits(preset,{...view,terrain:0},new Set()),[preset.vector.attribution])
})

test('EOX 旧配置自动补齐画面署名，隐藏影像后保留路网选择',()=>{
  const config=validateConfig({...preset,satellite:{...eox2016,visible:false,attribution:'旧配置'}})
  const view={terrain:88,texture:86}
  assert.equal(config.satellite.visible,true)
  assert.deepEqual(credits(config,view,new Set(),true),['EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)'])
  assert.ok(credits(config,view,new Set()).includes(eox2016.attribution))
  config.vector.visible=true
  assert.deepEqual(credits(config,view,new Set(['sat']),true),['© OpenMapTiles.org © OpenStreetMap openstreetmap.org/copyright'])
  assert.deepEqual(credits(config,{...view,texture:0},new Set(),true),['© OpenMapTiles.org © OpenStreetMap openstreetmap.org/copyright'])
  assert.equal(credits(config,view,new Set()).length,3)
  assert.deepEqual(credits({...config,mode:'demo'},view,new Set(),true),[])
})

test('署名在手机、横屏和手表预设的四角均不被裁切，超长署名提示调整',()=>{
  const ctx={measureText(text){return {width:parseInt(this.font.split(' ')[1])*text.length*.57}}}
  for(const dim of [[1890,4096],[4096,2304],[272,340]]){
    for(const x of [0,100])for(const y of [0,100]){
      const box=layoutCredits(ctx,[eox2016.attribution],dim,{x,y,size:100})
      assert.ok(!box.overflow&&box.left>0&&box.top>0)
      assert.ok(box.left+box.wide<dim[0]&&box.top+box.tall<dim[1])
      assert.equal(box.lines.join('').replaceAll(' ',''),eox2016.attribution.replaceAll(' ',''))
    }
  }
  assert.ok(layoutCredits(ctx,['a'.repeat(1800)],[272,340],{x:0,y:0,size:200}).overflow)
  const watch=size=>layoutCredits(ctx,['来源'],[272,340],{x:0,y:0,size}).size
  assert.ok(watch(70)<watch(100)&&watch(100)<watch(145))
})

test('PNG 含可校验的中英文版权和 XMP 字段，正文像素数据不变',async()=>{
  const input=new Blob([new Uint8Array(33),'original IDAT'])
  const output=await withCredits(input,['测试 & <A>']).arrayBuffer()
  const bytes=new Uint8Array(output),data=new DataView(output)
  const decoder=new TextDecoder()
  let offset=33
  for(const expected of ['Copyright\0\0\0\0\0测试 & <A>','测试 &amp; &lt;A&gt;']){
    const length=data.getUint32(offset)
    const block=bytes.subarray(offset+4,offset+8+length)
    assert.equal(crc32(block),data.getUint32(offset+8+length))
    assert.ok(decoder.decode(block).includes(expected))
    offset+=length+12
  }
  assert.equal(decoder.decode(bytes.subarray(offset)),'original IDAT')
})

test('仅精简原样预设的画面署名，保留自定义声明和元数据中的完整链接',()=>{
  const config=structuredClone(preset),view={terrain:80,texture:60},missing=new Set()
  config.terrain.visible=true
  config.vector.visible=true
  assert.deepEqual(credits(config,view,missing,true),[
    '© OpenMapTiles.org © OpenStreetMap openstreetmap.org/copyright','Mapzen · USGS / NOAA'
  ])
  assert.deepEqual(credits(config,view,missing),[preset.vector.attribution,preset.terrain.attribution])
  const legacy={...config.vector,attribution:preset.vector.attribution.replace(' https://openmaptiles.org/','')}
  assert.equal(credits({...config,vector:legacy},view,missing,true)[0],credits(config,view,missing,true)[0])
  config.terrain.attribution+=' · © Kartverket'
  config.vector.url='https://example.org/planet'
  assert.deepEqual(credits(config,view,missing,true),[config.vector.attribution,config.terrain.attribution])
})

test('多行署名共用中心线，深浅底色都只绘制文字和描边',()=>{
  const fills=[],strokes=[]
  const context={
    canvas:{width:945,height:2048},measureText:text=>({width:text.length*20}),
    save(){},restore(){},scale(){},
    strokeText(...args){strokes.push(args)},
    fillText(...args){fills.push(args);assert.equal(this.textAlign,'center')}
  }
  const lines=credits({...preset,satellite:eox2016},{texture:80},new Set(),true)
  const box=layoutCredits(context,lines,[1890,4096],{x:50,y:100,size:100})
  assert.equal(box.lines.length,2)
  assert.equal(box.lines.join(' '),lines[0])
  for(const paper of [true,false]){
    paintCredits(context,box,paper)
    assert.equal(context.fillStyle,paper?'#191c21':'#fff')
  }
  assert.equal(fills.length,4)
  assert.deepEqual(strokes,fills)
  for(const [,x] of fills)assert.equal(x,945)
})
