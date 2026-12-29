// Paints the surface of a record: translucent coloured vinyl with swirls,
// smoke or splatter, plus grooves, track gaps and a bevelled rim. It's drawn
// once per record by a fragment shader, then just rotated by CSS.

const VERT = 'attribute vec2 p; varying vec2 v; void main() { v = p; gl_Position = vec4(p, 0.0, 1.0); }';

const FRAG = `
precision highp float;
varying vec2 v;
uniform int uStyle;       // 0 solid, 1 smoke, 2 swirl, 3 splatter, 4 black
uniform vec3 uA, uB, uC;  // body, second colour, pale highlight
uniform float uSeed;

float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) { s += a * noise(p); p = m * p * 2.03 + 7.1; a *= 0.5; }
  return s / 0.97;
}

void main() {
  vec2 uv = v;
  float r = length(uv);
  if (r > 1.0) { gl_FragColor = vec4(0.0); return; }
  float ang = atan(uv.y, uv.x);
  vec2 d = uv / max(r, 0.001);
  vec2 s = vec2(uSeed * 1.37, uSeed * 2.11);
  vec3 col = uA;
  float alpha = 0.72;

  if (uStyle == 0) {
    float haze = fbm(uv * 1.5 + s);
    col = mix(uA, uC, smoothstep(0.35, 0.95, haze) * 0.35);

  } else if (uStyle == 1) {
    // Fine wisps of ink pulled through clear vinyl.
    vec2 q = vec2(fbm(uv * 1.7 + s), fbm(uv * 1.7 + s + 9.2)) - 0.5;
    float n1 = fbm(uv * 2.1 + q * 3.4 + s);
    float n2 = fbm(uv * 5.2 + q * 5.0 + s * 1.7);
    float where = smoothstep(0.38, 0.72, fbm(uv * 1.3 + s * 0.6));
    // Break the lines up so they read as strands, not contours.
    float torn = smoothstep(0.42, 0.66, fbm(uv * 7.0 + q * 6.0 + s * 3.1));
    float w1 = pow(1.0 - abs(2.0 * n1 - 1.0), 14.0);
    float w2 = pow(1.0 - abs(2.0 * n2 - 1.0), 12.0);
    float ink = clamp(w1 * (0.22 + where) * (0.35 + 0.65 * torn) * 0.9 + w2 * (0.1 + where) * torn * 0.85, 0.0, 1.0);
    ink += smoothstep(0.48, 0.8, n1) * (0.2 + where) * 0.24;
    col = mix(uA, uB, clamp(ink, 0.0, 0.85));
    alpha = 0.58 + ink * 0.35;

  } else if (uStyle == 2) {
    // Layered translucent films with crisp wavy edges.
    vec2 q = vec2(fbm(uv * 1.4 + s), fbm(uv * 1.4 + s + 9.7)) - 0.5;
    float film = 0.0, lines = 0.0;
    for (int i = 0; i < 5; i++) {
      float k = float(i);
      float w = (fbm(d * (0.9 + 0.22 * k) + s * 1.7 + k * 3.1) - 0.5) * 0.44 + q.x * 0.16;
      float dd = 0.52 + 0.105 * k + w - r;
      film += smoothstep(-0.003, 0.09, dd) * 0.15 + smoothstep(-0.002, 0.003, dd) * 0.055;
      lines += exp(-abs(dd) * 110.0) * 0.32;
    }
    float cloud = smoothstep(0.3, 0.85, fbm(uv * 2.2 + q * 2.6 + s));
    col = mix(uA, uB, smoothstep(0.45, 0.8, fbm(uv * 1.1 + s * 2.3)) * 0.55);
    col = mix(col, uC, clamp(film * 0.72 + cloud * 0.26, 0.0, 0.88));
    col += lines * 0.2;
    alpha = 0.74 + film * 0.14;

  } else if (uStyle == 3) {
    // Paint flung outwards from the label.
    float splat = 0.0;
    for (int L = 0; L < 4; L++) {
      float l = float(L);
      float N = 23.0 + 17.0 * l;
      float x = (ang / 6.2831853 + 0.5) * N;
      float id = mod(floor(x), N);
      vec2 key = vec2(id, l * 13.7 + uSeed);
      float a1 = h1(key + 0.13), a2 = h1(key + 3.71), a3 = h1(key + 7.93), a4 = h1(key + 11.3), a5 = h1(key + 17.9);
      if (a4 < 0.72) {
        float r0 = mix(0.46, 0.86, a1);
        float len = mix(0.05, 0.4, a2 * a2);
        float t = (r - r0) / len;
        float bend = (noise(vec2(r * 9.0 + a5 * 40.0, id)) - 0.5) * 0.022;
        float off = (fract(x) - 0.5 - (a5 - 0.5) * 0.45) * 6.2831853 / N * r + bend;
        float body = t > 0.0 && t < 1.0 ? pow(t, 0.7) * sqrt(max(0.0, 1.0 - pow(t, 7.0))) : 0.0;
        float wid = mix(0.0045, 0.0155, a3) * body * (0.75 + 0.5 * noise(vec2(r * 26.0, id + l * 9.0)));
        splat = max(splat, smoothstep(0.0028, -0.0012, abs(off) - wid) * step(0.0008, wid));
        // A droplet thrown clear of the streak.
        vec2 c = vec2(r - (r0 + len * (1.15 + a5 * 0.5)), off * 1.15);
        splat = max(splat, smoothstep(0.0025, -0.0015, length(c * vec2(0.6, 1.0)) - mix(0.003, 0.009, a1)) * step(0.35, a5));
      }
    }
    float haze = fbm(uv * 1.5 + s);
    col = mix(uA, uC, smoothstep(0.4, 1.0, haze) * 0.22);
    col = mix(col, vec3(0.985), splat);
    alpha = mix(0.66, 0.97, splat);

  } else {
    col = vec3(0.052, 0.052, 0.056);
    alpha = 0.985;
  }

  float lum = dot(col, vec3(0.3, 0.6, 0.1));
  float black = uStyle == 4 ? 1.0 : 0.0;

  // Grooves: fine concentric variation, calmer in the lead-in and dead wax.
  float playable = smoothstep(0.525, 0.545, r) * (1.0 - smoothstep(0.945, 0.955, r));
  float g = noise(vec2(r * 310.0, uSeed)) * 0.6 + noise(vec2(r * 150.0, uSeed + 3.0)) * 0.4 - 0.5;
  col += g * playable * mix(0.085, 0.05, black);
  // Gaps between songs: a smooth shiny ring with a thin shadow.
  for (int i = 0; i < 4; i++) {
    float gr = 0.6 + 0.083 * float(i) + (h1(vec2(float(i), uSeed + 5.0)) - 0.5) * 0.04;
    float dg = r - gr;
    col += (exp(-pow(dg * 330.0, 2.0)) * 0.1 - exp(-pow((dg - 0.0065) * 420.0, 2.0)) * 0.1) * mix(1.0, 0.45, black);
  }
  col += (exp(-pow((r - 0.95) * 420.0, 2.0)) * 0.12 - exp(-pow((r - 0.944) * 420.0, 2.0)) * 0.08) * mix(1.0, 0.4, black);
  col -= exp(-pow((r - 0.535) * 300.0, 2.0)) * 0.07;

  // Bevelled rim: the edge of a clear disc gathers light.
  float rim = smoothstep(0.965, 0.988, r);
  col = mix(col, mix(uC, vec3(1.0), 0.35), rim * mix(0.42, 0.1, black));
  col -= exp(-pow((r - 0.972) * 260.0, 2.0)) * 0.09;
  alpha = mix(alpha, min(1.0, alpha + 0.16), rim);
  // Slight depth towards the label.
  col *= 1.0 - (1.0 - smoothstep(0.46, 0.62, r)) * 0.1 * step(0.2, lum);

  alpha *= smoothstep(1.0, 0.9965, r);
  col = clamp(col, 0.0, 1.0);
  gl_FragColor = vec4(col * alpha, alpha);
}`;

