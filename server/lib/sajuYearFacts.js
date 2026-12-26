// 신년운세(세운) 전용 "검증된 사실" 계산기 — 2026-12-26 신설.
//
// 왜 따로 만드나: CLAUDE.md에 세 번 적힌 교훈이 "표는 코드에 박아뒀는데 **시간(연도·시기)은
// AI가 채우게 놔두면** 반드시 지어낸다"다(삼재 시기 사고 / 만세력 한자 색인 사고 / 댓글유도
// 경로 사실 0건). 신년운세는 통째로 시기형 소재라 그 구멍 위에 정확히 올라앉는다.
// 그래서 "2027년이 무슨 해인가"를 AI에게 묻지 않고 여기서 전부 계산해서 사실로 넘긴다.
//
// 특히 **절기 날짜**: CLAUDE.md는 "절기 이름·절기 전환 날짜는 사실 블록에 없으므로 금지한다.
// 필요해지면 **검사부터 만들고** 절기 날짜를 사실로 넘겨라"라고 못 박아뒀다. 신년운세는
// 입춘(= 명리에서 해가 바뀌는 시점)을 빼고 쓸 수가 없으므로, 이 모듈이 입춘 시각을 계산하고
// sajuClaimChecker가 글에 적힌 입춘 날짜를 이 값과 대조한다.
//
// 결정론: Math.random()도 현재시각도 쓰지 않는다. 같은 연도면 항상 같은 사실이 나온다.

const { Solar } = require("lunar-javascript");
const CONFIG = require("./saju/config");
const R = require("./saju/relations");
const F = require("./sajuFacts");

const { BRANCHES_KO, ANIMALS, STEMS_KO, STEM_ELEMENT } = F;
const BRANCH_ELEMENT = ["수", "토", "목", "목", "토", "화", "화", "토", "금", "금", "토", "수"];
// 양지지: 자·인·진·오·신·술 / 음지지: 축·묘·사·미·유·해
const BRANCH_YINYANG = ["양", "음", "양", "음", "양", "음", "양", "음", "양", "음", "양", "음"];
const STEM_YINYANG = ["양", "음", "양", "음", "양", "음", "양", "음", "양", "음"];

// ── 입춘(立春) ───────────────────────────────────────────────────────────────
// lunar-javascript의 절기는 중국 표준시(UTC+8) 기준이라 KST로 60분 옮겨야 한다
// (config.JIEQI_TZ_OFFSET_MIN — 1950~2026년 절기 1,771개를 manseryeok·k-saju와 3자 대조해 확정).
// 2026-12-26 재검증: 2027 입춘 = 2027-02-04 10:46 KST, 2026 입춘 = 2026-02-04 05:02 KST로
// manseryeok(한국천문연구원 자료 기반)와 **분 단위까지** 일치하는 것을 확인하고 넣었다.
function getIpchun(year) {
  const table = Solar.fromYmd(year, 6, 15).getLunar().getJieQiTable();
  const entry = Object.entries(table).find(([name]) => name === "立春" || name === "立 春");
  if (!entry) throw new Error(`${year}년 입춘 절기를 찾지 못했습니다 - lunar-javascript 절기표 키를 확인하세요.`);
  const at = entry[1];
  const kstMs =
    Date.UTC(at.getYear(), at.getMonth() - 1, at.getDay(), at.getHour(), at.getMinute()) +
    CONFIG.JIEQI_TZ_OFFSET_MIN * 60000;
  const d = new Date(kstMs);
  const month = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const hour = d.getUTCHours();
  const minute = d.getUTCMinutes();
  // 입춘이 1월 하순에 드는 해는 없지만(항상 2/3~2/5), 연도가 밀리는 걸 조용히 넘기지 않는다.
  if (d.getUTCFullYear() !== year) throw new Error(`${year}년 입춘 계산 결과의 연도가 어긋납니다: ${d.toISOString()}`);
  return {
    year,
    month,
    day,
    hour,
    minute,
    kstMs,
    dateLabel: `${year}년 ${month}월 ${day}일`,
    label: `${year}년 ${month}월 ${day}일 ${hour}시 ${String(minute).padStart(2, "0")}분(한국시간)`,
  };
}

// ── 그 해의 간지 ──────────────────────────────────────────────────────────────
// 1984년이 갑자년이다(sajuFacts.branchIndexOfYear와 같은 기준). 천간은 10년, 지지는 12년 주기.
function yearStemIndex(year) {
  return ((((year - 1984) % 10) + 10) % 10);
}
function yearBranchIndex(year) {
  return ((((year - 1984) % 12) + 12) % 12);
}

