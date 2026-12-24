// Real browser + bundled GLTFLoader; fixtures are generated glTF 2.0 GLBs, not Blender exports.
const {chromium}=require('playwright');
const sharp=require('sharp');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');

function fixture(png,jpeg,mutate=()=>{}){
 const chunks=[];let offset=0;
 function add(data){let bytes=Buffer.from(data.buffer||data,data.byteOffset||0,data.byteLength);let start=offset;chunks.push(bytes);offset+=bytes.length;let pad=(4-offset%4)%4;if(pad){chunks.push(Buffer.alloc(pad));offset+=pad}return {buffer:0,byteOffset:start,byteLength:bytes.length}}
 const pos=add(new Float32Array([-1,-1,0,1,-1,0,0,1,0,0,0,1]));
 const uv=add(new Float32Array([0,0,1,0,.5,1,.5,.5]));
 const indices=add(new Uint16Array([0,1,2,0,3,1,1,3,2,2,3,0]));
 const a=add(png),b=add(jpeg);
 const j={asset:{version:'2.0',generator:'synthetic browser test'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0,TEXCOORD_0:1},indices:2,material:0}]}],buffers:[{byteLength:offset}],bufferViews:[pos,uv,indices,a,b],accessors:[{bufferView:0,componentType:5126,count:4,type:'VEC3',min:[-1,-1,0],max:[1,1,1]},{bufferView:1,componentType:5126,count:4,type:'VEC2'},{bufferView:2,componentType:5123,count:12,type:'SCALAR'}],images:[{bufferView:3,mimeType:'image/png'},{bufferView:4,mimeType:'image/jpeg'}],textures:[{source:0},{source:1}],materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:.7},emissiveTexture:{index:1},emissiveFactor:[.2,.2,.2]}]};
 mutate(j);
 const bin=Buffer.concat(chunks),json=Buffer.from(JSON.stringify(j)),jp=Buffer.alloc((json.length+3)&~3,32);json.copy(jp);
 const out=Buffer.alloc(28+jp.length+bin.length);out.writeUInt32LE(0x46546c67,0);out.writeUInt32LE(2,4);out.writeUInt32LE(out.length,8);out.writeUInt32LE(jp.length,12);out.writeUInt32LE(0x4e4f534a,16);jp.copy(out,20);out.writeUInt32LE(bin.length,20+jp.length);out.writeUInt32LE(0x004e4942,24+jp.length);bin.copy(out,28+jp.length);return out;
}
(async()=>{
 const png=await sharp({create:{width:4,height:4,channels:3,background:'#ff1800'}}).png().toBuffer();
 const jpeg=await sharp({create:{width:4,height:4,channels:3,background:'#20f030'}}).jpeg().toBuffer();
 const source=fs.readFileSync(path.join(__dirname,'..','index.html'));
 assert(source.includes(fs.readFileSync(path.join(__dirname,'..','src','three-editor.js'))),'embedded source differs');
 const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(source)});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try {
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/local/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const context=await browser.newContext(),p=await context.newPage();const requests=[],errors=[];
  p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(`http://127.0.0.1:${server.address().port}/`))requests.push(r.url())});
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',route=>{let u=route.request().url();return /^https?:/.test(u)&&!u.startsWith(`http://127.0.0.1:${server.address().port}/`)?route.abort():route.continue()});
  await p.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded'});
  await p.evaluate(()=>{const proto=Hand3DLib.GLTFLoader.prototype,original=proto.parse;proto.parse=function(data,path,onLoad,onError){return original.call(this,data,path,gltf=>{window.testGLTF=gltf;onLoad(gltf)},onError)}});
  const input=p.locator('#modelFile');
  async function upload(buf,expected){await input.setInputFiles({name:'test.glb',mimeType:'model/gltf-binary',buffer:buf});await p.waitForFunction(text=>document.querySelector('#status').textContent.includes(text),expected,{timeout:15000});const status=await p.locator('#status').innerText();assert(status.includes(expected),status)}
  const names=['KHR_materials_emissive_strength','KHR_materials_ior','KHR_materials_clearcoat','KHR_materials_transmission','KHR_materials_volume','KHR_materials_specular','KHR_materials_sheen','KHR_texture_transform'];
  const physical=fixture(png,jpeg,j=>{j.extensionsUsed=names;j.extensionsRequired=['KHR_texture_transform'];j.materials[0].pbrMetallicRoughness.baseColorTexture.extensions={KHR_texture_transform:{offset:[.1,.2],scale:[.5,.5]}};j.materials[0].extensions={KHR_materials_emissive_strength:{emissiveStrength:2},KHR_materials_ior:{ior:1.4},KHR_materials_clearcoat:{clearcoatFactor:.6,clearcoatTexture:{index:0}},KHR_materials_transmission:{transmissionFactor:.3,transmissionTexture:{index:1}},KHR_materials_volume:{thicknessFactor:.2,thicknessTexture:{index:0}},KHR_materials_specular:{specularFactor:.8,specularColorTexture:{index:1}},KHR_materials_sheen:{sheenColorFactor:[.5,.4,.3],sheenRoughnessFactor:.5,sheenColorTexture:{index:0}}}});
  await upload(physical,'3D-модель добавлена.');
  const material=await p.evaluate(()=>{let mesh;testGLTF.scene.traverse(o=>{if(o.isMesh)mesh=o});let m=mesh.material;function pixel(t){let c=document.createElement('canvas');c.width=c.height=4;c.getContext('2d').drawImage(t.image,0,0);return [...c.getContext('2d').getImageData(0,0,1,1).data]};return {type:m.type,base:pixel(m.map),emissive:pixel(m.emissiveMap),offset:m.map.offset.toArray(),clearcoat:m.clearcoat,clearcoatMap:!!m.clearcoatMap,transmission:m.transmission,transmissionMap:!!m.transmissionMap,thickness:m.thickness,thicknessMap:!!m.thicknessMap,ior:m.ior,specularIntensity:m.specularIntensity,specularColorMap:!!m.specularColorMap,sheen:m.sheen,sheenColorMap:!!m.sheenColorMap,emissiveIntensity:m.emissiveIntensity}});
  assert.equal(material.type,'MeshPhysicalMaterial');assert(material.base[0]>200&&material.base[1]<80);assert(material.emissive[1]>180&&material.emissive[0]<80);assert(Math.abs(material.offset[0]-.1)<1e-5);assert(Math.abs(material.offset[1]-.2)<1e-5);for(const k of ['clearcoatMap','transmissionMap','thicknessMap','specularColorMap','sheenColorMap'])assert(material[k],k);for(const [k,v] of Object.entries({clearcoat:.6,transmission:.3,thickness:.2,ior:1.4,specularIntensity:.8,sheen:1,emissiveIntensity:2}))assert(Math.abs(material[k]-v)<1e-5,`${k}: ${material[k]}`);
  await upload(fixture(png,jpeg,j=>{j.extensionsUsed=['KHR_materials_unlit'];j.materials[0].extensions={KHR_materials_unlit:{}}}),'3D-модель добавлена.');
  assert.equal(await p.evaluate(()=>{let type;testGLTF.scene.traverse(o=>{if(o.isMesh)type=o.material.type});return type}),'MeshBasicMaterial');
  const bad=[
   ['external buffer',j=>j.buffers[0].uri='https://example.org/a.bin','Внешние и data-ресурсы'],
   ['external image',j=>j.images[0].uri='https://example.org/image.png','Внешние и data-ресурсы'],
   ['data image',j=>j.images[0].uri='data:image/png;base64,AA==','Внешние и data-ресурсы'],
   ...['KHR_draco_mesh_compression','EXT_meshopt_compression','KHR_texture_basisu','UNKNOWN_ext'].map(name=>[name,j=>{j.extensionsUsed=[name]},'Неподдерживаемое расширение']),
   ['wrong extension location',j=>{j.extensionsUsed=['KHR_materials_unlit'];j.nodes[0].extensions={KHR_materials_unlit:{}}},'Неподдерживаемое расширение'],
   ['nested unapproved extension',j=>{j.extensionsUsed=['KHR_materials_unlit'];j.materials[0].extensions={KHR_materials_unlit:{extensions:{EXT_unknown:{uri:'https://example.org/a'}}}}},'Неподдерживаемое расширение'],
   ['undeclared extension',j=>j.materials[0].extensions={KHR_materials_unlit:{}},'Неподдерживаемое расширение'],
   ['required but unused',j=>j.extensionsRequired=['KHR_materials_unlit'],'Некорректный список'],
   ['animation',j=>j.animations=[{}],'Анимация и скелеты'],['skin',j=>j.skins=[{}],'Анимация и скелеты'],
   ['morph',j=>j.meshes[0].primitives[0].targets=[{}],'Морфинг'],
   ['count',j=>j.accessors[0].count=500001,'слишком сложная'],
   ['total count',j=>j.accessors.push(...Array.from({length:4},()=>({count:400000}))),'слишком сложная'],
   ['nodes',j=>j.nodes=Array.from({length:2001},()=>({})),'слишком сложная'],
   ['images',j=>j.images=Array.from({length:17},()=>({bufferView:3,mimeType:'image/png'})),'слишком сложная'],
   ['buffer bounds',j=>j.bufferViews[3].byteLength=9999999,'Некорректный диапазон'],
   ['cycle',j=>j.nodes[0].children=[0],'Некорректная иерархия'],
   ['non-PNG/JPEG',j=>j.images[0].mimeType='image/webp','PNG/JPEG']
  ];
  for(const [label,mutate,expected] of bad){await upload(fixture(png,jpeg,mutate),expected);assert.equal(await p.evaluate(()=>state.decs.filter(d=>d.type==='model3d').length),2,label)}
  const huge=Buffer.from(png);huge.writeUInt32BE(4097,16);await upload(fixture(huge,jpeg),'Текстура слишком большая');
  const bigImage=Buffer.concat([png,Buffer.alloc(8*1024*1024)]);await upload(fixture(bigImage,jpeg),'Текстура больше 8 МБ');
  await upload(Buffer.alloc(15*1024*1024+1),'GLB должен быть размером до 15 МБ');
  await p.reload();await p.waitForFunction(()=>state.decs.filter(d=>d.type==='model3d').length===2&&state.decs.filter(d=>d.type==='model3d').every(d=>decoMedia.has(d.id)),null,{timeout:15000});
  assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  console.log('Generated textured GLBs, supported materials, rejection limits, zero external requests, restore: OK');
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
