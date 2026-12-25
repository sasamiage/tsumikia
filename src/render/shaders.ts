// 空の色は、空・霧・水の映りこみで同じ式を使う
const SKY = `
uniform vec3 uZen, uHor, uGlow, uSun;
vec3 skyCol(vec3 d) {
  float h = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(uHor, uZen, 1.0 - pow(1.0 - h, 3.2));
  float s = max(dot(d, uSun), 0.0);
  c += uGlow * (pow(s, 5.0) * 0.55 + pow(s, 48.0) * 0.45) * (1.0 - h * 0.65);
  return c;
}
`;
const LIGHT = `
uniform vec3 uSkyL, uBlockL; uniform float uAmb;
vec3 lightOf(float s, float b) {
  float ks = s * (0.32 + 0.68 * s * s), kb = b * (0.30 + 0.70 * b * b);
  vec3 a = uSkyL * ks, c = uBlockL * kb;
  vec3 l = a + c - a * c * 0.62;
  return max(l, vec3(uAmb) * (0.6 + 0.4 * uSkyL)) ;
}
`;
export const BLOCK_VS = `
precision highp float; precision highp int;
layout(location=0) in uvec4 aD;
uniform mat4 uVP; uniform vec3 uOff; uniform float uTime; uniform int uFrame;
uniform vec4 uWind;
#ifdef MODEL
uniform mat4 uModel; uniform vec2 uLit;
#endif
#ifdef SHADOW
uniform mat4 uShVP; out vec4 vSh;
#endif
out vec3 vUv; out vec2 vL; out vec3 vTint; out vec3 vPos; flat out uint vF; out float vShade; flat out vec3 vN;
const vec3 NM[7] = vec3[7](vec3(0,-1,0),vec3(0,1,0),vec3(0,0,-1),vec3(0,0,1),vec3(-1,0,0),vec3(1,0,0),vec3(0,1,0));
void main() {
  vec3 p = vec3(float(aD.x & 8191u), float((aD.x >> 13u) & 8191u), float(aD.y & 8191u)) / 256.0 - 1.0;
  uint n = (aD.x >> 26u) & 7u; float ao = float(aD.x >> 29u);
  uint layer = (aD.y >> 13u) & 4095u, wave = (aD.y >> 25u) & 7u;
  vec2 uv = vec2(float(aD.z & 511u), float((aD.z >> 9u) & 511u)) / 16.0;
  vec3 nn = NM[n];
#ifdef MODEL
  vec3 wp = (uModel * vec4(p - vec3(8.0), 1.0)).xyz;
  nn = normalize(mat3(uModel) * nn);
  vL = uLit;
  vL.y = max(vL.y, float((aD.z >> 24u) & 63u) / 60.0);
  ao = 3.0;
#else
  vec3 wp = p + uOff;
  vec3 ap = p + uWind.xyz; // ゆれは世界の位置で決める
  if (wave == 1u) { float t = uTime * 1.3 + ap.x * 0.7 + ap.z * 0.9 + ap.y * 0.5; wp += vec3(sin(t), sin(t * 1.3 + 1.0) * 0.5, cos(t * 0.9)) * 0.028 * uWind.w; }
  else if (wave == 2u && fract(uv.y - 0.001) < 0.5) { float t = uTime * 1.7 + ap.x * 0.55 + ap.z * 0.75; wp.xz += vec2(sin(t) + 0.5 * sin(t * 2.3), cos(t * 0.8)) * 0.055 * uWind.w; }
  vL = vec2(float((aD.z >> 18u) & 63u), float((aD.z >> 24u) & 63u)) / 60.0;
#endif
  if (wave >= 3u) { int c = (wave == 5u || wave == 7u) ? 8 : 16; int sp = wave == 4u ? 3 : (wave == 7u ? 4 : (wave == 5u ? 1 : 2)); layer += uint((uFrame / sp) % c); }
  vUv = vec3(uv, float(layer) + 0.25);
  vTint = vec3(float(aD.w & 255u), float((aD.w >> 8u) & 255u), float((aD.w >> 16u) & 255u)) / 255.0;
  float sh = n == 6u ? 0.92 : nn.x * nn.x * 0.70 + nn.z * nn.z * 0.84 + nn.y * nn.y * (nn.y > 0.0 ? 1.0 : 0.52);
  vShade = sh * (0.42 + 0.58 * ao / 3.0);
  vF = (aD.w >> 24u) | (wave << 8u) | (n << 12u);
  vPos = wp; vN = nn;
#ifdef SHADOW
  vSh = uShVP * vec4(wp + nn * 0.06, 1.0);
#endif
  // すき間が見えないように、ほんの少しだけ外へ広げる
  gl_Position = uVP * vec4(wp, 1.0);
}`;
export const BLOCK_FS = `
precision highp float; precision highp int; precision highp sampler2DArray;
uniform sampler2DArray uTex; uniform vec2 uFog; uniform float uAlpha; uniform vec4 uOver; uniform float uTime; uniform float uBevel; uniform vec4 uFogC;
in vec3 vUv; in vec2 vL; in vec3 vTint; in vec3 vPos; flat in uint vF; in float vShade; flat in vec3 vN;
out vec4 o;
${SKY}${LIGHT}
#ifdef SHADOW
precision highp sampler2DShadow;
uniform sampler2DShadow uShTex; uniform float uShK; in vec4 vSh;
float shadow() {
  vec3 q = vSh.xyz * 0.5 + 0.5;
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 || q.z > 1.0) return 1.0;
  vec2 e = 0.75 / vec2(textureSize(uShTex, 0));
  float s = texture(uShTex, q + vec3(-e.x, -e.y, 0)) + texture(uShTex, q + vec3(e.x, -e.y, 0)) + texture(uShTex, q + vec3(-e.x, e.y, 0)) + texture(uShTex, q + vec3(e.x, e.y, 0));
  float f = smoothstep(0.75, 1.0, max(abs(vSh.x), abs(vSh.y)));
  return mix(s * 0.25, 1.0, f);
}
#endif
#ifdef ATLAS
vec4 samp(vec3 u) { float l = floor(u.z); float t = mod(l, 16.0); vec2 g = vec2(mod(t, 4.0), floor(t / 4.0)); vec2 f = clamp(fract(u.xy), 0.002, 0.998); return textureGrad(uTex, vec3((g + f) / 4.0, floor(l / 16.0)), dFdx(u.xy) / 4.0, dFdy(u.xy) / 4.0); }
#else
vec4 samp(vec3 u) { return texture(uTex, u); }
#endif
void main() {
  vec4 t = samp(vUv);
#ifdef CUT
  if (t.a < 0.4) discard;
#endif
  uint wave = (vF >> 8u) & 7u;
  float dist = length(vPos);
#ifdef TRANS
  if (wave == 3u) { // 遠くの水面は模様をなだらかにして、くり返しを目立たせない
    vec2 q = vPos.xz + uFogC.xy; float k = clamp(0.25 + dist / 34.0, 0.0, 0.94);
    t.rgb = mix(t.rgb, vec3(0.60, 0.66, 0.70), k);
    t.rgb *= 1.0 + 0.055 * (sin(q.x * 0.21 + q.y * 0.13 + uTime * 0.35) + sin(q.y * 0.27 - q.x * 0.08 - uTime * 0.28)) * step(0.5, abs(vN.y));
  }
#endif
  vec3 c = t.rgb * vTint;
  // 積み木らしい角の光と陰
  uint e = vF & 15u;
  if (e != 0u && uBevel > 0.0) {
    vec2 f = fract(vUv.xy), w = max(fwidth(vUv.xy), 0.0008);
    float k = uBevel * clamp(1.0 - dist / 56.0, 0.0, 1.0);
    vec2 a = 1.0 - smoothstep(vec2(0.055), vec2(0.055) + w, f), b = smoothstep(vec2(0.945) - w, vec2(0.945), f);
    float hi = max((e & 1u) != 0u ? a.x * 0.6 : 0.0, (e & 4u) != 0u ? a.y : 0.0), lo = max((e & 2u) != 0u ? b.x * 0.7 : 0.0, (e & 8u) != 0u ? b.y : 0.0);
    c = mix(c, c * 1.28 + 0.035, hi * k); c = mix(c, c * 0.70, lo * k);
  }
  float sky = vL.x, sh = vShade;
#ifdef SHADOW
  float nl = max(dot(vN, uSun), 0.0);
  float s = uShK > 0.0 ? shadow() * smoothstep(0.0, 0.12, nl) : 1.0;
  if (((vF >> 12u) & 7u) == 6u) s = uShK > 0.0 ? shadow() : 1.0;
  vec3 l = lightOf(sky, vL.y) * mix(1.0, 0.67 + 0.41 * s, uShK * sky);
#else
  vec3 l = lightOf(sky, vL.y);
#endif
  if (wave >= 4u) l = max(l, vec3(0.86));
  c *= l * sh;
  c = mix(c, uOver.rgb, uOver.a);
  float al = 1.0;
#ifdef TRANS
  al = t.a;
  if (wave == 3u) {
    vec3 d = vPos / max(dist, 0.001);
    if (abs(vN.y) > 0.5) {
      vec2 q = vPos.xz + uFogC.xy;
      vec3 nn = normalize(vec3((sin(q.x * 1.3 + uTime * 1.4) + sin(q.y * 2.1 - uTime)) * 0.035, 1.0, (cos(q.y * 1.5 + uTime * 1.2) + sin(q.x * 1.9 + uTime * 0.7)) * 0.035));
      if (d.y > 0.0) nn = -nn;
      vec3 r = reflect(d, nn);
      float fr = pow(1.0 - max(dot(-d, nn), 0.0), 4.0) * 0.8 + 0.05;
      vec3 rc = skyCol(vec3(r.x, abs(r.y), r.z)) * (0.25 + 0.75 * sky);
      c = mix(c, rc, clamp(fr, 0.0, 0.85));
      c += uGlow * pow(max(dot(r, uSun), 0.0), 190.0) * 1.6 * sky;
      al = mix(al, 1.0, fr * 0.8);
    }
  }
  if (wave == 6u) c *= 1.15;
#endif
  float f = smoothstep(uFog.x, uFog.y, dist);
  if (uFogC.w > 0.0) f = 1.0 - exp(-dist * uFogC.w);
  vec3 fc = skyCol(normalize(vPos));
  c = mix(c, fc, f);
  o = vec4(c, al * uAlpha);
}`;
export const SHADOW_FS = `precision mediump float; precision highp sampler2DArray; uniform sampler2DArray uTex; in vec3 vUv; in vec2 vL; in vec3 vTint; in vec3 vPos; flat in uint vF; in float vShade; flat in vec3 vN; void main(){
#ifdef CUT
 if (texture(uTex, vUv).a < 0.4) discard;
#endif
}`;

