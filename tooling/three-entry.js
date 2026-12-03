import {
  ACESFilmicToneMapping, AgXToneMapping, AnimationClip, AnimationMixer, BackSide, Box3,
  Box3Helper, BoxGeometry, CanvasTexture, CapsuleGeometry, Color, CylinderGeometry,
  DirectionalLight, FogExp2, FrontSide, GridHelper, Group, HemisphereLight,
  LoadingManager, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, NearestFilter,
  NoToneMapping, OctahedronGeometry, OrthographicCamera, PerspectiveCamera, ReinhardToneMapping, SRGBColorSpace,
  Scene, ShaderMaterial, Sphere, SphereGeometry, Spherical, TorusGeometry,
  Vector3, VectorKeyframeTrack, WebGLRenderTarget, WebGLRenderer
} from 'three';

export const THREE = {
  ACESFilmicToneMapping, AgXToneMapping, AnimationClip, AnimationMixer, BackSide, Box3,
  Box3Helper, BoxGeometry, CanvasTexture, CapsuleGeometry, Color, CylinderGeometry,
  DirectionalLight, FogExp2, FrontSide, GridHelper, Group, HemisphereLight,
  LoadingManager, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, NearestFilter,
  NoToneMapping, OctahedronGeometry, OrthographicCamera, PerspectiveCamera, ReinhardToneMapping, SRGBColorSpace,
  Scene, ShaderMaterial, Sphere, SphereGeometry, Spherical, TorusGeometry,
  Vector3, VectorKeyframeTrack, WebGLRenderTarget, WebGLRenderer
};

export {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
export {OBJLoader} from 'three/addons/loaders/OBJLoader.js';
export {MTLLoader} from 'three/addons/loaders/MTLLoader.js';
export {clone as cloneModel} from 'three/addons/utils/SkeletonUtils.js';
export {OrbitControls} from 'three/addons/controls/OrbitControls.js';
