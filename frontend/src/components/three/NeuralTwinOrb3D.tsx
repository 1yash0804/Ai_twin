"use client";

import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, MeshDistortMaterial } from "@react-three/drei";

interface OrbSceneProps {
  active: boolean;
  hovered: boolean;
  nodeCount: number;
}

function OrbScene({ active, hovered, nodeCount }: OrbSceneProps) {
  const groupRef = useRef<THREE.Group>(null);
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const ring3Ref = useRef<THREE.Mesh>(null);
  const satellitesRef = useRef<THREE.Group>(null);

  const clampedCount = Math.max(6, Math.min(22, nodeCount || 10));

  const satellites = useMemo(() => {
    const colors = ["#10B981", "#818CF8", "#F59E0B", "#38BDF8"];
    return Array.from({ length: clampedCount }, (_, i) => {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / clampedCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const r = 1.65 + (i % 3) * 0.22;
      return {
        x: r * Math.sin(phi) * Math.cos(theta),
        y: r * Math.cos(phi) * 0.78,
        z: r * Math.sin(phi) * Math.sin(theta),
        color: colors[i % colors.length],
        size: 0.042 + (i % 3) * 0.012,
        phase: i * 0.7,
      };
    });
  }, [clampedCount]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const mult = active ? 2.8 : hovered ? 1.55 : 1.0;

    if (groupRef.current) {
      groupRef.current.rotation.y += dt * 0.35 * mult;
      groupRef.current.rotation.x = THREE.MathUtils.lerp(
        groupRef.current.rotation.x,
        state.pointer.y * 0.25,
        0.08
      );
      groupRef.current.rotation.z = THREE.MathUtils.lerp(
        groupRef.current.rotation.z,
        -state.pointer.x * 0.2,
        0.08
      );
    }

    if (ring1Ref.current) {
      ring1Ref.current.rotation.x += dt * 0.75 * mult;
      ring1Ref.current.rotation.y += dt * 0.45 * mult;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.x -= dt * 0.55 * mult;
      ring2Ref.current.rotation.z += dt * 0.65 * mult;
    }
    if (ring3Ref.current) {
      ring3Ref.current.rotation.y -= dt * 0.5 * mult;
      ring3Ref.current.rotation.z -= dt * 0.35 * mult;
    }

    if (satellitesRef.current) {
      satellitesRef.current.rotation.y = -t * 0.24 * mult;
      satellitesRef.current.children.forEach((child, idx) => {
        const sat = satellites[idx];
        if (!sat) return;
        const pulse = 0.85 + Math.sin(t * 2.5 + sat.phase) * 0.25;
        child.scale.setScalar(pulse);
      });
    }
  });

  return (
    <>
      <ambientLight intensity={0.45} />
      <directionalLight position={[4, 5, 5]} intensity={1.5} color="#ffffff" />
      <pointLight
        position={[0, 0, 2]}
        intensity={active ? 3.2 : 1.8}
        color={active ? "#10B981" : "#818CF8"}
        distance={7}
      />

      <Float speed={2} rotationIntensity={0.2} floatIntensity={0.35}>
        <group ref={groupRef}>
          {/* Inner plasma core */}
          <mesh>
            <icosahedronGeometry args={[0.72, 4]} />
            <MeshDistortMaterial
              color={active ? "#10B981" : "#6366F1"}
              emissive={active ? "#059669" : "#4338CA"}
              emissiveIntensity={active ? 1.15 : 0.65}
              roughness={0.18}
              metalness={0.45}
              distort={active ? 0.42 : 0.24}
              speed={active ? 4.5 : 2.0}
            />
          </mesh>

          {/* Outer faceted wireframe cage */}
          <mesh scale={1.18}>
            <icosahedronGeometry args={[0.75, 1]} />
            <meshBasicMaterial
              color={active ? "#34D399" : "#A5B4FC"}
              wireframe
              transparent
              opacity={0.26}
            />
          </mesh>

          {/* 3 Precision Gyroscope Rings */}
          <mesh ref={ring1Ref}>
            <torusGeometry args={[1.22, 0.018, 16, 96]} />
            <meshStandardMaterial
              color="#818CF8"
              emissive="#818CF8"
              emissiveIntensity={0.8}
              metalness={0.85}
              roughness={0.2}
            />
          </mesh>
          <mesh ref={ring2Ref}>
            <torusGeometry args={[1.44, 0.015, 16, 96]} />
            <meshStandardMaterial
              color="#10B981"
              emissive="#10B981"
              emissiveIntensity={0.85}
              metalness={0.85}
              roughness={0.2}
            />
          </mesh>
          <mesh ref={ring3Ref} rotation={[Math.PI / 2.4, 0.3, 0]}>
            <torusGeometry args={[1.64, 0.011, 16, 96]} />
            <meshStandardMaterial
              color="#F59E0B"
              emissive="#F59E0B"
              emissiveIntensity={0.5}
              metalness={0.85}
              roughness={0.25}
            />
          </mesh>

          {/* Orbiting Memory & Task Nodes */}
          <group ref={satellitesRef}>
            {satellites.map((s, idx) => (
              <mesh key={idx} position={[s.x, s.y, s.z]}>
                <sphereGeometry args={[s.size, 12, 12]} />
                <meshStandardMaterial
                  color={s.color}
                  emissive={s.color}
                  emissiveIntensity={2.2}
                />
              </mesh>
            ))}
          </group>
        </group>
      </Float>
    </>
  );
}

export default function NeuralTwinOrb3D({
  active = false,
  nodeCount = 12,
  className = "h-44 w-full",
}: {
  active?: boolean;
  nodeCount?: number;
  className?: string;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`relative select-none ${className}`}
    >
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 0, 4.4], fov: 42 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      >
        <OrbScene active={active} hovered={hovered} nodeCount={nodeCount} />
      </Canvas>
    </div>
  );
}
