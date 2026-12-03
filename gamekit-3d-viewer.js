/* Shared local model loader, reusable orbit viewer and controls for Gamekit's model-based 3D tools. */
(() => {
'use strict';
const {THREE:T, GLTFLoader, OBJLoader, MTLLoader, OrbitControls, cloneModel} = window.GKThree;
const MAX_BYTES = 200 * 1024 * 1024;
const MAX_TRIANGLES = 1_000_000;
const assetRoot = 'https://gamekit.invalid/model/';
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const rgb = (value) => '#'+new T.Color(value).getHexString();
const canvas = (w, h) => Object.assign(document.createElement('canvas'), {width:w,height:h});
const json = data => JSON.stringify(data,null,2)+'\n';
const file = (name,data) => ({name,data});
const clean = name => name.replace(/\.[^.]+$/, '').replace(/[^\w-]+/g,'_') || 'model';
const csv = val => '"'+String(val??'').replace(/"/g,'""')+'"';
const html = val => String(val).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function vertices(geometry) { return geometry.getAttribute('position')?.count || 0; }
function drawCount(mesh) {
  if(!Array.isArray(mesh.material))return 1;
  return mesh.geometry.groups.filter(group=>mesh.material[group.materialIndex]?.visible!==false).length || 1;
}
function triangles(object){
  let total=0;
  object.traverse(mesh=>{
    if(!mesh.isMesh)return;
    total+=Math.floor((mesh.geometry.index?.count??vertices(mesh.geometry))/3)*(mesh.isInstancedMesh?mesh.count:1);
  });
  return total;
}
function inspectHeader(buffer,type) {
  const d=new DataView(buffer);
  if(type==='gltf')return JSON.parse(new TextDecoder().decode(buffer));
  if(buffer.byteLength<20||d.getUint32(0,true)!==0x46546c67||d.getUint32(4,true)!==2||
    d.getUint32(8,true)!==buffer.byteLength||d.getUint32(16,true)!==0x4e4f534a||
    d.getUint32(12,true)>buffer.byteLength-20)throw new Error('Use a valid glTF 2.0 GLB file.');
  return JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,d.getUint32(12,true))));
}
function preflightGltf(doc) {
  if(!doc?.asset?.version?.startsWith?.('2.'))throw new Error('Use a glTF 2.0 model.');
  const unsupported=['KHR_draco_mesh_compression','EXT_meshopt_compression','KHR_texture_basisu'];
  if(doc.extensionsRequired?.some(ext=>unsupported.includes(ext)))throw new Error('Export an uncompressed GLB. Draco, Meshopt and KTX2 compression are not supported.');
  let total=0;
  for(const mesh of doc.meshes||[])for(const p of mesh.primitives||[]){
    const count=doc.accessors?.[p.indices??p.attributes?.POSITION]?.count || 0;
    if(p.mode===undefined||p.mode===4)total+=count/3;
    else if(p.mode===5||p.mode===6)total+=Math.max(0,count-2);
  }
  if(total>MAX_TRIANGLES||doc.buffers?.reduce((sum,b)=>sum+(+b.byteLength||0),0)>MAX_BYTES)
    throw new Error('Use a model under 1 million triangles and 200 MB.');
  for(const {uri} of [...doc.buffers||[],...doc.images||[]]){
    if(uri&&!/^data:/i.test(uri)&&(/^(?:[a-z][\w+.-]*:|\/)/i.test(uri)||uri.startsWith('\\')))throw new Error('Select local dependencies or use a self-contained GLB. Remote URLs are disabled.');
  }
}
function preflightObj(text) {
  let tri=0;
  for(const line of text.split('\n')){
    if(!/^\s*f\s/.test(line))continue;
    tri+=Math.max(0,line.trim().split(/\s+/).length-3);
    if(tri>MAX_TRIANGLES)throw new Error('Use a model under 1 million triangles.');
  }
}
async function loadModel(files){
  if(files.reduce((sum,f)=>sum+f.size,0)>MAX_BYTES)throw new Error('Select local files totalling less than 200 MB.');
  const model=files.find(f=>/\.(glb|gltf|obj)$/i.test(f.name));
  if(!model)throw new Error('Select a GLB, glTF or OBJ model.');
  if(files.filter(f=>/\.(glb|gltf|obj)$/i.test(f.name)).length!==1)throw new Error('Open one model at a time.');
  const type=model.name.split('.').pop().toLowerCase(),name=clean(model.name);
  const urls=[],aliases=new Map(),baseNames=new Map();
  const manager=new T.LoadingManager();
  const decode=str=>{try{return decodeURIComponent(str);}catch{return str;}};
  for(const f of files){
    if(f===model)continue;
    const address=URL.createObjectURL(f);urls.push(address);
    aliases.set(f.webkitRelativePath||f.name,address);
    baseNames.set(f.name,baseNames.has(f.name)?null:address);
  }
  manager.setURLModifier(address=>{
    if(address.startsWith('data:')||address.startsWith('blob:'))return address;
    if(!address.startsWith(assetRoot))throw new Error('Model texture points outside the selected files.');
    const path=decode(address.slice(assetRoot.length).split(/[?#]/)[0]);
    const match=aliases.get(path)||baseNames.get(path.split('/').pop());
    if(!match)throw new Error('Missing local model dependency: '+path);
    return match;
  });
  try{
    let object,clips=[],source=null,materialCount=0;
    if(type==='obj'){
      const data=await model.text();preflightObj(data);
      const loader=new OBJLoader(manager);
      const material=files.find(f=>/\.mtl$/i.test(f.name));
      if(material){
        const mtl=await material.text();
        for(const line of mtl.split(/\r?\n/)){
          const spec=line.trim().match(/^(?:map_\w+|bump|disp|decal|norm)\s+(.+)$/i);
          if(spec&&/(?:https?:|file:|\\\\|\/\/)/i.test(spec[1]))throw new Error('Use local textures in the MTL file.');
        }
        const mtlLoader=new MTLLoader(manager),created=mtlLoader.parse(mtl,assetRoot);
        materialCount=Object.keys(created.materialsInfo).length;
        const completed=new Promise(resolve=>{manager.onLoad=resolve;});
        created.preload();
        loader.setMaterials(created);object=loader.parse(data);
        // Only wait if a material actually started a texture request.
        if(Object.values(created.materials).some(m=>Object.values(m).some(v=>v?.isTexture)))await completed;
      }else object=loader.parse(data);
    }else{
      const data=await model.arrayBuffer();
      source=inspectHeader(data,type);preflightGltf(source);
      const result=await new GLTFLoader(manager).parseAsync(type==='gltf'?JSON.stringify(source):data,assetRoot);
      object=result.scene;clips=result.animations;
      materialCount=source.materials?.length||0;
    }
    const triangleCount=triangles(object);
    if(!triangleCount||triangleCount>MAX_TRIANGLES){
      disposeObject(object);
      throw new Error(triangleCount?'Use a model under 1 million rendered triangles.':'The file does not contain any triangle meshes.');
    }
    object.traverse(node=>{if(node.isLight)node.visible=false;});
    return {object,name,clips,materialCount,type,triangleCount};
  }finally{urls.forEach(URL.revokeObjectURL);}
}
function disposeObject(object){
  const geometries=new Set(),materials=new Set(),textures=new Set();
  object.traverse(item=>{
    if(item.geometry)geometries.add(item.geometry);
    for(const material of [].concat(item.material||[])){
      materials.add(material);
      Object.values(material).forEach(v=>{if(v?.isTexture)textures.add(v);});
    }
  });
  geometries.forEach(g=>g.dispose());
  materials.forEach(m=>m.dispose());
  textures.forEach(t=>{t.dispose();if(t.image?.close)t.image.close();});
}
function setup(root,controls,extra,api,previewLabel='Orbit the model'){
  const ctl=root.querySelector('.ctl'),stage=root.querySelector('.stage'), prefix=root.id+'-';
  ctl.innerHTML=controls.replaceAll('$id-',prefix);
  stage.innerHTML=`<canvas class="g3-view g32-canvas" width="768" height="480" tabindex="0" aria-label="${html(previewLabel)}"></canvas>
    <p class="cap g3-orbit-hint">Drag or use arrow keys to orbit. Scroll or use + and − to zoom.</p>
    <p class="g3-fallback" hidden role="status">WebGL 2 is unavailable. You can still use the editor controls and supported exports. <a href="#tools">Back to the tool library</a>.</p>${extra.replaceAll('$id-',prefix)}`;
  const $=id=>root.querySelector('#'+prefix+id), on=(id,event,fn)=>$(id).addEventListener(event,fn);
  for(const input of ctl.querySelectorAll('input[type=range]')){
    const output=input.parentElement.querySelector('output');
    const update=()=>{output.value=input.value;};
    update();input.addEventListener('input',update);
  }
  function set(id,value){
    const element=$(id);
    if(element.type==='checkbox')element.checked=!!value;else element.value=value;
    const output=element.parentElement.querySelector('output');
    if(output)output.value=element.value;
  }
  const status=text=>{$('status').textContent=text;};
  const run=(id,fn)=>on(id,'click',async()=>{
    const button=$(id);if(button.disabled)return;
    button.disabled=true;
    try{await fn();}catch(e){status(e.message||String(e));api.toast(e.message||String(e));}
    finally{button.disabled=false;}
  });
  const model=fn=>{
    let request=0;
    on('model','change',async e=>{
      const files=[...e.target.files];e.target.value='';if(!files.length)return;
      const id=++request;
      status('Opening the model locally…');
      try{
        const result=await loadModel(files);
        if(id!==request){disposeObject(result.object);return;}
        await fn(result);
      }catch(error){if(id===request){status(error.message);api.toast(error.message);}}
    });
  };
  return {$,on,set,run,status,model,stage,root,api,
    num:id=>{const input=$(id);return clamp(Number(input.value||input.defaultValue),+input.min,+input.max);},
    val:id=>$(id).value, checked:id=>$(id).checked,
    zip:async(name,entries)=>api.save(name+'.zip',await api.zip(entries))};
}
const heading = text => '<h3 tabindex="-1">'+text+'</h3>';
const row = (...controls) => '<div class="row">'+controls.join('')+'</div>';
const buttons = (...controls) => '<div class="btns">'+controls.join('')+'</div>';
const btn = (id,text,primary=false) => `<button type="button" id="$id-${id}" class="btn${primary?' pri':''}">${text}</button>`;
const select = (id,label,choices) => `<label class="f">${label}<select id="$id-${id}">${choices.map(([option,text])=>`<option value="${option}">${text}</option>`).join('')}</select></label>`;
const slider = (id,label,min,max,value,step=1) => `<label class="f g3-slider">${label}<output></output><input id="$id-${id}" type="range" min="${min}" max="${max}" value="${value}" step="${step}"></label>`;
const numeric = (id,label,min,max,value,step=1) => `<label class="f">${label}<input id="$id-${id}" type="number" min="${min}" max="${max}" value="${value}" step="${step}"></label>`;
const color = (id,label,value) => `<label class="f">${label}<input id="$id-${id}" type="color" value="${value}"></label>`;
const check = (id,label,on=false) => `<label class="ck"><input type="checkbox" id="$id-${id}"${on?' checked':''}>${label}</label>`;
const modelInput = `<label class="btn g3-upload">Open local model<input class="sr-only" type="file" id="$id-model" multiple accept=".glb,.gltf,.obj,.bin,.mtl,image/*"></label>
  <p class="hint">GLB, glTF or OBJ. Select dependent textures, BIN or MTL files together. Up to 200 MB and one million triangles.</p>`;
const statusBar = '<p class="cap" role="status" id="$id-status"></p>';

class Viewer {
  constructor(ui,{orbit=true,grid=true}={}){
    this.ui=ui;this.canvas=ui.stage.querySelector('canvas.g32-canvas');this.active=true;
    this.scene=new T.Scene();
    this.camera=new T.PerspectiveCamera(43,1,.05,256);
    this.sun=new T.DirectionalLight(0xfff0de,2.4);
    this.ambient=new T.HemisphereLight(0xd7dfff,0x56506f,1.35);
    this.sun.position.set(3,6,4);
    this.scene.add(this.sun,this.ambient);
    this.grid=new T.GridHelper(16,16,0x626e94,0x3f4962);
    this.grid.material.transparent=true;
    this.grid.material.opacity=.55;
    this.grid.visible=grid;this.scene.add(this.grid);
    try{
      const context=this.canvas.getContext('webgl2',{antialias:true,alpha:true,preserveDrawingBuffer:true});
      if(!context)throw new Error('WebGL 2 unavailable.');
      this.renderer=new T.WebGLRenderer({canvas:this.canvas,context});
    }catch{
      this.canvas.hidden=true;ui.stage.querySelector('.g3-orbit-hint').hidden=true;
      ui.stage.querySelector('.g3-fallback').hidden=false;
    }
    if(orbit&&this.renderer){
      this.controls=new OrbitControls(this.camera,this.canvas);
      this.controls.enableDamping=false;this.controls.enablePan=true;
      this.controls.addEventListener('change',()=>this.draw());
      this.canvas.addEventListener('keydown',e=>{
        const offset=this.camera.position.clone().sub(this.controls.target);
        const s=new T.Spherical().setFromVector3(offset);
        if(e.key==='ArrowLeft')s.theta-=.17;
        else if(e.key==='ArrowRight')s.theta+=.17;
        else if(e.key==='ArrowUp')s.phi-=.13;
        else if(e.key==='ArrowDown')s.phi+=.13;
        else if(e.key==='+'||e.key==='=')s.radius*=.86;
        else if(e.key==='-')s.radius*=1.16;
        else return;
        e.preventDefault();e.stopPropagation();s.phi=clamp(s.phi,.1,Math.PI-.1);
        s.radius=clamp(s.radius,this.controls.minDistance,this.controls.maxDistance);
        this.camera.position.copy(new T.Vector3().setFromSpherical(s).add(this.controls.target));
        this.controls.update();this.draw();
      });
    }else if(!orbit)ui.stage.querySelector('.g3-orbit-hint').hidden=true;
    this.resize=new ResizeObserver(()=>this.draw());
    this.resize.observe(this.canvas);this.theme();
  }
  theme(){
    this.clear=document.documentElement.dataset.theme==='light'?0xe7ecf5:0x131925;
    this.draw();
  }
  setModel(model){
    if(this.object)this.scene.remove(this.object);
    this.object=model;this.scene.add(model);
    this.fit();
  }
  dimensions(){
    return new T.Box3().setFromObject(this.object);
  }
  fit(){
    const box=this.dimensions();
    if(box.isEmpty())return;
    const size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3()), span=Math.max(size.x,size.y,size.z,.06);
    const distance=span*1.75;
    this.camera.near=Math.max(.001,span*.002);this.camera.far=Math.max(100,span*80);this.camera.updateProjectionMatrix();
    this.camera.position.copy(center).add(new T.Vector3(.94,.54,1).normalize().multiplyScalar(distance));
    if(this.controls){
      this.controls.target.copy(center);this.controls.minDistance=span*.13;this.controls.maxDistance=span*12;this.controls.update();
    }else this.camera.lookAt(center);
    this.grid.scale.setScalar(span*.23);this.grid.position.set(center.x,box.min.y,center.z);
    this.draw();
  }
  draw(){
    if(!this.renderer||!this.active||!this.canvas.clientWidth)return;
    const width=Math.round(Math.min(1080,this.canvas.clientWidth*Math.min(1.6,devicePixelRatio||1))),height=Math.round(width*.625);
    if(this.canvas.width!==width||this.canvas.height!==height){
      this.renderer.setSize(width,height,false);this.camera.aspect=width/height;this.camera.updateProjectionMatrix();
    }
    this.renderer.setRenderTarget(null);
    this.renderer.setClearColor(this.clear,1);
    this.renderer.render(this.scene,this.camera);
  }
}
const standard=(color,extra)=>new T.MeshStandardMaterial({color,roughness:.84,...extra});
function part(parent,geo,color,x,y,z,extra){
  const item=new T.Mesh(geo,typeof color==='object'?color:standard(color,extra));
  item.position.set(x,y,z);parent.add(item);return item;
}
function sampleRobot(){
  const group=new T.Group();group.name='Gamekit scout';const body=new T.Group();body.name='ScoutBody';group.add(body);
  part(body,new T.CapsuleGeometry(.39,.59,4,12),0xb6b5ce,0,1.08,0);
  part(body,new T.SphereGeometry(.48,24,14),0x9ca0bb,0,1.97,.015);
  const visor=part(body,new T.SphereGeometry(.385,20,12),0x314761,0,1.96,.22,{metalness:.43,roughness:.36});
  visor.scale.set(.91,.61,.77);
  part(body,new T.BoxGeometry(.26,.07,.075),0xcbe777,-.075,2.015,.505,{emissive:0x9cd63c,emissiveIntensity:.16});
  part(body,new T.CylinderGeometry(.081,.081,.24,8),0xffa071,-.38,2.36,.05).rotation.z=-.28;
  part(body,new T.SphereGeometry(.07,12,8),0xe0ff83,-.35,2.49,.05);
  part(body,new T.BoxGeometry(.38,.39,.24),0x665b92,0,1.16,-.38);
  for(const side of [-1,1]){
    const arm=part(body,new T.CapsuleGeometry(.105,.32,4,10),0xf2ab69,side*.5,1.22,0);arm.rotation.z=side*.18;
    part(body,new T.BoxGeometry(.23,.49,.22),0x777b9f,side*.21,.49,0);
    part(body,new T.BoxGeometry(.3,.2,.39),0x46516f,side*.21,.16,.065);
  }
  const bob=new T.VectorKeyframeTrack('ScoutBody.position',[0,.4,.8],[0,0,0,0,.2,0,0,0,0]);
  return {object:group,name:'gamekit_scout',clips:[new T.AnimationClip('Hover',.8,[bob])],materialCount:0,type:'sample',triangleCount:triangles(group)};
}
function colorRamp(colors,width=64,height=12){
  const c=canvas(width,height),g=c.getContext('2d');
  colors.forEach((value,i)=>{g.fillStyle=value;g.fillRect(Math.round(i*width/colors.length),0,Math.round((i+1)*width/colors.length)-Math.round(i*width/colors.length),height);});
  return c;
}
window.GamekitViewer={T,Viewer,loadModel,disposeObject,cloneModel,triangles,vertices,drawCount,clamp,rgb,canvas,json,file,clean,csv,html,
  setup,heading,row,buttons,btn,select,slider,numeric,color,check,modelInput,statusBar,standard,part,sampleRobot,colorRamp};
})();
