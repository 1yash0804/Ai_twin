"use client";

import { useDarkMode } from "@/components/ThemeProvider";

import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { Line, OrbitControls } from "@react-three/drei";
import { Check, Copy, Lock, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import type { Memory } from "@/lib/api";

function parseTag(text: string): { tag: string; body: string } {
  const match = text.match(/^\[([A-Z_]+)\]\s*([\s\S]+)/);
  if (match) return { tag: match[1], body: match[2] };
  return { tag: "MEMORY", body: text };
}

const TAG_HEX: Record<string, string> = {
  GOAL: "#0369a1",
  PREFERENCE: "#a34d00",
  PERSONAL_FACT: "#047857",
  COMMITMENT: "#be123c",
  MEMORY: "#0369a1",
};

const TAG_LABEL: Record<string, string> = {
  GOAL: "Goal",
  PREFERENCE: "Preference",
  PERSONAL_FACT: "Personal Fact",
  COMMITMENT: "Commitment",
  MEMORY: "Memory",
};

type NodeItem = {
  memory: Memory;
  tag: string;
  body: string;
  color: string;
  pos: [number, number, number];
};

function ConstellationScene({
  nodes,
  selectedId,
  onSelect,
}: {
  nodes: NodeItem[];
  selectedId: number | null;
  onSelect: (node: NodeItem) => void;
}) {
  const dark = useDarkMode();
  const coreRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const [hoveredId, setHoveredId] = useState<number | null>(null);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (coreRef.current) {
      coreRef.current.rotation.y += dt * 0.45;
      coreRef.current.rotation.x += dt * 0.2;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z += dt * 0.35;
      ringRef.current.rotation.x =
        Math.PI / 2.3 + Math.sin(state.clock.elapsedTime * 0.6) * 0.08;
    }
  });

  // Connect nearby nodes of the same category for constellation depth
  const categoryLinks = useMemo(() => {
    const pairs: Array<[[number, number, number], [number, number, number], string]> = [];
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        if (nodes[i].tag === nodes[j].tag && pairs.length < 36) {
          pairs.push([nodes[i].pos, nodes[j].pos, nodes[i].color]);
          break;
        }
      }
    }
    return pairs;
  }, [nodes]);

  return (
    <>
      <color attach="background" args={[dark ? "#101c2c" : "#eaf7ff"]} />
      <fog attach="fog" args={[dark ? "#101c2c" : "#eaf7ff", 7, 17]} />
      <ambientLight intensity={0.45} />
      <directionalLight position={[5, 7, 5]} intensity={1.2} color="#ffffff" />
      <pointLight position={[0, 0, 0]} intensity={2.4} color="#0369a1" distance={9} />

      {/* Central AI Twin Core */}
      <mesh ref={coreRef}>
        <octahedronGeometry args={[0.42, 0]} />
        <meshStandardMaterial
          color="#0369a1"
          emissive="#6366F1"
          emissiveIntensity={1.2}
          metalness={0.6}
          roughness={0.2}
        />
      </mesh>
      <mesh ref={ringRef}>
        <torusGeometry args={[0.78, 0.012, 16, 80]} />
        <meshStandardMaterial
          color="#047857"
          emissive="#047857"
          emissiveIntensity={1.1}
        />
      </mesh>

      {/* Radial neural filaments from core -> each memory node */}
      {nodes.map((n) => {
        const isSelected = selectedId === n.memory.id;
        return (
          <Line
            key={`core-line-${n.memory.id}`}
            points={[[0, 0, 0], n.pos]}
            color={isSelected ? "#111827" : n.color}
            lineWidth={isSelected ? 1.8 : 0.8}
            transparent
            opacity={isSelected ? 0.65 : 0.18}
          />
        );
      })}

      {/* Intra-category constellation filaments */}
      {categoryLinks.map(([a, b, col], idx) => (
        <Line
          key={`cat-line-${idx}`}
          points={[a, b]}
          color={col}
          lineWidth={0.7}
          transparent
          opacity={0.14}
        />
      ))}

      {/* Memory Star Nodes */}
      {nodes.map((n) => {
        const isSelected = selectedId === n.memory.id;
        const isHovered = hoveredId === n.memory.id;
        const scale = isSelected ? 1.65 : isHovered ? 1.35 : 1.0;

        return (
          <group key={n.memory.id} position={n.pos}>
            <mesh
              scale={scale}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(n);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHoveredId(n.memory.id);
                document.body.style.cursor = "pointer";
              }}
              onPointerOut={() => {
                setHoveredId(null);
                document.body.style.cursor = "auto";
              }}
            >
              <sphereGeometry args={[0.14, 20, 20]} />
              <meshStandardMaterial
                color={n.color}
                emissive={n.color}
                emissiveIntensity={isSelected ? 2.8 : isHovered ? 2.1 : 1.35}
                roughness={0.2}
                metalness={0.2}
              />
            </mesh>
            {/* Outer halo ring when selected or hovered */}
            {(isSelected || isHovered) && (
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.22, 0.26, 32]} />
                <meshBasicMaterial
                  color="#111827"
                  side={THREE.DoubleSide}
                  transparent
                  opacity={0.75}
                />
              </mesh>
            )}
          </group>
        );
      })}

      <OrbitControls
        enablePan={false}
        minDistance={3.2}
        maxDistance={10.5}
        autoRotate={selectedId === null}
        autoRotateSpeed={0.55}
        enableDamping
        dampingFactor={0.06}
      />
    </>
  );
}

