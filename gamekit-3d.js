/* Gamekit Wave 1 3D tools. Downloaded only while opening the 3D category's editors. */
(() => {
'use strict';

const instances = new Map();
const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const int = (n, lo, hi) => Math.round(clamp(n, lo, hi));
const vec = {
  sub: (a, b) => a.map((x, i) => x - b[i]),
  sum: (a, b) => a.map((x, i) => x + b[i]),
  scale: (a, k) => a.map(x => x * k),
  dot: (a, b) => a.reduce((v, x, i) => v + x * b[i], 0),
  cross: ([x, y, z], [u, v, w]) => [y*w-z*v, z*u-x*w, x*v-y*u],
  unit(a) { return this.scale(a, 1 / (Math.hypot(...a) || 1)); }
};
const canvas = (w, h) => Object.assign(document.createElement('canvas'), {width:w, height:h});
const context = c => c.getContext('2d', {willReadFrequently:true});
const basename = name => name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_') || 'gamekit';
const json = data => JSON.stringify(data, null, 2) + '\n';
const rgb = color => color.match(/[\da-f]{2}/gi).map(part => parseInt(part, 16) / 255);
const file = (name, data) => ({name, data});
function hashRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const slider = (id, name, min, max, value, step = 1) =>
  `<label class="f g3-slider">${name}<output for="${id}"></output><input type="range" id="${id}" min="${min}" max="${max}" value="${value}" step="${step}"></label>`;
const number = (id, name, min, max, value, step = 1) =>
  `<label class="f">${name}<input type="number" id="${id}" min="${min}" max="${max}" value="${value}" step="${step}"></label>`;
const options = (id, name, values) => `<label class="f">${name}<select id="${id}">${values.map(([v, text])=>`<option value="${v}">${text}</option>`).join('')}</select></label>`;
const button = (id, label, primary = false) => `<button type="button" class="btn${primary?' pri':''}" id="${id}">${label}</button>`;
const upload = (id, label, accept, multiple = false) => `<label class="btn g3-upload">${label}<input type="file" id="${id}" class="sr-only" accept="${accept}"${multiple?' multiple':''}></label>`;
const check = (id, label, checked = false) => `<label class="ck"><input type="checkbox" id="${id}"${checked?' checked':''}>${label}</label>`;
const row = (...items) => `<div class="row">${items.join('')}</div>`;
const actions = (...items) => `<div class="btns">${items.join('')}</div>`;
const title = label => `<h3 tabindex="-1">${label}</h3>`;
const preview = label => `<canvas width="640" height="400" class="g3-view" tabindex="0" aria-label="${label}"></canvas>
  <div class="g3-fallback" role="status" hidden>This browser or device could not start WebGL 2. You can still edit and export here. <a href="#tools">Back to the tool library</a>.</div>
  <p class="cap g3-orbit-hint">Drag or use arrow keys to orbit. Scroll or use + and − to zoom.</p>`;
function panel(root, controls, stage, api) {
  const ctl = root.querySelector('.ctl'), host = root.querySelector('.stage');
  ctl.innerHTML = controls;
  host.innerHTML = stage;
  const $ = id => root.querySelector('#' + id);
  const listen = (id, type, fn) => $(id).addEventListener(type, fn);
  const showError = error => api.toast(error.message || String(error));
  const run = (id, fn) => listen(id, 'click', async () => {
    const btn = $(id);
    if (btn.disabled) return;
    btn.disabled = true;
    try { await fn(); } catch (error) { showError(error); } finally { btn.disabled = false; }
  });
  for (const field of ctl.querySelectorAll('input[type=range]')) {
    const out = field.closest('label').querySelector('output');
    const update = () => {out.value = field.value;};
    update();
    field.addEventListener('input', update);
  }
  const read = (id, fn) => listen(id, 'change', async event => {
    const files = [...event.target.files];
    event.target.value = '';
    if (files.length) try { await fn(files); } catch (error) { showError(error); }
  });
  return {$, host, run, read, listen, set: (id,text) => {$(id).textContent = text;},
    value: id => $(id).value,
    num: id => {
      const field = $(id);
      const fallback = Number(field.defaultValue);
      return clamp(field.value === '' || !Number.isFinite(+field.value) ? fallback : +field.value, +field.min, +field.max);
    },
    zip: async (name, files) => api.save(name + '.zip', await api.zip(files)),
    png: async (name, image) => api.save(name + '.png', await api.png(image))};
}
async function checkedImage(source, api, maximum = 4096) {
  if (source.size > 32 * 1024 * 1024) throw new Error('Use an image smaller than 32 MB.');
  const image = await api.image(source);
  if (Math.max(image.width, image.height) > maximum) throw new Error('Use an image up to ' + maximum + ' pixels per side.');
  return image;
}
function rgbaCanvas(w, h, pixel) {
  const c = canvas(w, h), g = context(c), data = g.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const rgba = pixel(x, y, i);
    data.data.set(rgba, i * 4);
  }
  g.putImageData(data, 0, 0);
  return c;
}
function heightCanvas(data, w, h = w) {
  return rgbaCanvas(w, h, (_, __, i) => {const v = clamp(data[i]) * 255; return [v,v,v,255];});
}
function mesh() {
  return {position:[], normal:[], color:[], uv:[], indices:[]};
}
function addVertex(surface, point, normal, color, uv = [0,0]) {
  surface.position.push(...point);
  surface.normal.push(...normal);
  surface.color.push(...color);
  surface.uv.push(...uv);
}
function addQuad(surface, corners, n, c, uv = [[0,0],[1,0],[1,1],[0,1]]) {
  const start = surface.position.length / 3;
  corners.forEach((point, i) => addVertex(surface, point, n, c, uv[i]));
  surface.indices.push(start,start+1,start+2,start,start+2,start+3);
}
function encodeGLB(surface, name) {
  const bytes = [], accessors = [], views = [];
  let offset = 0;
  function attribute(list, size, type, target) {
    const data = type === 5125 ? Uint32Array.from(list) : Float32Array.from(list);
    views.push({buffer:0, byteOffset:offset, byteLength:data.byteLength, target});
    const accessor = {bufferView:views.length-1, componentType:type, count:data.length / size, type:['','SCALAR','VEC2','VEC3'][size]};
    if (!accessors.length) {
      accessor.min = [Infinity,Infinity,Infinity];
      accessor.max = [-Infinity,-Infinity,-Infinity];
      for (let i = 0; i < data.length; i++) {
        accessor.min[i%3] = Math.min(accessor.min[i%3],data[i]);
        accessor.max[i%3] = Math.max(accessor.max[i%3],data[i]);
      }
    }
    accessors.push(accessor);
    bytes.push(new Uint8Array(data.buffer));
    offset += data.byteLength;
    return accessors.length-1;
  }
  const attributes = {POSITION:attribute(surface.position,3,5126,34962), NORMAL:attribute(surface.normal,3,5126,34962),
    COLOR_0:attribute(surface.color,3,5126,34962), TEXCOORD_0:attribute(surface.uv,2,5126,34962)};
  const indices = attribute(surface.indices,1,5125,34963);
  const manifest = new TextEncoder().encode(JSON.stringify({
    asset:{version:'2.0', generator:'Gamekit'}, scene:0, scenes:[{nodes:[0]}],
    nodes:[{name, mesh:0}], meshes:[{name, primitives:[{attributes,indices,material:0}]}],
    materials:[{pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.85}}],
    buffers:[{byteLength:offset}], bufferViews:views, accessors
  }));
  const padded = Math.ceil(manifest.length / 4) * 4;
  const header = new DataView(new ArrayBuffer(20));
  [0x46546c67,2,28+padded+offset,padded,0x4e4f534a].forEach((word,i)=>header.setUint32(i*4,word,true));
  const info = new DataView(new ArrayBuffer(8));
  info.setUint32(0,offset,true); info.setUint32(4,0x004e4942,true);
  return new Blob([header.buffer,manifest,new Uint8Array(padded-manifest.length).fill(32),info.buffer,...bytes], {type:'model/gltf-binary'});
}

