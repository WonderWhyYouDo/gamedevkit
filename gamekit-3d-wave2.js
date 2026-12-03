/* Wave 2 model-based tools. Loaded separately from both Gamekit and the Wave 1 editors. */
(() => {
'use strict';
const G=window.GamekitViewer;
const {T,Viewer,clamp,canvas,json,file,csv,html,setup,heading,row,buttons,btn,select,slider,numeric,color,check,modelInput,statusBar,
  standard,part,sampleRobot,cloneModel,colorRamp}=G;
const editors=new Map();
const DEG=Math.PI/180;
const addOption=(select,options)=>{select.replaceChildren(...options.map(([v,k])=>new Option(k,v)));};
const nextFrame=()=>new Promise(resolve=>setTimeout(resolve,0));
const disposeMaterials=list=>{list.forEach(m=>m.dispose());list.length=0;};

function lightDirection(angle,height=50){
  const x=angle*DEG,y=height*DEG;
  return new T.Vector3(Math.sin(x)*Math.cos(y),Math.sin(y),Math.cos(x)*Math.cos(y));
}
const DEFAULT_RAMP=['#383151','#67628f','#b7b3d9','#f4ebff'];
function shaderMaterial(source,config,live){
  const map=source?.map;
  const uniforms={
    sourceMap:{value:map||null}, tint:{value:source?.color?.clone()||new T.Color(0xffffff)},
    opacity:{value:source?.opacity??1}, alphaTest:{value:source?.alphaTest||0},
    ramp:{value:live.ramp}, bands:{value:config.colors.length}, direction:{value:live.direction},
    rim:{value:config.rim}, gloss:{value:config.gloss}, useTint:{value:config.useTint}
  };
  return new T.ShaderMaterial({
    defines:map?{USE_TEX:1}:{},
    uniforms, side:source?.side??T.FrontSide, transparent:source?.transparent||false,
    vertexShader:`#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
varying vec2 vUV;
varying vec3 surfaceNormal, viewPosition;
void main(){
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vUV=uv;surfaceNormal=transformedNormal;viewPosition=-mvPosition.xyz;
}`,
    fragmentShader:`uniform sampler2D sourceMap, ramp;
uniform vec3 tint,direction;
uniform float opacity,alphaTest,bands,rim,gloss;
uniform bool useTint;
varying vec2 vUV;
varying vec3 surfaceNormal, viewPosition;
void main(){
  vec4 base=vec4(tint,opacity);
  #ifdef USE_TEX
    base*=texture2D(sourceMap,vUV);
  #endif
  if(base.a<alphaTest)discard;
  vec3 N=normalize(surfaceNormal),L=normalize((viewMatrix*vec4(direction,0.0)).xyz),V=normalize(viewPosition);
  float band=min(bands-1.0,floor(clamp(dot(N,L)*0.5+0.5,0.0,1.0)*bands));
  vec3 rgb=texture2D(ramp,vec2((band+0.5)/bands,0.5)).rgb;
  if(useTint)rgb*=base.rgb;
  float edge=pow(1.0-max(dot(N,V),0.0),3.0);
  float shine=step(0.93,max(dot(N,normalize(L+V)),0.0));
  gl_FragColor=vec4(rgb+vec3(edge*rim*0.42+shine*gloss*0.42),base.a);
  #include <colorspace_fragment>
}`
  });
}
function rampTexture(colors){
  const texture=new T.CanvasTexture(colorRamp(colors,colors.length*8,4));
  texture.colorSpace=T.SRGBColorSpace;
  texture.magFilter=T.NearestFilter;texture.minFilter=T.NearestFilter;
  texture.generateMipmaps=false;
  return texture;
}
function animationControls(ui){
  let current=null,mixer=null,action=null,clip=null;
  function setClip(index){
    if(action)action.stop();
    clip=current?.clips[index]||null;
    action=clip?mixer.clipAction(clip).reset().play():null;
  }
  ui.on('clip','change',()=>setClip(+ui.val('clip')));
  return {
    setModel(model){
      if(mixer&&current)mixer.uncacheRoot(current.object);
      current=model;mixer=new T.AnimationMixer(model.object);
      addOption(ui.$('clip'),model.clips.length?model.clips.map((c,i)=>[i,c.name||'Animation '+(i+1)]):[[-1,'Static pose']]);
      setClip(model.clips.length?0:-1);
    },
    tick(delta){if(clip&&ui.checked('play')){mixer.update(delta);return true;}return false;},
    clip(){return clip;}
  };
}
const animationInputs=select('clip','Animation',[[-1,'Static pose']])+check('play','Play animation',true);

function baker(root,api){
  const ui=setup(root,
    heading('Source model')+modelInput+animationInputs+
    heading('Bake settings')+row(select('directions','Directions',[[4,'4'],[8,'8'],[16,'16']]),numeric('size','Frame pixels',16,96,64))+
    row(numeric('frames','Frames per direction',1,16,6),numeric('fps','Playback FPS',1,30,12))+
    select('projection','Projection',[['ortho','Orthographic'],['iso','Isometric elevation']])+
    select('style','Shading',[['flat','Flat colours'],['toon','Toon']])+check('outline','One-pixel outline',true)+check('palette','Lock to Palette Studio colours')+
    heading('Export')+buttons(btn('bake','Bake sheet ZIP',true),btn('gif','GIF preview'),btn('send','Open in Sprite Sheet Studio')),
    statusBar+'<div id="$id-sheet" class="g3-image"></div>',api,'Orbit the sprite source model');
  const viewer=new Viewer(ui),animation=animationControls(ui);
  viewer.grid.visible=false;
  ui.set('directions',8);
  let model,working=false,pendingModel=null;
  function source(next){
    if(working){
      if(pendingModel)G.disposeObject(pendingModel.object);
      pendingModel=next;
      return;
    }
    if(model)G.disposeObject(model.object);
    model=next;animation.setModel(model);viewer.setModel(model.object);
    ui.status(model.name+' · '+model.triangleCount.toLocaleString()+' triangles · '+model.clips.length+' animations');
  }
  ui.model(source);source(sampleRobot());
  async function bake(){
    const renderer=viewer.renderer;
    if(!renderer)throw new Error('A WebGL 2 device is required to bake sprites.');
    if(model.triangleCount>400000)throw new Error('Use up to 400,000 triangles for sprite baking.');
    const directions=+ui.val('directions'),size=Math.round(ui.num('size')),clip=animation.clip();
    const count=clip?Math.round(ui.num('frames')):1, fps=Math.round(ui.num('fps'));
    const ortho=ui.val('projection')==='ortho',toon=ui.val('style')==='toon', outline=ui.checked('outline');
    const colors=ui.checked('palette')?api.palette():[];
    if(ui.checked('palette')&&!colors.length)throw new Error('Open a palette in Palette Studio before enabling colour lock.');
    const name=model.name, object=cloneModel(model.object), scene=new T.Scene(),camera=new T.OrthographicCamera();
    scene.add(object);
    const settings={colors:DEFAULT_RAMP,rim:.13,gloss:.07,useTint:true};
    const ramp=toon?rampTexture(settings.colors):null;
    const materials=[];
    object.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const style=value=>{
        const m=toon?shaderMaterial(value,settings,{ramp,direction:lightDirection(33)}):new T.MeshBasicMaterial({
          color:value.color||0xffffff,map:value.map||null,transparent:!!value.transparent,opacity:value.opacity,alphaTest:value.alphaTest,side:value.side,
          vertexColors:value.vertexColors
        });
        materials.push(m);return m;
      };
      mesh.material=Array.isArray(mesh.material)?mesh.material.map(style):style(mesh.material);
    });
    const mixer=clip?new T.AnimationMixer(object):null;
    if(mixer)mixer.clipAction(clip).play();
    const bounds=new T.Box3();
    function frameAt(i){
      if(mixer)mixer.setTime(i/count*clip.duration);
      object.updateMatrixWorld(true);
    }
    for(let i=0;i<count;i++){
      frameAt(i);
      object.traverse(mesh=>{if(mesh.isSkinnedMesh)mesh.computeBoundingBox();});
      bounds.union(new T.Box3().setFromObject(object));
      if(i%4===2)await nextFrame();
    }
    const center=bounds.getCenter(new T.Vector3()), extent=bounds.getBoundingSphere(new T.Sphere()).radius;
    if(!Number.isFinite(extent)||extent<.00001)throw new Error('The model bounds are too small to bake.');
    const pad=Math.min(.92,1-4/size), half=extent/pad;
    Object.assign(camera,{left:-half,right:half,top:half,bottom:-half,near:extent*.005,far:extent*12});
    camera.updateProjectionMatrix();
    const target=new T.WebGLRenderTarget(size,size,{magFilter:T.NearestFilter,minFilter:T.NearestFilter,colorSpace:T.SRGBColorSpace});
    target.texture.generateMipmaps=false;
    const output=canvas(count*size,directions*size),paint=output.getContext('2d'),frames=[],metadata=[];
    const bytes=new Uint8Array(size*size*4);
    const previousColor=renderer.getClearColor(new T.Color()),oldAlpha=renderer.getClearAlpha();
    try{
      for(let d=0;d<directions;d++){
        const angle=d/directions*360;
        camera.position.copy(center).addScaledVector(lightDirection(angle,ortho?8:35.264),extent*3.2);
        camera.lookAt(center);
        frames[d]=[];
        for(let i=0;i<count;i++){
          frameAt(i);
          renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.clear();renderer.render(scene,camera);
          renderer.readRenderTargetPixels(target,0,0,size,size,bytes);
          const frame=canvas(size,size),g=frame.getContext('2d'),image=g.createImageData(size,size);
          for(let y=0;y<size;y++)image.data.set(bytes.subarray((size-y-1)*size*4,(size-y)*size*4),y*size*4);
          if(colors.length)api.quantize(image.data,colors);
          g.putImageData(image,0,0);
          const cell=outline?api.outline(frame,'#141224'):frame;
          frames[d].push(cell);paint.drawImage(cell,i*size,d*size);
          metadata.push({direction:d,angleDegrees:angle,frame:i,timeSeconds:clip?i/count*clip.duration:0,x:i*size,y:d*size,width:size,height:size});
        }
        renderer.setRenderTarget(null);renderer.setClearColor(previousColor,oldAlpha);
        ui.status('Baking direction '+(d+1)+' of '+directions+'…');await nextFrame();
      }
    }finally{
      renderer.setRenderTarget(null);renderer.setClearColor(previousColor,oldAlpha);
      mixer?.uncacheRoot(object);target.dispose();ramp?.dispose();disposeMaterials(materials);viewer.draw();
    }
    ui.$('sheet').replaceChildren(output);
    ui.status(directions+' directions × '+count+' frames · '+output.width+' × '+output.height+' px');
    return {name,output,frames,metadata,directions,size,count,fps,clip:clip?.name||null};
  }
  const task=fn=>async()=>{
    if(working)throw new Error('A bake is already running.');
    working=true;ui.$('model').disabled=true;
    try{await fn(await bake());}finally{
      working=false;ui.$('model').disabled=false;
      if(pendingModel){const next=pendingModel;pendingModel=null;source(next);}
    }
  };
  ui.run('bake',task(async data=>ui.zip(data.name+'_sprite_bake',[
    file('sprites.png',await api.png(data.output)),
    file('sprites.json',json({frameSize:data.size,directions:data.directions,framesPerDirection:data.count,framesPerSecond:data.fps,
      animation:data.clip,layout:'one direction per row',frames:data.metadata}))
  ])));
  ui.run('gif',task(data=>api.save(data.name+'_sprite_preview.gif',
    api.gif(data.frames.flat(),data.size,data.size,Math.max(4,Math.round(100/data.fps))))));
  ui.run('send',task(data=>api.sheet(data.output,data.name+'_sprite_bake',data.count,data.directions,data.fps)));
  return {viewer,tick:delta=>animation.tick(delta)&&viewer.draw()};
}

