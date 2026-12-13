const utf8=new TextEncoder()

export function crc32(data){
  let crc=0xffffffff
  for(const value of data){
    crc^=value
    for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
  }
  return ~crc>>>0
}

function pngChunk(type,data){
  const bytes=new Uint8Array(data.length+12)
  const fields=new DataView(bytes.buffer)
  fields.setUint32(0,data.length)
  bytes.set(utf8.encode(type),4)
  bytes.set(data,8)
  fields.setUint32(bytes.length-4,crc32(bytes.subarray(4,-4)))
  return bytes
}

export function withCredits(png,sources){
  const rights=sources.join(' | ')
  const escaped=rights.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const copyright=/[^\x00-\xff]/.test(rights)
    ?pngChunk('iTXt',utf8.encode('Copyright\0\0\0\0\0'+rights))
    :pngChunk('tEXt',Uint8Array.from('Copyright\0'+rights,char=>char.charCodeAt(0)))
  const xmp=`<x:xmpmeta xmlns:x="adobe:ns:meta/">
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:rights><rdf:Alt><rdf:li xml:lang="x-default">${escaped}</rdf:li></rdf:Alt></dc:rights>
</rdf:Description></rdf:RDF></x:xmpmeta>`
  const metadata=utf8.encode('XML:com.adobe.xmp\0\0\0\0\0'+xmp)
  const headerEnd=8+12+13
  return new Blob([png.slice(0,headerEnd),copyright,pngChunk('iTXt',metadata),png.slice(headerEnd)],{type:'image/png'})
}