const VS = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
layout(location=3) in vec2 uv;
uniform mat4 viewProjection;
out vec3 n; out vec3 vColor; out vec2 texcoord; out vec3 point;
void main(){ n=normal; vColor=color; texcoord=uv; point=position; gl_Position=viewProjection*vec4(position,1.0); }`;
const FS = `#version 300 es
precision highp float;
in vec3 n; in vec3 vColor; in vec2 texcoord; in vec3 point;
out vec4 pixel;
uniform vec3 eye;
uniform vec3 light;
uniform vec3 gridColor;
uniform bool textured;
uniform bool unlit;
uniform bool isGrid;
uniform bool isSky;
uniform bool useMaterial;
uniform float uvScale;
uniform sampler2D image;
uniform sampler2D normMap;
uniform sampler2D ormMap;
void main(){
  if(isGrid){pixel=vec4(gridColor,.72);return;}
  if(isSky){
    vec3 ray=normalize(point);
    vec2 st=vec2(fract(atan(ray.x,ray.z)/(2.0*3.14159265359)+.5),acos(clamp(ray.y,-1.0,1.0))/3.14159265359);
    pixel=texture(image,st);return;
  }
  vec2 uv=texcoord*uvScale;
  vec3 albedo=textured?texture(image,uv).rgb:vColor;
  if(unlit){pixel=vec4(albedo,1.0);return;}
  vec3 N=normalize(n);
  float ao=1.0;float roughness=.85;float metallic=0.0;
  if(useMaterial){
    vec3 tangent=normalize(abs(N.y)>.995?vec3(1,0,0):cross(vec3(0,1,0),N));
    vec3 bitangent=normalize(cross(N,tangent));
    vec3 detail=texture(normMap,uv).xyz*2.0-1.0;
    N=normalize(tangent*detail.x-bitangent*detail.y+N*detail.z);
    vec3 orm=texture(ormMap,uv).rgb;ao=orm.r;roughness=orm.g;metallic=orm.b;
  }
  vec3 L=normalize(light);
  vec3 V=normalize(eye-point);
  vec3 H=normalize(L+V);
  float lambert=max(dot(N,L),0.0);
  float spec=pow(max(dot(N,H),0.0),mix(140.0,4.0,roughness))*mix(.25,.85,metallic)*(1.0-roughness*.55);
  pixel=vec4(albedo*(.28+.72*lambert)*mix(.42,1.0,ao)*(1.0-metallic*.25)+spec*mix(vec3(1),albedo,metallic),1.0);
}`;
function perspective(aspect, fov = Math.PI / 4) {
  const a = 1 / Math.tan(fov/2), near = .025, far = 150, w = 1 / (near-far);
  return [a/aspect,0,0,0, 0,a,0,0, 0,0,(near+far)*w,-1, 0,0,2*near*far*w,0];
}
function lookAt(eye,target) {
  const z = vec.unit(vec.sub(eye,target)), x = vec.unit(vec.cross([0,1,0],z)), y = vec.cross(z,x);
  return [x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0, -vec.dot(x,eye),-vec.dot(y,eye),-vec.dot(z,eye),1];
}
function matrix(a,b) {
  return b.map((_, i) => {
    const col = Math.floor(i / 4)*4, row = i%4;
    return a[row]*b[col]+a[4+row]*b[col+1]+a[8+row]*b[col+2]+a[12+row]*b[col+3];
  });
}
function sphere(r = 1, levels = 32, segments = 48) {
  const m = mesh();
  for (let y = 0; y <= levels; y++) for (let x = 0; x <= segments; x++) {
    const phi = y / levels * Math.PI, theta = x/segments*2*Math.PI;
    const p = [Math.sin(phi)*Math.sin(theta), Math.cos(phi), Math.sin(phi)*Math.cos(theta)];
    addVertex(m, vec.scale(p,r),p,[1,1,1],[x/segments,y/levels]);
    if (x && y) {
      const a = y*(segments+1)+x, b = a-segments-1;
      m.indices.push(a,b,b-1,a,b-1,a-1);
    }
  }
  return m;
}
function gridMesh() {
  const m = mesh(), color = [.5,.5,.5];
  for (let i=-6;i<=6;i++) for (const p of [[i,-.005,-6],[i,-.005,6],[-6,-.005,i],[6,-.005,i]]) {
    addVertex(m,p,[0,1,0],color);
    m.indices.push(m.indices.length);
  }
  return m;
}
class View3D {
  constructor(container,{sky=false,grid=true}={}) {
    this.canvas=container.querySelector('.g3-view');
    this.gl=this.canvas.getContext('webgl2',{antialias:true,alpha:false,preserveDrawingBuffer:true});
    this.grid=grid;
    this.sky=sky;
    this.yaw=sky?0:.73;
    this.pitch=sky?0:.51;
    this.distance=7.5;
    this.focus=[0,.5,0];
    this.unlit=false;
    this.uvScale=1;
    this.light=[.6,1,.52];
    if (!this.gl) {
      this.canvas.hidden=true;
      container.querySelector('.g3-orbit-hint').hidden=true;
      container.querySelector('.g3-fallback').hidden=false;
      return;
    }
    const gl=this.gl;
    this.program=gl.createProgram();
    for (const [type,source] of [[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS]]) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(this.program,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(this.program);
    if (!gl.getProgramParameter(this.program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.program));
    const valid=['viewProjection','eye','light','gridColor','textured','unlit','isGrid','isSky','useMaterial','uvScale','image','normMap','ormMap'];
    this.u=Object.fromEntries(valid.map(name=>[name,gl.getUniformLocation(this.program,name)]));
    this.textures=[0,1,2].map(()=>gl.createTexture());
    this.blank=canvas(1,1);
    this.textures.forEach((_,i)=>this.texture(i,this.blank));
    if (grid) this.gridShape=this.upload(gridMesh());
    if (sky) this.setMesh(sphere(35,32,64));
    this.cameraEvents();
    this.resize=new ResizeObserver(()=>this.draw());
    this.resize.observe(this.canvas);
    this.canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();container.querySelector('.g3-fallback').hidden=false;});
    this.canvas.addEventListener('webglcontextrestored',()=>{container.querySelector('.g3-fallback').textContent='The 3D preview was interrupted. Reload the page to restart it.';});
  }
  cameraEvents() {
    let drag;
    const c=this.canvas, redraw=()=>this.draw();
    c.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      drag=[e.clientX,e.clientY];c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove',e=>{
      if(!drag)return;
      this.yaw+=(e.clientX-drag[0])*.008*(this.sky?1:-1);
      this.pitch=clamp(this.pitch+(e.clientY-drag[1])*.008,-1.48,1.48);
      drag=[e.clientX,e.clientY];redraw();
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture'])c.addEventListener(event,()=>{drag=null;});
    const zoom=delta=>{
      this.distance=clamp(this.distance*Math.exp(delta),1.7,30);redraw();
    };
    c.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY*.001);},{passive:false});
    c.addEventListener('keydown',e=>{
      if(e.key==='ArrowLeft')this.yaw-=.17;
      else if(e.key==='ArrowRight')this.yaw+=.17;
      else if(e.key==='ArrowUp')this.pitch=clamp(this.pitch+.13,-1.48,1.48);
      else if(e.key==='ArrowDown')this.pitch=clamp(this.pitch-.13,-1.48,1.48);
      else if(['+','=','-'].includes(e.key))zoom(e.key==='-'?.12:-.12);
      else return;
      e.preventDefault();redraw();
    });
  }
  texture(i,bitmap,repeat=false) {
    if(!this.gl)return;
    const gl=this.gl;
    gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,this.textures[i]);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,repeat||this.sky?gl.REPEAT:gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  upload(surface) {
    const gl=this.gl,vao=gl.createVertexArray(),buffers=[];
    gl.bindVertexArray(vao);
    for(const [i,key,size] of [[0,'position',3],[1,'normal',3],[2,'color',3],[3,'uv',2]]){
      const buf=gl.createBuffer();buffers.push(buf);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
      gl.bufferData(gl.ARRAY_BUFFER,Float32Array.from(surface[key]),gl.STATIC_DRAW);
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,gl.FLOAT,false,0,0);
    }
    const index=gl.createBuffer();buffers.push(index);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,Uint32Array.from(surface.indices),gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return {vao,buffers,count:surface.indices.length};
  }
  setMesh(surface) {
    if(!this.gl)return;
    if(this.shape){
      this.shape.buffers.forEach(buf=>this.gl.deleteBuffer(buf));
      this.gl.deleteVertexArray(this.shape.vao);
    }
    this.shape=this.upload(surface);
    this.draw();
  }
  draw() {
    const gl=this.gl,c=this.canvas;
    if(!gl||gl.isContextLost()||!c.clientWidth)return;
    const width=Math.min(900,c.clientWidth*Math.min(devicePixelRatio||1,1.65)),height=Math.round(width*.625);
    if(c.width!==Math.round(width)||c.height!==height){c.width=Math.round(width);c.height=height;}
    gl.viewport(0,0,c.width,c.height);
    const theme=document.documentElement.dataset.theme==='light';
    gl.clearColor(...(theme?[.87,.90,.94]:[.071,.085,.124]),1);
    gl.enable(gl.DEPTH_TEST);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(this.program);
    const ray=[Math.sin(this.yaw)*Math.cos(this.pitch),Math.sin(this.pitch),Math.cos(this.yaw)*Math.cos(this.pitch)];
    const eye=this.sky?[0,0,0]:vec.sum(this.focus,vec.scale(ray,this.distance));
    const dest=this.sky?ray:this.focus, u=this.u;
    gl.uniformMatrix4fv(u.viewProjection,false,matrix(perspective(c.width/c.height,this.sky?clamp(this.distance*.15,.4,1.7):undefined),lookAt(eye,dest)));
    gl.uniform3fv(u.eye,eye);gl.uniform3fv(u.light,this.light);
    gl.uniform3fv(u.gridColor,theme?[.49,.55,.65]:[.21,.25,.35]);
    gl.uniform1i(u.textured,!!this.textured);gl.uniform1i(u.unlit,!!this.unlit);
    gl.uniform1i(u.isSky,this.sky);gl.uniform1i(u.useMaterial,!!this.useMaterial);
    gl.uniform1i(u.image,0);gl.uniform1i(u.normMap,1);gl.uniform1i(u.ormMap,2);
    gl.uniform1f(u.uvScale,this.uvScale);
    for(const [i,tex] of this.textures.entries()){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex);}
    if(this.gridShape){
      gl.uniform1i(u.isGrid,1);gl.bindVertexArray(this.gridShape.vao);gl.drawElements(gl.LINES,this.gridShape.count,gl.UNSIGNED_INT,0);
    }
    if(this.shape){
      gl.uniform1i(u.isGrid,0);gl.bindVertexArray(this.shape.vao);gl.drawElements(gl.TRIANGLES,this.shape.count,gl.UNSIGNED_INT,0);
    }
    gl.bindVertexArray(null);
  }
}

/* Voxel modeller */
const VOX_PALETTE=['#5d607b','#343653','#a39bbd','#ceb9de','#d4f663','#8da945','#fcaa64','#23293f'];
const MAX_BLOCKS=32000;
const voxelIndex=(size,x,y,z)=>(y*size+z)*size+x;
function voxelSample(size) {
  const data=new Uint8Array(size**3);
  let total=0;
  const put=(x,y,z,id)=>{
    const i=voxelIndex(size,x,y,z);
    if(!data[i])total++;
    data[i]=id;
  };
  const mid=size>>1;
  for(let z=2;z<size-2;z++)for(let x=2;x<size-2;x++){
    if(Math.abs(x-mid)+Math.abs(z-mid)>size*.69)continue;
    put(x,0,z,2);
    put(x,1,z,(x*3+z*7)%9<2?3:1);
    if((x+z)%5===0)put(x,2,z,1);
  }
  for(let y=2;y<12;y++)for(let x=3;x<13;x++){
    const r=Math.hypot(x-7.5,y-5.2);
    if((y<6&&(x===3||x===4||x===11||x===12))||(y>=6&&r>3.5&&r<5.1)){
      put(x,y,10,y===10?4:3);
      if(y<6)put(x,y,11,1);
    }
  }
  for(const [x,z,h] of [[3,5,4],[4,6,6],[11,5,4],[12,4,5],[10,3,3]]){
    for(let y=2;y<h;y++)put(x,y,z,y===h-1?5:6);
  }
  for(let y=2;y<5;y++)put(8,y,6,y===4?7:8);
  return {data,total};
}
function greedyVoxels(data,n,palette,scale) {
  const m=mesh(), material=[], mask=new Int16Array(n*n), position=[0,0,0];
  const colors=palette.map(rgb);
  function sample(x,y,z) {return data[voxelIndex(n,x,y,z)];}
  for(let d=0;d<3;d++){
    const u=(d+1)%3,v=(d+2)%3;
    for(let slice=-1;slice<n;slice++){
      position[d]=slice;
      for(let j=0;j<n;j++)for(let i=0;i<n;i++){
        position[u]=i;position[v]=j;
        const from=slice<0?0:sample(...position);
        position[d]=slice+1;
        const to=slice===n-1?0:sample(...position);
        position[d]=slice;
        mask[j*n+i]=from?(to?0:from):-to;
      }
      for(let y=0;y<n;y++)for(let x=0;x<n;){
        const color=mask[y*n+x];
        if(!color){x++;continue;}
        let w=1,h=1;
        while(x+w<n&&mask[y*n+x+w]===color)w++;
        outer: while(y+h<n){
          for(let i=0;i<w;i++)if(mask[(y+h)*n+x+i]!==color)break outer;
          h++;
        }
        for(let j=0;j<h;j++) mask.fill(0,(y+j)*n+x,(y+j)*n+x+w);
        const point=(i,j)=>{
          const p=[0,0,0];p[d]=slice+1;p[u]=i;p[v]=j;
          return p.map((value,axis)=>(value-(axis===1?0:n/2))*scale);
        };
        const normal=[0,0,0];normal[d]=Math.sign(color);
        const corners=[point(x,y),point(x+w,y),point(x+w,y+h),point(x,y+h)];
        if(color<0)corners.reverse();
        addQuad(m,corners,normal,colors[Math.abs(color)-1]);
        material.push(Math.abs(color));
        x+=w;
      }
    }
  }
  return {m,material};
}
function magicaVox(data,n,palette) {
  const word=(...words)=>{
    const value=new DataView(new ArrayBuffer(words.length*4));
    words.forEach((w,i)=>value.setUint32(i*4,w,true));
    return new Uint8Array(value.buffer);
  };
  const ascii=new TextEncoder();
  const chunk=(name,body)=>[ascii.encode(name),word(body.reduce((a,b)=>a+b.length,0),0),...body];
  const list=[];
  for(let y=0;y<n;y++)for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    const index=data[voxelIndex(n,x,y,z)];
    if(index)list.push(x,z,y,index);
  }
  const rgba=new Uint8Array(1024);
  palette.forEach((color,i)=>rgba.set([...rgb(color).map(x=>Math.round(x*255)),255],i*4));
  const chunks=[...chunk('SIZE',[word(n,n,n)]),...chunk('XYZI',[word(list.length/4),Uint8Array.from(list)]),...chunk('RGBA',[rgba])];
  return new Blob([ascii.encode('VOX '),word(150),ascii.encode('MAIN'),word(0,chunks.reduce((a,b)=>a+b.length,0)),...chunks]);
}
function voxelOBJ(data) {
  const {m,material}=data, list=['mtllib voxel.mtl','o GamekitVoxel'];
  for(let i=0;i<m.position.length;i+=3)list.push('v '+m.position.slice(i,i+3).map(x=>+x.toFixed(5)).join(' '));
  for(let i=0;i<m.normal.length;i+=3)list.push('vn '+m.normal.slice(i,i+3).join(' '));
  let previous=0;
  for(let i=0;i<material.length;i++){
    if(material[i]!==previous){previous=material[i];list.push('usemtl Color_'+previous);}
    list.push('f '+[1,2,3,4].map(k=>i*4+k).map(k=>k+'//'+k).join(' '));
  }
  return list.join('\n')+'\n';
}
function voxelLayers(data,n,palette) {
  let top=0;
  for(let i=data.length-1;i>=0;i--)if(data[i]){top=Math.floor(i/(n*n));break;}
  return Array.from({length:top+1},(_,y)=>{
    const c=canvas(n,n),g=context(c);
    for(let z=0;z<n;z++)for(let x=0;x<n;x++){
      const value=data[voxelIndex(n,x,y,z)];
      if(value){g.fillStyle=palette[value-1];g.fillRect(x,z,1,1);}
    }
    return c;
  });
}
function voxelTool(root,api) {
  const p=panel(root,
    title('Voxel grid')+row(number('g3VSize','Grid size',8,128,16),number('g3VLayer','Active layer',1,16,3))+
    actions(button('g3VResize','Resize grid'),button('g3VUndo','Undo'))+
    title('Brush')+options('g3VBrush','Action',[['place','Place or paint'],['remove','Remove'],['fill','Fill connected area']])+
    options('g3VMirror','Mirror',[['none','Off'],['x','X axis'],['z','Z axis'],['xz','X and Z']])+
    `<div class="g3-palette" id="g3VPalette" role="group" aria-label="Voxel colours"></div><label class="f">Edit selected colour<input id="g3VColor" type="color" value="#5d607b"></label>`+
    row(number('g3VX','Cell X',1,16,1),number('g3VZ','Cell Z',1,16,1))+button('g3VApply','Apply brush to cell')+
    '<p class="hint">128 × 128 × 128 grid, up to 32,000 blocks. Layers run bottom to top.</p>'+
    title('Export')+row(number('g3VScale','Metres per voxel',.01,2,.1,.01))+
    actions(button('g3VGLB','GLB model',true),button('g3VOBJ','OBJ + materials'),button('g3VVOX','MagicaVoxel'))+
    actions(button('g3VSlice','PNG slices'),button('g3VStack','Open in Sprite Stack Studio')),
    preview('Orbit the voxel model')+`<div class="g3-editor">
    <canvas id="g3VGrid" class="g3-editor-canvas" width="384" height="384" aria-label="Editable voxel layer"></canvas>
    <div><h4>Layer editor</h4><p>Paint on this grid or enter cell coordinates in the controls. The pale blocks show the layer below.</p><p id="g3VStats" role="status"></p></div></div>`,api);
  const view=new View3D(p.host), palette=VOX_PALETTE.slice();
  let n=16,active=1,{data,total}=voxelSample(n),history=[],operation=null,drawTimer,lastPoint=null;
  const g=p.$('g3VGrid'), ctx=context(g);
  function currentLayer(){return int(p.num('g3VLayer'),1,n)-1;}
  function renderGrid(){
    const size=g.width/n, y=currentLayer();
    ctx.clearRect(0,0,g.width,g.height);
    for(let z=0;z<n;z++)for(let x=0;x<n;x++){
      const value=data[voxelIndex(n,x,y,z)], below=y?data[voxelIndex(n,x,y-1,z)]:0;
      ctx.fillStyle=value?palette[value-1]:below?palette[below-1]:'#212736';
      ctx.globalAlpha=value||!below?1:.28;
      ctx.fillRect(x*size,z*size,Math.ceil(size),Math.ceil(size));
    }
    ctx.globalAlpha=1;
    if(n<=48){
      ctx.strokeStyle='#10162190';ctx.beginPath();
      for(let i=0;i<=n;i++){
        ctx.moveTo(i*size,0);ctx.lineTo(i*size,g.height);ctx.moveTo(0,i*size);ctx.lineTo(g.width,i*size);
      }
      ctx.stroke();
    }
    p.set('g3VStats',total.toLocaleString()+' blocks · layer '+(y+1)+' of '+n);
  }
  function redraw(){
    renderGrid();
    clearTimeout(drawTimer);
    drawTimer=setTimeout(()=>{
      if(!view.gl)return;
      const {m}=greedyVoxels(data,n,palette,5/n);
      view.focus=[0,1,0];view.setMesh(m);
    },70);
  }
  function updatePalette(){
    p.$('g3VPalette').replaceChildren(...palette.map((color,i)=>{
      const swatch=document.createElement('button');
      swatch.type='button';
      swatch.style.background=color;
      swatch.setAttribute('aria-label','Colour '+(i+1)+' '+color);
      swatch.setAttribute('aria-pressed',String(i+1===active));
      swatch.onclick=()=>{active=i+1;p.$('g3VColor').value=color;updatePalette();p.$('g3VPalette').children[i].focus();};
      return swatch;
    }));
  }
  function setVoxel(i,value){
    const old=data[i];if(old===value||(!old&&value&&total>=MAX_BLOCKS))return;
    if(!operation.has(i))operation.set(i,old);
    data[i]=value;total+=Number(!!value)-Number(!!old);
  }
  function brush(x,z){
    const y=currentLayer(),mode=p.value('g3VBrush'),mirror=p.value('g3VMirror');
    const xs=mirror.includes('x')?[x,n-1-x]:[x],zs=mirror.includes('z')?[z,n-1-z]:[z];
    if(mode!=='fill'){
      for(const j of zs)for(const i of xs)setVoxel(voxelIndex(n,i,y,j),mode==='remove'?0:active);
      return;
    }
    const target=data[voxelIndex(n,x,y,z)],seen=new Uint8Array(n*n),queue=[z*n+x];
    if(target===active)return;
    for(let q=0;q<queue.length;q++){
      const i=queue[q],cx=i%n,cz=Math.floor(i/n);
      if(seen[i])continue;seen[i]=1;
      if(data[voxelIndex(n,cx,y,cz)]!==target)continue;
      if(cx>0)queue.push(i-1);if(cx<n-1)queue.push(i+1);
      if(cz>0)queue.push(i-n);if(cz<n-1)queue.push(i+n);
    }
    for(let i=0;i<seen.length;i++){
      const x=i%n,z=Math.floor(i/n);
      if(!seen[i]||data[voxelIndex(n,x,y,z)]!==target)continue;
      setVoxel(voxelIndex(n,x,y,z),active);
      if(mirror.includes('x'))setVoxel(voxelIndex(n,n-1-x,y,z),active);
      if(mirror.includes('z'))setVoxel(voxelIndex(n,x,y,n-1-z),active);
      if(mirror==='xz')setVoxel(voxelIndex(n,n-1-x,y,n-1-z),active);
    }
  }
  function finish(){
    if(operation?.size){history.push(operation);if(history.length>40)history.shift();}
    operation=null;lastPoint=null;p.$('g3VUndo').disabled=!history.length;
  }
  function point(e){
    const rect=g.getBoundingClientRect();
    return [int(Math.floor((e.clientX-rect.left)*n/rect.width),0,n-1),int(Math.floor((e.clientY-rect.top)*n/rect.height),0,n-1)];
  }
  g.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;g.setPointerCapture(e.pointerId);operation=new Map();lastPoint=point(e);
    brush(...lastPoint);redraw();
  });
  g.addEventListener('pointermove',e=>{
    if(!operation||p.value('g3VBrush')==='fill')return;
    const next=point(e),[x,z]=lastPoint;
    const steps=Math.max(Math.abs(next[0]-x),Math.abs(next[1]-z));
    if(!steps)return;
    for(let i=1;i<=steps;i++)brush(Math.round(x+(next[0]-x)*i/steps),Math.round(z+(next[1]-z)*i/steps));
    lastPoint=next;redraw();
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])g.addEventListener(event,finish);
  p.listen('g3VLayer','input',renderGrid);
  p.listen('g3VColor','input',()=>{palette[active-1]=p.value('g3VColor');updatePalette();redraw();});
  p.listen('g3VApply','click',()=>{operation=new Map();brush(p.num('g3VX')-1|0,p.num('g3VZ')-1|0);finish();redraw();});
  p.listen('g3VUndo','click',()=>{
    const undo=history.pop();if(!undo)return;
    for(const [i,old] of undo){total+=Number(!!old)-Number(!!data[i]);data[i]=old;}
    finish();redraw();
  });
  p.run('g3VResize',()=>{
    const target=int(p.num('g3VSize'),8,128);
    if(target===n)return;
    const next=new Uint8Array(target**3),limit=Math.min(n,target);
    let remaining=0;
    for(let y=0;y<limit;y++)for(let z=0;z<limit;z++)for(let x=0;x<limit;x++){
      const value=data[voxelIndex(n,x,y,z)];next[voxelIndex(target,x,y,z)]=value;remaining+=Number(!!value);
    }
    if(remaining<total)throw new Error('Remove blocks outside the smaller grid before resizing.');
    data=next;n=target;history=[];
    for(const id of ['g3VLayer','g3VX','g3VZ']){
      const input=p.$(id);input.max=n;input.value=clamp(+input.value,1,n);
    }
    finish();redraw();
  });
  const surface=()=>{
    if(!total)throw new Error('Place at least one block before export.');
    return greedyVoxels(data,n,palette,p.num('g3VScale'));
  };
  p.run('g3VGLB',()=>api.save('gamekit_voxel.glb',encodeGLB(surface().m,'GamekitVoxel')));
  p.run('g3VOBJ',()=>p.zip('gamekit_voxel_obj',[file('voxel.obj',voxelOBJ(surface())),
    file('voxel.mtl',palette.map((color,i)=>'newmtl Color_'+(i+1)+'\nKd '+rgb(color).join(' ')+'\n').join('\n'))]));
  p.run('g3VVOX',()=>{
    if(!total)throw new Error('Place at least one block before export.');
    return api.save('gamekit_voxel.vox',magicaVox(data,n,palette));
  });
  p.run('g3VSlice',async()=>{
    if(!total)throw new Error('Place at least one block before export.');
    const slices=voxelLayers(data,n,palette),width=canvas(slices.length*n,n),g=context(width);
    slices.forEach((slice,i)=>g.drawImage(slice,i*n,0));
    await p.zip('gamekit_voxel_slices',[file('slices.png',await api.png(width)),file('slices.json',json({slices:slices.length,width:n,height:n,order:'bottom-to-top'}))]);
  });
  p.run('g3VStack',()=>{
    if(!total)throw new Error('Place at least one block before export.');
    api.stack(voxelLayers(data,n,palette),'gamekit_voxel');
  });
  updatePalette();finish();redraw();
  return {refresh:()=>view.draw()};
}

/* PBR material maker */
function box(size=2) {
  const m=mesh(), d=size/2;
  for(const [axis,sign] of [[0,1],[0,-1],[1,1],[1,-1],[2,1],[2,-1]]){
    const u=(axis+1)%3,v=(axis+2)%3,n=[0,0,0];
    n[axis]=sign;
    const corners=[[-d,-d],[d,-d],[d,d],[-d,d]].map(([x,y])=>{
      const p=[0,0,0];p[u]=x;p[v]=y;p[axis]=d*sign;return p;
    });
    if(sign<0)corners.reverse();
    addQuad(m,corners,n,[1,1,1]);
  }
  return m;
}
function blurField(data,w,h,r) {
  if(!r)return Float32Array.from(data);
  const tmp=new Float32Array(data.length), result=new Float32Array(data.length);
  const span=r*2+1;
  for(let y=0;y<h;y++){
    const at=y*w;let sum=0;
    for(let i=-r;i<=r;i++)sum+=data[at+clamp(i,0,w-1)];
    for(let x=0;x<w;x++){
      tmp[at+x]=sum/span;
      sum+=data[at+Math.min(x+r+1,w-1)]-data[at+Math.max(x-r,0)];
    }
  }
  for(let x=0;x<w;x++){
    let sum=0;
    for(let i=-r;i<=r;i++)sum+=tmp[clamp(i,0,h-1)*w+x];
    for(let y=0;y<h;y++){
      result[y*w+x]=sum/span;
      sum+=tmp[Math.min(y+r+1,h-1)*w+x]-tmp[Math.max(y-r,0)*w+x];
    }
  }
  return result;
}
function sampleMaterial() {
  const n=256, rand=hashRandom(1384), c=canvas(n,n),g=context(c);
  g.fillStyle='#3a384c';g.fillRect(0,0,n,n);
  const colors=['#877e9b','#9a8da5','#756f88','#9d929d','#aca2b9'];
  for(let y=0;y<n;y+=32)for(let x=-64;x<n;x+=64){
    const u=x+(y%64?32:0);
    g.fillStyle=colors[Math.floor(rand()*colors.length)];g.fillRect(u+2,y+2,60,27);
    g.fillStyle='#c2b8cb';g.fillRect(u+4,y+2,56,2);g.fillRect(u+2,y+4,2,20);
    g.fillStyle='#645b75';g.fillRect(u+3,y+27,59,2);
    for(let i=0;i<18;i++){
      const px=rand()*54,py=rand()*22;
      g.fillStyle=rand()<.5?'#362a4a35':'#fff5f13d';g.fillRect(u+5+px,y+5+py,1+rand()*3,1+rand()*2);
    }
  }
  return c;
}
function materialMaps(src,{detail,depth,ao,rough,metal},normalField) {
  const {width:w,height:h}=src, g=context(src), im=g.getImageData(0,0,w,h).data;
  const lum=new Float32Array(w*h);
  for(let i=0;i<lum.length;i++)lum[i]=(.2126*im[i*4]+.7152*im[i*4+1]+.0722*im[i*4+2])/255;
  const low=blurField(lum,w,h,Math.round(2+detail*.18));
  const height=Float32Array.from(lum,(v,i)=>clamp(.5+(v-.5)*.6+(v-low[i])*detail*.07));
  const smoothed=blurField(height,w,h,1);
  const broad=blurField(height,w,h,Math.min(14,Math.ceil(Math.min(w,h)/24)));
  const occlusion=Float32Array.from(height,(v,i)=>1-clamp(Math.max(0,broad[i]-v)*ao*.05,0,.92));
  const roughness=Float32Array.from(height,(v,i)=>clamp(rough/100+Math.abs(v-smoothed[i])*1.6-.06,.04,1));
  const vectors=normalField(smoothed,w,h,depth*.04,true);
  const normal=rgbaCanvas(w,h,(_,__,i)=>[vectors[i*3],vectors[i*3+1],vectors[i*3+2]].map(v=>(v*.5+.5)*255).concat(255));
  const orm=rgbaCanvas(w,h,(_,__,i)=>[occlusion[i]*255,roughness[i]*255,metal*2.55,255]);
  return {height,occlusion,roughness,normal,orm,metal};
}
function materialTool(root,api) {
  const p=panel(root,
    title('Source texture')+upload('g3MImage','Open an image','image/*')+
    '<p class="hint">A sample stone texture is loaded. Images are resized to 1024 pixels on the longest edge for fast edits.</p>'+
    title('Map generation')+slider('g3MDetail','Frequency detail',0,40,19)+slider('g3MDepth','Normal strength',0,65,21)+
    slider('g3MAO','Occlusion strength',0,40,17)+slider('g3MRough','Base roughness',4,100,64)+slider('g3MMetal','Metallic',0,100,0)+
    title('Preview')+options('g3MShape','Surface',[['sphere','Sphere'],['cube','Cube'],['plane','Plane']])+slider('g3MLight','Light angle',0,360,40)+
    actions(button('g3MSeams','Open in Seamless Checker'))+
    title('Export')+options('g3MEngine','Texture pack',[['godot','Godot 4 · ORM + material'],['unity','Unity · HDRP mask + URP maps'],['unreal','Unreal · ORM'],['png','Individual PNGs']])+
    button('g3MExport','Download material ZIP',true),
    preview('Orbit the surface material')+'<div id="g3MMaps" class="g3-thumbs" aria-label="Generated texture maps"></div><p class="cap" id="g3MStatus" role="status"></p>',api);
  const view=new View3D(p.host,{grid:false});
  view.focus=[0,0,0];view.distance=4.1;view.useMaterial=true;view.textured=true;
  let src=sampleMaterial(),name='stone',maps,timer,uploadVersion=0;
  const shapes={sphere:sphere(),cube:box(),plane:(()=>{
    const m=mesh();
    addQuad(m,[[-1.3,0,1.3],[1.3,0,1.3],[1.3,0,-1.3],[-1.3,0,-1.3]],[0,1,0],[1,1,1]);
    return m;
  })()};
  function shape(){view.setMesh(shapes[p.value('g3MShape')]);}
  function light(){const theta=p.num('g3MLight')/180*Math.PI;view.light=[Math.sin(theta),.7,Math.cos(theta)];view.draw();}
  function rebuild(){
    clearTimeout(timer);
    maps=materialMaps(src,{detail:p.num('g3MDetail'),depth:p.num('g3MDepth'),ao:p.num('g3MAO'),rough:p.num('g3MRough'),metal:p.num('g3MMetal')},api.normals);
    view.texture(0,src,true);view.texture(1,maps.normal,true);view.texture(2,maps.orm,true);view.draw();
    const thumbs=[['Albedo',src],['Normal',maps.normal],['Height',heightCanvas(maps.height,src.width,src.height)],
      ['Roughness',heightCanvas(maps.roughness,src.width,src.height)],['Occlusion',heightCanvas(maps.occlusion,src.width,src.height)]];
    p.$('g3MMaps').replaceChildren(...thumbs.map(([label,image])=>{
      const figure=document.createElement('figure'),caption=document.createElement('figcaption'), thumb=canvas(100,100);
      context(thumb).drawImage(image,0,0,100,100);caption.textContent=label;figure.append(thumb,caption);return figure;
    }));
    p.set('g3MStatus',src.width+' × '+src.height+' px · '+name);
  }
  for(const id of ['Detail','Depth','AO','Rough','Metal'])p.listen('g3M'+id,'input',()=>{clearTimeout(timer);timer=setTimeout(rebuild,90);});
  p.listen('g3MShape','change',shape);p.listen('g3MLight','input',light);
  p.read('g3MImage',async ([source])=>{
    const version=++uploadVersion;
    const open=await checkedImage(source,api);
    if(version!==uploadVersion)return;
    const scale=Math.min(1,1024/Math.max(open.width,open.height));
    src=canvas(Math.max(1,Math.round(open.width*scale)),Math.max(1,Math.round(open.height*scale)));
    context(src).drawImage(open,0,0,src.width,src.height);name=basename(source.name);rebuild();
  });
  p.run('g3MSeams',()=>api.seams(src,name));
  p.run('g3MExport',async()=>{
    rebuild();
    const {width:w,height:h}=src,engine=p.value('g3MEngine');
    const images=[['albedo',src],['normal',maps.normal],['height',heightCanvas(maps.height,w,h)],
      ['occlusion',heightCanvas(maps.occlusion,w,h)],['roughness',heightCanvas(maps.roughness,w,h)]];
    const other=[];
    if(engine==='unity'){
      const pack=maps;
      other.push(
        file('unity_mask.png',await pngRGBA(w,h,i=>[pack.metal*2.55,pack.occlusion[i]*255,255,(1-pack.roughness[i])*255])),
        file('unity_metallic_smoothness.png',await pngRGBA(w,h,i=>[pack.metal*2.55,0,0,(1-pack.roughness[i])*255]))
      );
      other.push(file('README.txt','HDRP: use unity_mask.png as the Mask Map. URP: use unity_metallic_smoothness.png in the Metallic Map slot and choose Metallic Alpha as the smoothness source. Mark mask maps as linear and import normal.png as a Normal Map. Use occlusion.png for the standalone occlusion slot.\n'));
    }else if(engine!=='png'){
      images.push(['orm',maps.orm]);
      if(engine==='godot')other.push(file('gamekit_material.tres',`[gd_resource type="StandardMaterial3D" load_steps=4 format=3]

