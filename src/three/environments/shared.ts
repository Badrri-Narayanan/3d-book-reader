import * as THREE from 'three';

/** Shared time uniform for every animated environment shader (updated once per frame). */
export const envTime = { value: 0 };

/** World scale: the book page is 1.6 units ≈ 24 cm. */
export const CM = 1.6 / 24;
export const M = CM * 100;

/** Table top under the book sits at y = 0; the floor a table-height below. */
export const FLOOR_Y = -0.74 * M;

export const color = (c: string) => new THREE.Color(c);
