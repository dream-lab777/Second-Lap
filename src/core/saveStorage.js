import { migrateMasteryV1 } from './MasteryTracker.js';
import { cleanProgress, cleanMaterials } from './metaProgress.js';
import { defaultForge, cleanForge } from './forgeLogic.js';

const KEY = 'tiny-breakers-save';
const GAME = 'tiny-breakers';
const MAX_IMPORT_CHARS = 200_000;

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
 */
export const SAVE_VERSION = 3;

const MIGRATIONS = {
  // 1 → 2: 숙련도 기준 변경 (검/방패 타격 수 → 피해량, 마법사 처치 합산, 망치 기준 하향)
  1: (data) => ({ ...data, mastery: migrateMasteryV1(data.mastery) }),
  // 2 → 3: 대장간 항목 추가. 나머지 항목은 그대로 둔다
  2: (data) => ({ ...data, forge: defaultForge() }),
};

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
    const upgraded = upgrade(parsed);
    if (!upgraded) return { ok: false, reason: '지원하지 않는 세이브 버전입니다' };
    const data = cleanImported(upgraded);
    if (!data) return { ok: false, reason: '세이브 내용이 올바르지 않습니다' };
    this.data = data;
    return this._write() ? { ok: true } : { ok: true, warning: '이 브라우저에 저장하지 못해 이번 접속 동안만 유지됩니다' };
  }

  _read() {
    try {
      const saved = JSON.parse(this.backend.getItem(KEY));
      const data = upgrade(saved);
      if (!data) return {};
      if (saved.version !== SAVE_VERSION) {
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
  return data;
}

/**
 * 불러온 세이브의 항목을 검사해 고친다. 숙련도·설정이 객체가 아니면 거절하고,
 * 스테이지·재료·대장간은 읽을 수 있는 값만 남긴다
 */
function cleanImported(data) {
  for (const key of ['mastery', 'settings', 'progress', 'materials', 'forge']) {
    if (data[key] !== undefined && !isRecord(data[key])) return null;
  }
  const out = { ...data, forge: cleanForge(data.forge) };
  if (data.progress) out.progress = cleanProgress(data.progress);
  if (data.materials) out.materials = cleanMaterials(data.materials);
  return out;
}

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
