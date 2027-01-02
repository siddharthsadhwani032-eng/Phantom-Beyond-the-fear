import * as THREE from 'three';
import { gadget, soft } from '../environment/furniture.js';

export const setLeds = (root, level) => root.children.filter(c => c.name === 'led')
  .forEach((led, i) => led.material.color.set(i < level ? led.userData.color : '#1c1c1c'));

export function createViewModel(renderer, world) {
  // Separate pass, so the tool never clips into walls or glares in the torch beam
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .01, 5);
  const sun = new THREE.DirectionalLight('#fff1d6', 1.2); sun.position.set(-1, 2, 1);
  const root = new THREE.Group();
  scene.add(sun, new THREE.HemisphereLight('#8fa4cc', '#241a10', .8), root);

  const skin = new THREE.MeshStandardMaterial({ color: '#b98a6c', roughness: .7 });
  const sleeve = new THREE.MeshStandardMaterial({ color: '#27313a', roughness: .9 });
  const palm = soft(.11, .05, .11, skin, .024); palm.position.set(.02, -.06, .06); root.add(palm);
  for (let i = 0; i < 4; i++) {
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(.012, .045, 4, 8), skin);
    finger.position.set(-.075, -.035, .02 + i * .027); finger.rotation.z = -.5; root.add(finger);
  }
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(.045, .06, .3, 14), sleeve);
  arm.position.set(.07, -.14, .2); arm.rotation.set(-1.1, 0, .35); root.add(arm);

  const models = Array.from({ length: 8 }, (_, id) => {
    const model = new THREE.Group(); gadget(id, model);
    const power = new THREE.Mesh(new THREE.SphereGeometry(.008), new THREE.MeshBasicMaterial());
    power.position.set(.04, .055, .08); power.name = 'power'; model.add(power);
    model.scale.setScalar(id === 6 ? .6 : .85); root.add(model); return model;
  });

  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 64;
  const pen = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(.1, .05), new THREE.MeshBasicMaterial({ map: texture }));
  screen.rotation.x = -Math.PI / 2; root.add(screen);
  let shown, holding = false;

  // Night-vision monitor overlay
  const night = new THREE.AmbientLight('#cfffd8', 0); world.add(night);
  const overlay = document.createElement('div');
  overlay.className = 'hud'; overlay.hidden = true;
  overlay.style.cssText = 'position:fixed;inset:0;pointer-events:none;color:#d8ffe0;font:16px monospace;text-align:center;background:repeating-linear-gradient(0deg,#0003 0 1px,transparent 1px 4px);box-shadow:inset 0 0 120px #000';
  overlay.innerHTML = '<div style="margin-top:12px"><span style="color:#f44">●</span> REC  CAM 1 <span class="clock"></span></div><div style="position:absolute;inset:30% 30%;border:2px solid #d8ffe088;font-size:30px;display:grid;place-items:center">+</div>';
  document.body.append(overlay);
  const clock = overlay.querySelector('.clock');
  let seconds = 0;

  return {
    update(item, level, text) {
      holding = !!item;
      models.forEach((m, i) => { m.visible = i === item?.id; });
      if (!item) return;
      models[item.id].children.find(c => c.name === 'power').material.color.set(item.on ? '#35ff6a' : '#6a1414');
      setLeds(models[item.id], item.on ? level : 0);
      screen.visible = item.id === 1 || item.id === 2;
      screen.position.set(0, item.id === 1 ? .038 : .053, item.id === 1 ? .02 : -.02);
      const label = item.on ? text : '';
      if (label !== shown) {
        shown = label;
        pen.fillStyle = label ? '#9fd8a0' : '#141c16'; pen.fillRect(0, 0, 128, 64);
        pen.fillStyle = '#0c1a0e'; pen.font = 'bold 30px monospace'; pen.textAlign = 'center'; pen.fillText(label, 64, 43);
        texture.needsUpdate = true;
      }
    },
    nightVision(on, dt) {
      overlay.hidden = !on;
      renderer.domElement.style.filter = on ? 'grayscale(1) sepia(1) hue-rotate(60deg) saturate(3)' : '';
      night.intensity = on ? 1.2 : 0;
      seconds = on ? seconds + dt : 0;
      clock.textContent = new Date(seconds * 1000).toISOString().slice(14, 19);
    },
    draw() {
      if (!holding) return;
      camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
      root.position.set(.11 * Math.min(camera.aspect, 1.7), -.1 + Math.sin(performance.now() / 600) * .003, -.42);
      root.rotation.set(.45, .18, 0);
      renderer.autoClear = false; renderer.clearDepth();
      renderer.render(scene, camera);
      renderer.autoClear = true;
    }
  };
}
