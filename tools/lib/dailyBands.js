// 하루 3개 · 오전/오후/저녁 시간대 배치 — 2026-12-26 사용자 지시.
//
// 바뀐 규칙: "하루에 총 3개씩 글쓰는걸로 변경해. 오전, 오후, 저녁 시간대.. 랜덤한 시대에 예약해."
// 그 전까지는 "07~09시 시작 + 글마다 2~3시간 간격"이었다(하루 5개 기준). 하루 3개가 되면서
// 그 규칙으로는 저녁을 덮을 수 없다(07~09시 시작 + 최대 3시간 간격 2번 = 늦어도 15시 종료).
// 그래서 **구간(band)을 먼저 정하고 그 안에서 무작위로 뽑는** 방식으로 바꿨다.
//
// 바뀌지 않은 것: **글과 글 사이 최소 2시간**은 그대로 최우선 규칙이다(CLAUDE.md). 구간
// 경계를 최소 간격보다 넓게 잡아뒀지만(10:00→12:30 = 150분, 16:00→18:30 = 150분) 그걸 믿지
// 않고 뽑은 뒤 실제 간격을 전부 다시 검사한다 - 기존 글(댓글유도 앵커 등)이 구간 밖에 박혀
// 있을 수 있기 때문이다.
//
// ★ 이 파일이 유일한 출처다. fill-schedule.js와 fill-comment-anchor.js, rebalance-daily-times.js가
//   전부 여기서 읽는다. 예전에 generateDailySlots를 두 파일에 복사해두고 한쪽만 고쳐서
//   어긋났던 적이 있어서(CLAUDE.md), 시간 규칙은 더 이상 복사하지 않는다.

const BANDS = [
  { key: "오전", lo: 7 * 60, hi: 10 * 60 },        // 07:00~10:00
  { key: "오후", lo: 12 * 60 + 30, hi: 16 * 60 },  // 12:30~16:00
  { key: "저녁", lo: 18 * 60 + 30, hi: 21 * 60 + 30 }, // 18:30~21:30
];

// 분 - 초 단위 반올림 여유 2분 포함. 기존 글 시각에 초가 붙어 있으면(예: 17:09:40) 분 단위
// 반올림 때문에 실제 간격이 119.x분이 되는 경우가 실측으로 나왔다.
const MIN_GAP = 122;
const DAILY_TOTAL = 3; // 하루 총 글 수(댓글유도 글 포함)

/** 하루 중 몇 분째인지를 받아서 그 시각이 속한(또는 가장 가까운) 구간의 인덱스. */
function bandIndexOf(minute) {
  for (let i = 0; i < BANDS.length; i++) {
    if (minute >= BANDS[i].lo && minute <= BANDS[i].hi) return i;
  }
  // 구간 밖(예: 06:30, 11:00, 23:00)이면 가장 가까운 구간에 속한 것으로 본다.
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < BANDS.length; i++) {
    const d = minute < BANDS[i].lo ? BANDS[i].lo - minute : minute > BANDS[i].hi ? minute - BANDS[i].hi : 0;
    if (d < bestDist) { bestDist = d; best = i; }
  }
  return best;
}

function gapsOk(mins) {
  const s = mins.slice().sort((a, b) => a - b);
  for (let i = 1; i < s.length; i++) if (s[i] - s[i - 1] < MIN_GAP) return false;
  return true;
}

function shuffle(arr) {
  const c = [...arr];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

/**
 * 그 날 이미 있는 글 시각(분, KST)을 고정점으로 두고, 비어 있는 구간에 새 글 시각을 뽑는다.
 *
 * @param {number[]} fixedMins 그 날 이미 있는 글의 시각(하루 중 분). 절대 건드리지 않는다.
 * @param {number} need        새로 넣을 글 수
 * @returns {number[]|null}    새 글 시각(분) 배열. 조건을 만족하는 조합을 못 찾으면 null.
 */
function planBandMinutes(fixedMins, need) {
  if (need <= 0) return [];
  const fixed = (fixedMins || []).map((m) => Math.round(m));
  const taken = new Set(fixed.map(bandIndexOf));
  const free = BANDS.map((_, i) => i).filter((i) => !taken.has(i));
  if (free.length < need) return null; // 하루 3개를 넘겨 달라고 하면 이 방식으로는 못 넣는다

  for (let attempt = 0; attempt < 4000; attempt++) {
    // 비어 있는 구간 중 need개를 무작위로 고른다(매일 다른 조합이 나오게).
    const chosen = shuffle(free).slice(0, need).sort((a, b) => a - b);
    const picked = chosen.map((i) => {
      const b = BANDS[i];
      return b.lo + Math.random() * (b.hi - b.lo);
    });
    const all = [...fixed, ...picked].map((m) => Math.round(m));
    if (!gapsOk(all)) continue;
    if (Math.max(...all) > 22 * 60) continue; // 22시 마지노선은 유지
    return picked.map((m) => Math.round(m));
  }
  return null;
}

module.exports = { BANDS, MIN_GAP, DAILY_TOTAL, bandIndexOf, planBandMinutes, gapsOk };
