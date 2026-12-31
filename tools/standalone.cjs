// Rebuild the standalone private file using Node.js, esbuild and the vendored three.js.
const fs=require('fs'),path=require('path'),es=require('esbuild'),z=require('zlib');
const root=path.resolve(__dirname,'..');
const out=process.argv[2]||'Green-Valley.html';
const read=x=>fs.readFileSync(path.resolve(root,x),'utf8');
const b64=x=>fs.readFileSync(path.resolve(root,x)).toString('base64');
function visit(dir) {
 return fs.readdirSync(path.resolve(root,dir),{withFileTypes:true}).flatMap(f=>f.isDirectory()?visit(dir+'/'+f.name):[dir+'/'+f.name]);
}
const assets={};
const mime={mp3:'audio/mpeg',glb:'model/gltf-binary',gltf:'model/gltf+json',json:'application/json',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',bin:'application/octet-stream'};
const {compact,ready}=require('./compact.cjs');
async function pack(){
await ready;
for(const f of visit('assets')) {
 const ext=f.split('.').pop().toLowerCase();
 if(!mime[ext])continue;
 const buf=compact(f,fs.readFileSync(path.resolve(root,f)));
 const gz=z.gzipSync(buf,{level:9});
 const smaller=gz.length<buf.length*.95;
 assets[f]=[mime[ext],smaller,(smaller?gz:buf).toString('base64')];
}
}
const plugin={
 name:'private-assets',
 setup(build) {
  build.onLoad({filter:/[\\/]render[\\/]character\.js$/},()=>({contents:
    read('src/render/character.js').replace("new URL('../../assets/', import.meta.url).href","'file:///assets/'")
    .replace("const loader = new GLTFLoader();", `
import {gunzipSync} from 'three/addons/libs/fflate.module.js';
const urls = new Map();
export function localAsset(url){
 const s=String(url);
 if (/^(blob:|data:)/.test(s))return s;
 const key=decodeURIComponent(new URL(s, ASSETS).pathname).slice(1);
 if (urls.has(key))return urls.get(key);
 const stored=globalThis.__localGameData[key];
 if(!stored)throw Error('Bundled file missing '+key);
 const [mime,gzip,b64]=stored;
 let bytes;
 if(Uint8Array.fromBase64) bytes=Uint8Array.fromBase64(b64);
 else {const s64=atob(b64); bytes=new Uint8Array(s64.length);
 for(let i=0;i<s64.length;i++) bytes[i]=s64.charCodeAt(i);}
 const blob=new Blob([gzip ? gunzipSync(bytes) : bytes],{type:mime});
 const v=URL.createObjectURL(blob); urls.set(key,v);
 delete globalThis.__localGameData[key];return v;
}
globalThis.__soundAsset=localAsset;
const assetManager = new THREE.LoadingManager();
assetManager.setURLModifier(localAsset);
const loader = new GLTFLoader(assetManager);`)
    .replace("new THREE.TextureLoader()","new THREE.TextureLoader(assetManager)"),
    loader:'js'}));
  build.onLoad({filter:/[\\/]models[\\/](files|studio)\.js$/},({path:filename})=>({
    contents:"import { localAsset } from '../render/character.js'; const packagedFetch = url => fetch(localAsset(url));\n"+
      fs.readFileSync(filename,'utf8').replaceAll('import.meta.url',"'file:///src/models/files.js'").replaceAll('fetch(new URL(', 'packagedFetch(new URL('),loader:'js'}));
  build.onLoad({filter:/[\\/]render[\\/]roster-models\.js$/},()=>({contents:read('src/render/roster-models.js')
  .replace('import { ASSETS }',"import { ASSETS, localAsset }")
  .replaceAll('fetch(new URL(', 'fetch(localAsset(new URL(')
  .replaceAll('ASSETS))).json()', 'ASSETS)))).json()'),loader:'js'}));
 }
};
(async()=>{
 await pack();
 const bundle=await es.build({entryPoints:[root+'/src/main.js'],write:false,bundle:true,minify:true,format:'iife',legalComments:'inline',target:'es2022',plugins:[plugin],alias:{'three/addons':path.resolve(root,'vendor/three/addons'),'three':path.resolve(root,'vendor/three/three.module.min.js')}});
 const js=bundle.outputFiles[0].text;
 let doc=read('index.html').replace('<script src="vendor/peerjs/peerjs.min.js"></script>',()=>'<script>'+read('vendor/peerjs/peerjs.min.js').split('//# sourceMappingURL=')[0]+'\n</script>');
 const css=read('styles.css')+'\n'+read('src/models/studio.css').replace('./hills.svg','data:image/svg+xml;base64,'+b64('src/models/hills.svg'))+'\n'+read('vendor/fonts/offline.css').replace(/url\("([^"]+)"\)/g,(m,url)=>'url("data:font/woff2;base64,'+b64('vendor/fonts/'+url)+'")');
 const licenses=read('ROSTER-CREDITS.md')+'\n'+[...visit('assets'),...visit('vendor')].filter(f=>/license/i.test(f)).map(f=>f+'\n'+read(f)).join('\n\n');
 doc=doc.replace(/<link rel="stylesheet"[\s\S]*?<\/script>/,()=>'<style>'+css+'</style>')
 .replace(/<script type="module"[\s\S]*?<\/script>/,()=>'<script>globalThis.__localGameData='+JSON.stringify(assets)+';'+js.replace(/<\/script/gi,'<\\/script')+'</script>')
 .replace('</body>',()=>'<script type="text/plain" id="credits">'+licenses.replace(/<\/script/gi,'<\\/script')+'</script></body>');
 fs.writeFileSync(out,doc);
 console.log('Bundled',Object.keys(assets).length,'files',doc.length);
})().catch(e=>{console.error(e);process.exit(1)});
