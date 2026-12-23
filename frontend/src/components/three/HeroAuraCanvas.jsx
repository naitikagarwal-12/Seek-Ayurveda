import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

/**
 * Lightweight, GPU-friendly ambient particle & subtle aura field for the
 * full-bleed Homepage hero. Drifts softly like pollen/energy specks in a
 * misty forest sanctuary, reacts gently to pointer movement, disposes cleanly
 * on unmount, and skips WebGL under reduced motion.
 */
export default function HeroAuraCanvas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;

    const parent = canvas.parentElement;
    const isMobile = window.innerWidth < 640;

    let renderer;
    let frameId;
    let resizeObserver;
    const geometries = [];
    const materials = [];

    try {
      const width = parent?.clientWidth || window.innerWidth;
      const height = parent?.clientHeight || window.innerHeight;

      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: false,
        powerPreference: 'low-power',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.75));
      renderer.setSize(width, height, false);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
      camera.position.z = 8;

      const count = isMobile ? 48 : 96;
      const positions = new Float32Array(count * 3);
      const speeds = new Float32Array(count);

      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 18;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 10;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 6;
        speeds[i] = 0.0018 + Math.random() * 0.0032;
      }

      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const pMat = new THREE.PointsMaterial({
        color: 0xe6d4a7,
        size: isMobile ? 0.085 : 0.075,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      geometries.push(pGeo);
      materials.push(pMat);
      const points = new THREE.Points(pGeo, pMat);
      scene.add(points);

      // Subtle translucent botanical aura ring in the center background
      const ringGeo = new THREE.TorusGeometry(3.2, 0.012, 10, 120);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x6ee7b7,
        transparent: true,
        opacity: 0.14,
      });
      geometries.push(ringGeo);
      materials.push(ringMat);
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = 1.15;
      scene.add(ring);

      const ring2Geo = new THREE.TorusGeometry(3.9, 0.009, 10, 120);
      const ring2Mat = new THREE.MeshBasicMaterial({
        color: 0xf6e4b8,
        transparent: true,
        opacity: 0.1,
      });
      geometries.push(ring2Geo);
      materials.push(ring2Mat);
      const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
      ring2.rotation.x = 1.25;
      ring2.rotation.y = 0.35;
      scene.add(ring2);

      let targetX = 0;
      let targetY = 0;
      const onPointerMove = (e) => {
        targetX = (e.clientX / window.innerWidth - 0.5) * 0.6;
        targetY = (e.clientY / window.innerHeight - 0.5) * 0.4;
      };
      window.addEventListener('pointermove', onPointerMove, { passive: true });

      const onResize = () => {
        const w = parent?.clientWidth || window.innerWidth;
        const h = parent?.clientHeight || window.innerHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      };
      if (parent && typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(onResize);
        resizeObserver.observe(parent);
      } else {
        window.addEventListener('resize', onResize);
      }

      let t = 0;
      const animate = () => {
        frameId = window.requestAnimationFrame(animate);
        t += 0.003;

        const attr = pGeo.getAttribute('position');
        for (let i = 0; i < count; i++) {
          let y = attr.getY(i) + speeds[i];
          if (y > 5.2) y = -5.2;
          attr.setY(i, y);
        }
        attr.needsUpdate = true;

        points.rotation.y += (targetX * 0.25 - points.rotation.y) * 0.03;
        points.rotation.x += (targetY * 0.18 - points.rotation.x) * 0.03;

        ring.rotation.z = t * 0.5;
        ring2.rotation.z = -t * 0.35;

        renderer.render(scene, camera);
      };
      animate();

      return () => {
        window.cancelAnimationFrame(frameId);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('resize', onResize);
        if (resizeObserver) resizeObserver.disconnect();
        geometries.forEach((g) => g.dispose());
        materials.forEach((m) => m.dispose());
        renderer.dispose();
      };
    } catch {
      return undefined;
    }
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none z-10"
    />
  );
}