// 生き物・持ち物(箱の寄せ集め)
export const ENT_VS = `
precision highp float; precision highp int;
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec2 aUv;
uniform mat4 uVP; uniform mat4 uB[20];
out vec2 vUv; out vec3 vPos; out float vShade; out vec3 vN;
void main() {
  mat4 m = uB[int(aN.w + 0.5)];
  vec4 p = m * vec4(aP, 1.0);
  vec3 n = normalize(mat3(m) * aN.xyz);
  vShade = n.x * n.x * 0.72 + n.z * n.z * 0.86 + n.y * n.y * (n.y > 0.0 ? 1.0 : 0.55);
  vUv = aUv; vPos = p.xyz; vN = n;
  gl_Position = uVP * p;
}`;
export const ENT_FS = `
precision highp float; precision highp sampler2DArray;
uniform sampler2DArray uTex; uniform float uLayer; uniform vec4 uCol; uniform vec4 uOver; uniform vec2 uLit; uniform vec2 uFog; uniform vec4 uFogC; uniform float uGlowK; uniform float uTime; uniform vec4 uScroll;
in vec2 vUv; in vec3 vPos; in float vShade; in vec3 vN; out vec4 o;
${SKY}${LIGHT}
void main() {
  vec4 t = texture(uTex, vec3(vUv, uLayer));
  if (t.a < 0.08) discard;
  vec3 c = t.rgb;
  // 透明度0.5前後のところは「染まる色」
  if (t.a < 0.8) { c *= uCol.rgb; }
  vec3 l = lightOf(uLit.x, uLit.y);
  // 透明度0.9前後は光る目など
  if (t.a > 0.85 && t.a < 0.95) l = vec3(1.0); 
  l = mix(l, vec3(1.0), uGlowK);
  c *= l * vShade;
  c = mix(c, uOver.rgb, uOver.a);
  if (uScroll.w > 0.0) { float g = sin((vPos.x + vPos.y * 1.3 + vPos.z) * 5.0 - uTime * 2.6) * 0.5 + 0.5; c += uScroll.rgb * pow(g, 5.0) * uScroll.w; }
  float dist = length(vPos), f = smoothstep(uFog.x, uFog.y, dist);
  if (uFogC.w > 0.0) f = 1.0 - exp(-dist * uFogC.w);
  c = mix(c, skyCol(normalize(vPos)), f);
  o = vec4(c, uCol.a);
}`;
// 粒子(向きがいつもこちらを向く四角)
export const PART_VS = `
precision highp float; precision highp int;
layout(location=0) in vec2 aC; layout(location=1) in vec4 aP; layout(location=2) in vec4 aT; layout(location=3) in vec4 aCol; layout(location=4) in vec4 aL;
uniform mat4 uVP; uniform vec3 uR, uU;
out vec3 vUv; out vec4 vCol; out vec2 vL; flat out float vK; out vec3 vPos;
void main() {
  float a = aL.z; vec2 q = vec2(aC.x * cos(a) - aC.y * sin(a), aC.x * sin(a) + aC.y * cos(a));
  vec3 p = aP.xyz + (uR * q.x + uU * q.y) * aP.w;
  vUv = vec3(aT.xy + vec2(aC.x + 0.5, 0.5 - aC.y) * aT.z, aT.w); vCol = aCol; vL = aL.xy; vK = aL.w; vPos = p;
  gl_Position = uVP * vec4(p, 1.0);
}`;
export const PART_FS = `
precision highp float; precision highp sampler2DArray;
uniform sampler2DArray uTex, uItem; uniform vec2 uFog; uniform vec4 uFogC;
in vec3 vUv; in vec4 vCol; in vec2 vL; flat in float vK; in vec3 vPos; out vec4 o;
${SKY}${LIGHT}
#ifdef ATLAS
vec4 samp(vec3 u) { float l = floor(u.z + 0.25); float t = mod(l, 16.0); vec2 g = vec2(mod(t, 4.0), floor(t / 4.0)); return texture(uTex, vec3((g + clamp(fract(u.xy), 0.002, 0.998)) / 4.0, floor(l / 16.0))); }
#else
vec4 samp(vec3 u) { return texture(uTex, u); }
#endif
void main() {
  vec4 t = mod(vK, 2.0) < 0.5 ? samp(vUv) : texture(uItem, vUv);
  if (t.a < 0.05) discard;
  vec3 c = t.rgb * vCol.rgb;
  if (vK < 1.5) c *= lightOf(vL.x, vL.y);
  float dist = length(vPos), f = smoothstep(uFog.x, uFog.y, dist);
  if (uFogC.w > 0.0) f = 1.0 - exp(-dist * uFogC.w);
  c = mix(c, skyCol(normalize(vPos)), f);
  o = vec4(c, t.a * vCol.a);
}`;
// 空
export const SKY_VS = `precision highp float; out vec2 vQ; void main(){ vec2 p = vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2)); vQ = p*2.0-1.0; gl_Position = vec4(vQ, 1.0, 1.0); }`;
export const SKY_FS = `
precision highp float; in vec2 vQ; out vec4 o; uniform mat4 uInv; uniform float uStars, uMoon, uTime, uRain; uniform int uDim; uniform vec3 uMoonDir;
${SKY}
float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vno(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
float star(vec3 d, float sc, float th) { vec3 p = d * sc, i = floor(p); float h = h31(i + 7.0); if (h < th) return 0.0; vec3 c = i + 0.5 + (vec3(h31(i), h31(i + 3.0), h31(i + 5.0)) - 0.5) * 0.5; float r = length(p - c); return smoothstep(0.16 + (h - th) / (1.0 - th) * 0.2, 0.0, r) * (0.6 + 0.4 * sin(uTime * (1.0 + h * 3.0) + h * 90.0)); }
void main() {
  vec4 q = uInv * vec4(vQ, 1.0, 1.0); vec3 d = normalize(q.xyz / q.w);
  vec3 c = skyCol(d);
  if (d.y < 0.0) c = mix(c, uHor, clamp(-d.y * 3.0, 0.0, 1.0));
  if (uDim == 2) { float n = vno(d * 3.0 + 4.0) * 0.6 + vno(d * 7.0) * 0.4; c += vec3(0.22, 0.10, 0.36) * pow(n, 3.0) * 1.5 + vec3(0.05, 0.16, 0.3) * pow(vno(d * 4.0 + 20.0), 4.0) * 1.6; c += star(d, 46.0, 0.90) * vec3(1.0, 0.95, 0.85) + star(d, 90.0, 0.93) * vec3(0.7, 0.8, 1.0) * 0.8; }
  if (uDim == 0) {
    if (uStars > 0.01 && d.y > -0.1) {
      float a = uTime * 0.0006; vec3 e = vec3(d.x * cos(a) - d.y * sin(a), d.x * sin(a) + d.y * cos(a), d.z);
      float band = pow(max(0.0, 1.0 - abs(dot(e, normalize(vec3(0.3, 0.5, 0.8)))) * 2.2), 2.0) * vno(e * 6.0) * 0.16;
      c += (star(e, 58.0, 0.935) * vec3(1.0, 0.96, 0.88) + star(e, 110.0, 0.95) * vec3(0.75, 0.85, 1.0) * 0.6 + band * vec3(0.5, 0.55, 0.8)) * uStars * smoothstep(-0.05, 0.25, d.y);
    }
    float vis = 1.0 - uRain;
    // 太陽: 丸い日の丸
    float s = dot(d, uSun); float r = acos(clamp(s, -1.0, 1.0));
    float disc = smoothstep(0.058, 0.054, r);
    vec3 sc = mix(vec3(1.0, 0.36, 0.20), vec3(1.0, 0.97, 0.84), smoothstep(0.02, 0.45, uSun.y));
    c = mix(c, sc * 1.25, disc * vis * smoothstep(-0.12, -0.02, d.y));
    c += sc * (smoothstep(0.16, 0.054, r) * 0.22) * vis * smoothstep(-0.1, 0.02, uSun.y);
    // 月: 満ち欠けする
    float mr = acos(clamp(dot(d, uMoonDir), -1.0, 1.0));
    if (mr < 0.05) {
      vec3 ux = normalize(cross(uMoonDir, vec3(0.0, 0.0, 1.0))), uy = cross(ux, uMoonDir);
      vec2 mp = vec2(dot(d, ux), dot(d, uy)) / 0.045; float ml = length(mp);
      if (ml < 1.0) { float ph = uMoon * 6.28318; float lim = sqrt(1.0 - mp.y * mp.y); float t = cos(ph) * lim; float lit = uMoon < 0.5 ? smoothstep(-0.08, 0.08, mp.x + t * -1.0) : smoothstep(-0.08, 0.08, -mp.x - t); 
        if (uMoon < 0.02 || uMoon > 0.98) lit = 1.0;
        float cr = vno(vec3(mp * 3.0, 2.0)); vec3 mc = mix(vec3(0.93, 0.92, 0.82), vec3(0.72, 0.74, 0.74), smoothstep(0.45, 0.7, cr));
        c = mix(c, mc, smoothstep(1.0, 0.94, ml) * (0.05 + 0.95 * lit) * vis * smoothstep(-0.1, 0.0, d.y) * smoothstep(0.35, -0.05, uSun.y)); }
    }
  }
  o = vec4(c, 1.0);
}`;
export const CLOUD_VS = `precision highp float; layout(location=0) in vec4 aP; uniform mat4 uVP; uniform vec3 uOff; out vec3 vPos; out float vS; void main(){ vec3 p = aP.xyz + uOff; vPos = p; vS = aP.w; gl_Position = uVP * vec4(p, 1.0); }`;
export const CLOUD_FS = `precision highp float; in vec3 vPos; in float vS; out vec4 o; uniform vec4 uC; uniform vec2 uFogCl;
${SKY}
void main(){ float d = length(vPos.xz); float f = smoothstep(uFogCl.x, uFogCl.y, d); vec3 c = uC.rgb * vS; o = vec4(mix(c, skyCol(normalize(vPos)), f), uC.a * (1.0 - f)); }`;
export const LINE_VS = `precision highp float; layout(location=0) in vec3 aP; uniform mat4 uVP; uniform vec3 uOff; void main(){ gl_Position = uVP * vec4(aP + uOff, 1.0); }`;
export const LINE_FS = `precision mediump float; uniform vec4 uC; out vec4 o; void main(){ o = uC; }`;
// 雨・雪
export const RAIN_VS = `precision highp float; layout(location=0) in vec3 aP; layout(location=1) in vec4 aT; uniform mat4 uVP; out vec4 vT; out vec3 vPos; void main(){ vT = aT; vPos = aP; gl_Position = uVP * vec4(aP, 1.0); }`;
export const RAIN_FS = `precision highp float; in vec4 vT; in vec3 vPos; out vec4 o; uniform float uTime; uniform vec3 uRC;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
void main(){ float a = 0.0; vec3 c = uRC; float sn = step(8.0, vT.z); float sd = mod(vT.z, 8.0);
 if (sn < 0.5) { vec2 g = vec2(floor(vT.x * 9.0), 0.0); float s = h(g + sd * 7.0); float y = fract(vT.y * 0.35 + uTime * (2.1 + s * 0.8) + s * 7.0); float w = step(0.62, s); a = w * smoothstep(0.72, 1.0, y) * 0.42 * step(abs(fract(vT.x * 9.0) - 0.5), 0.16); }
 else { vec2 q = vec2(vT.x + sin(vT.y * 0.7 + uTime * 0.6 + sd) * 0.12, vT.y + uTime * 1.4) * 5.0; vec2 i = floor(q); float s = h(i + sd); vec2 f = fract(q) - 0.5 - (vec2(h(i + 3.0), h(i + 5.0)) - 0.5) * 0.5; a = step(0.80, s) * smoothstep(0.19, 0.13, max(abs(f.x), abs(f.y))) * 0.9; c = vec3(0.95, 0.97, 1.0) * max(uRC.r * 1.5, 0.25); }
 a *= vT.w; if (a < 0.01) discard; o = vec4(c, a); }`;

export const CRACK_VS = `precision highp float; layout(location=0) in vec3 aP; layout(location=1) in vec2 aU; uniform mat4 uVP; out vec2 vU; void main(){ vU = aU; gl_Position = uVP * vec4(aP, 1.0); }`;
export const CRACK_FS = `precision highp float; in vec2 vU; uniform sampler2D uCr; uniform float uK; out vec4 o; void main(){ vec2 c = texture(uCr, vU).rg; float k = floor(uK * 10.0 + 1.0) * 0.1; if (c.r < k) o = vec4(0.06, 0.03, 0.07, 0.72); else if (c.g < k) o = vec4(1.0, 0.98, 0.92, 0.20); else discard; }`;