[ext_resource type="Texture2D" path="albedo.png" id="1_albedo"]
[ext_resource type="Texture2D" path="normal.png" id="2_normal"]
[ext_resource type="Texture2D" path="orm.png" id="3_orm"]

[resource]
albedo_texture = ExtResource("1_albedo")
metallic = 1.0
metallic_texture = ExtResource("3_orm")
metallic_texture_channel = 2
roughness_texture = ExtResource("3_orm")
roughness_texture_channel = 1
normal_enabled = true
normal_texture = ExtResource("2_normal")
ao_enabled = true
ao_texture = ExtResource("3_orm")
ao_texture_channel = 0
`));
    }
    const files=await Promise.all(images.map(async ([label,c])=>file(label+'.png',await api.png(c))));
    await p.zip(name+'_'+engine+'_material',[...files,...other]);
  });
  shape();light();rebuild();
  return {refresh:()=>view.draw(),engine:value=>{if(['godot','unity','unreal'].includes(value))p.$('g3MEngine').value=value;}};
}

/* Skybox converter */
const FACE_NAMES=['right','left','up','down','front','back'];
const HORIZONTAL=[[2,1],[0,1],[1,0],[1,2],[1,1],[3,1]];
const VERTICAL=[[2,1],[0,1],[1,0],[1,2],[1,1],[1,3]];
function faceRay(face,u,v) {
  const a=u*2-1,b=v*2-1;
  return vec.unit([[1,-b,-a],[-1,-b,a],[a,1,b],[a,-1,-b],[a,-b,1],[-a,-b,-1]][face]);
}
function directionFace([x,y,z]) {
  const a=Math.abs(x),b=Math.abs(y),c=Math.abs(z);
  let f,u,v,d;
  if(a>=b&&a>=c){f=x>=0?0:1;u=f===0?-z:z;v=-y;d=a;}
  else if(b>=c){f=y>=0?2:3;u=x;v=f===2?z:-z;d=b;}
  else{f=z>=0?4:5;u=f===4?x:-x;v=-y;d=c;}
  return [f,.5+(u/d)*.5,.5+(v/d)*.5];
}
function panoRay(u,v){
  const theta=(u-.5)*Math.PI*2, phi=v*Math.PI;
  return [Math.sin(theta)*Math.sin(phi),Math.cos(phi),Math.cos(theta)*Math.sin(phi)];
}
function rayPano(ray){
  return [Math.atan2(ray[0],ray[2])/(2*Math.PI)+.5,Math.acos(clamp(ray[1],-1,1))/Math.PI];
}
function pixels(c){return context(c).getImageData(0,0,c.width,c.height);}
function samplePixels(img,u,v,wrap=false) {
  const {width:w,height:h,data}=img, x=u*w-.5,y=v*h-.5;
  const x0=Math.floor(x),y0=Math.floor(y),fx=x-x0,fy=y-y0;
  const px=v=>wrap?(v+w)%w:clamp(v,0,w-1);
  const p00=(clamp(y0,0,h-1)*w+px(x0))*4,p01=(clamp(y0,0,h-1)*w+px(x0+1))*4;
  const p10=(clamp(y0+1,0,h-1)*w+px(x0))*4,p11=(clamp(y0+1,0,h-1)*w+px(x0+1))*4;
  return [0,1,2,3].map(i=>(data[p00+i]*(1-fx)+data[p01+i]*fx)*(1-fy)+(data[p10+i]*(1-fx)+data[p11+i]*fx)*fy);
}
function panoramaToFaces(pano,n) {
  const source=pixels(pano);
  return FACE_NAMES.map((_,face)=>rgbaCanvas(n,n,(x,y)=>{
    const [u,v]=rayPano(faceRay(face,(x+.5)/n,(y+.5)/n));
    return samplePixels(source,u,v,true);
  }));
}
function facesToPanorama(faces,w) {
  const images=faces.map(pixels),h=w/2,n=faces[0].width;
  function nearest(face,x,y) {
    if(x>=0&&x<n&&y>=0&&y<n){const i=(y*n+x)*4;return images[face].data.subarray(i,i+4);}
    const [other,u,v]=directionFace(faceRay(face,(x+.5)/n,(y+.5)/n));
    const index=(clamp(Math.floor(v*n),0,n-1)*n+clamp(Math.floor(u*n),0,n-1))*4;
    return images[other].data.subarray(index,index+4);
  }
  return rgbaCanvas(w,h,(x,y)=>{
    const [face,u,v]=directionFace(panoRay((x+.5)/w,(y+.5)/h));
    const s=u*n-.5,t=v*n-.5,a=Math.floor(s),b=Math.floor(t),fx=s-a,fy=t-b;
    const p=nearest(face,a,b),q=nearest(face,a+1,b),r=nearest(face,a,b+1),z=nearest(face,a+1,b+1);
    return [0,1,2,3].map(i=>(p[i]*(1-fx)+q[i]*fx)*(1-fy)+(r[i]*(1-fx)+z[i]*fx)*fy);
  });
}
function scaleCanvas(source,w,h){
  const c=canvas(w,h);context(c).drawImage(source,0,0,w,h);return c;
}
function faceSize(source) {return source[0].width;}
function crossToFaces(c,vertical) {
  const n=c.width/(vertical?3:4);
  if(!Number.isInteger(n)||c.height!==n*(vertical?4:3))throw new Error('The cross must contain six equally sized square faces.');
  return (vertical?VERTICAL:HORIZONTAL).map(([x,y],i)=>{
    const face=canvas(n,n),g=context(face);
    if(vertical&&i===5){g.translate(n,n);g.rotate(Math.PI);}
    g.drawImage(c,x*n,y*n,n,n,0,0,n,n);
    return face;
  });
}
function facesToCross(faces,vertical){
  const n=faceSize(faces), grid=vertical?VERTICAL:HORIZONTAL,c=canvas(n*(vertical?3:4),n*(vertical?4:3)),g=context(c);
  for(const [i,[x,y]] of grid.entries()){
    g.save();g.translate(x*n,y*n);
    if(vertical&&i===5){g.translate(n,n);g.rotate(Math.PI);}
    g.drawImage(faces[i],0,0);g.restore();
  }
  return c;
}
function paintedSky(w,{top,horizon,ground,elevation,azimuth,sun,stars,haze}) {
  const h=w/2,c=canvas(w,h),g=context(c),a=rgb(top),b=rgb(horizon),d=rgb(ground);
  const angle=elevation*Math.PI/180,rotation=azimuth*Math.PI/180;
  const sunVector=[Math.sin(rotation)*Math.cos(angle),Math.sin(angle),Math.cos(rotation)*Math.cos(angle)];
  const cutoff=Math.cos(sun*Math.PI/180), glow=Math.cos((sun+8)*Math.PI/180);
  const mix=(from,to,t)=>from.map((v,i)=>v+(to[i]-v)*t);
  const image=g.createImageData(w,h);
  for(let y=0,i=0;y<h;y++){
    const v=(y+.5)/h,color=v<.5?mix(b,a,Math.pow(1-2*v,haze/45+.7)):mix(b,d,Math.pow(2*v-1,.45));
    for(let x=0;x<w;x++,i++){
      const ray=panoRay((x+.5)/w,v),direction=vec.dot(ray,sunVector);
      const glowAmount=direction>=cutoff?1:clamp((direction-glow)/(cutoff-glow))**2*.57;
      const final=mix(color,[1,.91,.62],glowAmount);
      image.data.set(final.map(v=>v*255).concat(255),i*4);
    }
  }
  g.putImageData(image,0,0);
  const roll=hashRandom(320);
  for(let i=0;i<stars*5;i++){
    const x=roll()*w|0,y=roll()*h*.42|0,alpha=(1-y/(h*.46))*.75;
    g.fillStyle='rgba(242,231,255,'+alpha.toFixed(3)+')';
    g.fillRect(x,y,w>1400&&i%9===0?2:1,1);
  }
  return c;
}
/* Conversion shaders use the same face axes as the CPU fallback and the sky preview. */
class SkyRasterizer {
  constructor(){
    this.canvas=canvas(1,1);
    const gl=this.gl=this.canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:false,preserveDrawingBuffer:true});
    if(!gl)throw new Error('WebGL 2 unavailable.');
    this.program=gl.createProgram();
    const vertex=`#version 300 es
