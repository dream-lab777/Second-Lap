import { migrateMasteryV1 } from './MasteryTracker.js';
import { cleanProgress, cleanMaterials, cleanRaids, defaultRaids } from './metaProgress.js';
import { RUNE_IDS } from '../data/runes.js';
import { defaultForge, cleanForge, addRune } from './forgeLogic.js';
import { cleanDpsChallenge } from './dpsChallenge.js';
import { cleanMissions } from './missionTracker.js';
import { defaultAbyss, cleanAbyss, migrateAbyssV5 } from './abyss/abyssProfile.js';
import { armorFromForge } from './abyss/abyssEquipment.js';
import { SAVE_SLOTS, GAME_SPEEDS, GRAPHICS_QUALITIES, PC_AIM_MODES } from '../data/balance.js';

const KEY = 'tiny-breakers-save';
const SLOT_KEY = 'tiny-breakers-slot-'; // 수동 저장 슬롯 1~SAVE_SLOTS
const GAME = 'tiny-breakers';
const MAX_IMPORT_CHARS = 1_000_000; // 6H: 룬을 하나씩 저장해 세이브가 조금 커졌다
/** v5 → v6에서 룬 한 종류를 1등급으로 이만큼까지 그대로 옮기고, 넘치는 것은 3개씩 미리 합성해 옮긴다 (가치는 같다) */
const RUNE_STACK_LIMIT = 300;

