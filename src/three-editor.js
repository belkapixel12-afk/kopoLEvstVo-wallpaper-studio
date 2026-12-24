// Genuine 3D decorations. Three.js is bundled into index.html for offline use.
// The existing wallpaper renderer is still 2D; its hands are raster artwork.
{
 const {THREE,GLTFLoader}=window.Hand3DLib;
 const scenes=new Map(), loading=new Set(); let renderer;
 const ui=document.createElement('div');
 ui.innerHTML=`<div class="smalltitle">3D-модели (WebGL)</div>
 <p class="hint">Руки остаются 2D. Модели — отдельные 3D-объекты. Для управления выбери модель в списке декора.</p>
 <button type="button" id="add3d">+ 3D-узел</button>
 <div class="field"><label for="modelFile">Своя модель GLB (до 15 МБ)</label><input id="modelFile" type="file" accept=".glb,model/gltf-binary"></div>
 <p class="hint">Только автономный статический GLB без внешних ресурсов, анимации, скелетов и сжатия; встроенные текстуры PNG/JPEG. Поддерживаются некоторые расширения материалов. Файлы остаются на устройстве.</p>
 <p class="hint">Blender: File → Export → glTF 2.0 → glTF Binary (.glb); используйте PNG/JPEG в материале и выключите Animation и сжатие. Текстуры встраиваются в GLB.</p>
 <div id="modelControls" hidden>
 <div class="field"><label for="modelTexture">Текстура модели (PNG/JPEG, до 8 МБ)</label><input id="modelTexture" type="file" accept="image/png,image/jpeg"></div>
 <div class="field"><label for="rotX">Поворот X <output id="rotXOut"></output></label><input id="rotX" type="range" min="-180" max="180" step="1"></div>
 <div class="field"><label for="rotY">Поворот Y <output id="rotYOut"></output></label><input id="rotY" type="range" min="-180" max="180" step="1"></div>
 <div class="field"><label for="rotZ">Поворот Z <output id="rotZOut"></output></label><input id="rotZ" type="range" min="-180" max="180" step="1"></div>
 <div id="rotatePad" tabindex="0" role="application" aria-label="Поворот модели перетаскиванием" style="touch-action:none;user-select:none;min-height:90px;display:grid;place-items:center;border:1px solid var(--line);border-radius:8px;cursor:grab">Вращай одним пальцем или мышью ↔ ↕</div>
 <div class="field"><label for="modelParent">Закрепить позицию относительно модели</label><select id="modelParent"></select></div>
 <p class="hint">Связь сохраняет смещение при перемещении родителя; поворот и масштаб не наследуются. Дочернюю модель нельзя двигать отдельно, пока она закреплена.</p></div>
 <p class="hint" id="modelExportHint">PNG, HEIC, GIF и видео содержат 3D в выбранном ракурсе. Для экспорта модель растрируется до 768 × 768 px; автономный HTML содержит статичный снимок, а не редактируемую 3D-сцену. Web-обои Wallpaper Engine не поддерживаются на Android.</p>`;
 $('decoList').closest('.field').before(ui);
 const $3=id=>document.getElementById(id), model=d=>d&&d.type==='model3d';
 function webgl(){if(renderer)return renderer;try{renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(1);renderer.setSize(768,768,false);renderer.setClearColor(0,0);renderer.outputColorSpace=THREE.SRGBColorSpace;return renderer}catch(e){throw Error('WebGL недоступен в этом браузере или на устройстве.')}}
 function dispose(root){root.traverse(o=>{if(o.geometry)o.geometry.dispose();for(const m of (Array.isArray(o.material)?o.material:[o.material]))if(m){for(const v of Object.values(m))if(v&&v.isTexture)v.dispose();m.dispose()}})}
 function makeScene(id,object){
  const box=new THREE.Box3().setFromObject(object), size=new THREE.Vector3(), center=new THREE.Vector3();box.getSize(size);box.getCenter(center);
  const max=Math.max(size.x,size.y,size.z);if(!Number.isFinite(max)||max<1e-8||!Number.isFinite(center.x+center.y+center.z))throw Error('Пустая модель или некорректные размеры.');
  object.position.sub(center);const group=new THREE.Group();group.add(object);group.scale.setScalar(2/max);
  const scene=new THREE.Scene();scene.add(group,new THREE.AmbientLight(0xffffff,1.4));const light=new THREE.DirectionalLight(0xffffff,2);light.position.set(4,5,7);scene.add(light);
  const camera=new THREE.OrthographicCamera(-1.7,1.7,1.7,-1.7,.1,20);camera.position.set(0,0,6);camera.lookAt(0,0,0);
  const image=document.createElement('canvas');image.width=image.height=768;scenes.set(id,{scene,group,camera,image});
 }
 function redraw(d){const s=scenes.get(d.id);if(!s)return;let r=webgl();s.group.rotation.set(...['rotX','rotY','rotZ'].map(k=>THREE.MathUtils.degToRad(Number(d[k])||0)));r.render(s.scene,s.camera);const c=s.image.getContext('2d');c.clearRect(0,0,768,768);c.drawImage(r.domElement,0,0);decoMedia.set(d.id,{w:768,h:768,duration:1e12,frames:[{image:s.image,end:1e12}]});}
 // Only material extensions implemented by the bundled loader; never permit codecs,
 // external resources or extensions attached to other glTF objects.
 const materialExtensions={
  KHR_materials_unlit:[], KHR_materials_emissive_strength:[], KHR_materials_ior:[],
  KHR_materials_clearcoat:['clearcoatTexture','clearcoatRoughnessTexture','clearcoatNormalTexture'],
  KHR_materials_transmission:['transmissionTexture'], KHR_materials_volume:['thicknessTexture'],
  KHR_materials_specular:['specularTexture','specularColorTexture'],
  KHR_materials_sheen:['sheenColorTexture','sheenRoughnessTexture']
 };
 const transformExtension='KHR_texture_transform';
 function checkExtensions(json){
  const allowed=new Set([...Object.keys(materialExtensions),transformExtension]);
  for(const key of ['extensionsUsed','extensionsRequired']){
   if(json[key]!==undefined&&(!Array.isArray(json[key])||json[key].some(x=>typeof x!=='string'||!allowed.has(x))))throw Error('Неподдерживаемое расширение GLB.');
  }
  const used=new Set(json.extensionsUsed||[]);
  if((json.extensionsRequired||[]).some(x=>!used.has(x)))throw Error('Некорректный список расширений GLB.');
  const locations=new WeakMap();
  function permit(obj,names){if(obj&&typeof obj==='object'&&!Array.isArray(obj))locations.set(obj,new Set(names))}
  function texture(info){permit(info,[transformExtension])}
  for(const m of json.materials||[]){
   permit(m,Object.keys(materialExtensions));
   for(const key of ['normalTexture','occlusionTexture','emissiveTexture'])texture(m[key]);
   for(const key of ['baseColorTexture','metallicRoughnessTexture'])texture(m.pbrMetallicRoughness?.[key]);
   for(const [name,keys] of Object.entries(materialExtensions))for(const key of keys)texture(m.extensions?.[name]?.[key]);
  }
  const pending=[json];
  while(pending.length){
   const obj=pending.pop();if(!obj||typeof obj!=='object')continue;
   for(const [key,value] of Object.entries(obj)){
    if(key==='extensions'){
     if(!locations.has(obj))throw Error('Неподдерживаемое расширение GLB.');
     if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Некорректное расширение GLB.');
     for(const [name,extension] of Object.entries(value)){
      if(!locations.get(obj)?.has(name)||!used.has(name)||!extension||typeof extension!=='object'||Array.isArray(extension))throw Error('Неподдерживаемое расширение GLB.');
     }
    }
    if(value&&typeof value==='object')pending.push(value);
   }
  }
 }
 // Reject external URLs and unsupported extensions before GLTFLoader sees input.
 async function parseGLB(file){
  if(file.size>15*1024*1024||file.size<20)throw Error('GLB должен быть размером до 15 МБ.');
  let buf=await file.arrayBuffer(),v=new DataView(buf);if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==buf.byteLength)throw Error('Ожидается корректный GLB 2.0.');
  const len=v.getUint32(12,true);if(v.getUint32(16,true)!==0x4e4f534a||len>buf.byteLength-20)throw Error('Повреждённый GLB.');
  let json;try{json=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,20,len)))}catch(e){throw Error('Некорректный JSON модели.');}
  if(json.animations?.length||json.skins?.length)throw Error('Анимация и скелеты GLB пока не поддерживаются.');
  checkExtensions(json);
  if((json.buffers||[]).some(b=>b.uri!==undefined)||(json.images||[]).some(i=>i.uri!==undefined))throw Error('Внешние и data-ресурсы в GLB запрещены.');
  if((json.meshes||[]).some(m=>(m.primitives||[]).some(p=>p.targets?.length)))throw Error('Морфинг GLB не поддерживается.');
  if((json.accessors||[]).some(a=>!Number.isSafeInteger(a.count)||a.count<0||a.count>500000)||(json.accessors||[]).length>1000||(json.accessors||[]).reduce((n,a)=>n+a.count,0)>1500000||(json.nodes||[]).length>2000||(json.images||[]).length>16)throw Error('Модель слишком сложная.');
  const binStart=20+len;if(binStart+8>buf.byteLength||v.getUint32(binStart+4,true)!==0x004e4942||binStart+8+v.getUint32(binStart,true)!==buf.byteLength)throw Error('Ожидается один встроенный BIN-блок.');
  if((json.buffers||[]).length!==1||!Number.isSafeInteger(json.buffers[0].byteLength)||json.buffers[0].byteLength>v.getUint32(binStart,true))throw Error('Некорректный буфер модели.');
  for(const view of json.bufferViews||[]){let offset=view.byteOffset||0;if(view.buffer!==0||!Number.isSafeInteger(offset)||!Number.isSafeInteger(view.byteLength)||offset<0||view.byteLength<0||offset+view.byteLength>json.buffers[0].byteLength)throw Error('Некорректный диапазон буфера.')}
  const nodes=json.nodes||[], visited=new Set(),stack=new Set();function visit(i){if(!Number.isInteger(i)||i<0||i>=nodes.length||stack.has(i))throw Error('Некорректная иерархия модели.');if(visited.has(i))return;stack.add(i);for(const c of nodes[i].children||[])visit(c);stack.delete(i);visited.add(i)}for(let i=0;i<nodes.length;i++)visit(i);
  for(const im of json.images||[]){let bv=json.bufferViews?.[im.bufferView];if(!bv||bv.buffer!==0||!['image/png','image/jpeg'].includes(im.mimeType))throw Error('Разрешены только встроенные PNG/JPEG.');let start=binStart+8+(bv.byteOffset||0),end=start+bv.byteLength;if(start<binStart+8||end>buf.byteLength)throw Error('Повреждённая текстура.');let b=new Blob([buf.slice(start,end)],{type:im.mimeType});await checkImage(b);}
  const manager=new THREE.LoadingManager();manager.setURLModifier(url=>{if(!url.startsWith('blob:'))throw Error('Внешние ресурсы запрещены.');return url});
  const gltf=await new Promise((resolve,reject)=>new GLTFLoader(manager).parse(buf,'',resolve,reject));return gltf.scene;
 }
 async function checkImage(blob){
  if(blob.size>8*1024*1024)throw Error('Текстура больше 8 МБ.');let bytes=new Uint8Array(await blob.arrayBuffer()),w=0,h=0;
  if(bytes.length>=24&&bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71){let v=new DataView(bytes.buffer);w=v.getUint32(16);h=v.getUint32(20)}
  else if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255){let i=2;while(i+8<bytes.length){if(bytes[i++]!==255)break;let marker=bytes[i++];while(marker===255)marker=bytes[i++];if(marker===216||marker===217||marker===1)continue;let len=(bytes[i]<<8)|bytes[i+1];if(len<2||i+len>bytes.length)break;if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)){h=(bytes[i+3]<<8)|bytes[i+4];w=(bytes[i+5]<<8)|bytes[i+6];break}i+=len}}
  if(!w||!h)throw Error('Разрешены только корректные PNG/JPEG.');if(w>4096||h>4096||w*h>16777216)throw Error('Текстура слишком большая (максимум 4096 × 4096).');let bitmap=await createImageBitmap(blob);try{if(bitmap.width!==w||bitmap.height!==h)throw Error('Некорректные размеры текстуры.')}finally{bitmap.close()}
 }
 async function applyTexture(id,blob){await checkImage(blob);const s=scenes.get(id);if(!s)throw Error('Модель ещё не загружена.');const bitmap=await createImageBitmap(blob), texture=new THREE.CanvasTexture(bitmap);texture.flipY=false;texture.colorSpace=THREE.SRGBColorSpace;let meshes=0;s.group.traverse(o=>{if(!o.isMesh)return;meshes++;const mats=Array.isArray(o.material)?o.material:[o.material];o.material=mats.map(m=>{const n=m.clone();n.map=texture;if(n.color)n.color.set(0xffffff);n.needsUpdate=true;return n});if(o.material.length===1)o.material=o.material[0]});if(!meshes){bitmap.close();texture.dispose();throw Error('В модели нет поверхности для текстуры.')}s.textureBitmap=bitmap;}
 async function create(d,blob,texture){webgl();let object;if(blob)object=await parseGLB(blob);else object=new THREE.Mesh(new THREE.TorusKnotGeometry(.65,.23,120,20),new THREE.MeshStandardMaterial({color:0xb8a17f,roughness:.6,metalness:.12}));try{makeScene(d.id,object);if(texture)await applyTexture(d.id,texture);redraw(d)}catch(e){dispose(object);scenes.delete(d.id);throw e}}
 function remove(id){let s=scenes.get(id);if(s){dispose(s.group);s.textureBitmap?.close();scenes.delete(id)}decoMedia.delete(id)}
 function available(){if(loading.size){status.textContent='Дождись завершения загрузки 3D перед экспортом.';return false}const missing=state.decs.filter(model).find(d=>loading.has(d.id)||!scenes.has(d.id)||!decoMedia.has(d.id));if(missing){status.textContent='3D-модель ещё не загружена или недоступна. Дождись загрузки или удали её перед экспортом.';return false}if(renderer?.getContext().isContextLost()){status.textContent='Контекст WebGL потерян. Перезагрузи страницу перед экспортом.';return false}return true}
 window.hand3dAvailable=available;
 const refreshOriginal=refreshDeco;refreshDeco=function(){refreshOriginal();let d=selDec(),is=model(d);$3('modelControls').hidden=!is;if(!is)return;for(let k of ['rotX','rotY','rotZ']){$3(k).value=d[k]||0;$3(k+'Out').textContent=(d[k]||0)+'°'}let select=$3('modelParent');select.replaceChildren(new Option('Не закреплять',''));for(let p of state.decs.filter(model))if(p.id!==d.id){let cursor=p,seen=new Set();while(cursor&&!seen.has(cursor.id)){if(cursor.id===d.id)break;seen.add(cursor.id);cursor=state.decs.find(x=>x.id===cursor.parent3d)}if(cursor?.id===d.id)continue;select.add(new Option(decName(p),p.id))}select.value=d.parent3d||'';};
 async function addModel(file){if(state.decs.filter(model).length+loading.size>=8){status.textContent='Максимум 8 3D-моделей.';return}const id=crypto.randomUUID(),d={id,type:'model3d',name:file?file.name:'3D-узел',builtin3d:!file,x:50,y:45,size:20,color:'#ffffff',tint:false,flip:false,angle:0,animation:'none',speed:0,rotX:20,rotY:25,rotZ:0};loading.add(id);try{status.textContent='Загружаю 3D-модель…';await create(d,file);if(file)await dbSet('3dmodel:'+id,file);state.decs.push(d);activeDeco=id;state.selectedTarget='decor:'+id;refreshDeco();save();status.textContent='3D-модель добавлена.'}catch(e){remove(id);status.textContent='Не удалось загрузить 3D: '+e.message}finally{loading.delete(id)}}
 $3('add3d').onclick=()=>addModel(null);$3('modelFile').onchange=e=>{let f=e.target.files[0];e.target.value='';if(f)addModel(f)};
 $3('modelTexture').onchange=async e=>{let f=e.target.files[0],d=selDec();e.target.value='';if(!f||!model(d))return;const tmp={...d,id:crypto.randomUUID()};loading.add(d.id);try{await checkImage(f);let blob=await dbGet('3dmodel:'+d.id);if(!d.builtin3d&&!blob)throw Error('Файл модели не найден');await create(tmp,blob,f);await dbSet('3dtex:'+d.id,f);remove(d.id);scenes.set(d.id,scenes.get(tmp.id));scenes.delete(tmp.id);decoMedia.delete(tmp.id);redraw(d);status.textContent='Текстура применена.'}catch(err){remove(tmp.id);status.textContent='Текстура не применена: '+err.message}finally{loading.delete(d.id)}};
 for(const k of ['rotX','rotY','rotZ'])$3(k).addEventListener('input',()=>{let d=selDec();if(!model(d))return;d[k]=+$3(k).value;redraw(d);refreshDeco();save()});
 let gesture=null;const pad=$3('rotatePad');pad.addEventListener('pointerdown',e=>{let d=selDec();if(!model(d)||!e.isPrimary)return;gesture={id:e.pointerId,x:e.clientX,y:e.clientY,rx:d.rotX||0,ry:d.rotY||0,model:d.id};pad.setPointerCapture(e.pointerId);e.preventDefault()});pad.addEventListener('pointermove',e=>{let d=selDec();if(!gesture||gesture.id!==e.pointerId||d?.id!==gesture.model)return;d.rotX=Math.max(-180,Math.min(180,Math.round(gesture.rx+(e.clientY-gesture.y))));d.rotY=Math.max(-180,Math.min(180,Math.round(gesture.ry+(e.clientX-gesture.x))));redraw(d);refreshDeco();save();e.preventDefault()});for(const event of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(event,()=>gesture=null);
 $3('modelParent').onchange=()=>{let d=selDec();if(model(d)){d.parent3d=$3('modelParent').value||null;save()}};
 const baseMove=moveTarget;moveTarget=function(target,x,y){let d=target.startsWith('decor:')?state.decs.find(a=>a.id===target.slice(6)):null;if(!model(d))return baseMove(target,x,y);if(d.parent3d&&state.decs.some(a=>a.id===d.parent3d)){status.textContent='Сначала открепи модель от родителя.';return}let group=[d],seen=new Set([d.id]);for(let i=0;i<group.length;i++)for(let child of state.decs.filter(a=>model(a)&&a.parent3d===group[i].id&&!seen.has(a.id))){seen.add(child.id);group.push(child)}let dx=Math.round((x-d.x)*10)/10,dy=Math.round((y-d.y)*10)/10;dx=Math.min(Math.max(dx,-Math.min(...group.map(a=>a.x))),100-Math.max(...group.map(a=>a.x)));dy=Math.min(Math.max(dy,-Math.min(...group.map(a=>a.y))),100-Math.max(...group.map(a=>a.y)));for(let item of group){item.x=Math.round((item.x+dx)*10)/10;item.y=Math.round((item.y+dy)*10)/10}save()};
 $('deleteDeco').addEventListener('click',()=>{let d=selDec();if(!model(d))return;for(let child of state.decs)if(child.parent3d===d.id)child.parent3d=null;remove(d.id);dbDelete('3dmodel:'+d.id).catch(()=>{});dbDelete('3dtex:'+d.id).catch(()=>{})},true);
 for(const id of ['png','heic','gif','video','livePhotoVideo','livePhotoPair','wallpaperExport']){const button=$(id),original=button.onclick;button.onclick=function(e){if(available())return original.call(this,e)}}
 for(const d of state.decs.filter(model)){loading.add(d.id);(async()=>{try{let blob=await dbGet('3dmodel:'+d.id),tex=await dbGet('3dtex:'+d.id);if(!d.builtin3d&&!blob)throw Error('Файл модели не найден');await create(d,blob,tex);if(!state.decs.includes(d))remove(d.id)}catch(e){status.textContent='Не удалось восстановить 3D «'+decName(d)+'»: '+e.message}finally{loading.delete(d.id)}})()}
 refreshDeco();
}
