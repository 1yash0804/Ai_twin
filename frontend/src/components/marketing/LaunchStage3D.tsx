"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";

interface LaunchStage3DProps {
  boosted?: boolean;
}

function seeded(i: number, salt: number): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const HASH_COUNT = 36;

const PORTAL_GRID_VERTEX = `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const PORTAL_GRID_FRAGMENT = `
  uniform float uTime;
  uniform float uBoost;
  uniform vec2 uGlowCenter;
  varying vec3 vWorldPos;

  void main() {
    vec2 coord = vec2(vWorldPos.x, vWorldPos.z - uTime * (0.65 + uBoost * 0.55)) * 1.1;
    vec2 grid = abs(fract(coord - 0.5) - 0.5) / fwidth(coord);
    float line = 1.0 - min(min(grid.x, grid.y), 1.0);

    float distCenter = length(vWorldPos.xz * vec2(0.085, 0.11));
    float radialFade = smoothstep(1.0, 0.12, distCenter);

    float portalDist = length(vWorldPos.xz - uGlowCenter);
    float emeraldGlow = exp(-portalDist * (0.42 - uBoost * 0.08));

    vec3 baseLine = mix(vec3(0.32, 0.36, 0.44), vec3(0.06, 0.73, 0.51), emeraldGlow * 0.9);
    vec3 color = baseLine * line * 0.58 + vec3(0.06, 0.73, 0.51) * emeraldGlow * (0.18 + uBoost * 0.16);
    float alpha = (line * 0.38 + emeraldGlow * 0.22) * radialFade;

    gl_FragColor = vec4(color, alpha);
  }