/**
 * 세이브 스키마 버전. 올릴 때는 MIGRATIONS에 이전 버전 → 다음 버전 변환을 추가한다.
 *
 * 버전 2 (MVP 3단계) 항목:
 * - mastery: { pickaxe, sword, mage, hammer } 무기별 숙련도 누적 점수 (data/mastery.js의 gains 기준)
 * - progress: { best, current } best = 도달한 최고 스테이지, current = 다음에 시작할 스테이지
 * - materials: { [재료·룬 id]: 개수 } (data/materials.js)
 * - settings: { muted } 효과음 끔
 *
 * 버전 3 (MVP 4단계) 추가:
 * - forge: { items, equipped, codex, nextItemId } 대장간 장비·장착·도감 (core/forgeLogic.js 참고)
 * - materials에 룬 추출석(runeExtractor)이 들어올 수 있다
 *
 * 버전 4 (MVP 4.5A) 추가:
 * - settings.showDamageNumbers: 떠오르는 피해 숫자 표시 (기본 켬)
 * - raids: { cleared: { [토벌전 id]: 클리어 횟수 } }. 열림 여부는 progress.best로 정한다 (stageProgress.unlockedRaids)
 *
 * 버전 5 (MVP 5A) 추가:
 * - abyss: 심연 탐사 영구 기록 (core/abyss/abyssProfile.js의 defaultAbyss 참고)
 *   레벨·경험치·스탯 포인트·6스탯, 심연의 정수·환생·최고 깊이·체크포인트, 정수 특성,
 *   직업과 전직 진행도, 6소켓 보드와 젬 가방, 5B 장비·5C 펫 예약 칸.
 *   지형과 안개는 저장하지 않는다 (들어갈 때 시드로 다시 만든다)
 *
 * 버전 6 (MVP 6H) 변경:
 * - forge: 장비에 rarity, 소켓에 룬 id 대신 룬 { uid, id, tier, level, exp }, 룬 가방 runes·nextRuneId, 발견한 히든 룬워드 runewords
 * - materials의 룬 개수(rune*)는 forge.runes의 1등급 Lv.1 룬으로 옮긴다
 * - abyss: 젬에 tier·exp, 수동 스탯(statPoints·stats) 제거 → 윤회의 정수(rebirthEssence)로 환급, 영구 트리(upgrades)는 그대로 승계,
 *   회차 특성 perks, 최고 레벨 bestLevel, 회차 보스 수 cycleBossKills, 발견한 룬워드 runewords (abyssProfile.migrateAbyssV5)
 *
 * 버전 7 (MVP 6L) 추가:
 * - forge.equipped: 병종마다 방어구 칸 armor. (7E-1부터 hero 자리는 없다. 남아 있으면 읽을 때 심연 장비로 옮긴다: splitHeroArmor)
 *   방어구는 forge.items에 섞여 저장된다 (data/armors.js, 소켓 없음)
 * - abyss.storyLogs: 읽은 고대 석판 id 목록, abyss.discoveredVillages: 찾은 숨겨진 마을 id 목록 (6M에서 쓴다)
 *
 * 버전을 올리지 않은 선택 항목:
 * - settings.gameSpeed: 전투 배속 (GAME_SPEEDS 중 하나, 없거나 이상하면 1)
 * - dpsChallenge: 딜 측정 기록·일일 보상을 받은 날·닉네임 (없으면 기본값, core/dpsChallenge.js의 defaultDpsChallenge, MVP 6Z)
 * - settings.graphicsQuality: 그래픽 품질 'high' | 'medium' | 'low' (없거나 이상하면 'high', MVP 6C)
 * - settings.pcAimMode: 심연 PC 조준 'facing' | 'mouse' (없거나 이상하면 'facing', MVP 6F)
 * - settings.bgmOn·bgmVolume·sfxOn·sfxVolume: 배경음·효과음 켬과 음량 0~1 (없거나 이상하면 켬·기본 음량, MVP 6X). muted는 전체 음소거다
 * - settings.minimapCollapsed: 심연 미니맵을 접어 둠 (true일 때만 접음, MVP 7F, core/abyss/minimap.js)
 * - abyss.pets.bossCapturePity { 보스 id: 못 잡은 처치 수 }: 보스 포획 천장 (셀 것이 있을 때만, MVP 7F)
 * - settings.gearSort: 가방 정렬 'score' | 'rank' | 'level' | 'recent' (없거나 이상하면 'score', MVP 7E-3)
 * - settings.screenShake·haptics: 화면 흔들림·진동 (false일 때만 끔, MVP 7E-1)
 * - abyss.autoCast { q, e }: false면 그 칸의 자동 영창을 끈다. abyss.presets·presetIndex: 6소켓·동행 펫 프리셋 3칸과 지금 번호 (MVP 7E-1, core/abyss/abyssProfile.js)
 * - tutorial { done: [단계 id], replay }: 끝낸 맥락형 안내 (없으면 기록을 보고 정한다, MVP 7E-1, core/tutorial.js)
 * - menus { seen: [메뉴 id] }: 연 적 있는 로비 메뉴 (없으면 새 게임은 모두 잠김, 하던 세이브는 모두 열림. core/unlocks.js)
 * - missions { day, progress, claimed, achievements, blocks }: 일일 미션 날짜·진행·받은 것, 받은 업적, 원정에서 부순 블록 (MVP 7E-2, core/missionTracker.js)
 * - abyss.mythicSeen [id]: 얻은 적 있는 심연 신화 (분해해도 도감에 남게, MVP 7E-2)
 */
export const SAVE_VERSION = 7;

const MIGRATIONS = {
  // 1 → 2: 숙련도 기준 변경 (검/방패 타격 수 → 피해량, 마법사 처치 합산, 망치 기준 하향)
  1: (data) => ({ ...data, mastery: migrateMasteryV1(data.mastery) }),
  // 2 → 3: 대장간 항목 추가. 나머지 항목은 그대로 둔다
  2: (data) => ({ ...data, forge: defaultForge() }),
  // 3 → 4: 피해 숫자 설정과 토벌전 기록 추가
  3: (data) => ({
    ...data,
    settings: { ...(isRecord(data.settings) ? data.settings : {}), showDamageNumbers: true },
    raids: defaultRaids(),
  }),
  // 4 → 5: 심연 탐사 기록 추가. 원정·대장간·슬롯 항목은 그대로 둔다
  4: (data) => ({ ...data, abyss: defaultAbyss() }),
  // 5 → 6: 룬 아이템화, 제작 폐지, 수동 스탯 폐지와 윤회의 정수
  5: (data) => {
    const { forge, materials } = runesToItems(cleanForge(data.forge), isRecord(data.materials) ? data.materials : {});
    return { ...data, forge, materials, abyss: migrateAbyssV5(data.abyss) };
  },
  // 6 → 7: 방어구 칸과 탐사 일지 자리 추가. 있던 장비·룬·장착·기록은 그대로 둔다
  6: (data) => {
    const equipped = isRecord(data.forge?.equipped) ? data.forge.equipped : {};
    return {
      ...data,
      ...(isRecord(data.forge) ? {
        forge: {
          ...data.forge,
          equipped: Object.fromEntries(Object.entries(equipped).map(([id, slots]) => [id, { ...slots, armor: null }])),
        },
      } : {}),
      ...(isRecord(data.abyss) ? { abyss: { ...data.abyss, storyLogs: [], discoveredVillages: [] } } : {}),
    };
  },
};

