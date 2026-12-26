// 신년운세(세운) 사실 + 하루 3개 시간대 배치 회귀 테스트 — 2026-12-26 신설.
//
// 왜: 신년운세는 통째로 시기형 소재라 CLAUDE.md에 세 번 적힌 구멍("표는 코드에 박아뒀는데
// 시간은 AI가 채우게 놔둠") 위에 정확히 올라앉는다. 그래서 연도·간지·입춘을 전부 계산해서
// 넘기고, 그 값이 바뀌면 여기서 깨지게 고정한다.

const test = require("node:test");
const assert = require("node:assert/strict");

const Y = require("../server/lib/sajuYearFacts");
const { checkSajuClaims } = require("../server/lib/sajuClaimChecker");
const { TOPICS, NEW_YEAR_TOPIC_IDS } = require("../server/skills/taebaekSajuDraftWriter");
const Bands = require("../tools/lib/dailyBands");

test("입춘 시각은 외부 만세력(manseryeok, 한국천문연구원 자료 기반)과 분 단위로 일치한다", () => {
  const m = require("manseryeok");
  for (const year of [2025, 2026, 2027, 2028, 2030]) {
    const ours = Y.getIpchun(year);
    const theirs = m.getSolarTermsOfYear(year).find((t) => t.name === "입춘");
    // manseryeok은 UTC ISO로 준다 → KST(+9)로 옮겨서 비교
    const kst = new Date(new Date(theirs.date).getTime() + 9 * 3600 * 1000);
    assert.equal(ours.month, kst.getUTCMonth() + 1, `${year} 입춘 월`);
    assert.equal(ours.day, kst.getUTCDate(), `${year} 입춘 일`);
    assert.equal(ours.hour, kst.getUTCHours(), `${year} 입춘 시`);
    assert.equal(ours.minute, kst.getUTCMinutes(), `${year} 입춘 분`);
  }
  // 2027년 값은 글에 직접 쓰이므로 숫자로 못 박는다
  assert.equal(Y.getIpchun(2027).label, "2027년 2월 4일 10시 46분(한국시간)");
});

test("세운 간지: 2027=정미, 2026=병오 (1984 갑자 기준)", () => {
  assert.equal(Y.getYearPillar(2027).ganji, "정미");
  assert.equal(Y.getYearPillar(2027).animal, "양");
  assert.equal(Y.getYearPillar(2027).stemElement, "화");
  assert.equal(Y.getYearPillar(2027).branchElement, "토");
  assert.equal(Y.getYearPillar(2026).ganji, "병오");
  assert.equal(Y.getYearPillar(1984).ganji, "갑자");
  assert.equal(Y.getYearPillar(2044).ganji, "갑자"); // 60년 주기
});

test("입춘 경계에서 년주가 실제로 갈린다(엔진 집행)", () => {
  const Prover = require("../server/lib/sajuFactProver");
  const p = Prover.proveIpchunBoundary(Y.getIpchun(2027), "병오", "정미");
  assert.match(p.before, /년주 병오$/);
  assert.match(p.after, /년주 정미$/);
  // 전해/올해를 바꿔 넣으면 반드시 막혀야 한다
  assert.throws(() => Prover.proveIpchunBoundary(Y.getIpchun(2027), "정미", "병오"));
});

test("정미년 띠별 관계표 (relations.js 정통 표 조회)", () => {
  const rel = Object.fromEntries(Y.getZodiacYearRelations(2027).map((z) => [z.animal, z.relations.map((r) => r.kind)]));
  assert.deepEqual(rel["소"].sort(), ["충", "형"].sort()); // 축미충 / 축술미 삼형
  assert.ok(rel["말"].includes("육합")); // 오미합
  assert.ok(rel["개"].includes("파")); // 술미파
  assert.ok(rel["쥐"].includes("원진")); // 자미 원진
  assert.ok(rel["쥐"].includes("해")); // 자미해
  assert.ok(rel["토끼"].includes("삼합")); // 해묘미
  assert.ok(rel["양"].includes("같은 글자"));
  assert.deepEqual(rel["호랑이"], []); // 인은 미와 아무 관계 없음
});

test("배우자궁(일지) 충·합과 성립 일주 5개", () => {
  const sp = Y.getSpousePalaceFacts(2027);
  assert.equal(sp.chung.branch, "축");
  assert.deepEqual(sp.chung.ilju.sort(), ["을축", "정축", "기축", "신축", "계축"].sort());
  assert.equal(sp.hap.branch, "오");
  assert.deepEqual(sp.hap.ilju.sort(), ["갑오", "병오", "무오", "경오", "임오"].sort());
  // 음지지는 음간과만, 양지지는 양간과만 짝이 된다 → 언제나 5개
  for (const b of ["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"]) {
    assert.equal(Y.iljuWithBranch(b).length, 5, `${b} 일주 개수`);
  }
});

