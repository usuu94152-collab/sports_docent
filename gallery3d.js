/* =====================================================================
   스포츠 도슨트 — 원형 3D 전시장
   둥근 복도의 바깥 벽에 카드뉴스 표지를 걸고, 스크롤·드래그로 걷는다.
   조명 계산 없이 MeshBasicMaterial + 정점 색 + 안개만 써서 가볍게 만든다.
   ===================================================================== */
import * as THREE from './vendor/three/three.module.min.js';

/* ---------- 전시장 치수 (단위: 대략 m) ---------- */
const R_OUT = 16;        // 작품이 걸린 바깥 벽 반지름
const R_IN = 11;         // 안쪽 벽 반지름 — 복도를 좁혀 멀리 있는 작품이 안쪽 벽 뒤로 돌아 사라지게
const WALL_H = 5.4;      // 천장 높이
const EYE_Y = 1.6;       // 눈높이
const ART_Y = 1.85;      // 액자 중심 높이
const GAP = 0.12;        // 액자가 벽에서 떠 있는 거리
const DIR = 1;           // 걷는 방향: 작품 벽이 오른쪽, 앞으로 갈수록 작품이 왼쪽 안쪽으로 멀어진다
const AHEAD = THREE.MathUtils.degToRad(32);  // 복도 앞쪽을 바라볼 때의 각도
const R_AHEAD = 15;                           // 그 점의 반지름(바깥 벽 가까이)
// 왼쪽(안쪽) 벽에 붙인 섹션 안내판: 폭·높이(m), 중심 높이,
// 섹션 자리에 섰을 때 몇 도 앞 벽에 걸릴지(볼록한 벽이라 가까이 있어야 읽힌다)
const SEC = { w: 2.0, h: 2.8, y: 1.6, ahead: THREE.MathUtils.degToRad(14) };
// 걸음: 최고 속도(칸/초)·가속(칸/초²)·멈출 때 감속, 보폭(m), 눈높이 흔들림(m)
const WALK = { v: 1.4, a: 5, b: 3 };
const STRIDE = 1.3;
const BOB = 0.035;
const deg = THREE.MathUtils.degToRad;

// 색: 기본은 화이트. 주소에 ?bg=beige 를 붙이면 베이지 톤으로 비교해 볼 수 있다
const PALETTES = {
  white: {
    bg: '#efefed',
    wallTop: '#f5f5f3', wallBottom: '#e7e7e4',
    innerTop: '#f6f6f4', innerBottom: '#e8e8e5',
    floorIn: '#cbcbc7', floorOut: '#d9d9d5',
    ceiling: '#e9e9e6', base: '#e4e4e0',
    arch: '#ffffff', frame: '#d4d4cf', placeholder: '#e6e6e2', plaque: '#ececea', panel: '#e9e9e6',
    ink: '#141414', soft: '#7a7a75', brand: '#ff5a3c',
    seam: '#c3c3be', lamp: '#fbfbf9',
  },
  beige: {
    bg: '#e9e3d8',
    wallTop: '#f3efe7', wallBottom: '#e4ddd1',
    innerTop: '#efeae1', innerBottom: '#ded6c9',
    floorIn: '#cfc6b7', floorOut: '#dcd4c7',
    ceiling: '#e6e0d5', base: '#d9d1c3',
    arch: '#fffdf8', frame: '#cfc6b8', placeholder: '#ddd5c8', plaque: '#e8e1d5', panel: '#e6dfd3',
    ink: '#14161c', soft: '#857c6e', brand: '#ff5a3c',
    seam: '#c7bdae', lamp: '#fffdf8',
  },
};
const C = PALETTES[document.documentElement.getAttribute('data-gv')] || PALETTES.white;
const FONT = '"Pretendard Variable", "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", "Noto Sans CJK KR", sans-serif';

const TAU = Math.PI * 2;
const mod = (n, m) => ((n % m) + m) % m;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/* ---------- 슬롯: 카테고리 표지판 + 작품 ---------- */
function buildSlots(items, categories) {
  const slots = [];
  categories.forEach((cat, ci) => {
    const list = items.filter((it) => it.primary === cat);
    if (!list.length) return;
    slots.push({ type: 'sign', cat, count: list.length, section: ci + 1 });
    list.forEach((item) => slots.push({ type: 'art', cat, item }));
  });
  const step = (TAU / slots.length) * DIR;
  slots.forEach((s, i) => { s.index = i; s.theta = i * step; });
  return { slots, step };
}

/* ---------- 캔버스 텍스처 도우미 ---------- */
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function fitFont(g, text, weight, size, maxW) {
  let s = size;
  do { g.font = `${weight} ${s}px ${FONT}`; s -= 2; } while (g.measureText(text).width > maxW && s > 12);
}
function spaced(g, text, x, y, spacing) {
  // letterSpacing 미지원 브라우저도 같은 모양이 나오게 한 글자씩 찍는다
  const chars = [...text];
  const total = chars.reduce((w, ch) => w + g.measureText(ch).width, 0) + spacing * (chars.length - 1);
  let cx = x - (g.textAlign === 'center' ? total / 2 : 0);
  const align = g.textAlign; g.textAlign = 'left';
  chars.forEach((ch) => { g.fillText(ch, cx, y); cx += g.measureText(ch).width + spacing; });
  g.textAlign = align;
}