/** 재료 목록의 룬 개수를 룬 가방으로 옮긴다 */
function runesToItems(forge, saved) {
  const materials = { ...saved };
  for (const id of RUNE_IDS) {
    const n = materials[id];
    delete materials[id];
    if (!Number.isInteger(n) || n <= 0) continue;
    const counts = [n, 0, 0, 0, 0];
    for (let t = 0; t < 4; t++) {
      const packs = Math.max(0, Math.floor((counts[t] - RUNE_STACK_LIMIT) / 3));
      counts[t] -= packs * 3;
      counts[t + 1] += packs;
    }
    counts.forEach((c, t) => {
      for (let i = 0; i < Math.min(c, RUNE_STACK_LIMIT * 3); i++) addRune(forge, id, t + 1);
    });
  }
  return { forge, materials };
}

/** 저장된 전투 배속 (GAME_SPEEDS에 없는 값이면 1배) */
export const gameSpeedOf = (settings) => (GAME_SPEEDS.includes(settings?.gameSpeed) ? settings.gameSpeed : GAME_SPEEDS[0]);

/** 지금 배속 다음 단계 (마지막이면 처음으로) */
export const nextGameSpeed = (speed) => GAME_SPEEDS[(GAME_SPEEDS.indexOf(speed) + 1) % GAME_SPEEDS.length];

/** 저장된 그래픽 품질 (없거나 모르는 값이면 'high') */
export const graphicsQualityOf = (settings) => (GRAPHICS_QUALITIES.includes(settings?.graphicsQuality) ? settings.graphicsQuality : GRAPHICS_QUALITIES[0]);

/** 저장된 심연 PC 조준 방식 (없거나 모르는 값이면 'facing') */
export const pcAimModeOf = (settings) => (PC_AIM_MODES.includes(settings?.pcAimMode) ? settings.pcAimMode : PC_AIM_MODES[0]);

/** 소리 설정 기본값 (6X) */
export const AUDIO_DEFAULTS = { muted: false, bgmOn: true, bgmVolume: 0.5, sfxOn: true, sfxVolume: 0.8 };

/** 저장된 소리 설정 { muted, bgmOn, bgmVolume, sfxOn, sfxVolume }. 없거나 이상한 값은 항목마다 기본값으로 */
export function audioSettingsOf(settings) {
  const s = isRecord(settings) ? settings : {};
  const volume = (v, base) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : base);
  return {
    muted: !!s.muted,
    bgmOn: s.bgmOn !== false,
    bgmVolume: volume(s.bgmVolume, AUDIO_DEFAULTS.bgmVolume),
    sfxOn: s.sfxOn !== false,
    sfxVolume: volume(s.sfxVolume, AUDIO_DEFAULTS.sfxVolume),
  };
}

/** 피해 숫자 표시 여부 (설정이 없으면 켬) */
export const showsDamageNumbers = (settings) => settings?.showDamageNumbers !== false;

/** 7E-1 화면 흔들림과 진동 (설정이 없으면 켬) */
export const screenShakeOf = (settings) => settings?.screenShake !== false;
export const hapticsOf = (settings) => settings?.haptics !== false;