export default function MemoryConstellation3D({
  memories,
  onDelete,
}: {
  memories: Memory[];
  onDelete: (memory: Memory) => void;
}) {
  const nodes = useMemo<NodeItem[]>(() => {
    const count = memories.length;
    return memories.map((m, i) => {
      const { tag, body } = parseTag(m.text);
      const color = TAG_HEX[tag] ?? TAG_HEX.MEMORY;
      const phi = Math.acos(1 - (2 * (i + 0.5)) / Math.max(count, 1));
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const r = 2.15 + (i % 3) * 0.55;
      return {
        memory: m,
        tag,
        body,
        color,
        pos: [
          Number((r * Math.sin(phi) * Math.cos(theta)).toFixed(3)),
          Number((r * Math.cos(phi) * 0.82).toFixed(3)),
          Number((r * Math.sin(phi) * Math.sin(theta)).toFixed(3)),
        ],
      };
    });
  }, [memories]);

  const [selectedId, setSelectedId] = useState<number | null>(
    nodes[0]?.memory.id ?? null
  );
  const [copied, setCopied] = useState(false);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.memory.id === selectedId) ?? nodes[0] ?? null,
    [nodes, selectedId]
  );

  const handleCopy = () => {
    if (!selectedNode) return;
    navigator.clipboard?.writeText(selectedNode.body).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="relative w-full h-[540px] rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-lg">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 1.1, 6.2], fov: 44 }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
      >
        <ConstellationScene
          nodes={nodes}
          selectedId={selectedNode?.memory.id ?? null}
          onSelect={(n) => setSelectedId(n.memory.id)}
        />
      </Canvas>

      {/* Top-left Legend HUD */}
      <div className="pointer-events-none absolute top-4 left-4 flex flex-wrap items-center gap-2 bg-slate-50 backdrop-blur-md border border-slate-200 rounded-xl px-3.5 py-2">
        {Object.entries(TAG_LABEL).map(([key, label]) => (
          <span
            key={key}
            className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-700"
          >
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: TAG_HEX[key] }}
            />
            {label}
          </span>
        ))}
      </div>

      {/* Top-right Controls HUD */}
      <div className="absolute top-4 right-4 flex items-center gap-2">
        <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 backdrop-blur-md border border-slate-200 text-[11px] font-mono text-slate-600">
          <Sparkles size={11} className="text-sky-800" />
          Drag to orbit · Scroll to zoom · Click any star
        </span>
        {selectedId !== null && (
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-sky-100 border border-slate-200 text-[11px] font-mono text-slate-700 transition-colors"
            title="Resume auto-orbit"
          >
            <RotateCcw size={11} /> Orbit
          </button>
        )}
      </div>

      {/* Bottom Selected Memory Inspector Card */}
      {selectedNode && (
        <div className="absolute bottom-4 left-4 right-4 sm:left-auto sm:w-[400px] rounded-2xl bg-slate-50 backdrop-blur-xl border border-slate-200 p-4 shadow-lg space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[11px] font-mono font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md border"
              style={{
                color: "var(--memory-ink, " + selectedNode.color + ")",
                borderColor: `${selectedNode.color}55`,
                backgroundColor: `${selectedNode.color}18`,
              }}
            >
              {TAG_LABEL[selectedNode.tag] ?? selectedNode.tag}
            </span>
            <div className="flex items-center gap-2 text-[11px] font-mono text-slate-600">
              {selectedNode.memory.id < 0 && (
                <span className="inline-flex items-center gap-1 text-emerald-800">
                  <Lock size={10} /> Local Vault
                </span>
              )}
              <span className="uppercase">{selectedNode.memory.source || "chat"}</span>
            </div>
          </div>

          <p className="text-sm font-medium text-slate-950 leading-relaxed line-clamp-3">
            &ldquo;{selectedNode.body}&rdquo;
          </p>

          <div className="flex items-center justify-between pt-2 border-t border-slate-200">
            <span className="text-[11px] font-mono text-slate-600">
              {new Date(selectedNode.memory.created_at).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-100 border border-slate-200 text-[11px] font-mono text-slate-800 transition-colors"
              >
                {copied ? (
                  <>
                    <Check size={11} className="text-emerald-800" /> Copied
                  </>
                ) : (
                  <>
                    <Copy size={11} /> Copy
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onDelete(selectedNode.memory)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-[11px] font-mono text-rose-800 transition-colors"
              >
                <Trash2 size={11} /> Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
