import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createRequire} from 'node:module'
import {dirname,join} from 'node:path'
const require=createRequire(import.meta.url)
const read=path=>readFileSync(path,'utf8')
const libraries=[read('LICENSE'),...['@mapbox/vector-tile','@mapbox/point-geometry','pbf'].map(name=>{
  const file=name==='@mapbox/vector-tile'?'LICENSE.txt':'LICENSE'
  return name+'\n'+read(join(dirname(require.resolve(name)),file))
})].join('\n').replaceAll('&','&amp;').replaceAll('<','&lt;')
const code=(await build({entryPoints:['app.js'],bundle:true,write:false,format:'iife',target:'es2021',minify:true})).outputFiles[0].text
const html=read('index.html').replace('/*STYLE*/',()=>read('style.css')+'\n'+read('services.css')).replace('/*CODE*/',()=>code).replace('LIBRARY-LICENSES',()=>libraries)
mkdirSync('dist',{recursive:true})
writeFileSync('dist/图屿-可配置版.html',html)
console.log('dist/图屿-可配置版.html',Buffer.byteLength(html),'bytes')