/**
 * 판이 끝나도 남는 영구 저장. 항목(section)별로 나눠 담는다.
 * 저장소를 쓸 수 없거나 내용이 깨졌으면 조용히 빈 상태로 시작해 게임은 계속된다.
 */
export class SaveStorage {
  /** @param {Storage|null} backend localStorage와 같은 모양. 테스트에서는 가짜를 넣는다 */
  constructor(backend) {
    this.backend = backend;
    this.data = this._read();
  }

  get(section, fallback = null) {
    return this.data[section] ?? fallback;
  }

  /** 저장 성공 여부를 돌려준다. 실패해도 이번 접속 동안은 값이 유지된다 */
  set(section, value) {
    this.data[section] = value;
    return this._write();
  }

  remove(section) {
    delete this.data[section];
    return this._write();
  }

  /** 다른 기기로 옮길 수 있는 세이브 문자열 */
  exportText() {
    return JSON.stringify({ game: GAME, version: SAVE_VERSION, data: this.data });
  }

  /**
   * 내보낸 문자열을 검사해 지금 세이브를 통째로 바꾼다. 예전 버전이면 옮겨서 적용한다.
   * @returns {{ ok: true } | { ok: false, reason: string }}
   */
  importText(text) {
    if (typeof text !== 'string' || text.trim() === '') return { ok: false, reason: '붙여 넣은 내용이 없습니다' };
    if (text.length > MAX_IMPORT_CHARS) return { ok: false, reason: '내용이 너무 깁니다' };
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, reason: '세이브 문자열 형식이 아닙니다' };
    }
    if (!isRecord(parsed) || (parsed.game !== undefined && parsed.game !== GAME)) {
      return { ok: false, reason: '이 게임의 세이브가 아닙니다' };
    }
    if (isRecord(parsed.data) && !sectionsOk(parsed.data)) return { ok: false, reason: '세이브 내용이 올바르지 않습니다' };
    const upgraded = upgrade(parsed);
    if (!upgraded) return { ok: false, reason: '지원하지 않는 세이브 버전입니다' };
    this.data = cleanImported(upgraded);
    return this._write() ? { ok: true } : { ok: true, warning: '이 브라우저에 저장하지 못해 이번 접속 동안만 유지됩니다' };
  }

  // ── 수동 저장 슬롯 (MVP 4.5A). 자동 저장(KEY)과 따로 SLOT_KEY + 번호에 통째로 담는다 ──

  /**
   * 지금 세이브를 슬롯에 복사한다
   * @param now 저장 시각(ms). 순수 로직을 위해 화면 쪽에서 넘긴다
   */
  saveSlot(slot, now) {
    if (!validSlot(slot)) return false;
    try {
      this.backend.setItem(SLOT_KEY + slot, JSON.stringify({ game: GAME, version: SAVE_VERSION, savedAt: now, data: this.data }));
      return true;
    } catch {
      return false;
    }
  }

  /** 슬롯 카드용 요약. 비었거나 읽을 수 없으면 null */
  slotInfo(slot) {
    const saved = this._readSlot(slot);
    if (!saved) return null;
    const data = upgrade(saved);
    if (!data) return null;
    const forge = cleanForge(data.forge);
    return {
      slot, savedAt: Number.isFinite(saved.savedAt) ? saved.savedAt : null,
      best: cleanProgress(data.progress).best, items: forge.items.length,
    };
  }

  /** 슬롯의 세이브로 지금 세이브를 바꾼다. 결과 모양은 importText와 같다 */
  loadSlot(slot) {
    const saved = this._readSlot(slot);
    if (!saved) return { ok: false, reason: '빈 슬롯입니다' };
    return this.importText(JSON.stringify(saved));
  }

  deleteSlot(slot) {
    if (!validSlot(slot)) return false;
    try {
      this.backend.removeItem(SLOT_KEY + slot);
      return true;
    } catch {
      return false;
    }
  }

  _readSlot(slot) {
    if (!validSlot(slot)) return null;
    try {
      const saved = JSON.parse(this.backend.getItem(SLOT_KEY + slot));
      return isRecord(saved) ? saved : null;
    } catch {
      return null;
    }
  }

  _read() {
    try {
      const saved = JSON.parse(this.backend.getItem(KEY));
      const data = upgrade(saved);
      if (!data) return {};
      if (saved.version !== SAVE_VERSION || saved.data?.forge?.equipped?.hero) {
        this.data = data;
        this._write();
      }
      return data;
    } catch {
      return {};
    }
  }

  _write() {
    try {
      this.backend.setItem(KEY, JSON.stringify({ version: SAVE_VERSION, data: this.data }));
      return true;
    } catch {
      return false;
    }
  }
}