void main(){
  vec2 p=vec2(float((gl_VertexID << 1) & 2),float(gl_VertexID & 2));
  gl_Position=vec4(p*2.0-1.0,0.0,1.0);
}`;
    const fragment=`#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2D panorama;
uniform sampler2DArray faces;
uniform ivec2 size;
uniform int targetFace;
uniform int faceSize;
out vec4 pixel;
const float PI=3.141592653589793;
vec3 faceRay(int f,vec2 uv){
  vec2 p=uv*2.0-1.0;
  if(f==0)return vec3(1.0,-p.y,-p.x);
  if(f==1)return vec3(-1.0,-p.y,p.x);
  if(f==2)return vec3(p.x,1.0,p.y);
  if(f==3)return vec3(p.x,-1.0,-p.y);
  if(f==4)return vec3(p.x,-p.y,1.0);
  return vec3(-p.x,-p.y,-1.0);
}
vec3 faceCoord(vec3 ray){
  vec3 a=abs(ray);vec2 p;float major;float f;
  if(a.x>=a.y&&a.x>=a.z){f=ray.x>=0.0?0.0:1.0;p=vec2(f==0.0?-ray.z:ray.z,-ray.y);major=a.x;}
  else if(a.y>=a.z){f=ray.y>=0.0?2.0:3.0;p=vec2(ray.x,f==2.0?ray.z:-ray.z);major=a.y;}
  else{f=ray.z>=0.0?4.0:5.0;p=vec2(f==4.0?ray.x:-ray.x,-ray.y);major=a.z;}
  return vec3(p/major*.5+.5,f);
}
vec4 cubeTap(int face,ivec2 tap){
  if(tap.x>=0&&tap.y>=0&&tap.x<faceSize&&tap.y<faceSize)return texelFetch(faces,ivec3(tap,face),0);
  vec3 coord=faceCoord(faceRay(face,(vec2(tap)+.5)/float(faceSize)));
  ivec2 edge=clamp(ivec2(floor(coord.xy*float(faceSize))),ivec2(0),ivec2(faceSize-1));
  return texelFetch(faces,ivec3(edge,int(coord.z)),0);
}
vec4 cubeColor(vec3 ray){
  vec3 coord=faceCoord(ray);
  vec2 p=coord.xy*float(faceSize)-.5,t=fract(p);
  ivec2 at=ivec2(floor(p));int f=int(coord.z);
  return mix(mix(cubeTap(f,at),cubeTap(f,at+ivec2(1,0)),t.x),
             mix(cubeTap(f,at+ivec2(0,1)),cubeTap(f,at+ivec2(1,1)),t.x),t.y);
}
void main(){
  vec2 uv=vec2(gl_FragCoord.x,float(size.y)-gl_FragCoord.y)/vec2(size);
  if(targetFace>=0){
    vec3 ray=normalize(faceRay(targetFace,uv));
    pixel=texture(panorama,vec2(atan(ray.x,ray.z)/(2.0*PI)+.5,acos(clamp(ray.y,-1.0,1.0))/PI));
  }else{
    float theta=(uv.x-.5)*2.0*PI,phi=uv.y*PI;
    pixel=cubeColor(vec3(sin(theta)*sin(phi),cos(phi),cos(theta)*sin(phi)));
  }
}`;
    for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(this.program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(this.program);
    if(!gl.getProgramParameter(this.program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(this.program));
    this.u=Object.fromEntries(['panorama','faces','size','targetFace','faceSize'].map(name=>[name,gl.getUniformLocation(this.program,name)]));
    this.pano=gl.createTexture();this.cube=gl.createTexture();this.vao=gl.createVertexArray();
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.pano);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.cube);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RGBA8,1,1,6,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  }
  draw(w,h,face,n){
    const gl=this.gl,c=this.canvas,u=this.u;
    if(gl.isContextLost())throw new Error('Conversion context lost.');
    if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
    gl.viewport(0,0,w,h);gl.useProgram(this.program);gl.bindVertexArray(this.vao);
    gl.uniform1i(u.panorama,0);gl.uniform1i(u.faces,1);gl.uniform2i(u.size,w,h);
    gl.uniform1i(u.targetFace,face);gl.uniform1i(u.faceSize,n);
    gl.drawArrays(gl.TRIANGLES,0,3);
    if(gl.getError()!==gl.NO_ERROR)throw new Error('GPU sky conversion unavailable.');
    return scaleCanvas(c,w,h);
  }
  toFaces(image,n){
    const gl=this.gl;
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.pano);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,image);
    return FACE_NAMES.map((_,i)=>this.draw(n,n,i,1));
  }
  toPanorama(faces,w){
    const gl=this.gl,n=Math.min(768,faceSize(faces));
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.cube);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RGBA8,n,n,6,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    faces.forEach((face,i)=>{
      const {data}=pixels(face.width===n?face:scaleCanvas(face,n,n));
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,i,n,n,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
    });
    return this.draw(w,w/2,-1,n);
  }
}

function skyTool(root,api) {
  const p=panel(root,
    title('Sky source')+upload('g3SImage','Open panorama or cross','image/*')+upload('g3SFaces','Open six named cube faces','image/*',true)+
    '<p class="hint">Upload a 2:1 panorama, 4 × 3 horizontal cross, 3 × 4 vertical cross, or six square images named right, left, up, down, front and back.</p>'+
    button('g3SPaint','Use painted sky')+title('Painted sky')+
    `<div class="g3-row-three">${[['Top','#282559'],['Horizon','#a96d9d'],['Ground','#262943']].map(([name,color])=>`<label class="f">${name}<input type="color" id="g3S${name}" value="${color}"></label>`).join('')}</div>`+
    slider('g3SElev','Sun elevation',-30,85,18)+slider('g3SAz','Sun direction',-180,180,38)+slider('g3SSun','Sun size',1,18,6)+
    slider('g3SHaze','Horizon haze',0,90,36)+slider('g3SStars','Stars',0,65,24)+
    title('Export')+options('g3SRes','Face resolution',[['256','256 px'],['512','512 px']])+
    options('g3SFormat','Format',[['panorama','Panorama + Godot Sky'],['faces','Six faces · Unity'],['horizontal','Horizontal cross'],['vertical','Vertical cross']])+
    button('g3SExport','Download sky',true),
    preview('Look around inside the skybox')+'<p class="cap" id="g3SStatus" role="status"></p><div id="g3SPreview" class="g3-image"></div>',api);
  const view=new View3D(p.host,{sky:true,grid:false});
  let rasterizer;
  if(view.gl)try{rasterizer=new SkyRasterizer();}catch{}
  function convert(method,source,size,fallback){
    if(rasterizer)try{return rasterizer[method](source,size);}catch{rasterizer=null;}
    return fallback(source,size);
  }
  let mode='painted',original,faces,panorama,version=0,timer;
  const paintOptions=()=>({top:p.value('g3STop'),horizon:p.value('g3SHorizon'),ground:p.value('g3SGround'),elevation:p.num('g3SElev'),
    azimuth:p.num('g3SAz'),sun:p.num('g3SSun'),haze:p.num('g3SHaze'),stars:p.num('g3SStars')});
  function refresh(){
    clearTimeout(timer);
    panorama=mode==='painted'?paintedSky(720,paintOptions()):mode==='panorama'?scaleCanvas(original,960,480):convert('toPanorama',faces,720,facesToPanorama);
    view.texture(0,panorama);view.draw();
    const thumb=scaleCanvas(panorama,480,240);thumb.setAttribute('aria-label','Equirectangular sky preview');
    p.$('g3SPreview').replaceChildren(thumb);
    p.set('g3SStatus',mode==='painted'?'Painted gradient sky':mode==='panorama'?'Panorama loaded · '+original.width+' × '+original.height+' px': 'Six cube faces loaded · '+faceSize(faces)+' px each');
  }
  p.read('g3SImage',async ([source])=>{
    const request=++version,c=await checkedImage(source,api);
    if(request!==version)return;
    if(c.width===c.height*2){mode='panorama';original=c;}
    else if(c.width*3===c.height*4){faces=crossToFaces(c,false);mode='cube';}
    else if(c.width*4===c.height*3){faces=crossToFaces(c,true);mode='cube';}
    else throw new Error('Use a 2:1 panorama or a 4:3 / 3:4 cube cross.');
    refresh();
  });
  p.read('g3SFaces',async sources=>{
    const request=++version;
    const lookup={right:0,left:1,up:2,down:3,front:4,back:5,px:0,nx:1,py:2,ny:3,pz:4,nz:5};
    if(sources.length!==6)throw new Error('Choose all six square skybox images.');
    const parts=Array(6).fill(null);
    for(const source of sources){
      const name=basename(source.name).toLowerCase().split(/[_-]/).at(-1),i=lookup[name];
      if(!Number.isInteger(i)||parts[i])throw new Error('Use distinct face names ending in right, left, up, down, front and back.');
      parts[i]=await checkedImage(source,api,2048);
    }
    if(request!==version)return;
    const n=faceSize(parts);
    if(parts.some(c=>c.width!==n||c.height!==n))throw new Error('All six faces must be square and the same size.');
    faces=parts;mode='cube';refresh();
  });
  p.listen('g3SPaint','click',()=>{version++;mode='painted';refresh();});
  for(const id of ['Top','Horizon','Ground','Elev','Az','Sun','Haze','Stars'])p.listen('g3S'+id,'input',()=>{
    mode='painted';version++;clearTimeout(timer);timer=setTimeout(refresh,80);
  });
  p.run('g3SExport',async()=>{
    const n=+p.value('g3SRes'),format=p.value('g3SFormat');
    const image=mode==='painted'?paintedSky(n*4,paintOptions()):mode==='panorama'?original:null;
    if(format==='panorama'){
      const pano=image?scaleCanvas(image,n*4,n*2):convert('toPanorama',faces,n*4,facesToPanorama);
      return p.zip('gamekit_sky_godot',[file('panorama.png',await api.png(pano)),file('gamekit_sky.tres',`[gd_resource type="Sky" load_steps=3 format=3]

