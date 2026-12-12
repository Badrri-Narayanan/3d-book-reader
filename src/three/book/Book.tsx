import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { BookSession } from './BookSession';
import type { BookDims } from './BookDimensions';
import { createLeafGeometry, deformLeaf, type LeafDims } from './PageGeometry';
import { createSpineGeometry, createStackGeometry, updateSpineGeometry } from './BookPages';
import { PAGE_MESH } from './BookSession';
import { PaperMaterial } from '../materials/PaperMaterial';
import { bindingColor, updateCoverMaterial } from '../materials/CoverMaterial';
import { canvasTexture, drawCoverArt, drawSpineArt, endpaperTexture, pageEdgeTexture } from '../materials/proceduralTextures';
import type { ThemeVisuals } from '../themes/types';
import type { QualitySettings } from '../../utils/quality';
import { highlights } from './highlights';
import { READING_MODES } from '../themes/readingModes';
import { useReadingModeStore } from '../../store/readingModeStore';
import { Hands } from './Hands';
import { HAND_LIFT, HAND_TILT } from '../scene/CameraController';

/** Leaves that can be animating at the same time (fast flipping / riffles). */
const POOL = 6;

interface Props {
  session: BookSession;
  dims: BookDims;
  theme: ThemeVisuals;
  quality: QualitySettings;
  /** Right-to-left (manga): the book is mirrored so the spine sits on the right. */
  rtl?: boolean;
  /** 'hand' raises and tilts the book towards the reader and shows hands holding it. */
  pose?: 'flat' | 'hand';
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

/**
 * The physical book. React renders the structure once; all motion (page curl, stacks,
 * cover hinge, spine) is applied imperatively in the frame loop from the controller's
 * state, so page turns never trigger React re-renders.
 */
export function Book({ session, dims, theme, quality, rtl = false, pose: bookPose = 'flat' }: Props) {
  const invalidate = useThree((s) => s.invalidate);
  const modeId = useReadingModeStore((s) => s.mode);
  const mode = READING_MODES[modeId];
  const { controller, textures, motion, pageCount } = session;

  const leafDims = useMemo<LeafDims>(
    () => ({ width: dims.W, height: dims.H, segX: quality.pageSegments[0], segZ: quality.pageSegments[1], gutter: dims.gutter }),
    [dims, quality.pageSegments],
  );

  // ---- Geometry (rebuilt only when the book's shape or quality changes) ----
  const geo = useMemo(() => {
    const cover = new RoundedBoxGeometry(dims.W + dims.overhang, dims.coverT, dims.H + 2 * dims.overhang, 3, Math.min(dims.radius, dims.coverT * 0.49));
    const art = new THREE.PlaneGeometry((dims.W + dims.overhang) * 0.965, (dims.H + 2 * dims.overhang) * 0.975);
    const endpaper = new THREE.PlaneGeometry(dims.W + dims.overhang * 0.4, dims.H + dims.overhang);
    return {
      right: createLeafGeometry(leafDims),
      left: createLeafGeometry(leafDims),
      pool: Array.from({ length: POOL }, () => createLeafGeometry(leafDims)),
      stack: createStackGeometry(dims),
      spine: createSpineGeometry(dims),
      cover,
      art,
      endpaper,
    };
  }, [dims, leafDims]);
  useEffect(
    () => () => {
      geo.right.dispose();
      geo.left.dispose();
      geo.pool.forEach((g) => g.dispose());
      geo.stack.dispose();
      geo.spine.dispose();
      geo.cover.dispose();
      geo.art.dispose();
      geo.endpaper.dispose();
    },
    [geo],
  );

  // ---- Materials (created once, retuned when the theme changes) ----
  const mats = useMemo(() => {
    const paper = () => new PaperMaterial({ color: '#ffffff', roughness: 0.9, grain: 0.05, gutter: 0.08 });
    const right = paper();
    const left = paper();
    // Static pages sit under turning leaves; push them back in depth to avoid z-fighting.
    [right, left].forEach((m) => {
      m.polygonOffset = true;
      m.polygonOffsetFactor = 1;
      m.polygonOffsetUnits = 1;
    });
    return {
      right,
      left,
      pool: Array.from({ length: POOL }, paper),
      cover: new THREE.MeshPhysicalMaterial(),
      art: new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.4, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -2 }),
      spine: new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide }),
      spineArt: new THREE.MeshStandardMaterial({ transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      edge: new THREE.MeshStandardMaterial({ map: pageEdgeTexture(), roughness: 0.95 }),
      endpaper: new THREE.MeshStandardMaterial({ roughness: 0.9 }),
    };
  }, []);
  useEffect(() => () => Object.values(mats).flat().forEach((m) => m.dispose()), [mats]);

  // Theme → material parameters. No geometry, texture or controller state is touched.
  useEffect(() => {
    // Reading modes recolour the page in the shader; the material tint then stays neutral.
    const paperColor = new THREE.Color(mode.remap > 0 ? '#ffffff' : theme.paper.color);
    [mats.right, mats.left, ...mats.pool].forEach((m) => {
      m.color.copy(paperColor);
      m.paper.uRemap.value = mode.remap;
      m.paper.uInk.value.set(mode.ink);
      m.paper.uPaperTone.value.set(mode.paper);
      m.paper.uGlow.value = mode.glow;
      m.paper.uMirror.value = rtl ? 1 : 0;
      m.roughness = theme.paper.roughness;
      m.paper.uGrain.value = theme.paper.grain;
      m.paper.uGutter.value = Math.min(0.2, (dims.gutter / dims.W) * 0.9);
      // The verso is very slightly cooler than the recto, as light passes through thin paper.
      m.paper.uBackTint.value.set(theme.paper.backTint).lerp(new THREE.Color(1, 1, 1), 0.6);
    });
    const binding = bindingColor(theme, session.meta.coverColor);
    updateCoverMaterial(mats.cover, theme, binding);
    updateCoverMaterial(mats.spine, theme, binding);
    mats.edge.color.set(theme.paper.edge);
    const tint = `#${binding.getHexString()}`;
    mats.endpaper.map = endpaperTexture(tint);
    mats.endpaper.needsUpdate = true;
    invalidate();
  }, [theme, mats, dims, session.meta.coverColor, invalidate, mode, rtl]);

  // Edge texture density follows the number of leaves.
  useEffect(() => {
    const tex = mats.edge.map;
    if (tex) {
      tex.repeat.set(1, Math.max(1, dims.leafCount / 120));
      tex.needsUpdate = true;
    }
  }, [mats, dims.leafCount]);

  // Cover and spine artwork (regenerated per theme: foil vs modern typography).
  useEffect(() => {
    let cancelled = false;
    let artTex: THREE.Texture | null = null;
    let spineTex: THREE.Texture | null = null;
    const binding = bindingColor(theme, session.meta.coverColor);
    void (async () => {
      const img = session.meta.coverDataUrl ? await loadImage(session.meta.coverDataUrl) : null;
      if (cancelled) return;
      artTex = canvasTexture(
        drawCoverArt({
          title: session.meta.title,
          author: session.meta.author,
          image: img,
          style: theme.cover.artStyle,
          binding: `#${binding.getHexString()}`,
          accent: theme.cover.accent,
          aspect: (dims.W + dims.overhang) / (dims.H + 2 * dims.overhang),
        }),
      );
      const foil = theme.cover.artStyle === 'foil';
      // The mirrored (right-to-left) book flips its artwork back so lettering reads correctly.
      if (rtl) {
        artTex.repeat.x = -1;
        artTex.offset.x = 1;
      }
      mats.art.map = artTex;
      mats.art.metalness = img ? 0 : foil ? 0.85 : 0;
      mats.art.roughness = img ? 0.45 : foil ? 0.3 : 0.4;
      mats.art.needsUpdate = true;
      spineTex = canvasTexture(drawSpineArt({ title: session.meta.title, author: session.meta.author, color: foil ? theme.cover.accent : '#ffffff', style: theme.cover.artStyle }));
      mats.spineArt.map = spineTex;
      mats.spineArt.metalness = foil ? 0.85 : 0;
      mats.spineArt.roughness = 0.35;
      mats.spineArt.needsUpdate = true;
      invalidate();
    })();
    return () => {
      cancelled = true;
      artTex?.dispose();
      spineTex?.dispose();
    };
  }, [theme, session.meta, mats, dims, invalidate, rtl]);

  useEffect(() => highlights.subscribe(invalidate), [invalidate]);
  useEffect(() => invalidate(), [bookPose, invalidate]);

  // ---- Texture requests follow the controller (not the frame loop) ----
  useEffect(() => {
    let lastKey = '';
    const request = () => {
      const { left, right } = controller.staticLeaves();
      const pages: number[] = [];
      if (right !== null) pages.push(2 * right);
      if (left !== null) pages.push(2 * left + 1);
      controller.active.forEach((a) => pages.push(2 * a.leaf, 2 * a.leaf + 1));
      const p = controller.position;
      // Prefetch the neighbouring spreads in reading order.
      pages.push(2 * p, 2 * p - 1, 2 * p + 1, 2 * p + 2, 2 * p - 2, 2 * p - 3, 2 * p + 3, 2 * p - 4);
      const key = pages.join(',');
      if (key !== lastKey) {
        lastKey = key;
        textures.request(pages);
      }
      invalidate();
    };
    request();
    return controller.onChange(request);
  }, [controller, textures, invalidate]);

  // ---- Refs for imperative updates ----
  const root = useRef<THREE.Group>(null);
  const pivot = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const rightPage = useRef<THREE.Mesh>(null);
  const leftPage = useRef<THREE.Mesh>(null);
  const rightStack = useRef<THREE.Mesh>(null);
  const leftStack = useRef<THREE.Mesh>(null);
  const poolRefs = useRef<(THREE.Mesh | null)[]>([]);
  const frame = useRef({ left: controller.leftAmount(), hL: -1, hR: -1, open: -1 });
  const poseRef = useRef<THREE.Group>(null);
  const poseState = useRef({ t: bookPose === 'hand' ? 1 : 0 });
  const stackHeights = useRef({ left: 0, right: 0 });
  const [handsVisible, setHandsVisible] = useState(false);
  // New geometry (theme/quality/page-count change) must be re-posed on the next frame.
  useEffect(() => {
    frame.current.hL = -1;
    frame.current.hR = -1;
    frame.current.open = -1;
    invalidate();
  }, [geo, invalidate]);

  useFrame((_, dt) => {
    const f = frame.current;
    const tex = (i: number) => (i >= 0 && i < pageCount ? textures.get(i) : null);

    // Stack thickness tracks turning leaves exactly; big jumps are eased so stacks "flow".
    const target = controller.leftAmount();
    if (Math.abs(target - f.left) <= 1.001) f.left = target;
    else {
      f.left += (target - f.left) * Math.min(1, dt * 7);
      invalidate();
    }
    const hL = f.left * dims.leafT;
    const hR = Math.max(0, dims.leafCount - f.left) * dims.leafT;
    const heightsChanged = Math.abs(hL - f.hL) > 1e-6 || Math.abs(hR - f.hR) > 1e-6;

    if (rightStack.current && leftStack.current) {
      // The stack top rises (or dips) from the hinge at the spine to the stack height:
      // morph target 0 blends the gutter curve's start from 0 up to the hinge height.
      for (const [mesh, h] of [[rightStack.current, hR], [leftStack.current, hL]] as const) {
        mesh.visible = h > 1e-4;
        mesh.scale.y = Math.max(h, 1e-4);
        if (!mesh.morphTargetInfluences) mesh.updateMorphTargets();
        if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[0] = dims.hinge / Math.max(h, 1e-4);
      }
    }

    // Static pages: faces lying on top of each stack.
    const { left, right } = controller.staticLeaves();
    const pose = { dir: 1 as const, curl: 0, corner: 0, hingeY: dims.coverT + dims.hinge + 0.0008, liftRight: hR - dims.hinge, liftLeft: hL - dims.hinge };
    if (rightPage.current) {
      rightPage.current.visible = right !== null;
      if (right !== null) {
        mats.right.setPages(tex(2 * right), null);
        mats.right.setHighlights('front', highlights.forPage(2 * right));
      }
    }
    if (leftPage.current) {
      leftPage.current.visible = left !== null;
      if (left !== null) {
        mats.left.setPages(null, tex(2 * left + 1));
        mats.left.setHighlights('back', highlights.forPage(2 * left + 1));
      }
    }
    if (heightsChanged) {
      deformLeaf(geo.right.attributes.position.array as Float32Array, leafDims, { ...pose, p: 0 });
      deformLeaf(geo.left.attributes.position.array as Float32Array, leafDims, { ...pose, p: 1 });
      for (const g of [geo.right, geo.left]) {
        g.attributes.position.needsUpdate = true;
        g.computeVertexNormals();
        g.computeBoundingSphere(); // keeps culling and link hit-testing in step with the shape
      }
    }

    // Turning leaves.
    const isOpen = motion.openness >= 0.999;
    for (let i = 0; i < POOL; i++) {
      const mesh = poolRefs.current[i];
      if (!mesh) continue;
      const a = controller.active[i];
      mesh.visible = isOpen && !!a;
      if (!a || !isOpen) continue;
      const g = geo.pool[i];
      deformLeaf(g.attributes.position.array as Float32Array, leafDims, {
        p: a.p,
        dir: a.dir,
        curl: a.curl,
        corner: a.corner,
        hingeY: dims.coverT + dims.hinge + 0.0018 + i * 0.0008,
        liftRight: hR - dims.hinge,
        liftLeft: hL - dims.hinge,
      });
      g.attributes.position.needsUpdate = true;
      g.computeVertexNormals();
      g.computeBoundingSphere();
      mats.pool[i].setPages(tex(2 * a.leaf), tex(2 * a.leaf + 1));
      mats.pool[i].setHighlights('front', highlights.forPage(2 * a.leaf));
      mats.pool[i].setHighlights('back', highlights.forPage(2 * a.leaf + 1));
      // A lifted page turns away from the lamp but stays bright from bounce and
      // transmitted light; zero at rest so the leaf matches the static page exactly.
      mats.pool[i].paper.uTranslucent.value = theme.paper.translucency * Math.sin(Math.PI * a.p);
    }

    // Covers, hinge and spine.
    if (motion.openness !== f.open || heightsChanged) {
      const o = motion.openness;
      const axis = dims.coverT + (hL + hR) / 2;
      if (pivot.current && inner.current && root.current) {
        pivot.current.position.y = axis;
        inner.current.position.y = -axis;
        pivot.current.rotation.z = -Math.PI * (1 - o);
        // Closed, the book is centred on its block; open, on its spine.
        root.current.position.x = -(dims.W / 2) * (1 - o);
      }
      updateSpineGeometry(geo.spine, dims, o, hL, hR);
      f.open = o;
    }
    if (root.current) root.current.position.y = motion.lift;
    stackHeights.current.left = hL;
    stackHeights.current.right = hR;
    // Ease between lying on the desk and being held up (in-hand viewpoint).
    const ps = poseState.current;
    const goal = bookPose === 'hand' ? 1 : 0;
    if (Math.abs(goal - ps.t) > 0.001) {
      ps.t += (goal - ps.t) * Math.min(1, dt * 4);
      if (Math.abs(goal - ps.t) <= 0.001) ps.t = goal;
      invalidate();
    }
    if (poseRef.current) {
      const e = ps.t * ps.t * (3 - 2 * ps.t);
      poseRef.current.rotation.x = HAND_TILT * e;
      poseRef.current.position.y = HAND_LIFT * e;
    }
    const showHands = bookPose === 'hand' && ps.t > 0.6 && motion.openness > 0.98;
    if (showHands !== handsVisible) setHandsVisible(showHands);
    f.hL = hL;
    f.hR = hR;
  });

  const coverW = dims.W + dims.overhang;
  const shadows = quality.shadows;

  return (
    <group ref={poseRef}>
    <group scale-x={rtl ? -1 : 1}>
    <group ref={root}>
      <Hands dims={dims} visible={handsVisible} heights={stackHeights.current} shadows={shadows} />
      {/* Back board, lying on the desk under the right-hand pages. */}
      <mesh geometry={geo.cover} material={mats.cover} position={[coverW / 2, dims.coverT / 2, 0]} castShadow={shadows} receiveShadow={shadows} />
      <mesh geometry={geo.endpaper} material={mats.endpaper} position={[(dims.W + dims.overhang * 0.4) / 2, dims.coverT + 0.0004, 0]} rotation-x={-Math.PI / 2} receiveShadow={shadows} />
      <mesh ref={rightStack} geometry={geo.stack} material={mats.edge} position={[0, dims.coverT, 0]} receiveShadow={shadows} castShadow={shadows} />
      <mesh ref={rightPage} name={PAGE_MESH.right} geometry={geo.right} material={mats.right} receiveShadow={shadows} />

      {geo.pool.map((g, i) => (
        <mesh
          key={i}
          ref={(m) => {
            poolRefs.current[i] = m;
          }}
          geometry={g}
          material={mats.pool[i]}
          visible={false}
          castShadow={shadows}
          // A thin double-sided sheet that receives its own shadow shows acne and a flat
          // grey band along the curl; the leaf is shaded by its own normals instead.
          receiveShadow={false}
          frustumCulled={false}
        />
      ))}

      <mesh geometry={geo.spine} material={mats.spine} castShadow={shadows} frustumCulled={false} />
      <mesh geometry={geo.spine} material={mats.spineArt} frustumCulled={false} renderOrder={1} />

      {/* Front board hinge: the left-hand stack and page ride on it, so closing sweeps them over. */}
      <group ref={pivot}>
        <group ref={inner}>
          <mesh geometry={geo.cover} material={mats.cover} position={[-coverW / 2, dims.coverT / 2, 0]} castShadow={shadows} receiveShadow={shadows} />
          {/* Cover artwork on the outer face (faces down while open, up when closed). */}
          <mesh geometry={geo.art} material={mats.art} position={[-coverW / 2, -0.0012, 0]} rotation={[Math.PI / 2, 0, Math.PI]} />
          <mesh geometry={geo.endpaper} material={mats.endpaper} position={[-(dims.W + dims.overhang * 0.4) / 2, dims.coverT + 0.0004, 0]} rotation-x={-Math.PI / 2} receiveShadow={shadows} />
          <mesh ref={leftStack} geometry={geo.stack} material={mats.edge} position={[0, dims.coverT, 0]} scale-x={-1} receiveShadow={shadows} castShadow={shadows} />
          <mesh ref={leftPage} name={PAGE_MESH.left} geometry={geo.left} material={mats.left} receiveShadow={shadows} />
        </group>
      </group>
    </group>
    </group>
    </group>
  );
}