const STYLES = { color: 0, clear: 1, swirl: 2, splatter: 3, black: 4 };
const SIZE = 1400;

let gpu; // undefined = not tried, null = unavailable
function setup() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn('Vinyl shader failed', gl.getShaderInfoLog(sh));
      return null;
    }
    gl.attachShader(program, sh);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  canvas.addEventListener('webglcontextlost', () => (gpu = undefined));
  const u = (n) => gl.getUniformLocation(program, n);
  return { canvas, gl, u: { style: u('uStyle'), a: u('uA'), b: u('uB'), c: u('uC'), seed: u('uSeed') } };
}

// colors: { body, second, pale }, each [r, g, b] in 0–255.
export function paintVinyl(target, { style, colors, seed }) {
  target.width = target.height = SIZE;
  const ctx = target.getContext('2d');
  gpu ??= setup();
  if (!gpu || gpu.gl.isContextLost()) {
    // No WebGL: a plain tinted disc.
    const [r, g, b] = style === 'black' ? [14, 14, 15] : colors.body;
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${style === 'black' ? 0.98 : 0.74})`;
    ctx.beginPath();
    ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 1, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const { gl, u, canvas } = gpu;
  const set = (loc, c) => gl.uniform3f(loc, c[0] / 255, c[1] / 255, c[2] / 255);
  gl.viewport(0, 0, SIZE, SIZE);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform1i(u.style, STYLES[style] ?? 0);
  set(u.a, colors.body);
  set(u.b, colors.second);
  set(u.c, colors.pale);
  gl.uniform1f(u.seed, (seed % 997) / 10);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  ctx.drawImage(canvas, 0, 0);
}