[ext_resource type="Texture2D" path="panorama.png" id="1_panorama"]

[sub_resource type="PanoramaSkyMaterial" id="Panorama"]
panorama = ExtResource("1_panorama")

[resource]
sky_material = SubResource("Panorama")
`)]);
    }
    const slices=image?convert('toFaces',image,n,panoramaToFaces):faces.map(c=>scaleCanvas(c,n,n));
    if(format==='faces'){
      const files=await Promise.all(slices.map(async(c,i)=>file(FACE_NAMES[i]+'.png',await api.png(c))));
      return p.zip('gamekit_six_sky_faces',[...files,file('README.txt','In a Skybox/6 Sided material assign front (+Z), back (-Z), left (-X), right (+X), up (+Y), and down (-Y).\n')]);
    }
    return p.png('gamekit_'+format+'_sky_cross',facesToCross(slices,format==='vertical'));
  });
  refresh();
  return {refresh:()=>view.draw(),engine:value=>{if(value==='unity'||value==='godot')p.$('g3SFormat').value=value==='unity'?'faces':'panorama';}};
}

/* Trim sheet designer */
const TRIM_COLORS=['#7665aa','#426881','#9a606c','#63865a','#a1763f','#716c93','#567f76','#775c76'];
function trimLayout(strips,size,ppm) {
  let start=0;
  const rows=strips.map(({name,height,color})=>{
    const end=start+height;
    const row={name,height,color,start,end,metres:height/ppm,uvTop:start/size,uvBottom:end/size,
      sampleTop:(start+.5)/size,sampleBottom:(end-.5)/size};
    start=end;return row;
  });
  return {size,ppm,rows,used:start,fits:start<=size};
}
function trimTexture(layout,guide) {
  const n=layout.size,c=canvas(n,n),g=context(c);
  g.fillStyle='#171a24';g.fillRect(0,0,n,n);
  for(const strip of layout.rows){
    const h=strip.height,y=strip.start;
    g.fillStyle=strip.color;g.fillRect(0,y,n,h);
    if(guide){
      g.fillStyle='#202333';g.fillRect(0,y,n,Math.max(1,n/512));
      g.strokeStyle='#d1c9e690';g.lineWidth=Math.max(1,n/512);g.setLineDash([6,5]);g.beginPath();
      for(let x=0;x<n;x+=Math.max(layout.ppm,16)){g.moveTo(x,y);g.lineTo(x,y+h);}
      g.stroke();g.setLineDash([]);
      if(h>=24){
        g.fillStyle='#121625d9';g.fillRect(n*.025,y+h*.20,n*.43,Math.min(35,h*.6));
        g.fillStyle='#fff';g.font='600 '+Math.min(23,h*.41)+'px sans-serif';g.textBaseline='middle';
        g.fillText(strip.name+' · '+h+' px',n*.036,y+h*.20+Math.min(35,h*.6)/2,n*.4);
      }
    }
  }
  return c;
}
function trimWall(layout,metres) {
  const m=mesh();
  let y=0;
  for(const strip of layout.rows.slice(0,12)){
    const t=y+strip.metres, u=metres*layout.ppm/layout.size;
    addQuad(m,[[-metres/2,y,0],[metres/2,y,0],[metres/2,t,0],[-metres/2,t,0]],[0,0,1],[1,1,1],
      [[0,strip.sampleBottom],[u,strip.sampleBottom],[u,strip.sampleTop],[0,strip.sampleTop]]);
    y=t;
  }
  return m;
}
function uvOBJ(m,material='trim.mtl') {
  const result=['mtllib '+material,'o TrimWall','usemtl TrimSheet'];
  for(let i=0;i<m.position.length;i+=3)result.push('v '+m.position.slice(i,i+3).join(' '));
  for(let i=0;i<m.uv.length;i+=2)result.push('vt '+m.uv[i]+' '+(1-m.uv[i+1]));
  for(let i=0;i<m.indices.length;i+=3)result.push('f '+m.indices.slice(i,i+3).map(v=>v+1).map(v=>v+'/'+v).join(' '));
  return result.join('\n')+'\n';
}
function trimTool(root,api){
  const p=panel(root,title('Sheet size')+options('g3TSize','Square texture size',[['256','256 px'],['512','512 px'],['1024','1024 px'],['2048','2048 px']])+
    number('g3TDensity','Texels per metre',16,2048,256)+slider('g3TWidth','Test wall width (m)',1,12,5,.25)+
    title('Trim strips')+'<div id="g3TRows" class="g3-rows"></div>'+button('g3TAdd','Add strip')+
    '<p class="hint">Reorder strips from top to bottom. Heights use powers of two.</p>'+
    title('Export')+button('g3TExport','Template, UV guide and wall ZIP',true),
    preview('Orbit the UV test wall')+'<p class="cap" role="status" id="g3TStatus"></p><div class="g3-image" id="g3TSheet"></div>',api);
  const view=new View3D(p.host);
  view.textured=true;view.unlit=true;view.yaw=.22;view.pitch=.15;
  p.$('g3TSize').value='512';
  let strips=[{name:'Top moulding',height:32,color:TRIM_COLORS[2]},{name:'Stone panels',height:128,color:TRIM_COLORS[0]},
    {name:'Copper pipe',height:64,color:TRIM_COLORS[4]},{name:'Base bricks',height:128,color:TRIM_COLORS[1]}],layout;
  function draw(){
    layout=trimLayout(strips,+p.value('g3TSize'),p.num('g3TDensity'));
    const width=p.num('g3TWidth'),tex=trimTexture(layout,true);
    const thumb=scaleCanvas(tex,360,360);thumb.setAttribute('aria-label','Trim sheet UV guide preview');
    p.$('g3TSheet').replaceChildren(thumb);
    p.set('g3TStatus',layout.fits?layout.used+' / '+layout.size+' px used · '+(layout.size-layout.used)+' px free':
      'Strips need '+layout.used+' px. Choose a larger sheet or reduce strip heights.');
    p.$('g3TExport').disabled=!layout.fits;
    view.focus=[0,clamp(layout.used/layout.ppm/2,.35,3),0];
    view.distance=clamp(width*1.6,4,22);view.texture(0,tex,true);
    view.setMesh(layout.fits?trimWall(layout,width):mesh());
  }
  function edit(focusIndex=-1){
    const rows=strips.map((strip,i)=>{
      const field=document.createElement('fieldset');
      field.innerHTML='<legend>Strip '+(i+1)+'</legend><label class="f">Name<input type="text" maxlength="46"></label>'+
        row(`<label class="f">Height<select>${[8,16,32,64,128,256,512,1024].map(n=>'<option>'+n+'</option>').join('')}</select></label>`,
        '<label class="f">Colour<input type="color"></label>')+actions(
          button('g3TrimUp'+i,'Move up'),button('g3TrimDown'+i,'Move down'),button('g3TrimRemove'+i,'Remove'));
      const name=field.querySelector('input[type=text]'),color=field.querySelector('input[type=color]'),size=field.querySelector('select');
      name.value=strip.name;color.value=strip.color;size.value=strip.height;
      name.oninput=()=>{strip.name=name.value.trim()||'Strip '+(i+1);draw();};
      color.oninput=()=>{strip.color=color.value;draw();};
      size.onchange=()=>{strip.height=+size.value;draw();};
      const [up,down,remove]=field.querySelectorAll('button');
      up.disabled=i===0;down.disabled=i===strips.length-1;remove.disabled=strips.length===1;
      up.onclick=()=>{[strips[i],strips[i-1]]=[strips[i-1],strips[i]];edit(i-1);draw();};
      down.onclick=()=>{[strips[i],strips[i+1]]=[strips[i+1],strips[i]];edit(i+1);draw();};
      remove.onclick=()=>{strips.splice(i,1);edit(Math.max(0,i-1));draw();};
      return field;
    });
    p.$('g3TRows').replaceChildren(...rows);
    if(focusIndex>=0)rows[focusIndex].querySelector('input').focus();
  }
  p.listen('g3TAdd','click',()=>{
    if(strips.length>=12)return api.toast('Use twelve strips or fewer.');
    strips.push({name:'New trim',height:32,color:TRIM_COLORS[strips.length%TRIM_COLORS.length]});edit(strips.length-1);draw();
  });
  for(const id of ['g3TSize','g3TDensity','g3TWidth'])p.listen(id,'input',draw);
  p.run('g3TExport',async()=>{
    if(!layout.fits)throw new Error('Fit the strips to the sheet before export.');
    const m=trimWall(layout,p.num('g3TWidth'));
    return p.zip('gamekit_trim_sheet',[file('trim_template.png',await api.png(trimTexture(layout,false))),
      file('trim_uv_guide.png',await api.png(trimTexture(layout,true))),file('trim_layout.json',json(layout)),
      file('trim_wall.obj',uvOBJ(m)),file('trim.mtl','newmtl TrimSheet\nKd 1 1 1\nmap_Kd trim_template.png\n'),
      file('README.txt','Import trim_wall.obj and keep trim.mtl and trim_template.png in the same folder. The UV guide uses a top-left origin. Enable texture repeat horizontally.\n')]);
  });
  edit();draw();
  return {refresh:()=>view.draw()};
}

/* Heightmap terrain forge */
function terrainNoise(seed,x,y) {
  function digest(x,y) {
    let n=(Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(seed,1274126177))|0;
    n=Math.imul(n^(n>>>13),1274126177);
    return ((n^(n>>>16))>>>0)/4294967295;
  }
  const X=Math.floor(x),Y=Math.floor(y),u=x-X,v=y-Y,s=u*u*(3-2*u),t=v*v*(3-2*v);
  const a=digest(X,Y)*(1-s)+digest(X+1,Y)*s,b=digest(X,Y+1)*(1-s)+digest(X+1,Y+1)*s;
  return a*(1-t)+b*t;
}
function generateTerrain(n,seed,preset){
  const out=new Float32Array(n*n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x/(n-1),v=y/(n-1);
    let sample=0,k=.56,frequency=3;
    for(let octave=0;octave<6;octave++){
      sample+=terrainNoise(seed+octave*43,u*frequency,v*frequency)*k;
      frequency*=2.04;k*=.5;
    }
    if(preset==='mountains')sample=Math.pow(Math.max(0,sample-.12),1.62)*1.7+.085;
    else if(preset==='islands')sample=sample-Math.hypot(u-.48,v-.53)*.94+.35;
    else if(preset==='canyons'){
      const river=.49+Math.sin(v*7+seed*.03)*.15;
      const distance=Math.abs(u-river);
      sample=.14+Math.min(.57,distance*2.6)*(.7+sample*.55);
    }else sample=.13+.78*sample;
    out[y*n+x]=clamp(sample);
  }
  return out;
}
function erodeTerrain(source,n,mode,iterations,seed) {
  const heights=new Float32Array(source);
  const bound=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
  if(mode==='thermal'){
    const flow=new Float32Array(heights.length);
    for(let pass=0;pass<iterations;pass++){
      flow.fill(0);
      const talus=.009*129/n;
      for(let y=1;y<n-1;y++)for(let x=1;x<n-1;x++){
        const i=y*n+x;
        let best=i,diff=talus;
        for(const j of [i-1,i+1,i-n,i+n]){
          const drop=heights[i]-heights[j];
          if(drop>diff){diff=drop;best=j;}
        }
        if(best!==i){const delta=(diff-talus)*.23;flow[i]-=delta;flow[best]+=delta;}
      }
      for(let i=0;i<heights.length;i++)heights[i]=bound(heights[i]+flow[i]);
    }
    return heights;
  }
  const rnd=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  const sample=(x,y)=>{
    const X=x|0,Y=y|0,i=Y*n+X,u=x-X,v=y-Y;
    const a=heights[i],b=heights[i+1],c=heights[i+n],d=heights[i+n+1];
    return {value:(a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v,
      dx:(b-a)*(1-v)+(d-c)*v,dy:(c-a)*(1-u)+(d-b)*u,i,u,v};
  };
  function deposit(p,value){
    const {i,u,v}=p;
    heights[i]+=value*(1-u)*(1-v);heights[i+1]+=value*u*(1-v);
    heights[i+n]+=value*(1-u)*v;heights[i+n+1]+=value*u*v;
  }
  for(let drop=0;drop<iterations*320;drop++){
    let x=rnd()*(n-2)+.5,y=rnd()*(n-2)+.5,dx=0,dy=0,speed=1,water=1,sediment=0;
    for(let step=0;step<38;step++){
      const previous=sample(x,y);
      dx=dx*.19-previous.dx*.81;dy=dy*.19-previous.dy*.81;
      const length=Math.hypot(dx,dy);
      if(!length)break;
      dx/=length;dy/=length;
      const nx=x+dx,ny=y+dy;
      if(nx<0||ny<0||nx>=n-1||ny>=n-1){deposit(previous,sediment);break;}
      const delta=sample(nx,ny).value-previous.value;
      const capacity=Math.max(-delta*speed*water*3.5,.001);
      if(delta>0||sediment>capacity){
        const amount=delta>0?Math.min(sediment,delta):(sediment-capacity)*.15;
        sediment-=amount;deposit(previous,amount);
      }else{
        const amount=Math.min((capacity-sediment)*.22,-delta,.022);
        sediment+=amount;deposit(previous,-amount);
      }
      speed=Math.sqrt(Math.max(.04,speed*speed-delta*12));water*=.955;x=nx;y=ny;
      if(step===37)deposit(sample(x,y),sediment);
    }
  }
  return heights.map(v=>bound(v));
}
const TERRAIN_COLORS=[[.28,.45,.25],[.56,.44,.34],[.47,.43,.50],[.88,.91,.96]];
const TERRAIN_CHANNELS=[['grass','Grass'],['dirt','Dirt'],['rock','Rock'],['snow','Snow']];
function terrainWeights(heights,i,n,steepness,snowline) {
  const x=i%n,y=Math.floor(i/n),h=heights[i];
  const east=heights[y*n+Math.min(n-1,x+1)],west=heights[y*n+Math.max(0,x-1)];
  const south=heights[Math.min(n-1,y+1)*n+x],north=heights[Math.max(0,y-1)*n+x];
  const slope=Math.hypot(east-west,south-north)*(n-1)*.5;
  const rock=clamp((slope-steepness*.045)*.65),snow=clamp((h-snowline/100)*8)*(1-rock*.65);
  const dirt=(1-rock)*(1-snow)*clamp(.75-h*1.2);
  const grass=1-snow-rock*(1-snow)-dirt;
  return [grass,dirt,rock*(1-snow),snow];
}
function terrainMesh(heights,weights,n,width,relief){
  const m=mesh(),half=width/2,step=width/(n-1);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x,h=heights[i];
    const left=heights[i-(x>0?1:0)],right=heights[i+(x<n-1?1:0)];
    const up=heights[i-(y>0?n:0)],down=heights[i+(y<n-1?n:0)];
    const normal=vec.unit([(left-right)*relief,2*step,(up-down)*relief]);
    const color=[0,1,2].map(channel=>TERRAIN_COLORS.reduce((a,r,k)=>a+r[channel]*weights[i*4+k],0));
    addVertex(m,[x*step-half,h*relief,y*step-half],normal,color,[x/(n-1),y/(n-1)]);
    if(x&&y)m.indices.push(i-n-1,i-1,i,i-n-1,i,i-n);
  }
  return m;
}
const PNG_CRC=Uint32Array.from({length:256},(_,i)=>{
  for(let b=0;b<8;b++)i=i&1?(i>>>1)^0xedb88320:i>>>1;
  return i>>>0;
});
function pngPart(label,data) {
  const size=new DataView(new ArrayBuffer(4)), crc=new DataView(new ArrayBuffer(4));
  const type=new TextEncoder().encode(label);
  size.setUint32(0,data.length);
  let x=0xffffffff;
  for(const a of [type,data])for(const b of a)x=(x>>>8)^PNG_CRC[(x^b)&255];
  crc.setUint32(0,(x^0xffffffff)>>>0);
  return [size.buffer,type,data,crc.buffer];
}
async function pngData(w,h,depth,colorType,data){
  const header=new DataView(new ArrayBuffer(13));
  header.setUint32(0,w);header.setUint32(4,h);header.setUint8(8,depth);header.setUint8(9,colorType);
  const compressed=new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  return new Blob([Uint8Array.from([137,80,78,71,13,10,26,10]),
    ...pngPart('IHDR',new Uint8Array(header.buffer)),...pngPart('IDAT',compressed),...pngPart('IEND',new Uint8Array(0))],{type:'image/png'});
}
function pngHeight16(values,n){
  const data=new Uint8Array(n*(n*2+1)), words=new DataView(data.buffer);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)words.setUint16(y*(n*2+1)+1+x*2,Math.round(clamp(values[y*n+x])*65535));
  return pngData(n,n,16,0,data);
}
function pngRGBA(w,h,pixel){
  // A canvas can discard RGB when alpha is zero. In packed masks every channel is data.
  const stride=w*4+1,bytes=new Uint8ClampedArray(stride*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)bytes.set(pixel(y*w+x),y*stride+1+x*4);
  return pngData(w,h,8,6,bytes);
}
function terrainRaw(heights){
  const output=new DataView(new ArrayBuffer(heights.length*2));
  heights.forEach((value,i)=>output.setUint16(i*2,Math.round(clamp(value)*65535),true));
  return new Blob([output.buffer]);
}
function terrainGodot(values,n,width,relief){
  const cell=width/(n-1), data=Array.from(values,v=>+(v*relief/cell).toFixed(6));
  return `[gd_scene load_steps=3 format=3]