/* Model inspector */
const INSPECT_BUDGETS={
  handheld:{triangles:35000,materials:5,draws:10,maxEdge:1024,memory:24},
  mobile:{triangles:75000,materials:8,draws:18,maxEdge:2048,memory:48},
  desktop:{triangles:300000,materials:16,draws:32,maxEdge:4096,memory:160}
};
function topologyCheck(geometryList){
  const totals={open:0,nonManifold:0,flipped:0,degenerate:0};
  for(const data of geometryList){
    const {positions:p,normals:n,indices}=data;
    const vcount=p.length/3, weld=new Map(), welded=new Uint32Array(vcount), edges=new Map();
    let next=0;
    for(let i=0;i<vcount;i++){
      const key=Math.round(p[i*3]*1e5)+':'+Math.round(p[i*3+1]*1e5)+':'+Math.round(p[i*3+2]*1e5);
      if(!weld.has(key))weld.set(key,next++);
      welded[i]=weld.get(key);
    }
    const length=indices?.length??vcount;
    function edge(a,b){
      const key=Math.min(a,b)*next+Math.max(a,b);
      const count=edges.get(key)||0;edges.set(key,count+1);
    }
    for(let i=0;i+2<length;i+=3){
      const ia=indices?indices[i]:i,ib=indices?indices[i+1]:i+1,ic=indices?indices[i+2]:i+2;
      const a=ia*3,b=ib*3,c=ic*3;
      const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2];
      const vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
      const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,area=Math.hypot(x,y,z);
      if(area<1e-11){totals.degenerate++;continue;}
      const [wA,wB,wC]=[welded[ia],welded[ib],welded[ic]];
      edge(wA,wB);edge(wB,wC);edge(wC,wA);
      if(n){
        const i=x*(n[a]+n[b]+n[c])+y*(n[a+1]+n[b+1]+n[c+1])+z*(n[a+2]+n[b+2]+n[c+2]);
        if(i<-.12*area)totals.flipped++;
      }
    }
    for(const count of edges.values()){
      if(count===1)totals.open++;
      else if(count>2)totals.nonManifold++;
    }
  }
  return totals;
}
function geometryData(geo){
  function packed(attr){
    if(!attr)return null;
    if(!attr.isInterleavedBufferAttribute&&!attr.normalized&&attr.array instanceof Float32Array&&attr.itemSize===3)return attr.array;
    const data=new Float32Array(attr.count*3);
    for(let i=0;i<attr.count;i++){data[i*3]=attr.getX(i);data[i*3+1]=attr.getY(i);data[i*3+2]=attr.getZ(i);}
    return data;
  }
  return {positions:packed(geo.getAttribute('position')),normals:packed(geo.getAttribute('normal')),indices:geo.index?.array||null};
}
function modelMetrics(model){
  const material=new Set(),geometries=new Set(),textures=new Map();
  let vertexCount=0,draws=0,meshes=0,uvMissing=0,faces=0;
  model.object.traverse(mesh=>{
    if(!mesh.isMesh)return;
    meshes++;draws+=G.drawCount(mesh);geometries.add(mesh.geometry);
    vertexCount+=G.vertices(mesh.geometry);
    faces+=Math.floor((mesh.geometry.index?.count??G.vertices(mesh.geometry))/3)*(mesh.isInstancedMesh?mesh.count:1);
    if(!mesh.geometry.getAttribute('uv'))uvMissing++;
    for(const mat of [].concat(mesh.material||[])){
      material.add(mat);
      for(const [slot,tex] of Object.entries(mat)){
        if(!tex?.isTexture||textures.has(tex))continue;
        const image=Array.isArray(tex.image)?tex.image[0]:tex.image;
        const w=image?.naturalWidth||image?.width||0,h=image?.naturalHeight||image?.height||0;
        const pixels=w*h;
        textures.set(tex,{name:tex.name||slot,width:w,height:h,bytes:Math.round(pixels*4*(tex.generateMipmaps?4/3:1))});
      }
    }
  });
  const maps=[...textures.values()],bounds=new T.Box3().setFromObject(model.object).getSize(new T.Vector3()).toArray();
  return {name:model.name,meshes,vertices:vertexCount,triangles:faces,drawCalls:draws,materials:material.size,
    textures:maps,textureBytes:maps.reduce((n,m)=>n+m.bytes,0),uvMissing,dimensions:bounds,
    unusedMaterials:Math.max(0,model.materialCount-material.size),geometry:[...geometries]};
}
function inspector(root,api){
  const ui=setup(root,
    heading('Model')+modelInput+check('bounds','Show metre bounds',true)+check('wire','Wireframe')+
    heading('Budgets')+select('profile','Target',[['mobile','Mobile'],['desktop','Desktop'],['handheld','Handheld'],['custom','Custom']])+
    row(numeric('triangles','Triangles',1,1000000,75000),numeric('materials','Materials',1,100,8))+
    row(numeric('draws','Draw calls',1,500,18),numeric('maxEdge','Texture edge',64,16384,2048))+
    numeric('memory','Texture MiB',1,2048,48)+heading('Report')+buttons(btn('csv','CSV'),btn('html','HTML report',true)),
    statusBar+'<dl class="g32-metrics" id="$id-overview"></dl><div class="wave2-report" id="$id-findings"></div><div class="tbl g32-table" id="$id-textures"></div>',api,'Orbit the inspected model');
  const viewer=new Viewer(ui);
  let model,summary,worker,revision=0,box,topology=null;
  const memory=n=>(n/(1024*1024)).toFixed(2)+' MiB';
  function renderReport(){
    const stats=summary; if(!stats)return;
    const metrics=[
      ['Triangles',stats.triangles.toLocaleString()],['Vertices',stats.vertices.toLocaleString()],['Draw calls',stats.drawCalls],
      ['Materials',stats.materials],['Texture memory',memory(stats.textureBytes)],
      ['Width × height × depth',stats.dimensions.map(v=>v.toFixed(2)).join(' × ')+' m']
    ];
    ui.$('overview').innerHTML=metrics.map(([field,value])=>'<div><dt>'+field+'</dt><dd>'+value+'</dd></div>').join('');
    ui.$('findings').replaceChildren(...findings().map(line=>{const p=document.createElement('p');p.textContent=line;return p;}));
    const body=stats.textures.length?stats.textures.map(tex=>'<tr><td>'+html(tex.name)+'</td><td>'+tex.width+' × '+tex.height+'</td><td>'+memory(tex.bytes)+'</td></tr>').join(''):
      '<tr><td colspan="3">No textures</td></tr>';
    ui.$('textures').innerHTML='<table><caption>Textures</caption><thead><tr><th>Name</th><th>Size</th><th>Estimated memory</th></tr></thead><tbody>'+body+'</tbody></table>';
    return metrics;
  }
  function findings(){
    const s=summary,t=topology,notes=[];
    if(s.triangles>ui.num('triangles'))notes.push('Triangle budget exceeded.');
    if(s.materials>ui.num('materials'))notes.push('Material budget exceeded.');
    if(s.drawCalls>ui.num('draws'))notes.push('Estimated draw calls exceed the budget.');
    if(s.textureBytes>ui.num('memory')*1024*1024)notes.push('Estimated texture memory exceeds the budget.');
    const large=s.textures.filter(tex=>Math.max(tex.width,tex.height)>ui.num('maxEdge')).length;
    if(large)notes.push(large+' texture(s) exceed the maximum edge length.');
    const maxSize=Math.max(...s.dimensions);
    if(maxSize<=1&&s.textures.some(tex=>Math.max(tex.width,tex.height)>2048))notes.push('A metre-scale model uses a texture larger than 2K. Check its texel density.');
    if(s.uvMissing)notes.push(s.uvMissing+' mesh(es) have no UV coordinates.');
    if(s.unusedMaterials)notes.push(s.unusedMaterials+' material definition(s) appear unused in the active scene.');
    if(t===null)notes.push('Checking mesh topology…');
    else if(t.error)notes.push(t.error);
    else{
      if(t.open)notes.push(t.open+' open edges across mesh primitives. Material seams can count as open.');
      if(t.nonManifold)notes.push(t.nonManifold+' non-manifold edges.');
      if(t.flipped)notes.push(t.flipped+' faces have normals opposing their winding.');
      if(t.degenerate)notes.push(t.degenerate+' degenerate faces.');
    }
    if(!notes.length)notes.push('No issues found against these settings.');
    return notes;
  }
  function source(next){
    if(model)G.disposeObject(model.object);
    if(box){viewer.scene.remove(box);box.dispose();}
    model=next;summary=modelMetrics(model);topology=null;viewer.setModel(model.object);
    box=new T.Box3Helper(new T.Box3().setFromObject(model.object),0xd4e77d);
    viewer.scene.add(box);box.visible=ui.checked('bounds');applyWire();
    ui.status(model.name+' · '+summary.meshes+' meshes · '+model.type.toUpperCase());
    renderReport();
    const request=++revision;
    worker?.terminate();worker=null;
    const done=next=>{if(request!==revision)return;topology=next;worker?.terminate();worker=null;renderReport();};
    try{
      const js=URL.createObjectURL(new Blob([topologyCheck.toString()+'\nonmessage = e => postMessage(topologyCheck(e.data));'],{type:'text/javascript'}));
      try{worker=new Worker(js);}finally{URL.revokeObjectURL(js);}
      worker.onmessage=e=>done(e.data);
      worker.onerror=e=>{e.preventDefault();done({error:'Topology worker could not complete.'});};
      worker.postMessage(summary.geometry.map(geometryData));
    }catch{done({error:'Topology worker is unavailable on this browser.'});}
  }
  function applyWire(){
    model.object.traverse(mesh=>{
      if(!mesh.isMesh)return;
      for(const m of [].concat(mesh.material))if('wireframe' in m)m.wireframe=ui.checked('wire');
    });
    viewer.draw();
  }
  ui.on('bounds','change',()=>{box.visible=ui.checked('bounds');viewer.draw();});
  ui.on('wire','change',applyWire);
  ui.on('profile','change',()=>{
    const budget=INSPECT_BUDGETS[ui.val('profile')];
    if(budget)for(const [name,value] of Object.entries(budget))ui.set(name,value);
    renderReport();
  });
  for(const id of Object.keys(INSPECT_BUDGETS.mobile))ui.on(id,'change',()=>{ui.set('profile','custom');renderReport();});
  ui.model(source);source(sampleRobot());
  ui.run('csv',()=>{
    const metrics=renderReport(), entries=metrics.concat(findings().map(detail=>['Finding',detail]));
    for(const t of summary.textures)entries.push(['Texture',t.name+' · '+t.width+' × '+t.height+' · '+memory(t.bytes)]);
    return api.save(summary.name+'_inspection.csv','Metric,Value\n'+entries.map(entry=>entry.map(csv).join(',')).join('\n')+'\n');
  });
  ui.run('html',()=>{
    const metrics=renderReport();
    const markup='<!doctype html><html lang="en"><meta charset="utf-8"><title>Gamekit model inspection</title>'+
      '<style>body{font:16px system-ui;color:#171c29;margin:36px auto;padding:0 16px;max-width:740px}h1{font-size:2.1rem}table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #ccd4e0;padding:10px;text-align:left}section{margin:24px 0}</style>'+
      '<h1>Gamekit model inspection</h1><p>'+html(summary.name)+' · '+html(ui.val('profile'))+' budgets</p><section><h2>Model</h2><table><tbody>'+
      metrics.map(([name,value])=>'<tr><th>'+html(name)+'</th><td>'+html(value)+'</td></tr>').join('')+'</tbody></table></section>'+
      '<section><h2>Findings</h2><ul>'+findings().map(value=>'<li>'+html(value)+'</li>').join('')+'</ul></section><section><h2>Textures</h2>'+
      ui.$('textures').innerHTML+'</section><p>Texture estimates assume decoded RGBA and mipmaps where enabled.</p></html>';
    return api.save(summary.name+'_inspection.html',markup);
  });
  return {viewer};
}