test("2027년 삼재: 해묘미는 날삼재 마지막 해, 인오술은 내년부터", () => {
  const all = Object.fromEntries(Y.getSamjaeOverview(2027).map((g) => [g.groupName, g]));
  const hmm = all["해묘미(목국)"];
  assert.equal(hmm.status, "current");
  assert.equal(hmm.startYear, 2025);
  assert.equal(hmm.endYear, 2027);
  assert.equal(hmm.nthYear, 3);
  assert.equal(hmm.nthLabel, "날삼재(마지막 해)");
  const ios = all["인오술(화국)"];
  assert.equal(ios.status, "future");
  assert.equal(ios.startYear, 2028);
  assert.equal(ios.startsNextYear, true);
  assert.equal(ios.prevEndYear, 2018);
  // 나머지 둘은 아직 멀다
  assert.equal(all["사유축(금국)"].startYear, 2031);
  assert.equal(all["신자진(수국)"].startYear, 2034);
});

test("일간별 정미년 세운 십성 (표 조회로만 도출)", () => {
  const r = Object.fromEntries(Y.getIlganYearRelations(2027).map((x) => [x.stem, x.sipseong]));
  assert.equal(r["갑"], "식상"); // 목 일간에게 화는 식상
  assert.equal(r["병"], "비겁");
  assert.equal(r["무"], "인성");
  assert.equal(r["경"], "관성");
  assert.equal(r["임"], "재성");
  // 천간합·충
  const byStem = Object.fromEntries(Y.getIlganYearRelations(2027).map((x) => [x.stem, x]));
  assert.match(byStem["임"].stemHap, /정임합/);
  assert.match(byStem["계"].stemChung, /정계충/);
});

test("검사기: 맞는 신년 문장은 하나도 잡지 않는다(거짓 양성 0)", () => {
  const ok = [
    "2027년은 정미년입니다.",
    "2027년 정미년은 입춘인 2월 4일부터 시작합니다.",
    "입춘은 2027년 2월 4일 10시 46분입니다.",
    "명리에서 해가 바뀌는 건 1월 1일이 아니라 입춘이다. 2027년 입춘은 2월 4일이다.",
    "2027년 1월 1일부터 2월 4일 오전까지는 명리로는 아직 병오년입니다.",
    "글을 쓰는 시점: 2027-01-10 = 병오년 · 신축월 · 기축일",
    "소띠(1997·1985·1973)\n정미년과 축미충입니다.",
    "말띠와 양띠는 오미합입니다.",
    "호랑이·말·개띠는 내년부터 삼재입니다. 2028년에 시작해 2030년에 끝납니다.",
    "돼지·토끼·양띠는 2025년에 시작한 삼재가 2027년에 끝납니다.",
    "2027년 세운은 정미년입니다.",
    "돼지띠 글자인 해(亥)가 들어 있어야 성립해.",
  ];
  for (const t of ok) {
    assert.deepEqual(checkSajuClaims(t, { dateKey: "2027-01-10" }), [], `오탐: ${t}`);
  }
});

test("검사기: 틀린 신년 문장은 전부 잡는다", () => {
  const bad = [
    ["2027년은 무신년입니다.", /간지년/],
    ["병오년(2027)에 태어난 사람", /간지년/],
    ["2027년 입춘은 2월 1일입니다.", /입춘/],
    ["2027년 입춘은 2월 4일 9시 30분입니다.", /입춘/],
    ["호랑이띠는 정미년과 축미충입니다.", /띠-관계/],
    ["돼지·토끼·양띠는 내년부터 삼재입니다.", /삼재/],
    ["뱀·닭·소띠는 내년부터 삼재입니다.", /삼재/],
    ["대운은 34세부터 바뀝니다.", /영역을 단정/],
  ];
  for (const [t, re] of bad) {
    const r = checkSajuClaims(t, { dateKey: "2027-01-10" });
    assert.ok(r.length, `못 잡음: ${t}`);
    assert.ok(r.some((x) => re.test(x)), `유형 불일치(${t}): ${r.join(" | ")}`);
  }
});

test("신년 소재는 모든 연도·모든 랜덤 분기에서 증명을 통과하고 검사기에 걸리지 않는다", () => {
  const ids = NEW_YEAR_TOPIC_IDS;
  assert.equal(ids.length, 5);
  for (let year = 2025; year <= 2032; year++) {
    for (const mmdd of ["01-10", "06-15", "12-20"]) {
      const dateKey = `${year}-${mmdd}`;
      for (const id of ids) {
        const topic = TOPICS.find((t) => t.id === id);
        assert.ok(topic, `소재 없음: ${id}`);
        for (let i = 0; i < 3; i++) {
          const block = topic.build(dateKey); // 증명 실패하면 여기서 throw
          assert.match(block, /엔진 확인/, `${id} ${dateKey}: 증명 줄이 없다`);
          assert.deepEqual(checkSajuClaims(block, { dateKey }), [], `${id} ${dateKey} 오탐`);
        }
      }
    }
  }
});

