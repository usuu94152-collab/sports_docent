/* =====================================================================
   스포츠 도슨트 메인 — GALLERY / LIST 전환
   - 카드 데이터는 LIST의 카드 그리드(index.html)에서 읽는다: 한 곳만 고치면 된다
   - Three.js는 GALLERY를 열 때만 불러온다: LIST만 보는 기기는 내려받지 않는다
   ===================================================================== */
const root = document.documentElement;
const $ = (id) => document.getElementById(id);

/* ---------- 카드에서 데이터 읽기 ---------- */
const cards = Array.from(document.querySelectorAll('#listView .grid .card'));
const items = cards.map((card) => {
  const num = card.querySelector('.num').textContent.trim();
  const cats = (card.getAttribute('data-cats') || '').split(/\s+/).filter(Boolean);
  return {
    num,
    href: card.getAttribute('href'),
    title: card.querySelector('.body h3').textContent.trim(),
    desc: card.querySelector('.body p').textContent.trim(),
    date: card.querySelector('.body .date').textContent.trim(),
    cats,
    primary: cats[0],
    thumb: `assets/gallery/${num}.webp`,
  };
});
const categories = Array.from(document.querySelectorAll('#tabs .tab'))
  .map((t) => t.getAttribute('data-cat'))
  .filter((c) => c !== 'all');

/* ---------- 저장소(사생활 모드에서도 안전하게) ---------- */
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 무시 */ } },
};

const exhibition = categories.flatMap(cat => items.filter(item => item.primary === cat));
const map = $('tourMap');
const dots = exhibition.map((item, i) => {
  const point = document.createElement('button');
  const angle = 2 * Math.PI * i / exhibition.length;
  point.style.left = (50 + Math.sin(angle) * 44) + '%';
  point.style.top = (50 - Math.cos(angle) * 44) + '%';
  point.title = item.num + ' ' + item.title;
  point.setAttribute('aria-label', point.title);
  point.onclick = () => visit(item);
  $('tourRing').append(point);
  return point;
});
function visit(item) {
  map.close();
  if (!gallery) return;
  const hash = '#gallery/' + item.num;
  if (location.hash === hash) gallery.goTo(item.num);
  else location.hash = hash;
}
categories.forEach((cat, i) => {
  const button = document.createElement('button');
  const group = exhibition.filter(item => item.primary === cat);
  button.textContent = String(i + 1).padStart(2,'0') + '　' + cat + ' · ' + group.length;
  button.onclick = () => visit(group[0]);
  $('tourZones').append(button);
});
let currentTopic;
function position(item, cat) {
  currentTopic = item;
  const index = exhibition.indexOf(item);
  const label = item ? 'No. ' + item.num + '　' + item.title : cat + ' 입구';
  $('tourTitle').textContent = label;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    $('tourTitle').animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], 320);
  }
  $('tourCurrent').textContent = label;
  $('tourIndex').textContent = item ? (index + 1) + ' / ' + exhibition.length : '구역 안내';
  dots.forEach((dot,i) => dot.setAttribute('aria-current', String(i === index)));
  Array.from($('tourZones').children).forEach((el,i) => {
    el.setAttribute('aria-current', String(categories[i] === cat));
  });
}
$('tourOpen').onclick = () => map.showModal();
$('tourClose').onclick = () => map.close();
$('tourTitle').onclick = () => currentTopic ? gallery.openCurrent() : map.showModal();
const full = $('tourFull');
full.hidden = !document.fullscreenEnabled;
full.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await root.requestFullscreen();
  } catch { toast('이 브라우저에서는 전체 화면으로 전환할 수 없어요.'); }
};
document.addEventListener('fullscreenchange', () => {
  full.textContent = document.fullscreenElement ? '화면 축소' : '전체 화면';
});
function markCards() {
  cards.forEach((card,i) => {
    const num = items[i].num;
    const saved = store.get('sd-save-' + num);
    const read = store.get('sd-read-' + num);
    card.classList.toggle('saved', !!saved);
    card.classList.toggle('read', !!read);
    dots[exhibition.indexOf(items[i])].classList.toggle('read', !!read);
  });
}
markCards();
window.addEventListener('pageshow', markCards);
window.addEventListener('storage', markCards);

/* ---------- WebGL 확인 ---------- */
function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return false;
    const lose = gl.getExtension('WEBGL_lose_context');
    lose && lose.loseContext();
    return true;
  } catch (e) { return false; }
}

