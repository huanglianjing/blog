import {
  Color,
  HalfFloatType,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
} from 'three'

// 像素风后处理：先以数倍分辨率离屏渲染，再把每 SS×SS 个采样合成一个大像素，
// 颜色吸附到固定调色板，并在轮廓外补一圈深色描边。
const SS = 4

// 调色板取自模型贴图并提亮：皮肤紫、头发、衣裤灰白、皮带棕金、舌头青、药剂粉。
const PALETTE = [
  '#1a1423', '#33203f', '#51306b', '#734795', '#9562b8', '#b98ad6',
  '#2c3038', '#4a525c', '#6f7a80', '#9ba39f', '#c9c7b4', '#efe9d6',
  '#3d2418', '#6e4122', '#a86a2c', '#dfa548',
  '#1f7f86', '#55c4c0', '#a3246c', '#ee62c0',
]
const OUTLINE = '#1a1423'

const toVec = (hex) => new Color().setStyle(hex, 'srgb-linear')

export function createPixelPass(renderer) {
  const target = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
  })
  const material = new ShaderMaterial({
    uniforms: {
      map: { value: target.texture },
      grid: { value: new Vector2(1, 1) },
      // 颜色空间标成线性只是为了原样取出十六进制里的 sRGB 数值，着色器内直接按 sRGB 比较
      palette: { value: PALETTE.map(toVec) },
      outline: { value: toVec(OUTLINE) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D map;
      uniform vec2 grid;
      uniform vec3 palette[${PALETTE.length}];
      uniform vec3 outline;
      varying vec2 vUv;

      // 某个大像素的平均颜色（预乘）与覆盖率
      vec4 cell(vec2 c) {
        vec4 sum = vec4(0.0);
        if (c.x < 0.0 || c.y < 0.0 || c.x >= grid.x || c.y >= grid.y) return sum;
        for (int y = 0; y < ${SS}; y++)
          for (int x = 0; x < ${SS}; x++)
            sum += texture2D(map, (c + (vec2(x, y) + 0.5) / ${SS}.0) / grid);
        return sum / ${SS * SS}.0;
      }

      bool solid(vec2 c) { return cell(c).a >= 0.4; }

      void main() {
        vec2 c = floor(vUv * grid);
        vec4 self = cell(c);
        if (self.a < 0.4) {
          bool edge = solid(c + vec2(1, 0)) || solid(c - vec2(1, 0))
            || solid(c + vec2(0, 1)) || solid(c - vec2(0, 1));
          gl_FragColor = edge ? vec4(outline, 1.0) : vec4(0.0);
          return;
        }
        vec3 rgb = pow(self.rgb / self.a, vec3(1.0 / 2.2));
        // 贴图偏暗，缩小后会糊成一团，先提亮并加一点饱和度
        rgb = pow(rgb, vec3(0.85)) * 1.15;
        rgb = clamp(mix(vec3(dot(rgb, vec3(0.3, 0.59, 0.11))), rgb, 1.25), 0.0, 1.0);
        vec3 best = palette[0];
        float bestDist = 1e9;
        for (int i = 0; i < ${PALETTE.length}; i++) {
          vec3 d = (rgb - palette[i]) * vec3(0.55, 0.77, 0.33);
          float dist = dot(d, d);
          if (dist < bestDist) { bestDist = dist; best = palette[i]; }
        }
        gl_FragColor = vec4(best, 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  })
  const quad = new Mesh(new PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  const scene = new Scene()
  scene.add(quad)
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

  return {
    /** cells 为画布每边的大像素个数 */
    resize(cells) {
      target.setSize(cells * SS, cells * SS)
      material.uniforms.grid.value.set(cells, cells)
    },
    render(source, sourceCamera) {
      renderer.setRenderTarget(target)
      renderer.render(source, sourceCamera)
      renderer.setRenderTarget(null)
      renderer.render(scene, camera)
    },
    dispose() {
      target.dispose()
      material.dispose()
      quad.geometry.dispose()
    },
  }
}
