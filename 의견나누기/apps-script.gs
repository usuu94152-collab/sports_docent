/**
 * 스포츠 도슨트 — 학생 의견 수집용 Google Apps Script
 *
 * 사용법은 같은 폴더의 "README-설정방법.md" 파일을 참고하세요.
 * 이 코드는 구글 시트에 붙어 있는 Apps Script 편집기에 그대로 붙여넣습니다.
 */

var SHEET_NAME = '의견';
var HEADERS = ['제출시각', '학번', '이름', '주제', '의견', '소감 및 자기평가서', '요청ID'];
var TOPICS = [
  '01 감독들은 왜 다른 옷을 입을까?',
  '02 기후변화와 스포츠의 위기',
  '03 오사카의 상징과 마라토너',
  '04 장비가 기록을 바꾼다 (기술도핑)',
  '05 축구와 인종차별',
  '06 운동과 음악의 과학',
  '07 프로야구 이전의 야구',
  '08 스포츠 음료의 시작 (게토레이)',
  '09 스포츠 기술의 혁신 (포스베리 플롭)',
  '10 e스포츠와 페이커 이상혁',
  '11 줄어드는 남녀 기록 격차',
  '12 체육 선생님이 되는 길',
  '13 스포츠에 깃든 전통의 혼 (하카)',
  '14 일본의 학교 스포츠클럽 (부카츠)',
  '15 유니폼, 하나되고 싶은 마음',
  '16 야구의 징크스 — 파울라인',
  '17 룰루레몬 창업자의 비하인드',
  '18 메이저리그 맞춤형 배트 제작',
  '19 스타디움과 파크의 차이',
  '20 팬심을 가장한 폭력',
  '21 도핑을 허용하는 대회 (인핸스드 게임)',
  '22 응원석의 그림자, 훌리건',
  '23 살 빼는 주사의 시대, 운동은 필요 없을까',
  '24 그림 속 스포츠, 옛사람들은 어떻게 겨뤘을까',
  '25 올림픽 종목은 누가 정하나',
  '26 e스포츠는 스포츠일까, 놀이·게임·스포츠를 나누는 기준',
  '27 VAR과 로봇 심판, 판정은 공정해졌을까',
  '28 야구장은 왜 노래방이 될까, 한국과 일본의 응원 문화',
  '29 같은 우승, 다른 상금, 남녀 상금 차이는 공정할까',
  '30 머니볼, 숫자로 이긴 가난한 구단',
  '31 결과가 정해진 경기, 승부조작과 불법 스포츠 도박',
  '32 경기장 속 직업 지도',
  '33 다친 선수를 다시 뛰게 하는 사람들, 스포츠 의학과 재활',
  '34 선수만 뛰는 게 아니다, 스포츠 마케팅과 구단 프런트',
  '35 숫자로 경기를 읽는 사람들, 데이터 분석가와 전력분석관',
  '36 프로게이머 말고도 많다, e스포츠 경기장의 직업 지도',
  '37 잘하던 선수는 왜 결정적 순간에 흔들릴까, 압박감과 루틴',
  '38 머릿속에서 먼저 뛴다, 몰입과 이미지 트레이닝',
  '39 메달보다 마음이 먼저, 시몬 바일스가 멈춘 이유',
  '40 선수의 마음을 코치하는 사람, 스포츠 심리상담사'
];

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonOut({ result: 'error', message: '전달된 데이터가 없습니다.' });
    }

    var body = JSON.parse(e.postData.contents);

    var 학번 = String(body['학번'] || '').trim();
    var 이름 = String(body['이름'] || '').trim();
    var 수업소감 = String(body['수업소감'] || '').trim();
    var 항목 = body['항목'];
    var 요청ID = String(body['요청ID'] || '').trim();

    if (!/^\d{5}$/.test(학번)) {
      return jsonOut({ result: 'error', message: '학번은 숫자 5자리로 입력해 주세요.' });
    }
    if (!이름 || 이름.length > 20) {
      return jsonOut({ result: 'error', message: '필수 항목이 비어 있습니다.' });
    }
    if (!/^[a-f0-9]{32}$/.test(요청ID)) {
      return jsonOut({ result: 'error', message: '제출 요청 정보가 올바르지 않습니다.' });
    }
    var 평가전용 = body['유형'] === '자기평가';
    if (!Array.isArray(항목) || (평가전용 ? 항목.length !== 0 : 항목.length === 0)) {
      return jsonOut({ result: 'error', message: '주제별 의견이 없습니다.' });
    }
    if (항목.length > TOPICS.length) {
      return jsonOut({ result: 'error', message: '주제가 너무 많습니다.' });
    }
    if (평가전용 && !수업소감) {
      return jsonOut({ result: 'error', message: '소감 및 자기평가서를 입력해 주세요.' });
    }
    if (수업소감.length > 5000) {
      return jsonOut({ result: 'error', message: '입력이 너무 깁니다.' });
    }

    // 주제 1개당 1행. 학번/이름/수업소감은 각 행에 함께 기록합니다.
    var now = new Date();
    var rows = [];
    if (평가전용) {
      rows.push([now, 학번, safeCellText(이름), '학기말 자기평가', '', safeCellText(수업소감), 요청ID]);
    }
    var seen = {};

    for (var i = 0; i < 항목.length; i++) {
      var 주제 = String(항목[i]['주제'] || '').trim();
      var 의견 = String(항목[i]['의견'] || '').trim();

      if (!주제 || !의견) {
        return jsonOut({ result: 'error', message: '비어 있는 주제 또는 의견이 있습니다.' });
      }
      if (TOPICS.indexOf(주제) === -1) {
        return jsonOut({ result: 'error', message: '선택할 수 없는 주제입니다.' });
      }
      if (seen[주제]) {
        return jsonOut({ result: 'error', message: '같은 주제를 두 번 선택할 수 없습니다.' });
      }
      seen[주제] = true;
      if (의견.length > 5000) {
        return jsonOut({ result: 'error', message: '입력이 너무 깁니다.' });
      }
      rows.push([now, 학번, safeCellText(이름), 주제, safeCellText(의견), safeCellText(수업소감), 요청ID]);
    }

    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var sheet = getSheet();
      if (hasSubmissionId(sheet, 요청ID)) {
        return jsonOut({ result: 'success', saved: 0, duplicate: true });
      }
      sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, HEADERS.length).setValues(rows);
    } finally {
      lock.releaseLock();
    }

    return jsonOut({ result: 'success', saved: rows.length });
  } catch (err) {
    console.error(err && err.stack ? err.stack : err);
    return jsonOut({ result: 'error', message: '저장 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.' });
  }
}

function doGet() {
  return jsonOut({ result: 'ok', message: 'sports_docent opinion endpoint' });
}

function getSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  } else {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  }
  sheet.hideColumns(HEADERS.length);
  return sheet;
}

function hasSubmissionId(sheet, submissionId) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;
  var ids = sheet.getRange(2, HEADERS.length, lastRow - 1, 1).getDisplayValues();
  return ids.some(function (row) {
    return row[0] === submissionId;
  });
}

function safeCellText(value) {
  return /^[=+\-@]/.test(value) ? "'" + value : value;
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