/* Toon shader studio */
function shaderFloat(value){return Number(value).toFixed(6);}
function toonExports(config){
  const {colors,angle,rim,gloss,outline,ink}=config,M=shaderFloat,
    direction=lightDirection(angle).toArray().map(M).join(', '),
    gcol=new T.Color(ink).toArray().map(M).join(', ');
  const godot=`shader_type spatial;
render_mode unshaded, cull_back;
uniform sampler2D ramp : source_color, filter_nearest, repeat_disable;
uniform vec3 light_direction = vec3(${direction});
uniform float band_count = ${M(colors.length)};
uniform float rim_strength = ${M(rim)};
uniform float gloss_strength = ${M(gloss)};
void fragment(){
    vec3 n = normalize(NORMAL);
    vec3 l = normalize((VIEW_MATRIX * vec4(light_direction, 0.0)).xyz);
    vec3 v = normalize(VIEW);
    float band = min(band_count - 1.0, floor(clamp(dot(n,l)*0.5+0.5,0.0,1.0)*band_count));
    vec3 base = texture(ramp, vec2((band+0.5)/band_count, 0.5)).rgb;
    float edge = pow(1.0-max(dot(n,v),0.0),3.0);
    float shine = step(0.93,max(dot(n,normalize(l+v)),0.0));
    ALBEDO = base + vec3(edge * rim_strength * 0.42 + shine * gloss_strength * 0.42);
}
`;
  const border=`shader_type spatial;
render_mode unshaded, cull_front;
uniform vec4 outline_color : source_color = vec4(${gcol}, 1.0);
uniform float outline_width = ${M(outline)};
void vertex(){ VERTEX += normalize(NORMAL) * outline_width; }
void fragment(){ ALBEDO = outline_color.rgb; }
`;
  // Colour uniforms on Godot and Unity are interpreted as an sRGB colour picker value.
  const srgb=new T.Color(ink).convertLinearToSRGB().toArray().map(M).join(', ');
  const godotBorder=border.replace(gcol,srgb);
  const tres=`[gd_resource type="ShaderMaterial" load_steps=${outline?5:3} format=3]

[ext_resource type="Shader" path="gamekit_toon.gdshader" id="1_toon"]
[ext_resource type="Texture2D" path="ramp.png" id="2_ramp"]
${outline?`[ext_resource type="Shader" path="gamekit_outline.gdshader" id="3_outline"]

[sub_resource type="ShaderMaterial" id="Outline"]
shader = ExtResource("3_outline")
`:''}
[resource]
shader = ExtResource("1_toon")
shader_parameter/ramp = ExtResource("2_ramp")
${outline?'next_pass = SubResource("Outline")\n':''}`;
  const unity=`Shader "Gamekit/Toon URP" {
    Properties {
        _Ramp ("Colour ramp", 2D) = "white" {}
        _Bands ("Light bands", Float) = ${M(colors.length)}
        _LightDirection ("Light direction", Vector) = (${direction}, 0)
        _Rim ("Rim strength", Range(0,1)) = ${M(rim)}
        _Gloss ("Gloss strength", Range(0,1)) = ${M(gloss)}
        _Outline ("Outline width", Float) = ${M(outline)}
        _Ink ("Outline colour", Color) = (${srgb}, 1)
    }
    SubShader {
        Tags { "RenderType"="Opaque" "RenderPipeline"="UniversalPipeline" }
        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        TEXTURE2D(_Ramp); SAMPLER(sampler_Ramp);
        CBUFFER_START(UnityPerMaterial)
        float _Bands, _Rim, _Gloss, _Outline;
        float4 _LightDirection, _Ink;
        CBUFFER_END
        struct Attributes { float4 positionOS: POSITION; float3 normalOS: NORMAL; };
        struct Varyings { float4 positionCS: SV_POSITION; float3 worldNormal: TEXCOORD0; float3 worldPosition: TEXCOORD1; };
        Varyings Vertex(Attributes input) {
            Varyings o;
            o.worldPosition = TransformObjectToWorld(input.positionOS.xyz);
            o.positionCS = TransformWorldToHClip(o.worldPosition);
            o.worldNormal = TransformObjectToWorldNormal(input.normalOS);
            return o;
        }
        half4 Cel(Varyings input) : SV_Target {
            float3 n = normalize(input.worldNormal), l = normalize(_LightDirection.xyz);
            float3 v = normalize(GetCameraPositionWS() - input.worldPosition);
            float band = min(_Bands - 1.0, floor(saturate(dot(n,l)*0.5+0.5)*_Bands));
            half3 base = SAMPLE_TEXTURE2D(_Ramp, sampler_Ramp, float2((band+0.5)/_Bands,0.5)).rgb;
            float edge = pow(1-max(dot(n,v),0),3);
            float shine = step(0.93,max(dot(n,normalize(l+v)),0));
            return half4(base + edge*_Rim*0.42 + shine*_Gloss*0.42,1);
        }
        Varyings OutlineVertex(Attributes input) {
            input.positionOS.xyz += normalize(input.normalOS) * max(0,_Outline);
            return Vertex(input);
        }
        half4 OutlinePixel(Varyings input) : SV_Target {
            clip(_Outline - 0.00001);
            return _Ink;
        }
        ENDHLSL
        Pass {
            Name "Outline"
            Tags { "LightMode"="SRPDefaultUnlit" }
            Cull Front
            HLSLPROGRAM
            #pragma vertex OutlineVertex
            #pragma fragment OutlinePixel
            ENDHLSL
        }
        Pass {
            Name "Cel"
            Tags { "LightMode"="UniversalForward" }
            HLSLPROGRAM
            #pragma vertex Vertex
            #pragma fragment Cel
            ENDHLSL
        }
    }
}
`;
  return {godot,godotBorder,tres,unity};
}
function toonStudio(root,api){
  const palette=['#29233f','#545076','#8d85b2','#c6bedf','#f0e7ff','#fcf3d8'];
  const ui=setup(root,
    heading('Source model')+modelInput+animationInputs+
    heading('Cel shading')+select('bands','Light bands',[[2,2],[3,3],[4,4],[5,5],[6,6]])+
    '<div class="g3-row-three">'+palette.map((value,i)=>color('c'+i,'Band '+(i+1),value)).join('')+'</div>'+
    row(slider('rim','Rim light',0,100,28),slider('gloss','Specular',0,100,19))+
    slider('outline','Outline width (mm)',0,60,14)+color('ink','Outline colour','#201a2a')+
    slider('angle','Light angle',0,360,42)+check('sweep','Animate light direction')+
    heading('Export')+select('engine','Target',[['godot','Godot 4'],['unity','Unity URP']])+btn('export','Download shader ZIP',true),
    statusBar+'<div id="$id-ramp" class="g32-ramp" aria-label="Current colour ramp"></div>',api,'Orbit the toon shaded model');
  const viewer=new Viewer(ui),animation=animationControls(ui),entries=[];
  let model,styles=[],outlines=[],ramp=null,spin=0;
  ui.set('bands',4);
  const direction=lightDirection(42);
  const config=()=>({colors:palette.slice(0,+ui.val('bands')).map((_,i)=>ui.val('c'+i)),angle:ui.num('angle'),
    rim:ui.num('rim')/100,gloss:ui.num('gloss')/100,outline:ui.num('outline')/1000,ink:ui.val('ink'),useTint:false});
  function restore(){
    for(const [mesh,material] of entries)mesh.material=material;
    outlines.forEach(mesh=>mesh.removeFromParent());outlines=[];
    disposeMaterials(styles);ramp?.dispose();ramp=null;
  }
  function draw(){
    if(!model)return;
    const s=config();
    restore();direction.copy(lightDirection(s.angle));
    palette.forEach((_,i)=>{ui.$('c'+i).parentElement.hidden=i>=s.colors.length;});
    ramp=rampTexture(s.colors);
    for(const [mesh,material] of entries){
      const shade=source=>{const m=shaderMaterial(source,s,{ramp,direction});styles.push(m);return m;};
      mesh.material=Array.isArray(material)?material.map(shade):shade(material);
      if(s.outline>0){
        const ink=new T.ShaderMaterial({
          side:T.BackSide,uniforms:{ink:{value:new T.Color(s.ink)},width:{value:s.outline}},
          vertexShader:`#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform float width;
void main(){
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  transformed += normalize(objectNormal) * width;
  #include <project_vertex>
}`,
          fragmentShader:`uniform vec3 ink;
void main(){
  gl_FragColor=vec4(ink,1.0);
  #include <colorspace_fragment>
}`
        });
        const duplicate=mesh.clone(false);
        duplicate.material=ink;styles.push(ink);duplicate.renderOrder=-1;
        mesh.parent.add(duplicate);outlines.push(duplicate);
      }
    }
    viewer.draw();
    ui.$('ramp').replaceChildren(...s.colors.map(value=>{const swatch=document.createElement('span');swatch.style.background=value;swatch.title=value;return swatch;}));
  }
  function source(next){
    restore();
    if(model)G.disposeObject(model.object);
    entries.length=0;model=next;
    model.object.traverse(mesh=>{if(mesh.isMesh)entries.push([mesh,mesh.material]);});
    animation.setModel(model);viewer.setModel(model.object);draw();
    ui.status(model.name+' · '+entries.length+' meshes');
  }
  ui.model(source);source(sampleRobot());
  const ids=['bands','rim','gloss','outline','ink',...palette.map((_,i)=>'c'+i)];
  for(const id of ids)ui.on(id,'input',draw);
  ui.on('angle','input',()=>{spin=0;direction.copy(lightDirection(ui.num('angle')));viewer.draw();});
  ui.run('export',async()=>{
    const settings=config(),built=toonExports(settings),engine=ui.val('engine');
    const files=[file('ramp.png',await api.png(colorRamp(settings.colors,settings.colors.length*8,4))),file('toon_settings.json',json(settings))];
    if(engine==='godot')files.push(file('gamekit_toon.gdshader',built.godot),file('gamekit_outline.gdshader',built.godotBorder),file('gamekit_toon.tres',built.tres));
    else files.push(file('GamekitToon.shader',built.unity),file('README.txt','Install URP, create a material with Gamekit/Toon URP and assign ramp.png to Colour ramp. Set the ramp filter to Point and disable mipmaps.\n'));
    return ui.zip('gamekit_'+engine+'_toon',files);
  });
  return {viewer,engine:key=>{if(['godot','unity'].includes(key))ui.set('engine',key);},
    tick(delta){
      const moving=animation.tick(delta), sweep=ui.checked('sweep');
      if(sweep){spin=(spin+delta*32)%360;direction.copy(lightDirection(ui.num('angle')+spin));}
      if(moving||sweep){
        outlines.forEach((out,i)=>{
          const base=entries[i][0];out.position.copy(base.position);out.quaternion.copy(base.quaternion);out.scale.copy(base.scale);
          if(base.morphTargetInfluences)out.morphTargetInfluences=base.morphTargetInfluences;
        });
        viewer.draw();
      }
    }};
}