`;

function PortalScene({ boosted = false }: { boosted: boolean }) {
  const floorMeshRef = useRef<THREE.Mesh>(null);
  const portalGroupRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const cageRef = useRef<THREE.Mesh>(null);
  const ringEmeraldRef = useRef<THREE.Mesh>(null);
  const ringIrisRef = useRef<THREE.Mesh>(null);
  const ringAmberRef = useRef<THREE.Mesh>(null);
  const ringEmeraldMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const ringIrisMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const emeraldLightRef = useRef<THREE.PointLight>(null);
  const hashRef = useRef<THREE.InstancedMesh>(null);

  const smoothBoost = useRef(0);

  const floorMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uBoost: { value: 0 },
        uGlowCenter: { value: new THREE.Vector2(1.65, 0) },
      },
      vertexShader: PORTAL_GRID_VERTEX,
      fragmentShader: PORTAL_GRID_FRAGMENT,
    });
  }, []);

  useEffect(() => {
    return () => {
      floorMaterial.dispose();
    };
  }, [floorMaterial]);

  const hashConfigs = useMemo(() => {
    return Array.from({ length: HASH_COUNT }, (_, i) => ({
      radius: 2.15 + seeded(i, 11) * 2.25,
      speed: (0.16 + seeded(i, 12) * 0.26) * (i % 2 === 0 ? 1 : -1),
      angleOffset: seeded(i, 13) * Math.PI * 2,
      yBase: (seeded(i, 14) - 0.5) * 2.8,
      size: 0.032 + seeded(i, 15) * 0.042,
      phase: seeded(i, 16) * Math.PI * 2,
      colorIdx: i % 3,
    }));
  }, []);

  useEffect(() => {
    if (!hashRef.current) return;
    const palette = [
      new THREE.Color("#10B981"),
      new THREE.Color("#818CF8"),
      new THREE.Color("#CBD5E1"),
    ];
    hashConfigs.forEach((cfg, idx) => {
      hashRef.current!.setColorAt(idx, palette[cfg.colorIdx]);
    });
    if (hashRef.current.instanceColor) {
      hashRef.current.instanceColor.needsUpdate = true;
    }
  }, [hashConfigs]);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const lerpSpeed = 1 - Math.exp(-6 * dt);

    smoothBoost.current = THREE.MathUtils.lerp(
      smoothBoost.current,
      boosted ? 1 : 0,
      lerpSpeed
    );
    const b = smoothBoost.current;
    const speedMult = 1 + b * 0.95;

    const isWide = state.viewport.width > 7.5;
    const targetX = isWide ? 1.65 : 0;
    const targetY = isWide ? 0.28 : 0.1;
    const targetZ = isWide ? 0 : -1.2;

    if (portalGroupRef.current) {
      portalGroupRef.current.position.x = THREE.MathUtils.lerp(
        portalGroupRef.current.position.x,
        targetX + state.pointer.x * 0.28,
        lerpSpeed
      );
      portalGroupRef.current.position.y = THREE.MathUtils.lerp(
        portalGroupRef.current.position.y,
        targetY + Math.sin(t * 0.85) * 0.12 + state.pointer.y * 0.18,
        lerpSpeed
      );
      portalGroupRef.current.position.z = THREE.MathUtils.lerp(
        portalGroupRef.current.position.z,
        targetZ,
        lerpSpeed
      );
      portalGroupRef.current.rotation.y += dt * 0.12 * speedMult;
    }

    if (coreRef.current) {
      coreRef.current.rotation.y += dt * 0.28 * speedMult;
      coreRef.current.rotation.x = THREE.MathUtils.lerp(
        coreRef.current.rotation.x,
        0.24 + state.pointer.y * 0.16,
        lerpSpeed
      );
    }

    if (cageRef.current) {
      cageRef.current.rotation.y -= dt * 0.16 * speedMult;
      cageRef.current.rotation.z += dt * 0.08 * speedMult;
    }

    if (ringEmeraldRef.current) {
      ringEmeraldRef.current.rotation.z += dt * 0.42 * speedMult;
    }
    if (ringIrisRef.current) {
      ringIrisRef.current.rotation.z -= dt * 0.3 * speedMult;
      ringIrisRef.current.rotation.x = Math.PI / 2.75 + Math.sin(t * 0.4) * 0.08;
    }
    if (ringAmberRef.current) {
      ringAmberRef.current.rotation.y += dt * 0.24 * speedMult;
    }

    if (ringEmeraldMatRef.current) {
      ringEmeraldMatRef.current.emissiveIntensity =
        1.45 + Math.sin(t * 2.4) * 0.22 + b * 0.9;
    }
    if (ringIrisMatRef.current) {
      ringIrisMatRef.current.emissiveIntensity = 0.85 + b * 0.45;
    }
    if (emeraldLightRef.current) {
      emeraldLightRef.current.intensity = 2.4 + b * 1.4;
    }

    const mat = floorMeshRef.current?.material;
    if (mat instanceof THREE.ShaderMaterial) {
      mat.uniforms.uTime.value = t;
      mat.uniforms.uBoost.value = b;
      mat.uniforms.uGlowCenter.value.set(
        portalGroupRef.current ? portalGroupRef.current.position.x : targetX,
        targetZ
      );
    }

    if (hashRef.current) {
      const originX = portalGroupRef.current ? portalGroupRef.current.position.x : targetX;
      const originZ = portalGroupRef.current ? portalGroupRef.current.position.z : targetZ;
      hashConfigs.forEach((cfg, idx) => {
        const ang = cfg.angleOffset + t * cfg.speed * speedMult;
        const x = originX + Math.cos(ang) * cfg.radius;
        const y = cfg.yBase + Math.sin(t * 0.9 + cfg.phase) * 0.2;
        const z = originZ + Math.sin(ang) * cfg.radius * 0.52;
        dummy.position.set(x, y, z);
        dummy.rotation.set(t * 0.5 + cfg.phase, t * 0.35, 0);
        dummy.scale.setScalar(cfg.size * (1 + b * 0.25));
        dummy.updateMatrix();
        hashRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      hashRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <color attach="background" args={["#070708"]} />
      <fog attach="fog" args={["#070708", 8.5, 20]} />

      <ambientLight intensity={0.34} />
      <directionalLight position={[5, 7, 5]} intensity={1.15} color="#ffffff" />
      <directionalLight position={[-5, 3, -4]} intensity={0.55} color="#94A3B8" />
      <pointLight
        ref={emeraldLightRef}
        position={[2.2, 0.8, 2.2]}
        intensity={2.4}
        color="#10B981"
        distance={9}
      />
      <pointLight
        position={[-2.5, 1.8, 1.5]}
        intensity={1.35}
        color="#818CF8"
        distance={9}
      />

      {/* Scrolling 3D Perspective Floor Grid */}
      <mesh
        ref={floorMeshRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -2.1, 0]}
        material={floorMaterial}
      >
        <planeGeometry args={[28, 22]} />
      </mesh>

      {/* Right-staged Obsidian Vault Portal */}
      <group ref={portalGroupRef} position={[1.65, 0.28, 0]}>
        <mesh ref={coreRef}>
          <octahedronGeometry args={[1.18, 0]} />
          <meshStandardMaterial
            color="#0D1018"
            metalness={0.78}
            roughness={0.22}
          />
        </mesh>

        <mesh ref={cageRef} scale={1.16}>
          <octahedronGeometry args={[1.18, 1]} />
          <meshBasicMaterial
            color="#818CF8"
            wireframe
            transparent
            opacity={0.18}
          />
        </mesh>

        {/* Emerald precision gyroscope ring */}
        <mesh ref={ringEmeraldRef} rotation={[Math.PI / 2.2, 0.16, 0]}>
          <torusGeometry args={[1.92, 0.016, 16, 96]} />
          <meshStandardMaterial
            ref={ringEmeraldMatRef}
            color="#10B981"
            emissive="#10B981"
            emissiveIntensity={1.45}
            metalness={0.6}
            roughness={0.2}
          />
        </mesh>

        {/* Iris gyroscope ring */}
        <mesh ref={ringIrisRef} rotation={[Math.PI / 2.75, -0.38, 0]}>
          <torusGeometry args={[2.28, 0.012, 16, 96]} />
          <meshStandardMaterial
            ref={ringIrisMatRef}
            color="#818CF8"
            emissive="#818CF8"
            emissiveIntensity={0.85}
            metalness={0.7}
            roughness={0.2}
          />
        </mesh>

        {/* Subtle amber accent ring */}
        <mesh ref={ringAmberRef} rotation={[Math.PI / 3.4, 0.62, 0.2]}>
          <torusGeometry args={[2.6, 0.008, 12, 96]} />
          <meshStandardMaterial
            color="#F59E0B"
            emissive="#F59E0B"
            emissiveIntensity={0.55}
            metalness={0.75}
            roughness={0.25}
          />
        </mesh>
      </group>

      {/* 36 Instanced Orbiting Hash Cubes */}
      <instancedMesh ref={hashRef} args={[undefined, undefined, HASH_COUNT]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </>
  );
}

export default function LaunchStage3D({ boosted = false }: LaunchStage3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [hasEntered, setHasEntered] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      const raf = requestAnimationFrame(() => {
        setVisible(true);
        setHasEntered(true);
      });
      return () => cancelAnimationFrame(raf);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const isIntersecting = entries.some((entry) => entry.isIntersecting);
        setVisible(isIntersecting);
        if (isIntersecting) {
          setHasEntered(true);
        }
      },
      { rootMargin: "240px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-0 transition-all duration-1000 ease-out ${
        hasEntered ? "opacity-100 scale-100" : "opacity-0 scale-[1.03]"
      }`}
    >
      <Canvas
        frameloop={visible ? "always" : "never"}
        dpr={[1, 1.5]}
        camera={{ position: [0, 0.25, 6.8], fov: 40 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      >
        <PortalScene boosted={boosted} />
      </Canvas>
    </div>
  );
}
