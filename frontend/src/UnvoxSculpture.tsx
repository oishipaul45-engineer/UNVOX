import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

function Ribbon({ index }: { index: number }) {
  const mesh = useRef<THREE.Mesh>(null);
  const geometry = useMemo(() => {
    const positions: number[] = [];
    const indices: number[] = [];
    const segments = 220;
    const widthSegments = 12;
    const phase = index * 0.72;
    const radius = 1.15 + index * 0.065;
    for (let i = 0; i <= segments; i++) {
      const t = (i / segments) * Math.PI * 2;
      const center = new THREE.Vector3(
        Math.cos(t + phase) * radius + 0.28 * Math.sin(t * 2.8 + phase),
        Math.sin(t + phase) * radius * 0.73 + 0.17 * Math.cos(t * 3 + phase),
        Math.sin(t * 2 + phase) * 0.7 + (index - 3) * 0.08
      );
      const nextT = t + 0.001;
      const next = new THREE.Vector3(
        Math.cos(nextT + phase) * radius + 0.28 * Math.sin(nextT * 2.8 + phase),
        Math.sin(nextT + phase) * radius * 0.73 + 0.17 * Math.cos(nextT * 3 + phase),
        Math.sin(nextT * 2 + phase) * 0.7 + (index - 3) * 0.08
      );
      const tangent = next.sub(center).normalize();
      const side = new THREE.Vector3(0, 0, 1).cross(tangent).normalize();
      const normal = new THREE.Vector3().crossVectors(tangent, side).normalize();
      for (let j = 0; j <= widthSegments; j++) {
        const v = j / widthSegments - 0.5;
        const twist = t * 2.5 + phase;
        const width = 0.23 + 0.06 * Math.sin(t * 5 + phase);
        const p = center.clone()
          .addScaledVector(side, v * width * Math.cos(twist))
          .addScaledVector(normal, v * width * Math.sin(twist));
        positions.push(p.x, p.y, p.z);
        if (i < segments && j < widthSegments) {
          const a = i * (widthSegments + 1) + j;
          const b = a + widthSegments + 1;
          indices.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
    }
    const result = new THREE.BufferGeometry();
    result.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    result.setIndex(indices);
    result.computeVertexNormals();
    return result;
  }, [index]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const colors = ['#d3d8d5', '#75bfc0', '#d6e0ba', '#d9a695', '#dfe2db', '#89c6c1', '#d3dccb'];
  return (
    <mesh ref={mesh} geometry={geometry} rotation={[0.12 * index, -0.09 * index, 0]}>
      <meshPhysicalMaterial color={colors[index % colors.length]} metalness={0.78} roughness={0.2} clearcoat={0.85} clearcoatRoughness={0.12} side={THREE.DoubleSide} envMapIntensity={1.4} />
    </mesh>
  );
}

function LivingSculpture() {
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock, pointer }, delta) => {
    if (!group.current) return;
    const time = clock.elapsedTime;
    group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, pointer.x * 0.19 + time * 0.065, 1.2, delta);
    group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, -0.12 + pointer.y * -0.14, 1.2, delta);
    group.current.rotation.z = Math.sin(time * 0.23) * 0.045;
    group.current.position.y = Math.sin(time * 0.55) * 0.045;
  });
  return (
    <>
      <ambientLight intensity={1.8} />
      <directionalLight position={[2, 4, 5]} intensity={3.2} color="#effffa" />
      <pointLight position={[-3, -1, 3]} intensity={36} distance={9} color="#ff765c" />
      <pointLight position={[3, -2, -2]} intensity={45} distance={9} color="#9cdbd5" />
      <group ref={group} rotation={[0.06, 0.25, -0.2]} scale={1.12}>
        {Array.from({ length: 7 }, (_, index) => <Ribbon index={index} key={index} />)}
      </group>
    </>
  );
}

export default function UnvoxSculpture() {
  const [available, setAvailable] = useState(true);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(preference.matches);
    update();
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  if (!available || reduced) return <div className="uv-sculpture-fallback" aria-hidden="true"><span /><span /><span /><span /></div>;
  return (
    <Canvas
      aria-label="Animated abstract sculpture"
      role="img"
      dpr={[1, 1.5]}
      camera={{ position: [0, 0, 5.6], fov: 44 }}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener('webglcontextlost', () => setAvailable(false), { once: true });
      }}
    >
      <Suspense fallback={null}><LivingSculpture /></Suspense>
    </Canvas>
  );
}
