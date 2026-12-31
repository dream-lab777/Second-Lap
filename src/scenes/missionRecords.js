// 7E-2 미션·업적·도감 보너스를 세이브와 잇는다. 로비와 전투 장면이 함께 쓴다 (판정은 core/missionTracker.js, core/codexProgress.js)
import { bareProfile, cleanAbyss } from '../core/abyss/abyssProfile.js';
import { codexBonus } from '../core/codexProgress.js';
import { localDate } from '../core/dpsChallenge.js';
import { cleanForge } from '../core/forgeLogic.js';
import { cleanProgress } from '../core/metaProgress.js';
import { claimMissions, recordBlocks, recordDaily } from '../core/missionTracker.js';

const KEY = 'missions';
const today = () => localDate(new Date());

/** 지금 세이브의 도감 수집 보너스 */
export const codexOf = (save) => codexBonus({ forge: cleanForge(save.get('forge')), abyss: cleanAbyss(save.get('abyss')), progress: cleanProgress(save.get('progress')) });

/** base 기록에 오늘 한 일을 더한 값 (저장은 부르는 쪽에서) */
export const dailyAfter = (base, kind, n = 1) => recordDaily(base, today(), kind, n);

export const noteDaily = (save, kind, n = 1) => save.set(KEY, dailyAfter(save.get(KEY), kind, n));

/** 원정 한 판을 끝냈다: 일일 미션 + 누적 블록. pickaxeBlocks는 이번 판 시작 때의 곡괭이 숙련 점수 */
export const noteExpedition = (save, blocks, pickaxeBlocks) => save.set(KEY, recordBlocks(dailyAfter(save.get(KEY), 'expedition'), blocks, pickaxeBlocks));

/** 보상을 받아 여러 기록에 나눠 저장한다. @param model 로비가 읽은 상태, pick 하나만 받을 때 { kind, id } */
export function claimMission(save, model, pick = null) {
  const r = claimMissions(model, today(), pick, model.codex);
  if (!r.ok) return r;
  save.set(KEY, r.missions);
  save.set('dpsChallenge', r.dps);
  save.set('materials', r.materials);
  save.set('abyss', bareProfile(r.abyss));
  return r;
}
