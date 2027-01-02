// The moving backgrounds, drawn by one small shader. Every scene takes the
// accent colour and the base tone, so any mix of the three goes together.
import type { Scene } from '../model';

export const SCENE_INDEX: Record<Scene, number> = { aurora: 0, ocean: 1, sunset: 2, galaxy: 3, embers: 4, rain: 5 };
export interface Frame { scene: Scene; time: number; energy: number; pulse: number; shift: number; stars: number; accent: string; base: string; dawn: number[]; mouse: [number, number] }

const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';
// u_dawn is the horizon colour for the hour, and u_energy is how much of today is done.
const FRAG = `precision highp float;
uniform vec2 u_size; uniform float u_time, u_energy, u_pulse, u_shift, u_night; uniform vec3 u_accent, u_dawn, u_base; uniform vec2 u_mouse; uniform int u_scene;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0., a = .5; for(int i=0;i<4;i++){ v += a*noise(p); p = p*2.03 + 7.1; a *= .5; } return v; }
float live(){ return .62 + u_energy * .5 + u_pulse * .8; }
vec3 stars(vec2 at, float size, float rare, float seen){
  vec2 g = at * size, cell = floor(g); float s = hash(cell + 3.);
  if (s < rare) return vec3(0.);
  vec2 c = fract(g) - vec2(hash(cell+1.), hash(cell+2.)) * .6 - .2;
  return vec3(.88, .97, .94) * smoothstep(.085, 0., length(c)) * (.65 + .35 * sin(u_time * (.6 + s) + s * 90.)) * seen; }

vec3 aurora(vec2 uv, vec2 q){
  vec3 col = u_base; float t = u_time * .05;
  for (int i = 0; i < 3; i++) {
    float n = float(i);
    float x = q.x * (.75 + n * .28) + n * 4.7;
    float path = .56 + n * .13 + (fbm(vec2(x * 1.1 - t * (1. + n * .4), t * .7 + n * 9.)) - .5) * .62 + u_mouse.y * .03;
    float d = uv.y - path;
    // A crisp lower hem with light streaming up from it.
    float curtain = d > 0. ? exp(-d * (4.4 - u_energy * 1.3)) : exp(d * 46.);
    float fold = fbm(vec2(x * 2.3 - t * 1.6, t + n * 3.));
    float fine = noise(vec2(x * 34. + fold * 16., t * 5. + n * 11.));
    float rays = mix(.34, 1.25, pow(fine, 1.5)) * mix(.45, 1.3, smoothstep(.3, .7, fold));
    float sway = smoothstep(.26, .62, fbm(vec2(x * .75 + t * 1.3, n * 5. + t)));
    vec3 tint = mix(u_accent, mix(u_accent, u_dawn, .6), clamp(d * 2.2 + n * .1, 0., 1.));
    tint = mix(tint, vec3(.86, 1., .9), exp(-abs(d) * 48.) * .4);
    col += tint * curtain * rays * sway * (.95 - n * .2) * live();
  }
  col += u_dawn * exp(-uv.y * 4.6) * .30 * (1. + u_pulse * .4);
  return col + stars(vec2(q.x, uv.y), 58., .945, u_night * smoothstep(.12, .55, uv.y));
}
vec3 ocean(vec2 uv, vec2 q, float wide){
  float h = .58, moon = .74 + u_mouse.x * .01; vec3 col = u_base; vec3 light = mix(u_accent, vec3(.9, 1., .97), .35);
  float off = length(vec2((uv.x - moon) * wide, uv.y - .80));
  if (uv.y > h) {
    col += light * (smoothstep(.048, .043, off) * .9 + exp(-off * 5.) * .34) * live();
    col += u_accent * exp(-(uv.y - h) * 9.) * .16;
    return col + stars(vec2(q.x, uv.y), 58., .955, .8 * smoothstep(h, .8, uv.y));
  }
  float d = h - uv.y; vec2 w = vec2((uv.x - .5) * wide / (d + .07), 1. / (d + .07));
  float swell = fbm(vec2(w.x * 1.9 + u_shift, w.y * 2. + u_time * .22)) * .6 + noise(vec2(w.x * 4.6 - u_time * .2, w.y * 4.4 + u_time * .5)) * .4;
  float crest = smoothstep(.45, .85, swell);
  col += u_accent * (.05 + crest * .30) * (.35 + exp(-d * 4.)) * live();
  float path = exp(-abs(uv.x - moon) * wide * (3.2 - d * 2.)), glint = smoothstep(.55, .9, noise(vec2(w.x * 9., w.y * 9. + u_time * .9)));
  return col + light * path * (glint * .85 + .10) * live();
}
vec3 sunset(vec2 uv, vec2 q, float wide){
  vec3 warm = mix(u_accent, vec3(1., .46, .22), .45); vec3 col = u_base + warm * exp(-abs(uv.y - .42) * 3.4) * .42 * live();
  float off = length(vec2((uv.x - .72) * wide, uv.y - .47 - u_mouse.y * .006));
  col += mix(warm, vec3(1., .86, .6), .55) * (smoothstep(.105, .098, off) * .95 + exp(-off * 3.6) * .42) * live();
  float cloud = smoothstep(.48, .8, fbm(vec2(q.x * 1.5 + u_time * .012, uv.y * 8.))) * smoothstep(.38, .6, uv.y);
  col = mix(col, u_base + warm * .22, cloud * .65);
  for (int i = 0; i < 3; i++) { float n = float(i);
    float ridge = .40 - n * .11 + (fbm(vec2(q.x * (1.3 + n * .7) + n * 13., n)) - .5) * (.20 - n * .03);
    col = mix(col, u_base * (1. - n * .18) + warm * (.13 - n * .05), smoothstep(.003, -.003, uv.y - ridge)); }
  return col + stars(vec2(q.x, uv.y), 58., .96, .7 * smoothstep(.72, 1., uv.y));
}
vec3 galaxy(vec2 uv, float wide){
  vec2 p = vec2((uv.x - .5) * wide + u_shift * .12 + u_mouse.x * .03, uv.y - .5); float a = .55 + u_time * .0016; p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
  float cloud = fbm(p * 2.6 + 4.), dust = fbm(p * vec2(3.5, 7.) + 11.);
  float band = exp(-p.y * p.y * 11.) * smoothstep(.25, .75, cloud);
  vec3 col = u_base + mix(u_accent, vec3(1., .82, .66), smoothstep(.45, .7, dust)) * band * .85 * live();
  col *= 1. - exp(-p.y * p.y * 90.) * smoothstep(.45, .7, dust) * .6;
  return col + stars(p + 5., 95., .90, .55 + band) + stars(p + 9., 46., .95, 1.) + stars(p + 2., 20., .975, 1.2);
}
vec3 embers(vec2 uv, vec2 q){
  vec3 hot = mix(u_accent, vec3(1., .42, .14), .5); float t = u_time;
  float smoke = fbm(vec2(q.x * 1.6, uv.y * 2. - t * .09) + fbm(vec2(q.x * 2., uv.y * 2. - t * .05)));
  vec3 col = u_base + hot * smoke * exp(-uv.y * 3.1) * .75 * live();
  for (int i = 0; i < 4; i++) { float n = float(i), size = 6. + n * 4.;
    vec2 g = vec2(q.x + sin(uv.y * 3. + t * .3 + n) * .05, uv.y - t * (.055 - n * .008)) * size; vec2 cell = floor(g); float s = hash(cell + n * 17.);
    if (s > .72) { vec2 c = fract(g) - .2 - .6 * vec2(hash(cell + 1.), hash(cell + 2.)); float r = length(c);
      col += mix(hot, vec3(1., .85, .6), .4) * (smoothstep(.07, 0., r) + exp(-r * 17.) * .35) * (.6 + .4 * sin(t * (1. + s * 2.) + s * 60.)) * smoothstep(1.05, .25, uv.y) * live(); } }
  return col;
}
vec3 rain(vec2 uv, vec2 q){
  vec3 col = u_base + u_accent * exp(-uv.y * 3.) * .10;
  for (int i = 0; i < 3; i++) { float n = float(i), size = 2.6 + n * 1.5;
    vec2 g = vec2(q.x + n * 3.3, uv.y) * size; vec2 cell = floor(g); float s = hash(cell + n * 29.);
    if (s > .45 && uv.y < .8) { vec2 c = fract(g) - .35 - .3 * vec2(hash(cell + 5.), hash(cell + 6.)); float r = length(c), R = .16 + s * .12;
      col += mix(u_accent, mix(vec3(1., .7, .38), u_dawn, .25), step(.72, s)) * smoothstep(R, R - .05, r) * (.55 + .45 * smoothstep(R * .6, R, r)) * (.24 + .07 * sin(u_time * .4 + s * 40.)) * live() * smoothstep(.85, .3, uv.y); } }
  for (int i = 0; i < 2; i++) { float n = float(i); vec2 g = vec2((q.x + uv.y * .06) * (46. + n * 34.), uv.y * (2.2 + n) + u_time * (2.3 + n * .8)); g.y += hash(vec2(floor(g.x), n)) * 9.;
    float s = hash(floor(g) + n * 7.), f = fract(g.y);
    col += vec3(.75, .88, .9) * step(.8, s) * smoothstep(.5, .15, abs(fract(g.x) - .5) * 2.) * smoothstep(0., .05, f) * smoothstep(.5, .05, f) * (.17 - n * .06); }
  return col;
}
void main(){
  vec2 uv = gl_FragCoord.xy / u_size; float wide = u_size.x / u_size.y;
  vec2 q = vec2(uv.x * wide, uv.y); q.x += u_shift + u_mouse.x * .05;
  vec3 col;
  if (u_scene == 1) col = ocean(uv, q, wide); else if (u_scene == 2) col = sunset(uv, q, wide); else if (u_scene == 3) col = galaxy(uv, wide);
  else if (u_scene == 4) col = embers(uv, q); else if (u_scene == 5) col = rain(uv, q); else col = aurora(uv, q);
  col = col / (1. + max(col.g, max(col.r, col.b)) * .95);
  col += (hash(gl_FragCoord.xy + fract(u_time)) - .5) * .014;
  gl_FragColor = vec4(col, 1.);
}`;