test("신년 소재 중 띠 기반 둘은 공식 풀에 들어 있다(아니면 글의 80%에서 안 나온다)", () => {
  const { HIT_FORMULA_TOPIC_IDS } = require("../server/skills/taebaekSajuDraftWriter");
  assert.ok(HIT_FORMULA_TOPIC_IDS.includes("sinnyeon-ddi"));
  assert.ok(HIT_FORMULA_TOPIC_IDS.includes("sinnyeon-samjae"));
  // 배우자궁은 일주 지목이라 공식 규칙 1번의 "예외2"(띠 대신 일주 5개를 부른다)로 들어 있다.
  // 사용자가 연리지에 이혼수 소재를 명시 요청했으므로 공식 80% 안에 있어야 한다.
  assert.ok(HIT_FORMULA_TOPIC_IDS.includes("sinnyeon-baeujagung"));
  // 띠·일주 어느 쪽도 지목하지 않는 소재는 공식이 성립하지 않으므로 들어가면 안 된다
  assert.ok(!HIT_FORMULA_TOPIC_IDS.includes("sinnyeon-ganji"));
  assert.ok(!HIT_FORMULA_TOPIC_IDS.includes("sinnyeon-ilgan"));
});

test("공식 규칙에 일주 지목 예외가 들어 있다(없으면 일주 소재에 띠·연도를 억지로 붙인다)", () => {
  const src = require("fs").readFileSync("server/skills/taebaekSajuDraftWriter.js", "utf8");
  assert.match(src, /예외2:/, "HIT_FORMULA_RULE에 일주 지목 예외가 없다");
  assert.match(src, /성립 일주/, "일주를 그대로 부르라는 지시가 없다");
});

test("연리지 실타래 소재 풀에 배우자궁(이혼수) 소재가 들어 있다", () => {
  const { VIRAL_PROFILES } = require("../server/config/viralProfiles");
  const ids = VIRAL_PROFILES["연리지 실타래"].topicIds;
  assert.ok(ids.includes("sinnyeon-baeujagung"), "사용자 지시(연애운·이혼수)의 핵심 소재다");
  for (const id of ids) assert.ok(TOPICS.some((t) => t.id === id), `없는 소재 id: ${id}`);
});

// ── 하루 3개 · 오전/오후/저녁 배치 ──────────────────────────────────────────
test("빈 날에 3개를 뽑으면 오전·오후·저녁 하나씩, 간격은 항상 2시간 이상", () => {
  assert.equal(Bands.DAILY_TOTAL, 3);
  for (let i = 0; i < 300; i++) {
    const mins = Bands.planBandMinutes([], 3);
    assert.ok(mins, "조합을 못 찾았다");
    assert.equal(mins.length, 3);
    const bands = mins.map(Bands.bandIndexOf).sort();
    assert.deepEqual(bands, [0, 1, 2], `구간이 겹쳤다: ${mins}`);
    const s = mins.slice().sort((a, b) => a - b);
    assert.ok(s[1] - s[0] >= Bands.MIN_GAP, `간격 위반: ${s}`);
    assert.ok(s[2] - s[1] >= Bands.MIN_GAP, `간격 위반: ${s}`);
    assert.ok(s[0] >= 7 * 60, `너무 이르다: ${s[0]}`);
    assert.ok(s[2] <= 22 * 60, `22시를 넘었다: ${s[2]}`);
  }
});

test("기존 글이 있는 날은 그 구간을 비껴가고, 기존 글과도 2시간 이상 벌린다", () => {
  const cases = [[19 * 60 + 30], [17 * 60], [8 * 60], [13 * 60, 20 * 60]];
  for (const fixed of cases) {
    for (let i = 0; i < 100; i++) {
      const need = 3 - fixed.length;
      const mins = Bands.planBandMinutes(fixed, need);
      assert.ok(mins, `조합 실패: 기존 ${fixed} / 필요 ${need}`);
      const all = [...fixed, ...mins].sort((a, b) => a - b);
      for (let k = 1; k < all.length; k++) {
        assert.ok(all[k] - all[k - 1] >= Bands.MIN_GAP, `간격 위반: ${all}`);
      }
      assert.ok(Math.max(...all) <= 22 * 60);
    }
  }
});

test("하루 3개를 넘겨 달라고 하면 null을 돌려준다(조용히 밀어넣지 않는다)", () => {
  assert.equal(Bands.planBandMinutes([], 4), null);
  assert.equal(Bands.planBandMinutes([8 * 60, 14 * 60, 20 * 60], 1), null);
});
