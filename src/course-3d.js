import { Engine } from '@babylonjs/core/Engines/engine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import '@babylonjs/core/Meshes/instancedMesh.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder.js';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import { CreateLineSystem } from '@babylonjs/core/Meshes/Builders/linesBuilder.js';

const GRID_PULSE_SECONDS = 0.7;
const TRACK_WIDTH = 34;
const TRACK_LENGTH = 48;
const RUNNER_HEIGHT = 0.25;

const CHASE_FOV = 0.84;

function createStar(scene) {
  const outline = Array.from({ length: 10 }, (_, point) => {
    const angle = Math.PI / 2 + point * Math.PI / 5;
    const radius = point % 2 === 0 ? 0.47 : 0.21;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  });
  const positions = [];
  const indices = [];
  const rings = [
    { scale: 0.86, depth: -0.12 },
    { scale: 1, depth: -0.065 },
    { scale: 1, depth: 0.065 },
    { scale: 0.86, depth: 0.12 },
  ];
  function vertex(point, ring) {
    const [x, y] = outline[point];
    positions.push(x * ring.scale, y * ring.scale, ring.depth);
  }

  for (const ring of [rings[0], rings.at(-1)]) {
    const center = positions.length / 3;
    positions.push(0, 0, ring.depth);
    for (let i = 0; i < outline.length; i++) vertex(i, ring);
    for (let i = 0; i < outline.length; i++) {
      const point = center + 1 + i;
      const next = center + 1 + (i + 1) % outline.length;
      indices.push(center, ...(ring.depth < 0 ? [point, next] : [next, point]));
    }
  }

  // Each bevel and side quad owns its vertices so the edges catch light.
  for (let ring = 0; ring < rings.length - 1; ring++) {
    for (let i = 0; i < outline.length; i++) {
      const next = (i + 1) % outline.length;
      const base = positions.length / 3;
      vertex(i, rings[ring]);
      vertex(next, rings[ring]);
      vertex(i, rings[ring + 1]);
      vertex(next, rings[ring + 1]);
      indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }

  const star = new Mesh('solid star', scene);
  const geometry = new VertexData();
  geometry.positions = positions;
  geometry.indices = indices;
  geometry.normals = [];
  VertexData.ComputeNormals(positions, indices, geometry.normals);
  geometry.applyToMesh(star);
  return star;
}

export function createCourse(canvas) {
  const engine = new Engine(canvas, true, { stencil: false, loseContextOnDispose: true });
  const scene = new Scene(engine);
  const camera = new FreeCamera('camera', Vector3.Zero(), scene);
  camera.minZ = 0.06;
  camera.maxZ = 58;
  scene.activeCamera = camera;
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogStart = 13;
  scene.fogEnd = 36;
  const target = Vector3.Zero();

  const light = new HemisphericLight('light', new Vector3(-0.55, 1, -0.65), scene);
  light.intensity = 1.0;
  light.groundColor = Color3.FromHexString('#3b254e');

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

  const floorMaterial = material('floor', '#291b38', true);
  const floor = CreateGround('floor', { width: TRACK_WIDTH, height: TRACK_LENGTH }, scene);
  floor.material = floorMaterial;

  const brickMaterial = material('brick', '#2996b6');
  const player = CreateSphere('runner', { diameter: 0.46, segments: 7 }, scene);
  player.material = material('runner', '#fff8ef');
  player.material.emissiveColor = Color3.FromHexString('#4a5064');

  const shadow = CreateDisc('runner shadow', { radius: 0.31, tessellation: 20 }, scene);
  shadow.rotation.x = Math.PI / 2;
  shadow.material = material('shadow', '#110c1a', true);
  shadow.material.alpha = 0.6;

  const prizeMaterial = material('star', '#ffe150');
  prizeMaterial.emissiveColor = Color3.FromHexString('#6d4f09');
  const starTemplate = createStar(scene);
  starTemplate.material = prizeMaterial;
  starTemplate.isVisible = false;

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
    star: starTemplate.createInstance(`star-${row}`),
  }));

  const lines = [];
  const trackEdge = TRACK_WIDTH / 2;
  const gridStart = -12;
  const gridEnd = gridStart + TRACK_LENGTH;
  for (let x = -trackEdge; x <= trackEdge; x++) {
    lines.push([new Vector3(x, 0.015, gridStart), new Vector3(x, 0.015, gridEnd)]);
  }
  for (let depth = gridStart; depth <= gridEnd; depth++) {
    lines.push([new Vector3(-trackEdge, 0.015, depth), new Vector3(trackEdge, 0.015, depth)]);
  }
  const grid = CreateLineSystem('grid', { lines }, scene);
  const gridRestColor = Color3.FromHexString('#5e4478');
  const gridPulseColor = Color3.FromHexString('#ffdc79');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  grid.color.copyFrom(gridRestColor);
  grid.alpha = 0.5;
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
      spark.vz = (Math.random() - 0.5) * spread - 0.55;
      spark.vy = kind === 'trail' ? 0.03 : 0.25 + Math.random() * 1.25;
      spark.life = 0.35 + Math.random() * 0.24;
      spark.size = 0.07 + Math.random() * 0.09;
      spark.mesh.position.set(x, kind === 'trail' ? 0.15 : 0.35, y);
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
    const tint = Color3.FromHexString(color);
    const background = tint.scale(0.19);
    scene.clearColor.set(background.r, background.g, background.b, 1);
    scene.fogColor.copyFrom(background);
    floorMaterial.emissiveColor.copyFrom(tint.scale(0.27));
    brickMaterial.diffuseColor = Color3.FromHexString(game.wallColor);
    brickMaterial.emissiveColor = brickMaterial.diffuseColor.scale(0.26);

    camera.position.set(game.x, 3.65, game.y - 6.1);
    camera.setTarget(target.set(game.x, 0.15, game.y + 4.7));
    const gridOrigin = Math.floor(game.y);
    grid.position.z = gridOrigin;
    floor.position.set(0, -0.01, gridOrigin + gridStart + TRACK_LENGTH / 2);
    const pulseAge = GRID_PULSE_SECONDS - gridPulseRemaining;
    const pulse = Math.min(pulseAge / 0.08, gridPulseRemaining / (GRID_PULSE_SECONDS - 0.08));
    Color3.LerpToRef(gridRestColor, gridPulseColor, pulse * (reducedMotion.matches ? 0.3 : 0.85), grid.color);
    gridPulseRemaining = Math.max(0, gridPulseRemaining - motion);

    player.position.set(game.x, RUNNER_HEIGHT, game.y);
    player.rotation.x = elapsed * 4.2;
    const showRunner = phase !== 'over';
    player.setEnabled(showRunner);
    shadow.setEnabled(showRunner);
    shadow.position.set(game.x, 0.03, game.y);

    for (const [i, row] of rows.entries()) {
      const gate = game.gates[i];
      for (const { mesh, offset } of row.bricks) {
        mesh.position.set(gate.x + offset, 0.35, gate.y);
        mesh.setEnabled(!gate.broken.has(offset));
      }
      row.star.position.set(gate.x, 0.58, gate.y);
      row.star.rotation.y = reducedMotion.matches ? 0.42 : 0.42 + Math.sin(elapsed * 2.2) * 0.52;
      row.star.rotation.z = reducedMotion.matches ? 0 : Math.sin(elapsed * 1.6) * 0.18;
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
      spark.mesh.position.y = Math.max(0.07, spark.mesh.position.y + spark.vy * motion);
      spark.mesh.position.z += spark.vz * motion;
      spark.vy -= motion * 2.2;
      spark.mesh.rotation.z += motion * 4;
      spark.mesh.scaling.setAll(spark.size * Math.min(1, Math.max(0, spark.life * 4)));
    }
    scene.render();
  }

  function resize() {
    engine.resize();
    const aspectRatio = Math.max(0.1, engine.getRenderWidth() / Math.max(1, engine.getRenderHeight()));
    camera.fov = Math.max(CHASE_FOV, 2 * Math.atan(0.36 / aspectRatio));
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();

  return {
    draw,
    resetEffects,
    pulseStreak: () => { gridPulseRemaining = GRID_PULSE_SECONDS; },
    burst: (kind, x, y) => particles(kind, x, y, kind === 'over' ? 32 : 16),
    dispose() {
      resizeObserver.disconnect();
      engine.dispose();
    },
  };
}
