import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import type { BookSession } from './BookSession';
import type { BookDims } from './BookDimensions';
import { useReaderStore, type NavActions } from '../../store/readerStore';
import type { PageLink } from '../../readers/interfaces/BookReaderAdapter';
import { PAGE_MESH } from './BookSession';

interface Props {
  session: BookSession;
  dims: BookDims;
  container: React.RefObject<HTMLElement | null>;
  controlsRef: React.MutableRefObject<OrbitControlsImpl | null>;
  nav: NavActions | null;
  wheelZoom: boolean;
  /** Mirrored book: convert screen space to book space by flipping x. */
  rtl?: boolean;
  onResetCamera: () => void;
}

interface Gesture {
  pointerId: number;
  touch: boolean;
  onBook: boolean;
  /** Swipe that doesn't bend a page (e.g. swiping left over a left-hand page): navigate on release. */
  swipe: 0 | 1 | -1;
  side: 'left' | 'right';
  startX: number;
  startZ: number;
  sx: number;
  sy: number;
  dragging: boolean;
  lastP: number;
  lastT: number;
  velocity: number;
}

const DRAG_THRESHOLD_PX = 7;
const SWIPE_MIN_PX = 36;

/**
 * Pointer Events (mouse, pen and touch share one code path) for turning pages.
 *
 * Listeners are attached in the *capture* phase on the scene's container, so they run
 * before OrbitControls. A press that lands on a page is claimed (propagation stopped)
 * and orbiting is disabled for that gesture; presses elsewhere fall through to the
 * camera controls. Taps turn a page; drags bend it under the finger; release completes
 * or settles back depending on position and flick velocity.
 */
