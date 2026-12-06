import { Engine } from '@babylonjs/core/Engines/engine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Camera } from '@babylonjs/core/Cameras/camera.js';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import '@babylonjs/core/Meshes/instancedMesh.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import { CreateLineSystem } from '@babylonjs/core/Meshes/Builders/linesBuilder.js';

const GRID_PULSE_SECONDS = 0.7;

export function createCourse(canvas, frame) {
  const engine = new Engine(canvas, true, { stencil: false });
  const scene = new Scene(engine);
  const camera = new FreeCamera('camera', new Vector3(0, 2.65, -12), scene);
  camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
  camera.minZ = 0.1;
  camera.maxZ = 70;
  scene.activeCamera = camera;

  const light = new HemisphericLight('light', new Vector3(-0.6, 1, -0.65), scene);
  light.intensity = 0.94;

  function material(name, hex, emissive = false) {
    const result = new StandardMaterial(name, scene);
    result.specularColor = Color3.Black();
    result.diffuseColor = Color3.FromHexString(hex);
    if (emissive) {
      result.emissiveColor = result.diffuseColor;
      result.disableLighting = true;
    }
    return result;
  }

  const brickMaterial = material('brick', '#2996b6');
  const player = CreateSphere('runner', { diameter: 0.3, segments: 5 }, scene);
  player.material = material('runner', '#fff8ef');
  player.material.emissiveColor = Color3.FromHexString('#4a5064');

  const prizeMaterial = material('star', '#ffffff', true);
  prizeMaterial.diffuseColor = Color3.Black();
  const prizeTexture = new Texture('./art/prize.png', scene);
  prizeTexture.hasAlpha = true;
  prizeMaterial.diffuseTexture = prizeTexture;
  prizeMaterial.emissiveTexture = prizeTexture;
  prizeMaterial.useAlphaFromDiffuseTexture = true;

  const brickTemplate = CreateBox('brick', { size: 0.7 }, scene);
  brickTemplate.material = brickMaterial;
  brickTemplate.isVisible = false;
  const rows = Array.from({ length: 3 }, (_, row) => ({
    bricks: Array.from({ length: 38 }, (_, i) => {
      const offset = Math.floor(i / 2) + 1.5;
      return {
        offset: i % 2 === 0 ? -offset : offset,
        mesh: brickTemplate.createInstance(`brick-${row}-${i}`),
      };
    }),
    star: CreatePlane(`star-${row}`, { size: 0.8 }, scene),
  }));
  for (const row of rows) row.star.material = prizeMaterial;

  const lines = [];
  for (let x = -55; x <= 55; x++) {
    lines.push([new Vector3(x * 1.8, -11, 2), new Vector3(x * 0.24, 12, 2)]);
  }
  for (let i = 0; i <= 26; i++) {
    const y = 12 - 23 * (i / 26) ** 1.8;
    lines.push([new Vector3(-55, y, 2), new Vector3(55, y, 2)]);
  }
  const grid = CreateLineSystem('grid', { lines }, scene);
  const gridRestColor = Color3.FromHexString('#69446c');
  const gridPulseColor = Color3.FromHexString('#ffdc79');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  grid.color.copyFrom(gridRestColor);
  grid.alpha = 0.4;
  let gridPulseRemaining = 0;

  const sparkMaterials = {
    trail: material('trail', '#efe2ff', true),
    pass: material('pass', '#ffdc57', true),
    hit: material('hit', '#ffa497', true),
    over: material('over', '#fff8ef', true),
  };
  const sparks = Array.from({ length: 80 }, (_, i) => {
    const mesh = CreateBox(`spark-${i}`, { size: 1 }, scene);
    mesh.setEnabled(false);
    return { mesh, life: 0 };
  });
  let sparkIndex = 0;
  let lastTrailY = -Infinity;
  let elapsed = 0;

  function particles(kind, x, y, count) {
    for (let i = 0; i < count; i++) {
      const spark = sparks[sparkIndex];
      sparkIndex = (sparkIndex + 1) % sparks.length;
      const spread = kind === 'trail' ? 0.65 : 4.2;
      spark.vx = (Math.random() - 0.5) * spread;
      spark.vy = (Math.random() - 0.5) * spread - 0.55;
      spark.life = 0.35 + Math.random() * 0.24;
      spark.size = 0.07 + Math.random() * 0.09;
      spark.mesh.position.set(x, y, -0.15);
      spark.mesh.material = sparkMaterials[kind];
      spark.mesh.scaling.setAll(spark.size);
      spark.mesh.setEnabled(true);
    }
  }

  function resetEffects() {
    lastTrailY = -Infinity;
    elapsed = 0;
    gridPulseRemaining = 0;
    for (const spark of sparks) {
      spark.life = 0;
      spark.mesh.setEnabled(false);
    }
  }

  function draw(run, phase, seconds) {
    const { game, color } = run;
    const motion = phase === 'paused' ? 0 : seconds;
    elapsed += motion;
    const background = Color3.FromHexString(color).scale(0.25);
    scene.clearColor.set(background.r, background.g, background.b, 1);
    brickMaterial.diffuseColor = Color3.FromHexString(game.wallColor);
    brickMaterial.emissiveColor = brickMaterial.diffuseColor.scale(0.26);

    const width = camera.orthoRight;
    camera.position.x = Math.sign(game.x) * Math.max(0, Math.abs(game.x) - width * 0.65);
    camera.position.y = game.y - camera.orthoBottom - 0.95;
    grid.position.set(camera.position.x, camera.position.y, 0);
    const pulseAge = GRID_PULSE_SECONDS - gridPulseRemaining;
    const pulse = Math.min(pulseAge / 0.08, gridPulseRemaining / (GRID_PULSE_SECONDS - 0.08));
    Color3.LerpToRef(gridRestColor, gridPulseColor, pulse * (reducedMotion.matches ? 0.3 : 0.85), grid.color);
    gridPulseRemaining = Math.max(0, gridPulseRemaining - motion);

    player.position.set(game.x, game.y, -0.1);
    player.rotation.z = elapsed * -2.8;
    player.setEnabled(phase !== 'over');

    for (const [i, row] of rows.entries()) {
      const gate = game.gates[i];
      for (const { mesh, offset } of row.bricks) {
        mesh.position.set(gate.x + offset, gate.y, 0);
        mesh.setEnabled(!gate.broken.has(offset));
      }
      row.star.position.set(gate.x, gate.y, 0);
      row.star.rotation.z = elapsed * -5.24;
      row.star.setEnabled(!gate.cleared);
    }

    if (phase === 'playing' && game.y - lastTrailY > 0.1) {
      particles('trail', game.x, game.y, 1);
      lastTrailY = game.y;
    }
    for (const spark of sparks) {
      if (spark.life <= 0) continue;
      spark.life -= motion;
      spark.mesh.setEnabled(spark.life > 0);
      spark.mesh.position.x += spark.vx * motion;
      spark.mesh.position.y += spark.vy * motion;
      spark.mesh.rotation.z += motion * 4;
      spark.mesh.scaling.setAll(spark.size * Math.min(1, Math.max(0, spark.life * 4)));
    }
    scene.render();
  }

  function resize() {
    engine.resize();
    const ratio = Math.max(0.1, engine.getRenderWidth() / Math.max(1, engine.getRenderHeight()));
    camera.orthoRight = Math.max(3.9, 5 * ratio);
    camera.orthoLeft = -camera.orthoRight;
    camera.orthoTop = camera.orthoRight / ratio;
    camera.orthoBottom = -camera.orthoTop;
  }

  new ResizeObserver(resize).observe(canvas);
  resize();
  engine.runRenderLoop(() => frame(Math.min(engine.getDeltaTime() / 1000, 0.05)));

  return {
    draw,
    resetEffects,
    pulseGrid: () => { gridPulseRemaining = GRID_PULSE_SECONDS; },
    burst: (kind, x, y) => particles(kind, x, y, kind === 'over' ? 32 : 16),
  };
}
