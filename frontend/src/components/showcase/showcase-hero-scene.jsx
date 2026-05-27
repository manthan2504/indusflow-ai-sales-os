"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Float, MeshDistortMaterial, OrbitControls, Sparkles } from "@react-three/drei";
import { useRef } from "react";
import * as THREE from "three";

function OrbitalCard({ position, rotation, color }) {
  return (
    <Float speed={1.4} rotationIntensity={0.35} floatIntensity={0.6}>
      <mesh position={position} rotation={rotation}>
        <boxGeometry args={[1.25, 0.7, 0.08]} />
        <meshStandardMaterial color="#0f1523" metalness={0.4} roughness={0.5} emissive={color} emissiveIntensity={0.18} />
      </mesh>
    </Float>
  );
}

function CoreOrb() {
  const groupRef = useRef(null);
  const ringRef = useRef(null);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    if (groupRef.current) {
      groupRef.current.rotation.y = t * 0.18;
      groupRef.current.position.y = Math.sin(t * 0.8) * 0.08;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z = t * 0.24;
    }
  });

  return (
    <group ref={groupRef}>
      <mesh>
        <icosahedronGeometry args={[1.2, 16]} />
        <MeshDistortMaterial
          color="#8ed8ff"
          roughness={0.08}
          metalness={0.65}
          distort={0.26}
          speed={1.5}
          emissive="#00c9a7"
          emissiveIntensity={0.55}
          transparent
          opacity={0.92}
        />
      </mesh>

      <mesh ref={ringRef} rotation={[Math.PI / 2.8, 0.3, 0]}>
        <torusGeometry args={[1.95, 0.03, 24, 160]} />
        <meshStandardMaterial color="#3d8ef5" emissive="#3d8ef5" emissiveIntensity={1.1} transparent opacity={0.8} />
      </mesh>

      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.45, 0.015, 8, 120]} />
        <meshStandardMaterial color="#f8bb4a" emissive="#f8bb4a" emissiveIntensity={0.9} transparent opacity={0.45} />
      </mesh>

      <lineSegments>
        <edgesGeometry args={[new THREE.IcosahedronGeometry(1.35, 1)]} />
        <lineBasicMaterial color="#d9f3ff" transparent opacity={0.28} />
      </lineSegments>
    </group>
  );
}

export default function ShowcaseHeroScene() {
  return (
    <Canvas camera={{ position: [0, 0, 6.8], fov: 42 }} dpr={[1, 1.5]}>
      <color attach="background" args={["#07090E"]} />
      <fog attach="fog" args={["#07090E", 7, 13]} />
      <ambientLight intensity={0.75} />
      <pointLight position={[3, 4, 5]} color="#3d8ef5" intensity={20} />
      <pointLight position={[-4, -2, 4]} color="#00c9a7" intensity={16} />
      <spotLight position={[0, 5, 0]} angle={0.35} intensity={10} color="#f8bb4a" />

      <Sparkles count={28} scale={[7, 5, 5]} size={2.4} speed={0.35} color="#8be7dd" />
      <CoreOrb />
      <OrbitalCard position={[-2.65, 1.1, -0.6]} rotation={[0.2, 0.5, -0.28]} color="#00c9a7" />
      <OrbitalCard position={[2.45, 0.95, -0.4]} rotation={[-0.2, -0.42, 0.24]} color="#3d8ef5" />
      <OrbitalCard position={[-2.1, -1.45, 0.2]} rotation={[-0.22, 0.3, 0.4]} color="#f8bb4a" />
      <OrbitalCard position={[2.05, -1.7, -0.2]} rotation={[0.22, -0.24, -0.18]} color="#00c9a7" />
      <OrbitControls enableZoom={false} enablePan={false} autoRotate autoRotateSpeed={0.45} />
    </Canvas>
  );
}
