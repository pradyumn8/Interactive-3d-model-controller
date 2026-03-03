import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

// ─── State ───
const state = {
    isPlaying: true,
    speed: 1.0,
    bgIndex: 0,
    wireframe: false,
    gridVisible: false,
    autoRotate: false,
};

const bgClasses = ['bg-dark', 'bg-gradient', 'bg-warm', 'bg-light'];
const bgColors = [0x0a0a0f, 0x0f0c29, 0x1a0a0a, 0xe8e8f0];
const speedSteps = [0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0];

// ─── Scene Setup ───
const container = document.getElementById('canvas-container');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.8;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(bgColors[0]);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 1.5, 4);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 1;
controls.maxDistance = 20;
controls.target.set(0, 1, 0);
controls.update();

const defaultCamPos = camera.position.clone();
const defaultCamTarget = controls.target.clone();

// ─── Lights ───
const ambientLight = new THREE.AmbientLight(0xffffff, 1.2);
scene.add(ambientLight);

const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444466, 1.5);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 3.0);
dirLight.position.set(5, 8, 5);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
dirLight.shadow.camera.near = 0.5;
dirLight.shadow.camera.far = 50;
dirLight.shadow.camera.left = -5;
dirLight.shadow.camera.right = 5;
dirLight.shadow.camera.top = 5;
dirLight.shadow.camera.bottom = -5;
dirLight.shadow.bias = -0.0001;
scene.add(dirLight);

const fillLight = new THREE.DirectionalLight(0x8888ff, 1.0);
fillLight.position.set(-3, 3, -5);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xff8866, 0.8);
rimLight.position.set(0, 2, -5);
scene.add(rimLight);

const frontLight = new THREE.DirectionalLight(0xffffff, 1.5);
frontLight.position.set(0, 3, 8);
scene.add(frontLight);

// ─── Ground ───
const groundGeo = new THREE.PlaneGeometry(50, 50);
const groundMat = new THREE.ShadowMaterial({ opacity: 0.3 });
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// ─── Grid ───
const gridHelper = new THREE.GridHelper(10, 20, 0x333344, 0x222233);
gridHelper.visible = false;
scene.add(gridHelper);

// ─── Load Model ───
let mixer = null;
let currentAction = null;
let animDuration = 0;
let model = null;

const loader = new GLTFLoader();
const progressBar = document.getElementById('progress-bar');

loader.load(
    '/fortnite_splatterella_with_criss_cross_emote.glb',
    (gltf) => {
        model = gltf.scene;
        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
            }
        });

        // Center and scale model
        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z);
        const scale = 2.5 / maxDim;
        model.scale.setScalar(scale);
        model.position.sub(center.multiplyScalar(scale));
        model.position.y -= (box.min.y * scale);

        scene.add(model);

        // Animations
        if (gltf.animations && gltf.animations.length > 0) {
            mixer = new THREE.AnimationMixer(model);
            const clip = gltf.animations[0];
            currentAction = mixer.clipAction(clip);
            currentAction.play();
            animDuration = clip.duration;
            document.getElementById('time-total').textContent = formatTime(animDuration);
            document.getElementById('model-info').textContent =
                `${gltf.animations.length} animation${gltf.animations.length > 1 ? 's' : ''} • 8.2 MB`;
        } else {
            document.getElementById('model-info').textContent = 'No animations • Static model';
            document.getElementById('timeline-row').style.display = 'none';
        }

        // Adjust camera
        controls.target.set(0, size.y * scale * 0.45, 0);
        camera.position.set(0, size.y * scale * 0.5, maxDim * scale * 2.2);
        controls.update();
        defaultCamPos.copy(camera.position);
        defaultCamTarget.copy(controls.target);

        // Hide loader
        document.getElementById('loader').classList.add('hidden');
    },
    (progress) => {
        if (progress.total > 0) {
            const pct = (progress.loaded / progress.total) * 100;
            progressBar.style.width = pct + '%';
        }
    },
    (error) => {
        console.error('Error loading model:', error);
        document.querySelector('.loader-text').textContent = 'Failed to load model';
    }
);

// ─── Animation Loop ───
const clock = new THREE.Clock();
let frameCount = 0;
let lastFpsTime = performance.now();
const fpsEl = document.getElementById('fps-counter');

function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();

    if (mixer && state.isPlaying) {
        mixer.update(delta * state.speed);
    }

    if (state.autoRotate && model) {
        model.rotation.y += delta * 0.5;
    }

    controls.update();
    renderer.render(scene, camera);

    // FPS
    frameCount++;
    const now = performance.now();
    if (now - lastFpsTime >= 500) {
        const fps = Math.round(frameCount / ((now - lastFpsTime) / 1000));
        fpsEl.textContent = fps + ' FPS';
        fpsEl.style.color = fps >= 50 ? 'var(--success)' : fps >= 30 ? 'var(--warning)' : 'var(--danger)';
        frameCount = 0;
        lastFpsTime = now;
    }

    // Timeline update
    if (mixer && currentAction && animDuration > 0) {
        const time = currentAction.time % animDuration;
        const pct = (time / animDuration) * 100;
        document.getElementById('timeline-fill').style.width = pct + '%';
        document.getElementById('time-current').textContent = formatTime(time);
    }
}
animate();

