// 7H 상태 이상 배지에 띄울 목록. 화면이 매 프레임 읽기만 한다 (상태를 바꾸지 않는다)
// 결과는 STATUS_IDS 순서로 나와 켜지고 꺼질 때 자리가 덜 흔들린다

/** 배지 종류와 순서. 이름과 그림은 view/theme.js STATUS_VIEW */
export const STATUS_IDS = ['shield', 'stagger', 'burn', 'poison', 'ice', 'shock', 'void', 'heal'];

const pick = (on) => STATUS_IDS.filter((id) => on[id]);
const left = (v) => v > 0;

/** 원정 몬스터. crystals: 토벌전에서 살아 있는 동력 수정 수 (그로기가 아니면 보스를 지킨다) */
export const expeditionStatuses = (m, crystals = 0) => pick({
  shield: m.shell > 0 || (m.barrierLeft > 0 && m.barrier > 0) || left(m.guardLeft) || (crystals > 0 && !left(m.groggyLeft)),
  stagger: left(m.groggyLeft) || left(m.stunLeft),
  burn: !!m.burn,
  ice: left(m.chillLeft),
  void: left(m.slowLeft),
});

/** 심연 몬스터·보스. 독 칸은 불꽃 펫이 화염으로도 쓰므로 속성을 본다 */
export const abyssMonsterStatuses = (m, timeMs) => pick({
  burn: !!m.burn || m.poison?.element === 'fire',
  poison: !!m.poison && m.poison.element !== 'fire',
  ice: left(m.chillMs),
  shock: m.shockMs > 0 && timeMs < m.shockUntil,
  void: left(m.slowMs),
});

/** 심연 영웅. 둔화는 빙결 저항이 줄여 주는 피해라 빙결로 보인다 */
export const abyssHeroStatuses = ({ hero: h, stats }) => pick({
  shield: left(h.shield),
  burn: !!h.burn,
  ice: left(h.slowMs),
  heal: !!stats.regen && h.hp > 0 && h.hp < h.maxHp,
});