export function PageInteraction({ session, dims, container, controlsRef, nav, wheelZoom, onResetCamera, rtl = false }: Props) {
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);

  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const { controller, motion } = session;
    const raycaster = new THREE.Raycaster();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    let gesture: Gesture | null = null;
    const activePointers = new Set<number>();
    let wheelAccum = 0;
    let wheelCooldown = 0;

    // Links on the two resting pages, fetched whenever the spread changes so a tap can
    // follow one straight away.
    const links = new Map<number, PageLink[]>();
    const visiblePages = () => {
      const { left, right } = controller.staticLeaves();
      return { right: right === null ? null : 2 * right, left: left === null ? null : 2 * left + 1 };
    };
    const prefetchLinks = () => {
      if (!session.links || rtl) return;
      const { left, right } = visiblePages();
      for (const i of [left, right]) {
        if (i === null || i >= session.pageCount || links.has(i)) continue;
        links.set(i, []);
        session.links(i).then((l) => links.set(i, l), () => undefined);
      }
    };
    prefetchLinks();
    const unsubLinks = controller.onChange(prefetchLinks);

    /** The link printed under a screen point, using the exact spot hit on the curved page. */
    const linkAt = (clientX: number, clientY: number): PageLink | null => {
      if (!session.links || rtl || controller.isBusy || motion.openness < 0.98) return null;
      const meshes = [scene.getObjectByName(PAGE_MESH.right), scene.getObjectByName(PAGE_MESH.left)].filter((m): m is THREE.Object3D => !!m?.visible);
      const r = el.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), camera);
      const h = raycaster.intersectObjects(meshes, false)[0];
      if (!h?.uv) return null;
      const isRight = h.object.name === PAGE_MESH.right;
      const page = isRight ? visiblePages().right : visiblePages().left;
      if (page === null) return null;
      // The left page shows the leaf's back face, mirrored along the page width.
      const x = isRight ? h.uv.x : 1 - h.uv.x;
      const y = 1 - h.uv.y;
      return links.get(page)?.find(({ rect: [lx, ly, lw, lh] }) => x >= lx && x <= lx + lw && y >= ly && y <= ly + lh) ?? null;
    };
    const follow = (link: PageLink) => {
      if (link.url) window.open(link.url, '_blank', 'noopener,noreferrer');
      else if (link.pageIndex !== undefined) nav?.goToPage(link.pageIndex);
    };

    const project = (clientX: number, clientY: number): THREE.Vector3 | null => {
      const r = el.getBoundingClientRect();
      const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      plane.constant = -(dims.coverT + dims.block * 0.5);
      if (!raycaster.ray.intersectPlane(plane, hit)) return null;
      // Everything below works in book space; a right-to-left book is mirrored in x.
      return rtl ? new THREE.Vector3(-hit.x, hit.y, hit.z) : hit.clone();
    };

    const onBook = (p: THREE.Vector3, open: boolean) => {
      const zOk = Math.abs(p.z) <= dims.H / 2 + dims.overhang;
      if (!open) return zOk && Math.abs(p.x) <= dims.W / 2 + dims.overhang + dims.block;
      return zOk && Math.abs(p.x) <= dims.W + dims.overhang;
    };

    const progressFor = (g: Gesture, x: number) => {
      const W = dims.W;
      if (g.side === 'right') return (g.startX - x) / Math.max(0.05, g.startX + W);
      return 1 - (x - g.startX) / Math.max(0.05, W - g.startX);
    };

    // Pointer capture throws NotFoundError for pointers that are no longer active (e.g. after
    // pointercancel). A throw here must never prevent a drag from being released.
    const capture = (id: number, on: boolean) => {
      try {
        if (on) el.setPointerCapture(id);
        else if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
      } catch {
        /* pointer already gone */
      }
    };

    const setControls = (enabled: boolean) => {
      if (controlsRef.current) controlsRef.current.enabled = enabled;
    };

    const onDown = (e: PointerEvent) => {
      activePointers.add(e.pointerId);
      if (gesture && activePointers.size > 1) {
        // Second finger: hand over to pinch-zoom.
        if (gesture.dragging) controller.cancelDrag();
        gesture = null;
        setControls(true);
        return;
      }
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const touch = e.pointerType !== 'mouse';
      const p = project(e.clientX, e.clientY);
      const open = motion.openness > 0.98;
      const hit = !!p && onBook(p, open);
      // Mouse: only presses on the book are page gestures; elsewhere they orbit the camera.
      // Touch: one finger always turns pages (two fingers zoom/rotate — see CameraController),
      // so page turning works on small screens even when the finger lands beside the page.
      if (!touch && !hit) return;
      if (!open) {
        if (hit) {
          e.stopPropagation();
          if (motion.openness < 0.02) nav?.open();
        }
        return;
      }
      if (!touch) {
        e.stopPropagation();
        setControls(false);
      }
      gesture = {
        pointerId: e.pointerId,
        touch,
        onBook: hit,
        swipe: 0,
        side: p && p.x >= 0 ? 'right' : 'left',
        startX: p?.x ?? 0,
        startZ: p?.z ?? 0,
        sx: e.clientX,
        sy: e.clientY,
        dragging: false,
        lastP: 0,
        lastT: performance.now(),
        velocity: 0,
      };
      capture(e.pointerId, true);
    };

    const onMove = (e: PointerEvent) => {
      const g = gesture;
      if (!g && e.pointerType === 'mouse') el.style.cursor = linkAt(e.clientX, e.clientY) ? 'pointer' : '';
      if (!g || e.pointerId !== g.pointerId) return;
      if (g.swipe) {
        e.preventDefault();
        return;
      }
      if (!g.dragging) {
        const dx = e.clientX - g.sx;
        const dy = e.clientY - g.sy;
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
        if (g.touch && Math.abs(dy) > Math.abs(dx) * 1.3) {
          // Mostly vertical: not a page gesture.
          gesture = null;
          return;
        }
        // The swipe's direction decides where to go (swipe left = next), mirrored for
        // right-to-left books; it bends a page only when that page is under the finger.
        const intent: 1 | -1 = dx < 0 !== rtl ? 1 : -1;
        const bendable = g.onBook && ((intent === 1 && g.side === 'right') || (intent === -1 && g.side === 'left'));
        const corner = THREE.MathUtils.clamp(g.startZ / (dims.H / 2), -1, 1);
        if (!bendable || !controller.beginDrag(intent, corner)) {
          g.swipe = intent;
          e.preventDefault();
          return;
        }
        if (g.touch) setControls(false);
        g.dragging = true;
        g.lastP = g.side === 'right' ? 0 : 1;
      }
      e.preventDefault();
      const p = project(e.clientX, e.clientY);
      if (!p) return;
      const prog = THREE.MathUtils.clamp(progressFor(g, p.x), 0, 1);
      const now = performance.now();
      const dt = Math.max(1, now - g.lastT) / 1000;
      const along = g.side === 'right' ? prog - g.lastP : g.lastP - prog;
      g.velocity = g.velocity * 0.6 + (along / dt) * 0.4;
      g.lastP = prog;
      g.lastT = now;
      controller.updateDrag(prog);
    };

    const onUp = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      const g = gesture;
      if (!g || e.pointerId !== g.pointerId) return;
      gesture = null;
      const link = !g.dragging && !g.swipe && e.type === 'pointerup' && g.onBook ? linkAt(e.clientX, e.clientY) : null;
      if (g.dragging) {
        // Stale velocity (finger rested before lifting) shouldn't fling the page.
        const v = performance.now() - g.lastT > 120 ? 0 : g.velocity;
        controller.endDrag(v);
      } else if (g.swipe && e.type === 'pointerup') {
        if (Math.abs(e.clientX - g.sx) > SWIPE_MIN_PX) {
          if (g.swipe === 1) nav?.next();
          else nav?.prev();
        }
      } else if (link) {
        follow(link);
      } else if (e.type === 'pointerup') {
        // Tap. Two-page spread: the page you tapped. Single page (phones) or off the book:
        // the half of the screen you tapped — right goes forward, left goes back.
        const single = useReaderStore.getState().layout === 'single';
        let forward: boolean;
        if (g.onBook && !single) forward = g.side === 'right';
        else {
          const r = el.getBoundingClientRect();
          forward = e.clientX - r.left > r.width / 2 !== rtl;
        }
        if (forward) nav?.next();
        else nav?.prev();
      }
      setControls(true);
      capture(e.pointerId, false);
    };

    const onDblClick = (e: MouseEvent) => {
      const p = project(e.clientX, e.clientY);
      if (!p || !onBook(p, motion.openness > 0.98)) onResetCamera();
    };

    const onWheel = (e: WheelEvent) => {
      // Trackpad pinch arrives as ctrl+wheel: always allowed (explicit zoom gesture).
      if (e.ctrlKey || wheelZoom) return;
      e.stopPropagation();
      e.preventDefault();
      // Two-finger horizontal swipe on a trackpad turns pages.
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        const now = performance.now();
        if (now < wheelCooldown) return;
        wheelAccum += e.deltaX;
        if (Math.abs(wheelAccum) > 60) {
          if (wheelAccum > 0 !== rtl) nav?.next();
          else nav?.prev();
          wheelAccum = 0;
          wheelCooldown = now + 550;
        }
      }
    };

    el.addEventListener('pointerdown', onDown, { capture: true });
    el.addEventListener('pointermove', onMove, { capture: true, passive: false });
    el.addEventListener('pointerup', onUp, { capture: true });
    el.addEventListener('pointercancel', onUp, { capture: true });
    el.addEventListener('dblclick', onDblClick);
    el.addEventListener('wheel', onWheel, { capture: true, passive: false });
    return () => {
      el.removeEventListener('pointerdown', onDown, { capture: true });
      el.removeEventListener('pointermove', onMove, { capture: true });
      el.removeEventListener('pointerup', onUp, { capture: true });
      el.removeEventListener('pointercancel', onUp, { capture: true });
      el.removeEventListener('dblclick', onDblClick);
      el.removeEventListener('wheel', onWheel, { capture: true });
      if (gesture?.dragging) controller.cancelDrag();
      setControls(true);
      unsubLinks();
      el.style.cursor = '';
    };
  }, [session, dims, container, controlsRef, nav, wheelZoom, onResetCamera, camera, scene, rtl]);

  return null;
}