// 한 줄에 안 들어가는 제목을 두 줄로 나눈다(띄어쓰기 기준, 안 되면 글자 기준)
function wrap2(g, text, maxW) {
  if (g.measureText(text).width <= maxW) return [text];
  const words = text.split(' ');
  let line = '';
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i];
    if (g.measureText(next).width > maxW && line) return [line, words.slice(i).join(' ')];
    line = next;
  }
  const chars = [...text];
  let cut = chars.length;
  while (cut > 1 && g.measureText(chars.slice(0, cut).join('')).width > maxW) cut--;
  return [chars.slice(0, cut).join(''), chars.slice(cut).join('')];
}

// 작품 아래 왼쪽의 작은 명패
const PLAQUE = { w: 512, h: 288, pad: 40 };
function plaqueTexture(item, reuse) {
  const [c, g] = reuse ? [reuse, reuse.getContext('2d')] : makeCanvas(PLAQUE.w, PLAQUE.h);
  const p = PLAQUE.pad, maxW = PLAQUE.w - p * 2;
  g.fillStyle = C.plaque; g.fillRect(0, 0, PLAQUE.w, PLAQUE.h);
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  g.fillStyle = C.soft; g.font = `600 24px ${FONT}`;
  spaced(g, `NO.${item.num} · ${item.cats.join(' / ')}`, p, p + 22, 2);
  g.fillStyle = C.ink; g.font = `800 38px ${FONT}`;
  const lines = wrap2(g, item.title, maxW);
  if (lines.length > 1) fitFont(g, lines[1], 800, 38, maxW);
  lines.forEach((ln, i) => g.fillText(ln, p, p + 86 + i * 48));
  g.fillStyle = C.soft; g.font = `500 22px ${FONT}`;
  g.fillText(item.date, p, PLAQUE.h - p + 6);
  return c;
}

// 왼쪽 벽 섹션 안내판(세로형)
const SECTEX = { w: 800, h: 1120 };
function sectionTexture(slot, total, list, reuse) {
  const [c, g] = reuse ? [reuse, reuse.getContext('2d')] : makeCanvas(SECTEX.w, SECTEX.h);
  const p = 64, no = String(slot.section).padStart(2, '0'), maxW = SECTEX.w - p * 2;
  g.fillStyle = C.panel; g.fillRect(0, 0, SECTEX.w, SECTEX.h);
  g.textBaseline = 'alphabetic';
  // 아래에 크게 깔리는 섹션 번호
  g.textAlign = 'right'; g.font = `900 420px ${FONT}`;
  g.fillStyle = C.ink; g.globalAlpha = 0.06; g.fillText(no, SECTEX.w - 30, SECTEX.h - 50); g.globalAlpha = 1;
  g.textAlign = 'left';
  g.fillStyle = C.soft; g.font = `700 30px ${FONT}`;
  spaced(g, `SECTION ${no} / ${String(total).padStart(2, '0')}`, p, p + 50, 7);
  g.fillStyle = C.brand; g.fillRect(p, p + 84, 64, 7);
  g.fillStyle = C.ink; fitFont(g, slot.cat, 900, 170, maxW);
  g.fillText(slot.cat, p - 6, 370);
  g.fillStyle = C.soft; g.font = `500 32px ${FONT}`;
  g.fillText(`스포츠 도슨트 상설전 · ${slot.count} TOPICS`, p, 440);
  list.slice(0, 6).forEach((item, i) => {
    const y = 545 + i * 56;
    g.fillStyle = C.brand; g.font = `700 28px ${FONT}`;
    g.fillText(item.num, p, y);
    g.fillStyle = C.ink; fitFont(g, item.title, 600, 32, maxW - 60);
    g.fillText(item.title, p + 60, y);
  });
  return c;
}

function archTexture() {
  // 액자 뒤 아치형 조명: 흐릿한 아치를 그림자 기법으로 그린다(사파리도 동작)
  const [c, g] = makeCanvas(256, 512);
  const off = 2000, pad = 34, x0 = pad, x1 = 256 - pad, r = (x1 - x0) / 2, top = pad + r, bottom = 600;   // 아래는 캔버스 밖까지: 바닥에서 끊긴 자국이 안 보이게
  g.shadowColor = 'rgba(255,255,255,1)'; g.shadowBlur = 30; g.shadowOffsetX = off;
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(x0 - off, bottom); g.lineTo(x0 - off, top);
  g.arc(128 - off, top, r, Math.PI, 0);
  g.lineTo(x1 - off, bottom); g.closePath(); g.fill();
  return c;
}

function shadowTexture() {
  const [c, g] = makeCanvas(128, 128);
  const off = 1000;
  g.shadowColor = 'rgba(30,22,12,0.9)'; g.shadowBlur = 16; g.shadowOffsetX = off;
  g.fillStyle = '#000'; g.fillRect(24 - off, 24, 80, 80);
  return c;
}

