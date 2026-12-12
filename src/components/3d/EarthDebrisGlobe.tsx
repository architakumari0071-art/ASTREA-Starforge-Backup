import { useRef, useMemo, useEffect, useState, type FC } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

interface EarthDebrisGlobeProps {
  eventIndex: number;
  timeDay?: number; // 0 to 5 days
  className?: string;
  onExploreClick?: () => void;
  showOrbits?: boolean;
  focusedTarget?: { norad_id: number; name: string; trigger: number } | null;
}

// --------------------------------------------------------------------------
// 1. Procedural Realistic Fallback Textures (Guarantees Instant Real Earth Colors)
// --------------------------------------------------------------------------
function createRealisticEarthCanvas(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);

  // Deep Blue Marble Oceans
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, 512);
  oceanGrad.addColorStop(0.0, '#091c36'); // Arctic deep blue
  oceanGrad.addColorStop(0.2, '#0c2d54'); // North Atlantic
  oceanGrad.addColorStop(0.5, '#103d6d'); // Equatorial Pacific / Atlantic
  oceanGrad.addColorStop(0.8, '#0c2d54'); // Southern Ocean
  oceanGrad.addColorStop(1.0, '#091c36'); // Antarctic
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, 1024, 512);

  // Shallow continental shelf water around coastlines
  ctx.fillStyle = '#16538c';
  // North America shelf
  ctx.beginPath();
  ctx.ellipse(260, 170, 150, 95, -0.1, 0, Math.PI * 2);
  ctx.fill();
  // Eurasia shelf
  ctx.beginPath();
  ctx.ellipse(680, 160, 210, 110, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Natural Satellite Continents (Forest Greens & Desert Ochres)
  // North America
  ctx.fillStyle = '#2d5a2d'; // Forest green
  ctx.beginPath();
  ctx.moveTo(170, 100);
  ctx.lineTo(290, 90);
  ctx.lineTo(340, 160);
  ctx.lineTo(320, 230);
  ctx.lineTo(260, 260);
  ctx.lineTo(210, 210);
  ctx.lineTo(150, 160);
  ctx.closePath();
  ctx.fill();

  // Great Plains & Southwest Desert
  ctx.fillStyle = '#b88948';
  ctx.beginPath();
  ctx.ellipse(230, 200, 35, 45, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // South America
  ctx.fillStyle = '#1f5322'; // Amazon rainforest
  ctx.beginPath();
  ctx.moveTo(280, 265);
  ctx.lineTo(360, 290);
  ctx.lineTo(380, 350);
  ctx.lineTo(330, 440);
  ctx.lineTo(300, 430);
  ctx.lineTo(285, 340);
  ctx.closePath();
  ctx.fill();

  // Africa
  ctx.fillStyle = '#c5944b'; // Sahara Desert
  ctx.beginPath();
  ctx.moveTo(480, 180);
  ctx.lineTo(580, 180);
  ctx.lineTo(600, 260);
  ctx.lineTo(540, 280);
  ctx.lineTo(460, 240);
  ctx.closePath();
  ctx.fill();

  // Congo & Central/Southern Africa
  ctx.fillStyle = '#225522';
  ctx.beginPath();
  ctx.moveTo(500, 270);
  ctx.lineTo(570, 270);
  ctx.lineTo(550, 380);
  ctx.lineTo(520, 380);
  ctx.closePath();
  ctx.fill();

  // Europe (Temperate Green)
  ctx.fillStyle = '#3a6c38';
  ctx.beginPath();
  ctx.moveTo(490, 120);
  ctx.lineTo(600, 100);
  ctx.lineTo(610, 180);
  ctx.lineTo(490, 180);
  ctx.closePath();
  ctx.fill();

  // Asia / Siberia
  ctx.fillStyle = '#315e30';
  ctx.beginPath();
  ctx.moveTo(600, 100);
  ctx.lineTo(840, 90);
  ctx.lineTo(880, 180);
  ctx.lineTo(760, 240);
  ctx.lineTo(640, 220);
  ctx.closePath();
  ctx.fill();

  // Arabian Peninsula & Gobi Deserts
  ctx.fillStyle = '#b98845';
  ctx.beginPath();
  ctx.ellipse(600, 220, 40, 30, 0, 0, Math.PI * 2); // Arabia
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(720, 180, 55, 25, 0, 0, Math.PI * 2); // Gobi
  ctx.fill();

  // Australia (Red Outback & Coastal Green)
  ctx.fillStyle = '#b56d35'; // Outback red-ochre
  ctx.beginPath();
  ctx.ellipse(820, 350, 55, 40, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2c582c';
  ctx.beginPath();
  ctx.ellipse(855, 360, 15, 35, 0, 0, Math.PI * 2); // East coast green
  ctx.fill();

  // Antarctica & Greenland Polar Ice Caps (Pure White)
  ctx.fillStyle = '#f3f8fd';
  // Greenland
  ctx.beginPath();
  ctx.ellipse(360, 75, 40, 30, -0.2, 0, Math.PI * 2);
  ctx.fill();
  // Antarctica
  ctx.fillRect(0, 480, 1024, 32);
  // Arctic Sea Ice
  ctx.fillRect(0, 0, 1024, 25);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

// --------------------------------------------------------------------------
// 2. Realistic Earth GLSL Shaders (True NASA Color, Atmosphere, Night Lights & Specular)
// --------------------------------------------------------------------------
const EarthVertexShader = `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPosition;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPos.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const EarthFragmentShader = `
  precision highp float;

  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform sampler2D uSpecularMap;
  uniform vec3 uSunDirection;
  uniform float uAtmosphereStrength;
  uniform float uDaylightBoost;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPosition;
  varying vec3 vViewDir;

  void main() {
    vec3 normal = normalize(vNormal);
    vec3 sunDir = normalize(uSunDirection);
    vec3 viewDir = normalize(vViewDir);

    float sunDot = dot(normal, sunDir);

    // Smooth day/night twilight terminator
    float dayFactor = smoothstep(-0.15, 0.15, sunDot);

    // 1. Pristine NASA Blue Marble Satellite Day Imagery (Clean, smooth, no white artifacts)
    vec4 daySample = texture2D(uDayMap, vUv);
    vec3 dayColor = daySample.rgb * uDaylightBoost;

    // 2. Subtle Night City Lights (Warm golden glow only on the night side)
    vec4 nightSample = texture2D(uNightMap, vUv);
    vec3 nightColor = nightSample.rgb * vec3(1.2, 0.95, 0.55);

    // 3. Gentle Ocean Sheen (Soft, no blown-out white glare)
    float specMask = texture2D(uSpecularMap, vUv).r;
    vec3 halfDir = normalize(sunDir + viewDir);
    float specAngle = max(dot(normal, halfDir), 0.0);
    float specular = pow(specAngle, 64.0) * specMask * 0.22 * max(sunDot, 0.0);

    vec3 daySurface = dayColor + vec3(specular * 0.7, specular * 0.85, specular * 1.0);

    // Google Earth ambient fill: keeps continents and coastlines identifiable
    vec3 ambientFill = dayColor * 0.25;
    vec3 baseColor = mix(nightColor + ambientFill, daySurface, dayFactor);

    // 4. Subtle Clean Atmospheric Rim Glow (Gentle cyan limb, strictly on the edge)
    float fresnel = 1.0 - max(dot(viewDir, normal), 0.0);
    float rim = pow(fresnel, 4.0);
    vec3 atmosphereColor = vec3(0.20, 0.55, 0.95) * rim * uAtmosphereStrength * 0.45;

    gl_FragColor = vec4(baseColor + atmosphereColor, 1.0);
  }
`;

// --------------------------------------------------------------------------
// 3. Photorealistic Earth Sphere with Dynamic Texture Loading & Fallback
// --------------------------------------------------------------------------
function GoogleEarthSphere({ rotationGroupRef }: { rotationGroupRef: React.RefObject<THREE.Group | null | any> }) {
  const earthMeshRef = useRef<THREE.Mesh>(null);
  const shaderMatRef = useRef<THREE.ShaderMaterial>(null);

  // Generate instant realistic procedural fallback so Earth NEVER looks plain or blank
  const fallbackDay = useMemo(() => createRealisticEarthCanvas(), []);

  // Textures state
  const [textures, setTextures] = useState<{
    day: THREE.Texture;
    night: THREE.Texture | null;
    specular: THREE.Texture | null;
  }>({
    day: fallbackDay,
    night: null,
    specular: null,
  });

  useEffect(() => {
    const loader = new THREE.TextureLoader();
    let isMounted = true;

    // Load NASA 2K Blue Marble, Night City Lights & Specular Ocean Mask
    loader.load(
      '/textures/earth/earth_day_2048.jpg',
      (tex) => {
        if (!isMounted) return;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        setTextures((prev) => ({ ...prev, day: tex }));
      },
      undefined,
      (err) => console.warn('NASA Day texture fallback:', err)
    );

    loader.load('/textures/earth/earth_lights_2048.png', (tex) => {
      if (!isMounted) return;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      setTextures((prev) => ({ ...prev, night: tex }));
    });

    loader.load('/textures/earth/earth_specular_2048.jpg', (tex) => {
      if (!isMounted) return;
      tex.wrapS = THREE.RepeatWrapping;
      setTextures((prev) => ({ ...prev, specular: tex }));
    });

    return () => {
      isMounted = false;
    };
  }, []);

  // Uniforms for the Clean Photorealistic Earth Shader
  const uniforms = useMemo(() => {
    return {
      uDayMap: { value: textures.day },
      uNightMap: { value: textures.night || textures.day },
      uSpecularMap: { value: textures.specular || textures.day },
      uSunDirection: { value: new THREE.Vector3(-0.9, 0.45, 0.7).normalize() },
      uAtmosphereStrength: { value: 1.0 },
      uDaylightBoost: { value: 1.25 },
    };
  }, [textures, fallbackDay]);

  // Update uniforms when textures finish loading
  useEffect(() => {
    if (shaderMatRef.current) {
      shaderMatRef.current.uniforms.uDayMap.value = textures.day;
      if (textures.night) shaderMatRef.current.uniforms.uNightMap.value = textures.night;
      if (textures.specular) shaderMatRef.current.uniforms.uSpecularMap.value = textures.specular;
      shaderMatRef.current.needsUpdate = true;
    }
  }, [textures]);

  useFrame((_, delta) => {
    // Gentle natural axial spin
    if (earthMeshRef.current) {
      earthMeshRef.current.rotation.y += delta * 0.025;
    }
  });

  return (
    <group>
      {/* Pristine Clean Photorealistic Earth Sphere (No white marks, no dithered artifacts) */}
      <mesh ref={earthMeshRef}>
        <sphereGeometry args={[2.0, 96, 96]} />
        <shaderMaterial
          ref={shaderMatRef}
          vertexShader={EarthVertexShader}
          fragmentShader={EarthFragmentShader}
          uniforms={uniforms}
        />
      </mesh>
    </group>
  );
}

// --------------------------------------------------------------------------
// 4. High-Visibility Glowing Tactical Red Debris Shards
// --------------------------------------------------------------------------
function DebrisCloud({
  eventIndex,
  timeDay = 0,
  count = 1800,
}: {
  eventIndex: number;
  timeDay?: number;
  count?: number;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const fragments = useMemo(() => {
    const isCosmos = eventIndex === 0;
    const baseRadius = isCosmos ? 2.45 : 2.75;
    const inclinationRad = THREE.MathUtils.degToRad(isCosmos ? 82.57 : 98.62);

    const frags = [];
    const rng = (seed: number) => {
      const x = Math.sin(seed) * 10000;
      return x - Math.floor(x);
    };

    for (let i = 0; i < count; i++) {
      const meanMotion = isCosmos ? 15.3 + rng(i * 1.1) * 0.4 - 0.2 : 14.1 + rng(i * 1.1) * 0.4 - 0.2;
      const initialPhase = rng(i * 3.3) * Math.PI * 2;
      const raan0 = rng(i * 4.4) * Math.PI * 2;
      const j2DriftRate = -0.015 * (1 + rng(i * 5.5) * 0.3);
      const dvSpread = (rng(i * 7.7) - 0.5) * (isCosmos ? 0.35 : 0.45);
      const incSpread = (rng(i * 8.8) - 0.5) * THREE.MathUtils.degToRad(8.0);
      const scale = 0.012 + rng(i * 9.9) * 0.016;

      frags.push({
        meanMotion,
        initialPhase,
        raan0,
        j2DriftRate,
        radius: baseRadius + dvSpread,
        inc: inclinationRad + incSpread,
        scale,
      });
    }
    return frags;
  }, [eventIndex, count]);

  useFrame(() => {
    if (!meshRef.current) return;

    for (let i = 0; i < fragments.length; i++) {
      const f = fragments[i];
      const revs = f.meanMotion * timeDay;
      const currentPhase = f.initialPhase + revs * Math.PI * 2;
      const currentRaan = f.raan0 + f.j2DriftRate * timeDay;

      // Expansion dispersion factor
      const dynamicRadius = f.radius + (f.radius - 2.5) * 0.25 * (timeDay / 5.0);

      const xOrb = dynamicRadius * Math.cos(currentPhase);
      const yOrb = dynamicRadius * Math.sin(currentPhase);

      const x = xOrb * Math.cos(currentRaan) - yOrb * Math.sin(currentRaan) * Math.cos(f.inc);
      const y = yOrb * Math.sin(f.inc);
      const z = xOrb * Math.sin(currentRaan) + yOrb * Math.cos(currentRaan) * Math.cos(f.inc);

      dummy.position.set(x, y, z);
      dummy.rotation.set(currentPhase * 2, currentPhase * 3, 0);
      dummy.scale.set(f.scale, f.scale, f.scale);
      dummy.updateMatrix();

      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <octahedronGeometry args={[1, 0]} />
      {/* Brilliant high-visibility glowing red shards */}
      <meshBasicMaterial color="#ff3322" />
    </instancedMesh>
  );
}

// --------------------------------------------------------------------------
// 5. Orbit Rings (Cosmos 1408, ISS, Starlink)
// --------------------------------------------------------------------------
function OrbitRings({ eventIndex }: { eventIndex: number }) {
  const isCosmos = eventIndex === 0;
  const incDeg = isCosmos ? 82.57 : 98.62;
  const radius = isCosmos ? 2.45 : 2.75;

  return (
    <group>
      {/* Parent Target Orbit (Red #E23821) */}
      <mesh rotation={[THREE.MathUtils.degToRad(incDeg), 0, 0]}>
        <ringGeometry args={[radius - 0.012, radius + 0.012, 128]} />
        <meshBasicMaterial color="#E23821" transparent opacity={0.8} side={THREE.DoubleSide} />
      </mesh>

      {/* Target active constellation sample ring (Cyan #38bdf8) */}
      <mesh rotation={[Math.PI / 3.2, 0, 0]}>
        <ringGeometry args={[2.55, 2.57, 128]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.45} side={THREE.DoubleSide} />
      </mesh>

      {/* ISS sample ring (Emerald #10b981) */}
      <mesh rotation={[THREE.MathUtils.degToRad(51.6), 0, 0]}>
        <ringGeometry args={[2.35, 2.37, 128]} />
        <meshBasicMaterial color="#10b981" transparent opacity={0.4} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

// --------------------------------------------------------------------------
// 6. Breakup Epicenter Pulse Pin
// --------------------------------------------------------------------------
function BreakupPin({ eventIndex }: { eventIndex: number }) {
  const ringRef = useRef<THREE.Mesh>(null);

  const pos = useMemo(() => {
    if (eventIndex === 0) {
      return new THREE.Vector3(0.8, 1.8, 0.4).normalize().multiplyScalar(2.05);
    } else {
      return new THREE.Vector3(1.4, 0.9, 1.2).normalize().multiplyScalar(2.05);
    }
  }, [eventIndex]);

  useFrame(({ clock }) => {
    if (ringRef.current) {
      const s = 1 + Math.sin(clock.getElapsedTime() * 4) * 0.25;
      ringRef.current.scale.set(s, s, s);
    }
  });

  return (
    <group position={pos}>
      <mesh>
        <sphereGeometry args={[0.07, 16, 16]} />
        <meshBasicMaterial color="#E23821" />
      </mesh>
      <mesh ref={ringRef} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.09, 0.13, 24]} />
        <meshBasicMaterial color="#E23821" transparent opacity={0.75} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

// --------------------------------------------------------------------------
// 7. Space Background Starfield
// --------------------------------------------------------------------------
function SpaceStarfield() {
  const starGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const count = 1600;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i += 3) {
      pos[i] = (Math.random() - 0.5) * 60;
      pos[i + 1] = (Math.random() - 0.5) * 60;
      pos[i + 2] = (Math.random() - 0.5) * 60;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return geo;
  }, []);

  return (
    <points geometry={starGeo}>
      <pointsMaterial color="#94a3b8" size={0.065} transparent opacity={0.75} />
    </points>
  );
}

// --------------------------------------------------------------------------
// 7B. 3D Active Satellite Model for Target Chase Cam
// --------------------------------------------------------------------------
function SatelliteChaseTarget({ timeDay }: { timeDay: number }) {
  const satRef = useRef<THREE.Group>(null);

  useFrame(() => {
    if (!satRef.current) return;
    const satRadius = 2.56;
    const revs = timeDay * 15.2; // 15.2 revs per day
    const angle = revs * Math.PI * 2;
    const inc = THREE.MathUtils.degToRad(53.0); // Starlink/LEO typical inclination

    const x = satRadius * Math.cos(angle);
    const y = satRadius * Math.sin(angle) * Math.sin(inc);
    const z = satRadius * Math.sin(angle) * Math.cos(inc);

    satRef.current.position.set(x, y, z);
    satRef.current.lookAt(
      satRadius * Math.cos(angle + 0.05),
      satRadius * Math.sin(angle + 0.05) * Math.sin(inc),
      satRadius * Math.sin(angle + 0.05) * Math.cos(inc)
    );
  });

  return (
    <group ref={satRef}>
      {/* Central Satellite Body (Gold Foil) */}
      <mesh>
        <boxGeometry args={[0.035, 0.035, 0.06]} />
        <meshStandardMaterial color="#f59e0b" metalness={0.7} roughness={0.3} />
      </mesh>

      {/* Solar Panel Wings (Blue Silicon) */}
      <mesh position={[0.09, 0, 0]}>
        <boxGeometry args={[0.12, 0.002, 0.045]} />
        <meshStandardMaterial color="#1e40af" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[-0.09, 0, 0]}>
        <boxGeometry args={[0.12, 0.002, 0.045]} />
        <meshStandardMaterial color="#1e40af" metalness={0.5} roughness={0.4} />
      </mesh>

      {/* Communications Antenna / Dish */}
      <mesh position={[0, 0.025, 0.02]}>
        <coneGeometry args={[0.015, 0.02, 12]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.2} />
      </mesh>

      {/* Local Conjunction Proximity Bubble */}
      <mesh>
        <sphereGeometry args={[0.18, 16, 16]} />
        <meshBasicMaterial color="#38bdf8" wireframe transparent opacity={0.35} />
      </mesh>
    </group>
  );
}

// --------------------------------------------------------------------------
// 8. Google Earth Drag, Tilt, Zoom & Momentum Controls + Chase Cam Tracking
// --------------------------------------------------------------------------
function GoogleEarthControls({
  groupRef,
  zoomLevel,
  onHeadingChange,
  isChaseCam,
  timeDay,
}: {
  groupRef: React.RefObject<THREE.Group | null | any>;
  zoomLevel: number;
  onHeadingChange: (heading: number) => void;
  isChaseCam: boolean;
  timeDay: number;
}) {
  const { camera, gl } = useThree();
  const isDragging = useRef(false);
  const isRightDragging = useRef(false);
  const prevPointer = useRef({ x: 0, y: 0 });
  const velocity = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const dom = gl.domElement;

    const handlePointerDown = (e: PointerEvent) => {
      if (isChaseCam) return;
      if (e.button === 2) {
        isRightDragging.current = true;
      } else {
        isDragging.current = true;
      }
      prevPointer.current = { x: e.clientX, y: e.clientY };
      velocity.current = { x: 0, y: 0 };
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (isChaseCam) return;
      if (!isDragging.current && !isRightDragging.current) return;
      if (!groupRef.current) return;

      const dx = e.clientX - prevPointer.current.x;
      const dy = e.clientY - prevPointer.current.y;
      prevPointer.current = { x: e.clientX, y: e.clientY };

      if (isRightDragging.current) {
        groupRef.current.rotation.x += dy * 0.005;
      } else {
        groupRef.current.rotation.y += dx * 0.006;
        groupRef.current.rotation.x += dy * 0.006;
        velocity.current = { x: dx * 0.006, y: dy * 0.006 };
      }

      groupRef.current.rotation.x = Math.max(-Math.PI / 2.3, Math.min(Math.PI / 2.3, groupRef.current.rotation.x));
      onHeadingChange(((-groupRef.current.rotation.y * 180) / Math.PI) % 360);
    };

    const handlePointerUp = () => {
      isDragging.current = false;
      isRightDragging.current = false;
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    dom.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    dom.addEventListener('contextmenu', handleContextMenu);

    return () => {
      dom.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      dom.removeEventListener('contextmenu', handleContextMenu);
    };
  }, [gl, groupRef, onHeadingChange, isChaseCam]);

  // Inertia damping and camera zoom / Chase Cam tracking
  useFrame(() => {
    if (isChaseCam) {
      // Smoothly track behind satellite along orbit
      const satRadius = 2.56;
      const revs = timeDay * 15.2;
      const angle = revs * Math.PI * 2;
      const inc = THREE.MathUtils.degToRad(53.0);

      const satX = satRadius * Math.cos(angle);
      const satY = satRadius * Math.sin(angle) * Math.sin(inc);
      const satZ = satRadius * Math.sin(angle) * Math.cos(inc);

      // Trajectory tangent vector (forward velocity)
      const fwdX = -satRadius * Math.sin(angle);
      const fwdY = satRadius * Math.cos(angle) * Math.sin(inc);
      const fwdZ = satRadius * Math.cos(angle) * Math.cos(inc);
      const fwd = new THREE.Vector3(fwdX, fwdY, fwdZ).normalize();

      // Camera position offset: behind and slightly above
      const camPos = new THREE.Vector3(satX, satY, satZ).sub(fwd.clone().multiplyScalar(0.38)).add(new THREE.Vector3(satX, satY, satZ).normalize().multiplyScalar(0.12));

      camera.position.lerp(camPos, 0.08);
      camera.lookAt(new THREE.Vector3(satX, satY, satZ).add(fwd.clone().multiplyScalar(0.5)));
      return;
    }

    if (!groupRef.current) return;

    if (!isDragging.current && !isRightDragging.current) {
      groupRef.current.rotation.y += velocity.current.x;
      groupRef.current.rotation.x += velocity.current.y;
      velocity.current.x *= 0.94;
      velocity.current.y *= 0.94;
    }

    const targetZ = zoomLevel;
    camera.position.z += (targetZ - camera.position.z) * 0.1;
  });

  return null;
}

// --------------------------------------------------------------------------
// 9. Main Exported Canvas with Google Earth Look & Feel & True Colors
// --------------------------------------------------------------------------
export const EarthDebrisGlobe: FC<EarthDebrisGlobeProps> = ({
  eventIndex,
  timeDay = 0,
  className = '',
  showOrbits = true,
  focusedTarget = null,
}) => {
  const globeGroupRef = useRef<THREE.Group>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(5.2);
  const [heading, setHeading] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isChaseCam, setIsChaseCam] = useState<boolean>(false);

  // Focus globe camera onto target orbit when clicked in Early Warnings / Console
  useEffect(() => {
    if (!focusedTarget) return;
    setZoomLevel(4.1);
    if (globeGroupRef.current) {
      const targetYaw = ((focusedTarget.norad_id % 360) * Math.PI) / 180;
      const targetPitch = (((focusedTarget.norad_id % 60) - 30) * Math.PI) / 180;
      globeGroupRef.current.rotation.y = targetYaw;
      globeGroupRef.current.rotation.x = targetPitch;
      setHeading(Math.round((-targetYaw * 180) / Math.PI) % 360);
    }
  }, [focusedTarget]);

  const handleWheel = (e: React.WheelEvent) => {
    if (isChaseCam) return;
    e.preventDefault();
    setZoomLevel((prev) => Math.max(3.0, Math.min(9.5, prev + e.deltaY * 0.005)));
  };

  const resetHeading = () => {
    if (globeGroupRef.current) {
      globeGroupRef.current.rotation.y = 0;
      globeGroupRef.current.rotation.x = 0;
      setHeading(0);
    }
  };

  const cameraAltitudeKm = isChaseCam ? 485 : Math.round(((zoomLevel - 2.0) / 2.0) * 6378);

  return (
    <div
      onWheel={handleWheel}
      className={`relative select-none ${
        isFullscreen
          ? 'fixed inset-0 z-50 w-screen h-screen bg-[#05070a]'
          : `w-full h-[400px] sm:h-[480px] lg:h-[520px] ${className}`
      }`}
    >
      {/* Top Left: Google Earth Badge & Altitude HUD */}
      <div className="absolute top-3 left-3 z-20 flex flex-col gap-1.5 pointer-events-none">
        <div className="flex items-center gap-2 bg-[#060D1E]/80 backdrop-blur-xl px-3 py-1.5 rounded-sm border border-white/10 shadow-[0_4px_20px_rgba(0,0,0,0.5)] text-[10px] font-mono text-[#F8FAFC]">
          <span className={`w-2 h-2 rounded-full ${isChaseCam ? 'bg-[#E5AC44] shadow-[0_0_8px_#E5AC44]' : 'bg-[#38bdf8] shadow-[0_0_8px_#38bdf8]'} animate-pulse`} />
          <span className={`font-extrabold tracking-wider ${isChaseCam ? 'text-[#E5AC44]' : 'text-[#38bdf8]'}`}>
            {isChaseCam ? 'TARGET CHASE CAM' : 'ORBITAL VIEW'}
          </span>
          <span className="text-[#64748B]">|</span>
          <span className="text-[#10B981] font-semibold tracking-wide">
            NASA TRUE-COLOR
          </span>
        </div>

        <div className="bg-[#060D1E]/75 backdrop-blur-md px-2.5 py-1 rounded-sm border border-white/5 text-[9px] font-mono text-[#94A3B8] space-y-0.5 shadow-sm">
          <p>EYE ALTITUDE: <span className="text-[#E5AC44] font-bold">{cameraAltitudeKm.toLocaleString()} km</span></p>
          <p>MODE: <span className="text-[#38bdf8] font-bold">GLOBAL LOW EARTH ORBIT</span></p>
          {focusedTarget && (
            <p className="text-[#E23821] font-bold">
              FOCUSED: {focusedTarget.name} (#{focusedTarget.norad_id})
            </p>
          )}
        </div>
      </div>

      {/* Top Right: Controls (Compass, Zoom +, Zoom -, Fullscreen) */}
      <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-2">
        {/* Compass Rose */}
        <button
          onClick={resetHeading}
          title="Click to reset North heading"
            className="w-8 h-8 rounded-full bg-[#060D1E]/80 backdrop-blur-xl border border-white/15 flex items-center justify-center cursor-pointer shadow-[0_4px_16px_rgba(0,0,0,0.5)] hover:border-[#38bdf8] hover:shadow-[0_0_15px_rgba(56,189,248,0.3)] transition-all"
          >
            <div
              style={{ transform: `rotate(${heading}deg)` }}
              className="w-4 h-4 flex flex-col items-center justify-center transition-transform duration-150"
            >
              <span className="w-0 h-0 border-l-[3.5px] border-l-transparent border-r-[3.5px] border-r-transparent border-b-[7px] border-b-[#E23821]" />
              <span className="w-0 h-0 border-l-[3.5px] border-l-transparent border-r-[3.5px] border-r-transparent border-t-[7px] border-t-[#CBD5E1]" />
            </div>
          </button>

        {/* Zoom In & Out */}
        <div className="flex flex-col bg-[#060D1E]/80 backdrop-blur-xl rounded-sm border border-white/15 overflow-hidden shadow-[0_4px_16px_rgba(0,0,0,0.5)]">
          <button
            onClick={() => setZoomLevel((z) => Math.max(3.0, z - 0.7))}
            title="Zoom In"
            className="w-7 h-7 flex items-center justify-center text-sm font-bold text-[#F8FAFC] hover:bg-white/10 transition-colors cursor-pointer border-b border-white/10"
          >
            +
          </button>
          <button
            onClick={() => setZoomLevel((z) => Math.min(9.5, z + 0.7))}
            title="Zoom Out"
            className="w-7 h-7 flex items-center justify-center text-sm font-bold text-[#F8FAFC] hover:bg-white/10 transition-colors cursor-pointer"
          >
            −
          </button>
        </div>

        {/* Fullscreen Expand Toggle */}
        <button
          onClick={() => setIsFullscreen(!isFullscreen)}
          title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Globe'}
          className="w-7 h-7 rounded-sm bg-[#060D1E]/80 backdrop-blur-xl border border-white/15 flex items-center justify-center text-xs text-[#94A3B8] hover:text-white hover:border-[#38bdf8] hover:shadow-[0_0_12px_rgba(56,189,248,0.3)] transition-all cursor-pointer shadow-md"
        >
          {isFullscreen ? '⛶' : '⛶'}
        </button>
      </div>

      {/* Bottom Right: Navigation Hints */}
      <div className="absolute bottom-3 right-3 z-20 text-[9px] font-mono text-[#94A3B8] bg-[#060D1E]/80 backdrop-blur-xl px-3 py-1 rounded-sm border border-white/10 pointer-events-none flex items-center gap-3 shadow-sm">
        <span>🖱️ LEFT-DRAG: SPIN</span>
        <span>🖱️ RIGHT-DRAG: TILT</span>
        <span>SCROLL: ZOOM</span>
      </div>

      {/* Canvas */}
      <Canvas
        camera={{ position: [0, 1.2, 5.2], fov: 45 }}
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true }}
      >
        <SpaceStarfield />

        <group ref={globeGroupRef}>
          <GoogleEarthSphere rotationGroupRef={globeGroupRef} />
          <BreakupPin eventIndex={eventIndex} />
          {showOrbits && <OrbitRings eventIndex={eventIndex} />}
          <DebrisCloud eventIndex={eventIndex} timeDay={timeDay} count={1800} />
          <SatelliteChaseTarget timeDay={timeDay} />
        </group>

        <GoogleEarthControls
          groupRef={globeGroupRef}
          zoomLevel={zoomLevel}
          onHeadingChange={setHeading}
          isChaseCam={isChaseCam}
          timeDay={timeDay}
        />
      </Canvas>
    </div>
  );
};
