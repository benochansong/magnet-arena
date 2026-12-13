import * as T from 'three';
import { studio, deck } from './Foundry.ts';
import type { TrainingSession } from '../TrainingSession.ts';
import type { SceneManager } from '../SceneManager.ts';
const vertexShader =
  'varying vec2 coord; void main(){coord=uv; gl_Position=vec4(position.xy,0.,1.);}';
const fragmentShader = `
uniform sampler2D frame;
uniform vec2 pixel;
uniform float bloom;
uniform vec3 grade;
varying vec2 coord;
vec3 bright(vec2 d){
 vec3 a=texture2D(frame,coord+pixel*d).rgb;
 return a*smoothstep(.85,1.65,max(a.r,max(a.g,a.b)));
}
void main(){
 vec3 c=texture2D(frame,coord).rgb;
 if(bloom>0.){
 vec3 light=bright(vec2(2,0))+bright(vec2(-2,0))+bright(vec2(0,2))+bright(vec2(0,-2));
 light+=bright(vec2(4,4))+bright(vec2(-4,4))+bright(vec2(-4,-4))+bright(vec2(4,-4));
 c+=bloom*light*.095;
 }
 vec2 edge=coord-.5;
 c*=grade*(1.08-.84*dot(edge,edge));
 c=c*(1.+c*.155)/(1.+c*.72);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`;
export class Pipeline {
  target = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType });
  uniforms = {
    frame: { value: this.target.texture },
    pixel: { value: new T.Vector2() },
    grade: { value: new T.Color() },
    bloom: { value: 0.6 },
  };
  post = new T.Scene();
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  key = new T.DirectionalLight(0xffead4, 3.05);
  rim = new T.DirectionalLight(0x7bceff, 2.2);
  flash = new T.PointLight(0x44fff1, 0, 9, 1.6);
  beacon = new T.PointLight(0xff7639, 0, 15, 1.6);
  floor = new T.Mesh(
    new T.PlaneGeometry(60, 60),
    new T.MeshStandardMaterial({ roughness: 0.68, metalness: 0.38 })
  );
  size = new T.Vector2();
  world = -1;
  shadowAt = 0;
  tier = 2;
  cap = 1.25;
  intensity = 0;
  reduced = false;
  hdr: boolean;
  constructor(publicView: SceneManager) {
    this.view = publicView;
    const { scene, renderer: r } = publicView;
    this.hdr = r.extensions.has('EXT_color_buffer_float');
    r.info.autoReset = false;
    scene.environment = studio();
    scene.add(
      new T.HemisphereLight(0xd6efff, 0x585868, 1.64),
      this.key,
      this.rim,
      this.flash,
      this.beacon,
      this.floor
    );
    this.key.position.set(-15, 27, -13);
    this.rim.position.set(8, 6, 10);
    Object.assign(this.key.shadow.camera, {
      left: -34,
      right: 34,
      top: 34,
      bottom: -34,
      near: 0.2,
      far: 95,
    });
    this.key.shadow.camera.updateProjectionMatrix();
    this.key.shadow.normalBias = 0.04;
    this.key.shadow.bias = -0.00036;
    r.shadowMap.type = T.PCFShadowMap;
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.post.add(
      new T.Mesh(
        new T.PlaneGeometry(2, 2),
        new T.ShaderMaterial({
          uniforms: this.uniforms,
          vertexShader,
          fragmentShader,
          depthTest: false,
          depthWrite: false,
        })
      )
    );
    this.bind(0);
    this.quality(2, 2, 65, 100);
  }
  view: SceneManager;
  quality(tier: number, shadow: number, bloom: number, res: number) {
    const r = this.view.renderer;
    this.tier = tier;
    this.cap =
      (Math.min(devicePixelRatio, [1, 1.15, 1.5, 2][tier]) * res) / 100;
    r.setPixelRatio(this.cap);
    this.view.scene.environmentIntensity = [0.33, 0.48, 0.63, 0.77][tier];
    this.uniforms.bloom.value = bloom * 0.01;
    r.shadowMap.enabled = this.key.castShadow = shadow !== 0;
    const size = [0, 768, 1536, 2048][shadow];
    if (size !== this.key.shadow.mapSize.x) {
      this.key.shadow.dispose();
      this.key.shadow.map = null;
      this.key.shadow.mapSize.set(size, size);
    }
    this.target.samples =
      tier === 3
        ? Math.min(4, r.capabilities.maxSamples)
        : tier === 2
          ? Math.min(2, r.capabilities.maxSamples)
          : 0;
    this.target.dispose();
  }
  bind(i: number) {
    this.shadowAt = 0;
    if (i === this.world) return;
    this.world = i;
    const m = this.floor.material;
    m.map?.dispose();
    m.map = deck(i);
    m.bumpMap = m.map;
    m.bumpScale = 0.017;
    m.needsUpdate = true;
    this.uniforms.grade.value.setHex(
      [0xfff4ef, 0xffecdb, 0xe2f3ff, 0xe5f3ff, 0xffe9f5][i]
    );
    this.key.color.setHex(
      [0xffd7ac, 0xffc87e, 0xe1e7ff, 0xffefc2, 0xffc9e1][i]
    );
    this.rim.color.setHex(
      [0x53d7ff, 0x9bcdff, 0x62fff7, 0x549aff, 0xb180ff][i]
    );
    this.beacon.color.setHex(
      [0xff8a34, 0xff651a, 0x814aff, 0x19baff, 0xff1346][i]
    );
    this.beacon.position.set(0, 4, -5);
  }
  draw(s: TrainingSession, dt: number) {
    const { scene, renderer: r, camera } = this.view;
    const a = s.player.body.position,
      b = s.burst,
      f = s.field;
    this.intensity = Math.max(0, this.intensity - dt * 135);
    if (this.intensity === 0) {
      this.flash.position.set(a.x, a.y + 1.6, a.z);
      this.flash.color.setHex(f.chargingHeavy ? 0xff7826 : 0x36ffeb);
    }
    this.flash.intensity =
      this.tier === 0 || this.reduced
        ? 0
        : Math.max(
            this.intensity,
            b.charging
              ? 12 + b.level * 26
              : f.pulling || s.shield.engaged
                ? 10
                : 0
          );
    this.beacon.intensity =
      this.tier < 2 || (this.world === 4 && s.run?.chief?.e.alive === false)
        ? 0
        : this.tier === 3
          ? 76
          : 52;
    // During debris storms keep full-rate physics and warnings, update only shadow maps at half rate.
    const crowded =
      s.arena.metals.length >= 120 || (s.combat?.living ?? 0) >= 20;
    r.shadowMap.autoUpdate = !crowded && this.tier > 1;
    if (!r.shadowMap.autoUpdate && s.time >= this.shadowAt) {
      r.shadowMap.needsUpdate = true;
      this.shadowAt = s.time + 1 / (crowded && this.tier <= 1 ? 20 : 30);
    }
    r.info.reset();
    if (!this.hdr || !this.tier) {
      r.toneMapping = T.ACESFilmicToneMapping;
      r.render(scene, camera.camera);
      return;
    }
    r.toneMapping = T.NoToneMapping;
    const size = r.getDrawingBufferSize(this.size);
    this.target.setSize(size.x, size.y);
    this.uniforms.pixel.value.set(1 / size.x, 1 / size.y);
    r.setRenderTarget(this.target);
    r.render(scene, camera.camera);
    r.setRenderTarget(null);
    r.render(this.post, this.camera);
  }
}