// ─── Helpers ───
function formatTime(s) {
    const min = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    const ms = Math.floor((s % 1) * 10);
    return `${min}:${sec.toString().padStart(2, '0')}.${ms}`;
}

function showToast(msg) {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toast._timeout);
    toast._timeout = setTimeout(() => toast.classList.remove('show'), 1800);
}

// ─── Button Handlers ───
document.getElementById('btn-play').addEventListener('click', () => {
    state.isPlaying = !state.isPlaying;
    document.getElementById('icon-play').style.display = state.isPlaying ? 'none' : 'block';
    document.getElementById('icon-pause').style.display = state.isPlaying ? 'block' : 'none';
    if (currentAction) {
        currentAction.paused = !state.isPlaying;
    }
    showToast(state.isPlaying ? '▶ Playing' : '⏸ Paused');
});

document.getElementById('btn-stop').addEventListener('click', () => {
    if (currentAction) {
        currentAction.reset();
        currentAction.play();
        currentAction.paused = true;
        state.isPlaying = false;
        document.getElementById('icon-play').style.display = 'block';
        document.getElementById('icon-pause').style.display = 'none';
        showToast('⏹ Stopped');
    }
});

const speedDisplay = document.getElementById('btn-speed-display');
function updateSpeed(newSpeed) {
    state.speed = Math.max(0.25, Math.min(3.0, newSpeed));
    speedDisplay.textContent = state.speed.toFixed(state.speed % 1 === 0 ? 1 : 2) + 'x';
    showToast(`Speed: ${state.speed.toFixed(state.speed % 1 === 0 ? 1 : 2)}x`);
}

document.getElementById('btn-speed-down').addEventListener('click', () => {
    const curIdx = speedSteps.indexOf(state.speed);
    if (curIdx > 0) updateSpeed(speedSteps[curIdx - 1]);
});

document.getElementById('btn-speed-up').addEventListener('click', () => {
    const curIdx = speedSteps.indexOf(state.speed);
    if (curIdx < speedSteps.length - 1 && curIdx !== -1) updateSpeed(speedSteps[curIdx + 1]);
});

speedDisplay.addEventListener('click', () => {
    updateSpeed(1.0);
});

document.getElementById('btn-rotate-left').addEventListener('click', () => {
    if (model) model.rotation.y -= Math.PI / 6;
});

document.getElementById('btn-rotate-right').addEventListener('click', () => {
    if (model) model.rotation.y += Math.PI / 6;
});

document.getElementById('btn-zoom-in').addEventListener('click', () => {
    const dir = new THREE.Vector3().subVectors(controls.target, camera.position).normalize();
    camera.position.addScaledVector(dir, 0.5);
    controls.update();
});

document.getElementById('btn-zoom-out').addEventListener('click', () => {
    const dir = new THREE.Vector3().subVectors(controls.target, camera.position).normalize();
    camera.position.addScaledVector(dir, -0.5);
    controls.update();
});

document.getElementById('btn-reset-cam').addEventListener('click', () => {
    camera.position.copy(defaultCamPos);
    controls.target.copy(defaultCamTarget);
    if (model) model.rotation.set(0, 0, 0);
    controls.update();
    showToast('🏠 Camera Reset');
});

document.getElementById('btn-auto-rotate').addEventListener('click', () => {
    state.autoRotate = !state.autoRotate;
    document.getElementById('btn-auto-rotate').classList.toggle('active', state.autoRotate);
    showToast(state.autoRotate ? '🔄 Auto-Rotate On' : '🔄 Auto-Rotate Off');
});

document.getElementById('btn-wireframe').addEventListener('click', () => {
    state.wireframe = !state.wireframe;
    document.getElementById('btn-wireframe').classList.toggle('active', state.wireframe);
    if (model) {
        model.traverse((child) => {
            if (child.isMesh && child.material) {
                if (Array.isArray(child.material)) {
                    child.material.forEach(m => m.wireframe = state.wireframe);
                } else {
                    child.material.wireframe = state.wireframe;
                }
            }
        });
    }
    showToast(state.wireframe ? '🔲 Wireframe On' : '🔲 Wireframe Off');
});

document.getElementById('btn-grid').addEventListener('click', () => {
    state.gridVisible = !state.gridVisible;
    gridHelper.visible = state.gridVisible;
    document.getElementById('btn-grid').classList.toggle('active', state.gridVisible);
});

document.getElementById('btn-bg').addEventListener('click', () => {
    document.body.classList.remove(bgClasses[state.bgIndex]);
    state.bgIndex = (state.bgIndex + 1) % bgClasses.length;
    document.body.classList.add(bgClasses[state.bgIndex]);
    scene.background = new THREE.Color(bgColors[state.bgIndex]);
});

document.getElementById('btn-screenshot').addEventListener('click', () => {
    renderer.render(scene, camera);
    const link = document.createElement('a');
    link.download = 'screenshot.png';
    link.href = renderer.domElement.toDataURL('image/png');
    link.click();
    showToast('📸 Screenshot Saved');
});

document.getElementById('btn-fullscreen').addEventListener('click', () => {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen();
    } else {
        document.exitFullscreen();
    }
});

// Resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});