/* ---------- 토스트 ---------- */
let toastTimer = 0;
function toast(msg) {
  const el = $('gvToast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3600);
}

/* ---------- 3D 전시장 ---------- */
let gallery = null;
let loading = null;

function focusLayout() {
  const vw = window.innerWidth, vh = window.innerHeight;
  if (vw >= 860) {
    return { vw, vh, availW: vw - 440, availH: vh - 190, shiftX: 205, shiftY: -30 };
  }
  const panel = $('gvPanel');
  const sheet = Math.min(panel.offsetHeight || vh * 0.42, vh * 0.55);
  const top = 64;
  return { vw, vh, availW: vw - 28, availH: vh - sheet - top - 12, shiftX: 0, shiftY: (sheet - top) / 2 };
}

function fillPanel(item) {
  const panel = $('gvPanel');
  if (!item) {
    panel.classList.remove('open');
    panel.setAttribute('aria-hidden', 'true');
    root.classList.remove('gv-focused');
    return;
  }
  $('gvPNum').textContent = `NO.${item.num}`;
  $('gvPCat').textContent = item.cats.join(' · ');
  $('gvPTitle').textContent = item.title;
  $('gvPDesc').textContent = item.desc;
  $('gvPDate').textContent = item.date;
  const read = $('gvPRead');
  read.href = item.href;
  read.dataset.num = item.num;
  panel.classList.add('open');
  panel.setAttribute('aria-hidden', 'false');
  root.classList.add('gv-focused');
}

let curCat = null;
let captionTimer;
function setCaption(cat, count, section, total) {
  const cap = $('gvCaption');
  curCat = cat;
  cap.classList.add('swap');
  clearTimeout(captionTimer);
  captionTimer = setTimeout(() => {
    $('gvSection').textContent = `SECTION ${String(section).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
    $('gvCat').textContent = cat;
    $('gvCount').textContent = `전시작 ${count}점`;
    cap.classList.remove('swap');
  }, 160);
}

async function ensureGallery(startTopic) {
  if (gallery) { gallery.resume(); if (startTopic) gallery.goTo(startTopic); return true; }
  if (loading) return loading;
  const loader = $('gvLoader');
  loader.classList.remove('hide');
  loading = (async () => {
    try {
      const mod = await import('./gallery3d.js');
      gallery = mod.createGallery({
        canvas: $('gvCanvas'),
        items,
        categories,
        startTopic,
        layout: focusLayout,
        allowSlowFallback: store.get('sd-view') !== 'gallery',
        on: {
          progress(n, total) { $('gvBar').style.width = `${Math.round((n / total) * 100)}%`; },
          ready() { loader.classList.add('hide'); },
          category: setCaption, position,
          hover(show, x, y) {
            const el = $('gvLook');
            el.classList.toggle('show', !!show);
            if (show) el.style.transform = `translate(${x + 14}px, ${y + 16}px)`;
          },
          focus: fillPanel,
          slow() {
            store.set('sd-slow', '1');
            fallback('이 기기에서는 가벼운 목록 보기로 보여드려요. 위의 GALLERY로 언제든 다시 들어갈 수 있어요.');
          },
        },
      });
      return true;
    } catch (err) {
      console.error('[gallery]', err);
      gallery = null;
      fallback('3D 전시장을 열지 못해 목록으로 보여드려요.');
      return false;
    } finally {
      loading = null;
    }
  })();
  return loading;
}

function fallback(msg) {
  history.replaceState(null, '', '#list');
  showList();
  toast(msg);
}

/* ---------- 보기 전환 ---------- */
function setToggle(view) {
  document.querySelectorAll('.view-toggle button').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === view));
  });
}

async function showGallery(topic) {
  if (!hasWebGL()) {
    fallback('이 브라우저는 3D를 지원하지 않아 목록으로 보여드려요.');
    return;
  }
  root.classList.add('is-gallery');
  root.classList.remove('is-list');
  setToggle('gallery');
  window.scrollTo(0, 0);
  await ensureGallery(topic);
}

function showList(cat) {
  root.classList.remove('is-gallery', 'gv-focused');
  root.classList.add('is-list');
  setToggle('list');
  if (map.open) map.close();
  if (gallery) { gallery.closeFocus(); gallery.pause(); }
  if (cat) {
    const tab = document.querySelector(`#tabs .tab[data-cat="${CSS.escape(cat)}"]`);
    if (tab) {
      const search = $('searchBox');
      search.value = '';
      tab.click();
    }
  }
  window.scrollTo(0, 0);
}

function parseHash() {
  const h = decodeURIComponent(location.hash.replace(/^#/, ''));
  const [view, arg] = h.split('/');
  if (view === 'list') return { view: 'list', arg };
  if (view === 'gallery') return { view: 'gallery', arg };
  return { view: null };
}

function route() {
  const r = parseHash();
  if (r.view === 'list') showList(r.arg);
  else if (r.view === 'gallery') showGallery(r.arg);
  else if (root.classList.contains('is-gallery')) showGallery();
  else showList();
}

/* ---------- LIST: 카테고리별로 묶어 한 줄에 한 주제씩 ----------
   카드 요소는 index.html 그대로 두고 자리만 옮긴다.
   검색·탭으로 숨기는 일은 index.html의 원래 스크립트가 하고, 여기서는 묶음만 다시 짠다.
   - 전체: 대표 카테고리(첫 번째)로 묶는다 (전시장 구역과 같다)
   - 탭 하나: 그 카테고리가 붙은 주제를 모두 한 묶음으로 */
const listGrid = document.querySelector('#listView .grid');
const searchBox = $('searchBox');
const spare = document.createElement('div');   // 지금 묶음에 들지 않는 카드 보관
spare.hidden = true;
let listCat = 'all';

function layoutList() {
  const groups = listCat === 'all'
    ? categories.map((c) => [c, cards.filter((_, i) => items[i].primary === c)])
    : [[listCat, cards.filter((_, i) => items[i].cats.includes(listCat))]];
  if (listCat === 'all') {   // 대표 카테고리가 탭에 없는 주제가 있으면 끝에 따로
    const rest = cards.filter((_, i) => !categories.includes(items[i].primary));
    if (rest.length) groups.push(['기타', rest]);
  }
  const placed = new Set();
  const frag = document.createDocumentFragment();
  groups.forEach(([cat, list]) => {
    const shown = list.filter((c) => c.style.display !== 'none');
    const sec = document.createElement('section');
    sec.className = 'lv-sec';
    sec.hidden = !shown.length;
    const idx = categories.indexOf(cat);
    const first = shown[0] ? items[cards.indexOf(shown[0])].num : '';
    sec.innerHTML = `
      <header class="lv-head">
        <span class="lv-idx">${idx >= 0 ? `SECTION ${String(idx + 1).padStart(2, '0')} / ${String(categories.length).padStart(2, '0')}` : 'SECTION'}</span>
        <h2>${cat}</h2>
        <span class="lv-count">${shown.length} ${shown.length === 1 ? 'TOPIC' : 'TOPICS'}</span>
        ${first ? `<a class="lv-walk" href="#gallery/${first}">전시장에서 보기 →</a>` : ''}
      </header>
      <div class="lv-rows"></div>`;
    const rows = sec.querySelector('.lv-rows');
    list.forEach((c) => { rows.appendChild(c); placed.add(c); });
    frag.appendChild(sec);
  });
  cards.forEach((c) => { if (!placed.has(c)) spare.appendChild(c); });
  frag.appendChild(spare);
  listGrid.replaceChildren(frag);
}

// 원래 필터 스크립트(먼저 등록됨)가 카드를 숨긴 다음에 묶음을 다시 짠다
document.querySelectorAll('#tabs .tab').forEach((t) => t.addEventListener('click', () => {
  listCat = t.getAttribute('data-cat');
  layoutList();
}));
searchBox.addEventListener('input', layoutList);
function filterSaved() { searchBox.dispatchEvent(new Event('input')); }
$('onlySaved').addEventListener('change', filterSaved);
window.addEventListener('pageshow', filterSaved);
window.addEventListener('storage', filterSaved);
listGrid.classList.add('lv');
layoutList();

/* ---------- 이벤트 ---------- */
document.querySelectorAll('.view-toggle button').forEach((b) => {
  b.addEventListener('click', () => {
    const view = b.getAttribute('data-view');
    store.set('sd-view', view);
    if (view === 'gallery') store.set('sd-slow', '0');
    location.hash = view;
  });
});

$('gvEnter').addEventListener('click', () => {
  if (curCat) location.hash = `list/${curCat}`;
});
$('gvPrev').addEventListener('click', () => gallery && gallery.step(-1));
$('gvSound').addEventListener('click', (e) => {
  if (!gallery || !gallery.setSound) return;
  const on = gallery.setSound(!gallery.sound);   // 소리는 이 클릭(사용자 동작) 안에서 켜야 브라우저가 허락한다
  const btn = e.currentTarget;
  btn.setAttribute('aria-pressed', String(on));
});
$('gvNext').addEventListener('click', () => gallery && gallery.step(1));
$('gvPPrev').addEventListener('click', () => gallery && gallery.step(-1));
$('gvPNext').addEventListener('click', () => gallery && gallery.step(1));
$('gvPClose').addEventListener('click', () => gallery && gallery.closeFocus());
$('gvPRead').addEventListener('click', (e) => {
  // 뒤로 오면 이 작품 앞에서 다시 시작하도록 주소에 남겨 둔다
  history.replaceState(null, '', `#gallery/${e.currentTarget.dataset.num}`);
});

// 한 번 걸어 보면 조작 안내는 흐리게
['pointerdown', 'wheel'].forEach((ev) => $('gvCanvas').addEventListener(ev, () => root.classList.add('gv-walked'), { once: true, passive: true }));
['gvPrev', 'gvNext'].forEach((id) => $(id).addEventListener('click', () => root.classList.add('gv-walked'), { once: true }));

window.addEventListener('hashchange', route);
route();
