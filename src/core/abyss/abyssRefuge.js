// 8A 안식처 미니 이벤트의 규칙. AbyssState가 말 걸기(talkRefuge)와 고르기(chooseRefuge)에서 부른다. 할 말은 dialogue 이벤트로 나간다
import { createRng, sample } from '../rng.js';
import { rerollCost } from './abyssProfile.js';
import { rerollAffixes } from './abyssEquipment.js';
import { ABYSS_EQUIP_SLOT_IDS } from '../../data/abyssEquipment.js';
import { ABYSS_MERCHANT } from '../../data/abyssBalance.js';
import { GATE_CHOICES, GATE_KEY, REFUGE, REFUGE_LINES as L, REFUGE_SUPPLY, RUNE_ANVIL, RUNE_FURNACE, SMITH_SHOP } from '../../data/abyssRefuge.js';
import { GROWTH } from '../../data/growth.js';
import { TRIAL_SHOP } from '../../data/trialShop.js';

/** 말을 걸면 끝나거나 고를 것을 내미는 물건 (대장장이는 상점이라 따로) */
export const REFUGE_KINDS = [...REFUGE.events.filter((k) => k !== 'smith'), ...REFUGE.resting, 'gate'];

export const anvilCost = (item) => Math.ceil(rerollCost(item) * RUNE_ANVIL.costMul);

/** 모루에 올릴 수 있는 장비: 장착했고 특수 접사가 있는 것 */
const anvilItems = ({ profile: { equipment: eq } }) => ABYSS_EQUIP_SLOT_IDS.map((slot) => eq.inventory.find((it) => it.uid === eq[slot]))
  .filter((it) => it && Object.keys(it.affixes).length > 0);

/** 화로에 들어갈 젬: 낀 젬 가운데 레벨이 가장 낮고, 같으면 경험치가 적은 것. 다 자란 젬은 뺀다 */
function youngestGem(s) {
  const { sockets } = s.profile.skillBoard;
  return s.profile.gems.filter((g) => sockets.includes(g.uid) && g.level < GROWTH.maxLevel).sort((a, b) => a.level - b.level || a.exp - b.exp)[0];
}

/** 떠돌이 대장장이 상품: 강화 촉매(재료 묶음), 희귀 재료 2종, 석문 열쇠 */
export function smithStock(seed, y) {
  const rng = createRng((seed ^ 0x3c6ef372 ^ Math.imul(y + 1, 0x165667b1)) >>> 0);
  const price = (base) => Math.round(base * (1 + y * ABYSS_MERCHANT.pricePerMeter));
  return [
    { kind: 'bundle', id: 'catalyst', materials: TRIAL_SHOP.catalyst.give.materials, price: price(SMITH_SHOP.catalystPrice), sold: false },
    ...sample(rng, SMITH_SHOP.rare, SMITH_SHOP.rareCount).map((id) => ({ kind: 'material', id, count: 1, price: price(SMITH_SHOP.rarePrice), sold: false })),
    { kind: 'gateKey', id: 'gateKey', price: price(SMITH_SHOP.keyPrice), sold: false },
  ];
}

/** 물건에 말을 건다. say(pages, extra): 대화창 */
export function talkRefuge(s, o, say) {
  switch (o.kind) {
    case 'anvil': {
      const items = anvilItems(s);
      if (!items.length) return say([L.anvilEmpty]);
      return say([L.anvil], { choices: items.map((it) => ({ id: String(it.uid), cost: anvilCost(it), off: anvilCost(it) > s.availableEssence })) });
    }
    case 'compass': {
      o.used = true;
      const next = s.map.secrets.at(o.secretNo + 1);
      const [from, to] = next.hint;
      s.needle = { key: next.key, no: o.secretNo + 1, from, to, side: next.side };
      return say([L.compass.map((line) => line.replace('{from}', from).replace('{to}', to).replace('{side}', next.side < 0 ? '왼쪽' : '오른쪽'))]);
    }
    case 'furnace': {
      const gem = youngestGem(s);
      if (!gem) return say([L.furnaceEmpty]);
      o.used = true;
      s.gemUse[gem.uid] = (s.gemUse[gem.uid] ?? 0) + RUNE_FURNACE.exp;
      s.events.push({ type: 'secretBanked' });
      return say([L.furnace], { tempered: { id: gem.id, tier: gem.tier, exp: RUNE_FURNACE.exp } });
    }
    case 'supply': {
      o.used = true;
      const h = s.hero;
      h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * REFUGE_SUPPLY.heal));
      s.addVision(REFUGE_SUPPLY.visionAdd);
      return say([L.supply], { supply: REFUGE_SUPPLY });
    }
    default:
      if (!s.gateKeys) return say([L.gateLocked]);
      return say([L.gate], { choices: Object.values(GATE_CHOICES).map((c) => ({ id: c.id, off: !!c.rebirth && !s.map.opts.portals })) });
  }
}

/** 대화창에서 고른 것을 한다. 가까이에 있는 물건에만 통한다 */
export function chooseRefuge(s, id, say) {
  const o = s.nearbyInteractable();
  if (o?.kind === 'anvil') {
    const item = anvilItems(s).find((it) => String(it.uid) === id);
    if (!item) return { ok: false, reason: '장착한 장비만 올릴 수 있습니다' };
    if (!s._spend(anvilCost(item))) return { ok: false, reason: '심연의 정수가 부족합니다' };
    o.used = true;
    const before = { ...item.affixes };
    item.affixes = rerollAffixes(s.rng, item);
    s._refreshStats();
    s.map.updateVision(s.hero.x, s.hero.y, s.stats.vision);
    s.events.push({ type: 'refugeForged', x: o.x, y: o.y }, { type: 'secretBanked' });
    say(o, [L.anvilDone], { rerolled: { item, before } });
    return { ok: true, item };
  }
  if (o?.kind === 'gate') {
    const c = GATE_CHOICES[id];
    if (!c) return { ok: false, reason: '없는 갈래입니다' };
    if (!s.gateKeys) return { ok: false, reason: `${GATE_KEY.name}가 없습니다` };
    if (c.rebirth && !s.map.opts.portals) return { ok: false, reason: '환생한 뒤에 고를 수 있습니다' };
    s.gateKeys -= 1;
    o.used = true;
    if (id === 'boss') s._enterDimension(o);
    else s._openChest({ id: `${o.id}-chest`, kind: 'chest', tier: 'abyss', x: o.x, y: o.y, depth: o.depth, opened: false });
    return { ok: true, choice: id };
  }
  return { ok: false, reason: '가까이에 고를 것이 없습니다' };
}
