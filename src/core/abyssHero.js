// MVP 5C 원정 [심연 영웅 소환]. 심연 프로필을 원정 전장 체급으로 바꾼다 (순수 함수, Phaser 없음)
import { ABYSS_HERO_SUMMON } from '../data/abyssPets.js';
import { ABYSS_STATS } from '../data/abyssBalance.js';
import { ABYSS_CLASSES, START_CLASS } from '../data/abyssClasses.js';
import { heroStats } from './abyss/abyssProfile.js';
import { buildSkills } from './abyss/abyssSkillEngine.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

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
 * - power: 그 병종 전설 소인 대비 체급 1.5~3.0배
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
    const reach = Math.max(sk.radius || 0, (sk.range || 0) / 2, sk.explodeRadius || 0);
    return {
      slot: sk.slot, name: sk.name, gemId: sk.gemId, element: sk.element,
      ratio: clamp((sk.damage / stats.atk) * (sk.hits || 1) * (sk.projectiles || 1) ** 0.5, 1, H.skillDamageCap),
      radius: reach >= 2.5 ? H.skillRadiusMax : H.skillRadius,
      cooldownSec: Math.max(H.skillCooldownMinSec, sk.cooldownMs / 1000),
    };
  });
  return {
    classId: cls.id, className: cls.name, body: cls.body, level: profile.level,
    template: H.template[cls.basic.kind] ?? 'sword',
    power: Math.round(power * 100) / 100, heroPower: Math.round(heroPower * 100) / 100, skills,
  };
}