/** { version, data }를 현재 버전의 data로. 읽을 수 없으면 null */
function upgrade(saved) {
  if (!isRecord(saved) || !isRecord(saved.data) || !Number.isInteger(saved.version)) return null;
  if (saved.version > SAVE_VERSION || saved.version < 1) return null;
  let data = saved.data;
  for (let v = saved.version; v < SAVE_VERSION; v++) data = MIGRATIONS[v](data);
  return splitHeroArmor(data);
}

/**
 * 7E-1 심연 영웅이 입던 원정 방어구(forge.equipped.hero.armor)를 같은 세기의 심연 방어구로 바꿔 입히고 hero 자리를 없앤다.
 * 세이브 버전은 그대로이고 hero 자리가 남은 세이브에서 한 번만 일어난다. 심연 방어구를 이미 입고 있거나 바꿀 수 없으면 원정 가방에 그대로 둔다
 */
function splitHeroArmor(data) {
  const hero = data.forge?.equipped?.hero;
  if (hero === undefined) return data;
  const { hero: _, ...equipped } = data.forge.equipped;
  const forge = { ...data.forge, equipped };
  const old = (Array.isArray(forge.items) ? forge.items : []).find((it) => isRecord(it) && it.id === hero?.armor);
  const item = old && armorFromForge(old);
  const abyss = isRecord(data.abyss) ? data.abyss : defaultAbyss();
  if (!item || abyss.equipment?.armor != null) return { ...data, forge };
  const inventory = Array.isArray(abyss.equipment?.inventory) ? abyss.equipment.inventory : [];
  const uid = Math.max(Number.isInteger(abyss.nextEquipId) ? abyss.nextEquipId : 1, ...inventory.map((it) => (Number.isInteger(it?.uid) ? it.uid + 1 : 1)));
  return {
    ...data,
    forge: { ...forge, items: forge.items.filter((it) => it !== old) },
    abyss: { ...abyss, nextEquipId: uid + 1, equipment: { ...abyss.equipment, armor: uid, inventory: [...inventory, { ...item, uid }] } },
  };
}

/** 불러온 세이브의 항목이 모두 객체인지. 예전 버전을 옮기기 전에 본다 (옮기면서 깨진 항목이 기본값으로 덮이지 않게) */
const sectionsOk = (data) => ['mastery', 'settings', 'progress', 'materials', 'forge', 'raids', 'abyss']
  .every((key) => data[key] === undefined || isRecord(data[key]));

/** 불러온 세이브의 항목을 고친다. 스테이지·재료·대장간은 읽을 수 있는 값만 남긴다 */
function cleanImported(data) {
  const out = { ...data, forge: cleanForge(data.forge), raids: cleanRaids(data.raids), abyss: cleanAbyss(data.abyss) };
  if (data.progress) out.progress = cleanProgress(data.progress);
  if (data.materials) out.materials = cleanMaterials(data.materials);
  if (data.dpsChallenge !== undefined) out.dpsChallenge = cleanDpsChallenge(data.dpsChallenge);
  if (data.missions !== undefined) out.missions = cleanMissions(data.missions);
  if (data.tutorial !== undefined && !Array.isArray(data.tutorial?.done)) delete out.tutorial;
  if (data.menus !== undefined && !Array.isArray(data.menus?.seen)) delete out.menus;
  return out;
}

const validSlot = (slot) => Number.isInteger(slot) && slot >= 1 && slot <= SAVE_SLOTS;

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