/* Lighting and fog lab */
const LIGHT_PRESETS={
  dawn:{time:6.7,fog:27,sun:1,ambient:.85,exposure:-.15,temperature:.62,sky:'#ce8b91',fogColor:'#cc98a3',ambientColor:'#9da6ce',tone:'aces'},
  noon:{time:12,fog:10,sun:1,ambient:.78,exposure:0,temperature:.03,sky:'#87b7db',fogColor:'#afc6dd',ambientColor:'#afc6e0',tone:'aces'},
  dusk:{time:18.1,fog:32,sun:1,ambient:.65,exposure:-.18,temperature:.59,sky:'#a77b8e',fogColor:'#b58da8',ambientColor:'#8889ae',tone:'aces'},
  overcast:{time:12,fog:34,sun:.31,ambient:1.3,exposure:-.08,temperature:-.18,sky:'#a5b4c5',fogColor:'#bec8d3',ambientColor:'#9eb1cf',tone:'reinhard'},
  night:{time:23.3,fog:25,sun:.7,ambient:.44,exposure:.15,temperature:-.38,sky:'#1d264b',fogColor:'#3d466c',ambientColor:'#7488bc',tone:'agx'}
};
const TONEMAP={linear:T.NoToneMapping,reinhard:T.ReinhardToneMapping,aces:T.ACESFilmicToneMapping,agx:T.AgXToneMapping};
const GODOT_TONE={linear:0,reinhard:1,aces:3,agx:4};
function sampleLighting(){
  const object=new T.Group();object.name='Gamekit ruins';
  part(object,new T.BoxGeometry(16,.4,21),0x788278,0,-.2,0);
  const slab=new T.BoxGeometry(1.75,.17,1.75),stone=[0x757e9d,0x8b859e,0x656c81,0x9a9ab1];
  for(let x=-3;x<=3;x++)for(let z=-5;z<=4;z++)if(Math.abs(x)<2||Math.abs(z)>2){
    part(object,slab,stone[(x*x+z*z+x+24)%stone.length],x*1.82,.08,z*1.85);
  }
  for(const [x,z,height] of [[-4,-3,2],[4,-3,2],[-4,1,3],[4,1,3],[-4,5,1],[4,5,1],[-4,-7,4],[4,-7,4]]){
    part(object,new T.BoxGeometry(1.5,.25,1.5),0x7c829e,x,.17,z);
    part(object,new T.BoxGeometry(.96,height,.96),stone[0],x,height/2+.3,z);
    part(object,new T.BoxGeometry(1.45,.28,1.45),stone[3],x,height+.39,z);
    if(height>2)part(object,new T.CylinderGeometry(.19,.31,.62,6),0xd6f464,x,height+.79,z,{emissive:0x9db347,emissiveIntensity:.30});
  }
  part(object,new T.BoxGeometry(2.3,.21,2.3),0x77769a,0,.2,-3);
  part(object,new T.TorusGeometry(1.6,.24,8,30),0x817fb5,0,2,-4.2);
  part(object,new T.TorusGeometry(1.31,.09,8,30),0x95bad9,0,2,-4.185,{emissive:0x354ca2,emissiveIntensity:.58});
  const scout=sampleRobot().object;scout.scale.setScalar(.55);scout.position.set(.8,.2,1.5);object.add(scout);
  return {object,name:'gamekit_ruins',type:'sample'};
}
function sunAt(time){
  const phase=(time-6)/24*Math.PI*2,h=Math.sin(phase),angle=(time-6)*15-68;
  return {direction:lightDirection(angle,Math.asin(clamp(.91*h,-1,1))/DEG).toArray(),
    height:h,brightness:.09+Math.max(0,h)**.61*2.4};
}
function environmentFiles(s){
  const color=value=>new T.Color(value).convertLinearToSRGB().toArray().map(shaderFloat).join(', ');
  const worldBasis=new T.Matrix4().lookAt(new T.Vector3(...s.direction),new T.Vector3(),new T.Vector3(0,1,0)).elements;
  const basis=[...worldBasis.slice(0,3),...worldBasis.slice(4,7),...worldBasis.slice(8,11),0,0,0].map(shaderFloat).join(', ');
  const godot=`[gd_resource type="Environment" format=3]

[resource]
background_mode = 1
background_color = Color(${color(s.sky)}, 1)
ambient_light_source = 2
ambient_light_color = Color(${color(s.ambientColor)}, 1)
ambient_light_energy = ${shaderFloat(s.ambient)}
tonemap_mode = ${GODOT_TONE[s.tone]}
tonemap_exposure = ${shaderFloat(2**s.exposure)}
fog_enabled = ${s.fog>0}
fog_light_color = Color(${color(s.fogColor)}, 1)
fog_density = ${shaderFloat(s.fog)}
`;
  const scene=`[gd_scene load_steps=2 format=3]

[ext_resource type="Environment" path="gamekit_environment.tres" id="1_environment"]

[node name="GamekitLighting" type="Node3D"]

[node name="Environment" type="WorldEnvironment" parent="."]
environment = ExtResource("1_environment")

[node name="Sun" type="DirectionalLight3D" parent="."]
transform = Transform3D(${basis})
light_color = Color(${color(s.sunColor)}, 1)
light_energy = ${shaderFloat(s.intensity)}
shadow_enabled = true
`;
  const unityColor=value=>'new Color('+color(value).split(', ').map(x=>x+'f').join(', ')+', 1f)';
  const tone=s.tone==='linear'?'None':s.tone==='aces'?'ACES':'Neutral';
  const unity=`using UnityEngine;
using UnityEngine.Rendering;
#if GAMEKIT_URP
using UnityEngine.Rendering.Universal;
#endif

public sealed class GamekitLighting : MonoBehaviour {
    [SerializeField] Light sun;
    [SerializeField] Camera sceneCamera;
#if GAMEKIT_URP
    [SerializeField] Volume volume;
#endif

    void OnEnable() => Apply();

    [ContextMenu("Apply Gamekit lighting")]
    public void Apply() {
        float exposure = Mathf.Pow(2f, ${shaderFloat(s.exposure)}f);
#if GAMEKIT_URP
        if (volume != null) {
            var profile = volume.profile;
            if (profile != null) {
                if (!profile.TryGet(out Tonemapping map)) map = profile.Add<Tonemapping>(true);
                map.mode.Override(TonemappingMode.${tone});
                if (!profile.TryGet(out ColorAdjustments grading)) grading = profile.Add<ColorAdjustments>(true);
                grading.postExposure.Override(${shaderFloat(s.exposure)}f);
                exposure = 1f;
            }
        }
#endif
        RenderSettings.ambientMode = AmbientMode.Flat;
        RenderSettings.ambientLight = ${unityColor(s.ambientColor)} * ${shaderFloat(s.ambient)}f * exposure;
        RenderSettings.fog = ${s.fog>0?'true':'false'};
        RenderSettings.fogMode = FogMode.ExponentialSquared;
        RenderSettings.fogColor = ${unityColor(s.fogColor)};
        RenderSettings.fogDensity = ${shaderFloat(s.fog)}f;
        if (sun != null) {
            sun.type = LightType.Directional;
            sun.color = ${unityColor(s.sunColor)};
            sun.intensity = ${shaderFloat(s.intensity)}f * exposure;
            sun.transform.rotation = Quaternion.LookRotation(new Vector3(${s.direction.map(v=>shaderFloat(-v)+'f').join(', ')}));
        }
        Camera target = sceneCamera != null ? sceneCamera : Camera.main;
        if (target != null) {
            target.clearFlags = CameraClearFlags.SolidColor;
            target.backgroundColor = ${unityColor(s.sky)};
        }
    }
}
`;
  return {godot,scene,unity};
}
function lightingLab(root,api){
  const ui=setup(root,
    heading('Scene')+modelInput+btn('sample','Restore sample ruins')+
    heading('Time of day')+select('preset','Preset',[...Object.keys(LIGHT_PRESETS).map(key=>[key,key[0].toUpperCase()+key.slice(1)]),['custom','Custom']])+
    slider('time','Time (24 h)',0,23.9,12,.1)+slider('sun','Sun intensity',0,2,1,.01)+row(color('sky','Sky','#87b7db'),color('ambientColor','Ambient','#afc6e0'))+
    slider('ambient','Ambient intensity',0,2,.78,.02)+slider('temperature','Temperature',-1,1,0,.02)+
    heading('Fog and exposure')+color('fogColor','Fog colour','#afc6dd')+slider('fog','Fog density',0,85,10)+
    slider('exposure','Exposure (EV)',-2,2,0,.05)+select('tone','Tone mapping',[['linear','Linear'],['reinhard','Reinhard'],['aces','ACES'],['agx','AgX']])+
    heading('Export')+select('engine','Target',[['godot','Godot 4'],['unity','Unity'],['json','JSON']])+
    buttons(btn('export','Download lighting',true),btn('shot','Screenshot')),
    statusBar+'<div class="g32-light-swatches" id="$id-light-samples"></div>',api,'Orbit the lit scene');
  const viewer=new Viewer(ui);viewer.grid.visible=false;
  let model;
  function settings(){
    const time=ui.num('time'),sun=sunAt(time),temperature=ui.num('temperature'),selected=ui.val('preset');
    const day=clamp(sun.height*1.4+.14);
    const sky=new T.Color(ui.val('sky')).lerp(new T.Color(0x0f172f),(1-day)*.64);
    const sunColor=new T.Color(0xf5f3ff).lerp(new T.Color(0xffa568),1-day);
    return {time,temperature,preset:selected,sky:api.grade('#'+sky.getHexString(),temperature),
      sunColor:api.grade('#'+sunColor.getHexString(),temperature),ambientColor:api.grade(ui.val('ambientColor'),temperature*.55),
      fogColor:api.grade(ui.val('fogColor'),temperature*.65),intensity:sun.brightness*ui.num('sun'),
      direction:sun.direction,fog:ui.num('fog')/900,ambient:ui.num('ambient'),exposure:ui.num('exposure'),tone:ui.val('tone')};
  }
  function draw(){
    const s=settings();
    viewer.scene.background=new T.Color(s.sky);
    viewer.scene.fog=s.fog?new T.FogExp2(s.fogColor,s.fog):null;
    viewer.ambient.color.set(s.ambientColor);viewer.ambient.intensity=s.ambient;
    viewer.sun.color.set(s.sunColor);viewer.sun.intensity=s.intensity;
    viewer.sun.position.fromArray(s.direction).multiplyScalar(12);
    if(viewer.renderer){viewer.renderer.toneMapping=TONEMAP[s.tone];viewer.renderer.toneMappingExposure=2**s.exposure;}
    viewer.draw();
    const clock=Math.round(s.time*60),hour=String(Math.floor(clock/60)).padStart(2,'0'),min=String(clock%60).padStart(2,'0');
    ui.status(model.name+' · '+hour+':'+min+' · '+(s.fog?'distance fog':'clear air'));
    ui.$('light-samples').replaceChildren(...[['Sky',s.sky],['Sun',s.sunColor],['Fog',s.fogColor],['Ambient',s.ambientColor]].map(([name,col])=>{
      const line=document.createElement('span'),swatch=document.createElement('i');swatch.style.background=col;line.append(swatch,name);return line;
    }));
  }
  function source(next){if(model)G.disposeObject(model.object);model=next;viewer.setModel(model.object);draw();}
  function preset(name){
    const next=LIGHT_PRESETS[name];if(!next)return;
    ui.set('preset',name);
    for(const [field,value] of Object.entries(next))ui.set(field,value);
    draw();
  }
  ui.model(source);ui.on('sample','click',()=>source(sampleLighting()));
  ui.on('preset','change',()=>preset(ui.val('preset')));
  for(const id of Object.keys(LIGHT_PRESETS.noon))ui.on(id,'input',()=>{ui.set('preset','custom');draw();});
  ui.run('shot',async()=>{
    if(!viewer.renderer)throw new Error('WebGL 2 is required for a scene screenshot.');
    viewer.draw();
    await api.save('gamekit_lighting.png',await api.png(viewer.canvas));
  });
  ui.run('export',async()=>{
    const data=settings(),engine=ui.val('engine');
    if(engine==='json')return api.save('gamekit_lighting.json',json(data));
    const pack=environmentFiles(data);
    const source=engine==='godot'?[file('gamekit_environment.tres',pack.godot),file('gamekit_lighting.tscn',pack.scene)]:
      [file('GamekitLighting.cs',pack.unity),file('README.txt','Attach GamekitLighting to a GameObject and assign the sun and camera. For URP tonemapping and post exposure, add GAMEKIT_URP to the scripting define symbols and assign a global Volume. Reinhard and AgX preview map to Neutral in Unity.\n')];
    return ui.zip('gamekit_'+engine+'_lighting',[...source,file('lighting.json',json(data))]);
  });
  source(sampleLighting());preset('noon');
  return {viewer,engine:key=>{if(['godot','unity'].includes(key))ui.set('engine',key);}};
}

