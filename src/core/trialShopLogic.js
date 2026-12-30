// 6Z-2 시련 교환소의 순수 로직: 남은 횟수, 구매, 칭호 보너스. 수치는 data/trialShop.js
import { ABYSS_GEMS } from '../data/abyssSkills.js';
import { MYTHIC_IDS } from '../data/mythic.js';
import { RUNES } from '../data/runes.js';
import { TITLES, TRIAL_SHOP } from '../data/trialShop.js';
import { addGem } from './abyss/abyssProfile.js';
import { cleanDpsChallenge, isoWeek } from './dpsChallenge.js';
import { addRune } from './forgeLogic.js';
import { addLoot } from './metaProgress.js';
import { grantMythic } from './mythicForge.js';

/** 구매 제한을 세는 기간: 'YYYY-Www' | 'YYYY-MM' | 'once' */
export const limitPeriod = (per, date) => ({ week: isoWeek(date), month: date.slice(0, 7) }[per] ?? 'once');

/** 남은 구매 횟수. 시계를 되돌려 지난 기간으로 가면 0 */
export function purchasesLeft(saved, id, date) {
  const { limit } = TRIAL_SHOP[id];
  if (TRIAL_SHOP[id].give.type === 'title' && saved.unlockedTitles.includes(TRIAL_SHOP[id].give.id)) return 0;
  const bought = saved.trialShopPurchases[id];
  const now = limitPeriod(limit.per, date);
  if (!bought || bought.period < now) return limit.n;
  return bought.period > now ? 0 : Math.max(0, limit.n - bought.n);
}

/** 진열 상태 [{ item, left, soldOut, affordable }] */
export const shopList = (saved, date) => Object.values(TRIAL_SHOP).map((item) => {
  const left = purchasesLeft(saved, item.id, date);
  return { item, left, soldOut: left <= 0, affordable: left > 0 && saved.trialShards >= item.price };
});

/** 지금 살 수 있는 상품이 하나라도 있는지 (단추의 알림 점) */
export const canBuyAny = (saved, date) => shopList(saved, date).some((s) => s.affordable);

/** 가진 칭호의 '모든 피해' 보너스 합 (0.03 = +3%) */
export const titleDamageBonus = (saved) => (saved?.unlockedTitles ?? []).reduce((sum, id) => sum + (TITLES[id]?.damagePct ?? 0), 0);
/** 원정 GameState의 bonusMods. 칭호가 없으면 null */
export const titleMods = (saved) => {
  const damagePctAdd = titleDamageBonus(saved);
  return damagePctAdd ? { damagePctAdd } : null;
};

/**
 * 상품 하나를 산다. 원본은 바꾸지 않는다
 * @param meta { dps, forge, materials, abyss }
 * @param pick mythicBox에서 고른 신화 id
 * @returns {{ ok: true, meta, got } | { ok: false, reason }} got: 결과 창에 보일 것 [{ kind, id, tier?, count?, item? }]
 */
export function buyTrialItem(meta, id, { date, pick = null }, rng) {
  const item = Object.hasOwn(TRIAL_SHOP, id) ? TRIAL_SHOP[id] : null;
  if (!item) return { ok: false, reason: '없는 상품입니다' };
  const dps = cleanDpsChallenge(meta.dps);
  if (purchasesLeft(dps, id, date) <= 0) return { ok: false, reason: '매진되었습니다' };
  if (dps.trialShards < item.price) return { ok: false, reason: '시련의 조각이 모자랍니다' };
  const { give } = item;
  if (give.type === 'mythic' && !MYTHIC_IDS.includes(pick)) return { ok: false, reason: '받을 신화 장비를 고르세요' };

  const period = limitPeriod(item.limit.per, date);
  const before = dps.trialShopPurchases[id];
  dps.trialShards -= item.price;
  dps.trialShopPurchases[id] = { period, n: (before?.period === period ? before.n : 0) + 1 };
  const next = { ...meta, dps };
  const any = (list) => list[Math.floor(rng() * list.length)];
  const got = {
    material: () => {
      next.materials = addLoot(meta.materials, { [give.id]: give.n });
      return [{ kind: 'material', id: give.id, count: give.n }];
    },
    bundle: () => {
      next.materials = addLoot(meta.materials, give.materials);
      next.abyss = { ...meta.abyss, essence: meta.abyss.essence + give.essence };
      return [{ kind: 'essence', count: give.essence }, ...Object.entries(give.materials).map(([m, count]) => ({ kind: 'material', id: m, count }))];
    },
    rune: () => {
      next.forge = structuredClone(meta.forge);
      const { rune } = addRune(next.forge, any(Object.keys(RUNES)), give.tier);
      return [{ kind: 'rune', id: rune.id, tier: rune.tier }];
    },
    gem: () => {
      next.abyss = structuredClone(meta.abyss);
      const gem = any(Object.keys(ABYSS_GEMS));
      addGem(next.abyss, gem, give.tier);
      return [{ kind: 'gem', id: gem, tier: give.tier }];
    },
    mythic: () => {
      const out = grantMythic(meta, pick, rng);
      Object.assign(next, { forge: out.forge, abyss: out.abyss });
      return [{ kind: 'mythic', id: pick, item: out.item }];
    },
    title: () => {
      dps.unlockedTitles = Object.keys(TITLES).filter((t) => t === give.id || dps.unlockedTitles.includes(t));
      dps.titleId = give.id; // 새로 산 칭호를 바로 단다
      return [{ kind: 'title', id: give.id }];
    },
  }[give.type]();
  return { ok: true, meta: next, got };
}

/** 다른 칭호로 바꿔 달거나 뗀다 (null) */
export function wearTitle(raw, titleId) {
  const saved = cleanDpsChallenge(raw);
  if (titleId !== null && !saved.unlockedTitles.includes(titleId)) return { ok: false, reason: '아직 없는 칭호입니다' };
  return { ok: true, saved: { ...saved, titleId } };
}
