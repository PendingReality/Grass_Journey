import './style.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { WebGPURenderer, MeshStandardNodeMaterial, MeshBasicNodeMaterial } from 'three/webgpu';
import { color, vec3, time, mix, sin, cos, uv, attribute, positionLocal, normalLocal, modelWorldMatrix, PI, varying, uniform, texture, vec2, smoothstep, length, normalize, float, max, fract, floor, dot, abs, pow, exp, cameraPosition, clamp, step, sub, mul, add, div } from 'three/tsl';
import GUI from 'lil-gui';

const app = document.getElementById('app');

// GUI SETUP
const gui = new GUI({ title: 'Grass Settings' });
const params = {
  // Wind / Clouds
  windSpeed: 1.047,
  windScale: 0.03695,
  windStrength: 0.7,
  windAngle: 125.64, // degrees - direction wind blows toward
  noiseThreshold: 0.456, // How much "cloud" vs "calm"
  cloudShadow: 0.6, // How dark the cloud shadows are

  // Interaction
  interactRadius: 2.18,
  interactStrength: 2.32,

  // Colors
  baseColor: '#301d44',
  midColor: '#006af5',
  tipColor: '#ff7070',
  fogColor: '#f9769d',
  floorColor: '#010024',

  // Grass
  bladeHeight: 1.1237,

  // Terrain
  terrainHillHeight: 40,      // Max hill height
  terrainHillScale: 0.003,    // Hill frequency
  terrainRidgeHeight: 25,     // Ridge height
  terrainRidgeScale: 0.008,   // Ridge frequency
  terrainDetailScale: 0.02,   // Fine detail frequency
  terrainDetailHeight: 3,     // Fine detail amplitude
  terrainValleyDepth: 15,     // How deep valleys go
  terrainPlateau: 0.3,        // Plateau effect (0-1)

  // Debug
  debugNoise: false,

  // Performance
  dpr: 1,
  lodDist1: 50,       // Distance to switch to medium LOD
  lodDist2: 182.4,    // Distance to switch to low LOD
  lodCount0: 30000,   // Instance count for close tiles
  lodCount1: 8000,    // Instance count for medium tiles
  lodCount2: 500,     // Instance count for far tiles

  // Sky Atmosphere
  skyEnabled: true,       // Toggle sky
  skyIntensity: 1.0,      // Overall sky brightness

  // Sun 1 (Primary)
  sun1Enabled: true,
  sun1Azimuth: 180,       // Sun horizontal angle (degrees)
  sun1Elevation: 45,      // Sun vertical angle (degrees)
  sun1Intensity: 2.0,     // Sun disk brightness
  sun1Size: 0.9995,       // Sun disk size
  sun1GlowIntensity: 0.15,
  sun1Color: '#fffff0',   // Warm white/yellow
  sun1GlowColor: '#ffe4b3',

  // Sun 2 (Secondary)
  sun2Enabled: false,
  sun2Azimuth: 45,        // Different position
  sun2Elevation: 30,
  sun2Intensity: 1.5,
  sun2Size: 0.9992,       // Slightly larger
  sun2GlowIntensity: 0.12,
  sun2Color: '#ffa080',   // Orange/red tint
  sun2GlowColor: '#ff8060',

  // Sky Colors
  skyZenithDay: '#2659a6',     // Zenith color during day
  skyHorizonDay: '#80b3e6',    // Horizon color during day
  skyZenithSunset: '#33264d',  // Zenith color at sunset
  skyHorizonSunset: '#e66633', // Horizon color at sunset
  skyZenithNight: '#05050d',   // Zenith color at night
  skyHorizonNight: '#0d0d1a',  // Horizon color at night

  // Clouds
  cloudsEnabled: true,
  cloudCoverage: 0.5,          // 0 = clear, 1 = overcast
  cloudDensity: 0.8,           // Cloud opacity
  cloudSpeed: 0.02,            // Cloud movement speed
  cloudScale: 0.0008,          // Cloud pattern scale
  cloudHeight: 0.3,            // Height in sky where clouds appear
  cloudColor: '#ffffff',       // Cloud color
  cloudShadowColor: '#666688'  // Cloud shadow/underside color
};

const overlay = document.createElement('div');
overlay.className = 'overlay';
overlay.innerHTML = `
  <h1>Journey WebGPU</h1>
  <p>WASD move • Shift slide • Space jump/float</p>
`;
document.body.appendChild(overlay);

// FPS Counter
const fpsDisplay = document.createElement('div');
fpsDisplay.style.cssText = 'position:fixed;top:10px;left:10px;background:rgba(0,0,0,0.7);color:#0f0;padding:8px 12px;font-family:monospace;font-size:14px;z-index:1000;border-radius:4px;';
fpsDisplay.textContent = 'FPS: --';
document.body.appendChild(fpsDisplay);
let fpsFrames = 0;
let fpsTime = performance.now();
let jsTime = 0, renderTime = 0;
function updateFPS() {
  fpsFrames++;
  const now = performance.now();
  if (now - fpsTime >= 500) {
    const fps = Math.round(fpsFrames / ((now - fpsTime) / 1000));
    const avgJs = (jsTime / fpsFrames).toFixed(1);
    const avgRender = (renderTime / fpsFrames).toFixed(1);
    fpsDisplay.textContent = `FPS: ${fps} | JS: ${avgJs}ms | Render: ${avgRender}ms`;
    fpsFrames = 0;
    fpsTime = now;
    jsTime = 0;
    renderTime = 0;
  }
}

const hasWebGPU = typeof navigator !== 'undefined' && !!navigator.gpu;
if (!hasWebGPU) {
  overlay.innerHTML = `
    <h1>WebGPU Unavailable</h1>
    <p>Falling back to WebGL.</p>
  `;
}

const renderer = hasWebGPU
  ? new WebGPURenderer({ antialias: true, alpha: false })
  : new THREE.WebGLRenderer({ antialias: true, alpha: false });

renderer.setPixelRatio(params.dpr);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(params.fogColor, 1);
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(params.fogColor, 0.0035);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 4000);

const ambient = new THREE.AmbientLight(0xffffff, 0.6); 
scene.add(ambient);

const dir = new THREE.DirectionalLight(0xffffff, 1.5); 
dir.position.set(50, 200, 100);
dir.castShadow = true;
dir.shadow.mapSize.set(2048, 2048);
scene.add(dir);

const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.6);
scene.add(hemi);

const TERRAIN_SIZE = 4000;
const TERRAIN_SEGMENTS = 512;

// Terrain noise functions (CPU-side, prefixed to avoid TSL conflicts)
function terrainHash(x, y) {
  let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function terrainNoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;

  // Smoothstep interpolation
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = terrainHash(ix, iy);
  const b = terrainHash(ix + 1, iy);
  const c = terrainHash(ix, iy + 1);
  const d = terrainHash(ix + 1, iy + 1);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

// Fractal Brownian Motion for natural terrain
function terrainFBM(x, y, octaves, persistence, lacunarity) {
  let value = 0;
  let amplitude = 1;
  let frequency = 1;
  let maxValue = 0;

  for (let i = 0; i < octaves; i++) {
    value += terrainNoise(x * frequency, y * frequency) * amplitude;
    maxValue += amplitude;
    amplitude *= persistence;
    frequency *= lacunarity;
  }

  return value / maxValue;
}

// Ridge noise for mountain ridges
function terrainRidgeNoise(x, y, octaves) {
  let value = 0;
  let amplitude = 1;
  let frequency = 1;
  let maxValue = 0;

  for (let i = 0; i < octaves; i++) {
    let n = terrainNoise(x * frequency, y * frequency);
    n = 1 - Math.abs(n * 2 - 1); // Create ridges
    n = n * n; // Sharpen ridges
    value += n * amplitude;
    maxValue += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }

  return value / maxValue;
}

function terrainHeight(x, z) {
  const p = params;

  // Large rolling hills (FBM)
  const hills = terrainFBM(x * p.terrainHillScale, z * p.terrainHillScale, 4, 0.5, 2) * p.terrainHillHeight;

  // Mountain ridges
  const ridges = terrainRidgeNoise(x * p.terrainRidgeScale, z * p.terrainRidgeScale, 4) * p.terrainRidgeHeight;

  // Fine detail noise
  const detail = terrainFBM(x * p.terrainDetailScale, z * p.terrainDetailScale, 3, 0.6, 2.5) * p.terrainDetailHeight;

  // Valley carving (inverted ridges create valleys)
  const valleyNoise = terrainNoise(x * 0.002, z * 0.002);
  const valleys = Math.pow(valleyNoise, 2) * p.terrainValleyDepth;

  // Combine all features
  let height = hills + ridges * 0.7 + detail - valleys;

  // Plateau effect - flattens peaks
  if (p.terrainPlateau > 0) {
    const plateauThreshold = p.terrainHillHeight * 0.6;
    if (height > plateauThreshold) {
      const excess = height - plateauThreshold;
      height = plateauThreshold + excess * (1 - p.terrainPlateau);
    }
  }

  // Gentle variation to break up uniformity
  const warp = Math.sin(x * 0.001) * Math.cos(z * 0.0015) * 8;

  return height + warp;
}

const terrainGeo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEGMENTS, TERRAIN_SEGMENTS);
terrainGeo.rotateX(-Math.PI / 2);
const posAttr = terrainGeo.attributes.position;

