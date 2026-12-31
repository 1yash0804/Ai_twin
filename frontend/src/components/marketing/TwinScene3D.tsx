"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Environment } from "@react-three/drei";
import {
  CHAT_SNIPPETS,
  createChatCardTexture,
  createMemoryFaceTexture,
  createTasksFaceTexture,
  createVaultTopTexture,
} from "@/lib/canvasTextures";

interface TwinScene3DProps {
  scrollProgressRef: React.MutableRefObject<number>;
  mouseRef: React.MutableRefObject<{ x: number; y: number }>;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function easeOutBack(x: number): number {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function seeded(i: number, salt: number): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const CARD_COUNT = 24;
const ORBIT_CARD_COUNT = 8;
const SPARKS_PER_CARD = 3;
const HASH_PARTICLE_COUNT = 48;
const BEAM_PULSES_PER_CURVE = 3;

const GRID_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const GRID_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec2 uGlowCenter;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    if (uOpacity <= 0.001) discard;

    // Scrolling 3D perspective grid lines
    vec2 coord = vec2(vWorldPos.x, vWorldPos.z - uTime * 0.75) * 1.15;
    vec2 grid = abs(fract(coord - 0.5) - 0.5) / fwidth(coord);
    float line = 1.0 - min(min(grid.x, grid.y), 1.0);

    // Radial edge fade-out so there are no hard borders
    float distCenter = length(vWorldPos.xz * vec2(0.085, 0.11));
    float radialFade = smoothstep(1.0, 0.15, distCenter);

    // Soft emerald glow directly beneath the Vault Cube
    float cubeDist = length(vWorldPos.xz - uGlowCenter);
    float emeraldGlow = exp(-cubeDist * 0.42);

    vec3 baseLineColor = mix(vec3(0.35, 0.38, 0.45), vec3(0.06, 0.73, 0.51), emeraldGlow * 0.85);
    vec3 color = baseLineColor * line * 0.55 + vec3(0.06, 0.73, 0.51) * emeraldGlow * 0.16;
    float alpha = (line * 0.34 + emeraldGlow * 0.18) * radialFade * uOpacity;

    gl_FragColor = vec4(color, alpha);
  }
`;

function Choreography({ scrollProgressRef, mouseRef }: TwinScene3DProps) {
  const sceneGroupRef = useRef<THREE.Group>(null);
  const cardsGroupRef = useRef<THREE.Group>(null);
  const sparksGroupRef = useRef<THREE.Group>(null);
  const coreGroupRef = useRef<THREE.Group>(null);
  const ringARef = useRef<THREE.Mesh>(null);
  const ringBRef = useRef<THREE.Mesh>(null);
  const vaultGroupRef = useRef<THREE.Group>(null);
  const vaultCubeRef = useRef<THREE.Mesh>(null);
  const vaultRingRef = useRef<THREE.Mesh>(null);
  const vaultRingMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const vaultLightRef = useRef<THREE.PointLight>(null);

  // Stage 3 & 4 atmosphere refs
  const geoShellRef = useRef<THREE.Mesh>(null);
  const geoShellMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const hashInstancedRef = useRef<THREE.InstancedMesh>(null);
  const floorGridRef = useRef<THREE.Mesh>(null);
  const beamsGroupRef = useRef<THREE.Group>(null);
  const beamPulsesRef = useRef<THREE.Group>(null);
  const shardsGroupRef = useRef<THREE.Group>(null);

  const smoothP = useRef(0);

  // Memoize procedural CanvasTextures & dispose on unmount
  const textures = useMemo(() => {
    const chatTextures = CHAT_SNIPPETS.map((snippet) =>
      createChatCardTexture(snippet)
    );
    const tasksTexture = createTasksFaceTexture();
    const memoryTexture = createMemoryFaceTexture();
    const vaultTopTexture = createVaultTopTexture();
    return { chatTextures, tasksTexture, memoryTexture, vaultTopTexture };
  }, []);

  useEffect(() => {
    return () => {
      textures.chatTextures.forEach((tex) => tex.dispose());
      textures.tasksTexture.dispose();
      textures.memoryTexture.dispose();
      textures.vaultTopTexture.dispose();
    };
  }, [textures]);

  // 6-material arrays for the 24 floating chat cards (Stages 1 & 2 untouched)
  const cardMaterialSets = useMemo(() => {
    const sideMat = new THREE.MeshStandardMaterial({
      color: "#1A1D26",
      metalness: 0.7,
      roughness: 0.3,
      envMapIntensity: 0.4,
    });

    const sets = textures.chatTextures.map((tex) => {
      const faceMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.38,
        metalness: 0.08,
        envMapIntensity: 0.3,
        emissive: new THREE.Color("#ffffff"),
        emissiveMap: tex,
        emissiveIntensity: 0.24,
      });
      return [sideMat, sideMat, sideMat, sideMat, faceMat, faceMat];
    });

    return { sideMat, sets };
  }, [textures.chatTextures]);

  // 6-material array for the labeled Vault Cube
  const vaultMaterials = useMemo(() => {
    const darkObsidian = new THREE.MeshStandardMaterial({
      color: "#0D0F14",
      metalness: 0.55,
      roughness: 0.3,
      envMapIntensity: 0.3,
    });

    const makeSideFaceMat = (tex: THREE.CanvasTexture) =>
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.38,
        metalness: 0.1,
        envMapIntensity: 0.35,
        emissive: new THREE.Color("#ffffff"),
        emissiveMap: tex,
        emissiveIntensity: 0.42,
      });

    // Matte top face (roughness 0.85, metalness 0.1) to eliminate bright grey glare
    const topFace = new THREE.MeshStandardMaterial({
      color: "#0A0C10",
      map: textures.vaultTopTexture,
      roughness: 0.85,
      metalness: 0.1,
      envMapIntensity: 0.2,
      emissive: new THREE.Color("#ffffff"),
      emissiveMap: textures.vaultTopTexture,
      emissiveIntensity: 0.38,
    });

    const memoryFace = makeSideFaceMat(textures.memoryTexture); // index 0 (+X)
    const tasksFace = makeSideFaceMat(textures.tasksTexture);   // index 4 (+Z)

    return [
      memoryFace,
      darkObsidian,
      topFace,
      darkObsidian,
      tasksFace,
      darkObsidian,
    ];
  }, [textures]);

  // Scrolling 3D perspective floor grid shader material
  const floorGridMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uGlowCenter: { value: new THREE.Vector2(1.7, 0) },
      },
      vertexShader: GRID_VERTEX_SHADER,
      fragmentShader: GRID_FRAGMENT_SHADER,
    });
  }, []);

  // Stage 4: 3 curved CatmullRomCurve3 energy beams from Crown Vault -> 3 Output Cards
  const beamConfigs = useMemo(() => {
    const defs = [
      {
        color: "#F59E0B", // Task (amber)
        points: [
          new THREE.Vector3(-0.35, 1.55, -1.5),
          new THREE.Vector3(-1.8, 0.9, -0.7),
          new THREE.Vector3(-3.35, -0.35, 0.1),
        ],
      },
      {
        color: "#818CF8", // Memory (indigo)
        points: [
          new THREE.Vector3(0, 1.5, -1.5),
          new THREE.Vector3(0, 0.75, -0.55),
          new THREE.Vector3(0, -0.35, 0.25),
        ],
      },
      {
        color: "#10B981", // Draft Reply (emerald)
        points: [
          new THREE.Vector3(0.35, 1.55, -1.5),
          new THREE.Vector3(1.8, 0.9, -0.7),
          new THREE.Vector3(3.35, -0.35, 0.1),
        ],
      },
    ];

    return defs.map((d) => {
      const curve = new THREE.CatmullRomCurve3(d.points);
      const geometry = new THREE.TubeGeometry(curve, 36, 0.014, 8, false);
      const material = new THREE.MeshBasicMaterial({
        color: d.color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      return { color: d.color, curve, geometry, material };
    });
  }, []);

  useEffect(() => {
    return () => {
      cardMaterialSets.sideMat.dispose();
      cardMaterialSets.sets.forEach((arr) => arr[4].dispose());
      vaultMaterials.forEach((m) => m.dispose());
      floorGridMaterial.dispose();
      beamConfigs.forEach((b) => {
        b.geometry.dispose();
        b.material.dispose();
      });
    };
  }, [cardMaterialSets, vaultMaterials, floorGridMaterial, beamConfigs]);

  // Deterministic 3D coordinates for Stages 1 & 2 chat cards
  const cardConfigs = useMemo(() => {
    return Array.from({ length: CARD_COUNT }, (_, i) => {
      const angle = (i / CARD_COUNT) * Math.PI * 2 + seeded(i, 1) * 0.5;
      const radius = 1.6 + seeded(i, 2) * 2.15;
      const y = (seeded(i, 3) - 0.5) * 3.5;
      const z = (seeded(i, 4) - 0.5) * 2.6;
      return {
        chaosPos: new THREE.Vector3(Math.cos(angle) * radius, y, z),
        orbitAngleOffset: (i / ORBIT_CARD_COUNT) * Math.PI * 2,
        rotY: (seeded(i, 5) - 0.5) * 0.7,
        rotX: (seeded(i, 6) - 0.5) * 0.35,
        phase: seeded(i, 7) * Math.PI * 2,
        snippetIdx: i % CHAT_SNIPPETS.length,
        isHeroOrbit: i < ORBIT_CARD_COUNT,
      };
    });
  }, []);

  const sparkConfigs = useMemo(() => {
    return Array.from({ length: ORBIT_CARD_COUNT * SPARKS_PER_CARD }, (_, i) => ({
      cardIdx: Math.floor(i / SPARKS_PER_CARD),
      phase: (i % SPARKS_PER_CARD) / SPARKS_PER_CARD + seeded(i, 19) * 0.12,
      isEmerald: i % 2 === 0,
    }));
  }, []);

  // Stage 3: 48 orbiting encrypted hash particles (InstancedMesh)
  const hashParticleConfigs = useMemo(() => {
    return Array.from({ length: HASH_PARTICLE_COUNT }, (_, i) => ({
      radius: 2.35 + seeded(i, 31) * 3.8,
      speed: (0.14 + seeded(i, 32) * 0.28) * (i % 2 === 0 ? 1 : -1),
      angleOffset: seeded(i, 33) * Math.PI * 2,
      yBase: (seeded(i, 34) - 0.5) * 3.8,
      size: 0.032 + seeded(i, 35) * 0.042,
      phase: seeded(i, 36) * Math.PI * 2,
      isEmerald: i % 3 !== 0,
    }));
  }, []);

  // Global Ambient Layer: 12 matte obsidian prisms/shards along outer edges (Pages 1-4)
  const shardConfigs = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const side = i < 6 ? -1 : 1;
      return {
        baseX: side * (4.2 + seeded(i, 41) * 1.9),
        baseY: (seeded(i, 42) - 0.45) * 4.2,
        baseZ: -2.4 - seeded(i, 43) * 2.4,
        scale: 0.14 + seeded(i, 44) * 0.2,
        phase: seeded(i, 45) * Math.PI * 2,
        rotSpeed: (seeded(i, 46) - 0.5) * 0.45,
      };
    });
  }, []);

  // Set per-instance colors on the InstancedMesh once
  useEffect(() => {
    if (!hashInstancedRef.current) return;
    const emerald = new THREE.Color("#10B981");
    const silver = new THREE.Color("#CBD5E1");
    hashParticleConfigs.forEach((cfg, idx) => {
      hashInstancedRef.current!.setColorAt(idx, cfg.isEmerald ? emerald : silver);
    });
    if (hashInstancedRef.current.instanceColor) {
      hashInstancedRef.current.instanceColor.needsUpdate = true;
    }
  }, [hashParticleConfigs]);

  const tiltEuler = useMemo(() => new THREE.Euler(0.36, 0, -0.16), []);
  const tempVec = useMemo(() => new THREE.Vector3(), []);
  const dummyObj = useMemo(() => new THREE.Object3D(), []);
  const originVec = useMemo(() => new THREE.Vector3(0, 0, 0), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const speed = 1 - Math.exp(-8 * dt);

    smoothP.current = THREE.MathUtils.lerp(
      smoothP.current,
      scrollProgressRef.current,
      speed
    );
    const p = smoothP.current;
    const mx = mouseRef.current.x;
    const my = mouseRef.current.y;

    // Exact Dwell-Plateau Transition Curves
    const t12 = smoothstep(0.16, 0.28, p);
    const t23 = smoothstep(0.44, 0.56, p);
    const t34 = smoothstep(0.74, 0.84, p);

    // ── 1. Dynamic Horizontal Staging ─────────────────────────────────────────
    const isDesktop = state.viewport.width > 8;
    let targetGroupX = 0;
    let targetGroupZ = 0;

    if (isDesktop) {
      targetGroupX = THREE.MathUtils.lerp(1.8, -1.8, t12);
      targetGroupX = THREE.MathUtils.lerp(targetGroupX, 1.7, t23);
      targetGroupX = THREE.MathUtils.lerp(targetGroupX, 0, t34);
    } else {
      targetGroupX = 0;
      targetGroupZ = -1.5;
    }

    if (sceneGroupRef.current) {
      sceneGroupRef.current.position.x = THREE.MathUtils.lerp(
        sceneGroupRef.current.position.x,
        targetGroupX,
        speed
      );
      sceneGroupRef.current.position.z = THREE.MathUtils.lerp(
        sceneGroupRef.current.position.z,
        targetGroupZ,
        speed
      );
    }

    state.camera.position.x = THREE.MathUtils.lerp(state.camera.position.x, mx * 0.32, speed);
    state.camera.position.y = THREE.MathUtils.lerp(state.camera.position.y, 0.15 + my * 0.22, speed);
    state.camera.position.z = THREE.MathUtils.lerp(state.camera.position.z, 7.6, speed);
    state.camera.lookAt(0, 0, 0);

    // ── 2. Stages 1 & 2: Chat Cards + Orbital Funnel (Untouched) ──────────────
    const orbitPositions: THREE.Vector3[] = [];
    if (cardsGroupRef.current) {
      const children = cardsGroupRef.current.children;

      cardConfigs.forEach((cfg, idx) => {
        const mesh = children[idx];
        if (!mesh) return;

        const driftY = Math.sin(t * 0.8 + cfg.phase) * 0.14 * (1 - t12);
        const driftX = Math.cos(t * 0.6 + cfg.phase) * 0.1 * (1 - t12);

        if (cfg.isHeroOrbit) {
          const orbitAngle = cfg.orbitAngleOffset + t * 0.32;
          tempVec
            .set(Math.cos(orbitAngle) * 2.1, Math.sin(orbitAngle) * 0.25, Math.sin(orbitAngle) * 2.1)
            .applyEuler(tiltEuler);

          orbitPositions[idx] = tempVec.clone();

          const px = THREE.MathUtils.lerp(cfg.chaosPos.x + driftX, tempVec.x, t12);
          const py = THREE.MathUtils.lerp(cfg.chaosPos.y + driftY, tempVec.y, t12);
          const pz = THREE.MathUtils.lerp(cfg.chaosPos.z, tempVec.z, t12);

          mesh.position.set(
            THREE.MathUtils.lerp(px, 0, t23),
            THREE.MathUtils.lerp(py, 0, t23),
            THREE.MathUtils.lerp(pz, 0, t23)
          );

          mesh.rotation.x = THREE.MathUtils.lerp(
            cfg.rotX + Math.sin(t * 0.5 + cfg.phase) * 0.08,
            0.08,
            t12
          );
          mesh.rotation.y = THREE.MathUtils.lerp(
            cfg.rotY + Math.cos(t * 0.4 + cfg.phase) * 0.12,
            -Math.cos(orbitAngle) * 0.22,
            t12
          );

          const stageScale = THREE.MathUtils.lerp(0.88, 0.72, t12) * (1 - t23);
          mesh.scale.setScalar(Math.max(0.0001, stageScale));
          mesh.visible = stageScale > 0.008;
        } else {
          mesh.position.set(
            cfg.chaosPos.x + driftX,
            cfg.chaosPos.y + driftY,
            cfg.chaosPos.z
          );
          mesh.rotation.x = cfg.rotX + Math.sin(t * 0.5 + cfg.phase) * 0.08;
          mesh.rotation.y = cfg.rotY + Math.cos(t * 0.4 + cfg.phase) * 0.12;
          const s = (1 - t12) * 0.84;
          mesh.scale.setScalar(Math.max(0.0001, s));
          mesh.visible = s > 0.008;
        }
      });
    }

    const stage2Active = t12 * (1 - t23);
    if (coreGroupRef.current) {
      const s = Math.max(0.0001, stage2Active);
      coreGroupRef.current.scale.setScalar(s);
      coreGroupRef.current.visible = stage2Active > 0.01;
      coreGroupRef.current.rotation.y = t * 0.45;
    }
    if (ringARef.current) {
      ringARef.current.rotation.x = t * 0.75;
      ringARef.current.rotation.y = t * 0.5;
    }
    if (ringBRef.current) {
      ringBRef.current.rotation.x = -t * 0.55;
      ringBRef.current.rotation.z = t * 0.7;
    }

    if (sparksGroupRef.current) {
      sparksGroupRef.current.visible = stage2Active > 0.04;
      const sparkMeshes = sparksGroupRef.current.children;
      sparkConfigs.forEach((sc, idx) => {
        const m = sparkMeshes[idx];
        const src = orbitPositions[sc.cardIdx];
        if (!m || !src) return;
        const streamT = (t * 0.75 + sc.phase) % 1;
        m.position.lerpVectors(src, originVec, streamT);
        const arcScale = Math.sin(streamT * Math.PI) * stage2Active;
        m.scale.setScalar(Math.max(0.0001, arcScale));
      });
    }

    // ── 3. Stage 3 & Stage 4: Vault Cube + Flattened Waist Emerald Ring ───────
    if (vaultGroupRef.current) {
      const rawIn = THREE.MathUtils.clamp((p - 0.44) / 0.12, 0, 1);
      const vaultIn = rawIn > 0 ? easeOutBack(rawIn) : 0;
      const finalScale = THREE.MathUtils.lerp(vaultIn, 0.65, t34);

      vaultGroupRef.current.scale.setScalar(Math.max(0.0001, finalScale));
      vaultGroupRef.current.visible = finalScale > 0.01;

      // Stage 4 Crown positioning: y = +2.3, z = -1.5 (floats above HTML header)
      vaultGroupRef.current.position.y = THREE.MathUtils.lerp(0, 2.3, t34);
      vaultGroupRef.current.position.z = THREE.MathUtils.lerp(0, -1.5, t34);
    }

    if (vaultCubeRef.current) {
      vaultCubeRef.current.rotation.x = 0.32 + Math.sin(t * 0.7) * 0.03;
      vaultCubeRef.current.rotation.y =
        THREE.MathUtils.lerp(-0.78 + Math.sin(t * 0.9) * 0.08, -0.78 + Math.sin(t * 0.6) * 0.14, t34) +
        mx * 0.08;
    }

    // Flatter orbital plane (Math.PI / 2.2) at waist/base so it NEVER clips MANAGEABLE TASKS
    const ringIntensity = t23 * THREE.MathUtils.lerp(2.2 + Math.sin(t * 4) * 0.35, 1.35, t34);
    if (vaultRingRef.current) {
      vaultRingRef.current.rotation.x = Math.PI / 2.2;
      vaultRingRef.current.rotation.z = t * 0.42;
    }
    if (vaultRingMatRef.current) {
      vaultRingMatRef.current.emissiveIntensity = ringIntensity;
    }
    if (vaultLightRef.current) {
      vaultLightRef.current.intensity = t23 * THREE.MathUtils.lerp(2.8, 1.4, t34);
    }

    // ── 4. Stage 3 Geodesic Wireframe Shell + Floor Grid + 48 Hash Particles ──
    if (geoShellRef.current && geoShellMatRef.current) {
      const shellVis = t23 * (1 - t34 * 0.55);
      geoShellRef.current.visible = shellVis > 0.005;
      geoShellRef.current.rotation.y = t * 0.09;
      geoShellRef.current.rotation.x = t * 0.05;
      geoShellMatRef.current.opacity = 0.08 * shellVis;
    }

    // 3D Perspective Data Floor Grid (Stage 3 y=-2.2 -> Stage 4 y=-2.4)
    const material = floorGridRef.current?.material;
    if (material instanceof THREE.ShaderMaterial) {
      material.uniforms.uTime.value = t;
      material.uniforms.uOpacity.value = t23;
      material.uniforms.uGlowCenter.value.set(
        sceneGroupRef.current?.position.x ?? 0,
        THREE.MathUtils.lerp(0, -1.5, t34)
      );
    }
    if (floorGridRef.current) {
      floorGridRef.current.visible = t23 > 0.005;
      floorGridRef.current.position.y = THREE.MathUtils.lerp(-2.2, -2.4, t34);
    }

    // 48 Roaming Emerald & Silver Hash Particles — continuous across Pages 1-4!
    if (hashInstancedRef.current) {
      hashInstancedRef.current.visible = true;
      const groupX = sceneGroupRef.current ? sceneGroupRef.current.position.x : 0;
      const depthBoost = THREE.MathUtils.lerp(-2.2, -0.8, t23);
      const visScale = THREE.MathUtils.lerp(0.72, 1.0, t23);

      hashParticleConfigs.forEach((cfg, idx) => {
        const ang = cfg.angleOffset + t * cfg.speed;
        const spreadR = THREE.MathUtils.lerp(cfg.radius + 1.15, cfg.radius, t23);
        const x = Math.cos(ang) * spreadR + groupX * 0.35;
        const y = cfg.yBase + Math.sin(t * 0.9 + cfg.phase) * 0.22;
        const z = Math.sin(ang) * spreadR * 0.55 + depthBoost;

        // Soften behind active text column so readability stays razor sharp
        const behindText =
          (p < 0.22 && x < -0.5) ||
          (p >= 0.22 && p < 0.5 && x > 0.5) ||
          (p >= 0.5 && p < 0.78 && x < -0.5);
        const textSoften = behindText ? 0.45 : 1.0;

        dummyObj.position.set(x, y, z);
        dummyObj.rotation.set(t * 0.6 + cfg.phase, t * 0.4, 0);
        dummyObj.scale.setScalar(cfg.size * visScale * textSoften);
        dummyObj.updateMatrix();
        hashInstancedRef.current!.setMatrixAt(idx, dummyObj.matrix);
      });
      hashInstancedRef.current.instanceMatrix.needsUpdate = true;
    }

    // ── 5. Stage 4: 3 Curved Data Beams + Travelling Pulses + Edge Shards ─────
    if (beamsGroupRef.current) {
      beamsGroupRef.current.visible = t34 > 0.01;
      beamConfigs.forEach((b) => {
        b.material.opacity = 0.28 * t34;
      });
    }

    if (beamPulsesRef.current) {
      beamPulsesRef.current.visible = t34 > 0.02;
      if (t34 > 0.02) {
        const pulseMeshes = beamPulsesRef.current.children;
        beamConfigs.forEach((b, cIdx) => {
          for (let j = 0; j < BEAM_PULSES_PER_CURVE; j++) {
            const mesh = pulseMeshes[cIdx * BEAM_PULSES_PER_CURVE + j];
            if (!mesh) continue;
            const u = (t * 0.55 + j / BEAM_PULSES_PER_CURVE + cIdx * 0.17) % 1;
            b.curve.getPointAt(u, tempVec);
            mesh.position.copy(tempVec);
            const s = Math.sin(u * Math.PI) * t34;
            mesh.scale.setScalar(Math.max(0.0001, s));
          }
        });
      }
    }

    // Global Ambient Floating Matte Obsidian Prisms/Shards — continuous across Pages 1-4!
    if (shardsGroupRef.current) {
      shardsGroupRef.current.visible = true;
      const children = shardsGroupRef.current.children;
      const zShift = THREE.MathUtils.lerp(-1.2, 0.4, t34);
      const scaleMult = THREE.MathUtils.lerp(0.85, 1.0, t34);
      shardConfigs.forEach((sc, idx) => {
        const m = children[idx];
        if (!m) return;
        m.position.set(
          sc.baseX + mx * 0.35,
          sc.baseY + Math.sin(t * 0.8 + sc.phase) * 0.25 + my * 0.25,
          sc.baseZ + zShift
        );
        m.rotation.set(t * sc.rotSpeed + sc.phase, t * 0.35 + sc.phase, 0);
        m.scale.setScalar(sc.scale * scaleMult);
      });
    }
  });

  return (
    <>
      <color attach="background" args={["#070708"]} />
      <fog attach="fog" args={["#070708", 9.5, 22]} />

      {/* Restrained studio lighting */}
      <ambientLight intensity={0.28} />
      <directionalLight position={[5, 8, 6]} intensity={1.15} color="#ffffff" />
      <directionalLight position={[-6, 3, -5]} intensity={0.65} color="#a1a1aa" />
      <spotLight position={[0, 7, 5]} angle={0.45} penumbra={1} intensity={0.75} color="#e4e4e7" />

      <Environment preset="studio" />

      {/* Stage 3 & 4: Full-Viewport Scrolling 3D Perspective Floor Grid */}
      <mesh
        ref={floorGridRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -2.2, 0]}
        material={floorGridMaterial}
        visible={false}
      >
        <planeGeometry args={[28, 22]} />
      </mesh>

      {/* Global Continuous Ambient Layer: 48 Roaming Emerald & Silver Hash Particles */}
      <instancedMesh
        ref={hashInstancedRef}
        args={[undefined, undefined, HASH_PARTICLE_COUNT]}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>

      {/* Stage 4: 3 Curved Data Beams (Crown Vault -> Task / Memory / Draft Cards) */}
      <group ref={beamsGroupRef} visible={false}>
        {beamConfigs.map((b, i) => (
          <mesh key={`beam-${i}`} geometry={b.geometry} material={b.material} />
        ))}
      </group>

      {/* Stage 4: Travelling Emissive Energy Pulses along the 3 Beams */}
      <group ref={beamPulsesRef} visible={false}>
        {beamConfigs.map((b, cIdx) =>
          Array.from({ length: BEAM_PULSES_PER_CURVE }, (_, j) => (
            <mesh key={`pulse-${cIdx}-${j}`}>
              <sphereGeometry args={[0.055, 10, 10]} />
              <meshStandardMaterial
                color={b.color}
                emissive={b.color}
                emissiveIntensity={3.2}
                roughness={0.15}
              />
            </mesh>
          ))
        )}
      </group>

      {/* Global Continuous Ambient Layer: 12 Matte Obsidian Geometric Prisms/Shards */}
      <group ref={shardsGroupRef}>
        {shardConfigs.map((sc, i) => (
          <mesh key={`shard-${i}`} position={[sc.baseX, sc.baseY, sc.baseZ]}>
            <octahedronGeometry args={[1, 0]} />
            <meshPhysicalMaterial
              color="#11131A"
              roughness={0.32}
              metalness={0.55}
              clearcoat={0.35}
              transparent
              opacity={0.78}
            />
          </mesh>
        ))}
      </group>

      {/* Master Staged Group */}
      <group ref={sceneGroupRef}>
        {/* 24 Procedural 3D Chat Cards (Stages 1 & 2) */}
        <group ref={cardsGroupRef}>
          {cardConfigs.map((cfg, i) => (
            <mesh
              key={`chat-card-${i}`}
              position={cfg.chaosPos}
              material={cardMaterialSets.sets[cfg.snippetIdx]}
            >
              <boxGeometry args={[1.6, 0.8, 0.04]} />
            </mesh>
          ))}
        </group>

        {/* Stage 2: Streaming Data-Spark Particles */}
        <group ref={sparksGroupRef} visible={false}>
          {sparkConfigs.map((sc, i) => (
            <mesh key={`spark-${i}`}>
              <sphereGeometry args={[0.036, 10, 10]} />
              <meshStandardMaterial
                color={sc.isEmerald ? "#10B981" : "#818CF8"}
                emissive={sc.isEmerald ? "#10B981" : "#818CF8"}
                emissiveIntensity={2.6}
                roughness={0.2}
              />
            </mesh>
          ))}
        </group>

        {/* Stage 2: Crystal Octahedron Core + Dual Gyroscope Rings */}
        <group ref={coreGroupRef} scale={0.0001} visible={false}>
          <mesh>
            <octahedronGeometry args={[0.58, 0]} />
            <meshPhysicalMaterial
              color="#1e1b4b"
              emissive="#6366F1"
              emissiveIntensity={0.65}
              roughness={0.12}
              metalness={0.25}
              transmission={0.55}
              thickness={0.7}
            />
          </mesh>
          <mesh ref={ringARef}>
            <torusGeometry args={[1.15, 0.018, 16, 96]} />
            <meshStandardMaterial
              color="#818CF8"
              emissive="#6366F1"
              emissiveIntensity={0.6}
              metalness={0.85}
              roughness={0.2}
            />
          </mesh>
          <mesh ref={ringBRef}>
            <torusGeometry args={[1.45, 0.014, 16, 96]} />
            <meshStandardMaterial
              color="#10B981"
              emissive="#10B981"
              emissiveIntensity={0.55}
              metalness={0.85}
              roughness={0.2}
            />
          </mesh>
          <pointLight color="#6366F1" intensity={1.8} distance={5} />
        </group>

        {/* Stage 3 & Stage 4: Labeled Vault Cube + Waist Emerald Ring + Geodesic Wireframe Shell */}
        <group ref={vaultGroupRef} scale={0.0001} visible={false}>
          <mesh ref={vaultCubeRef} material={vaultMaterials}>
            <boxGeometry args={[2.3, 2.3, 2.3]} />
          </mesh>

          {/* Flattened waist-orbit emerald ring (radius 2.6, Math.PI / 2.2) */}
          <mesh ref={vaultRingRef} position={[0, -0.35, 0]}>
            <torusGeometry args={[2.6, 0.024, 16, 96]} />
            <meshStandardMaterial
              ref={vaultRingMatRef}
              color="#10B981"
              emissive="#10B981"
              emissiveIntensity={0}
              roughness={0.2}
              metalness={0.5}
            />
          </mesh>

          {/* Faint Geodesic Wireframe Sphere (radius 3.2) */}
          <mesh ref={geoShellRef} visible={false}>
            <icosahedronGeometry args={[3.2, 2]} />
            <meshBasicMaterial
              ref={geoShellMatRef}
              color="#10B981"
              wireframe
              transparent
              opacity={0}
              depthWrite={false}
            />
          </mesh>

          <pointLight ref={vaultLightRef} color="#10B981" intensity={0} distance={7} />
        </group>
      </group>

      <ContactShadows
        position={[0, -2.5, 0]}
        opacity={0.35}
        scale={16}
        blur={2.6}
        far={5}
      />
    </>
  );
}

export default function TwinScene3D({ scrollProgressRef, mouseRef }: TwinScene3DProps) {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, 0.15, 7.6], fov: 38 }}
      gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
      className="w-full h-full"
    >
      <Choreography scrollProgressRef={scrollProgressRef} mouseRef={mouseRef} />
    </Canvas>
  );
}
