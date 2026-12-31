"use client";

import { useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float } from "@react-three/drei";

function seeded(i: number, salt: number): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function VaultMonolithScene() {
  const monolithRef = useRef<THREE.Group>(null);
  const ringARef = useRef<THREE.Mesh>(null);
  const ringBRef = useRef<THREE.Mesh>(null);
  const starsRef = useRef<THREE.Group>(null);

  const stars = useMemo(() => {
    const palette = ["#10B981", "#818CF8", "#CBD5E1"];
    return Array.from({ length: 34 }, (_, i) => ({
      x: (seeded(i, 1) - 0.5) * 11,
      y: (seeded(i, 2) - 0.5) * 7,
      z: -1.5 - seeded(i, 3) * 4,
      s: 0.025 + seeded(i, 4) * 0.035,
      color: palette[i % palette.length],
    }));
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (monolithRef.current) {
      monolithRef.current.rotation.y += dt * 0.22;
      monolithRef.current.rotation.x = THREE.MathUtils.lerp(
        monolithRef.current.rotation.x,
        0.22 + state.pointer.y * 0.16,
        0.05
      );
      monolithRef.current.position.x = THREE.MathUtils.lerp(
        monolithRef.current.position.x,
        state.pointer.x * 0.35,
        0.05
      );
    }
    if (ringARef.current) {
      ringARef.current.rotation.z += dt * 0.3;
    }
    if (ringBRef.current) {
      ringBRef.current.rotation.z -= dt * 0.22;
    }
    if (starsRef.current) {
      starsRef.current.rotation.y += dt * 0.04;
    }
  });

  return (
    <>
      <ambientLight intensity={0.35} />
      <directionalLight position={[4, 6, 4]} intensity={1.1} color="#ffffff" />
      <pointLight position={[0, 0, 2]} intensity={1.6} color="#10B981" distance={8} />
      <pointLight position={[-3, 2, 1]} intensity={1.2} color="#818CF8" distance={8} />

      <Float speed={1.4} rotationIntensity={0.2} floatIntensity={0.35}>
        <group ref={monolithRef} scale={1.15}>
          <mesh>
            <octahedronGeometry args={[1.35, 0]} />
            <meshStandardMaterial
              color="#0D1018"
              metalness={0.75}
              roughness={0.22}
            />
          </mesh>
          <mesh scale={1.08}>
            <octahedronGeometry args={[1.35, 1]} />
            <meshBasicMaterial
              color="#818CF8"
              wireframe
              transparent
              opacity={0.13}
            />
          </mesh>
          <mesh ref={ringARef} rotation={[Math.PI / 2.2, 0.2, 0]}>
            <torusGeometry args={[2.15, 0.014, 16, 96]} />
            <meshStandardMaterial
              color="#10B981"
              emissive="#10B981"
              emissiveIntensity={1.2}
            />
          </mesh>
          <mesh ref={ringBRef} rotation={[Math.PI / 2.8, -0.35, 0]}>
            <torusGeometry args={[2.55, 0.01, 16, 96]} />
            <meshStandardMaterial
              color="#818CF8"
              emissive="#818CF8"
              emissiveIntensity={0.8}
            />
          </mesh>
        </group>
      </Float>

      <group ref={starsRef}>
        {stars.map((st, idx) => (
          <mesh key={idx} position={[st.x, st.y, st.z]}>
            <boxGeometry args={[st.s, st.s, st.s]} />
            <meshBasicMaterial color={st.color} />
          </mesh>
        ))}
      </group>
    </>
  );
}

export default function AuthVaultBackdrop3D() {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 opacity-75">
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 0, 6.2], fov: 42 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      >
        <VaultMonolithScene />
      </Canvas>
    </div>
  );
}
