import {build} from 'esbuild'
import {readFileSync as read,writeFileSync,mkdirSync} from 'node:fs'
const js=(await build({entryPoints:['src/game.js'],bundle:true,write:false,minify:true,target:'es2020'})).outputFiles[0].text
const html=read('src/index.html','utf8').replace('/*CSS*/',()=>read('src/style.css','utf8')).replace('/*JS*/',()=>js.replaceAll('</script','<\\/script'))
const assets={'/cover.webp':['image/webp',read('src/cover.webp','base64')]}
for(const [family,weight] of [['teko',700],['barlow-condensed',600]])
  assets['/'+family]=['font/woff2',read('node_modules/@fontsource/'+family+'/files/'+family+'-latin-'+weight+'-normal.woff2','base64')]
mkdirSync('worker',{recursive:true})
writeFileSync('worker/index.js',read('src/server.js','utf8')+'\nexport default handler('+JSON.stringify(html)+','+JSON.stringify(assets)+')')
