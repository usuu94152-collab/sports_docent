/* 주제 페이지 공통 스크립트
   - 카드뉴스 슬라이드의 좌우 이동 버튼
   - 크게 보기(라이트박스): 본문 사진 묶음과 카드뉴스 묶음을 따로 넘겨 본다 */
(function () {
  /* ---- 좌우 이동 버튼 ---- */
  var slides = document.querySelector('.slides');
  if (slides) {
    var wrap = document.createElement('div');
    wrap.className = 'slides-wrap';
    slides.parentNode.insertBefore(wrap, slides);
    wrap.appendChild(slides);

    var prevBtn = document.createElement('button');
    prevBtn.className = 'slide-nav prev';
    prevBtn.setAttribute('aria-label', '이전 이미지');
    prevBtn.innerHTML = '‹';
    var nextBtn = document.createElement('button');
    nextBtn.className = 'slide-nav next';
    nextBtn.setAttribute('aria-label', '다음 이미지');
    nextBtn.innerHTML = '›';
    wrap.appendChild(prevBtn);
    wrap.appendChild(nextBtn);

    var step = function (dir) {
      var fig = slides.querySelector('figure');
      var amount = fig ? fig.clientWidth + 12 : slides.clientWidth;
      slides.scrollBy({ left: dir * amount, behavior: 'smooth' });
    };
    var refresh = function () {
      prevBtn.classList.toggle('is-off', slides.scrollLeft <= 2);
      nextBtn.classList.toggle('is-off',
        slides.scrollLeft + slides.clientWidth >= slides.scrollWidth - 2);
    };
    prevBtn.addEventListener('click', function () { step(-1); });
    nextBtn.addEventListener('click', function () { step(1); });
    slides.addEventListener('scroll', refresh);
    window.addEventListener('resize', refresh);
    /* 접혀 있던 카드뉴스를 펼치면 버튼 상태를 다시 잰다 */
    var fold = slides.closest('details');
    if (fold) fold.addEventListener('toggle', refresh);
    refresh();
  }

  /* ---- 크게 보기 ---- */
  var all = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };
  var groups = [
    all('.article .cover img, .article figure.photo img, .article .photo-grid img'),
    all('.slides figure img')
  ].filter(function (g) { return g.length; });
  if (!groups.length) return;

  var box = document.createElement('div');
  box.className = 'lightbox';
  box.innerHTML =
    '<button class="close" aria-label="닫기">&times;</button>' +
    '<button class="nav prev" aria-label="이전">&#8249;</button>' +
    '<img alt="확대 이미지">' +
    '<button class="nav next" aria-label="다음">&#8250;</button>' +
    '<div class="counter"></div>';
  document.body.appendChild(box);

  var imgEl = box.querySelector('img');
  var counter = box.querySelector('.counter');
  var list = [], cur = 0;

  function show(i) {
    cur = (i + list.length) % list.length;
    imgEl.src = list[cur].currentSrc || list[cur].src;
    imgEl.alt = list[cur].alt || '확대 이미지';
    counter.textContent = (cur + 1) + ' / ' + list.length;
    box.querySelector('.prev').hidden = box.querySelector('.next').hidden = list.length < 2;
  }
  function open(g, i) { list = g; show(i); box.classList.add('open'); }
  function close() { box.classList.remove('open'); }

  groups.forEach(function (g) {
    g.forEach(function (img, i) {
      var hit = img.closest('.slides figure') || img;
      hit.style.cursor = 'zoom-in';
      hit.addEventListener('click', function () { open(g, i); });
    });
  });
  box.querySelector('.close').addEventListener('click', close);
  box.querySelector('.prev').addEventListener('click', function (e) { e.stopPropagation(); show(cur - 1); });
  box.querySelector('.next').addEventListener('click', function (e) { e.stopPropagation(); show(cur + 1); });
  box.addEventListener('click', function (e) { if (e.target === box) close(); });
  document.addEventListener('keydown', function (e) {
    if (!box.classList.contains('open')) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') show(cur - 1);
    else if (e.key === 'ArrowRight') show(cur + 1);
  });
})();
