// 6X 16비트풍 배경음 5곡의 악보. 외부 음원 없이 audio/bgmPlayer.js가 그 자리에서 합성한다
// 한 마디는 16칸(16분음표). lead: '음이름.칸수' (-는 쉼표), chords: 마디마다의 화음 하나
// bass: 칸마다 R 근음, r 한 옥타브 위 근음, 5 다섯째 음 / arp: 화음의 몇 번째 음인지(0~5) / drums: k 큰북 s 작은북 h 하이햇
// order: 토막을 트는 순서. 끝나면 처음으로 돌아간다. wave: 음색 [가락, 화음], gain: 곡마다 맞춘 크기
const REST = '................';

export const BGM_TRACKS = {
  /** 로비·대장간: 모닥불 곁의 느긋한 가락 */
  lobby: {
    bpm: 92, gain: 1, wave: ['pulse25', 'triangle'], order: 'AABA',
    bass: 'R.....R.5...r...', arp: '0.1.2.3.2.1.2.1.',
    drums: { k: 'x.......x.......', s: '....x.......x...', h: '..x...x...x...x.' },
    parts: {
      A: {
        chords: ['F', 'Dm', 'Bb', 'C', 'F', 'Am', 'Bb', 'C'],
        lead: ['c5.4 a4.2 c5.2 f5.4 e5.2 d5.2', 'd5.4 a4.2 d5.2 f5.6 -.2', 'g5.3 f5.3 d5.2 bb4.4 d5.4', 'c5.6 e5.2 g5.4 -.4',
          'a5.4 g5.2 f5.2 c5.4 f5.4', 'e5.4 c5.2 e5.2 a5.6 -.2', 'bb5.3 a5.3 g5.2 f5.4 d5.4', 'e5.4 d5.2 e5.2 c5.6 -.2'],
      },
      B: {
        chords: ['Bb', 'C', 'Am', 'Dm', 'Gm', 'C', 'F', 'F'],
        lead: ['d5.4 f5.4 bb5.6 a5.2', 'g5.4 e5.4 c5.6 -.2', 'c5.4 e5.4 a5.6 g5.2', 'f5.4 d5.4 a4.6 -.2',
          'bb4.2 c5.2 d5.4 g5.4 f5.4', 'e5.2 f5.2 g5.4 c5.6 -.2', 'a5.3 g5.3 f5.2 c5.8', 'f5.12 -.4'],
      },
    },
  },
  /** 원정 전투: 곡괭이질에 맞춘 행진 */
  expedition: {
    bpm: 134, gain: 0.85, wave: ['pulse25', 'pulse50'], order: 'AABB',
    bass: 'R.R.r.R.R.R.r.5.', arp: '0.2.1.2.3.2.1.2.',
    drums: { k: 'x.....x.x.......', s: '....x.......x..x', h: 'x.x.x.x.x.x.x.x.' },
    parts: {
      A: {
        chords: ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'Dm', 'Bb', 'A'],
        lead: ['d5.3 d5.1 a4.2 d5.2 f5.4 e5.2 d5.2', 'a5.6 g5.2 f5.4 d5.4', 'bb5.3 bb5.1 a5.2 f5.2 d5.4 f5.4', 'g5.6 e5.2 c5.4 e5.4',
          'd5.3 d5.1 a4.2 d5.2 f5.4 e5.2 d5.2', 'a5.6 bb5.2 a5.4 f5.4', 'g5.2 f5.2 d5.4 bb4.4 d5.4', 'c#5.4 e5.4 a5.4 -.4'],
      },
      B: {
        chords: ['F', 'C', 'Gm', 'Dm', 'Bb', 'C', 'A', 'A'],
        lead: ['c6.4 a5.4 f5.6 g5.2', 'g5.4 e5.4 c5.8', 'bb5.4 g5.4 d5.6 g5.2', 'a5.4 f5.4 d5.8',
          'd5.2 f5.2 bb5.4 a5.2 g5.2 f5.4', 'e5.2 g5.2 c6.4 bb5.2 g5.2 e5.4', 'a5.6 g5.2 e5.4 c#5.4', 'a5.4 a5.2 a5.2 a5.4 -.4'],
      },
    },
  },
  /** 심연 탐사: 물방울이 떨어지는 어둠 */
  abyss: {
    bpm: 78, gain: 1.05, wave: ['triangle', 'pulse12'], order: 'ABAC',
    bass: 'R.........5.....', arp: '0...2...1...4...',
    drums: { k: 'x.........x.....', s: REST, h: '......x.......x.' },
    parts: {
      A: {
        chords: ['Em', 'Em', 'F', 'F', 'Em', 'C', 'Am', 'B'],
        lead: ['e5.6 g5.2 f#5.8', 'b4.12 -.4', 'a5.6 g5.2 f5.8', 'c5.12 -.4', 'e5.4 g5.4 b5.8', 'a5.4 g5.4 e5.8', 'c5.4 d5.4 e5.6 c5.2', 'd#5.8 b4.4 -.4'],
      },
      B: { chords: ['Am', 'Em', 'F', 'B'], lead: ['-.4 a4.4 c5.4 e5.4', 'g5.6 f#5.2 e5.8', 'f5.6 a5.2 c6.8', 'b5.8 a5.4 f#5.4'] },
      C: { chords: ['Em', 'Em', 'F', 'F'], lead: ['-.16', 'b5.2 g5.2 e5.12', '-.16', 'c6.2 a5.2 f5.12'] },
    },
  },
  /** 숨겨진 마을: 오르골 */
  village: {
    bpm: 84, gain: 1.1, wave: ['bell', 'triangle'], order: 'AABA',
    bass: 'R.......5.......', arp: '0...1...2...1...',
    drums: { k: REST, s: REST, h: 'x.......x.......' },
    parts: {
      A: {
        chords: ['C', 'G', 'Am', 'Em', 'F', 'C', 'Dm', 'G'],
        lead: ['e5.4 g5.4 c6.6 b5.2', 'd5.4 g5.4 b5.8', 'c5.4 e5.4 a5.6 g5.2', 'b4.4 e5.4 g5.8', 'a5.4 g5.2 f5.2 c5.4 f5.4', 'e5.4 g5.4 e5.8', 'd5.2 e5.2 f5.4 a5.4 f5.4', 'g5.8 b4.4 d5.4'],
      },
      B: {
        chords: ['F', 'G', 'Em', 'Am', 'F', 'G', 'C', 'C'],
        lead: ['f5.4 a5.4 c6.8', 'b5.4 a5.2 g5.2 d5.8', 'g5.4 e5.4 b4.8', 'c5.4 e5.4 a5.8', 'a5.2 g5.2 f5.4 c5.8', 'b4.4 d5.4 g5.4 f5.4', 'e5.8 g5.4 e5.4', 'c5.12 -.4'],
      },
    },
  },
  /** 보스전: 쫓기듯 몰아치는 가락 */
  boss: {
    bpm: 160, gain: 0.8, wave: ['pulse25', 'pulse12'], order: 'AABB',
    bass: 'RRr.RRr.RRr.R5r5', arp: '0123210101232101',
    drums: { k: 'x..x..x.x..x..x.', s: '....x.......x.xx', h: 'x.x.x.x.x.x.x.x.' },
    parts: {
      A: {
        chords: ['Cm', 'Cm', 'Ab', 'G', 'Cm', 'Cm', 'Fm', 'G'],
        lead: ['c5.2 c5.2 eb5.2 c5.2 g5.4 f#5.4', 'g5.2 f5.2 eb5.2 d5.2 c5.4 g4.4', 'ab5.4 g5.2 f5.2 eb5.4 c5.4', 'd5.2 eb5.2 d5.2 b4.2 g4.4 b4.4',
          'c5.2 c5.2 eb5.2 c5.2 g5.4 f#5.4', 'c6.4 bb5.2 ab5.2 g5.8', 'f5.2 g5.2 ab5.4 c6.4 ab5.4', 'g5.4 b5.4 d6.4 -.4'],
      },
      B: {
        chords: ['Ab', 'Bb', 'Cm', 'Cm', 'Ab', 'Bb', 'G', 'G'],
        lead: ['eb6.6 d6.2 c6.4 ab5.4', 'd6.6 c6.2 bb5.4 f5.4', 'c6.4 g5.4 eb5.4 g5.4', 'c6.2 c6.2 g5.2 g5.2 eb5.4 c5.4',
          'ab5.4 c6.4 eb6.4 c6.4', 'bb5.4 d6.4 f6.4 d6.4', 'g5.2 ab5.2 g5.2 f5.2 g5.4 b5.4', 'd6.4 d6.2 d6.2 g5.4 -.4'],
      },
    },
  },
};

/** 배경음 재생 수치 */
export const BGM = {
  fadeSec: 0.4, // 곡이 바뀔 때 겹쳐 넘어가는 시간
  aheadSec: 0.7, // 이만큼 앞까지 미리 예약한다 (전투가 잠깐 버벅여도 끊기지 않게)
  tickMs: 120,
  level: 0.62, // 볼륨 100%일 때의 전체 크기
  echo: { sec: 0.23, feedback: 0.28, wet: 0.22 },
  voices: { lead: 0.17, arp: 0.055, bass: 0.2, kick: 0.34, snare: 0.13, hat: 0.045 },
};
