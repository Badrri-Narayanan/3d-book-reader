import type { QualityLevel } from '../types/settings';

export interface QualitySettings {
  level: QualityLevel;
  /** Device pixel ratio range for the canvas. */
  dpr: [number, number];
  antialias: boolean;
  shadows: boolean;
  shadowMapSize: number;
  /** Page texture height in pixels (before zoom boost). */
  pageTexture: number;
  /** Max page textures resident on the GPU. */
  textureCache: number;
  /** Page grid subdivisions [along width, along height]. */
  pageSegments: [number, number];
  environment: boolean;
  deskTexture: number;
  contactShadows: boolean;
}

export const QUALITY_PRESETS: Record<QualityLevel, QualitySettings> = {
  high: { level: 'high', dpr: [1, 2], antialias: true, shadows: true, shadowMapSize: 2048, pageTexture: 2048, textureCache: 16, pageSegments: [48, 14], environment: true, deskTexture: 1024, contactShadows: true },
  balanced: { level: 'balanced', dpr: [1, 1.5], antialias: true, shadows: true, shadowMapSize: 1024, pageTexture: 1536, textureCache: 12, pageSegments: [34, 10], environment: true, deskTexture: 768, contactShadows: true },
  performance: { level: 'performance', dpr: [0.85, 1], antialias: false, shadows: false, shadowMapSize: 512, pageTexture: 1024, textureCache: 8, pageSegments: [22, 6], environment: false, deskTexture: 512, contactShadows: false },
};

export interface DeviceProfile {
  renderer: string;
  maxTextureSize: number;
  dpr: number;
  cores: number;
  memoryGb: number | null;
  touch: boolean;
  screenArea: number;
  webgl2: boolean;
}

export function probeDevice(): DeviceProfile {
  let renderer = '';
  let maxTextureSize = 4096;
  let webgl2 = false;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') as WebGL2RenderingContext | null) ?? (c.getContext('webgl') as WebGLRenderingContext | null);
    if (gl) {
      webgl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
      maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    /* no WebGL — handled by the WebGL fallback screen */
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    renderer,
    maxTextureSize,
    dpr: window.devicePixelRatio || 1,
    cores: navigator.hardwareConcurrency || 4,
    memoryGb: nav.deviceMemory ?? null,
    touch: matchMedia?.('(pointer: coarse)').matches ?? false,
    screenArea: window.screen.width * window.screen.height,
    webgl2,
  };
}

/**
 * Pick a quality level from capabilities rather than device type alone:
 * GPU family, cores, memory, texture limits and pixel density all contribute.
 */
export function detectQuality(p: DeviceProfile): QualityLevel {
  let score = 0;
  const r = p.renderer.toLowerCase();
  if (/apple m\d|apple gpu|nvidia|geforce|rtx|radeon rx|radeon pro|arc a/.test(r)) score += 3;
  else if (/intel.*(iris|xe)|adreno.*(7\d\d|8\d\d)|mali-g7\d|immortalis/.test(r)) score += 1;
  else if (/swiftshader|llvmpipe|software|mali-[t4]|adreno.*[3-5]\d\d|powervr/.test(r)) score -= 3;
  if (p.cores >= 8) score += 1;
  if (p.cores <= 4) score -= 1;
  if (p.memoryGb !== null && p.memoryGb <= 3) score -= 2;
  if (p.maxTextureSize < 4096) score -= 2;
  if (!p.webgl2) score -= 2;
  if (p.touch && p.dpr >= 3) score -= 1; // phones: many pixels, small thermal budget
  if (score >= 3) return 'high';
  if (score >= 0) return 'balanced';
  return 'performance';
}

export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}