/* ---------- 정점 색으로 그라데이션 입힌 원통/고리 ---------- */
function gradientCylinder(r, h, top, bottom, side) {
  const geo = new THREE.CylinderGeometry(r, r, h, 180, 6, true);
  const pos = geo.attributes.position, colors = [];
  const ct = new THREE.Color(top), cb = new THREE.Color(bottom), col = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, (pos.getY(i) + h / 2) / h));   // 음수가 되면 pow가 NaN → 검게 나온다
    col.copy(cb).lerp(ct, Math.pow(t, 0.6));
    colors.push(col.r, col.g, col.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side }));
  mesh.position.y = h / 2;
  return mesh;
}
function gradientRing(r0, r1, cIn, cOut) {
  const geo = new THREE.RingGeometry(r0, r1, 180, 4);
  const pos = geo.attributes.position, colors = [];
  const a = new THREE.Color(cIn), b = new THREE.Color(cOut), col = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, (Math.hypot(pos.getX(i), pos.getY(i)) - r0) / (r1 - r0)));
    col.copy(a).lerp(b, t);
    colors.push(col.r, col.g, col.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
}

/* ---------- 극좌표 보간: 복도를 가로지르지 않고 벽을 따라 이동 ---------- */
function polarLerp(a, b, t, out) {
  const ra = Math.hypot(a.x, a.z), rb = Math.hypot(b.x, b.z);
  const ta = Math.atan2(a.x, a.z);
  let d = Math.atan2(b.x, b.z) - ta;
  d = mod(d + Math.PI, TAU) - Math.PI;
  const th = ta + d * t, r = ra + (rb - ra) * t;
  return out.set(r * Math.sin(th), a.y + (b.y - a.y) * t, r * Math.cos(th));
}

/* =====================================================================
   createGallery
   ===================================================================== */