export const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];

/** Returns a function that draws one frame, or null where WebGL isn't available. */
export function painter(el: HTMLCanvasElement): ((f: Frame) => void) | null {
  const gl = el.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (!gl.isContextLost()) console.warn('Background could not be drawn', gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  const at = (n: string) => gl.getUniformLocation(program, `u_${n}`);
  const u = { size: at('size'), time: at('time'), energy: at('energy'), pulse: at('pulse'), shift: at('shift'), night: at('night'), accent: at('accent'), dawn: at('dawn'), base: at('base'), mouse: at('mouse'), scene: at('scene') };
  return (f) => {
    gl.viewport(0, 0, el.width, el.height);
    gl.uniform2f(u.size, el.width, el.height);
    gl.uniform1i(u.scene, SCENE_INDEX[f.scene]);
    gl.uniform1f(u.time, f.time);
    gl.uniform1f(u.energy, f.energy);
    gl.uniform1f(u.pulse, f.pulse);
    gl.uniform1f(u.shift, f.shift);
    gl.uniform1f(u.night, f.stars);
    gl.uniform3fv(u.accent, rgb(f.accent));
    gl.uniform3fv(u.base, rgb(f.base));
    gl.uniform3fv(u.dawn, f.dawn);
    gl.uniform2f(u.mouse, ...f.mouse);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
