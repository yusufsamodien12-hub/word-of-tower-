
import React, { useRef, useMemo } from 'react';
import { Canvas, useFrame, ThreeElements } from '@react-three/fiber';
import { OrbitControls, Stars, Sky, ContactShadows, Environment, Points, PointMaterial } from '@react-three/drei';
import * as THREE from 'three';
import { WorldObject, SimulationState } from '../types';

// Fix JSX intrinsic element errors by augmenting the global JSX namespace.
// We augment both JSX and React.JSX to ensure compatibility with various TypeScript/React configurations
// and ensure that Three.js specific tags like <mesh /> and <boxGeometry /> are recognized.
declare global {
  namespace JSX {
    interface IntrinsicElements extends ThreeElements {}
  }
  namespace React {
    namespace JSX {
      interface IntrinsicElements extends ThreeElements {}
    }
  }
}

const WeatherSystem: React.FC<{ type: string }> = ({ type }) => {
  const points = useRef<THREE.Points>(null);
  const count = 1000;
  
  const [positions] = useMemo(() => {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 50;
      pos[i * 3 + 1] = Math.random() * 20;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 50;
    }
    return [pos];
  }, [type]);

  useFrame((state) => {
    if (!points.current) return;
    const array = points.current.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < count; i++) {
      array[i * 3 + 1] -= type === 'rainy' ? 0.2 : 0.05;
      if (array[i * 3 + 1] < 0) array[i * 3 + 1] = 20;
    }
    points.current.geometry.attributes.position.needsUpdate = true;
  });

  if (type === 'sunny' || type === 'cloudy') return null;

  return (
    <Points ref={points} positions={positions}>
      <PointMaterial
        transparent
        vertexColors={false}
        color={type === 'rainy' ? '#aaaaff' : '#ffffff'}
        size={type === 'rainy' ? 0.05 : 0.1}
        sizeAttenuation={true}
        depthWrite={false}
      />
    </Points>
  );
};

const ObjectRenderer: React.FC<{ data: WorldObject }> = ({ data }) => {
  const meshRef = useRef<THREE.Mesh>(null);

  const geometry = useMemo(() => {
    switch (data.type) {
      case 'building': return <boxGeometry args={[1, 1, 1]} />;
      case 'tree': return <coneGeometry args={[0.5, 2, 8]} />;
      case 'rock': return <dodecahedronGeometry args={[0.7]} />;
      case 'npc': return <capsuleGeometry args={[0.3, 0.8, 4, 8]} />;
      case 'monument': return <torusKnotGeometry args={[0.5, 0.2, 100, 16]} />;
      default: return <boxGeometry args={[1, 1, 1]} />;
    }
  }, [data.type]);

  useFrame(() => {
    if (!meshRef.current) return;
    if (data.type === 'monument') meshRef.current.rotation.y += 0.01;
  });

  return (
    <mesh ref={meshRef} position={data.position} scale={data.scale || [1, 1, 1]} castShadow receiveShadow>
      {geometry}
      <meshStandardMaterial 
        color={data.color} 
        metalness={data.type === 'building' ? 0.8 : 0.2} 
        roughness={0.1} 
        emissive={data.type === 'monument' ? data.color : '#000'}
        emissiveIntensity={data.type === 'monument' ? 0.5 : 0}
      />
    </mesh>
  );
};

const WorldCanvas: React.FC<{ state: SimulationState }> = ({ state }) => {
  const { weather, timeOfDay } = state.environment;
  const sunPos = useMemo(() => {
    const angle = (timeOfDay / 24) * Math.PI * 2 - Math.PI / 2;
    return [Math.cos(angle) * 15, Math.sin(angle) * 15, 5] as [number, number, number];
  }, [timeOfDay]);

  return (
    <div className="w-full h-full">
      <Canvas shadows camera={{ position: [15, 10, 15], fov: 45 }}>
        <color attach="background" args={[weather === 'stormy' ? '#0a0a10' : '#050505']} />
        <ambientLight intensity={weather === 'sunny' ? 0.4 : 0.1} />
        <directionalLight position={sunPos} intensity={timeOfDay > 5 && timeOfDay < 19 ? 1.2 : 0.05} castShadow />
        <Sky sunPosition={sunPos} />
        <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
        <Environment preset="night" />
        <WeatherSystem type={weather} />
        {weather === 'foggy' && <fog attach="fog" args={['#202025', 1, 40]} />}
        
        <group>
          {state.objects.map((obj) => <ObjectRenderer key={obj.id} data={obj} />)}
        </group>

        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[100, 100]} />
          <meshStandardMaterial color="#111" roughness={0.8} />
        </mesh>
        <gridHelper args={[100, 50, '#222', '#111']} position={[0, 0.01, 0]} />
        <OrbitControls makeDefault minPolarAngle={0} maxPolarAngle={Math.PI / 2.1} />
        <ContactShadows resolution={1024} scale={20} blur={2} opacity={0.5} far={10} color="#000" />
      </Canvas>
    </div>
  );
};

export default WorldCanvas;
