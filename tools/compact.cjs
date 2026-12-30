// Build-time only. Never modify the source GLBs. The game already ships a meshopt decoder.
const {MeshoptEncoder:encoder,MeshoptDecoder:decoder}=require('meshoptimizer');
const ext='EXT_meshopt_compression';
function word(n){const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
const align=n=>Math.ceil(n/4)*4;
function animationOnly(doc){
  // Match character.js retarget(): only rotations and pelvis translations drive the rig.
  const accessors=[],views=[],ids=new Map(),indices=new Map();
  function keep(i){
    if(ids.has(i))return ids.get(i);
    const a=doc.accessors[i],v=a.bufferView;
    if(!indices.has(v))indices.set(v,views.push(doc.bufferViews[v])-1);
    ids.set(i,accessors.push({...a,bufferView:indices.get(v)})-1);
    return ids.get(i);
  }
  for(const anim of doc.animations){
    const samplers=[];
    anim.channels=anim.channels.filter(({target:t})=>t.path==='rotation'||(t.path==='translation'&&doc.nodes[t.node].name==='pelvis'));
    for(const ch of anim.channels){
      const s=anim.samplers[ch.sampler];
      ch.sampler=samplers.push({...s,input:keep(s.input),output:keep(s.output)})-1;
    }
    anim.samplers=samplers;
  }
  for(const n of doc.nodes){delete n.skin;delete n.mesh}
  delete doc.meshes; delete doc.skins; delete doc.materials;
  doc.accessors=accessors;doc.bufferViews=views;
}
function compact(file,buf){
  const anim=/^assets\/animations\/ual[12]\.glb$/.test(file);
  if(!anim&&!/^assets\/characters\/[^/]+\/model\.glb$/.test(file))return buf;
  const end=20+buf.readUInt32LE(12),doc=JSON.parse(buf.subarray(20,end)),data=buf.subarray(end+8);
  if(doc.buffers.length!==1||doc.extensionsUsed?.includes(ext))return buf;
  if(anim)animationOnly(doc);
  const blocks=[];
  let length=0,virtual=0;
  for(const v of doc.bufferViews){
    const offset=v.byteOffset||0,raw=data.subarray(offset,offset+v.byteLength);
    let bytes=raw;
    if(!anim&&v.byteStride&&v.byteStride%4===0&&raw.length%v.byteStride===0){
      const count=raw.length/v.byteStride;
      const encoded=encoder.encodeGltfBuffer(raw,count,v.byteStride,'ATTRIBUTES');
      if(encoded.length<raw.length){
        const check=Buffer.alloc(raw.length);
        decoder.decodeGltfBuffer(check,count,v.byteStride,encoded,'ATTRIBUTES');
        if(!check.equals(raw))throw Error('Vertex mismatch: '+file);
        bytes=encoded;
        v.extensions={...v.extensions,[ext]:{buffer:0,byteOffset:length,byteLength:bytes.length,byteStride:v.byteStride,count,mode:'ATTRIBUTES'}};
        v.buffer=1;v.byteOffset=virtual;virtual+=align(raw.length);
      }
    }
    if(bytes===raw)v.byteOffset=length;
    blocks.push(bytes,Buffer.alloc(align(bytes.length)-bytes.length));length+=align(bytes.length);
  }
  doc.buffers[0].byteLength=length;
  if(virtual){
    doc.buffers.push({byteLength:virtual,extensions:{[ext]:{fallback:true}}});
    for(const k of ['extensionsUsed','extensionsRequired'])(doc[k]??=[]).push(ext);
  }
  const json=Buffer.from(JSON.stringify(doc)),size=align(json.length);
  return Buffer.concat([buf.subarray(0,8),word(28+size+length),word(size),Buffer.from('JSON'),json,Buffer.alloc(size-json.length,32),word(length),Buffer.from('BIN\0'),...blocks]);
}
module.exports={compact,ready:Promise.all([encoder.ready,decoder.ready])};