[ext_resource type="PackedScene" path="terrain.glb" id="1_mesh"]

[sub_resource type="HeightMapShape3D" id="HeightMap"]
map_width = ${n}
map_depth = ${n}
map_data = PackedFloat32Array(${data.join(', ')})

[node name="GamekitTerrain" type="Node3D"]

[node name="TerrainMesh" parent="." instance=ExtResource("1_mesh")]

[node name="Ground" type="StaticBody3D" parent="."]

[node name="Collision" type="CollisionShape3D" parent="Ground"]
transform = Transform3D(${cell}, 0, 0, 0, ${cell}, 0, 0, 0, ${cell}, 0, 0, 0)
shape = SubResource("HeightMap")
`;
}
function terrainUnity(n,width,relief){
  return `using UnityEngine;

[RequireComponent(typeof(Terrain))]
public sealed class GamekitTerrainImport : MonoBehaviour {
    [SerializeField] TextAsset heightBytes;
    [ContextMenu("Apply Gamekit heights")]
    public void ApplyGamekitHeights() {
        const int side = ${n};
        if (heightBytes == null || heightBytes.bytes.Length != side * side * 2) {
            Debug.LogError("Assign the supplied terrain_height.bytes asset.", this);
            return;
        }
        Terrain terrain = GetComponent<Terrain>();
        TerrainData data = terrain.terrainData;
        if (data == null) {
            data = new TerrainData();
            terrain.terrainData = data;
        }
        if (TryGetComponent<TerrainCollider>(out var collider)) collider.terrainData = data;
        data.heightmapResolution = side;
        data.size = new Vector3(${width}f, ${relief}f, ${width}f);
        byte[] source = heightBytes.bytes;
        var values = new float[side, side];
        for (int y = 0; y < side; ++y)
            for (int x = 0; x < side; ++x) {
                int i = (y * side + x) * 2;
                values[y, x] = (source[i] | source[i + 1] << 8) / 65535f;
            }
        data.SetHeights(0, 0, values);
    }
}
`;
}
function terrainTool(root,api) {
  const p=panel(root,title('Generate terrain')+options('g3HPreset','Landscape',[['islands','Islands'],['hills','Hills'],['mountains','Mountains'],['canyons','Canyons']])+
    row(options('g3HRes','Grid resolution',[['65','65 × 65'],['129','129 × 129'],['257','257 × 257']]),number('g3HSeed','Seed',0,2147483647,9138))+
    actions(button('g3HGenerate','Generate',true),button('g3HUndo','Undo'))+
    title('Erosion')+options('g3HErosion','Process',[['hydraulic','Hydraulic'],['thermal','Thermal']])+slider('g3HIter','Iterations',4,72,25)+
    button('g3HErode','Run erosion')+
    title('Terrain brush')+options('g3HBrush','Mode',[['raise','Raise'],['lower','Lower'],['flatten','Flatten'],['smooth','Smooth'],['splat','Paint material']])+
    options('g3HMaterial','Paint material',TERRAIN_CHANNELS)+slider('g3HRadius','Radius (%)',1,24,7)+slider('g3HAmount','Strength',1,100,33)+
    row(number('g3HX','Brush X (%)',0,100,50),number('g3HY','Brush Y (%)',0,100,50))+button('g3HApply','Apply brush at coordinates')+
    title('Automatic splat rules')+slider('g3HSlope','Rock slope threshold',0,100,25)+slider('g3HSnow','Snowline (%)',10,100,72)+
    button('g3HClear','Clear manual material strokes')+
    title('Export')+row(number('g3HWidth','Width (m)',8,2048,160),number('g3HRelief','Height range (m)',1,1024,42))+
    options('g3HEngine','Bundle',[['godot','Godot 4 · scene and collision'],['unity','Unity Terrain · RAW and helper'],['neutral','GLB and texture maps']])+
    button('g3HExport','Download terrain ZIP',true),
    preview('Orbit the terrain preview')+`<div class="g3-editor">
    <canvas id="g3HGrid" width="384" height="384" class="g3-editor-canvas" aria-label="Paintable terrain heightmap and splat map"></canvas>
    <div><h4>Terrain paint map</h4><p>Paint from above or enter coordinates in the controls.</p><p id="g3HStatus" role="status"></p></div></div>`,api);
  const view=new View3D(p.host), paint=p.$('g3HGrid'), g=context(paint);
  p.$('g3HRes').value=matchMedia('(max-width: 600px)').matches?'65':'129';
  let n=+p.value('g3HRes'),heights=new Float32Array(),manual=new Float32Array(),weights;
  let revision=0,worker,history=[],drag=null,timer,status='Ready';
  function saveUndo(){history.push({n,heights:heights.slice(),manual:manual.slice()});if(history.length>12)history.shift();p.$('g3HUndo').disabled=false;}
  function syncStatus(){
    const range=heights.reduce(([min,max],v)=>[Math.min(min,v),Math.max(max,v)],[1,0]);
    p.set('g3HStatus',n+' × '+n+' grid · '+Math.round(range[0]*100)+'–'+Math.round(range[1]*100)+'% elevation · '+status);
    p.$('g3HUndo').disabled=!history.length;
  }
  function calcWeights(){
    const slope=p.num('g3HSlope'),snow=p.num('g3HSnow');
    weights=new Float32Array(heights.length*4);
    for(let i=0;i<heights.length;i++){
      const j=i*4;
      weights.set(manual[j]<0?terrainWeights(heights,i,n,slope,snow):manual.subarray(j,j+4),j);
    }
  }
  function draw(){
    clearTimeout(timer);calcWeights();
    const raw=rgbaCanvas(n,n,(_,__,i)=>{
      if(p.value('g3HBrush')!=='splat'){const h=heights[i]*255;return [h,h,h,255];}
      return [0,1,2].map(k=>255*TERRAIN_COLORS.reduce((sum,c,j)=>sum+c[k]*weights[i*4+j],0)).concat(255);
    });
    g.imageSmoothingEnabled=true;g.drawImage(raw,0,0,paint.width,paint.height);
    if(view.gl){
      const relief=clamp(p.num('g3HRelief')/p.num('g3HWidth')*5.4,.065,4.5);
      view.focus=[0,relief*.38,0];
      view.setMesh(terrainMesh(heights,weights,n,5.4,relief));
    }
    syncStatus();
  }
  function queueDraw(){clearTimeout(timer);timer=setTimeout(draw,75);}
  function cancelErosion(){
    revision++;
    if(worker)worker.terminate();
    worker=null;p.$('g3HErode').disabled=false;
  }
  function generate(undo=true){
    cancelErosion();
    if(undo)saveUndo();
    n=+p.value('g3HRes');
    heights=generateTerrain(n,Math.round(p.num('g3HSeed')),p.value('g3HPreset'));
    manual=new Float32Array(heights.length*4).fill(-1);status='generated';draw();
  }
  function stroke(x,y,flatten){
    const radius=Math.max(2,p.num('g3HRadius')/100*(n-1)),s=p.num('g3HAmount')/100;
    const mode=p.value('g3HBrush'),channel=TERRAIN_CHANNELS.findIndex(([item])=>item===p.value('g3HMaterial'));
    const copy=mode==='smooth'?heights.slice():heights;
    const slope=p.num('g3HSlope'),snow=p.num('g3HSnow');
    for(let z=Math.max(0,Math.floor(y-radius));z<=Math.min(n-1,Math.ceil(y+radius));z++)
      for(let u=Math.max(0,Math.floor(x-radius));u<=Math.min(n-1,Math.ceil(x+radius));u++){
        const weight=(1-Math.hypot(u-x,z-y)/radius);
        if(weight<=0)continue;
        const i=z*n+u,blend=weight**1.7*s,old=heights[i];
        if(mode==='splat'){
          const b=i*4,prior=manual[b]<0?terrainWeights(heights,i,n,slope,snow):manual.subarray(b,b+4);
          for(let j=0;j<4;j++)manual[b+j]=prior[j]*(1-blend)+Number(j===channel)*blend;
        }else if(mode==='flatten')heights[i]=old+(flatten-old)*blend;
        else if(mode==='smooth'){
          const average=(copy[z*n+Math.max(u-1,0)]+copy[z*n+Math.min(u+1,n-1)]+
            copy[Math.max(0,z-1)*n+u]+copy[Math.min(n-1,z+1)*n+u])/4;
          heights[i]=old+(average-old)*blend;
        }else heights[i]=clamp(old+blend*.14*(mode==='raise'?1:-1));
      }
    status='edited';queueDraw();
  }
  function point(e){
    const rect=paint.getBoundingClientRect();
    return [int((e.clientX-rect.left)/rect.width*(n-1),0,n-1),int((e.clientY-rect.top)/rect.height*(n-1),0,n-1)];
  }
  paint.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    paint.setPointerCapture(e.pointerId);cancelErosion();saveUndo();
    const [x,y]=point(e);drag={x,y,flatten:heights[y*n+x]};stroke(x,y,drag.flatten);
  });
  paint.addEventListener('pointermove',e=>{
    if(!drag)return;
    const [x,y]=point(e),d=Math.max(Math.abs(x-drag.x),Math.abs(y-drag.y));
    if(!d)return;
    const stride=Math.max(1,Math.floor(p.num('g3HRadius')/200*(n-1))),steps=Math.ceil(d/stride);
    for(let i=1;i<=steps;i++)stroke(Math.round(drag.x+(x-drag.x)*i/steps),Math.round(drag.y+(y-drag.y)*i/steps),drag.flatten);
    drag.x=x;drag.y=y;
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])paint.addEventListener(event,()=>{drag=null;});
  p.listen('g3HApply','click',()=>{
    cancelErosion();saveUndo();
    const x=Math.round(p.num('g3HX')/100*(n-1)),y=Math.round(p.num('g3HY')/100*(n-1));stroke(x,y,heights[y*n+x]);
  });
  p.listen('g3HGenerate','click',()=>generate());
  p.listen('g3HUndo','click',()=>{
    const previous=history.pop();if(!previous)return;
    cancelErosion();({n,heights,manual}=previous);p.$('g3HRes').value=n;status='edit undone';draw();
  });
  p.listen('g3HClear','click',()=>{saveUndo();manual.fill(-1);status='automatic material rules';draw();});
  for(const id of ['g3HSlope','g3HSnow','g3HBrush','g3HWidth','g3HRelief'])p.listen(id,'input',queueDraw);
  p.listen('g3HErode','click',()=>{
    cancelErosion();
    const request=revision, mode=p.value('g3HErosion'),iterations=Math.round(p.num('g3HIter')),seed=Math.round(p.num('g3HSeed'));
    p.$('g3HErode').disabled=true;status='running '+mode+' erosion';syncStatus();
    const finish=out=>{
      if(request!==revision)return;
      saveUndo();heights=out;cancelErosion();status=mode+' erosion applied';draw();
    };
    try{
      const program=URL.createObjectURL(new Blob([erodeTerrain.toString()+
        '\nonmessage = e => { const out=erodeTerrain(...e.data);postMessage(out,[out.buffer]); };'],{type:'text/javascript'}));
      try{worker=new Worker(program);}finally{URL.revokeObjectURL(program);}
      worker.onmessage=e=>finish(e.data);
      worker.onerror=e=>{e.preventDefault();cancelErosion();status='erosion worker could not start';syncStatus();};
      worker.postMessage([heights,n,mode,iterations,seed]);
    }catch(error){cancelErosion();status='erosion worker unavailable';syncStatus();api.toast(error.message);}
  });
  p.run('g3HExport',async()=>{
    const snapshot=heights.slice(),size=n,width=p.num('g3HWidth'),relief=p.num('g3HRelief'),engine=p.value('g3HEngine');
    calcWeights();
    const channels=weights;
    const splat=pngRGBA(size,size,i=>Array.from(channels.subarray(i*4,i*4+4),value=>value*255));
    const files=[file('terrain_height_16.png',await pngHeight16(snapshot,size)),file('terrain_splat.png',await splat),
      file('terrain.json',json({resolution:size,widthMetres:width,verticalRangeMetres:relief,splatChannels:['grass','dirt','rock','snow']}))];
    if(engine==='unity'){
      const raw=terrainRaw(snapshot);
      files.push(file('terrain_height.raw',raw),file('terrain_height.bytes',raw),file('GamekitTerrainImport.cs',terrainUnity(size,width,relief)),
        file('README.txt','Use the RAW file with Unity Terrain Import Raw, 16 bit, Windows byte order, '+size+' × '+size+', or use GamekitTerrainImport.cs with terrain_height.bytes. Splat RGBA channels are grass, dirt, rock, snow.\n'));
    }else{
      const modeled=terrainMesh(snapshot,channels,size,width,relief);
      files.push(file('terrain.glb',encodeGLB(modeled,'GamekitTerrain')));
      if(engine==='godot')files.push(file('gamekit_terrain.tscn',terrainGodot(snapshot,size,width,relief)));
    }
    return p.zip('gamekit_terrain_'+engine,files);
  });
  generate(false);
  return {refresh:()=>view.draw(),engine:value=>{if(value==='godot'||value==='unity')p.$('g3HEngine').value=value;}};
}

const editors = {voxel:voxelTool,pbr:materialTool,skybox:skyTool,trim:trimTool,terrain:terrainTool};
window.Gamekit3D = {
  open(id,root,api,preferredEngine){
    if(!instances.has(id)){
      const editor=editors[id](root,api);
      instances.set(id,editor);
      editor.engine?.(preferredEngine);
    }
    instances.get(id).refresh();
  },
  engine(value){for(const editor of instances.values())editor.engine?.(value);},
  theme(){for(const editor of instances.values())editor.refresh();}
};
})();
