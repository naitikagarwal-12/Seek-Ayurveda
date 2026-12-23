import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useTheme } from '../../context/ThemeContext';

/**
 * Interactive Three.js 3D Purity Lens featuring:
 *  - Faceted botanical core
 *  - Subtle organic 8-petal lotus ring geometry
 *  - Tri-ring Dosha gyroscope (Vata, Pitta, Kapha)
 *  - Cursor-reactive ambient energy particles
 *
 * Adapts smoothly to Light/Dark mode, simplifies on narrow mobile viewports,
 * disposes all WebGL resources cleanly on unmount, and falls back to 2D Canvas
 * under reduced motion or WebGL failure.
 */
export default function PurityLensCanvas({ coreHex = 0x14533b, spinSpeed = 0.0055, className = '' }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const { isDark } = useTheme();

  const targetRef = useRef({ hex: coreHex, speed: spinSpeed, isDark });
  targetRef.current = { hex: coreHex, speed: spinSpeed, isDark };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return undefined;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isMobile = window.innerWidth < 640;

    const draw2DFallback = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const w = container.clientWidth || 360;
      const h = container.clientHeight || 300;
      canvas.width = w * 2;
      canvas.height = h * 2;
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2;
      const cy = h / 2;
      const dark = targetRef.current.isDark;
      ctx.strokeStyle = dark ? 'rgba(52,211,153,0.45)' : 'rgba(20,83,59,0.32)';
      ctx.lineWidth = 1.5;
      [56, 78, 98].forEach((r, idx) => {
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * (0.42 + idx * 0.16), idx * 0.65, 0, Math.PI * 2);
        ctx.stroke();
      });
      // Minimal lotus petals
      ctx.fillStyle = dark ? 'rgba(217,155,67,0.18)' : 'rgba(198,125,26,0.16)';
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((i * Math.PI) / 4);
        ctx.beginPath();
        ctx.ellipse(0, -44, 8, 18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = dark ? 'rgba(52,211,153,0.22)' : 'rgba(20,83,59,0.14)';
      ctx.beginPath();
      ctx.arc(cx, cy, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = dark ? '#34D399' : '#14533B';
      ctx.stroke();
    };

    if (prefersReduced) {
      draw2DFallback();
      return undefined;
    }

    let renderer;
    let frameId;
    let resizeObserver;
    const geometries = [];
    const materials = [];

    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: !isMobile,
        powerPreference: 'low-power',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
      renderer.setSize(container.clientWidth || 360, container.clientHeight || 300, false);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(
        40,
        (container.clientWidth || 360) / (container.clientHeight || 300),
        0.1,
        100
      );
      camera.position.set(0, 0.12, 5.4);

      scene.add(new THREE.AmbientLight(0xffffff, 0.92));
      const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.45);
      keyLight.position.set(3, 4, 5);
      scene.add(keyLight);
      const rimLight = new THREE.DirectionalLight(0x34d399, 1.15);
      rimLight.position.set(-4, -2, 3);
      scene.add(rimLight);

      const root = new THREE.Group();
      scene.add(root);

      // Faceted botanical crystal core
      const coreGeo = new THREE.IcosahedronGeometry(0.76, 1);
      const coreMat = new THREE.MeshStandardMaterial({
        color: coreHex,
        roughness: 0.24,
        metalness: 0.2,
        flatShading: true,
        transparent: true,
        opacity: 0.88,
      });
      geometries.push(coreGeo);
      materials.push(coreMat);
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      root.add(coreMesh);

      // Wireframe purity lattice
      const wireGeo = new THREE.IcosahedronGeometry(0.86, 1);
      const wireMat = new THREE.MeshBasicMaterial({
        color: 0x34d399,
        wireframe: true,
        transparent: true,
        opacity: isDark ? 0.42 : 0.28,
      });
      geometries.push(wireGeo);
      materials.push(wireMat);
      const wireMesh = new THREE.Mesh(wireGeo, wireMat);
      root.add(wireMesh);

      // Subtle 8-petal organic lotus halo
      const lotusGroup = new THREE.Group();
      const petalGeo = new THREE.SphereGeometry(0.24, 10, 8);
      petalGeo.scale(0.46, 1.55, 0.12);
      const petalMat = new THREE.MeshStandardMaterial({
        color: isDark ? 0x4ea378 : 0x1e7a55,
        roughness: 0.35,
        metalness: 0.15,
        transparent: true,
        opacity: isDark ? 0.26 : 0.22,
        side: THREE.DoubleSide,
      });
      geometries.push(petalGeo);
      materials.push(petalMat);
      const petalCount = isMobile ? 6 : 8;
      for (let i = 0; i < petalCount; i++) {
        const angle = (i / petalCount) * Math.PI * 2;
        const p = new THREE.Mesh(petalGeo, petalMat);
        p.position.set(Math.cos(angle) * 1.12, Math.sin(angle) * 1.12, 0);
        p.rotation.z = angle - Math.PI / 2;
        p.rotation.x = 0.38;
        lotusGroup.add(p);
      }
      lotusGroup.rotation.x = 0.45;
      root.add(lotusGroup);

      // Three Dosha orbital rings (Vata, Pitta, Kapha)
      const ringSpecs = [
        { r: 1.44, tube: 0.017, color: 0x34d399, rx: 0.92, ry: 0.28 },
        { r: 1.68, tube: 0.015, color: 0xd99b43, rx: -0.64, ry: 0.86 },
        { r: 1.92, tube: 0.013, color: 0x1e7a55, rx: 0.36, ry: -0.74 },
      ];
      const rings = ringSpecs.map((s) => {
        const geo = new THREE.TorusGeometry(s.r, s.tube, 10, isMobile ? 56 : 88);
        const mat = new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.3, metalness: 0.5 });
        geometries.push(geo);
        materials.push(mat);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.set(s.rx, s.ry, 0);
        root.add(mesh);
        return mesh;
      });

      // Orbiting botanical / dosha energy particles
      const pCount = isMobile ? 36 : 78;
      const pPos = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i++) {
        const theta = (i / pCount) * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const rad = 1.25 + Math.random() * 1.05;
        pPos[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
        pPos[i * 3 + 1] = rad * Math.sin(phi) * Math.sin(theta);
        pPos[i * 3 + 2] = rad * Math.cos(phi);
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
      const pMat = new THREE.PointsMaterial({
        color: isDark ? 0xfbbf24 : 0xb87a24,
        size: isMobile ? 0.05 : 0.045,
        transparent: true,
        opacity: 0.82,
      });
      geometries.push(pGeo);
      materials.push(pMat);
      const particles = new THREE.Points(pGeo, pMat);
      root.add(particles);

      let pointerX = 0;
      let pointerY = 0;
      let isDragging = false;
      let dragOffsetX = 0;
      let dragOffsetY = 0;
      let lastX = 0;
      let lastY = 0;

      const onPointerMove = (e) => {
        const rect = container.getBoundingClientRect();
        pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        if (isDragging) {
          dragOffsetY += (e.clientX - lastX) * 0.008;
          dragOffsetX += (e.clientY - lastY) * 0.008;
          lastX = e.clientX;
          lastY = e.clientY;
        }
      };
      const onPointerDown = (e) => {
        isDragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
      };
      const onPointerUp = () => {
        isDragging = false;
      };
      const onPointerLeave = () => {
        isDragging = false;
        pointerX = 0;
        pointerY = 0;
      };

      container.addEventListener('pointermove', onPointerMove);
      container.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointerup', onPointerUp);
      container.addEventListener('pointerleave', onPointerLeave);

      const handleResize = () => {
        const w = container.clientWidth || 360;
        const h = container.clientHeight || 300;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      };
      resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(container);

      const targetColor = new THREE.Color(coreHex);
      let time = 0;

      const animate = () => {
        frameId = window.requestAnimationFrame(animate);
        const { hex, speed, isDark: dark } = targetRef.current;
        time += speed;

        targetColor.setHex(hex);
        coreMat.color.lerp(targetColor, 0.07);
        wireMat.opacity = dark ? 0.42 : 0.28;
        petalMat.color.setHex(dark ? 0x4ea378 : 0x1e7a55);
        petalMat.opacity = dark ? 0.26 : 0.22;
        pMat.color.setHex(dark ? 0xfbbf24 : 0xb87a24);

        const targetRotY = pointerX * 0.5 + dragOffsetY + time * 0.55;
        const targetRotX = pointerY * 0.35 + dragOffsetX;
        root.rotation.y += (targetRotY - root.rotation.y) * 0.06;
        root.rotation.x += (targetRotX - root.rotation.x) * 0.06;

        coreMesh.rotation.y += speed * 1.4;
        coreMesh.rotation.x += speed * 0.55;
        wireMesh.rotation.y -= speed * 0.85;
        lotusGroup.rotation.z += speed * 0.38;
        const breathe = 1 + Math.sin(time * 2.2) * 0.04;
        lotusGroup.scale.setScalar(breathe);

        rings[0].rotation.z += speed * 1.05;
        rings[1].rotation.z -= speed * 0.82;
        rings[2].rotation.y += speed * 0.68;
        particles.rotation.y -= speed * 0.42;

        renderer.render(scene, camera);
      };
      animate();

      return () => {
        window.cancelAnimationFrame(frameId);
        container.removeEventListener('pointermove', onPointerMove);
        container.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointerup', onPointerUp);
        container.removeEventListener('pointerleave', onPointerLeave);
        if (resizeObserver) resizeObserver.disconnect();
        geometries.forEach((g) => g.dispose());
        materials.forEach((m) => m.dispose());
        renderer.dispose();
      };
    } catch {
      draw2DFallback();
      return undefined;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={containerRef} className={`relative w-full h-full ${className}`}>
      <canvas
        ref={canvasRef}
        className="w-full h-full block cursor-grab active:cursor-grabbing"
        aria-label="Interactive 3D Purity Lens with lotus halo and Dosha gyroscope"
      />
    </div>
  );
}