/* Third-person camera lab */
const CAMERA_PRESETS={
  action:{distance:4.9,height:2.1,shoulder:.6,follow:11,rotation:12,ahead:1.1,collision:.18,fov:65,sprintFov:12},
  exploration:{distance:7.4,height:2.9,shoulder:.2,follow:4.8,rotation:6,ahead:1.4,collision:.28,fov:60,sprintFov:6},
  platformer:{distance:8.5,height:3.8,shoulder:0,follow:8,rotation:10,ahead:.65,collision:.23,fov:55,sprintFov:8},
  shoulder:{distance:3.2,height:1.8,shoulder:.85,follow:15,rotation:16,ahead:1.6,collision:.16,fov:53,sprintFov:9}
};
function sampleCourse(){
  const world=new T.Group(),blocks=[];
  function box(x,y,z,w,h,d,c,solid=true){
    const mesh=part(world,new T.BoxGeometry(w,h,d),c,x,y,z);
    if(solid)blocks.push({x,y,z,w,h,d,min:[x-w/2,y-h/2,z-d/2],max:[x+w/2,y+h/2,z+d/2]});
    return mesh;
  }
  box(0,-.27,0,24,.54,29,0x384558,false);
  for(let x=-5;x<=5;x++)for(let z=-6;z<=6;z++){
    const colors=[0x515e73,0x58667b,0x5b687b];
    box(x*2,.012,z*2,1.99,.024,1.99,colors[(x*x+2*z*z)%3],false);
  }
  for(const [x,z] of [[-4,3],[4,3],[-4,-1],[4,-1]])box(x,1.6,z,1.02,3.2,1.1,0x9a8bbe);
  box(-2.65,1.5,-5,1.25,3,6,0x787a9c);box(2.65,1.5,-5,1.25,3,6,0x787a9c);
  box(-8,1,-2,.9,2,8,0x7e8d9a);box(8,1,0,.9,2,8,0x7e8d9a);
  for(let s=0;s<5;s++)box(0,(s+1)*.18,-8.7-s*.7,2.9,(s+1)*.36,.73,0x869c78);
  box(0,.9,-12,6,1.8,2.35,0x98ac83);
  box(6,.68,-6,2.55,1.36,3.4,0xae967f);
  box(6,.86,-9,2.6,1.72,1.9,0xa99985);
  for(let z=-10;z<=10;z+=2){
    box(0,.035,z,Math.abs(z)>6?.6:.34,.014,.05,0xd0c591,false);
  }
  for(const [x,z] of [[-5,8],[5,8],[-5,-8],[5,-8]]){
    const marker=part(world,new T.OctahedronGeometry(.35),0xcee873,x,.69,z,{emissive:0xa6b74d,emissiveIntensity:.3});
    marker.rotation.y=Math.PI/4;
  }
  return {world,blocks};
}
function rayBox(start,end,block,radius){
  const delta=end.map((q,i)=>q-start[i]);let lo=0,hi=1;
  for(let i=0;i<3;i++){
    const a=block.min[i]-radius,b=block.max[i]+radius;
    if(Math.abs(delta[i])<1e-8){if(start[i]<a||start[i]>b)return 1;continue;}
    const first=(a-start[i])/delta[i],last=(b-start[i])/delta[i];
    lo=Math.max(lo,Math.min(first,last));hi=Math.min(hi,Math.max(first,last));
    if(lo>hi)return 1;
  }
  return lo;
}
function cameraScripts(s){
  const f=shaderFloat;
  const gd=`extends Node3D
## Add to a Node3D and assign target. Use a collision layer that excludes the player.
@export var target: Node3D
@export_flags_3d_physics var mask := 1
@export var sprinting := false
@export var orbit_yaw := 0.0
var arm := SpringArm3D.new()
var camera := Camera3D.new()
var initialized := false
var aim := Vector3.ZERO

func _ready() -> void:
    arm.collision_mask = mask
    arm.margin = ${f(s.collision)}
    var probe := SphereShape3D.new()
    probe.radius = ${f(s.collision)}
    arm.shape = probe
    add_child(arm)
    arm.add_child(camera)
    camera.make_current()

func _physics_process(delta: float) -> void:
    if not is_instance_valid(target):
        return
    var anchor := target.global_position + Vector3.UP * ${f(s.height)}
    var bv := target.global_basis.orthonormalized()
    var forward := (-bv.z).rotated(Vector3.UP, orbit_yaw)
    forward.y = 0.0
    forward = forward.normalized() if forward.length_squared() > 0.0001 else Vector3.FORWARD
    var right := forward.cross(Vector3.UP)
    var offset := -forward * ${f(s.distance)} + right * ${f(s.shoulder)}
    var look_target := target.global_position + Vector3.UP * 1.28 + forward * ${f(s.ahead)}
    var p := 1.0 - exp(-${f(s.follow)} * delta)
    var r := 1.0 - exp(-${f(s.rotation)} * delta)
    if not initialized:
        arm.global_position = anchor
        aim = look_target
        initialized = true
    arm.global_position = arm.global_position.lerp(anchor, p)
    arm.global_basis = Basis.looking_at(-offset.normalized(), Vector3.UP)
    arm.spring_length = offset.length()
    aim = aim.lerp(look_target, r)
    if camera.global_position.distance_squared_to(aim) > 0.0001:
        camera.look_at(aim)
    var desired_fov := ${f(s.fov)} + (${f(s.sprintFov)} if sprinting else 0.0)
    camera.fov = lerpf(camera.fov, desired_fov, r)
`;
  const cs=`using UnityEngine;

// Attach to a perspective Camera and assign its target. Exclude the player layer from collisionMask.
[RequireComponent(typeof(Camera))]
public sealed class GamekitFollowCamera : MonoBehaviour {
    public Transform target;
    public LayerMask collisionMask = ~0;
    public bool sprinting;
    public float orbitYaw;
    private Camera sceneCamera;
    private Vector3 anchor, aim;
    private bool initialized;

    void Awake() => sceneCamera = GetComponent<Camera>();

    void LateUpdate() {
        if (target == null) return;
        Vector3 forward = Quaternion.AngleAxis(orbitYaw, Vector3.up) * target.forward;
        forward.y = 0f;
        forward = forward.sqrMagnitude > 0.0001f ? forward.normalized : Vector3.forward;
        Vector3 right = Vector3.Cross(Vector3.up, forward);
        Vector3 wantedAnchor = target.position + Vector3.up * ${f(s.height)}f;
        Vector3 wantedAim = target.position + Vector3.up * 1.28f + forward * ${f(s.ahead)}f;
        float move = 1f - Mathf.Exp(-${f(s.follow)}f * Time.deltaTime);
        float turn = 1f - Mathf.Exp(-${f(s.rotation)}f * Time.deltaTime);
        if (!initialized) {
            anchor = wantedAnchor;
            aim = wantedAim;
            initialized = true;
        }
        anchor = Vector3.Lerp(anchor,wantedAnchor,move);
        aim = Vector3.Lerp(aim,wantedAim,turn);
        Vector3 offset = -forward * ${f(s.distance)}f + right * ${f(s.shoulder)}f;
        Vector3 direction = offset.normalized;
        float distance = offset.magnitude;
        if (Physics.SphereCast(anchor,${f(s.collision)}f,direction,out var hit,distance,collisionMask,QueryTriggerInteraction.Ignore))
            distance = Mathf.Max(.08f, hit.distance - .06f);
        transform.position = anchor + direction * distance;
        if ((aim-transform.position).sqrMagnitude > 0.0001f) transform.rotation = Quaternion.LookRotation(aim-transform.position);
        sceneCamera.fieldOfView = Mathf.Lerp(sceneCamera.fieldOfView, ${f(s.fov)}f + (sprinting ? ${f(s.sprintFov)}f : 0f), turn);
    }
}
`;
  return {gd,cs};
}
function cameraLab(root,api){
  const ui=setup(root,heading('Camera preset')+select('preset','Preset',[['action','Action'],['exploration','Exploration'],['platformer','Platformer'],['shoulder','Over the shoulder'],['custom','Custom']])+
    slider('distance','Follow distance (m)',1.5,12,4.9,.1)+slider('height','Follow height (m)',1.15,4.8,2.1,.05)+
    slider('shoulder','Shoulder offset (m)',-1.5,1.5,.6,.05)+slider('follow','Position response',1,20,11,.2)+
    slider('rotation','Rotation response',1,22,12,.2)+slider('ahead','Look-ahead (m)',0,3,1.1,.05)+
    slider('collision','Collision radius (m)',.04,.6,.18,.01)+slider('fov','Field of view (°)',36,95,65)+
    slider('sprintFov','Sprint FOV boost (°)',0,25,12)+buttons(btn('reset','Reset course'),btn('jumpSync','Use Jump Tuner settings'))+
    heading('Export')+select('engine','Target',[['godot','Godot 4'],['unity','Unity'],['json','JSON']])+btn('export','Download camera',true),
    '<p class="cap g32-game-help">Drag or use arrow keys to look. Use the buttons or focus the view for WASD, Shift to sprint and Space to jump.</p>'+
    '<div class="g32-game-controls" aria-label="On-screen movement controls">'+
      [['Space','Jump'],['KeyW','Forward'],['ShiftLeft','Sprint'],['KeyA','Left'],['KeyS','Back'],['KeyD','Right']]
      .map(([key,name])=>`<button type="button" class="btn" data-move="${key}">${name}</button>`).join('')+
    '</div>'+statusBar,api,'Play the third-person camera test course');
  const viewer=new Viewer(ui,{orbit:false,grid:false}),{world,blocks}=sampleCourse();
  viewer.scene.add(world);
  viewer.camera.near=.075;viewer.camera.far=130;
  viewer.scene.background=new T.Color(0x8c9fbd);
  viewer.scene.fog=new T.FogExp2(0x8c9fbd,.018);
  const player=new T.Group();viewer.scene.add(player);
  part(player,new T.CapsuleGeometry(.30,.92,6,14),0xc1cb83,0,.78,0);
  part(player,new T.SphereGeometry(.29,16,10),0xf4edd9,0,1.40,.02);
  const visor=part(player,new T.SphereGeometry(.237,16,8),0x344f70,0,1.39,-.15);
  visor.scale.set(.92,.60,.71);
  part(player,new T.BoxGeometry(.49,.37,.23),0x8d81b1,0,.95,.20);
  const pos=new T.Vector3(),anchor=new T.Vector3(),aim=new T.Vector3(),cam=new T.Vector3();
  let yaw=0,pitch=.13,orbit=0,appliedPitch=.13,vy=0,grounded=true,jump=false,drag=null,opts,sprinting=false,lastStatus='';
  const held=new Set(),direction=new T.Vector3(),move=new T.Vector3();
  let physics=api.jump();
  function config(){return Object.fromEntries(Object.keys(CAMERA_PRESETS.action).map(key=>[key,ui.num(key)]));}
  function preset(key){for(const [name,value] of Object.entries(CAMERA_PRESETS[key]))ui.set(name,value);opts=config();}
  function isOver(x,z,block,radius){return x>block.min[0]-radius&&x<block.max[0]+radius&&z>block.min[2]-radius&&z<block.max[2]+radius;}
  const body=.30, stepHeight=.38;
  function floorAt(x,z,limit){
    return blocks.reduce((best,b)=>isOver(x,z,b,body*.65)&&b.max[1]<=limit?Math.max(best,b.max[1]):best,0);
  }
  function canMove(x,z){
    return Math.abs(x)<11.6&&Math.abs(z)<13.8&&!blocks.some(b=>isOver(x,z,b,body)&&b.min[1]<pos.y+1.65&&b.max[1]>pos.y+stepHeight);
  }
  function cameraStep(dt,force=false){
    appliedPitch=force?pitch:appliedPitch+(pitch-appliedPitch)*(1-Math.exp(-dt*opts.rotation));
    const dyaw=Math.atan2(Math.sin(yaw-orbit),Math.cos(yaw-orbit));
    orbit=force?yaw:orbit+dyaw*(1-Math.exp(-dt*opts.rotation));
    direction.set(Math.sin(orbit),0,-Math.cos(orbit));
    const focus=pos.clone().add(new T.Vector3(0,opts.height,0));
    const target=pos.clone().addScaledVector(direction,opts.ahead).add(new T.Vector3(0,1.28,0));
    const tx=force?1:1-Math.exp(-dt*opts.follow),rx=force?1:1-Math.exp(-dt*opts.rotation);
    anchor.lerp(focus,tx);aim.lerp(target,rx);
    const raw=anchor.clone().addScaledVector(direction,-opts.distance*Math.cos(appliedPitch))
      .add(new T.Vector3(-direction.z * opts.shoulder,opts.distance*Math.sin(appliedPitch),direction.x*opts.shoulder));
    const floor=Math.max(.26,floorAt(raw.x,raw.z,anchor.y)+.2);raw.y=Math.max(raw.y,floor);
    let collision=1;
    for(const block of blocks)collision=Math.min(collision,rayBox(anchor.toArray(),raw.toArray(),block,opts.collision));
    cam.copy(anchor).lerp(raw,collision<1?Math.max(.05,collision-.018):1);
    viewer.camera.position.copy(cam);viewer.camera.lookAt(aim);
    viewer.camera.fov+=(opts.fov+(sprinting?opts.sprintFov:0)-viewer.camera.fov)*rx;
    viewer.camera.updateProjectionMatrix();
    const text=collision<.999?'Camera pushed in by obstacle':sprinting?'Sprint · FOV widens':grounded?'On the course':'Jumping';
    if(text!==lastStatus){lastStatus=text;ui.status(text);}
    viewer.draw();
  }
  function reset(){
    held.clear();pos.set(0,0,8);yaw=0;pitch=.13;vy=0;grounded=true;sprinting=false;jump=false;
    player.position.copy(pos);player.rotation.y=0;cameraStep(1,true);
  }
  function update(dt){
    const f=(held.has('KeyW')?1:0)-(held.has('KeyS')?1:0),s=(held.has('KeyD')?1:0)-(held.has('KeyA')?1:0);
    const moving=f||s;
    sprinting=!!moving&&(held.has('ShiftLeft')||held.has('ShiftRight'));
    if(moving){
      move.set(Math.sin(yaw)*f+Math.cos(yaw)*s,0,-Math.cos(yaw)*f+Math.sin(yaw)*s).normalize();
      const speed=(sprinting?6.2:3.9)*dt,x=pos.x+move.x*speed,z=pos.z+move.z*speed;
      if(canMove(x,pos.z))pos.x=x;
      if(canMove(pos.x,z))pos.z=z;
      const desired=Math.atan2(move.x,move.z)+Math.PI,d=desired-player.rotation.y;
      player.rotation.y+=Math.atan2(Math.sin(d),Math.cos(d))*Math.min(1,12*dt);
    }
    if(jump&&grounded){vy=physics.speed;grounded=false;}
    jump=false;
    if(!grounded){vy-=(vy>0?physics.gravity:physics.fallGravity)*dt;pos.y+=vy*dt;}
    const floor=floorAt(pos.x,pos.z,pos.y+(grounded?stepHeight:.048));
    if(vy<=0&&pos.y<=floor){pos.y=floor;vy=0;grounded=true;}
    else if(grounded){
      if(pos.y-floor>.075){grounded=false;vy=0;}
      else pos.y=floor;
    }
    player.position.copy(pos);
    cameraStep(dt);
  }
  const supported=new Set(['KeyA','KeyW','KeyS','KeyD','ShiftLeft','ShiftRight','Space']);
  function keyDown(event){
    if(supported.has(event.code)){held.add(event.code);if(event.code==='Space'&&!event.repeat)jump=true;}
    else if(event.key==='ArrowLeft')yaw-=.12;
    else if(event.key==='ArrowRight')yaw+=.12;
    else if(event.key==='ArrowUp')pitch=clamp(pitch+.09,-.26,.75);
    else if(event.key==='ArrowDown')pitch=clamp(pitch-.09,-.26,.75);
    else return;
    event.preventDefault();event.stopPropagation();
  }
  viewer.canvas.addEventListener('keydown',keyDown);
  viewer.canvas.addEventListener('keyup',e=>{if(supported.has(e.code)){held.delete(e.code);e.preventDefault();e.stopPropagation();}});
  viewer.canvas.addEventListener('blur',()=>held.clear());
  viewer.canvas.addEventListener('pointerdown',e=>{viewer.canvas.focus({preventScroll:true});viewer.canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY];});
  viewer.canvas.addEventListener('pointermove',e=>{
    if(!drag)return;
    yaw-=(e.clientX-drag[0])*.008;pitch=clamp(pitch+(e.clientY-drag[1])*.007,-.26,.75);drag=[e.clientX,e.clientY];
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])viewer.canvas.addEventListener(event,()=>{drag=null;});
  const taps=ui.stage.querySelectorAll('[data-move]');
  taps.forEach(button=>{
    const key=button.dataset.move;
    button.addEventListener('pointerdown',e=>{e.preventDefault();button.setPointerCapture(e.pointerId);held.add(key);if(key==='Space')jump=true;});
    for(const event of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(event,()=>held.delete(key));
    button.addEventListener('click',e=>{
      if(e.detail)return;
      if(key==='Space')jump=true;else{held.add(key);setTimeout(()=>held.delete(key),180);}
    });
  });
  ui.on('preset','change',()=>{if(CAMERA_PRESETS[ui.val('preset')])preset(ui.val('preset'));});
  for(const id of Object.keys(CAMERA_PRESETS.action))ui.on(id,'input',()=>{ui.set('preset','custom');opts=config();});
  ui.on('reset','click',reset);
  ui.on('jumpSync','click',()=>{physics=api.jump();api.toast('Jump Tuner settings loaded');});
  ui.run('export',async()=>{
    const s=config(),format=ui.val('engine'),data={...s,jump:physics};
    if(format==='json')return api.save('gamekit_camera.json',json(data));
    const code=cameraScripts(s);
    const guide=format==='godot'?'Attach the script to a Node3D. Assign a target, set the collision mask to exclude the player, and update sprinting from your player controller.':
      'Attach GamekitFollowCamera to a perspective Camera. Assign a target and exclude its collision layer. Update sprinting and orbitYaw from your controller.';
    return ui.zip('gamekit_'+format+'_camera',[file(format==='godot'?'gamekit_follow_camera.gd':'GamekitFollowCamera.cs',format==='godot'?code.gd:code.cs),
      file('camera_settings.json',json(data)),file('README.txt',guide+'\n')]);
  });
  preset('action');reset();
  return {viewer,tick:viewer.renderer?update:null,deactivate:()=>{held.clear();drag=null;},
    engine:key=>{if(['godot','unity'].includes(key))ui.set('engine',key);}};
}
const tools={baker,inspect3d:inspector,toon3d:toonStudio,light3d:lightingLab,camera3d:cameraLab};
let active=null,clock=0;
function animate(time){
  if(!active)return;
  const now=active;
  const elapsed=clock?Math.min(.05,(time-clock)/1000):0;
  clock=time;
  if(!document.hidden&&elapsed>0)now.tick(elapsed);
  if(active===now)active.frame=requestAnimationFrame(animate);
}
function leave(){
  if(!active)return;
  cancelAnimationFrame(active.frame);active.viewer.active=false;active.deactivate?.();active=null;clock=0;
}
window.GamekitWave2={
  open(id,root,api,engine){
    if(!editors.has(id)){
      const editor=tools[id](root,api);
      editors.set(id,editor);editor.engine?.(engine);
    }
    const editor=editors.get(id);
    if(active!==editor){
      leave();active=editor;
      if(editor.tick)editor.frame=requestAnimationFrame(animate);
    }
    editor.viewer.active=true;editor.viewer.theme();
  },
  leave,
  engine(value){for(const editor of editors.values())editor.engine?.(value);},
  theme(){for(const editor of editors.values())editor.viewer.theme();}
};
})();
