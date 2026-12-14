const KEY = 'tiny-breakers-save';
const VERSION = 1;

/**
 * 판이 끝나도 남는 영구 저장. 항목(section)별로 나눠 담는다.
 * 지금은 'mastery'만 쓰고, 3단계의 재료·제작품·도감도 항목만 추가하면 된다.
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

  _read() {
    try {
      const saved = JSON.parse(this.backend.getItem(KEY));
      return saved?.version === VERSION && isRecord(saved.data) ? saved.data : {};
    } catch {
      return {};
    }
  }

  _write() {
    try {
      this.backend.setItem(KEY, JSON.stringify({ version: VERSION, data: this.data }));
      return true;
    } catch {
      return false;
    }
  }
}

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