function regenerateTerrain() {
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = terrainHeight(x, z);
    posAttr.setY(i, y);
  }
  posAttr.needsUpdate = true;
  terrainGeo.computeVertexNormals();
}

// Initial terrain generation
regenerateTerrain();

const terrainMat = new THREE.MeshStandardMaterial({
  color: params.floorColor,
  roughness: 0.9,
  metalness: 0.0
});

const terrain = new THREE.Mesh(terrainGeo, terrainMat);
terrain.receiveShadow = true;
scene.add(terrain);

// -- SKY SYSTEM --
// Sun direction states (two suns)
const sun1Direction = new THREE.Vector3(0, 0.5, 1).normalize();
const sun2Direction = new THREE.Vector3(-0.5, 0.3, 0.5).normalize();

// Function to compute sun direction from azimuth/elevation
function computeSunDirections() {
  // Sun 1
  const az1 = THREE.MathUtils.degToRad(params.sun1Azimuth);
  const el1 = THREE.MathUtils.degToRad(params.sun1Elevation);
  sun1Direction.set(
    Math.cos(el1) * Math.sin(az1),
    Math.sin(el1),
    Math.cos(el1) * Math.cos(az1)
  ).normalize();

  // Sun 2
  const az2 = THREE.MathUtils.degToRad(params.sun2Azimuth);
  const el2 = THREE.MathUtils.degToRad(params.sun2Elevation);
  sun2Direction.set(
    Math.cos(el2) * Math.sin(az2),
    Math.sin(el2),
    Math.cos(el2) * Math.cos(az2)
  ).normalize();
}

// Function to update sun direction and related scene elements
function updateSunDirection() {
  computeSunDirections();

  // Update directional light to match primary sun
  dir.position.set(sun1Direction.x * 200, sun1Direction.y * 200, sun1Direction.z * 200);

  // Use highest sun for ambient lighting calculations
  const sun1Height = Math.max(0, params.sun1Elevation / 90);
  const sun2Height = params.sun2Enabled ? Math.max(0, params.sun2Elevation / 90) : 0;
  const sunHeight = Math.max(sun1Height, sun2Height);

  const dayColor = new THREE.Color(0xf9769d);
  const sunsetColor = new THREE.Color(0xff6b35);
  const nightColor = new THREE.Color(0x1a1a2e);

  let fogColor;
  if (sunHeight > 0.3) {
    fogColor = dayColor;
  } else if (sunHeight > 0) {
    fogColor = dayColor.clone().lerp(sunsetColor, 1 - sunHeight / 0.3);
  } else {
    fogColor = nightColor;
  }

  scene.fog.color.copy(fogColor);
  renderer.setClearColor(fogColor, 1);

  // Update light intensity based on sun height
  dir.intensity = Math.max(0.1, sunHeight * 1.5);
  ambient.intensity = Math.max(0.2, sunHeight * 0.6);
}

// Initialize sun directions
computeSunDirections();
updateSunDirection();

// TSL-based procedural atmospheric sky dome with clouds
let skyMesh = null;

// Sky uniforms for real-time updates
const skyUniforms = {
  skyIntensity: uniform(1.0),

  // Sun 1
  sun1Dir: uniform(sun1Direction),
  sun1Enabled: uniform(1.0),
  sun1Size: uniform(0.9995),
  sun1Intensity: uniform(2.0),
  sun1GlowIntensity: uniform(0.15),
  sun1Color: uniform(new THREE.Color('#fffff0')),
  sun1GlowColor: uniform(new THREE.Color('#ffe4b3')),

  // Sun 2
  sun2Dir: uniform(sun2Direction),
  sun2Enabled: uniform(0.0),
  sun2Size: uniform(0.9992),
  sun2Intensity: uniform(1.5),
  sun2GlowIntensity: uniform(0.12),
  sun2Color: uniform(new THREE.Color('#ffa080')),
  sun2GlowColor: uniform(new THREE.Color('#ff8060')),

  // Day colors
  zenithDay: uniform(new THREE.Color('#2659a6')),
  horizonDay: uniform(new THREE.Color('#80b3e6')),
  // Sunset colors
  zenithSunset: uniform(new THREE.Color('#33264d')),
  horizonSunset: uniform(new THREE.Color('#e66633')),
  // Night colors
  zenithNight: uniform(new THREE.Color('#05050d')),
  horizonNight: uniform(new THREE.Color('#0d0d1a')),

  // Cloud params
  cloudsEnabled: uniform(1.0),
  cloudCoverage: uniform(0.5),
  cloudDensity: uniform(0.8),
  cloudSpeed: uniform(0.02),
  cloudScale: uniform(0.0008),
  cloudHeight: uniform(0.3),
  cloudColor: uniform(new THREE.Color('#ffffff')),
  cloudShadowColor: uniform(new THREE.Color('#666688')),
  timeOffset: uniform(0.0),
};