export function createGallery({ canvas, items, categories, startTopic, layout, allowSlowFallback = true, on = {} }) {
  const { slots, step: STEP } = buildSlots(items, categories);
  const N = slots.length;
  const sections = slots.filter((s) => s.type === 'sign').length;
  const arts = slots.filter((s) => s.type === 'art');

  /* ----- 렌더러 ----- */
  const dpr = window.devicePixelRatio || 1;
  const cores = navigator.hardwareConcurrency || 4;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: dpr < 1.5, powerPreference: 'low-power' });
  let pixelRatio = Math.min(dpr, cores <= 2 ? 1.25 : 1.75);
  renderer.setPixelRatio(pixelRatio);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.bg);
  scene.fog = new THREE.Fog(C.bg, 16, 46);
  const camera = new THREE.PerspectiveCamera(56, 1, 0.1, 80);

  const toTex = (cnv) => {
    const t = new THREE.CanvasTexture(cnv);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
    return t;
  };
  // 글자가 든 텍스처는 Pretendard가 내려온 뒤 한 번 더 그린다(처음엔 시스템 글꼴로 먼저 그려 둔다)
  const redraws = [];
  const textTex = (draw) => {
    const cnv = draw();
    const t = toTex(cnv);
    redraws.push(() => { draw(cnv); t.needsUpdate = true; });
    return t;
  };

  /* ----- 방: 바깥 벽·안쪽 벽·바닥·천장·조명띠·걸레받이 ----- */
  scene.add(gradientCylinder(R_OUT, WALL_H, C.wallTop, C.wallBottom, THREE.BackSide));
  scene.add(gradientCylinder(R_IN, WALL_H, C.innerTop, C.innerBottom, THREE.FrontSide));
  const floor = gradientRing(R_IN, R_OUT, C.floorIn, C.floorOut);
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const ceil = new THREE.Mesh(new THREE.RingGeometry(R_IN, R_OUT, 180, 1), new THREE.MeshBasicMaterial({ color: C.ceiling }));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = WALL_H; scene.add(ceil);
  const baseOut = new THREE.Mesh(new THREE.CylinderGeometry(R_OUT - 0.01, R_OUT - 0.01, 0.14, 180, 1, true), new THREE.MeshBasicMaterial({ color: C.base, side: THREE.BackSide }));
  baseOut.position.y = 0.07; scene.add(baseOut);
  const baseIn = new THREE.Mesh(new THREE.CylinderGeometry(R_IN + 0.01, R_IN + 0.01, 0.14, 180, 1, true), new THREE.MeshBasicMaterial({ color: C.base }));
  baseIn.position.y = 0.07; scene.add(baseIn);

  /* ----- 걷는 느낌을 주는 반복 무늬: 바닥 이음매·천장 조명 ----- */
  {
    const seams = [], lamps = [];
    const quad = (out, a, b, c2, d) => out.push(...a, ...b, ...c2, ...a, ...c2, ...d);
    const P = (r, th, y) => [r * Math.sin(th), y, r * Math.cos(th)];
    const rows = [R_IN, 12.25, 13.5, 14.75, R_OUT], fy = 0.006, hw = 0.014;
    // 줄눈(동심원)
    for (let i = 1; i < rows.length - 1; i++) {
      const r = rows[i], n = 240;
      for (let j = 0; j < n; j++) {
        const a = (j / n) * TAU, b = ((j + 1) / n) * TAU;
        quad(seams, P(r - hw, a, fy), P(r + hw, a, fy), P(r + hw, b, fy), P(r - hw, b, fy));
      }
    }
    // 줄눈(가로): 줄마다 반 칸씩 엇갈리게
    const M = 64;
    for (let i = 0; i < rows.length - 1; i++) {
      for (let j = 0; j < M; j++) {
        const th = ((j + (i % 2) * 0.5) / M) * TAU, r0 = rows[i], r1 = rows[i + 1];
        const d = hw / ((r0 + r1) / 2);
        quad(seams, P(r0, th - d, fy), P(r1, th - d, fy), P(r1, th + d, fy), P(r0, th + d, fy));
      }
    }
    // 천장 조명: 복도를 따라 일정한 간격
    const L = 30, half = 0.8 / 13.5, ly = WALL_H - 0.01;
    for (let j = 0; j < L; j++) {
      const th = ((j + 0.5) / L) * TAU;
      quad(lamps, P(13.3, th - half, ly), P(13.7, th - half, ly), P(13.7, th + half, ly), P(13.3, th + half, ly));
    }
    const mk = (arr, color) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    };
    scene.add(mk(seams, C.seam), mk(lamps, C.lamp));
  }

  /* ----- 공용 재료 ----- */
  const unitPlane = new THREE.PlaneGeometry(1, 1);
  const unitBox = new THREE.BoxGeometry(1, 1, 0.04);
  const frameMat = new THREE.MeshBasicMaterial({ color: C.frame });   // 액자 없이 프린트 옆면만 살짝
  const archMat = new THREE.MeshBasicMaterial({ map: toTex(archTexture()), transparent: true, depthWrite: false, color: C.arch, opacity: 1, side: THREE.BackSide });
  const shadowMat = new THREE.MeshBasicMaterial({ map: toTex(shadowTexture()), transparent: true, depthWrite: false, opacity: 0.2 });
  const ARCH_W = 2.9, ARCH_H = 4.7, ARCH_BOTTOM = 0;
  const pickables = [];

  /* ----- 슬롯마다 오브젝트 배치 ----- */
  slots.forEach((slot) => {
    const th = slot.theta;
    const g = new THREE.Group();
    const r = R_OUT - GAP;
    g.position.set(r * Math.sin(th), 0, r * Math.cos(th));
    g.lookAt(0, 0, 0);               // 그룹의 +Z가 복도 안쪽을 향한다
    scene.add(g);
    slot.group = g;

    if (slot.type === 'sign') {
      // 섹션 안내판은 왼쪽(안쪽) 벽에 붙인다. 오른쪽 벽의 그 자리는 비워 섹션 사이 쉼표로 둔다.
      // 벽 위 위치는 화면 비율(카메라가 서는 자리)에 따라 resize에서 정한다
      const list = arts.filter((a) => a.cat === slot.cat).map((a) => a.item);
      const sg = new THREE.Group();
      const shadow = new THREE.Mesh(unitPlane, shadowMat); shadow.renderOrder = 2;
      shadow.scale.set(SEC.w + 0.45, SEC.h + 0.45, 1); shadow.position.set(0.04, -0.08, 0);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(SEC.w, SEC.h, 0.04), [
        frameMat, frameMat, frameMat, frameMat,
        new THREE.MeshBasicMaterial({ map: textTex((cnv) => sectionTexture(slot, sections, list, cnv)) }), frameMat,
      ]);
      panel.position.z = 0.05;
      sg.add(shadow, panel);
      scene.add(sg);
      slot.secGroup = sg;
      return;
    }

    // 아치 조명: 벽 곡면을 따라 휘도록 원통 조각으로 만든다
    const half = ARCH_W / 2 / R_OUT;
    const archGeo = new THREE.CylinderGeometry(R_OUT - 0.02, R_OUT - 0.02, ARCH_H, 12, 1, true, th - half, half * 2);
    const arch = new THREE.Mesh(archGeo, archMat);
    arch.position.y = ARCH_BOTTOM + ARCH_H / 2; arch.renderOrder = 1;
    scene.add(arch);

    const shadow = new THREE.Mesh(unitPlane, shadowMat); shadow.renderOrder = 2;
    const frame = new THREE.Mesh(unitBox, frameMat);
    const imgMat = new THREE.MeshBasicMaterial({ color: C.placeholder });
    const img = new THREE.Mesh(unitPlane, imgMat);
    const label = new THREE.Mesh(unitPlane, new THREE.MeshBasicMaterial({ map: textTex((cnv) => plaqueTexture(slot.item, cnv)) }));
    g.add(shadow, frame, img, label);
    frame.userData.slot = slot; img.userData.slot = slot; label.userData.slot = slot;
    pickables.push(frame, img, label);
    Object.assign(slot, { shadow, frame, img, imgMat, label });
    applySize(slot, 1);
  });

  if (document.fonts && document.fonts.load) {
    // 명패·안내판에 쓰는 글자만 모아 그 조각만 받는다
    const text = slots.map((s) => (s.type === 'sign'
      ? `${s.cat} SECTION 0123456789/ TOPICS 스포츠 도슨트 상설전 ·`
      : `${s.item.num} ${s.item.cats.join(' / ')} · ${s.item.title} ${s.item.date} NO.`)).join(' ');
    document.fonts.load(`700 40px "Pretendard Variable"`, text)
      .then(() => { redraws.forEach((fn) => fn()); dirty = true; })
      .catch(() => { /* 시스템 글꼴 그대로 둔다 */ });
  }

  function applySize(slot, ar) {
    const A = 3.4;
    let h = Math.sqrt(A / ar), w = ar * h;
    if (w > 2.45) { w = 2.45; h = w / ar; }
    if (h > 2.3) { h = 2.3; w = h * ar; }
    slot.size = { w, h };
    slot.frame.scale.set(w + 0.025, h + 0.025, 1); slot.frame.position.set(0, ART_Y, 0.04);
    slot.img.scale.set(w, h, 1); slot.img.position.set(0, ART_Y, 0.061);
    slot.shadow.scale.set(w + 0.45, h + 0.45, 1); slot.shadow.position.set(0.04, ART_Y - 0.08, 0.0);
    // 명패: 작품 왼쪽 아래 모서리에 맞춰 작게
    const pw = 0.86, ph = pw * PLAQUE.h / PLAQUE.w;
    slot.label.scale.set(pw, ph, 1);
    slot.label.position.set(-w / 2 + pw / 2, ART_Y - h / 2 - 0.2 - ph / 2, 0.01);
  }

  /* ----- 상태 ----- */
  const startSlot = arts.find((s) => s.item.num === startTopic) || slots[0];
  const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let s = startSlot.index - (reduceMotion ? 0 : 2.4);   // 입장 연출: 두어 칸 뒤에서 걸어 들어온다
  let sTarget = s;
  let k = 0, kTarget = 0;          // 0 = 걷기, 1 = 액자 앞
  let focusSlot = null;
  let lastInput = 0, dragging = false, dirty = true, running = false, raf = 0, last = 0;
  let curCat = null;
  let introStart = 0, perf = [], perfRetries = 0;

  const walkPos = new THREE.Vector3(), walkTgt = new THREE.Vector3();
  const focPos = new THREE.Vector3(), focTgt = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  let shift = { x: 0, y: 0 };
  // 화면 비율에 따라 정한다(resize): 세로 화면은 조금 더 뒤에서, 더 넓은 화각으로 본다
  let camR = 13.5, lead = deg(22), mix = 0.5;
  let vel = 0, travel = 0, gait = 0, lastStep = 0, hiddenLabel = null;
  const frameP = new THREE.Vector3(), aheadP = new THREE.Vector3();

  function walkPose(sv) {
    const th = sv * STEP;
    const phi = th - lead * DIR;
    // 걸음마다 눈높이가 살짝 내려앉는다(발이 닿는 순간이 가장 낮다)
    const bob = reduceMotion ? 0 : -BOB * gait * (1 + Math.cos((TAU * travel) / STRIDE)) / 2;
    walkPos.set(camR * Math.sin(phi), EYE_Y + bob, camR * Math.cos(phi));
    // 복도 뒤쪽에서 앞을 바라본다: 오른쪽 벽의 지금 작품과 왼쪽 벽의 섹션 글씨 사이를 겨눈다
    // (고개를 돌리지 않고 늘 같은 방향을 보므로, 벽이 아니라 내가 걷는 것처럼 보인다)
    frameP.set(R_OUT * Math.sin(th), ART_Y - 0.1, R_OUT * Math.cos(th));
    const ith = phi + SEC.ahead * DIR;
    aheadP.set(R_IN * Math.sin(ith), SEC.y, R_IN * Math.cos(ith));
    const yawF = Math.atan2(DIR * Math.cos(phi), -DIR * Math.sin(phi));
    const rel = (p) => mod(Math.atan2(p.x - walkPos.x, p.z - walkPos.z) - yawF + Math.PI, TAU) - Math.PI;
    const yaw = yawF + rel(frameP) * (1 - mix) + rel(aheadP) * mix;
    const dist = 8;
    walkTgt.set(walkPos.x + Math.sin(yaw) * dist, ART_Y - 0.15, walkPos.z + Math.cos(yaw) * dist);
  }
  function focusPose(slot) {
    const lay = layout();
    const { w, h } = slot.size;
    // 액자 앞에서는 명패가 정보 패널과 겹치므로 명패를 숨기고(update), 그림만 크게 채운다
    const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max(
      (h * lay.vh) / (0.94 * lay.availH * 2 * tanH),
      (w * lay.vh) / (0.94 * lay.availW * 2 * tanH),
      1.6
    );
    const rF = R_OUT - GAP - 0.1;
    const rC = Math.max(R_IN + 0.6, rF - dist);
    focPos.set(rC * Math.sin(slot.theta), ART_Y, rC * Math.cos(slot.theta));
    focTgt.set(rF * Math.sin(slot.theta), ART_Y, rF * Math.cos(slot.theta));
    shift = { x: lay.shiftX, y: lay.shiftY };
  }
  const nearestIndex = (slot) => slot.index + N * Math.round((sTarget - slot.index) / N);

  /* ----- 크기 ----- */
  function resize() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 0.8 ? 80 : camera.aspect < 1.25 ? 70 : 60;
    // t: 0(세로 휴대폰) ~ 1(넓은 모니터)
    const t = Math.min(1, Math.max(0, (camera.aspect - 0.6) / 1.1));
    camR = 13.5 - 0.7 * (1 - t);   // 복도 가운데쯤(세로 화면은 안쪽 벽 쪽으로 붙어 오른쪽 작품을 정면에 가깝게)
    lead = deg(18 + 4 * t);   // 지금 작품보다 몇 걸음 뒤에 선다(세로 화면은 조금 더 가까이)
    mix = 0.15 + 0.35 * t;    // 오른쪽 작품과 왼쪽 벽 사이를 본다(세로 화면은 작품 쪽으로 더)
    // 섹션 안내판: 넓은 화면은 섹션 자리에 섰을 때 조금 앞 왼쪽 벽에,
    // 세로 화면(휴대폰)은 화면이 좁아 양쪽 벽을 함께 담을 수 없으므로 오른쪽 벽의 빈 섹션 자리에 건다
    const onRight = camera.aspect < 0.8;
    slots.forEach((g) => {
      if (!g.secGroup) return;
      if (onRight) {
        const r = R_OUT - GAP;
        g.secGroup.position.set(r * Math.sin(g.theta), ART_Y, r * Math.cos(g.theta));
        g.secGroup.lookAt(0, ART_Y, 0);                                      // +Z가 복도 쪽을 향한다
        g.secGroup.scale.setScalar(0.82);
      } else {
        const a = g.theta - lead * DIR + SEC.ahead * DIR, r = R_IN + 0.02;
        g.secGroup.position.set(r * Math.sin(a), SEC.y, r * Math.cos(a));
        g.secGroup.lookAt(2 * r * Math.sin(a), SEC.y, 2 * r * Math.cos(a));
        g.secGroup.scale.setScalar(1);
      }
    });
    camera.updateProjectionMatrix();
    dirty = true;
  }
  window.addEventListener('resize', resize);
  resize();

  /* ----- 텍스처: 가까운 작품부터 ----- */
  const loader = new THREE.TextureLoader();
  const order = arts.slice().sort((a, b) =>
    Math.abs(mod(a.index - startSlot.index + N / 2, N) - N / 2) - Math.abs(mod(b.index - startSlot.index + N / 2, N) - N / 2));
  let loaded = 0, readySent = false;
  const sendReady = () => {
    if (readySent) return;
    readySent = true; introStart = performance.now(); sTarget = startSlot.index;
    on.ready && on.ready();
  };
  order.forEach((slot) => {
    loader.load(slot.item.thumb, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = aniso;
      slot.imgMat.map = tex; slot.imgMat.color.set('#ffffff'); slot.imgMat.needsUpdate = true;
      applySize(slot, tex.image.width / tex.image.height);
      done();
    }, undefined, done);
  });
  function done() {
    loaded++; dirty = true;
    on.progress && on.progress(loaded, arts.length);
    if (loaded >= Math.min(6, arts.length)) sendReady();
  }
  setTimeout(sendReady, 3500);

  /* ----- 입력: 휠·드래그·스와이프·키보드 ----- */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pick(x, y) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(pickables, false)[0];
    return hit ? hit.object.userData.slot : null;
  }
  const touchInput = () => { lastInput = performance.now(); };

  function onWheel(e) {
    e.preventDefault();
    if (kTarget === 1 || !readySent) return;
    let d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (e.deltaMode === 1) d *= 16; else if (e.deltaMode === 2) d *= 400;
    sTarget += Math.max(-1, Math.min(1, d * 0.0032));
    touchInput();
  }

  let downX = 0, downY = 0, downS = 0, moved = false, hist = [];
  function onDown(e) {
    if (!readySent) return;
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    dragging = true; moved = false;
    downX = e.clientX; downY = e.clientY; downS = sTarget; hist = [{ x: e.clientX, t: performance.now() }];
  }
  function onMove(e) {
    if (!dragging) {
      if (e.pointerType === 'mouse') {
        const slot = pick(e.clientX, e.clientY);
        canvas.classList.toggle('is-hover', !!slot);
        on.hover && on.hover(!!slot && kTarget === 0, e.clientX, e.clientY);
      }
      return;
    }
    on.hover && on.hover(false);
    const dx = e.clientX - downX;
    if (!moved && Math.hypot(dx, e.clientY - downY) > 7) { moved = true; canvas.classList.add('is-dragging'); }
    if (!moved || kTarget === 1) return;
    const w = canvas.clientWidth;
    sTarget = downS - dx / (w * 0.24);   // 화면 폭의 1/4 정도 끌면 한 칸
    hist.push({ x: e.clientX, t: performance.now() });
    if (hist.length > 6) hist.shift();
    touchInput();
  }
  function onUp(e) {
    if (!dragging) return;
    dragging = false; canvas.classList.remove('is-dragging');
    if (!moved) {
      const slot = pick(e.clientX, e.clientY);
      if (slot) openFocus(slot);
      else if (kTarget === 1) closeFocus();
      return;
    }
    if (kTarget === 1) return;
    const a = hist[0], b = hist[hist.length - 1];
    const dt = b.t - a.t;
    if (dt > 0 && dt < 160) {
      const v = (b.x - a.x) / dt;                       // px/ms
      sTarget -= (v * 140) / (canvas.clientWidth * 0.24); // 살짝 미끄러지듯
    }
    touchInput();
  }
  function onKey(e) {
    if (!running || e.target.closest && e.target.closest('input, textarea')) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { stepBy(1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { stepBy(-1); e.preventDefault(); }
    else if (e.key === 'Escape') closeFocus();
    else if ((e.key === 'Enter' || e.key === ' ') && e.target === document.body) {
      const slot = slots[mod(Math.round(sTarget), N)];
      if (kTarget === 0 && slot.type === 'art') { openFocus(slot); e.preventDefault(); }
    }
  }
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', () => { dragging = false; canvas.classList.remove('is-dragging'); });
  canvas.addEventListener('pointerleave', () => { canvas.classList.remove('is-hover'); on.hover && on.hover(false); });
  window.addEventListener('keydown', onKey);

  /* ----- 동작 ----- */
  function stepBy(dir) {
    if (!readySent) return;
    if (kTarget === 1 && focusSlot) {
      // 액자 앞에서는 이전/다음 작품으로 바로 이동
      let i = focusSlot.index;
      do { i = mod(i + dir, N); } while (slots[i].type !== 'art');
      openFocus(slots[i]);
      return;
    }
    sTarget = Math.round(sTarget) + dir;
    touchInput();
  }
  function openFocus(slot) {
    if (slot.type !== 'art') return;
    focusSlot = slot;
    sTarget = nearestIndex(slot);
    kTarget = 1;
    on.hover && on.hover(false);
    on.focus && on.focus(slot.item);
  }
  function closeFocus() {
    if (kTarget === 0) return;
    kTarget = 0;
    touchInput();
    on.focus && on.focus(null);
  }

  /* ----- 발소리: 파일 없이 브라우저에서 합성한다(기본은 꺼짐) ----- */
  let audio = null, noise = null, soundOn = false, foot = 0;
  function initAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audio) {
      audio = new AC();
      noise = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.25), audio.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (audio.state === 'suspended') audio.resume();
    return audio;
  }
  function footstep(strength = 1) {
    if (!soundOn || !audio) return;
    if (audio.state !== 'running') { audio.resume(); return; }
    const t = audio.currentTime + 0.005;
    // 노트북 스피커로도 들리게: 낮은 울림 대신 중음역의 '또각' 소리를 중심으로
    const vol = (0.5 + Math.random() * 0.1) * Math.min(1, 0.6 + strength * 0.4);
    foot = 1 - foot;
    const out = audio.createGain(); out.gain.value = vol;
    let dest = audio.destination;
    if (audio.createStereoPanner) { const pan = audio.createStereoPanner(); pan.pan.value = foot ? 0.15 : -0.15; pan.connect(dest); dest = pan; }
    out.connect(dest);
    // 뒤꿈치: 짧게 떨어지는 음(220→110Hz)
    const o = audio.createOscillator(), og = audio.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.06);
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.8, t + 0.004); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(og).connect(out); o.start(t); o.stop(t + 0.1);
    // 딱딱한 바닥에 닿는 소리: 1.5~2.5kHz 잡음
    const n = audio.createBufferSource(); n.buffer = noise; n.playbackRate.value = 0.9 + Math.random() * 0.2;
    const bp = audio.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500 + Math.random() * 1000; bp.Q.value = 1.2;
    const ng = audio.createGain();
    ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(1.0, t + 0.003); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    n.connect(bp).connect(ng).connect(out); n.start(t); n.stop(t + 0.1);
    footstep.count = (footstep.count || 0) + 1;
  }
  function setSound(on) {
    soundOn = !!on;
    if (soundOn && initAudio()) {
      // 켜자마자 한 번 들려준다(브라우저가 소리를 켜는 데 걸리는 시간을 기다린 뒤)
      Promise.resolve(audio.resume()).then(() => footstep(1)).catch(() => {});
    } else if (!soundOn && audio && audio.state === 'running') audio.suspend();
    return soundOn;
  }

  /* ----- 루프 (움직일 때만 그린다) ----- */
  function update(dt, now) {
    let moving = false;
    if (!dragging && kTarget === 0 && now - lastInput > 200 && readySent) {
      const snapped = Math.round(sTarget);
      if (snapped !== sTarget) sTarget = snapped;
    }
    const prev = s;
    const diff = sTarget - s;
    if (dragging) {
      // 손가락을 따라갈 때는 바로 따라간다
      if (Math.abs(diff) > 0.0005) s += diff * (1 - Math.exp(-dt * 14));
      else s = sTarget;
      vel = dt > 0 ? (s - prev) / dt : 0;
    } else if (Math.abs(diff) < 0.0008 && Math.abs(vel) < 0.05) {
      s = sTarget; vel = 0;
    } else {
      // 사람 걸음처럼: 일정한 속도로 걷다가 다가가며 천천히 멈춘다
      const dist = Math.abs(diff), dir = Math.sign(diff);
      const vmax = Math.min(3.5, WALK.v + 0.6 * Math.max(0, dist - 1));
      const want = dir * Math.min(vmax, Math.sqrt(2 * WALK.b * dist));
      vel += Math.max(-WALK.a * dt, Math.min(WALK.a * dt, want - vel));
      s += vel * dt;
      if (Math.sign(sTarget - s) !== dir) { s = sTarget; vel = 0; }
    }
    if (s !== prev) moving = true;
    // 걸음 리듬: 지나온 거리로 발걸음을 센다
    travel += Math.abs(s - prev) * Math.abs(STEP) * camR;
    // 걷는 세기(0~1): 발소리 크기에 쓰고, 눈높이 흔들림은 '동작 줄이기' 설정이면 끈다
    const pace = Math.min(1, Math.abs(vel) / 0.9);
    gait += (pace - gait) * (1 - Math.exp(-dt * 6));
    if (gait < 0.002 && pace === 0) gait = 0; else moving = true;
    const stepNo = Math.floor(travel / STRIDE + 0.5);
    if (stepNo !== lastStep) { lastStep = stepNo; if (gait > 0.3) footstep(gait); }

    if (k !== kTarget) {
      const sp = dt / (reduceMotion ? 0.35 : 0.85);
      k = kTarget > k ? Math.min(kTarget, k + sp) : Math.max(kTarget, k - sp);
      moving = true;
      if (k === 0) focusSlot = null;
    }

    walkPose(s);
    const e = ease(k);
    // 액자 앞에 가까이 가면 그 작품의 명패는 숨긴다(오른쪽 정보 패널과 같은 내용)
    const hide = focusSlot && e > 0.5 ? focusSlot : null;
    if (hiddenLabel !== hide) {
      if (hiddenLabel) hiddenLabel.label.visible = true;
      if (hide) hide.label.visible = false;
      hiddenLabel = hide;
    }
    if (focusSlot && e > 0) {
      focusPose(focusSlot);
      polarLerp(walkPos, focPos, e, camera.position);
      polarLerp(walkTgt, focTgt, e, tmp);
      camera.lookAt(tmp);
      const sx = shift.x * e, sy = shift.y * e;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (sx || sy) camera.setViewOffset(w, h, sx, sy, w, h); else camera.clearViewOffset();
    } else {
      camera.position.copy(walkPos);
      camera.lookAt(walkTgt);
      if (camera.view && camera.view.enabled) camera.clearViewOffset();
    }

    const slot = slots[mod(Math.round(s), N)];
    if (slot.cat !== curCat) {
      curCat = slot.cat;
      const sign = slots.find((x) => x.type === 'sign' && x.cat === curCat);
      on.category && on.category(curCat, sign.count, sign.section, sections);
    }
    return moving;
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    const interval = now - last;
    last = now;
    const moving = update(dt, now);
    const measuring = perf !== null && introStart && now - introStart < 1700;
    if (moving || dirty || measuring) {
      renderer.render(scene, camera);
      dirty = false;
      measure(now, interval);
    }
  }

  // 입장 연출 동안 프레임 간격을 재서, 너무 느리면 해상도를 낮추거나 목록으로 넘긴다
  //  - 화면에 보이지 않을 때(백그라운드 탭)는 rAF가 멈추므로 재지 않고 다시 시작한다
  //  - 텍스처를 올리는 첫 프레임들은 원래 느리므로 중앙값으로 판단한다
  function measure(now, interval) {
    if (!introStart || perf === null) return;
    if (document.visibilityState !== 'visible' || interval > 1000) { perf = []; introStart = now; return; }
    if (now - introStart < 250) return;
    if (now - introStart < 1700) { perf.push(interval); return; }
    const list = perf.slice().sort((a, b) => a - b);
    if (list.length < 6 && ++perfRetries < 3) { perf = []; introStart = now; return; }   // 표본이 모자라면 다시
    perf = null;
    if (list.length < 6) return;   // 창이 가려져 브라우저가 rAF를 늦춘 경우: 판단하지 않는다
    const median = list[Math.floor(list.length / 2)];
    if (window.__sd) window.__sd.perf = { median, n: list.length, list };
    if (median > 55 && allowSlowFallback) { on.slow && on.slow(); }
    else if (median > 30 && pixelRatio > 1) { pixelRatio = 1; renderer.setPixelRatio(1); resize(); }
  }

  function resume() {
    if (running) return;
    running = true; last = 0; dirty = true;
    raf = requestAnimationFrame(loop);
  }
  function pause() {
    running = false;
    cancelAnimationFrame(raf);
  }
  resume();
  if (/[?&]debug/.test(location.search)) window.__sd = { scene, camera, renderer, THREE, render: () => { dirty = true; }, get audio() { return audio; }, get steps() { return footstep.count || 0; } };

  return {
    pause, resume,
    step: stepBy,
    closeFocus,
    openCurrent() {
      const slot = slots[mod(Math.round(sTarget), N)];
      if (slot.type === 'art') openFocus(slot); else stepBy(1);
    },
    get focused() { return kTarget === 1; },
    relayout() { dirty = true; },
    setSound,
    get sound() { return soundOn; },
  };
}
