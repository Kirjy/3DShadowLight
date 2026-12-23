import {
  AmbientLight, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PointLight, Scene,
  SphereGeometry, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { LampModel } from '../model/lamp';

const SHADOW_MAP_SIZE = 2048;
const LIGHT_GLOW_RADIUS = 2.5;

/**
 * 3D preview. The mount wall is the XY plane facing +z, so the default
 * camera looks at the lamp the way you would in the room.
 */
export class LampScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(40, 1, 1, 10000);
  private readonly controls: OrbitControls;
  private readonly lampGroup = new Group();
  private readonly studio = new Group();
  private readonly mountWall: Mesh;
  private readonly lampLight = new PointLight(0xfff1d6, 2.2, 0, 0);
  private readonly glow = new Mesh(new SphereGeometry(LIGHT_GLOW_RADIUS, 16, 12), new MeshBasicMaterial({ color: 0xfff4c2 }));
  private readonly ambient = new AmbientLight(0xffffff, 0.035);
  private readonly plateMat = new MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.8 });
  private readonly wallMat = new MeshStandardMaterial({ color: 0xd8cfc0, roughness: 0.75 });
  private lightMode = false;
  private readonly resizeObserver: ResizeObserver;

  constructor(private readonly container: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;

    const hemi = new HemisphereLight(0xffffff, 0x8a8170, 1.4);
    const sun = new DirectionalLight(0xffffff, 1.6);
    sun.position.set(300, 400, 600);
    this.studio.add(hemi, sun);

    this.mountWall = new Mesh(new PlaneGeometry(1, 1), new MeshStandardMaterial({ color: 0xf3f0ea, roughness: 0.95 }));
    this.mountWall.receiveShadow = true;
    this.mountWall.position.z = -0.05;

    this.lampLight.castShadow = true;
    this.lampLight.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    this.lampLight.shadow.bias = -0.0004;
    this.lampLight.shadow.radius = 1.5;

    this.scene.add(this.studio, this.ambient, this.mountWall, this.lampGroup, this.lampLight, this.glow);
    this.applyMode();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.renderer.setAnimationLoop(() => {
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    });
  }

  setModel(model: LampModel | null): void {
    for (const child of [...this.lampGroup.children]) {
      this.lampGroup.remove(child);
      if (child instanceof Mesh) child.geometry.dispose();
    }
    if (!model) return;

    const plate = new Mesh(model.plate, this.plateMat);
    plate.receiveShadow = true;
    this.lampGroup.add(plate);
    for (const wall of model.walls) {
      const mesh = new Mesh(wall.flat.clone().applyMatrix4(wall.placement), this.wallMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.lampGroup.add(mesh);
    }

    const { lightHeight } = model.params;
    const reach = model.layout.ringOuterHalf;
    const wallSize = Math.max(reach * 2.6, model.layout.shadowImageSide * 1.2);
    this.mountWall.scale.set(wallSize, wallSize, 1);
    this.lampLight.position.set(0, 0, lightHeight);
    this.lampLight.shadow.camera.near = 0.5;
    this.lampLight.shadow.camera.far = wallSize * 2;
    this.lampLight.shadow.needsUpdate = true;
    this.glow.position.set(0, 0, lightHeight);
    this.frame(reach, lightHeight);
  }

  setLightMode(on: boolean): void {
    this.lightMode = on;
    this.applyMode();
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    this.renderer.setAnimationLoop(null);
    this.renderer.dispose();
    this.container.removeChild(this.renderer.domElement);
  }

  private applyMode(): void {
    const on = this.lightMode;
    this.studio.visible = !on;
    this.lampLight.visible = on;
    this.glow.visible = on;
    this.ambient.intensity = on ? 0.035 : 0.25;
    this.scene.background = new Color(on ? 0x07080b : 0x1d2026);
  }

  private frame(reach: number, height: number): void {
    const d = reach * 2.4;
    this.camera.position.set(d * 0.35, -d * 0.45, d * 0.95);
    this.controls.target.set(0, 0, height * 0.35);
    this.camera.far = d * 20;
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  private resize(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
}
