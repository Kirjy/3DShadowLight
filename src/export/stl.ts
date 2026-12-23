import { t } from '../i18n';
import { BufferGeometry, Mesh } from 'three';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { zipSync } from 'fflate';
import type { LampModel } from '../model/lamp';

export function geometryToStl(geometry: BufferGeometry): Uint8Array {
  const view = new STLExporter().parse(new Mesh(geometry), { binary: true }) as DataView;
  return new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
}

/** STL files for every separate part, keyed by file name. */
export function partFiles(model: LampModel): Record<string, Uint8Array> {
  const files: Record<string, Uint8Array> = { 'base_plate_with_tower.stl': geometryToStl(model.plate) };
  for (const wall of model.walls) files[`wall_${wall.id}.stl`] = geometryToStl(wall.flat);
  return files;
}

export function zipFiles(files: Record<string, Uint8Array>, readme: string): Uint8Array {
  return zipSync({ ...files, 'README.txt': new TextEncoder().encode(readme) }, { level: 6 });
}

export function assemblyNotes(model: LampModel): string {
  const p = model.params;
  return [
    t('notes.title'),
    '',
    t('notes.sizes', { plate: p.plateSize, walls: p.wallHeight, light: p.lightHeight }),
    '',
    t('notes.step1'),
    t('notes.step2'),
    t('notes.step3'),
    t('notes.step4'),
    t('notes.step5', { protrusion: p.ledProtrusion }),
    ...(p.socketDepth > 0 ? [t('notes.socket', { diameter: p.socketDiameter, depth: p.socketDepth })] : []),
    '',
  ].join('\n');
}

export function download(data: Uint8Array, fileName: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