// Simplex-like noise for clouds (TSL implementation)
function createCloudNoise(p) {
  // Hash function
  const hash = (n) => fract(sin(n).mul(float(43758.5453)));

  // 2D noise
  const i = floor(p);
  const f = fract(p);

  // Smoothstep interpolation
  const u = f.mul(f).mul(float(3.0).sub(float(2.0).mul(f)));

  const ix = i.x;
  const iy = i.y;

  const a = hash(ix.add(iy.mul(float(57.0))));
  const b = hash(ix.add(float(1.0)).add(iy.mul(float(57.0))));
  const c = hash(ix.add(iy.add(float(1.0)).mul(float(57.0))));
  const d = hash(ix.add(float(1.0)).add(iy.add(float(1.0)).mul(float(57.0))));

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

function createFBMNoise(p, octaves) {
  let value = float(0.0);
  let amplitude = float(0.5);
  let frequency = float(1.0);
  let currentP = p;

  for (let i = 0; i < octaves; i++) {
    value = value.add(createCloudNoise(currentP.mul(frequency)).mul(amplitude));
    amplitude = amplitude.mul(float(0.5));
    frequency = frequency.mul(float(2.0));
  }

  return value;
}

// Helper to compute Mie phase for a given sun dot product
function computeMiePhase(sDot) {
  const g = float(0.76);
  const g2 = g.mul(g);
  return float(1.5).mul(
    float(1.0).sub(g2)
  ).div(
    float(2.0).add(g2)
  ).mul(
    float(1.0).add(sDot.mul(sDot))
  ).div(
    pow(float(1.0).add(g2).sub(float(2.0).mul(g).mul(sDot)), float(1.5))
  );
}

function createSkyDome() {
  // Create a large sphere for the sky
  const skyGeometry = new THREE.SphereGeometry(800, 64, 64);

  // Get world position of vertex for ray direction
  const worldPos = positionLocal.transformDirection(modelWorldMatrix);
  const rayDir = normalize(worldPos);

  // === SUN 1 calculations ===
  const sun1Dot = dot(rayDir, skyUniforms.sun1Dir);
  const sun1HeightVal = skyUniforms.sun1Dir.y;

  // === SUN 2 calculations ===
  const sun2Dot = dot(rayDir, skyUniforms.sun2Dir);
  const sun2HeightVal = skyUniforms.sun2Dir.y;

  // Use highest sun for sky color calculations
  const maxSunHeight = max(
    sun1HeightVal.mul(skyUniforms.sun1Enabled),
    sun2HeightVal.mul(skyUniforms.sun2Enabled)
  );

  // Rayleigh scattering - combine from both suns
  const rayleighPhase1 = float(0.75).mul(float(1.0).add(sun1Dot.mul(sun1Dot))).mul(skyUniforms.sun1Enabled);
  const rayleighPhase2 = float(0.75).mul(float(1.0).add(sun2Dot.mul(sun2Dot))).mul(skyUniforms.sun2Enabled);
  const rayleighPhase = rayleighPhase1.add(rayleighPhase2.mul(float(0.7))); // Second sun contributes less

  // Mie scattering for each sun
  const miePhase1 = computeMiePhase(sun1Dot);
  const miePhase2 = computeMiePhase(sun2Dot);

  // View angle calculations
  const viewHeight = rayDir.y;
  const horizonFade = smoothstep(float(-0.1), float(0.4), viewHeight);

  // Time of day factors based on highest sun
  const dayFactor = smoothstep(float(-0.1), float(0.3), maxSunHeight);
  const sunsetFactor = smoothstep(float(0.0), float(0.15), maxSunHeight).mul(
    smoothstep(float(0.4), float(0.15), maxSunHeight)
  );

  // Blend sky colors based on time of day
  const zenithColor = mix(
    mix(skyUniforms.zenithNight, skyUniforms.zenithSunset, sunsetFactor.mul(float(2.0))),
    skyUniforms.zenithDay,
    dayFactor
  );
  const horizonColor = mix(
    mix(skyUniforms.horizonNight, skyUniforms.horizonSunset, sunsetFactor.mul(float(2.0))),
    skyUniforms.horizonDay,
    dayFactor
  );

  // Blend zenith and horizon based on view angle
  const baseColor = mix(horizonColor, zenithColor, horizonFade);

  // Add Rayleigh scattering contribution
  const rayleighColor = baseColor.mul(rayleighPhase.mul(float(0.25)));

  // === SUN 1 glow and disk ===
  const sun1DayFactor = smoothstep(float(-0.1), float(0.3), sun1HeightVal);
  const sun1Glow = miePhase1.mul(skyUniforms.sun1GlowIntensity).mul(sun1DayFactor).mul(skyUniforms.sun1Enabled);
  const sun1GlowColor = skyUniforms.sun1GlowColor.mul(sun1Glow);
  const sun1Disk = smoothstep(skyUniforms.sun1Size, skyUniforms.sun1Size.add(float(0.0003)), sun1Dot);
  const sun1DiskColor = skyUniforms.sun1Color.mul(sun1Disk).mul(skyUniforms.sun1Intensity).mul(sun1DayFactor).mul(skyUniforms.sun1Enabled);

  // === SUN 2 glow and disk ===
  const sun2DayFactor = smoothstep(float(-0.1), float(0.3), sun2HeightVal);
  const sun2Glow = miePhase2.mul(skyUniforms.sun2GlowIntensity).mul(sun2DayFactor).mul(skyUniforms.sun2Enabled);
  const sun2GlowColor = skyUniforms.sun2GlowColor.mul(sun2Glow);
  const sun2Disk = smoothstep(skyUniforms.sun2Size, skyUniforms.sun2Size.add(float(0.0003)), sun2Dot);
  const sun2DiskColor = skyUniforms.sun2Color.mul(sun2Disk).mul(skyUniforms.sun2Intensity).mul(sun2DayFactor).mul(skyUniforms.sun2Enabled);

  // Combine sky components with both suns
  let skyColor = baseColor.add(rayleighColor)
    .add(sun1GlowColor).add(sun1DiskColor)
    .add(sun2GlowColor).add(sun2DiskColor);

  // === CLOUDS ===
  // Project ray onto a dome for cloud UV coordinates
  const cloudUV = vec2(
    rayDir.x.div(max(rayDir.y.add(float(0.5)), float(0.001))),
    rayDir.z.div(max(rayDir.y.add(float(0.5)), float(0.001)))
  );

  // Animate cloud position
  const animatedUV = cloudUV.mul(skyUniforms.cloudScale.mul(float(1000.0))).add(
    vec2(skyUniforms.timeOffset.mul(skyUniforms.cloudSpeed), skyUniforms.timeOffset.mul(skyUniforms.cloudSpeed).mul(float(0.3)))
  );

  // Multi-octave noise for clouds
  const noise1 = createCloudNoise(animatedUV);
  const noise2 = createCloudNoise(animatedUV.mul(float(2.0)).add(vec2(5.2, 1.3)));
  const noise3 = createCloudNoise(animatedUV.mul(float(4.0)).add(vec2(9.7, 3.1)));
  const noise4 = createCloudNoise(animatedUV.mul(float(8.0)).add(vec2(2.1, 7.8)));

  const cloudNoise = noise1.mul(float(0.5))
    .add(noise2.mul(float(0.25)))
    .add(noise3.mul(float(0.125)))
    .add(noise4.mul(float(0.0625)));

  // Shape clouds based on coverage
  const coverageThreshold = float(1.0).sub(skyUniforms.cloudCoverage);
  const cloudShape = smoothstep(coverageThreshold, coverageThreshold.add(float(0.3)), cloudNoise);

  // Only show clouds above horizon and below zenith
  const cloudHeightMask = smoothstep(float(0.05), skyUniforms.cloudHeight, viewHeight).mul(
    smoothstep(float(0.9), float(0.6), viewHeight)
  );

  // Cloud lighting - combine lighting from both suns
  const cloudLight1 = dot(rayDir, skyUniforms.sun1Dir).mul(skyUniforms.sun1Enabled);
  const cloudLight2 = dot(rayDir, skyUniforms.sun2Dir).mul(skyUniforms.sun2Enabled).mul(float(0.7));
  const cloudLighting = max(cloudLight1, cloudLight2).mul(float(0.3)).add(float(0.7));
  const litCloudColor = mix(skyUniforms.cloudShadowColor, skyUniforms.cloudColor, clamp(cloudLighting, float(0.0), float(1.0)));

  // Combine clouds with sky
  const cloudAlpha = cloudShape.mul(cloudHeightMask).mul(skyUniforms.cloudDensity).mul(skyUniforms.cloudsEnabled);
  const finalColor = mix(skyColor, litCloudColor, cloudAlpha).mul(skyUniforms.skyIntensity);

  // Create material with TSL shader
  const skyMaterial = new MeshBasicNodeMaterial();
  skyMaterial.colorNode = finalColor;
  skyMaterial.side = THREE.BackSide;
  skyMaterial.fog = false;
  skyMaterial.depthWrite = false;

  skyMesh = new THREE.Mesh(skyGeometry, skyMaterial);
  skyMesh.renderOrder = -1000;
  scene.add(skyMesh);

  console.log('TSL sky dome with clouds created');
}

// Update sky uniforms from params
function updateSkyUniforms() {
  skyUniforms.skyIntensity.value = params.skyIntensity;

  // Sun 1
  skyUniforms.sun1Dir.value.copy(sun1Direction);
  skyUniforms.sun1Enabled.value = params.sun1Enabled ? 1.0 : 0.0;
  skyUniforms.sun1Size.value = params.sun1Size;
  skyUniforms.sun1Intensity.value = params.sun1Intensity;
  skyUniforms.sun1GlowIntensity.value = params.sun1GlowIntensity;
  skyUniforms.sun1Color.value.set(params.sun1Color);
  skyUniforms.sun1GlowColor.value.set(params.sun1GlowColor);

  // Sun 2
  skyUniforms.sun2Dir.value.copy(sun2Direction);
  skyUniforms.sun2Enabled.value = params.sun2Enabled ? 1.0 : 0.0;
  skyUniforms.sun2Size.value = params.sun2Size;
  skyUniforms.sun2Intensity.value = params.sun2Intensity;
  skyUniforms.sun2GlowIntensity.value = params.sun2GlowIntensity;
  skyUniforms.sun2Color.value.set(params.sun2Color);
  skyUniforms.sun2GlowColor.value.set(params.sun2GlowColor);

  // Sky colors
  skyUniforms.zenithDay.value.set(params.skyZenithDay);
  skyUniforms.horizonDay.value.set(params.skyHorizonDay);
  skyUniforms.zenithSunset.value.set(params.skyZenithSunset);
  skyUniforms.horizonSunset.value.set(params.skyHorizonSunset);
  skyUniforms.zenithNight.value.set(params.skyZenithNight);
  skyUniforms.horizonNight.value.set(params.skyHorizonNight);

  // Clouds
  skyUniforms.cloudsEnabled.value = params.cloudsEnabled ? 1.0 : 0.0;
  skyUniforms.cloudCoverage.value = params.cloudCoverage;
  skyUniforms.cloudDensity.value = params.cloudDensity;
  skyUniforms.cloudSpeed.value = params.cloudSpeed;
  skyUniforms.cloudScale.value = params.cloudScale;
  skyUniforms.cloudHeight.value = params.cloudHeight;
  skyUniforms.cloudColor.value.set(params.cloudColor);
  skyUniforms.cloudShadowColor.value.set(params.cloudShadowColor);
}

// -- GRASS TILE SYSTEM --
const TILE_SIZE = 50; 
const TILES_PER_SIDE = 15; 
const TILE_COUNT = TILES_PER_SIDE * TILES_PER_SIDE;
const INSTANCES_PER_TILE = 45000; 

// Geometry reuse - Lush dimensions
const bladeWidth = 0.2;
const segments = 4;
const geometry = new THREE.BufferGeometry();
const positions = [];
const uvs = [];
const indices = [];

for (let p = 0; p < 3; p++) {
  const angle = (p / 3) * Math.PI;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  
  const baseIdx = positions.length / 3;
  
  for (let i = 0; i <= segments; i++) {
    const v = i / segments;
    const xOff = bladeWidth * c * (1 - v * 0.45); 
    const zOff = bladeWidth * s * (1 - v * 0.45);
    const y = v; 

    positions.push(-xOff, y, -zOff);
    positions.push(xOff, y, zOff);
    
    uvs.push(0, v, 1, v);
  }

  for (let i = 0; i < segments; i++) {
    const row = baseIdx + i * 2;
    indices.push(row, row + 1, row + 2);
    indices.push(row + 2, row + 1, row + 3);
  }
}

geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
geometry.setIndex(indices);
geometry.computeVertexNormals();

// Attributes for variance (shared across all tiles)
const aRotation = new THREE.InstancedBufferAttribute(new Float32Array(INSTANCES_PER_TILE), 1);
const aPhase = new THREE.InstancedBufferAttribute(new Float32Array(INSTANCES_PER_TILE), 1);
for(let i=0; i<INSTANCES_PER_TILE; i++) {
  aRotation.setX(i, Math.random() * Math.PI * 2);
  aPhase.setX(i, Math.random());
}
geometry.setAttribute('aRotation', aRotation);
geometry.setAttribute('aPhase', aPhase);
// NOTE: aInstancePos is created per-tile in the tile loop below

// -- TSL SHADER --
const uWindSpeed = uniform(params.windSpeed);
const uWindScale = uniform(params.windScale);
const uWindStrength = uniform(params.windStrength);
const uNoiseThreshold = uniform(params.noiseThreshold);
const uInteractRadius = uniform(params.interactRadius);
const uInteractStrength = uniform(params.interactStrength);
const uBladeHeight = uniform(params.bladeHeight);

const uBaseColor = uniform(color(params.baseColor));
const uMidColor = uniform(color(params.midColor));
const uTipColor = uniform(color(params.tipColor));

// Wind angle (in radians)
const uWindAngle = uniform(params.windAngle * Math.PI / 180);
const uCloudShadow = uniform(params.cloudShadow);

// Player interaction
const uPlayerPos = uniform(new THREE.Vector3(0, -5000, 0));
const uPlayerGrounded = uniform(1.0); // 1 = on ground, 0 = jumping

// Trail positions (last 8 positions for persistent trail)
const TRAIL_LENGTH = 8;
const uTrail0 = uniform(new THREE.Vector3(0, -5000, 0));
const uTrail1 = uniform(new THREE.Vector3(0, -5000, 0));
const uTrail2 = uniform(new THREE.Vector3(0, -5000, 0));
const uTrail3 = uniform(new THREE.Vector3(0, -5000, 0));
const uTrail4 = uniform(new THREE.Vector3(0, -5000, 0));
const uTrail5 = uniform(new THREE.Vector3(0, -5000, 0));
const uTrail6 = uniform(new THREE.Vector3(0, -5000, 0));
const uTrail7 = uniform(new THREE.Vector3(0, -5000, 0));

// Debug mode
const uDebugNoise = uniform(0.0);

// -- NOISE FUNCTION (2D Value Noise) --
// Simple hash: position -> pseudo-random 0-1
const hash2D = (px, py) => {
  const d = px.mul(127.1).add(py.mul(311.7));
  return fract(sin(d).mul(43758.5453));
};

// 2D Value Noise with smooth interpolation
const noise2D = (px, py) => {
  // Integer and fractional parts
  const ix = floor(px);
  const iy = floor(py);
  const fx = fract(px);
  const fy = fract(py);

  // Smooth interpolation curve
  const ux = fx.mul(fx).mul(float(3.0).sub(fx.mul(2.0)));
  const uy = fy.mul(fy).mul(float(3.0).sub(fy.mul(2.0)));

  // Hash at 4 corners
  const a = hash2D(ix, iy);
  const b = hash2D(ix.add(1.0), iy);
  const c = hash2D(ix, iy.add(1.0));
  const d = hash2D(ix.add(1.0), iy.add(1.0));

  // Bilinear interpolation
  const ab = mix(a, b, ux);
  const cd = mix(c, d, ux);
  return mix(ab, cd, uy);
};

// FBM - multiple octaves for organic shapes
const fbm = (px, py) => {
  const n1 = noise2D(px, py);
  const n2 = noise2D(px.mul(2.0), py.mul(2.0)).mul(0.5);
  const n3 = noise2D(px.mul(4.0), py.mul(4.0)).mul(0.25);
  return n1.add(n2).add(n3).div(1.75);
};

const uvNode = uv();
const t = time;

const grassMatNode = hasWebGPU ? (() => {
  const m = new MeshStandardNodeMaterial({ side: THREE.DoubleSide });

  const rotAngle = attribute('aRotation', 'float');
  const phase = attribute('aPhase', 'float');
  
  const cY = cos(rotAngle);
  const sY = sin(rotAngle);
  const rotatedX = positionLocal.x.mul(cY).sub(positionLocal.z.mul(sY));
  const rotatedZ = positionLocal.x.mul(sY).add(positionLocal.z.mul(cY));
  const basePos = vec3(rotatedX, positionLocal.y, rotatedZ);

  const heightFactor = uvNode.y;
  // Get instance's actual world position (stored per-instance, not from mesh matrix)
  const instancePos = attribute('aInstancePos', 'vec2');
  const worldPosX = instancePos.x;
  const worldPosZ = instancePos.y;

  // -- WIND DIRECTION (from angle control) --
  const windDir = vec3(cos(uWindAngle), float(0.0), sin(uWindAngle));

  // -- WIND GUST PATCHES (proper noise-based) --
  // Rotate noise to match wind direction for organic cloud shapes
  const windCos = cos(uWindAngle);
  const windSin = sin(uWindAngle);
  const rawNX = worldPosX.mul(uWindScale);
  const rawNZ = worldPosZ.mul(uWindScale).mul(1.5); // Stretch perpendicular to wind
  const noiseRotX = rawNX.mul(windCos).sub(rawNZ.mul(windSin));
  const noiseRotZ = rawNX.mul(windSin).add(rawNZ.mul(windCos));

  // Scroll in wind direction
  const scrollOffset = t.mul(uWindSpeed);
  const noiseX = noiseRotX.add(scrollOffset);
  const noiseZ = noiseRotZ.add(scrollOffset.mul(0.3));

  // Get organic noise value (0-1 range)
  const noiseValue = fbm(noiseX, noiseZ);

  // Threshold creates patches: areas above threshold = wind, below = calm
  const gustMask = smoothstep(uNoiseThreshold, uNoiseThreshold.add(0.2), noiseValue);

  // -- BASE BEND + SWAY --
  const baseBend = float(0.15);
  const swayTime = t.mul(1.5).add(phase.mul(6.28));
  const sway = sin(swayTime).mul(0.06);

  // Turbulence: global erratic movement based on overall wind strength
  const turbulenceTime = t.mul(25.0).add(phase.mul(100.0)); // Fast, per-blade variation
  const turb1 = sin(turbulenceTime).mul(0.12);
  const turb2 = sin(turbulenceTime.mul(1.7).add(2.3)).mul(0.08);
  const turb3 = cos(turbulenceTime.mul(0.8).add(phase.mul(50.0))).mul(0.1);
  const turbulenceAmount = turb1.add(turb2).add(turb3);
  // Turbulence scales with global wind strength (not localized to gusts)
  const turbulence = turbulenceAmount.mul(uWindStrength).mul(0.3);

  const windBend = baseBend.add(sway).add(gustMask.mul(uWindStrength)).add(turbulence);

  // -- PLAYER TRAIL INTERACTION --
  // Helper to calculate push from a single position with radius falloff
  const calcPush = (trailPos, radiusMult, strengthMult) => {
    const dx = worldPosX.sub(trailPos.x);
    const dz = worldPosZ.sub(trailPos.z);
    const dist = length(vec2(dx, dz));
    const radius = uInteractRadius.mul(radiusMult);
    const push = smoothstep(radius, float(0.0), dist);
    return push.mul(strengthMult);
  };

  // Check all trail positions (newer = larger radius + stronger, older = smaller + weaker)
  const push0 = calcPush(uTrail0, float(1.0), float(1.0));   // Current: full radius, full strength
  const push1 = calcPush(uTrail1, float(0.9), float(0.85));
  const push2 = calcPush(uTrail2, float(0.8), float(0.7));
  const push3 = calcPush(uTrail3, float(0.7), float(0.55));
  const push4 = calcPush(uTrail4, float(0.6), float(0.4));
  const push5 = calcPush(uTrail5, float(0.5), float(0.3));
  const push6 = calcPush(uTrail6, float(0.4), float(0.2));
  const push7 = calcPush(uTrail7, float(0.3), float(0.1));   // Oldest: small radius, weak

  // Combine all trail influences
  const totalPush = max(max(max(push0, push1), max(push2, push3)),
                        max(max(push4, push5), max(push6, push7)));

  // Only apply when grounded
  const pushAmount = totalPush.mul(uPlayerGrounded);

  // Direction: bend away from current player position
  const toGrassX = worldPosX.sub(uPlayerPos.x);
  const toGrassZ = worldPosZ.sub(uPlayerPos.z);
  const playerDist = length(vec2(toGrassX, toGrassZ));
  const pushDirX = toGrassX.div(max(playerDist, float(0.001)));
  const pushDirZ = toGrassZ.div(max(playerDist, float(0.001)));
  const pushDir = vec3(pushDirX, float(0.0), pushDirZ);

  // -- COMBINE FORCES --
  const windForce = windDir.mul(windBend);
  const pushForce = pushDir.mul(pushAmount.mul(uInteractStrength));

  // Total displacement direction
  const totalForce = windForce.add(pushForce);
  const totalStrength = length(totalForce);
  const bendDir = totalForce.div(max(totalStrength, float(0.001)));

  // Bending angle based on height (tips bend more)
  const bendAngle = heightFactor.pow(1.5).mul(totalStrength).mul(1.2);

  const bendX = bendDir.x.mul(sin(bendAngle)).mul(heightFactor);
  const bendZ = bendDir.z.mul(sin(bendAngle)).mul(heightFactor);
  const bendY = cos(bendAngle).sub(1.0).mul(heightFactor); 
  
  const taper = mix(1.0, 0.1, heightFactor.pow(1.6));
  const finalPos = vec3(basePos.x.mul(taper), basePos.y, basePos.z.mul(taper))
                    .mul(uBladeHeight)
                    .add(vec3(bendX, bendY, bendZ).mul(uBladeHeight));

  m.positionNode = finalPos;

  // Color Mix
  const shimmer = sin(t.mul(3.0).add(worldPosX.mul(0.2))).mul(0.3).add(0.7);
  const baseGrassColor = mix(uBaseColor, mix(uMidColor, uTipColor, heightFactor), heightFactor.pow(0.5)).mul(shimmer);

  // Cloud shadow: darken grass where wind gusts are active (like clouds passing)
  const shadowDarken = float(1.0).sub(gustMask.mul(uCloudShadow));
  const normalColor = baseGrassColor.mul(shadowDarken);

  // Debug: show noise as color (red = high noise/windy, blue = low noise/calm)
  const debugColor = vec3(gustMask, float(0.2), float(1.0).sub(gustMask));

  // Switch between normal and debug based on uDebugNoise
  m.colorNode = mix(normalColor, debugColor, uDebugNoise);
  
  m.roughness = 0.8;
  m.metalness = 0.0;
  
  return m;
})() : new THREE.MeshStandardMaterial({ color: 0x4d8f45 });

// Trail history for persistent grass bending
const trailHistory = [];
for (let i = 0; i < TRAIL_LENGTH; i++) {
  trailHistory.push(new THREE.Vector3(0, -5000, 0));
}
let lastTrailPos = new THREE.Vector3(0, -5000, 0);
const TRAIL_SPACING = 0.5; // Distance between trail points

// Update player position and trail for grass interaction
function updatePlayerInteraction(dt) {
  uPlayerPos.value.copy(player.pos);

  // Update grounded state
  uPlayerGrounded.value = player.grounded ? 1.0 : 0.0;

  // Add to trail based on distance traveled (smoother than time-based)
  if (player.grounded) {
    const distFromLast = player.pos.distanceTo(lastTrailPos);
    if (distFromLast > TRAIL_SPACING) {
      // Shift trail history
      for (let i = trailHistory.length - 1; i > 0; i--) {
        trailHistory[i].copy(trailHistory[i - 1]);
      }
      trailHistory[0].copy(player.pos);
      lastTrailPos.copy(player.pos);
    }
  }

  // Update trail uniforms
  uTrail0.value.copy(trailHistory[0]);
  uTrail1.value.copy(trailHistory[1]);
  uTrail2.value.copy(trailHistory[2]);
  uTrail3.value.copy(trailHistory[3]);
  uTrail4.value.copy(trailHistory[4]);
  uTrail5.value.copy(trailHistory[5]);
  uTrail6.value.copy(trailHistory[6]);
  uTrail7.value.copy(trailHistory[7]);
}

// GUI Updates
gui.add(params, 'windAngle', 0, 360).name('Wind Direction').onChange(v => uWindAngle.value = v * Math.PI / 180);
gui.add(params, 'windSpeed', 0.0, 3.0).name('Scroll Speed').onChange(v => uWindSpeed.value = v);
gui.add(params, 'windScale', 0.01, 0.5).name('Patch Size (↑=smaller)').onChange(v => uWindScale.value = v);
gui.add(params, 'noiseThreshold', 0.0, 0.8).name('Patch Density').onChange(v => uNoiseThreshold.value = v);
gui.add(params, 'windStrength', 0.0, 5.0).name('Wind Strength').onChange(v => uWindStrength.value = v);
gui.add(params, 'cloudShadow', 0.0, 0.6).name('Cloud Shadow').onChange(v => uCloudShadow.value = v);
gui.add(params, 'interactRadius', 0.0, 10.0).onChange(v => uInteractRadius.value = v);
gui.add(params, 'interactStrength', 0.0, 5.0).onChange(v => uInteractStrength.value = v);
gui.addColor(params, 'baseColor').onChange(v => uBaseColor.value.set(v));
gui.addColor(params, 'midColor').onChange(v => uMidColor.value.set(v));
gui.addColor(params, 'tipColor').onChange(v => uTipColor.value.set(v));
gui.addColor(params, 'fogColor').onChange(v => {
  scene.fog.color.set(v);
  renderer.setClearColor(v, 1);
});
gui.addColor(params, 'floorColor').onChange(v => terrainMat.color.set(v));
gui.add(params, 'bladeHeight', 0.1, 3.0).onChange(v => uBladeHeight.value = v);
gui.add(params, 'debugNoise').name('DEBUG: Show Noise').onChange(v => uDebugNoise.value = v ? 1.0 : 0.0);
gui.add(params, 'dpr', 0.25, 2.0).name('DPR (Quality)').step(0.25).onChange(v => {
  renderer.setPixelRatio(v);
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Terrain Controls
const terrainFolder = gui.addFolder('Terrain');
terrainFolder.add(params, 'terrainHillHeight', 10, 100).name('Hill Height').onChange(regenerateTerrain);
terrainFolder.add(params, 'terrainHillScale', 0.001, 0.01).step(0.0005).name('Hill Scale').onChange(regenerateTerrain);
terrainFolder.add(params, 'terrainRidgeHeight', 5, 60).name('Ridge Height').onChange(regenerateTerrain);
terrainFolder.add(params, 'terrainRidgeScale', 0.002, 0.02).step(0.001).name('Ridge Scale').onChange(regenerateTerrain);
terrainFolder.add(params, 'terrainDetailHeight', 0, 10).name('Detail Height').onChange(regenerateTerrain);
terrainFolder.add(params, 'terrainDetailScale', 0.005, 0.05).step(0.005).name('Detail Scale').onChange(regenerateTerrain);
terrainFolder.add(params, 'terrainValleyDepth', 0, 40).name('Valley Depth');
terrainFolder.add(params, 'terrainPlateau', 0, 1).name('Plateau');

// Full world regeneration - syncs terrain mesh, grass, and player
function regenerateWorld() {
  console.log('Regenerating world...');

  // 1. Regenerate terrain mesh
  regenerateTerrain();

  // 2. Clear all tile loading jobs
  tileLoadQueue.length = 0;

  // 3. Reset all grass tiles to force reload
  for (const t of tiles) {
    t.x = -99999;
    t.z = -99999;
    // Hide instances far below
    for (let j = 0; j < INSTANCES_PER_TILE; j++) {
      dummy.position.set(0, -5000, 0);
      dummy.updateMatrix();
      t.mesh.setMatrixAt(j, dummy.matrix);
      t.posAttr.setXY(j, 0, -5000);
    }
    t.mesh.instanceMatrix.needsUpdate = true;
    t.posAttr.needsUpdate = true;
  }

  // 4. Reposition player to current terrain height
  const groundY = terrainHeight(player.pos.x, player.pos.z);
  player.pos.y = groundY + player.height * 0.5 + player.radius + 2; // Slight lift to avoid clipping
  player.vel.set(0, 0, 0);
  player.grounded = false;

  console.log('World regenerated!');
}

terrainFolder.add({ regenerate: regenerateWorld }, 'regenerate').name('⟳ Regenerate World');
terrainFolder.open();

// LOD Controls
const lodFolder = gui.addFolder('LOD Settings');
lodFolder.add(params, 'lodDist1', 50, 300).name('Med LOD Distance');
lodFolder.add(params, 'lodDist2', 100, 500).name('Low LOD Distance');
lodFolder.add(params, 'lodCount0', 5000, 45000).step(1000).name('Close Instances');
lodFolder.add(params, 'lodCount1', 2000, 20000).step(1000).name('Med Instances');
lodFolder.add(params, 'lodCount2', 500, 10000).step(500).name('Far Instances');

// Sky Controls
const skyFolder = gui.addFolder('Sky');
skyFolder.add(params, 'skyEnabled').name('Enable Sky');
skyFolder.add(params, 'skyIntensity', 0.2, 2).name('Sky Brightness');
skyFolder.open();

// Sun 1 Controls
const sun1Folder = gui.addFolder('Sun 1 (Primary)');
sun1Folder.add(params, 'sun1Enabled').name('Enable');
sun1Folder.add(params, 'sun1Azimuth', 0, 360).name('Azimuth').onChange(updateSunDirection);
sun1Folder.add(params, 'sun1Elevation', -10, 90).name('Elevation').onChange(updateSunDirection);
sun1Folder.add(params, 'sun1Intensity', 0.5, 5).name('Brightness');
sun1Folder.add(params, 'sun1Size', 0.998, 0.9999).step(0.0001).name('Size');
sun1Folder.add(params, 'sun1GlowIntensity', 0, 0.5).name('Glow');
sun1Folder.addColor(params, 'sun1Color').name('Sun Color');
sun1Folder.addColor(params, 'sun1GlowColor').name('Glow Color');
sun1Folder.open();

// Sun 2 Controls
const sun2Folder = gui.addFolder('Sun 2 (Secondary)');
sun2Folder.add(params, 'sun2Enabled').name('Enable');
sun2Folder.add(params, 'sun2Azimuth', 0, 360).name('Azimuth').onChange(updateSunDirection);
sun2Folder.add(params, 'sun2Elevation', -10, 90).name('Elevation').onChange(updateSunDirection);
sun2Folder.add(params, 'sun2Intensity', 0.5, 5).name('Brightness');
sun2Folder.add(params, 'sun2Size', 0.998, 0.9999).step(0.0001).name('Size');
sun2Folder.add(params, 'sun2GlowIntensity', 0, 0.5).name('Glow');
sun2Folder.addColor(params, 'sun2Color').name('Sun Color');
sun2Folder.addColor(params, 'sun2GlowColor').name('Glow Color');

// Sky Colors
const skyColorsFolder = gui.addFolder('Sky Colors');
skyColorsFolder.addColor(params, 'skyZenithDay').name('Day Zenith');
skyColorsFolder.addColor(params, 'skyHorizonDay').name('Day Horizon');
skyColorsFolder.addColor(params, 'skyZenithSunset').name('Sunset Zenith');
skyColorsFolder.addColor(params, 'skyHorizonSunset').name('Sunset Horizon');
skyColorsFolder.addColor(params, 'skyZenithNight').name('Night Zenith');
skyColorsFolder.addColor(params, 'skyHorizonNight').name('Night Horizon');

// Cloud Controls
const cloudFolder = gui.addFolder('Clouds');
cloudFolder.add(params, 'cloudsEnabled').name('Enable Clouds');
cloudFolder.add(params, 'cloudCoverage', 0, 1).name('Coverage');
cloudFolder.add(params, 'cloudDensity', 0, 1).name('Density');
cloudFolder.add(params, 'cloudSpeed', 0, 0.1).name('Speed');
cloudFolder.add(params, 'cloudScale', 0.0002, 0.002).step(0.0001).name('Scale');
cloudFolder.add(params, 'cloudHeight', 0.1, 0.8).name('Height');
cloudFolder.addColor(params, 'cloudColor').name('Cloud Color');
cloudFolder.addColor(params, 'cloudShadowColor').name('Shadow Color');

// Player debug state (for GUI display)
const playerDebug = {
  state: 'Idle',
  speed: 0,
  slideSpeed: 0,
  grounded: true,
  slopeAngle: 0,
  velocityX: 0,
  velocityY: 0,
  velocityZ: 0
};

const playerFolder = gui.addFolder('Player Debug');
playerFolder.add(playerDebug, 'state').name('State').listen();
playerFolder.add(playerDebug, 'speed', 0, 40).name('Speed').listen();
playerFolder.add(playerDebug, 'grounded').name('Grounded').listen();
playerFolder.add(playerDebug, 'slopeAngle', -45, 45).name('Slope Angle').listen();
playerFolder.add(playerDebug, 'velocityX', -40, 40).name('Vel X').listen();
playerFolder.add(playerDebug, 'velocityY', -40, 40).name('Vel Y').listen();
playerFolder.add(playerDebug, 'velocityZ', -40, 40).name('Vel Z').listen();

const tiles = [];
const tileGroup = new THREE.Group();
scene.add(tileGroup);
const dummy = new THREE.Object3D();

// Incremental tile loading system - spreads work across frames to prevent hitching
const tileLoadQueue = [];
const INSTANCES_PER_FRAME = 3000; // How many grass instances to process per frame

for (let i = 0; i < TILE_COUNT; i++) {
  // Clone geometry so each tile has its own aInstancePos buffer
  const tileGeom = geometry.clone();
  // Create this tile's instance position attribute
  const tilePosAttr = new THREE.InstancedBufferAttribute(new Float32Array(INSTANCES_PER_TILE * 2), 2);
  tileGeom.setAttribute('aInstancePos', tilePosAttr);

  const mesh = new THREE.InstancedMesh(tileGeom, grassMatNode, INSTANCES_PER_TILE);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false; // Disabled - LOD system handles optimization instead
  for(let j=0; j<INSTANCES_PER_TILE; j++) {
    dummy.position.set(0, -5000, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(j, dummy.matrix);
    tilePosAttr.setXY(j, 0, -5000); // Initialize position attribute
  }
  mesh.instanceMatrix.needsUpdate = true;
  // Bounding sphere large enough for tile + terrain height variation + grass height
  tileGeom.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), TILE_SIZE * 2);
  tiles.push({ mesh, x: -99999, z: -99999, posAttr: tilePosAttr });
  tileGroup.add(mesh);
}

const player = {
  radius: 0.45,
  height: 1.4,
  pos: new THREE.Vector3(0, 25, 0),
  vel: new THREE.Vector3(),
  grounded: false,
  energy: 100,
  heading: 0
};

const playerGroup = new THREE.Group();
const body = new THREE.Mesh(
  new THREE.CapsuleGeometry(player.radius, player.height, 4, 12),
  new THREE.MeshStandardMaterial({ color: 0xd8b27f, roughness: 0.6 })
);
body.castShadow = true;
playerGroup.add(body);
scene.add(playerGroup);

let mixer;
const actions = {};
let activeAction;

const loader = new GLTFLoader();
loader.load('/models/Soldier.glb', (gltf) => {
  const model = gltf.scene;
  model.scale.set(1.2, 1.2, 1.2);
  model.position.y = -player.height / 2 - player.radius;
  model.traverse(c => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  playerGroup.add(model);
  body.visible = false;
  mixer = new THREE.AnimationMixer(model);
  const animations = gltf.animations;
  if (animations && animations.length) {
    animations.forEach(clip => {
      actions[clip.name] = mixer.clipAction(clip);
    });
    if (actions['Idle']) {
      activeAction = actions['Idle'];
      activeAction.play();
    }
  }
});

const keys = { w: false, a: false, s: false, d: false, space: false, shift: false };
window.addEventListener('keydown', (e) => {
  switch (e.key.toLowerCase()) {
    case 'w': keys.w = true; break;
    case 'a': keys.a = true; break;
    case 's': keys.s = true; break;
    case 'd': keys.d = true; break;
    case ' ': keys.space = true; break;
    case 'shift': keys.shift = true; break;
  }
});
window.addEventListener('keyup', (e) => {
  switch (e.key.toLowerCase()) {
    case 'w': keys.w = false; break;
    case 'a': keys.a = false; break;
    case 's': keys.s = false; break;
    case 'd': keys.d = false; break;
    case ' ': keys.space = false; break;
    case 'shift': keys.shift = false; break;
  }
});

// Journey-style movement constants
const WALK_SPEED = 6;           // Slower, contemplative walk
const RUN_SPEED = 14;           // Faster run when holding shift
const SLIDE_SPEED_MAX = 35;     // Max speed when sliding - FAST and fun
const JUMP_FORCE = 10;          // Regular jump
const FLOATY_JUMP_FORCE = 8;    // Initial force for floaty jump
const FLOATY_GRAVITY = 8;       // Reduced gravity during floaty jump
const NORMAL_GRAVITY = 28;      // Normal gravity
const SLIDE_THRESHOLD = 0.15;   // Lower threshold - easier to start sliding
const SLIDE_ACCEL = 18;         // Gradual downhill acceleration (was 35 - too instant)
const SLIDE_UPHILL_DECEL = 25;  // Stronger uphill decel (was 12 - too weak)
const SLIDE_BRAKE_DECEL = 30;   // Deceleration when pressing back during slide
const GROUND_FRICTION = 0.88;   // Friction when stopping without input
const SLIDE_MIN_SPEED = 6;      // Lower threshold for smoother transition to walk

const clock = new THREE.Clock();

// Player state tracking
let isSliding = false;
let isFloatyJump = false;
let wasRunning = false;
let slideSpeed = 0;  // Track slide momentum separately for smooth feel

// Calculate terrain slope at position (smoothed)
// Returns a vector pointing DOWNHILL (direction gravity would pull)
function getTerrainSlope(x, z) {
  // Use larger sample distance for smoother slope detection
  const sampleDist = 2.0;
  const hForward = terrainHeight(x, z + sampleDist);
  const hBack = terrainHeight(x, z - sampleDist);
  const hRight = terrainHeight(x + sampleDist, z);
  const hLeft = terrainHeight(x - sampleDist, z);

  // Gradient points uphill, so negate to get downhill direction
  const gradX = (hLeft - hRight) / (sampleDist * 2);
  const gradZ = (hBack - hForward) / (sampleDist * 2);

  return new THREE.Vector3(gradX, 0, gradZ);
}

function updatePlayer(dt) {
  const groundY = terrainHeight(player.pos.x, player.pos.z);
  const footY = player.pos.y - (player.height * 0.5 + player.radius);
  const wasGrounded = player.grounded;
  player.grounded = footY <= groundY + 0.1 && player.vel.y <= 0;

  // Get terrain slope
  const slope = getTerrainSlope(player.pos.x, player.pos.z);
  const slopeSteepness = slope.length();
  const slopeDir = slope.clone().normalize();

  // Check if we're moving downhill
  const horizontalVel = new THREE.Vector3(player.vel.x, 0, player.vel.z);
  const movingDownhill = horizontalVel.dot(slope) > 0;

  // Ground handling
  if (player.grounded) {
    player.pos.y = groundY + player.height * 0.5 + player.radius;

    // Landing from air
    if (!wasGrounded) {
      isFloatyJump = false;
      // If landing with good speed while holding shift, continue into slide!
      // This makes the flow seamless: run -> jump -> land -> slide
      if (keys.shift && horizontalVel.length() > SLIDE_MIN_SPEED) {
        isSliding = true;
        slideSpeed = horizontalVel.length();
      }
    }

    // Get player input first (needed for both sliding and walking)
    const camF = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    camF.y = 0; camF.normalize();
    const camR = new THREE.Vector3().crossVectors(camF, new THREE.Vector3(0, 1, 0));
    const input = new THREE.Vector3();
    if (keys.w) input.add(camF); if (keys.s) input.sub(camF);
    if (keys.d) input.add(camR); if (keys.a) input.sub(camR);
    const hasInput = input.lengthSq() > 0;
    if (hasInput) input.normalize();

    // Determine if we should START sliding (running + downhill + some slope)
    const currentSpeed = horizontalVel.length();
    const canStartSlide = keys.shift && movingDownhill && slopeSteepness > SLIDE_THRESHOLD && currentSpeed > 5;

    // Continue sliding if we have momentum (fluid - don't require shift to maintain)
    const continueSlide = isSliding && currentSpeed > SLIDE_MIN_SPEED;

    // Check if pressing back (S key or moving against velocity)
    const velDir = currentSpeed > 0.1 ? horizontalVel.clone().normalize() : new THREE.Vector3();
    const pressingBack = hasInput && velDir.dot(input) < -0.5;

    if (canStartSlide || continueSlide) {
      // SLIDING - physically natural, fluid, believable
      isSliding = true;

      // BRAKING - pressing back gradually slows you down (not hard stop!)
      if (pressingBack) {
        const brakeAmount = SLIDE_BRAKE_DECEL * dt;
        const newSpeed = Math.max(currentSpeed - brakeAmount, 0);
        if (currentSpeed > 0.1) {
          const scale = newSpeed / currentSpeed;
          player.vel.x *= scale;
          player.vel.z *= scale;
        }
      } else if (movingDownhill && slopeSteepness > 0.05) {
        // Going DOWNHILL - gradual acceleration (not instant speed boost)
        // Scale acceleration by how aligned we are with the slope
        const alignmentBonus = Math.max(0, velDir.dot(slopeDir));
        const accel = SLIDE_ACCEL * (0.5 + alignmentBonus * 0.5); // 50-100% based on alignment
        player.vel.x += slope.x * accel * dt;
        player.vel.z += slope.z * accel * dt;
      } else if (!movingDownhill && slopeSteepness > 0.05) {
        // Going UPHILL - stronger deceleration (physically believable)
        // Steeper = much more deceleration
        const uphillDrag = SLIDE_UPHILL_DECEL * (1 + slopeSteepness * 5) * dt;
        const newSpeed = Math.max(currentSpeed - uphillDrag, 0);
        if (currentSpeed > 0.1) {
          const scale = newSpeed / currentSpeed;
          player.vel.x *= scale;
          player.vel.z *= scale;
        }
      } else {
        // FLAT ground - gentle friction
        const flatFriction = 0.985;
        player.vel.x *= flatFriction;
        player.vel.z *= flatFriction;
      }

      // Cap slide speed
      const speedNow = new THREE.Vector3(player.vel.x, 0, player.vel.z).length();
      if (speedNow > SLIDE_SPEED_MAX) {
        const scale = SLIDE_SPEED_MAX / speedNow;
        player.vel.x *= scale;
        player.vel.z *= scale;
      }

      // STEERING - responsive control (but not when braking)
      if (hasInput && !pressingBack) {
        const steerStrength = 25 * dt;
        player.vel.x += input.x * steerStrength;
        player.vel.z += input.z * steerStrength;

        // Carving turn drag
        const steerAgainst = -velDir.dot(input);
        if (steerAgainst > 0.3) {
          player.vel.x *= 0.97;
          player.vel.z *= 0.97;
        }
      }

      // Smooth transition out of slide when slow
      const finalSpeed = new THREE.Vector3(player.vel.x, 0, player.vel.z).length();
      if (finalSpeed < SLIDE_MIN_SPEED) {
        isSliding = false;
        slideSpeed = 0;
        // Don't zero velocity - let it carry into walk for smooth transition
      } else {
        slideSpeed = finalSpeed;
      }
    } else {
      // NORMAL MOVEMENT
      isSliding = false;

      if (hasInput) {
        const speed = keys.shift ? RUN_SPEED : WALK_SPEED;
        const targetVel = input.clone().multiplyScalar(speed);
        const lerpFactor = keys.shift ? 0.15 : 0.10; // Slightly faster response
        player.vel.x = THREE.MathUtils.lerp(player.vel.x, targetVel.x, lerpFactor);
        player.vel.z = THREE.MathUtils.lerp(player.vel.z, targetVel.z, lerpFactor);
        wasRunning = keys.shift;
      } else {
        // Apply friction when no input
        player.vel.x *= GROUND_FRICTION;
        player.vel.z *= GROUND_FRICTION;
        if (Math.abs(player.vel.x) < 0.05) player.vel.x = 0;
        if (Math.abs(player.vel.z) < 0.05) player.vel.z = 0;
      }
    }

    // JUMPING - can always jump out of any state with momentum preserved
    if (keys.space) {
      if (isSliding) {
        // Jump out of slide - BIG floaty jump with all your momentum!
        // This is the payoff for building up slide speed
        isFloatyJump = true;
        player.vel.y = FLOATY_JUMP_FORCE + 2; // Extra boost from slide
        // Horizontal momentum is already in player.vel - keep it all!
        isSliding = false;
        slideSpeed = 0;
      } else if (wasRunning || keys.shift) {
        // Floaty jump when running
        isFloatyJump = true;
        player.vel.y = FLOATY_JUMP_FORCE;
        // Preserve horizontal momentum
      } else {
        // Regular jump when walking
        isFloatyJump = false;
        player.vel.y = JUMP_FORCE;
      }
      player.grounded = false;
    }

    // Reset Y velocity when grounded (but not if we're about to jump)
    if (!keys.space) {
      player.vel.y = 0;
    }
  } else {
    // AIRBORNE
    const gravity = isFloatyJump ? FLOATY_GRAVITY : NORMAL_GRAVITY;
    player.vel.y -= gravity * dt;

    // Allow some air control
    const camF = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    camF.y = 0; camF.normalize();
    const camR = new THREE.Vector3().crossVectors(camF, new THREE.Vector3(0, 1, 0));
    const input = new THREE.Vector3();
    if (keys.w) input.add(camF); if (keys.s) input.sub(camF);
    if (keys.d) input.add(camR); if (keys.a) input.sub(camR);

    if (input.lengthSq() > 0) {
      input.normalize();
      // Light air control
      player.vel.x += input.x * 8 * dt;
      player.vel.z += input.z * 8 * dt;
    }

    // End floaty jump early if releasing space or starting to fall fast
    if (isFloatyJump && (!keys.space || player.vel.y < -5)) {
      isFloatyJump = false;
    }
  }

  // Apply velocity
  player.pos.addScaledVector(player.vel, dt);

  // Update heading based on movement
  const moveH = new THREE.Vector3(player.vel.x, 0, player.vel.z);
  if (moveH.lengthSq() > 0.5) {
    const targetH = Math.atan2(moveH.x, moveH.z);
    let diff = targetH - player.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const turnSpeed = isSliding ? 0.05 : 0.15; // Slower turning when sliding
    player.heading += diff * turnSpeed;
  }

  playerGroup.position.copy(player.pos);
  playerGroup.rotation.y = player.heading + Math.PI;

  // Animation handling
  if (mixer) {
    mixer.update(dt);
    let anim = 'Idle';
    const speed = moveH.length();

    if (isSliding && speed > 2) {
      anim = 'Run'; // Use run animation for sliding (could be replaced with slide anim)
    } else if (speed > 1) {
      anim = (speed > WALK_SPEED + 2) ? 'Run' : 'Walk';
    }

    if (!player.grounded) {
      // Could add jump animation here if available
    }

    if (actions[anim] && actions[anim] !== activeAction) {
      activeAction.fadeOut(0.2);
      actions[anim].reset().fadeIn(0.2).play();
      activeAction = actions[anim];
    }
  }

  // Update debug state for GUI
  // Note: 'slope' already defined earlier in this function
  const slopeAngleDeg = Math.atan(slope.length()) * (180 / Math.PI);

  playerDebug.speed = Math.round(moveH.length() * 10) / 10;
  playerDebug.grounded = player.grounded;
  playerDebug.slopeAngle = Math.round(slopeAngleDeg * 10) / 10;
  playerDebug.velocityX = Math.round(player.vel.x * 10) / 10;
  playerDebug.velocityY = Math.round(player.vel.y * 10) / 10;
  playerDebug.velocityZ = Math.round(player.vel.z * 10) / 10;

  // Determine state string
  if (!player.grounded) {
    playerDebug.state = isFloatyJump ? 'Floaty Jump' : 'Airborne';
  } else if (isSliding) {
    playerDebug.state = 'Sliding';
  } else if (moveH.length() > WALK_SPEED + 2) {
    playerDebug.state = 'Running';
  } else if (moveH.length() > 1) {
    playerDebug.state = 'Walking';
  } else {
    playerDebug.state = 'Idle';
  }
}

function updateCamera(dt) {
  const f = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.heading);
  const target = player.pos.clone().add(new THREE.Vector3(-f.x * 10, 5, -f.z * 10));
  camera.position.lerp(target, dt * 2.4);
  camera.lookAt(player.pos.x, player.pos.y + 1.2, player.pos.z);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// LOD SETTINGS (now using params for runtime adjustment)

// Process incremental tile loading queue - called every frame
function processLoadQueue() {
  if (tileLoadQueue.length === 0) return;

  const job = tileLoadQueue[0];
  const endIdx = Math.min(job.currentIdx + INSTANCES_PER_FRAME, INSTANCES_PER_TILE);

  for (let k = job.currentIdx; k < endIdx; k++) {
    const wx = job.ox + job.randoms[k * 2] * TILE_SIZE;
    const wz = job.oz + job.randoms[k * 2 + 1] * TILE_SIZE;
    dummy.position.set(wx, terrainHeight(wx, wz) - 0.1, wz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(0.9 + job.scales[k * 3], 0.7 + job.scales[k * 3 + 1], 0.9 + job.scales[k * 3 + 2]);
    dummy.updateMatrix();
    job.tile.mesh.setMatrixAt(k, dummy.matrix);
    job.tile.posAttr.setXY(k, wx, wz);
  }

  job.currentIdx = endIdx;
  job.tile.mesh.instanceMatrix.needsUpdate = true;
  job.tile.posAttr.needsUpdate = true;

  // Job complete
  if (job.currentIdx >= INSTANCES_PER_TILE) {
    if (!job.tile.mesh.geometry.boundingSphere) {
      job.tile.mesh.geometry.boundingSphere = new THREE.Sphere();
    }
    job.tile.mesh.geometry.boundingSphere.center.set(job.ox + TILE_SIZE / 2, 10, job.oz + TILE_SIZE / 2);
    job.tile.mesh.geometry.boundingSphere.radius = TILE_SIZE * 1.5;
    tileLoadQueue.shift(); // Remove completed job
  }
}

function updateGrassTiles() {
  const px = player.pos.x;
  const pz = player.pos.z;

  const centerTileX = Math.floor(px / TILE_SIZE);
  const centerTileZ = Math.floor(pz / TILE_SIZE);
  const half = Math.floor(TILES_PER_SIDE / 2);

  // 1. LOD & CULLING UPDATE
  for (const t of tiles) {
    if (t.x === -99999) continue;
    const tx = t.x * TILE_SIZE + TILE_SIZE / 2;
    const tz = t.z * TILE_SIZE + TILE_SIZE / 2;
    const dist = Math.sqrt((tx - px) * (tx - px) + (tz - pz) * (tz - pz));
    let targetCount = params.lodCount0;
    if (dist > params.lodDist2) targetCount = params.lodCount2;
    else if (dist > params.lodDist1) targetCount = params.lodCount1;
    if (t.mesh.count !== targetCount) t.mesh.count = targetCount;
  }

  // 2. TILE RECYCLING - queue new tiles for incremental loading
  for (let z = -half; z <= half; z++) {
    for (let x = -half; x <= half; x++) {
      const tx = centerTileX + x;
      const tz = centerTileZ + z;

      // Check if tile already exists or is being loaded
      let exists = false;
      for (const t of tiles) {
        if (t.x === tx && t.z === tz) { exists = true; break; }
      }
      if (exists) continue;

      // Check if already in load queue
      let inQueue = false;
      for (const job of tileLoadQueue) {
        if (job.tx === tx && job.tz === tz) { inQueue = true; break; }
      }
      if (inQueue) continue;

      // Find a tile to reuse
      let reuse = null;
      for (const t of tiles) {
        // Skip tiles currently being loaded
        let isLoading = false;
        for (const job of tileLoadQueue) {
          if (job.tile === t) { isLoading = true; break; }
        }
        if (isLoading) continue;

        const dx = Math.abs(t.x - centerTileX);
        const dz = Math.abs(t.z - centerTileZ);
        if (t.x === -99999 || (dx > half || dz > half)) {
          reuse = t;
          break;
        }
      }

      if (reuse) {
        reuse.x = tx;
        reuse.z = tz;
        const ox = tx * TILE_SIZE;
        const oz = tz * TILE_SIZE;

        // Pre-generate random values to ensure consistency
        const randoms = new Float32Array(INSTANCES_PER_TILE * 2);
        const scales = new Float32Array(INSTANCES_PER_TILE * 3);
        for (let k = 0; k < INSTANCES_PER_TILE; k++) {
          randoms[k * 2] = Math.random();
          randoms[k * 2 + 1] = Math.random();
          scales[k * 3] = Math.random() * 0.3;
          scales[k * 3 + 1] = Math.random() * 0.7;
          scales[k * 3 + 2] = Math.random() * 0.3;
        }

        // Queue for incremental loading
        tileLoadQueue.push({
          tile: reuse,
          tx, tz,
          ox, oz,
          randoms,
          scales,
          currentIdx: 0
        });
      }
    }
  }

  // Process the load queue
  processLoadQueue();
}

async function start() {
  if (hasWebGPU && renderer.init) await renderer.init();

  // Create TSL sky dome
  createSkyDome();

  let elapsedTime = 0;

  renderer.setAnimationLoop(() => {
    const t0 = performance.now();
    const dt = Math.min(clock.getDelta(), 0.033);
    elapsedTime += dt;

    updatePlayer(dt);
    updatePlayerInteraction(dt);
    updateCamera(dt);
    updateGrassTiles();

    // Update sky uniforms and animation
    if (skyMesh) {
      skyMesh.position.copy(camera.position);
      skyMesh.visible = params.skyEnabled;
      skyUniforms.timeOffset.value = elapsedTime;
      updateSkyUniforms();
    }

    const t1 = performance.now();

    // Render scene (sky dome is part of the scene)
    renderer.render(scene, camera);

    const t2 = performance.now();
    jsTime += (t1 - t0);
    renderTime += (t2 - t1);
    updateFPS();
  });
}
start();