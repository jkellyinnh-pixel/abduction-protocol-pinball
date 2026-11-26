import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { PLAYFIELD_CONFIG } from '../table/PlayfieldConfig';

export type CameraMode = 'classic' | 'follow' | 'overhead' | 'ufo';

export class SceneManager {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly composer: EffectComposer;

  private bloomPass: UnrealBloomPass;
  private cameraMode: CameraMode = 'classic';
  private targetCamPos = new THREE.Vector3();
  private targetLookAt = new THREE.Vector3();
  private currentLookAt = new THREE.Vector3(0, 0, 0.5);
  private shakeOffset = new THREE.Vector3();

  constructor(container: HTMLElement) {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04060c);
    this.scene.fog = new THREE.FogExp2(0x04060c, 0.022);

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    this.applyCameraPreset('classic', true);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    this.buildSciFiEnvironment();
    this.setupLighting();

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.52, // strength
      0.35, // radius
      0.82  // threshold
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    window.addEventListener('resize', this.onResize);
  }

  private buildSciFiEnvironment(): void {
    // Procedural studio/sci-fi environment map so chrome balls and metallic rails gleam
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x050914);

    const panelGeo = new THREE.PlaneGeometry(10, 4);
    const cyanPanel = new THREE.Mesh(
      panelGeo,
      new THREE.MeshBasicMaterial({ color: PLAYFIELD_CONFIG.colors.cyan, side: THREE.DoubleSide })
    );
    cyanPanel.position.set(-6, 8, -2);
    cyanPanel.lookAt(0, 0, 0);
    envScene.add(cyanPanel);

    const magentaPanel = new THREE.Mesh(
      panelGeo,
      new THREE.MeshBasicMaterial({ color: PLAYFIELD_CONFIG.colors.magenta, side: THREE.DoubleSide })
    );
    magentaPanel.position.set(6, 7, 2);
    magentaPanel.lookAt(0, 0, 0);
    envScene.add(magentaPanel);

    const overheadStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(4, 14),
      new THREE.MeshBasicMaterial({ color: 0xe6f9ff, side: THREE.DoubleSide })
    );
    overheadStrip.position.set(0, 12, 0);
    overheadStrip.rotation.x = Math.PI / 2;
    envScene.add(overheadStrip);

    const envRT = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = envRT.texture;
    pmrem.dispose();
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0x88d8ff, 0x0b1024, 0.75);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xeef9ff, 1.8);
    keyLight.position.set(4.5, 13.0, 5.0);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 30;
    keyLight.shadow.camera.left = -5;
    keyLight.shadow.camera.right = 5;
    keyLight.shadow.camera.top = 8;
    keyLight.shadow.camera.bottom = -8;
    keyLight.shadow.bias = -0.0005;
    this.scene.add(keyLight);

    const upperCyan = new THREE.PointLight(PLAYFIELD_CONFIG.colors.cyan, 6.0, 11.0, 1.5);
    upperCyan.position.set(-1.5, 2.5, -3.5);
    this.scene.add(upperCyan);

    const lowerMagenta = new THREE.PointLight(PLAYFIELD_CONFIG.colors.magenta, 5.0, 11.0, 1.5);
    lowerMagenta.position.set(1.6, 2.2, 3.2);
    this.scene.add(lowerMagenta);
  }

  public toggleCameraMode(): CameraMode {
    const order: CameraMode[] = ['classic', 'follow', 'overhead', 'ufo'];
    const idx = order.indexOf(this.cameraMode);
    const next = order[(idx + 1) % order.length];
    this.applyCameraPreset(next, false);
    return next;
  }

  public getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  public applyCameraPreset(mode: CameraMode, immediate = false): void {
    this.cameraMode = mode;
    if (mode === 'classic') {
      this.targetCamPos.set(0, 10.2, 10.6);
      this.targetLookAt.set(0, 0, 0.4);
    } else if (mode === 'follow') {
      this.targetCamPos.set(0, 8.2, 9.2);
      this.targetLookAt.set(0, 0, 0.2);
    } else if (mode === 'overhead') {
      this.targetCamPos.set(0, 15.8, 2.2);
      this.targetLookAt.set(0, 0, 0);
    } else {
      // 'ufo' cinematic zoom on Mothership centerpiece
      this.targetCamPos.set(1.6, 5.4, 4.6);
      this.targetLookAt.set(-0.24, 1.0, -0.5);
    }

    if (immediate) {
      this.camera.position.copy(this.targetCamPos);
      this.currentLookAt.copy(this.targetLookAt);
      this.camera.lookAt(this.currentLookAt);
    }
  }

  public addShake(dx: number, dz: number): void {
    this.shakeOffset.x += dx;
    this.shakeOffset.z += dz;
  }

  public update(dt: number, ballPos?: { x: number; z: number }): void {
    if (this.cameraMode === 'follow' && ballPos) {
      this.targetCamPos.set(ballPos.x * 0.28, 8.0, 6.2 + ballPos.z * 0.52);
      this.targetLookAt.set(ballPos.x * 0.4, 0, ballPos.z * 0.58);
    }

    const lerpFactor = 1 - Math.exp(-6.5 * dt);
    this.camera.position.lerp(this.targetCamPos, lerpFactor);
    this.currentLookAt.lerp(this.targetLookAt, lerpFactor);

    this.shakeOffset.multiplyScalar(Math.exp(-16 * dt));
    this.camera.position.add(this.shakeOffset);
    this.camera.lookAt(this.currentLookAt);
  }

  public setBloomEnabled(enabled: boolean): void {
    this.bloomPass.enabled = enabled;
  }

  public render(): void {
    this.composer.render();
  }

  private onResize = (): void => {
    const parent = this.renderer.domElement.parentElement;
    const width = parent?.clientWidth || window.innerWidth;
    const height = parent?.clientHeight || window.innerHeight;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
  };

  public dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.composer.dispose();
    this.renderer.dispose();
  }
}
