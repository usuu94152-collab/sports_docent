# 라커룸 픽셀 시안 (샘플)

메인 화면을 "경기장 라커룸"으로 바꾸는 아이디어의 샘플입니다. 라커 3칸(09 포스베리, 10 페이커, 13 HAKA)만 넣었습니다.

- `index.html` — 라커를 누르면 문이 열리고 아이템 카드("ITEM GET!")가 뜨며, "읽으러 가기"로 주제 페이지에 연결됩니다. 연 라커 수는 브라우저에 저장됩니다(도감).
- `closed.png`, `open.png` — 480×270 픽셀 아트 원본 두 장(닫힘/열림). 화면에서는 `image-rendering: pixelated`로 확대합니다.
- `source/` — 그림을 만든 장면 설계(`gen_brief.py`)와 페이지(`main.js`).
  [pixelcore](https://github.com/xikhar/pixelcore) 스킬(MIT)의 엔진으로 렌더링했습니다.

## 다시 렌더링하기

pixelcore의 `new-project.mjs --kind still --size 480x270`로 프로젝트를 만든 뒤, `main.js`를 이 폴더의 것으로 바꾸고 다음을 실행합니다.

```
python3 gen_brief.py
node <pixelcore>/scripts/refkit.mjs plan --brief brief.json --out plan.json
node <pixelcore>/scripts/shot.mjs index.html --extra 'forms=1&state=closed' --out out/closed.png --view final
node <pixelcore>/scripts/shot.mjs index.html --extra 'forms=1' --out out/open.png --view final
```

GPU가 없는 환경(소프트웨어 WebGL)에서는 간접광 계산이 끝나지 않아 `q=low&nopasses=gi,bloom,shafts`를 더해 렌더링했습니다.
그래서 이 샘플 그림에는 간접광·번짐(bloom) 효과가 빠져 있습니다.
