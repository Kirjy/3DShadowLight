import Module from 'manifold-3d';
import type { CrossSection, Manifold } from 'manifold-3d';
import { BufferAttribute, BufferGeometry } from 'three';
import type { Polygon } from '../mask/contours';
import { msg, TranslatableError } from '../i18n';

/**
 * Solid-geometry kernel: Manifold (WASM). Every boolean result is a closed,
 * outward-facing (manifold) mesh, which slicers require.
 */
export type Kernel = Awaited<ReturnType<typeof Module>>;

let instance: Kernel | null = null;
let loading: Promise<Kernel> | null = null;

/**
 * Loads the WASM module once. In the browser pass the bundled .wasm URL;
 * under Node the module finds the file next to itself.
 */
export function initKernel(wasmUrl?: string): Promise<Kernel> {
  if (instance) return Promise.resolve(instance);
  if (!loading) {
    loading = Module(wasmUrl ? { locateFile: () => wasmUrl } : undefined).then((k) => {
      k.setup();
      instance = k;
      return k;
    });
    loading.catch(() => {
      loading = null;
    });
  }
  return loading;
}

export function kernel(): Kernel {
  if (!instance) throw new TranslatableError(msg('errors.engineLoading'));
  return instance;
}

interface Deletable {
  delete(): void;
}

/** Tracks WASM objects created by `fn` and frees them all afterwards (they are not garbage collected). */
export function withScope<T>(fn: (keep: <O extends Deletable>(o: O) => O) => T): T {
  const owned: Deletable[] = [];
  try {
    return fn((o) => {
      owned.push(o);
      return o;
    });
  } finally {
    for (const o of owned) o.delete();
  }
}

/** Outer loops counter-clockwise, holes clockwise: the "Positive" fill rule keeps exactly the solid. */
export function crossSection(k: Kernel, polys: readonly Polygon[]): CrossSection {
  const contours = polys.flatMap((p) => [p.outer, ...p.holes]).map((c) => c.map(([x, y]) => [x, y] as [number, number]));
  return new k.CrossSection(contours);
}

/** Flat-shaded Three.js geometry from a manifold (positions shared exactly across faces). */
export function toGeometry(m: Manifold): BufferGeometry {
  const mesh = m.getMesh();
  const { numProp, vertProperties, triVerts } = mesh;
  const positions = new Float32Array(triVerts.length * 3);
  for (let t = 0; t < triVerts.length; t++) {
    const v = triVerts[t] * numProp;
    positions[t * 3] = vertProperties[v];
    positions[t * 3 + 1] = vertProperties[v + 1];
    positions[t * 3 + 2] = vertProperties[v + 2];
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(positions, 3));
  g.computeVertexNormals();
  return g;
}
