import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.42 },
    uGrain: { value: 0.045 },
    uAberration: { value: 0.0016 },
    uSaturation: { value: 1.12 },
    uContrast: { value: 1.06 },
    uWarm: { value: 0.0 },
    uFlash: { value: 0.0 }
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */`
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain, uAberration, uSaturation, uContrast, uWarm, uFlash;
    varying vec2 vUv;
    float rand(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 uv = vUv;
      vec2 c = uv - 0.5;
      float r2 = dot(c, c);
      vec2 dir = c * r2 * uAberration * 14.0;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + dir).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - dir).b;

      // saturation + contrast
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSaturation);
      col = (col - 0.18) * uContrast + 0.18;

      // teal shadows / warm highlights
      float shadow = 1.0 - smoothstep(0.0, 0.35, l);
      col += vec3(-0.012, 0.006, 0.02) * shadow;
      col += vec3(0.035, 0.014, -0.02) * uWarm * smoothstep(0.25, 0.9, l);

      // vignette
      float vig = smoothstep(0.92, 0.18, sqrt(r2) * 1.18);
      col *= mix(1.0, vig, uVignette);

      // film grain
      float g = rand(uv * vec2(1920.0, 1080.0) + fract(uTime) * 91.7) - 0.5;
      col += g * uGrain;

      col += uFlash;
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `
};

export class PostFX {
  constructor(renderer, scene, camera, opts = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.disabled = !!opts.noPost;
    if (this.disabled) return;
    const low = !!opts.lowPower;
    this.low = low;
    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(renderer.getPixelRatio());
    this.composer.setSize(window.innerWidth, window.innerHeight);

    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    if (!opts.noBloom) {
      const bw = window.innerWidth * (low ? 0.5 : 1), bh = window.innerHeight * (low ? 0.5 : 1);
      this.bloom = new UnrealBloomPass(new THREE.Vector2(bw, bh), low ? 0.55 : 0.5, 0.62, 0.86);
      this.composer.addPass(this.bloom);
    }

    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);

    this.output = new OutputPass();
    this.composer.addPass(this.output);
    this.time = 0;
  }

  setSize(w, h) {
    if (this.disabled) return;
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    if (this.bloom) this.bloom.resolution.set(w * (this.low ? 0.5 : 1), h * (this.low ? 0.5 : 1));
  }

  render(dt, camera) {
    if (this.disabled) {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, camera);
      return;
    }
    this.time += dt;
    this.renderPass.camera = camera;
    this.grade.uniforms.uTime.value = this.time;
    this.composer.render(dt);
  }
}
