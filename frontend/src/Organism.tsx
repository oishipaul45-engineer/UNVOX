import {useMemo, useRef, useEffect} from 'react';
import {Canvas, useFrame, useThree} from '@react-three/fiber';
import {Line} from '@react-three/drei';
import * as THREE from 'three';

export type OrganismProps = {level?: {current: number}; active: boolean; intent?: number; onFailure: () => void};
const vertexShader = `
uniform float uTime; uniform float uEnergy; uniform float uIntent;
varying vec3 vNormal; varying vec3 vPosition;
void main() {
 vec3 p = position;
 float pulse = sin(p.y * 3.5 + uTime * .65) * cos(p.x * 2.0 - uTime * .3);
 p += normal * (pulse * .065 + uEnergy * .18 * sin(p.y * 7.0 + uTime * 3.0));
 p.x += sin(p.y * 1.5 + uTime * .3) * (.08 + uIntent * .06);
 vNormal = normalize(normalMatrix * normal); vPosition = p;
 gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const fragmentShader = `
uniform float uTime;
uniform float uEnergy;

varying vec3 vNormal;
varying vec3 vPosition;

void main() {
    vec3 n = normalize(vNormal);

    float rim = pow(1.0 - abs(n.z), 2.5);

    float pleats = sin(
        vPosition.y * 86.0 +
        vPosition.x * 12.0 +
        sin(vPosition.y * 8.0 + uTime * 0.25) * 3.0
    );

    float silk = 0.5 + 0.5 * pleats;

    float reflection = pow(
        max(0.0, dot(n, normalize(vec3(0.35, 0.75, 0.8)))),
        5.0
    );

    float wave = 0.5 + 0.5 * sin(
        vPosition.x * 4.0 -
        vPosition.y * 3.0 +
        uTime * 0.35
    );

    vec3 graphite = vec3(0.065, 0.075, 0.07);
    vec3 silver = vec3(0.69, 0.73, 0.67);
    vec3 lime = vec3(0.78, 0.96, 0.18);

    vec3 color = mix(
        graphite,
        silver,
        0.18 + silk * 0.52
    );

    color += silver * reflection * 0.4;
    color = mix(color, lime, clamp(rim * wave * 0.65 + uEnergy * 0.18, 0.0, 0.8));

    gl_FragColor = vec4(color, 1.0);
}`;

// Open pleated membrane, generated parametrically rather than from a sphere.
function membrane() {
 const points: number[] = [], indices: number[] = []; const rows = 180, columns = 32;
 for (let i = 0; i <= rows; i++) {
  const t = i / rows * Math.PI * 2;
  for (let j = 0; j <= columns; j++) {
   const v = j / columns * 2 - 1, r = 1.22 + .3 * Math.sin(t * 3) + v * .36;
   points.push(r * Math.cos(t), r * Math.sin(t) * 1.18, .46 * Math.sin(t * 2) + .18 * Math.cos(t * 5) + v * .45 * Math.cos(t * 3) + .025 * Math.cos(t * 80));
   if (i < rows && j < columns) {const a = i * (columns + 1) + j, b = a + columns + 1; indices.push(a, b, a + 1, b, b + 1, a + 1);}
  }
 }
 const geometry = new THREE.BufferGeometry();
 geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
 geometry.setIndex(indices); geometry.computeVertexNormals(); return geometry;
}
function Sculpture({level, intent = 0}: Pick<OrganismProps, 'level' | 'intent'>) {
 const group = useRef<THREE.Group>(null), stitches = useRef<THREE.InstancedMesh>(null);
 const geometry = useMemo(membrane, []);
 useEffect(() => () => geometry.dispose(), [geometry]);
 const uniforms = useMemo(() => ({uTime: {value: 0}, uEnergy: {value: 0}, uIntent: {value: 0}}), []);
 const dummy = useMemo(() => new THREE.Object3D(), []);
 const strands = useMemo(() => Array.from({length: 7}, (_, strand) => Array.from({length: 100}, (_, i): [number, number, number] => {
  const t = i / 99 * Math.PI * 2, radius = 1.28 + .3 * Math.sin(t * 3) + (strand - 3) * .085;
  return [radius * Math.cos(t), radius * Math.sin(t) * 1.18, .46 * Math.sin(t * 2) + .18 * Math.cos(t * 5) + .15 + strand * .02];
 })), []);
 useFrame(({clock, pointer}, delta) => {
  const time = clock.elapsedTime, energy = level?.current || 0;
  uniforms.uTime.value = time; uniforms.uEnergy.value = THREE.MathUtils.damp(uniforms.uEnergy.value, energy, 9, delta); uniforms.uIntent.value = intent;
  if (group.current) {
   group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, pointer.x * .32 + Math.sin(time * .12) * .18, 3, delta);
   group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, -pointer.y * .2, 3, delta);
   group.current.rotation.z = -.28 + Math.sin(time * .16) * .06;
  }
  if (stitches.current) {
   for (let i = 0; i < 72; i++) {
    const t = i / 72 * Math.PI * 2, r = 1.22 + .3 * Math.sin(t * 3);
    dummy.position.set(r * Math.cos(t), r * Math.sin(t) * 1.18, .46 * Math.sin(t * 2) + .18 * Math.cos(t * 5) + .18);
    dummy.rotation.set(0, 0, t); dummy.scale.set(.012, .045 + energy * .11, .012);
    dummy.updateMatrix(); stitches.current.setMatrixAt(i, dummy.matrix);
   }
   stitches.current.instanceMatrix.needsUpdate = true;
  }
 });
 return <group ref={group} rotation={[0, 0, -.28]}>
  <mesh><primitive object={geometry} attach="geometry"/><shaderMaterial vertexShader={vertexShader} fragmentShader={fragmentShader} uniforms={uniforms} side={THREE.DoubleSide}/></mesh>
  {strands.map((points, i) => <Line key={i} points={points} color={i % 3 ? '#c9ef50' : '#d8e4ce'} lineWidth={i === 3 ? 1.3 : .55} transparent opacity={.35 + i * .07}/>)}
  <instancedMesh ref={stitches} args={[undefined, undefined, 72]}><cylinderGeometry args={[1, 1, 1, 5]}/><meshBasicMaterial color="#dcff63"/></instancedMesh>
 </group>;
}
function ContextGuard({onFailure}: {onFailure: () => void}) {
 const gl = useThree(state => state.gl);
 useEffect(() => {
  const canvas = gl.domElement;
  canvas.addEventListener('webglcontextlost', onFailure, {once: true});
  return () => canvas.removeEventListener('webglcontextlost', onFailure);
 }, [gl, onFailure]);
 return null;
}
export default function Organism({active, onFailure, ...props}: OrganismProps) {
 return <Canvas camera={{position: [0, 0, 5.6], fov: 44}} dpr={[1, 1.5]} frameloop={active ? 'always' : 'never'} gl={{alpha: true, antialias: true, powerPreference: 'low-power'}}><ContextGuard onFailure={onFailure}/><Sculpture {...props}/></Canvas>;
}