/** 그 해(입춘 이후) 세운 간지와 오행·음양·띠. */
function getYearPillar(year) {
  const si = yearStemIndex(year);
  const bi = yearBranchIndex(year);
  return {
    year,
    stem: STEMS_KO[si],
    branch: BRANCHES_KO[bi],
    stemIndex: si,
    branchIndex: bi,
    ganji: `${STEMS_KO[si]}${BRANCHES_KO[bi]}`,
    stemElement: STEM_ELEMENT[si],
    stemYinYang: STEM_YINYANG[si],
    branchElement: BRANCH_ELEMENT[bi],
    branchYinYang: BRANCH_YINYANG[bi],
    animal: ANIMALS[bi],
  };
}

// ── 띠(년지) ↔ 그 해 지지의 관계 ──────────────────────────────────────────────
// 판별표는 전부 saju/relations.js의 정통 표를 그대로 조회한다(단일 출처 유지 — 표를 여기서
// 다시 쓰면 한쪽만 고쳐지는 사고가 난다).
const pairHit = (a, b, pair) => (a === pair[0] && b === pair[1]) || (a === pair[1] && b === pair[0]);

/** 지지 두 글자 사이의 관계를 전부 찾는다. 없으면 빈 배열. */
function branchRelations(a, b) {
  const out = [];
  if (a === b) out.push({ kind: "같은 글자", detail: `${a}가 겹친다(세운이 내 띠와 같은 글자)` });
  for (const h of R.BRANCH_YUKHAP) if (pairHit(a, b, h.pair)) out.push({ kind: "육합", detail: `${h.pair.join("")}합 → ${h.result}` });
  for (const c of R.BRANCH_CHUNG) if (pairHit(a, b, c)) out.push({ kind: "충", detail: `${c.join("")}충` });
  for (const p of R.BRANCH_PA) if (pairHit(a, b, p)) out.push({ kind: "파", detail: `${p.join("")}파` });
  for (const h of R.BRANCH_HAE) if (pairHit(a, b, h)) out.push({ kind: "해", detail: `${h.join("")}해` });
  for (const s of R.SAM_HYEONG) if (s.includes(a) && s.includes(b) && a !== b) out.push({ kind: "형", detail: `${s.join("")} 삼형 중 ${a}${b}` });
  for (const s of R.SANG_HYEONG) if (pairHit(a, b, s)) out.push({ kind: "형", detail: `${s.join("")} 상형` });
  // 자형은 같은 글자끼리라 "두 글자 사이 관계"가 아니다 - 짝 증명을 쓸 수 없으므로
  // kind를 따로 둔다(2026-12-26: "형"으로 뒀더니 병오년×말띠에서 증명이 막혔다).
  if (a === b && R.JA_HYEONG.includes(a)) out.push({ kind: "자형", detail: `${a}${a} 자형` });
  for (const s of R.BRANCH_SAMHAP) if (s.set.includes(a) && s.set.includes(b) && a !== b) out.push({ kind: "삼합", detail: `${s.set.join("")} 삼합(${s.result}국) 중 두 글자 → 반합` });
  for (const s of R.BRANCH_BANGHAP) if (s.set.includes(a) && s.set.includes(b) && a !== b) out.push({ kind: "방합", detail: `${s.set.join("")} ${s.season}방(${s.result}) 중 두 글자` });
  const wonjinPartner = BRANCHES_KO[F.getWonjinPartner(BRANCHES_KO.indexOf(a))];
  if (wonjinPartner === b) out.push({ kind: "원진", detail: `${a}${b} 원진` });
  return out;
}

/** 열두 띠 각각이 그 해 지지와 어떤 관계인지. */
function getZodiacYearRelations(year) {
  const yp = getYearPillar(year);
  return BRANCHES_KO.map((branch, idx) => ({
    branch,
    animal: ANIMALS[idx],
    branchIndex: idx,
    relations: branchRelations(branch, yp.branch),
  }));
}

// ── 일주(배우자궁) ↔ 그 해 지지 ───────────────────────────────────────────────
// 60갑자 중 특정 지지를 일지로 가진 일주를 뽑는다. 지지는 음양이 고정이라(자=양, 축=음 …)
// 양지지는 양간 5개, 음지지는 음간 5개와만 짝이 되어 항상 5개가 나온다.
function iljuWithBranch(branch) {
  const bi = BRANCHES_KO.indexOf(branch);
  if (bi === -1) throw new Error(`알 수 없는 지지: ${branch}`);
  const out = [];
  for (let i = 0; i < 60; i++) {
    if (i % 12 === bi) out.push(`${STEMS_KO[i % 10]}${BRANCHES_KO[i % 12]}`);
  }
  if (out.length !== 5) throw new Error(`일주 산출이 5개가 아닙니다(${branch}): ${out.join(",")}`);
  return out;
}

