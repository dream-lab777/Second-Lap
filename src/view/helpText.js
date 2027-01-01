// 6P 도움말 [?]: 늘 떠 있던 긴 안내 문구를 모은 곳. 키마다 [제목, 문단들]. 누를 때만 팝업으로 보인다
import { GROWTH, GEM_GROWTH, RUNEWORD_TIER_POWER } from '../data/growth.js';
import { ABYSS_DEATH, ABYSS_LEVEL } from '../data/abyssBalance.js';
import { ABYSS_BOSS_CAPTURE as BOSS, ABYSS_PET_RULES as PET, ABYSS_SUMMON_CHARGES as TICKET } from '../data/abyssPets.js';
import { ABYSS_EQUIP_RULES } from '../data/abyssEquipment.js';
import { milestoneLevel } from '../core/abyss/abyssProfile.js';

const pct = (v, d = 0) => `${(v * 100).toFixed(d)}%`;
const G = ABYSS_LEVEL.growth;
const USE = GEM_GROWTH.gain;
const DEATH_LOSS = ABYSS_DEATH.lootLoss.map((b) => (b.from ? `${b.from}m부터 ${pct(b.rate)}` : pct(b.rate))).join(', ');

export const HELP = {
  runes: ['룬 합성', [`같은 룬·같은 등급 ${GROWTH.mergeCount}개 → 다음 등급 1개. 가장 많이 키운 룬의 레벨을 물려받습니다.`,
    '[일괄 합성]은 가방의 룬을 낮은 등급부터 되는 만큼 모두 합칩니다. 무기에 박힌 룬은 쓰지 않습니다.', '룬 레벨은 무기에 박고 싸우면 저절로 오릅니다.']],
  party: ['장비', ['무기·부적·방어구 탭으로 종류를 고릅니다. 가방의 장비를 누르면 지금 장비와 비교하고, 팝업에서 ◀ ▶나 좌우로 밀어 옆 장비로 넘깁니다. 누군가 낀 장비는 가방에 보이지 않고 위쪽 칸을 눌러 다룹니다.',
    '초록 ▲: 공격·체력·속도를 종합해 지금 낀 것보다 좋은 장비입니다. 지금 강화·룬 상태로 비교하고, 화상 같은 속성 특징은 넣지 않습니다.',
    '[자동 장착]은 가방에서 칸마다 가장 좋은 장비로 바꿉니다. 다른 병종이 낀 것은 건드리지 않고, 벗은 장비는 가방으로 돌아옵니다.',
    '[분해]는 장착·강화·룬 장착을 한 장비, ▲가 뜨는 장비, 강화하면 누군가에게 더 좋아질 장비를 남깁니다.', '빈 소켓을 누르면 룬을 고릅니다.']],
  board: ['6소켓 보드', ['소켓을 누르면 젬을 골라 바로 끼웁니다. 젬을 끌어 놓거나, 소켓끼리 끌어 자리를 바꿔도 됩니다. 위의 [1][2][3]은 젬 배치와 동행 펫을 통째로 바꾸는 프리셋이고, 바꾼 배치는 저절로 저장됩니다. 휴대폰에서는 젬을 잠깐 누르고 있으면 집힙니다.',
    '액티브는 2개까지. 2개면 1~3번이 Q, 4~6번이 E입니다.',
    `젬은 끼우고 쓰면 자랍니다: 타일 +${USE.block} · 시전 +${USE.cast} · 명중 +${USE.hit} · 처치 +${USE.kill} · 보스 +${USE.boss}`,
    '[일괄 합성]은 소켓에 꽂힌 젬을 쓰지 않습니다. 탐사 중 주운 젬은 판이 끝나야 보관함에 들어옵니다.']],
  sortie: ['심연 탐사', ['벽으로 밀면 캡니다. 왼쪽 조이스틱으로 이동, 오른쪽 단추로 공격·스킬·대시.',
    `쓰러지면 이번 탐사에서 쌓은 재료·정수의 일부(${DEATH_LOSS})와 이번 레벨 경험치 ${pct(ABYSS_DEATH.expLoss)}를 잃습니다. 비율은 이번에 가장 깊이 간 곳으로 정합니다. 젬·룬·장비·펫·레벨은 지킵니다. [귀환]하면 모두 가져갑니다.`, '차원 포탈은 환생을 한 번 한 뒤 25m부터 나옵니다.']],
  stats: ['기초 스탯', ['초록 숫자는 장비로 오른 스탯 포인트입니다.', `레벨마다 공격 +${G.atk} · 채굴 +${G.mining} · 체력 +${G.hp}. 장비와 윤회 트리가 더해집니다.`, '포획 확률 = 기본 확률 × (1 + 포획 스탯/100), 최대 95%']],
  perks: ['회차 특성', ['Lv.10마다 셋 중 하나를 고릅니다. 환생하면 처음부터 다시 고릅니다.']],
  tree: ['윤회 트리', ['환생으로만 얻는 윤회의 정수(◈)로 찍는 영구 성장입니다. 환생해도 남습니다.']],
  class: ['전직소', ['조건은 평생 기록으로 셉니다. 1차 직업은 하나만 고를 수 있고, 환생의 [전직 초기화]로 다시 고릅니다.']],
  rebirth: ['환생', ['레벨·회차 특성·깊이·체크포인트는 처음으로 돌아갑니다.', `장비·젬·펫·윤회 트리·심연의 정수와 열린 소켓(Lv.${milestoneLevel('rebirth')}까지의 해금)은 남습니다.`, '환생할 때마다 심연 영웅의 공격·채굴·체력이 10회까지 +6%, 그 뒤로 +2%씩(최대 +100%), 경험치가 +5%씩(최대 +50%) 영원히 늘어납니다.']],
  equip: ['심연 장비', ['초록 ▲는 지금 낀 것보다 좋은 장비입니다. 심연에서 얻은 장비는 심연 영웅만, 원정 장비는 원정 병종만 씁니다. 낀 장비는 가방에 보이지 않고 위쪽 칸을 눌러 다룹니다.', `가방은 ${ABYSS_EQUIP_RULES.bagMax}칸. 넘치면 잠그지 않은 가장 낮은 장비가 정수로 분해됩니다.`, '고급 이상 장비의 특수 접사는 거점에서 정수로 다시 굴릴 수 있습니다.']],
  pets: ['동행 펫', [`심연 몬스터를 쓰러뜨리면 가끔 포획합니다. 누적 ${PET.levels.join('/')}마리마다 Lv이 오릅니다.`,
    `보스도 쓰러뜨릴 때마다 ${pct(BOSS.rate)}(히든 ${(BOSS.hiddenRate * 100).toFixed(1)}%)로 포획합니다. ${BOSS.pity}번째 처치까지 못 잡았으면 그때는 반드시 잡힙니다. 원정 보스와 토벌전도 셉니다.`,
    `Lv마다 동행 공격·채굴 +${pct(PET.powerPerLevel)}, 원정 아티팩트 +${pct(PET.artifactPerLevel)}. 아티팩트는 동행하지 않아도 모두 적용됩니다.`,
    `소환권: ${TICKET.crystalFromDepth}m 아래 수정 광맥 ${pct(TICKET.crystalVeinChance, 2)} · Act ${TICKET.bossFromAct}+ 보스 ${pct(TICKET.actBossChance)} · 히든 보스 ${pct(TICKET.hiddenBossChance)} (최대 ${TICKET.max}장)`]],
  runewords: ['히든 룬워드', ['조합을 직접 맞추면 바로 발동하고 도감에 남습니다.', `효과는 조합에 쓴 것 중 가장 낮은 등급을 따릅니다 (T1 ×${RUNEWORD_TIER_POWER[0]} ~ T5 ×${RUNEWORD_TIER_POWER.at(-1)})`]],
  ticket: ['심연 영웅 소환권', ['원정에서 [심연 영웅 소환]으로 스테이지마다 한 번 영웅을 부릅니다 (1장 소모).', '심연에서 몬스터를 포획하면 원정 아티팩트가 붙습니다.']],
  shop: ['상인', ['산 물건은 바로 거점으로 보내져 쓰러져도 잃지 않습니다.', '정수는 이번 판에 번 것부터 씁니다.']],
};

export const helpHtml = (key) => `<div class="im-ribbon"><em>?</em><b>${HELP[key][0]}</b></div><div class="im-body">${HELP[key][1].map((t) => `<p class="im-help">${t}</p>`).join('')}</div>`;
