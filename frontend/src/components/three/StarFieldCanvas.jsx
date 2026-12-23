import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

/**
 * Calm, GPU-friendly drifting star/pollen particle canvas (no spiral rings).
 * Supports both light (`variant="light"`) and dark (`variant="dark"`) surfaces,
 * resizes via ResizeObserver, disposes WebGL resources cleanly on unmount, and
 * degrades gracefully under prefers-reduced-motion.
 */
export default function StarFieldCanvas({ variant = 'dark' }) {
  const canvasRef = useRef(null);
  const matsRef = useRef(null);

  // React dynamically when light/dark variant toggles
  useEffect(() => {
    const mats = matsRef.current;
    if (!mats) return;
    if (variant === 'light') {
      mats.pMat.color.setHex(0xb87a24);
      mats.pMat.opacity = 0.42;
      mats.farMat.color.setHex(0x1f6b4f);
      mats.farMat.opacity = 0.28;
    } else {
      mats.pMat.color.setHex(0xe6d4a7);
      mats.pMat.opacity = 0.46;
      mats.farMat.color.setHex(0x6ee7b7);
      mats.farMat.opacity = 0.28;
    }
  }, [variant]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;

    const parent = canvas.parentElement;
    let renderer;
    let frameId;
    let resizeObserver;
    const geometries = [];
    const materials = [];

    try {
      const width = parent?.clientWidth || window.innerWidth / 2;
      const height = parent?.clientHeight || window.innerHeight;

      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: false,
        powerPreference: 'low-power',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setSize(width, height, false);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
      camera.position.z = 8;

      const count = 110;
      const positions = new Float32Array(count * 3);
      const speeds = new Float32Array(count);

      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 16;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 11;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 6;
        speeds[i] = 0.0014 + Math.random() * 0.0028;
      }

      const isLight = variant === 'light';
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const pMat = new THREE.PointsMaterial({
        color: isLight ? 0xb87a24 : 0xe6d4a7,
        size: 0.072,
        transparent: true,
        opacity: isLight ? 0.42 : 0.46,
        depthWrite: false,
      });
      geometries.push(pGeo);
      materials.push(pMat);

      const points = new THREE.Points(pGeo, pMat);
      scene.add(points);

      const farCount = 55;
      const farPos = new Float32Array(farCount * 3);
      for (let i = 0; i < farCount; i++) {
        farPos[i * 3] = (Math.random() - 0.5) * 20;
        farPos[i * 3 + 1] = (Math.random() - 0.5) * 14;
        farPos[i * 3 + 2] = -2 - Math.random() * 4;
      }
      const farGeo = new THREE.BufferGeometry();
      farGeo.setAttribute('position', new THREE.BufferAttribute(farPos, 3));
      const farMat = new THREE.PointsMaterial({
        color: isLight ? 0x1f6b4f : 0x6ee7b7,
        size: 0.055,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      });
      geometries.push(farGeo);
      materials.push(farMat);
      matsRef.current = { pMat, farMat };

      const farStars = new THREE.Points(farGeo, farMat);
      scene.add(farStars);

      let targetX = 0;
      let targetY = 0;
      const onPointerMove = (e) => {
        targetX = (e.clientX / window.innerWidth - 0.5) * 0.45;
        targetY = (e.clientY / window.innerHeight - 0.5) * 0.35;
      };
      window.addEventListener('pointermove', onPointerMove, { passive: true });

      const onResize = () => {
        const w = parent?.clientWidth || window.innerWidth / 2;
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

      const animate = () => {
        frameId = window.requestAnimationFrame(animate);

        const attr = pGeo.getAttribute('position');
        for (let i = 0; i < count; i++) {
          let y = attr.getY(i) + speeds[i];
          if (y > 5.8) y = -5.8;
          attr.setY(i, y);
        }
        attr.needsUpdate = true;

        points.rotation.y += (targetX * 0.18 - points.rotation.y) * 0.025;
        points.rotation.x += (targetY * 0.14 - points.rotation.x) * 0.025;
        farStars.rotation.y += (-targetX * 0.08 - farStars.rotation.y) * 0.02;
        farStars.rotation.z += 0.00025;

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
        matsRef.current = null;
        renderer.dispose();
      };
    } catch {
      return undefined;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none z-10"
    />
  );
}
