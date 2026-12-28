// MVP 5C 원정 [심연 영웅 소환]. 심연 프로필을 원정 전장 체급으로 바꾼다 (순수 함수, Phaser 없음)
import { ABYSS_HERO_SUMMON } from '../data/abyssPets.js';
import { ABYSS_STATS } from '../data/abyssBalance.js';
import { ABYSS_CLASSES, START_CLASS } from '../data/abyssClasses.js';
import { heroStats } from './abyss/abyssProfile.js';
import { buildSkills } from './abyss/abyssSkillEngine.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** 6A: 원정에서는 둘레 광역 타격으로 바꿔 넓은 반경을 쓰는 스킬 모양 */
const AREA_KINDS = new Set(['clone', 'orbit', 'lightning', 'meteor']);

/**
 * 스킬 한 번이 원정 광역 타격 몇 번어치인지 (기본 공격 피해 대비 배율에 곱한다)
 * - 5A 모양: 타격 수 × 투사체 수^0.5 (5C와 같다)
 * - 6A 소환물(분신·톱날): 지속 동안 칠 횟수의 제곱근, 점멸·연쇄 번개: (1 + 연쇄)^0.5, 운석: 강타 + 화염 장판
 * 자동 영창·분리·귀환처럼 원정 전장에 없는 기능은 이 배율과 재사용 대기(자동 영창 ×1.15)로만 반영한다
 */
export function expeditionBurst(sk) {
  const proj = Math.max(1, (sk.projectiles || 1) + (sk.nova ? sk.nova - 1 : 0));
  switch (sk.shape) {
    case 'clone':
    case 'orbit': {
      const rings = sk.shape === 'orbit' ? sk.orbitRings || 1 : 1;
      const hits = (sk.count || 1) * rings * ((sk.durationMs || 0) / Math.max(1, sk.hitEveryMs || 1));
      return Math.sqrt(Math.max(1, hits));
    }
    case 'flicker':
      return Math.sqrt(1 + (sk.chains || 0));
    case 'lightning':
      return Math.sqrt(1 + (sk.chains || 0)) * proj ** 0.5 * (sk.nova ? sk.novaDamage : 1);
    case 'meteor':
      return (1 + (sk.burn ? (sk.burn.ms / sk.burn.tickMs) * sk.burn.ratio : 0)) * proj ** 0.5;
    case 'throw':
      return (1 + (sk.boomerang || 0) * 0.5) * proj ** 0.5 * (sk.nova ? sk.novaDamage : 1);
    default:
      return (sk.hits || 1) * proj ** 0.5 * (sk.nova ? sk.novaDamage : 1);
  }
}

/**
 * 영웅 전투력: (공격력/기본 + 채굴력/기본 + 최대 체력/기본) / 3. 장비·스탯·동행 펫 유틸이 모두 들어간 값
 * 처음 시작한 영웅은 1
 */
export function abyssHeroPower(stats) {
  const S = ABYSS_STATS;
  return (stats.atk / S.atk.base + stats.mining / S.mining.base + stats.maxHp / S.hp.base) / 3;
}

/**
 * 원정에 부를 영웅의 요약. GameState의 abyssHero 옵션으로 넘긴다 (세이브의 abyss를 그대로 넘기지 않는다)
 * - template: 원정 병종 틀 (근접 → 검/방패, 마법탄 → 마법사, 강타 → 망치)
 * - power: 그 병종 전설 소인 대비 체급 (ABYSS_HERO_SUMMON.power, 6I: 1.2~2.0배)
 * - skills: 6소켓에 장착한 Q/E를 원정 목표 둘레 광역 타격으로 바꾼 것
 *   ratio: 기본 공격 피해 대비 배율 (스킬 피해 ÷ 영웅 공격력, 상한 skillDamageCap), radius: 칸, cooldownSec
 * @param profile cleanAbyss()를 거친 심연 기록
 */
export function buildAbyssHero(profile) {
  const cls = ABYSS_CLASSES[profile.currentClass] ?? ABYSS_CLASSES[START_CLASS];
  const stats = heroStats(profile);
  const H = ABYSS_HERO_SUMMON;
  const heroPower = abyssHeroPower(stats);
  const power = clamp(H.power.min + (heroPower - 1) * H.power.perPower, H.power.min, H.power.max);
  const built = buildSkills(profile.skillBoard.sockets, profile.gems, cls, stats);
  const skills = [built.q, built.e].filter(Boolean).map((sk) => {
    const reach = Math.max(sk.radius || 0, (sk.range || 0) / 2, sk.explodeRadius || 0, sk.orbitRadius || 0);
    const burst = expeditionBurst(sk);
    return {
      slot: sk.slot, name: sk.name, gemId: sk.gemId, element: sk.element, runeword: sk.runeword, kind: sk.shape,
      ratio: clamp((sk.damage / stats.atk) * burst, 1, H.skillDamageCap),
      radius: reach >= 2.5 || AREA_KINDS.has(sk.shape) ? H.skillRadiusMax : H.skillRadius,
      cooldownSec: Math.max(H.skillCooldownMinSec, sk.cooldownMs / 1000),
    };
  });
  return {
    classId: cls.id, className: cls.name, body: cls.body, level: profile.level,
    element: stats.basicElement, // 6B: 기본 공격 속성 (원정에서도 그대로)
    template: H.template[cls.basic.kind] ?? 'sword',
    power: Math.round(power * 100) / 100, heroPower: Math.round(heroPower * 100) / 100, skills,
  };
}