/** 그 해 지지와 충하는 지지 / 육합하는 지지. 배우자궁(일지) 소재의 근거. */
function getSpousePalaceFacts(year) {
  const yp = getYearPillar(year);
  const chung = R.BRANCH_CHUNG.find((c) => c.includes(yp.branch));
  const hap = R.BRANCH_YUKHAP.find((h) => h.pair.includes(yp.branch));
  if (!chung || !hap) throw new Error(`${year}년 지지(${yp.branch})의 충/합 상대를 표에서 찾지 못했습니다.`);
  const chungBranch = chung.find((b) => b !== yp.branch);
  const hapBranch = hap.pair.find((b) => b !== yp.branch);
  return {
    yearBranch: yp.branch,
    chung: { branch: chungBranch, animal: ANIMALS[BRANCHES_KO.indexOf(chungBranch)], label: `${chung.join("")}충`, ilju: iljuWithBranch(chungBranch) },
    hap: { branch: hapBranch, animal: ANIMALS[BRANCHES_KO.indexOf(hapBranch)], label: `${hap.pair.join("")}합 → ${hap.result}`, result: hap.result, ilju: iljuWithBranch(hapBranch) },
  };
}

// ── 일간 ↔ 그 해 천간 (세운 십성) ─────────────────────────────────────────────
// 십성은 sajuFacts.sipseongRelation(표 조회)으로만 구한다. 열 가지 세부 이름(정관/편관 등)은
// 검사기가 확인할 수 없으므로 내지 않는다 — 다섯 범주(비겁·식상·재성·관성·인성)까지만.
function getIlganYearRelations(year) {
  const yp = getYearPillar(year);
  const hap = R.STEM_HAP.find((h) => h.pair.includes(yp.stem));
  const chung = R.STEM_CHUNG.find((c) => c.includes(yp.stem));
  return STEMS_KO.map((stem, i) => {
    const el = STEM_ELEMENT[i];
    return {
      stem,
      element: el,
      sipseong: F.sipseongRelation(el, yp.stemElement),
      stemHap: hap && hap.pair.includes(stem) && stem !== yp.stem ? `${hap.pair.join("")}합 → ${hap.result}` : null,
      stemChung: chung && chung.includes(stem) && stem !== yp.stem ? `${chung.join("")}충` : null,
    };
  });
}

// ── 그 해의 삼재 현황 ─────────────────────────────────────────────────────────
// 네 삼합 그룹 전부에 대해 그 해가 삼재 몇 년째인지(또는 몇 년 남았는지)를 계산한다.
// getSamjaeInfo는 기준일을 받으므로 그 해 한가운데(6월 15일)를 넘긴다 — 입춘 전후로
// 결과가 갈리지 않는 "그 해 전체"의 삼재 현황을 보려는 것이기 때문.
const NTH_LABEL = { 1: "들삼재(첫해)", 2: "눌삼재(둘째 해)", 3: "날삼재(마지막 해)" };
function getSamjaeOverview(year) {
  const refDate = `${year}-06-15`;
  return F.SAMHAP_GROUPS.map((g) => {
    const info = F.getSamjaeInfo(g.branches[0], refDate);
    return {
      groupName: g.name,
      animals: g.branches.map((b) => ANIMALS[b]),
      years: g.branches.map((b) => `${ANIMALS[b]}띠`).join("·"),
      banghap: info.samjaeBanghap.name,
      startYear: info.startYear,
      endYear: info.endYear,
      status: info.status,
      nthYear: info.nthYear,
      nthLabel: info.nthYear ? NTH_LABEL[info.nthYear] : null,
      yearsUntilStart: info.yearsUntilStart,
      prevEndYear: info.prevEndYear,
      startsNextYear: info.status === "future" && info.yearsUntilStart === 1,
    };
  });
}

/** 그 해 삼재인 그룹만. 없으면 빈 배열(12년 주기라 항상 1개지만 단정하지 않는다). */
function getCurrentSamjaeGroups(year) {
  return getSamjaeOverview(year).filter((g) => g.status === "current");
}

module.exports = {
  getIpchun,
  getYearPillar,
  yearStemIndex,
  yearBranchIndex,
  branchRelations,
  getZodiacYearRelations,
  iljuWithBranch,
  getSpousePalaceFacts,
  getIlganYearRelations,
  getSamjaeOverview,
  getCurrentSamjaeGroups,
  BRANCH_ELEMENT,
  BRANCH_YINYANG,
  STEM_YINYANG,
};
