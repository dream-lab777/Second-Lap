# 소인국 해체단 프로젝트 현황

Gemini 리뷰와 다음 작업자(집 PC의 Claude) 인계용 요약. 매 단계가 끝날 때마다 갱신한다. 유닛·몬스터·유물·숙련도 수치 전체는 `docs/GDD.md`에 있다.

- 기준일: 2026-12-28
- 현재 단계: **MVP 6M단계 구현 완료 (심연 폭 확장과 화면 밖 컬링, 프롤로그 3컷, 고대 석판 10편과 탐사 일지, 숨겨진 마을 3곳). 세이브 v7 그대로**
- 이전 단계: **MVP 6L단계 구현 완료 ([부대 · 장비] 페이퍼돌 통합 화면, 룬 1클릭 장착, 장착 무기가 손에 보이는 외형 분리, 소켓 없는 방어구 8종). 세이브 v7**
- 이전 단계: **MVP 6K단계 구현 완료 (전투 HUD를 도트 아이콘 칸으로 교체, 바닥에 떨어지는 실물 드롭 16종, 희귀 드롭 섬광·빛기둥·배너·효과음). 규칙·밸런스 변화 없음. 세이브는 v6 그대로**
- 이전 단계: **MVP 6J단계 구현 완료 (난이도 전면 재조정: 원정 보스 패턴·스테이지 곡선·토벌전, 심연 보스 체력과 몰아치기 저항, 심연 벤치마크 스크립트)**
- 이전 단계: **MVP 6H단계 구현 완료 (제작 폐지와 드롭 장비, 룬 12종·3합성·사용 레벨, 히든 룬워드 힌트 도감과 등급 비례, 레벨 50 만렙·회차 특성 5번, 윤회의 정수 분리). 세이브 v6**
- 이전 단계: **MVP 6G단계 구현 완료 (원정 보스 2종·심연 Act 보스 3종·히든 보스 3종 패턴 다변화, 심연 보스 체력 50% 이하 2페이즈). 세이브는 v5 그대로**
- 이전 단계: **MVP 6F단계 구현 완료 (대장간·로비 RPG 비주얼, PC 1024px 이상 3단 올인원 화면, 심연 이동 방향 조준과 방향키 단축키, 발밑 방향 화살표). 규칙·밸런스 변화 없음. 세이브는 v5 그대로**
- 로드맵: [docs/ROADMAP.md](docs/ROADMAP.md) (v0.8 기준선, v0.9~v1.3+ 패치 계획, 확장성 원칙)
- 작업 브랜치: `tiny-breakers` (이전 게임 "팩션 워즈"는 `archive/faction-wars`에 보관)
- 테스트: 단위 테스트 637개, `npm test`와 `npm run build` 통과

## 폴더 트리

```
Second-Lap/
├─ CLAUDE.md, GEMINI.md, PROJECT_CONTEXT.md, DEVLOG.md, README.md
├─ docs/GDD.md               기획서 (로비와 대장간 10장, 4.5A 맵·포탑·합체·토벌전 11장, 4.5B 도트·체험형 대장간 12장, 4.5C 원정 폴리싱 13장, 5단계 심연 탐사 14장(5A 확정·5B·5C 골격), 로드맵 15장)
├─ docs/ROADMAP.md           개발 로드맵 (목표 플레이타임, 버전별 계획, 확장성 원칙)
├─ docs/handoff.md           Claude와 Gemini 연락장
├─ scripts/simulate.mjs      난이도 시뮬레이션 (node scripts/simulate.mjs [판 수] [구역] [쉼표 필터]). 구역: target(목표 승률)·abyss(심연 보스)·base·ab·raid·c5·el·mastery·all
├─ scripts/simulateAbyss.mjs 6J 심연 보스 벤치마크
├─ scripts/build-assets.mjs  6C 원본 그림 assets-raw/(커밋 안 함) → public/assets/ (배경 투명화, 6D 갇힌 흰 배경·옅은 테두리 제거와 도트 격자 줄이기, 프레임 자르기, 발 기준점 맞춤, webp, manifest.json). npm run assets:build
├─ scripts/subset-font.mjs   6C 갈무리11 서브셋 (KS X 1001 한글 2,350자 + 소스에 쓰인 글자). npm run fonts:build
├─ public/assets/            화면 그림 ui/ 5장, 2프레임 시트 sprites/ 44장, 6D 아이콘 icons/ 10장(48×48)과 6K HUD·스킬 아이콘 24장(64×64), 6K 드롭 drops/ 16장(64×64), 6L 빈손 몸통 sprites/{unit,abyss}_base_* 9장·손 무기 weapons/ 20장·방어구 armors/ 8장, 6M 마을 village/ 8장, 6E 지형 타일 tiles/ 36장(64×64), manifest.json
├─ public/fonts/             6C 서브셋 글꼴 2종과 라이선스
├─ index.html, vite.config.js(phaser 청크 분리), package.json
├─ src/
│  ├─ main.js                도트 글꼴과 그림 목록을 읽은 뒤 Phaser 시작(pixelArt, 타이틀·로비만), 화면 크기 대응
│  ├─ hud.css                6K 전투 HUD: 아이콘 칸, 초상화 체력 막대, 코어 게이지, 인벤토리 칸, 희귀 배너, 작은 화면 배치 (style.css·lobby.css 뒤에 읽는다)
│  ├─ style.css              UI 스타일, 도트 UI 테두리(계단 모서리·안쪽 그림자), 화로·모루 창
│  ├─ data/
│  │  ├─ balance.js          블록(층 구분 layer, 포탑 블록, 동력 수정), 기본 보급, 소환 비용·하한, 희귀도(확률·체력·피해·공격 속도 배율), 3합체, 저장 슬롯 수, 스탯 한계, 목표 선택, 전투 공통 수치
│  │  ├─ weapons.js          유닛 4종과 소환 확률, 에픽·전설 특수 능력 8종(abilities)
│  │  ├─ monsters.js         몬스터 10종(6I 특성 포함) + 보스 2종, 테마별 둥지 풀(NEST_POOLS), 준보스(SUB_BOSSES)
│  │  ├─ mastery.js          숙련도 지표(gains)와 10레벨 기준, 특성, 세이브 1 기준(마이그레이션용)
│  │  ├─ relics.js           유물 20종, 설명 문장, 등급 ★1~★5 배율·확률, 상점 가격
│  │  ├─ stages.js           덩어리 모양, 맵 크기 25/31/35, 실루엣 6종, 코어 힌트, 테마 4종과 기믹, 스테이지 배율, 보스 등장 규칙, 보스 토벌전 2종과 레이드 페이즈(RAID_PHASES, 보스별 phase)
│  │  ├─ turrets.js          레이저 포탑 (체력 배율, 사거리, 조준, 간격, 피해, 파괴 연쇄)
│  │  ├─ materials.js        재료 8종 + 룬 추출석, 드롭 표
│  │  ├─ runes.js            6H 룬 12종과 무기 히든 룬워드 8종
│  │  ├─ growth.js           6H 룬·젬 공통 성장(등급 이름·색, 3합성, 사용 경험치, 룬워드 등급 배율)
│  │  ├─ crossDrops.js       6I 원정↔심연 양방향 드롭 확률
│  │  ├─ gearDrops.js        6H 장비 희귀도 4단계, 스테이지 구간별 확률, 드롭 자리
│  │  ├─ forge.js            무기 64종 매트릭스, 부적 10종, 강화·분해 규칙, 이펙트 Tier, 체험형 대장간(FORGE_RITUAL)
│  │  ├─ elements.js         6B 5속성(물리·화염·빙결·번개·심연): 이름·색·아이콘·한 줄 설명·특징 수치, 대장간 주재료 → 속성 규칙, 옛 이름 호환 (상성 표 없음)
│  │  ├─ abyssBalance.js     심연: 지도(폭·청크·굴·광맥·보스방), 타일 6종, 깊이 강화, 시야, 레벨, 6스탯, 포획 상한, 영웅·대시, 죽음·환생, 정수 특성, 젬 레벨, 드롭, 5B 상자 3등급·상인·포탈·상호작용 거리·벽 우회·장비 드롭
│  │  ├─ abyssEquipment.js   심연 장비 3칸, 희귀도 4단계, 생성·분해 규칙, 특수 접사 6종, 베이스 21종, 상인 소모품 2종 (5B)
│  │  ├─ abyssClasses.js     심연 직업 5종(견습 굴착꾼, 기사, 대마법사, 대지파괴자, 숨은 공허파괴자): 기본 공격, 스킬 보정, 전직 조건
│  │  ├─ abyssSkills.js      액티브 젬 10종(6A 6종), 보조 룬 16종(희귀 10, 6A는 적용 태그 appliesTo), 태그 이름, 6소켓 규칙, 히든 스킬 룬워드 17종(효과·힌트), 6A 안전 상한(ABYSS_SKILL_LIMITS)
│  │  ├─ abyssStory.js       프롤로그 3컷, 고대 석판 10편, 마을 사람·이정표 대사 (6M)
│  │  ├─ abyssVillages.js    숨겨진 마을 3곳 위치·배치·선물, 샘의 축복 3종, 캠프 상인 값, 석판 확률·보상 (6M)
│  │  ├─ abyssMonsters.js    심연 몬스터 8종(포획 기본 확률, 펫·유물 메타), 청크 배치, Act 보스 3종, 히든 보스 3종과 반사 수정 (5B)
│  │  ├─ abyssControls.js    6F 심연 PC 단축키 표와 HUD 키 이름
│  │  └─ abyssStages.js      Act 1~3 (이름, 깊이, 보스, 지역 재료), 끝없는 심연, 차원 석실 이름
│  ├─ core/                  순수 로직 (Phaser 없음)
│  │  ├─ GameState.js        한 판의 상태, 틱 진행, 전투, 유물, 보스, 기믹, 포탑, 코어 힌트, 특수 능력, 3합체, 토벌전(페이즈·동력 수정·보호막·그로기), 전리품, 승패, 이벤트 발행
│  │  ├─ Turret.js           포탑 한 기의 상태 (블록에 붙은 조준·쿨타임)
│  │  ├─ statCalculator.js   최종 스탯 (무기+숙련도+유물 등급+장비+기믹+5C 심연 아티팩트+6B 속성 피해·공속), 판 전체 스탯, 유물 등급 확률
│  │  ├─ elementEffects.js   6B 속성 순수 함수: 무기·장비·스킬 속성 배정, 물리·번개·심연 배율, 보호막 관통, 적중 세기(소폭발·보호막), 화상·감속 수치
│  │  ├─ inputGate.js        6B 입력 보조 (DOM 없음): 손가락 독점 PointerOwner, 같은 동작 이중 발동 막기 ActionGate, 키보드 click 판별
│  │  ├─ abyssHero.js        5C 원정 [심연 영웅 소환]: 심연 프로필 → 원정 병종 틀·체급(전설 ×1.5~3.0)·Q/E 광역 스킬 요약 (6A: 새 모양을 지속 타수 배율로 환산 expeditionBurst)
│  │  ├─ stageProgress.js    스테이지 번호 → 테마, 배율(5C: 21스테이지부터 복리 stageScaling), 보스, 맵 크기·실루엣(mapLayout), 토벌전 정보·해금
│  │  ├─ metaProgress.js     판 바깥 진행: 최고 스테이지, 재료 보유량 정리·합산, 토벌전 기록
│  │  ├─ MasteryTracker.js   숙련도 점수 누적과 레벨 계산, 세이브 1 → 2 숙련도 변환
│  │  ├─ saveStorage.js      브라우저 영구 저장, 버전 마이그레이션(v6), 내보내기·불러오기 검증, 저장 슬롯 3개
│  │  ├─ forgeLogic.js       대장간 순수 로직: 강화·소켓·추출·룬 합성·분해·일괄 분해·장착 명령, 룬 효과와 룬워드, 전리품 넣기, 세이브 정리
│  │  ├─ growth.js           6H 사용 경험치·3합성 순수 함수
│  │  ├─ gearDrops.js        6H 장비·룬 드롭 굴리기 순수 함수
│  │  ├─ crossDrops.js       6I 양방향 드롭 굴리기 순수 함수
│  │  ├─ monsterTraits.js    6I 몬스터 특성(원거리 탄·돌진·보호막·독·둔화·죽음 폭발)과 준보스 만들기
│  │  ├─ forgeRitual.js      체험형 대장간 진행 (모루: 3번 두드리기 / 건너뛰기)
│  │  ├─ Mover.js            소인과 몬스터의 공통 이동
│  │  ├─ Unit.js, Monster.js, Projectile.js
│  │  ├─ BlockGrid.js        블록 격자, 노출·힌트 판정, 피해와 매장물 보호, 판 도중 블록 놓기(placeBlock)
│  │  ├─ stageGenerator.js   실루엣 덩어리 생성(연결·도달 보장, 동굴, 숨은 코어), 유물·둥지·포탑 배치, 토벌전 경기장
│  │  ├─ targeting.js        다음에 칠 블록 선택 (포탑 우선·포탑 사거리 회피)
│  │  ├─ pathfinding.js      굴을 따라 걷는 길찾기
│  │  ├─ commands.js         전투 명령(MERGE 포함) + 대장간 명령 (ENHANCE, SOCKET_RUNE, EXTRACT_RUNE, MERGE_RUNE, DISMANTLE, BULK_DISMANTLE, EQUIP, UNEQUIP)
│  │  ├─ bossSkills.js       6G 원정 보스: 지진 강타·암석 껍질·레이저 스윕·진드기 증원, 집결 핑 대피
│  │  ├─ rng.js              시드 고정 난수
│  │  └─ abyss/              심연 탐사 순수 로직 (MVP 5A·5B)
│  │     ├─ AbyssMap.js      무한 청크 지도(시드 생성, 굴·광맥·보스방·관문), 타일 피해, 3단계 안개와 시야 갱신, 5B 오브젝트 배치(상자·상인·포탈, 별도 시드라 지형은 5A와 같음)
│  │     ├─ AbyssState.js    한 판: 50ms 틱, 이동·충돌·대시, 기본 공격·채굴, Q/E 스킬(부채꼴·투사체·원·회전, 폭발·연쇄·메아리), 몬스터 AI(BFS 벽 우회), 보스(예고 강타·소환), 경험치·레벨업, 드롭, 이벤트,
│  │     │                   5B 상호작용([F] 상자·상인·포탈), 상점과 정수 장부, 소모품, 차원 석실 진입·후퇴, 히든 보스 패턴(강타·탄막·반사 수정·돌진·용암 장판), 장비 즉시 보관
│  │     ├─ abyssEquipment.js 심연 장비 생성(rollAbyssEquipment)·이름·분해 값·세이브 정리(cleanAbyssEquipment)·장착 효과 합계·가방 넣기(넘치면 잠기지 않은 가장 낮은 장비 자동 분해, 5C 잠금) (5B)
│  │     ├─ abyssPets.js     5C 포획 기록·펫 레벨·동행 칸·펫 유틸 합계·원정 아티팩트(artifactBonus)·소환권 (순수 함수)
│  │     ├─ AbyssPet.js      5C 동행 펫 AI: 따라오기·8칸 순간 이동·공격(근접·원거리·벽 통과 추적·폭발·둔화)·채굴(두더지 앞·아래 우선)·골렘 어그로·부활
│  │     ├─ DimensionArena.js 차원 석실 19×19 폐쇄 지도 (AbyssMap과 같은 모양의 읽기 함수, 안개 없음, 부서지지 않음) (5B)
│  │     ├─ abyssSkillEngine.js  소켓 링크 규칙(1개 → Q 5칸, 2개 → 3+3, 3개째 막힘), 룬워드 판정, 스킬 최종 수치(보조 룬·젬 레벨·직업 보정, 6A 적용 태그·효과 없는 룬 inert·새 메커니즘 수치)
│  │     ├─ keyInput.js      6F 키 → 동작·이동 벡터, 누르고 있는 공격 키 묶음(HoldSet) (DOM 없음)
│  │     ├─ abyssBosses.js   6G 심연 보스: 패턴 선택기(시드 RNG·연속 방지·거리 가중치), 2페이즈, 패턴 16종, 장판(용암·거미줄·불길·연결 빔)
│  │     ├─ abyssSkillActions.js 6A 스킬 동작: 소환물(분신·톱날, 8개 상한), 점멸 난타(착지 안전·12연쇄), 연쇄 번개(감전), 운석(예고·화염 장판), 흡인, 파쇄 폭발
│  │     ├─ abyssProfile.js  세이브 abyss 기본값·정리, 경험치·레벨, 최종 스탯(장비 포인트·접사·소모품 포함), 포획 공식, Act 정보, 거점 명령(윤회 트리·회차 특성·젬 합성·소켓·전직·환생·장비 장착·해제·분해·재굴림), v5 → v6 변환, 죽음 페널티와 정산
│  │     └─ abyssCommands.js 탐사 중 명령 (MOVE, AIM, ATTACK, SKILL, DASH, RETURN, 6H CHOOSE_PERK, 5B INTERACT, ENTER_PORTAL, BUY, CLOSE_SHOP, 장비 장착·해제·분해, 5C 장비 잠금·펫 장착·해제, 핫픽스 소켓 끼우기·빼기·맞바꾸기·6H 젬 합성, 6A HOLD_AUTO_CAST)
│  ├─ scenes/LobbyScene.js   로비: 출격, 대장간 명령 적용·저장, 심연 거점 명령, 설정
│  ├─ scenes/AbyssScene.js   심연 탐사: 키보드·마우스·터치 입력을 명령으로([F] 상호작용), 따라가는 카메라, 이벤트 → 연출·효과음, 판 끝 정산·저장(판 시작 재료 기준이라 여러 번 해도 같음), 화면이 가려지면 임시 정산
│  ├─ scenes/lazyScenes.js   6C 전투·심연 장면을 출격할 때 읽어 시작 (startLazy, prefetchScenes)
│  ├─ scenes/sharedSave.js   두 장면이 함께 쓰는 SaveStorage
│  ├─ scenes/GameScene.js    입력, 화면 조립(장착 장비 반영), 이벤트를 연출·효과음으로 변환, 판 종료 시 저장, 로비로
│  └─ view/                  CameraControl(맵 끌기·확대), VfxManager(합체·포탑 조준·광선·특수 능력), ImpactThrottle, LumpView(테마 색·수복·코어 위장·나침반), UnitView(flipX·바운스·lunge·희귀도 배지), MonsterView(flipX·바운스·보스 오라), RaidView(동력 수정 연결선·보호막·그로기 별),
│                            ProjectileView, HealthBarView, EffectsView(지열 분출·수복 빛), RallyView,
│                            HudView(스테이지·보스 바·유물 등급·합체 바·피해 숫자 토글·결과·로비로), gearArt(6F 장비·룬 도트 아이콘)·forgeHtml(6F 장비 카드·프리뷰·룬 소켓·증감 표), LobbyView(로비 DOM 5탭·토벌전·저장 슬롯·파일),
│                            DamageNumberView(피해 숫자 풀), LootView(재료 드롭 → HUD 비행, 파편 조각 → 파편 HUD),
│                            ForgeRitualView(모루 창), forgeArt(모루·망치 도트), pixelArt(도트 그림 도구), fonts(갈무리 글꼴),
│                            SoundManager(대장간 소리 6종, 5B 상자 팡파르·동전·차원 이동), SoundThrottle, textures(도트 텍스처, 병종 실루엣, 동력 수정), theme(PIXEL, FORGE_VIEW, RAID_VIEW, MOTION, ABYSS_VIEW),
│                            AbyssWorldView(심연 타일 풀·균열·안개·영웅·몬스터·탄·보스 예고, 5B 상자·상인·포탈·돌진 띠·용암 장판, 차원 석실로 지도 교체),
│                            AbyssHudView(체력·경험치·깊이·전리품·Q/E/대시·조이스틱·스탯/스킬·지도·결과 창, 5B [F] 안내 버튼·상점 창·포탈 확인 창·장비 칸·지도 아이콘),
│  │  ├─ DialogueBox.js      도트 대화창: 프롤로그 컷, 석판·이정표·마을 사람 대화, 축복 고르기 (6M)
│                            abyssTextures(심연 타일, 5C 몬스터 8종 16×16 도트, 5B Act 보스 3·히든 보스 3·반사 수정·상자 3등급 열림/닫힘·상인·포탈), abyssBoardHtml(스탯·장비 3칸과 가방·5C 펫 & 아티팩트 HTML, 로비와 HUD 공용), SkillBoardUI(핫픽스: 끌어 놓는 6소켓 보드, Pointer Events, 로비와 Tab 창 공용, 6A 태그 뱃지·룬워드 도감),
│                            6C: assetLoader(manifest 읽기·검사, 시트 등록, SheetPose, 없으면 null → 코드 도트), quality(그래픽 품질, 파티클 예산), TitleView(타이틀), AmbientFx(배경 불씨·반짝임 캔버스),
│                            6K: dropArt(id → 드롭 그림·이펙트 등급·이름·결과 칸, 유물·특성·스킬 아이콘 짝짓기), DropView(포물선·튕김·머묾·흡수, 원정과 심연 공용), RareBanner(희귀 배너와 화면 가장자리 빛),
│                            petArt(5C 몬스터 도트 → 도감 아이콘 이미지), numberFormat(5C 피해 숫자 k/M 축약)
└─ tests/core/               BlockGrid, GameState, combat, statCalculator, summonShop, saveStorage, stage3, forge, stage45a, forgeRitual, stage45c, stage6c(그래픽 품질·세이브 왕복·manifest 폴백·커밋한 그림·시트 자르기), stage6d(새 그림·아이콘·폴백·룬 설명·시트 다듬기), stage6e(지형 타일·잡몹·포탑 목록, 심연 타일 고르기, 폴백, 별표 덮기), stage6h(v6 마이그레이션·드롭 장비·룬 성장·히든 룬워드·회차 특성·환생), stage6i(원정 몬스터·준보스·양방향 드롭·소환권), stage6k(아이콘·드롭 목록, 아이템 → 그림, 이펙트 등급), stage6l(세이브 v7, 룬 1클릭 장착·교체, 손 무기 그림, 방어구), stage6m(층별 폭, 숨겨진 마을 안전 구역·샘·상인, 석판 10편, 이야기 세이브) 단위 테스트
   └─ abyss/                 abyssSave(v4 → v5·슬롯·파일), skillBoard(링크·룬워드·수치), abyssProgress(포획·경험치·보스·죽음·환생·지도·안개·스킬), abyss5b(장비·세이브 호환·상자·상인 장부·포탈·히든 보스·BFS ㄱ자 굴),
                             abyss5c(포획·펫 레벨·세이브 정리·펫 명령·동행 AI·펄스·소환권·아티팩트·영웅 소환·보정 5건), gemLevel(젬·보조 룬 레벨 수치·설명·미리보기), abyssHotfix(즉시 정지·6B 자유 이동·코너 슬립·채굴 ±10° 히스테리시스·마우스 붓질 채굴·소켓 맞바꾸기·탐사 중 보드),
                             abyss6a(데이터·세이브 v5 호환·룬워드 12종·Q/E 동시 각성·직업 태그·액티브 6종·보조 8종·상한 48/8·드롭·룬워드 고유 효과·원정 영웅 호환),
                             abyss6b(손가락 독점·이중 발동 막기·무기 64종/장비 21종/스킬 속성 배정·[무기] 계승·상성 0·5속성 특징·세이브 v5 무손실). 모두 합쳐 438개
```

## 구현 완료 기능

**1단계**
- 판마다 모양이 다른 25×25 덩어리, 노출된 블록만 공격, 자동 채굴, 집결 핑 (PC, 터치)
- 타격 동작, 블록 흔들림, 균열, 파편 파티클, 클리어와 재시작

**2단계**
- 유닛 4종과 체력, 마법사 투사체, 중층 유물 3개와 둥지 5개, 몬스터 2종의 추격과 공격
- 유물 3택 1 (고르는 동안 일시정지), 기본 보급 (초당 파편 0.5), 패배 화면
- 무기별 타격 이펙트와 이펙트 등급 1~4, 대장간 확장 훅 `equipment`

**2.5단계**
- 랜덤 소환과 희귀도 4단계, 유물 뽑기 상점과 중첩, 영구 숙련도 10레벨, 마법사 이펙트 완화

**3단계**
- 숙련도 균형: 검/방패는 몬스터에게 준 피해, 마법사는 블록 + 처치×5, 망치 기준 하향. 예전 세이브는 레벨을 유지한 채 변환
- 스테이지 1~10+: 번호 진행, 최고 스테이지 영구 저장, 결과 화면 [다음 스테이지]/[현재 스테이지 재도전]
- 덩어리 테마 4종 순환과 기믹: 빙결 [한기], 고대 기계 [자가 수복], 화산 [지열 분출]. 테마별 블록·바탕 색
- 보스 2종: 5·15·25 골렘, 10·20·30 수호자+골렘. 코어 옆 블록이 처음 노출될 때 등장, 잡지 않아도 클리어 가능, 처치 시 전용 재료·룬 확정. 큰 몸집, 오라, 상단 보스 체력 바, 범위 공격 충격파
- 유물 20종 (병종별 3 × 4 + 공통 8), ★1~★5 등급과 등급별 수치·테두리 색, 스테이지·뽑은 수에 따라 높은 등급 확률 상승
- 재료 14종 드롭과 영구 저장, 결과 화면에 이번 판 획득량과 총 보유량
- 숙련도 창의 세이브 내보내기(복사)·불러오기(검증 후 적용)
- Web Audio 합성 효과음 18종, 동시 재생 제한(최대 14)과 같은 소리 간격 제한, 오른쪽 위 음소거 버튼(저장됨)

**4.5C단계**
- 희귀도 개편: 일반 78% / 고급 17% / 에픽 4.5% / 전설 0.5%. 체력·피해·공격 속도 배율을 따로 둔다 (아래 핵심 수치). '영웅' 등급 이름을 '에픽'으로
- 3합체가 확실히 이득: 위 단계 1명이 아래 단계 3명보다 체력·초당 피해 약 1.2~1.3배. 대신 소환 1명 15 → 26 (할인 하한 8 → 14)
- 황금 혈통 유물이 새 확률표를 따른다: 에픽 +1.5%p, 전설 +0.25%p
- 시뮬레이션 A/B 모드 (`node scripts/simulate.mjs 50 ab`): 합체 안 함 vs 적극 합체, 스테이지 5/10/20
- 보스 토벌전 레이드: 체력 75/50/25%마다 페이즈 파편 + 동력 수정 2개. 수정이 남아 있으면 보스 받는 피해 -40%(점선 에너지 연결선, 청록 보호막 고리). 수정은 구조물(곡괭이·망치로 캠), 사거리 안 소인은 수정 우선, 수정에 집결 핑을 찍으면 모두 몰려감(마법사 포함). 모두 부수면 3초 그로기(정지, 받는 피해 +50%, 보너스 파편, GROGGY 꼬리표·별·효과음)
- 파편 보상이 들어오면 파편 조각이 파편 HUD로 날아가 통통 튄다. 효과음 4종 추가(페이즈, 수정 솟음, 수정 파괴, 그로기)
- 도트 가독성: 소인·몬스터·보스는 회전 대신 좌우 반전(flipX). 걸음 바운스(개체마다 박자 다름)와 착지 찌그러짐, 공격 시 대상 쪽으로 lunge. 투사체·레이저·베기는 그대로 회전
- 병종 머리 실루엣(곡괭이 등불, 검 깃털, 마법 뾰족 모자, 망치 뿔)과 머리 위 희귀도 마름모 배지(1~3개)
- GDD 14장에 5단계 심연 탐사 골격(5A 액션·성장, 5B 탐험 보상, 5C 수집). 코드는 없음

**4.5B단계**
- Phaser `pixelArt: true` (번짐 없음, 좌표 반올림). 모든 텍스처를 코드로 찍은 도트 그림으로 다시 만들었다. 이름과 화면 크기는 그대로
  - 블록 16×16 도트 ×3 무늬(왼쪽·위 밝은 면, 오른쪽·아래 그늘), 균열 3단계
  - 소인 몸통 10×10(병종 색 모자, 바라보는 쪽 눈) + 도구 4종 → 화면에서 약 16×16 도트
  - 진드기 15×13, 딱정벌레 28×24, 골렘 32×32, 수호자 36×36 도트. 포탑, 힌트 무늬, 깃발, 이펙트도 도트
- 전투 배속(4.5B 보완): 오른쪽 버튼으로 1·2·3배 순환, 저장됨. core 틱 규칙은 그대로이고 프레임당 시간만 곱한다 (`GAME_SPEEDS`, `settings.gameSpeed`)
- 전투 맵 조작(4.5B 보완): 한 손가락·마우스 끌기로 이동, 두 손가락·휠로 확대(맞춤 배율 0.8~3.5배), 짧게 누르면 집결. 맵 맞춤은 위 이름표와 아래 합체 줄 자리를 비운다. 모바일 합체 줄은 한 줄·옆으로 밀기 (`view/CameraControl.js`, `CAMERA_VIEW`)
- 도트 한글 글꼴 갈무리11 (npm `galmuri`, SIL OFL 1.1, 보통·굵게 woff2만 묶음). 글꼴을 읽은 뒤 게임 시작(최대 2.5초 대기). 피해 숫자도 같은 글꼴
- 도트 UI: 모든 둥근 모서리 제거, 버튼·카드·알림에 계단 모서리(clip-path)와 안쪽 그림자, 칸으로 끊기는 진행 막대
- 체험형 대장간 (판정은 그대로, 결과 전에 닫으면 재료를 쓰지 않음)
  - 화로 제작: 재료 칩을 누르거나 화로로 끌어 넣기(마우스·터치 공통) → 화로를 눌러 불 지피기 → 1.2초 녹이기 → 제작
  - 모루 강화: 3번 두드리기(클릭·터치·스페이스, 깡 소리가 점점 높아짐, 불똥·의성어) → 띠링(성공·대성공) / 퍽(실패). [한 번 더]로 이어서 강화
  - [바로 결과]로 건너뛰기. 효과음 6종 추가(재료 투입, 불, 깡 3단, 띠링, 퍽)

**4.5A단계**
- 맵 크기 25 / 31(5·15·25…) / 35(10·20·30…)와 카메라 자동 맞춤. 실루엣 6종 순환(둥근 바위, 보물 상자, 십자 유적, 수정 군집, 빈 동굴, 석상·모루). 블록 연결·코어 도달을 검사하고 실패하면 다시 생성(최대 30번)
- 빈 동굴의 막힌 빈 공간은 바깥과 이어지기 전까지 걸어 들어갈 수 없다 (`sealedCells`)
- 코어 3×3이 중층 깊은 곳 무작위 위치. 드러나기 전 암석으로 위장, 드러나면 빛과 알림. 4칸 안을 파면 2.5초마다 나침반 펄스(금빛·청록)
- 레이저 포탑 1~2 / 2~3 / 4~5기: 매장 보호, 노출 뒤 0.5초 붉은 조준선 → 광선, 검/방패 우선 공격, 파괴 시 1칸 연쇄 피해·파편·재료 확정
- 희귀도 일반 72% ×1 / 고급 21% ×1.35 / 영웅 6% ×1.75 / 전설 1% ×2.4 (흰·초록·보라·금). 황금 혈통 영웅 +2%p·전설 +0.5%p
- 3합체: 같은 병종·등급 3명 → 한 단계 위 1명. 화면 아래 합체 바(병종별 [합체 ×N]과 [일괄 합체]), 모이는 연출과 효과음
- 특수 능력 8종 (영웅: 고속 연타, 회전 베기, 이중 영창, 충격파 강화 / 전설: 균열 파쇄, 지휘관 오라, 연쇄 폭렬, 대지 강타). 전설은 영웅 능력도 쓴다
- 재료 드롭: 그 자리에서 아이콘이 튀어 오른 뒤 오른쪽 위 재료 HUD로 포물선 비행, 숫자 통통
- 피해 숫자: 풀 60개, 같은 대상 120ms 합치기, 강타는 크고 노랗게. 설정 체크박스와 전투 중 `123` 버튼, 저장됨
- 보스 토벌전 2종 (골렘: 5스테이지 첫 클리어 후, 수호자: 10스테이지 첫 클리어 후). 19×19 경기장, 보스 즉시 등장, 호위 포탑 2기, 바깥 암석 고리. 확정 보상(보스 부산물 1~2, 룬 추출석, 심연 룬). 스테이지 진행과 별개
- 저장 슬롯 3개(저장·불러오기·삭제, 저장 시각·최고 스테이지·장비 수 카드)와 파일로 저장/파일에서 불러오기(.json). 예전 문자열 백업 호환. 세이브 v4

**4단계**
- 베이스캠프 로비가 첫 화면. 상단 바(재료·룬·추출석, 최고 스테이지, 설정, 음소거)와 5탭: 원정 출격(1~최고 스테이지 선택과 미리보기), 대장간(제작/보유 장비), 장비 & 숙련도(병종별 무기·부적 장착, 장착 전후 스탯 표와 이펙트 Tier), 도감(74종, 힌트 해금), 심연 탐사(준비 중)
- 전투 화면 아래 [로비로] (판 도중이면 두 번 눌러 확인), 결과 화면 [로비로]
- 무기 64종 (틀 4 × 지역 주재료 4 × 부산물 4), 부적·인챈트 10종. 제작 시 소켓 1~3개 뽑기, 처음 만든 조합은 "새 조합 발견!"
- 룬 6종 소켓 장착(무료)과 추출(룬 추출석 1개). 룬워드는 6단계
- 강화 +1~+10: 단계별 성공률, 대성공 +2(+8에서는 10%로 +10), 실패 시 파괴 없이 실패 보너스 +10%p 누적. 강화 1단계당 기본 스탯 +15%
- 분해: 제작 재료 55% + 강화 재료 30% 회수, 보스 부산물은 심연 룬 1개로. 룬 박힌 장비 경고, 장착 중이면 해제 후 분해
- 장비 이펙트 Tier 3~4 연출: 망치 삼중 충격파·균열 자국·팝, 마법사 연쇄 폭발(눈부심 제한 유지), 곡괭이 파쇄 섬광·파편, 검 넓은 호
- 대장간 효과음 2종(모루, 강화 실패), 대성공 연출
- 드롭 보정: 클리어 테마 룬 40% → 60%, 유물 블록 테마 룬 15%, 룬 추출석(보스 처치 확정, 보스 없는 스테이지 클리어 15%)
- 세이브 v3 (`forge` 추가), 불러오기 시 항목별 검증
**5A단계: 심연 탐사 코어**
- 로비 5번 탭 열림. 거점: 레벨·직업·정수·기록 요약, 체크포인트 Act 고르고 출격, 6스탯 배분(+1·+5), 6소켓 스킬 보드(소켓 고르고 젬 넣기·빼기, Q/E 링크 색, 룬워드 표시), 젬 가방과 정수 레벨업, 전직소(조건 진행도, 숨은 직업 가림), 정수 특성 6종(3종은 5B·5C 잠김), 환생([전직 유지] / [전직 초기화 + 무료 스탯 리셋])
- 탐사: 영웅 직접 조작(WASD·방향키·이동 방향 조준(6F, 마우스 조준은 설정)·마우스 누르기 채굴·Q/Z·E/X 스킬·Shift/C 대시·Space/J 공격·M 지도·Tab 창 / 모바일 조이스틱·공격·Q·E·대시), 따라가는 카메라, 무한 청크 지도(굴·암석·단단한 암석·금맥·수정맥·보스방·관문), 3단계 안개, 전체 지도 창(끌어서 이동), 균열 표시
- 6스탯·경험치(채굴·처치·보스·광맥)·자동 레벨업, 탐사 중 스탯 배분, 포획 공식 min(0.95, 기본 × (1 + 포획/100))
- 스킬: 액티브 4종(부채꼴·투사체·원·회전), 보조 룬 8종(폭발·연쇄·메아리 포함), 숨은 룬워드 3종(유성 폭격·대지 붕괴·칼날 폭풍), 직업 보정(기사 보호막, 대마법사 투사체 +1·대기 -15%, 대지파괴자 타일 반경 +1, 공허파괴자 전체 강화)
- 몬스터 8종(근접·원거리·땅파기·벽 통과·둔화), Act 보스 3종(예고 원 강타·소환), 보스 처치로 관문·다음 체크포인트·희귀 룬·원정 대장간 재료
- 죽음: 쌓이는 전리품 10% 손실(젬 보호)과 경험치 15% 손실(레벨 유지). [귀환]은 모두 가져감. 결과 창
- 연출: 원정 도트 병종(직업별 몸통·도구), flipX·걸음 바운스·타격 lunge·맞으면 반동, VfxManager·EffectsView·피해 숫자·효과음 재사용, 보스 체력 막대
- 세이브 v5 (`abyss`), v4 세이브·슬롯·.json 그대로 옮겨짐

**5B단계: 심연 탐험 보상**
- 심연 장비 3칸 [무기/부적/인챈트]: 베이스 21종(칸마다 7), 희귀도 일반·고급·에픽·전설(원정 희귀도 색), 스탯 포인트 + 특수 접사 6종(스킬 피해·보스 피해·시야·경험치·정수·받는 피해 감소). 로비 심연 탭과 탐사 중 [스탯/스킬] 창에서 장착·해제·분해, 장착 전후 최종 수치 미리보기. 가방 40칸, 넘치면 자동 분해. 얻는 즉시 영구 가방에 들어가 쓰러져도 잃지 않음
- 보물 상자 3등급(일반·황금·심연): 막다른 굴·광맥 옆에 놓임, 부서지지 않음, [F]·모바일 [상자 열기]·몸이 닿으면 열림, 열리면 팡파르·빛, 지도 창에 열림/안 열림 아이콘
- 떠돌이 상인: 12m부터 3×3 작은 동굴, 한 판 최대 2명, 지도 아이콘. 상점 창이 열리면 탐사가 멈춤. 상품 4~6종(장비 2~3·젬/희귀 룬 1~2·치유 물약/탐광 등불 1~2). 이번 판 정수 먼저, 모자라면 보유 정수(장부로 복사·음수 방지)
- 차원 포탈(환생 1회 이상, 25m부터, 청크당 최대 1기): [F] → 확인 창 → 19×19 차원 석실. 위쪽 후퇴 포탈, 가운데 히든 보스 3종(공허의 포식자 강타+3갈래 탄막 / 수정 거울 군주 회전 탄막+반사 수정 2개 / 심연의 대장장이 돌진 띠+3×3 용암 장판). 처치하면 정수·경험치, 가운데 심연 상자, 골렘의 핵 또는 수호자의 심장 + 룬 추출석 + 심연 룬(원정 재료로 정산), 복귀 포탈. 쓴 포탈은 닫히고 돌아온 뒤 1.2초 재진입 대기
- Act 보스는 장비 1개(고급~에픽) 확정, 광맥은 장비 2%
- 정수 특성 [상자·상인 확률], [포털 확률] 열림
- 몬스터 벽 우회: 직선으로 못 가면 반경 9칸·80노드 BFS, 0.35초마다 다시 찾음 (두더지·골렘·망령·보스 제외)
- 도트: Act 보스 3종(34도트)·히든 보스 3종(36도트)·반사 수정·상자 3등급 닫힘/열림·상인·회전 포탈 (보스 색 입히기 제거). 효과음: 상자 팡파르, 동전, 차원 이동
- HUD: [F] 안내 버튼(상자 열기 / 상인과 거래 / 포탈 진입 / 후퇴·복귀 포탈), 결과 창에 연 상자·히든 보스·장비·상인 거래
- 모바일 전리품 보호: 화면이 가려지면(visibilitychange) '쓰러짐' 임시 정산 저장, 판이 끝나면 같은 기준으로 덮어씀

**6B단계 (이번): 조작 리튜닝 · 멀티터치 · 상성 없는 5속성**
- 이동: 즉시 정지는 그대로. 핫픽스의 45% 슬라이딩 억제(`_steer`)와 굴 중심 보정(`_laneAssist`)을 없애고 360° 자유 이동(막힌 축만 멈춤). 정면 0.2칸이 막혔는데 바로 옆 칸(입력 반대쪽은 제외)이 앞·지금 자리 모두 열려 있으면 0.42칸 안에서 속도 × 0.85로 비켜 들어가는 코너 슬립(`_cornerSlip`). 조이스틱 데드존 10%
- 채굴: 이동 중 벽과 0.26칸 안으로 닿은 칸, 또는 PC 마우스를 누르고 있으면 커서 쪽 인접 칸(Chebyshev 1, 도달 + 0.45) → 조준선 위 칸 순(붓질 채굴). 모바일 [공격]은 그대로 이동 방향. 지금 칸이 새 칸보다 10° 넘게 덜 맞을 때만 바꾸는 ±10° 히스테리시스(60° 잠금 폐지). 브래킷은 1px 얇은 반투명(알파 0.6) 모서리, 약 70ms 지수 추적·90ms 페이드
- 멀티터치: Phaser `activePointers: 4`. 조이스틱·[공격]은 각자 pointerId를 기억하고 setPointerCapture(실패해도 진행), 다른 손가락의 move/up/cancel/lostpointercapture는 무시. Q·E·대시·F는 pointerdown에서 바로 발동(preventDefault·stopPropagation), 뒤따르는 click은 버리고 키보드 click(detail 0)만 받음, 키보드·버튼이 180ms 안에 같은 동작을 두 번 내지 않음. HUD 포인터가 캔버스 마우스 조준·채굴을 덮어쓰지 않음(`onCanvas`). 조작부 `touch-action: none`·선택·길게 누르기 메뉴 막기, 스크롤 창은 `pan-y`
- 5속성 (`data/elements.js`, `core/elementEffects.js`, 상성 없음): 물리 피해 +8%·암석 채굴 +12% / 화염 3초 화상(12%/초, 갱신·더 센 쪽 유지)·4번째 적중 소폭발(1.1칸 35%) / 빙결 2.5초 감속(이동 -20%·공격 간격 ÷0.85·보스 절반)·5번째 적중 최대 체력 5% 보호막(4초 대기) / 번개 공속 +8%·2.5칸 안 다른 적 1명 30% 전격 / 심연 보호막 35% 관통(동력 수정 0.6 → 0.74, 반사 수정 0.4 → 0.61)·보스·강적 +12%
- 배정: 원정 무기 64종(보스 부산물 → 심연, 아니면 암석 파편 물리·빙결 수정 빙결·고대 톱니 번개·화산 흑요석 화염 → 각 8종, 심연 32종), 무기 없는 병종 물리. 심연 장비 21종 베이스마다 속성. 스킬 화염구·운석 화염, 연쇄 번개 번개, 강타·대지 강타·회전 베기 물리, [무기] 4종은 장착 무기 속성, 룬워드는 액티브 속성. 공허파괴자 기본 공격 심연, 다른 직업은 무기 속성. 원정 심연 영웅도 속성을 가져감
- 연출: 타격 이펙트 4색(`vfxElement`, 물리는 무기 색), 화상 불씨·빙결 서리 고리·번개 전격선·심연 잔상·소폭발·보호막 고리. 피해 숫자 속성색 40% 혼합(노란 강타 유지). 대장간 제작·보유 장비·상세, 장비 & 숙련도 표, 도감, 심연 장비 카드, 스킬 젬 카드·상세에 속성 배지와 한 줄 특징
- 세이브 v5 그대로. 속성은 저장하지 않고 레시피·베이스·젬 id로 다시 계산

**6A단계: 심연 6소켓 스킬 확장팩**
- 태그: 액티브마다 [근접/투사체/마법/범위/지진/연쇄/소환/무기/이동/지속]. 6A 보조 룬은 듣는 태그(appliesTo)가 있고, 듣지 않는 스킬에 꽂으면 효과 없이 룬워드 조합에만 센다(`inert`). 직업 태그 패시브는 새 액티브에도 그대로 붙는다 (대마법사 투사체 +1 = 번개 줄기 +1, 운석 1개 더)
- 새 액티브 6종: 무기 분신술(환영 2자루 7초, 적 → 암반 추적), 점멸 난타(6칸 순간이동 강타, 한 방 처치·파괴 시 0.08초 간격 연쇄, 시전당 12연쇄, 암반은 부수고 그 칸에·몬스터는 옆 빈칸에 착지, 부서지지 않는 벽 너머 금지, 출발 자리 잔상), 무기 투척(관통 2, 끝 0.35초 회전), 회전 톱날(1.9칸 궤도 2개 6초), 연쇄 번개(5번 지그재그, 감전 2초 받는 피해 +15%), 운석 낙하(0.45초 예고 → 2.6칸 → 2초 화염 장판)
- [무기] 스킬(분신·점멸·투척·톱날)은 장착 심연 무기의 종류(곡괭이·검·망치·지팡이 도트)와 희귀도 색을 따른다. 없으면 곡괭이
- 새 보조 룬 8종: 노바 발사·흡인 소용돌이(일반), 분리·귀환·추가 소환·연쇄 도약·자동 영창·파쇄 충격(희귀)
- 숨은 룬워드 9종 추가 (천검진, 섬광 쇄도, 무기 폭풍, 무한 톱날진, 뇌신 강림, 종말의 운석, 초신성 탄막, 차원 천공기, 유령 검무). 모두 액티브 1 + 보조 2라 Q/E 양쪽 동시 각성 가능
- 자동 영창은 탐사 중에만: 상점·Tab 창·지도(`HOLD_AUTO_CAST` + 장면 정지), 차원 포탈 출입 뒤 1.2초, 대시 중 멈춤. 포탈 출입 때 소환물·장판은 사라진다
- 안전 상한: 영웅 쪽 투사체 48개(넘치면 그 탄은 안 나감), 소환물 8개(오래된 것부터 사라짐), 분열 1발당 1번
- 드롭: 40m+ 광맥 2%(액티브 1 : 일반 1.5 : 희귀 0.6), 40m+ 상자·상인은 확장팩 젬 포함, Act 보스마다 확장팩 액티브 1, 히든 보스마다 확장팩 희귀 룬 1 (가진 수가 적은 것부터)
- 원정 [심연 영웅 소환]: 새 모양을 지속 타수로 환산해 원정 광역 배율(1~6)로 자동 시전. `GameState`는 바꾸지 않음
- 연출: 분신·톱날 무기 도트, 번개 지그재그 선, 운석 주황 예고 원·충격, 화염 장판, 점멸 잔상·빛줄기, 천공 광선, 소용돌이 고리, 파쇄 고리, 회전하며 나는 무기. 효과음 4종(슈팍·휘리릭·찌릿·콰앙)
- 보드: 보관함 젬에 태그 뱃지, 상세에 "효과가 듣는 스킬", 보드 아래 접이식 룬워드 도감(각성 중 금색 강조, 나머지는 가진 젬만 이름을 보이는 조합 힌트)

**5C단계: 수집 · 동행 · 원정 연결**
- 포획: 심연 일반 몬스터 8종을 쓰러뜨리면(펫이 잡아도) min(95%, 기본 × (1 + 포획 스탯/100))로 포획. 바로 영구 기록(`abyss.pets.captured`)에 들어가 쓰러져도 남는다. 첫 포획 큰 알림·효과음, 레벨 업 금색 알림. 누적 1/3/6/10/15마리에서 Lv.1~5, Lv.5 뒤 포획은 정수 +12
- 동행 펫: 기본 1칸, 정수 특성 [동행 펫 슬롯] 1·2단계로 2·3칸. 같은 종 두 칸 금지. 로비 심연 탭과 탐사 중 Tab 창의 [펫 & 아티팩트]에서 [동행]/[해제]. 영웅을 따라다니며(8칸 넘게 벌어지면 순간 이동) 6칸 안 몬스터를 공격하고 영웅 주변·진행 방향을 판다. 레벨마다 공격·채굴 +15%
  - 광석 슬라임: 채굴 +20%, 자석 회수(정수·재료 드롭 +15%) / 초음파 박쥐: 시야 +2, 4초마다 12칸 안 상자·광맥·상인·포탈 표시 / 동굴 두더지: 채굴 1.8배, 앞·아래 우선 / 수정 거미: 적중 둔화 -40% 2.5초, 보조 룬 드롭 +20%
  - 서리 정령: 냉기탄, Q/E 대기 -10% / 용암 임프: 화염구(1칸 폭발), 영웅 공격 +15% / 화석 골렘: 근접 어그로 탱커(쓰러지면 8초 뒤 부활), 영웅 받는 피해 -15% / 심연 망령: 벽 통과 추적탄, 광맥·히든 보스 희귀 드롭 +20%
- 원정 아티팩트 8종: 포획한 종마다 장착 없이 원정에 항상 적용. Lv.2~5마다 효과 +10% (블록 피해·파편, 코어 탐지 반경·묻힌 유물/포탑 미리 알림, 곡괭이·망치 공속, 몬스터 이동·룬 확률, 한기 완화·마법사 사거리, 지열 분출 피해·광역 피해, 검 체력·포탑 피해, 보스 피해·에픽/전설 확률). 출격 화면에 아티팩트 배지
- 원정 [심연 영웅 소환]: 6I: 100m+ 수정 광맥 0.15%·Act 3+ 보스 3%·히든 보스 8%로 소환권(새로 얻는 것은 5개까지, 죽어도 유지). 원정 전투 HUD [심연 영웅 소환 (N)] 버튼, 스테이지마다 1회, 누르면 세이브의 소환권 1개를 바로 뺀다. 집결 핑 근처(없으면 바깥 원)에 청록 소용돌이 + 금빛 착지 연출·효과음으로 내려와, 직업 틀(근접 → 검/방패, 마법탄 → 마법사, 강타 → 망치) 전설 소인 × 1.5~3.0 체급으로 싸우고 6소켓 Q/E를 재사용 대기마다 목표 둘레 광역 타격으로 쓴다. 1.35배 도트, 금·청록 오라, 머리 위 체력 막대. 숙련도를 쌓지 않고 합체에 끼지 않으며 소인 상한과 무관
- 보정: 피해 숫자 1.2k / 2.5M 축약 / 21스테이지부터 복리 배율 (수치는 6J) / 심연 장비 [잠금] (분해·자동 분해 제외, 가방 초과 시 잠기지 않은 가장 낮은 등급·깊이 장비를 분해하고 "가방 초과: [이름] 자동 분해 (+N 정수)" 알림) / 망치 숙련도 Lv.10 12,000 → 10,500 / 심연 몬스터 8종 16×16 전용 도트(flipX·바운스, 펫·도감 아이콘 공용)
- 효과음 3종: 포획 성공, 박쥐 펄스, 영웅 도착

**5C 뒤 핫픽스: 심연 조작 · 6소켓 보드** (이동·채굴 보정은 6B에서 자유 이동·히스테리시스로 바뀜)
- 이동: 입력을 떼면 그 자리에 정지(관성 없음). 모바일 조이스틱 데드존 반경 18%(바깥은 0부터 다시 늘림). 정면 0.25칸 안이 막혔는데 대각선의 부축이 주축의 45% 미만이면 부축을 버려 벽을 타고 미끄러지지 않는다. 한 축으로 1칸 굴(앞 칸 옆이 막힘)에 들어갈 때 수직 좌표를 칸 중심으로 이동 속도 × 0.9로 당긴다(0.48칸 안쪽으로 벗어났을 때만)
- 채굴: 벽에 밀거나(이동 방향) 공격을 누르면(마우스 조준) 주축 1칸 앞 암반으로 스냅(조준이면 조준선 위 칸도 봄). 한번 잡은 암반은 60° 넘게 돌리거나 부서지거나 1.6칸 넘게 멀어지거나 입력을 뗄 때까지 유지. `AbyssState.miningTarget { tx, ty } | null`. 뷰는 황금·청록 4모서리 조준 브래킷(맥동)
- 6소켓 보드(`view/SkillBoardUI.js`): 큰 도트 소켓 6칸(넓으면 한 줄, 좁으면 3+3), 소켓 사이 링크선(액티브 0개 회색 / 1개 전체 Q 청록·황금 + [Q 몰빵 (6링크)] / 2개 1~3 Q 청록·황금, 4~6 E 보라·주황), 액티브 마름모·보조 청록·희귀 보라 배지와 Lv. Pointer Events 끌어 놓기(보관함 → 소켓 장착·교체, 소켓 → 소켓 맞바꾸기, 소켓 → 보관함 해제), 클릭(젬 고르기 → 소켓 누르기, 고른 젬 없이 꽂힌 소켓 누르기/우클릭 = 해제). 거부되면 알림 + 버저 + 소켓 흔들기. 룬워드 완성 순간 링크선 번쩍 + [★ 이름 각성] 배지·알림·효과음. 젬을 고르면 상세와 정수 레벨업. 로비 심연 탭과 탐사 중 Tab 창에서 똑같이 동작
- 새 명령 `SWAP_ABYSS_SOCKETS`(거점·탐사 공용), 탐사 중 `SOCKET`·`UNSOCKET`·`LEVEL_GEM`. 효과음 4종(끼움, 빠짐, 거부, 룬워드 각성)

**6G단계: 보스 패턴 다변화 · 2페이즈**
- 심연 보스 6종은 한 번에 패턴 하나씩 쓴다. 직전 패턴은 다시 뽑지 않고, 영웅과의 거리로 가중치가 달라진다. 소환과 반사 수정은 따로 돈다
- 체력 50% 이하로 처음 내려가면 한 번만 `bossPhase2`: 하던 패턴을 끊고 0.6초 포효, 그 뒤 공격 쿨타임 -15%와 변형 패턴. 보스 바에 `2페이즈` 배지, 발밑 붉은 기운, 포효 효과음
- Act 1 동굴 군주: 강타, 도약 강타(2페이즈 2연속), 거미줄 장판, 독탄 부채꼴(3 → 5발), 새끼 거미 소환
- Act 2 수정 여왕: 강타, 십자 광선(2페이즈는 0.5초 뒤 X자까지), 유도 수정 창 3발, 도넛 서리 폭발(보스 곁이 안전), 소환
- Act 3 심연의 거신: 강타, 지진파 3단계, 중력 흡인 1초 뒤 강타(2페이즈 흡인 +30%), 낙석 5~6곳(2페이즈 2번), 소환
- 공허의 포식자: 강타, 탄막 3갈래(2페이즈 5갈래), 중력 흡인, 2페이즈 등 뒤 순간이동 강타
- 수정 거울 군주: 강타, 회전 탄막(2페이즈 3연속, 쓸 때마다 도는 방향이 바뀜), 유도 수정 2발, 반사 수정 2개, 2페이즈 수정 연결 빔(수정을 깨면 끊김)
- 심연의 대장장이: 강타, 돌진(2페이즈 2연속 지그재그, 지나온 길에 2.5초 불길), 용암 균열
- 원정 골렘: 예고 원 지진 강타(넉백과 0.5초 경직)와 암석 껍질(최대 체력 12%, 곡괭이·망치 ×1.8, 깨면 보너스 파편)을 번갈아 쓴다
- 원정 수호자: 60° 부채꼴 레이저(1.2초 예고)와 진드기 2마리 증원을 번갈아 쓴다. 예고 범위 밖에 집결 핑을 찍으면 안에 있던 소인이 그쪽으로 대피한다
- 토벌전의 동력 수정과 그로기는 그대로. 수정이 서 있거나 그로기인 동안에는 새 패턴을 쓰지 않는다

**6F단계: 대장간·로비 RPG 비주얼 · PC 3단 올인원 · 이동 방향 조준**
- 비주얼: 로비 배경이 판 바깥으로 비치고, 판은 남색 슬레이트(`#151c28` 92%)에 2px 이중 도트 테두리와 네 귀퉁이 금색 리벳. 고른 카드는 황금-갈색, 강화·제작·레벨업·출격은 황금 버튼, 룬 장착·보조는 시안 버튼. 독의 고른 탭은 3px 떠오름
- 대장간 장비: 썸네일·속성·이름·+N·핵심 스탯 카드. 상세는 병종과 무기 프리뷰(등급 오라, `Lv`·`+N` 배지) → 룬 소켓 1~3칸 → 강화하면 오르는 값 표(▲) → [강화]·[룬 장착]·[분해]. 화로·모루 창은 그대로
- PC(1024px 이상) 대장간 3단: 도면 제작/보유 장비 | 병종 4종 장착·최종 스탯(고른 장비를 끼웠을 때의 변화) | 선택 장비 상세
- PC(1024px 이상) 심연 3단: 직업·스탯·속성 배율·펫·체크포인트·[심연 출격] | 장착 3칸·가방 | 6소켓 보드·젬 상세·보관함. 정수 특성·펫·유물과 전직·환생은 위쪽 버튼 2개로 여는 창. 장비·젬·스탯을 바꾸면 달라진 숫자가 반짝임
- 휴대폰(1024px 미만): 소탭 유지, 심연 탭 위에 공격·채굴·체력·포인트 한 줄
- 심연 조작: 설정 `pcAimMode` (`facing` 기본 / `mouse`). `facing`이면 스킬·공격·대시가 마지막 이동 방향으로 나가고, 마우스로 캔버스를 누를 때만 커서 쪽 붓질 채굴. 발밑 화살표가 조준 방향을 항상 보여 준다
- 키: 이동 WASD·방향키, 스킬 Q/Z·E/X, 대시 Shift/C, 공격 Space/J. 모바일 조이스틱·멀티터치는 6B 그대로

**6E단계: 블록 · 타워 · 지형 도트 v2**
- 원정: 테마 바닥 타일을 어둡게 깔고, 외피·중층·유물·둥지·코어 블록이 테마 타일. 균열 3단계(타일 위에서는 밝은 단면을 붙인 `crack-lit-*`), 피격 번쩍임·흔들림, 파편(타일 색)이 그 위에서 그대로 동작한다
- 숨은 정보는 그대로: 묻힌 유물·둥지·포탑·코어는 중층 타일로 보이고, 탐지되거나 드러나야 제 모습과 빛이 나온다
- 진드기·딱정벌레(때릴 때 1번 프레임), 레이저 포탑(블록 위에 올라섬, 조준·발사하면 1번 프레임, 목표 쪽을 봄), 동력 수정(깜빡임), 집결 깃발(펄럭임) 2프레임
- 심연: Act 1~3 바닥, 암석·단단한 암석(Act 색을 옅게), 황금·수정 광맥(반짝임), 보스방 벽, 관문 닫힘/열림, 차원 석실 바닥·벽, 거울 군주의 반사 수정. 열린 관문은 관문 줄의 빈 칸에 그린다
- 그림이 없으면 종류별로 6D까지의 코드 도트로 그린다

**6D단계: 도트 v2 그림 · 한 화면 고정 로비 · HUD 톤 통일**
- 로비는 `100dvh`에 고정. 위 자원 바(최고 스테이지·깊이·정수·재료·룬·소환권, 재료·룬 칩을 누르면 종류별 목록), 가운데 판, 아래 독(5아이콘, 고른 탭 금색). 페이지는 스크롤되지 않고 판 안의 목록만 스크롤되며, 다시 그려도 보던 위치에 머문다
- 폭 900px 이상(또는 눕힌 휴대폰) 2열: 왼쪽 목록, 오른쪽 상세와 실행 버튼. 그보다 좁으면 위아래로 나눈다. 배치는 모두 `src/lobby.css`
- 원정: 스테이지/토벌전 전환, 목록 + 출격 정보. 대장간: 재료 고르기·보유 장비 + 5속성 줄·강화 전후·소켓. 장비: 병종을 고르고 장비함에서 누르면 지금 → 바꾼 뒤 ▲▼ 비교 뒤 [장착]. 도감: 조합 도감과 몬스터 도감. 심연: 작은 탭 5개(출격·스탯 / 6소켓 보드 / 장비 / 펫·유물 / 전직·환생)
- 6소켓 보드: 보드·상세(레벨업)·보관함이 한 화면. 끌어 놓기 규칙은 그대로. 터치 기기 로비에서는 보관함을 옆으로 밀어 넘기고 위로 끌면 젬을 집는다
- 심연 화면: 일반 몬스터 8종과 동행 펫, 상자(열면 1번 프레임), 상인(가까이 가면 손 흔들기), 포탈(0↔1)이 정식 그림. 없으면 코드 도트
- HUD: 원정·심연 모두 남색 판과 2px 계단 테두리, 병종·Q/E·[공격]에 속성 아이콘. 버튼 위치·크기·멀티터치 규칙은 6B 그대로

**6M단계: 넓은 심연 · 프롤로그와 고대 석판 · 숨겨진 마을 3곳**
- 심연의 가로 폭이 29칸에서 37/41/47칸으로 넓어졌다. 광맥·상자·몬스터는 넓이에 비례해 늘고, 화면에 보이는 칸만 그린다
- 프롤로그: 심연에 처음 내려간 날 한 번, 3컷 도트 대화창. 건너뛸 수 있다. 기존 플레이어도 한 번 본다
- 고대 석판 10편: 다가가 [석판 읽기](F·탭) → 도트 대화창과 경험치·정수. 아직 못 읽은 이야기부터 차례로 나온다
- 숨겨진 마을: 5층 오른쪽 끝 [등불 쉼터], 15층 왼쪽 끝 [잊힌 기록소], 25층 오른쪽 끝 [마지막 모닥불]. 가운데 길목의 이정표가 방향을 알려 주고 길은 직접 판다
- 마을은 안전 구역: 몬스터가 태어나거나 들어오지 못하고, 몬스터 탄은 경계에서 사라지고, 영웅은 피해를 받지 않는다. 모닥불 빛이 은은하게 일렁이고, 처음 찾으면 지역명 배너와 종소리
- 마을 사람: 장로(이야기와 첫 만남 선물), 학자(못 찾은 룬워드의 추리 문구, 다 찾았으면 히든 보스 단서), 캠프 상인(정수로 물약·등불·강화 재료·방어구). 치유의 샘은 한 번 전부 회복하고 축복 3개 중 하나를 준다
- 지도(M 또는 왼쪽 위 깊이 단추): 석판·이정표·찾은 마을을 그림으로 보인다. 깊이 표시에 층수를 함께 적는다
- [부대 · 장비] → 도감 → [탐사 일지]: 읽은 석판과 찾은 마을을 다시 읽는다

**6L단계: 룬 1클릭 장착 · 페이퍼돌 통합 화면 · 손 무기 외형 · 방어구 8종**
- [부대 · 장비]: 대장간·장비·숙련도·도감을 탭 하나로 묶었다. 하단 독은 원정·부대 장비·심연 3칸, 룬 3합성과 도감은 위쪽 서브 탭
- 캐릭터 5명(원정 4종 + 심연 영웅)을 초상화 한 줄에서 전환. 왼쪽은 장착 무기를 손에 들고 움직이는 큰 도트와 장비 칸, 핵심 스탯 4줄. 오른쪽은 고른 칸에 낄 수 있는 장비만 모은 격자와 비교 카드, 버튼 4개(장착·강화·소켓 룬·분해)
- 룬: 빈 소켓 `[+]`을 누르면 보유 룬이 하나하나 뜨고, 한 번 누르면 바로 장착. 꽂힌 소켓은 같은 창에서 추출·교체(룬 추출석 1개), 3합성도 같은 창에서. 심연 6소켓 보드도 빈 소켓을 누르면 젬 고르기 창이 열린다
- 방식 A 외형: 빈손 몸통 9종 위에 무기 그림 20종(4종류 × 5속성)을 손 자리에 겹쳐 그리고 손목을 축으로 휘두른다. +5~+7 은은한 반짝임, +8~+10 황금·속성 오라. 로비·원정·심연 모두 같은 규칙
- 방어구 8종: 소켓 없음, 공격력 없음. 최대 체력·받는 피해 감소(다른 장비와 합쳐 40%까지)·화염/빙결/폭발 저항. 병종 4종과 심연 영웅이 입고, 입으면 발밑에 테마 색 보호 링

**6K단계: 전투 HUD 게임화 · 실물 드롭 · 희귀 드롭 연출**
- 드롭: 재료·무기(병종별)·부적·룬·젬·소환권이 글자 아이콘 대신 도트 그림으로 바닥에 떨어진다. 포물선으로 튀어 한 번 튕기고, 귀할수록 오래 머문 뒤 원정은 전리품 칸으로, 심연은 영웅에게 빨려 든다. 로비 자원·도감의 글자 약칭도 그림으로
- 등급 연출: 일반 작은 별 / 고급 바닥 고리 + 별 / 희귀 십자 섬광 + 빛기둥 + 2단 차임 / 에픽 이상 긴 빛기둥 + 도는 별 + 화면 가장자리 빛 + 보물 팡파르 + 2.2초 배너. 그래픽 품질에 따라 빛기둥 겹과 별 수가 준다
- 원정 HUD: 왼쪽 위 3×3 코어 게이지(부서진 칸이 반짝이고 꺼짐)와 파편·소인 수, 아래 정사각 칸(소환·×5·유물·합체·집결·영웅)과 비용·개수 배지, 오른쪽 위 배속·설정·로비 아이콘
- 심연 HUD: 직업 초상화 + 체력 막대(맞은 만큼 흰 잔상) + 경험치 줄 + 펫 3칸 + 깊이, 장착한 스킬 그림이 보이는 칸(재사용 커튼·남은 초·준비되면 금색 번쩍), 지도·정비·귀환·설정 아이콘과 단축키 배지
- 보스 막대에 얼굴과 페이즈 눈금, 2페이즈는 붉은 테두리. 결과 창은 칸 격자(올리거나 누르면 이름). 유물·특성 카드에 그림·등급 광채·굵은 수치
- 효과음·피해 숫자 끄기는 톱니바퀴 안으로. 심연에서도 피해 숫자를 바로 끌 수 있다

**6J단계: 난이도 전면 재조정과 심연 벤치마크**
- 원정 보스 패턴이 두 배 아프고 더 자주 나온다 (예고는 1.2초로 길어짐). 11~20스테이지는 완만하게 오르고 21부터는 덜 가파르다
- 심연 보스 6종이 룬워드·환생 화력에도 패턴을 보여 줄 만큼 버틴다 (체력 상향 + 몰아치기 저항)
- 레벨업 회복 40%, 받는 피해 감소 상한 40%, 히든 보스 환생당 +40%

**6I단계: 원정 전용 몬스터 · 준보스 · 양방향 드롭**
- 원정 전용 몬스터 8종(테마마다 일반 1·정예 1). 특성은 데이터로: 단단한 껍질, 독 포자, 돌진, 둔화, 연타, 보호막과 빔, 불똥, 죽음 폭발. 심연 몬스터와 섞이지 않는다
- 마릿수 25칸 14~16, 31칸 22~24, 35칸 32~34. 토벌전을 깬 보스가 6/11스테이지부터 준보스로 중층에 숨는다
- 원정에서 심연 젬·보조 룬, 심연에서 원정 장비·룬·강화 재료. 심연에서 얻은 원정 전리품은 얻는 순간 저장되고 쓰러져도 잃지 않는다
- 로비 출격 정보에 준보스·몬스터 그림·심연 젬 확률, 도감에 원정 몬스터 칸, 전투·결과 화면에 젬 표시

**6H단계: 드롭 장비 · 룬 성장 · 히든 룬워드 · 만렙과 환생**
- 화로 제작 제거. 무기·부적은 유물 블록·정예·클리어·보스·토벌전 드롭. 희귀도 4단계와 소켓 수가 스테이지 구간을 따라 오른다. 저등급 일괄 분해, 획득 도감
- 룬 12종. 룬과 심연 젬이 등급 1~5(같은 것 3개 합성)와 사용 레벨 1~10을 가진다. 합성하면 가장 높은 레벨·경험치를 물려받는다. 강화는 룬을 키우지 않는다
- 무기 히든 룬워드 8종, 심연 17종. 도감에는 효과와 추리 문구만. 맞춰 끼우면 발견 알림과 기록. 효과는 가장 낮은 등급을 따른다
- 수동 스탯 제거, 만렙 50, 레벨 구간 해금, 회차 특성 5번(탐사 중에는 배지 → [정비]에서 선택)
- 영구 트리는 환생할 때만 얻는 윤회의 정수로만. 심연의 정수는 상인과 접사 재굴림
- 세이브 v5 → v6 변환, 깨진 항목이 있는 예전 세이브 파일은 옮기기 전에 거절

**6C단계: 타이틀 · 화면 개편 · 정식 그림 · 경량화**
- 타이틀: 접속 때 한 번. [모험 시작/이어하기]와 진행 요약, 저장 슬롯, 설정, 음소거. 로비와 같은 설정 창을 쓰고, 덮는 동안 로비는 `inert`
- 로비: 배경 그림·비네트·옅은 불씨, 아이콘 자원 바, 원정·심연 배너, 보스 그림, 강화 칸·소켓 보석·▲▼ 비교, 도감 거르기(병종·속성·발견), 심연 작은 탭 6개
- HUD: safe-area 여백, 심연 스킬 버튼 속성 색·남은 초, 휴대폰 가로 배치
- 그림: 소인 4·직업 5·원정 보스 2·심연 보스 6(Act 3 + 히든 3)의 2프레임. 목록에 없는 개체와 목록을 못 읽은 경우는 코드 도트
- 심연 지진·보스 내려찍기에 둘레 블록 들썩임 (`AbyssWorldView.bounce`)
- 그래픽 품질 높음/보통/낮음: 로비·타이틀 설정에서 바로 적용
- 첫 화면은 로비만 읽고, 전투·심연 코드는 타이틀을 지나면 미리 읽는다. 못 읽으면 알림을 띄우고 로비에 남는다

## 6M단계에서 바뀐 파일

- 새 파일: `src/data/{abyssStory,abyssVillages}.js`, `src/view/DialogueBox.js`, `tests/core/stage6m.test.js`, 그림 `public/assets/village/` 8장
- `src/core/abyss/`: `AbyssMap.js`(줄마다 다른 좌우 끝 `boundsOf`, 마을·이정표·석판 배치), `AbyssState.js`(마을 안전 구역, 이야기 기록, 축복, 캠프 상인), `DimensionArena.js`, `abyssCommands.js`(`seePrologue`, `chooseBlessing`), `abyssProfile.js`(이야기 id에 `-` 허용)
- `src/data/`: `abyssBalance.js`(폭), `abyssMonsters.js`
- `src/view/`: `AbyssWorldView.js`(줄·열 컬링, 마을 그림, 모닥불 빛, 말풍선), `AbyssHudView.js`(대화창, 지도 아이콘, 층 표시, 상인 창), `LobbyView.js`(탐사 일지), `SoundManager.js`(마을 종소리, 샘), `assetLoader.js`, `theme.js`(VILLAGE_VIEW, PROLOGUE_VIEW), `src/scenes/AbyssScene.js`, `src/hud.css`, `src/lobby.css`, `scripts/build-assets.mjs`

## 6L단계에서 바뀐 파일

- 새 파일: `src/data/armors.js`, `src/view/{weaponSpriteMapper,HeldGear,paperDoll,partyHtml}.js`, `tests/core/stage6l.test.js`, 그림 37장
- `src/core/`: `saveStorage.js`(v7), `forgeLogic.js`(방어구 칸, 심연 영웅 자리 `hero`, 룬 교체), `commands.js`(`replaceRune`), `statCalculator.js`(40% 상한, 저항), `gearDrops.js`·`crossDrops.js`(방어구 드롭), `GameState.js`·`monsterTraits.js`·`abyss/{AbyssState,abyssBosses,abyssProfile}.js`(저항과 영웅 방어구)
- `src/data/`: `forge.js`, `gearDrops.js`, `crossDrops.js`
- `src/view/`: `LobbyView.js`(대장간·장비 탭 → 부대 · 장비), `SkillBoardUI.js`(젬 고르기 창), `UnitView.js`·`AbyssWorldView.js`(손 무기), `forgeHtml.js`, `gearArt.js`, `abyssBoardHtml.js`, `assetLoader.js`, `dropArt.js`, `theme.js`(HANDS, HELD, GEAR_GLOW), `src/scenes/*.js`, `src/lobby.css`, `src/style.css`, `index.html`, `scripts/build-assets.mjs`

## 6K단계에서 바뀐 파일

- 새 파일: `src/hud.css`, `src/view/{dropArt,DropView,RareBanner}.js`, `tests/core/stage6k.test.js`, `public/assets/drops/` 16장, `public/assets/icons/{hud_*,skill_*}` 24장
- `scripts/build-assets.mjs`(시트 3장, 드롭 묶음, 테두리 정리), `src/view/assetLoader.js`(drops, preloadDrops)
- `src/view/`: `HudView.js`, `AbyssHudView.js`, `LootView.js`, `VfxManager.js`(dropLanded), `SoundManager.js`(드롭음 4종), `abyssBoardHtml.js`, `LobbyView.js`, `theme.js`(DROP_VIEW, DROP_FX, beamLayers), `src/scenes/{GameScene,AbyssScene}.js`, `index.html`
- `src/core/`와 `src/data/`는 바뀌지 않았다

## 6J단계에서 바뀐 파일

- 새 파일: `scripts/simulateAbyss.mjs`(심연 보스 벤치마크), `tests/core/stage6j.test.js`
- `src/data/`: `stages.js`(MID_SCALING·HARD_SCALING·bossHpMul), `monsters.js`, `abyssMonsters.js`(보스 수치·burstResist), `abyssBalance.js`, `abyssEquipment.js`
- `src/core/`: `stageProgress.js`(구간 배율), `GameState.js`(토벌전 보스 체력), `abyss/abyssBosses.js`(`resistBurst`), `abyss/AbyssState.js`
- `src/view/LobbyView.js`(도감 안내 한 줄), `scripts/simulate.mjs`(target·abyss 구역, 회피 봇, 드롭 장비)

## 6I단계에서 바뀐 파일

- 새 파일: `src/data/crossDrops.js`, `src/core/{crossDrops,monsterTraits}.js`, `src/view/MobFxView.js`, `tests/core/stage6i.test.js`, `public/assets/sprites/mob_*.webp` 8장
- data: `monsters.js`, `stages.js`, `materials.js`, `gearDrops.js`, `abyssBalance.js`, `abyssMonsters.js`, `abyssPets.js`
- core: `GameState.js`, `Monster.js`, `Unit.js`, `bossSkills.js`, `stageProgress.js`, `abyssHero.js`, `abyss/{AbyssState,abyssPets,abyssProfile}.js`
- view·scene: `GameScene.js`, `AbyssScene.js`, `MonsterView.js`, `LootView.js`, `HudView.js`, `AbyssHudView.js`, `LobbyView.js`, `abyssBoardHtml.js`, `textures.js`, `theme.js`, `style.css`
- 그 밖: `scripts/build-assets.mjs`, manifest, 글꼴 서브셋

## 6H단계에서 바뀐 파일

- 새 파일: `src/data/{growth,gearDrops}.js`, `src/core/{growth,gearDrops}.js`, `tests/core/stage6h.test.js`
- data: `runes.js`, `materials.js`, `stages.js`, `forge.js`, `abyssSkills.js`, `abyssBalance.js`, `abyssPets.js`
- core: `forgeLogic.js`, `commands.js`, `forgeRitual.js`, `elementEffects.js`, `statCalculator.js`, `GameState.js`, `saveStorage.js`, `abyss/{abyssEquipment,abyssPets,abyssProfile,abyssSkillEngine,abyssCommands,AbyssState}.js`
- view·scene: `GameScene.js`, `LobbyScene.js`, `AbyssScene.js`, `LobbyView.js`, `forgeHtml.js`, `ForgeRitualView.js`, `forgeArt.js`, `LootView.js`, `HudView.js`, `SkillBoardUI.js`, `abyssBoardHtml.js`, `AbyssHudView.js`, `SoundManager.js`, `theme.js`, `lobby.css`, `style.css`
- 그 밖: `scripts/simulate.mjs`(v6 영웅), 글꼴 서브셋

## 6G단계에서 바뀐 파일

- 새 파일: `src/core/abyss/abyssBosses.js`, `src/core/bossSkills.js`, `src/view/{bossShapes,BossPatternView}.js`, `tests/core/stage6g.test.js`
- data: `abyssMonsters.js`(`ABYSS_BOSS_RULES`, 보스별 `patterns`·수치·`phase2`), `abyssBalance.js`(`bossTelegraphMs` 삭제), `monsters.js`(골렘·수호자 `skills`), `weapons.js`(`shellDamageMul`)
- core: `AbyssState.js`(보스 패턴을 `abyssBosses.js`로 옮김, 유도탄), `GameState.js`, `Monster.js`, `Unit.js`
- view·scene: `AbyssScene.js`, `GameScene.js`, `AbyssWorldView.js`, `AbyssHudView.js`, `HudView.js`, `SoundManager.js`(포효·레이저·서리·중력), `theme.js`(`BOSS_VIEW`), `style.css`

## 6F단계에서 바뀐 파일

- 새 파일: `src/data/abyssControls.js`, `src/core/abyss/keyInput.js`, `src/view/{gearArt,forgeHtml}.js`, `tests/core/stage6f.test.js`
- data·core: `balance.js`(`PC_AIM_MODES`), `saveStorage.js`(`pcAimModeOf`), `abyssBalance.js`(`facingGraceMs`), `AbyssState.js`(`facingDir`·`aimDir`·`workDir`), `AbyssPet.js`, `abyssClasses.js`(대시 키 안내)
- view·scene: `AbyssScene.js`(입력), `AbyssWorldView.js`(발밑 화살표), `AbyssHudView.js`, `abyssTextures.js`, `LobbyScene.js`, `LobbyView.js`, `SkillBoardUI.js`(반짝임 표시만), `abyssBoardHtml.js`, `theme.js`(`UI_VIEW`, 룬 색, `aimMarker`), `index.html`, `lobby.css`, `style.css`

## 6E단계에서 바뀐 파일

- 새 파일: `public/assets/tiles/*`, `public/assets/sprites/{mob_*,tower_laser,obj_*}`, `tests/core/stage6e.test.js`
- 그림: `scripts/build-assets.mjs`(`TILES`, 별표 덮기 `coverMark`, 블록 테두리 `clearBrightRim`)
- view·scene: `assetLoader.js`(`tiles`, `preloadTiles`, `tileKey`, `smoothTiles`, 역할 `mob`·`expObject`), `LumpView.js`, `MonsterView.js`, `RallyView.js`, `EffectsView.js`(파편 색), `AbyssWorldView.js`(`tileLook`), `textures.js`(`crack-lit`), `theme.js`(`EXP_TILE_VIEW`, `ABYSS_VIEW.tiles`·`sparkle`, `SPRITE_VIEW`), `GameScene.js`, `AbyssScene.js`
- core·data는 바꾸지 않았다. 지시서의 `BlockView.js`는 없는 파일이라 블록을 그리는 `LumpView.js`에 넣었다

## 6D단계에서 바뀐 파일

- 새 파일: `src/lobby.css`, `public/assets/icons/*`, `public/assets/sprites/{monster_*,object_*}`, `tests/core/stage6d.test.js`
- 그림: `scripts/build-assets.mjs`, `public/assets/*` 다시 만듦, `public/fonts/*`
- view·scene: `assetLoader.js`(아이콘, 역할 `abyssMonster`·`abyssObject`, 가장 가까운 점 필터), `AbyssWorldView.js`, `LobbyView.js`, `SkillBoardUI.js`, `HudView.js`, `AbyssHudView.js`, `elementBadge.js`, `abyssBoardHtml.js`, `theme.js`(`SPRITE_VIEW`), `AbyssScene.js`, `index.html`, `style.css`
- core·data는 바꾸지 않았다

## 6C단계에서 바뀐 파일

- 새 파일: `scripts/build-assets.mjs`, `scripts/subset-font.mjs`, `public/assets/*`, `public/fonts/*`, `src/view/{assetLoader,quality,TitleView,AmbientFx}.js`, `src/scenes/lazyScenes.js`, `tests/core/stage6c.test.js`
- data·core: `balance.js`(`GRAPHICS_QUALITIES`), `saveStorage.js`(`graphicsQualityOf`)
- view·scene: `main.js`, `LobbyScene.js`, `GameScene.js`, `AbyssScene.js`, `LobbyView.js`, `AbyssHudView.js`, `UnitView.js`, `MonsterView.js`, `AbyssWorldView.js`, `HealthBarView.js`, `VfxManager.js`, `EffectsView.js`, `DamageNumberView.js`, `fonts.js`, `theme.js`(`GRAPHICS`, `SPRITE_VIEW`, `AMBIENT`), `index.html`, `style.css`
- 빌드: `vite.config.js`(phaser 청크), `package.json`(`assets:build`, `fonts:build`, 개발 의존성 `sharp`·`subset-font`)

## 6B단계에서 바뀐 파일

- 새 파일: `src/data/elements.js`, `src/core/elementEffects.js`, `src/core/inputGate.js`, `src/view/elementBadge.js`, `tests/core/abyss/abyss6b.test.js`
- data: `abyssBalance.js`(`ABYSS_CONTROL` 코너 슬립·히스테리시스·접촉), `abyssEquipment.js`(베이스 21종 `element`), `abyssSkills.js`(스킬 속성, 룬워드 속성 삭제), `abyssClasses.js`(기본 공격 속성)
- core: `AbyssState.js`(`_cornerSlip`, `_snapMineTile` 커서 모드, 히스테리시스, 속성 적중·화상·감속·소폭발·전격·보호막), `abyssCommands.js`(AIM `cursor`), `abyssProfile.js`(`weaponElement`·`basicElement`, 번개 공속), `abyssSkillEngine.js`, `abyssHero.js`, `forgeLogic.js`(`itemElement`), `statCalculator.js`(`element`·`vfxElement`), `GameState.js`(속성 특징·토벌전 관통·정예 표시), `Monster.js`(화상·감속), `Projectile.js`(`owner`)
- view·scene: `main.js`(`activePointers: 4`), `AbyssHudView.js`(손가락 독점·pointerdown 발동), `AbyssScene.js`(붓질 채굴·`onCanvas`·속성 이벤트·상태 표시), `AbyssWorldView.js`(얇은 추적 브래킷), `VfxManager.js`(속성 연출), `DamageNumberView.js`, `GameScene.js`, `LobbyView.js`·`abyssBoardHtml.js`·`SkillBoardUI.js`(배지), `theme.js`(`ELEMENT_HEX`·`ELEMENT_COLORS`·`ELEMENT_FX`, 브래킷·데드존), `style.css`(터치 처리·`.el-badge`)
- 시뮬레이션: `scripts/simulate.mjs el`
- 세이브 v5 그대로

## 6A단계에서 바뀐 파일

- 새 파일: `src/core/abyss/abyssSkillActions.js`, `tests/core/abyss/abyss6a.test.js`
- data: `abyssSkills.js`(젬 14종·룬워드 9종·태그 이름·상한·목록), `abyssBalance.js`(`ABYSS_DROPS.sixA`)
- core: `abyssSkillEngine.js`(`supportApplies`, applyMods 일반화, 새 수치), `AbyssState.js`(summons·fields·자동 영창·가속·투사체 확장(노바·분열·귀환·회전·유도)·상한·충돌 없는 착지·드롭), `abyssCommands.js`(`holdAutoCast`), `abyssHero.js`(`expeditionBurst`)
- view·scene: `AbyssWorldView.js`(`weaponArtLook`, 소환물·장판·선 연출·무기 탄), `AbyssScene.js`(6A 이벤트, 창이 열리면 자동 영창 정지), `SkillBoardUI.js`(태그 뱃지·도감, 끌어 놓기 코드는 그대로), `SoundManager.js`(4종), `theme.js`(`ABYSS_VIEW.skills6a`, `elements.lightning`), `LobbyView.js`(안내 문구), `style.css`(`.sb-tag`·`.sb-codex`)
- 세이브 v5 그대로 (새 젬 id만 추가)

## 핫픽스에서 바뀐 파일

- 새 파일: `src/view/SkillBoardUI.js`, `tests/core/abyss/abyssHotfix.test.js`
- data: `abyssBalance.js`(`ABYSS_CONTROL`)
- core: `AbyssState.js`(`_steer`, `_laneAssist`, `_updateMiningTarget`, `miningTarget`, 보드 명령), `abyssSkillEngine.js`(`swapSockets`), `abyssProfile.js`(`SWAP_ABYSS_SOCKETS`), `abyssCommands.js`
- view·scene: `AbyssWorldView.js`(조준 브래킷), `AbyssHudView.js`(데드존, Tab 보드), `LobbyView.js`, `LobbyScene.js`, `AbyssScene.js`, `abyssBoardHtml.js`(옛 `boardHtml` 제거), `SoundManager.js`, `theme.js`(`ABYSS_VIEW.mineBracket`·`stickDeadzone`·`board`), `style.css`(`.sb-*`)
- 세이브·전투·드롭 수치는 그대로

## 5C단계에서 바뀐 파일

- 새 파일: `src/data/abyssPets.js`, `src/core/abyss/abyssPets.js`, `src/core/abyss/AbyssPet.js`, `src/core/abyssHero.js`, `src/view/numberFormat.js`, `src/view/petArt.js`, `tests/core/abyss/abyss5c.test.js`
- data: `stages.js`(`HARD_SCALING`), `mastery.js`(망치 10,500), `abyssBalance.js`(petSlots 열림), `abyssMonsters.js`(펫 효과 줄 정리)
- core: `stageProgress.js`(`stageScaling`), `GameState.js`(아티팩트 sources·field, 포탑 배율, `SUMMON_ABYSS_HERO`, 영웅 스킬, 묻힌 유물 힌트, 합체 제외), `statCalculator.js`(`artifacts` 인자, `areaDamageMul`·`turretDamageTakenMul`), `Monster.js`(`speedMul`), `Projectile.js`, `commands.js`, `abyssProfile.js`(pets·소환권 정리, 명령 3종, 펫 유틸 스탯), `abyssEquipment.js`(locked, 가장 낮은 장비 분해), `AbyssState.js`(포획·펫·펄스·소환권·드롭 배율·골렘 어그로·펫 탄), `abyssCommands.js`
- view·scene: `GameScene.js`, `HudView.js`, `UnitView.js`, `AbyssScene.js`, `AbyssWorldView.js`, `AbyssHudView.js`, `abyssTextures.js`, `abyssBoardHtml.js`, `LobbyView.js`, `LobbyScene.js`, `DamageNumberView.js`, `SoundManager.js`, `theme.js`(`ABYSS_VIEW.pets`·`pulse`, `ABYSS_HERO_VIEW`), `index.html`(`#abyss-call`), `style.css`
- 테스트 수치 갱신: `stage3.test.js`·`statCalculator.test.js`(망치 10,500), `abyss5b.test.js`(가방 초과 규칙), `abyssProgress.test.js`(petSlots 열림)
- 시뮬레이션: `scripts/simulate.mjs`에 `c5`(고난도 비교)·`mastery`(숙련도 속도만) 구역
- 세이브 버전은 5 그대로 (`pets`·`expeditionSummonCharges`는 5A에서 예약한 자리)

## 5B단계에서 바뀐 파일

- 새 파일: `src/data/abyssEquipment.js`, `src/core/abyss/abyssEquipment.js`, `src/core/abyss/DimensionArena.js`, `tests/core/abyss/abyss5b.test.js`
- data: `abyssBalance.js`(특성 2종 열림, `ABYSS_INTERACT`·`ABYSS_CHESTS`·`ABYSS_MERCHANT`·`ABYSS_PORTAL`·`ABYSS_PATHING`·`ABYSS_EQUIP_DROPS`), `abyssMonsters.js`(히든 보스 3종·규칙·반사 수정), `abyssStages.js`(차원 석실 이름)
- core: `AbyssMap.js`(오브젝트 배치, 생성자 옵션), `AbyssState.js`(상호작용·상점·포탈·히든 보스·BFS·장비 드롭·접사 적용), `abyssProfile.js`(nextEquipId, 장비 정리·스탯 반영, 장비 명령 3종, 특성 배율 함수), `abyssSkillEngine.js`(스킬 피해 접사), `abyssCommands.js`(명령 7종)
- view·scene: `AbyssScene.js`, `AbyssWorldView.js`, `AbyssHudView.js`, `abyssTextures.js`, `abyssBoardHtml.js`, `LobbyView.js`(심연 장비 칸), `LobbyScene.js`(장비 명령 소리), `SoundManager.js`, `theme.js`(ABYSS_VIEW 보스·상자·상인·포탈·지도 아이콘), `style.css`
- 세이브 버전은 5 그대로. 원정 게임 규칙과 시뮬레이션 수치는 바뀌지 않았다

## 5A단계에서 바뀐 파일

- 새 파일: `src/data/abyssBalance.js`, `abyssClasses.js`, `abyssSkills.js`, `abyssMonsters.js`, `abyssStages.js`, `src/core/abyss/`(5개), `src/scenes/AbyssScene.js`, `src/view/AbyssWorldView.js`, `AbyssHudView.js`, `abyssTextures.js`, `abyssBoardHtml.js`, `tests/core/abyss/`(3개)
- core: `saveStorage.js`(v5, `MIGRATIONS[4]`, 불러오기 시 `cleanAbyss`)
- view·scene: `LobbyScene.js`(심연 거점 명령, 돌아올 때 심연 탭), `LobbyView.js`(심연 탭: 요약·출격·스탯·스킬 보드·젬 가방·전직소·정수 특성·환생), `theme.js`(ABYSS_VIEW), `main.js`(AbyssScene), `index.html`(심연 탭 열림, `#abyss-hud`), `style.css`
- 테스트 수치 갱신: `forge.test.js`(SAVE_VERSION 5)
- 원정 게임 규칙과 시뮬레이션 수치는 바뀌지 않았다

## 4.5C단계에서 바뀐 파일

- 새 파일: `src/view/RaidView.js`, `tests/core/stage45c.test.js`
- data: `balance.js`(SUMMON, RARITIES 배율 3종, powerCrystal, structureReach), `relics.js`(황금 혈통), `stages.js`(RAID_PHASES, 보스별 phase, 시작 파편), `weapons.js`(주석)
- core: `statCalculator.js`(희귀도 배율 3종), `GameState.js`(페이즈·수정·보호막·그로기, 수정 우선 목표), `BlockGrid.js`(placeBlock), `Monster.js`(groggyLeft)
- view·scene: `UnitView.js`, `MonsterView.js`(flipX·바운스·lunge), `textures.js`(병종 실루엣, 희귀도 배지, 동력 수정), `theme.js`(RAID_VIEW, MOTION), `LumpView.js`(솟는 블록), `LootView.js`(파편 조각), `HudView.js`(보스 바 꼬리표, 확률 표시 소수점), `SoundManager.js`(소리 4종), `GameScene.js`, `style.css`
- 시뮬레이션: `scripts/simulate.mjs`(PART 인자, A/B, 토벌전 합체 비교)
- 테스트 수치 갱신: `statCalculator`, `combat`, `summonShop`, `stage45a`

## 4.5B단계에서 바뀐 파일

- 새 파일: `src/core/forgeRitual.js`, `src/view/ForgeRitualView.js`, `src/view/forgeArt.js`, `src/view/pixelArt.js`, `src/view/fonts.js`, `tests/core/forgeRitual.test.js`
- data: `forge.js`(FORGE_RITUAL)
- view·scene: `textures.js`(도트로 다시 씀), `theme.js`(PIXEL, FORGE_VIEW), `DamageNumberView.js`(글꼴), `SoundManager.js`(소리 6종), `LobbyView.js`(제작·강화 버튼이 화로·모루 창을 연다), `LobbyScene.js`(강화 결과 소리 띠링·퍽, onSfx), `main.js`(pixelArt, 글꼴 대기), `index.html`(화로·모루 창), `style.css`
- 기타: `package.json`(`galmuri` 추가)
- 보완(배속): `data/balance.js`(GAME_SPEEDS), `core/saveStorage.js`(gameSpeedOf, nextGameSpeed), `HudView.js`·`GameScene.js`·`index.html`·`style.css`(배속 버튼), 테스트 3개
- 보완(모바일 가림): 새 `src/view/CameraControl.js`, `GameScene.js`(탭·끌기 구분, 맵 맞춤), `theme.js`(CAMERA_VIEW), `main.js`(캔버스가 하단 HUD 뒤로 넘치던 크기 갱신 버그), `style.css`(모바일 합체 줄), `index.html`(안내 문구)
- core 게임 규칙, 세이브 모양(v4), 시뮬레이션 수치는 바뀌지 않았다

## 4.5A단계에서 바뀐 파일

- 새 파일: `src/data/turrets.js`, `src/core/Turret.js`, `src/view/DamageNumberView.js`, `src/view/LootView.js`, `tests/core/stage45a.test.js`
- data: `stages.js`(맵 크기·실루엣·코어 힌트·토벌전), `balance.js`(희귀도·합체·포탑 블록·슬롯·포탑 회피), `weapons.js`(특수 능력), `relics.js`(황금 혈통), `materials.js`(포탑 드롭)
- core: `GameState.js`, `stageGenerator.js`(다시 씀), `stageProgress.js`, `statCalculator.js`(능력 mods), `targeting.js`, `saveStorage.js`(v4·슬롯), `metaProgress.js`(토벌전), `commands.js`(MERGE), `BlockGrid.js`, `Unit.js`, `Monster.js`, `Projectile.js`
- view·scene: `GameScene.js`, `LobbyScene.js`, `HudView.js`, `LobbyView.js`, `LumpView.js`, `UnitView.js`, `VfxManager.js`, `EffectsView.js`, `textures.js`, `theme.js`, `index.html`, `style.css`
- 기타: `scripts/simulate.mjs`(스테이지 1·5·10·20, 포탑 집결·합체 전략, 합체 통계, 토벌전), 기존 테스트 3개(희귀도·세이브 버전)
- 문서: `docs/GDD.md`, `PROJECT_CONTEXT.md`, `DEVLOG.md`, `docs/handoff.md`, `CLAUDE.md`(data 목록에 `turrets`)

## 4단계에서 바뀐 파일

- 새 파일: `src/data/forge.js`, `src/data/runes.js`, `src/core/forgeLogic.js`, `src/scenes/LobbyScene.js`, `src/scenes/sharedSave.js`, `src/view/LobbyView.js`, `tests/core/forge.test.js`
- data: `materials.js`(룬 추출석, 보스 부산물 표시, 드롭 보정)
- core: `GameState.js`(유물 블록·무보스 클리어 드롭, 장비 보스 피해), `statCalculator.js`(`bossDamageMul`), `commands.js`(대장간 명령), `saveStorage.js`(v3, 불러오기 검증)
- view·scene: `main.js`, `GameScene.js`, `HudView.js`, `VfxManager.js`, `SoundManager.js`, `textures.js`, `theme.js`, `index.html`, `style.css`
- 기타: `scripts/simulate.mjs`(장비 시나리오), `tests/core/stage3.test.js`
- 문서: `docs/GDD.md`, `PROJECT_CONTEXT.md`, `DEVLOG.md`, `docs/handoff.md`, `CLAUDE.md`

## 3단계에서 바뀐 파일

- 새 파일: `src/data/materials.js`, `src/core/stageProgress.js`, `src/core/metaProgress.js`, `src/view/SoundManager.js`, `src/view/SoundThrottle.js`, `scripts/simulate.mjs`, `tests/core/stage3.test.js`
- data: `balance.js`(블록 layer, 소환 하한, 한계값), `mastery.js`(gains·기준·V1 기준), `monsters.js`(보스 2종), `relics.js`(20종·등급), `stages.js`(테마·배율·보스 규칙)
- core: `GameState.js`(스테이지·기믹·보스·전리품·유물 등급·숙련도 지표), `statCalculator.js`(등급 배율, 기믹 보정, 새 효과, 판 전체 스탯, 등급 확률), `MasteryTracker.js`(점수 누적, V1 변환), `saveStorage.js`(버전 2, 마이그레이션, 내보내기·불러오기), `Monster.js`(배율), `stageGenerator.js`(체력 배율)
- view·scene: `GameScene.js`, `HudView.js`, `LumpView.js`, `MonsterView.js`, `EffectsView.js`, `HealthBarView.js`, `textures.js`, `theme.js`, `index.html`, `style.css`
- 테스트: `GameState`, `combat`, `statCalculator`, `summonShop` 테스트를 새 유물·숙련도 모양에 맞게 고침
- 문서: `docs/GDD.md`, `PROJECT_CONTEXT.md`, `DEVLOG.md`, `docs/handoff.md`, `CLAUDE.md`

## 세이브 스키마 (버전 6)

`localStorage`의 키 `tiny-breakers-save`에 `{ "version": 6, "data": { ... } }`로 저장한다. 저장 슬롯은 `tiny-breakers-slot-1`~`3`에 내보내기 문자열과 같은 모양(`savedAt` 포함)으로 둔다. 내보내기 문자열은 여기에 `"game": "tiny-breakers"`가 붙는다.

| 항목 | 모양 | 설명 |
|---|---|---|
| `mastery` | `{ pickaxe, sword, mage, hammer }` 숫자 | 무기별 숙련도 누적 점수 (`data/mastery.js`의 `gains` 기준) |
| `progress` | `{ best, current }` 정수 | `best` 도달한 최고 스테이지(클리어하면 +1), `current` 다음에 시작할 스테이지 |
| `materials` | `{ [재료 id]: 개수 }` | 판이 끝날 때(클리어·패배) 이번 판 전리품을 더한다 |
| `settings` | `{ muted, showDamageNumbers, gameSpeed, graphicsQuality }` | 효과음 끔, 피해 숫자 표시, 배속, 그래픽 품질(`'high'` 기본, `'medium'`, `'low'`. 없으면 높음) |
| `forge` | `{ items, equipped, codex, nextItemId, runes, nextRuneId, runewords }` | 대장간. 아래 참고 |
| `raids` | `{ golem, guardian }` 정수 | 토벌전 클리어 횟수. 해금 여부는 `progress.best`로 판단 |
| `abyss` | 아래 참고 | 심연 탐사 영구 기록 (MVP 5A) |

- 버전 1 → 2 마이그레이션 (`saveStorage.js`의 `MIGRATIONS`): 숙련도만 변환. 무기마다 예전 기준의 레벨과 레벨 안 진행률을 새 기준에서 같은 위치로 옮긴다. 곡괭이는 기준이 같아 그대로.
- 버전 2 → 3: `MIGRATIONS[2]`가 빈 `forge`를 더한다. 다른 항목은 그대로.
- 버전 3 → 4: `MIGRATIONS[3]`이 `settings.showDamageNumbers: true`와 빈 `raids`를 더한다.
- 버전 4 → 5: `MIGRATIONS[4]`가 기본 `abyss`를 더한다. 원정·대장간·설정·슬롯은 그대로 (v4 슬롯과 .json 백업도 불러올 때 옮겨진다).
- 버전 5 → 6 (6H): `MIGRATIONS[5]`. 재료의 `rune*` 개수는 `forge.runes`의 1등급 Lv.1 룬으로(종류당 300개를 넘으면 3개씩 미리 합성), 장비는 `rarity`(일반 1, 보스 부산물 2)를 얻고 소켓 룬은 1등급 룬이 된다. 심연은 스탯 포인트(찍은 것 + 남은 것)를 1:1로 `rebirthEssence`에 돌려주고 `upgrades`는 그대로, 젬은 `tier: 1, exp: 0`과 기존 레벨을 갖는다. 레벨이 50을 넘으면 50으로 맞춘다
- `abyss`: `level`(1~50), `exp`, `bestLevel`(해금 기준), `perks { [레벨]: 특성 id }`, `cycleBossKills`, `runewords { id: true }`, `essence`, `rebirthEssence`, `rebirthCount`, `bestDepth`·`bestAct`(이번 환생 회차), `checkpointAct`(출격할 수 있는 마지막 Act), `upgrades { mightLevel, miningLevel, vitalityLevel, petSlots, visionLevel, expGainLevel, essenceGainLevel, chestNpcRateLevel, portalRateLevel }`, `currentClass`, `unlockedClasses`, `classProgress { kills, blocks, skillCasts, maxDepth, rebirths, actsCleared, bossKills }`(평생 기록, 전직 조건), `skillBoard { sockets: [젬 uid|null ×6] }`, `gems [{ uid, id, tier, level, exp }]`, `nextGemId`, `equipment { weapon, charm, enchant, inventory }`(5B), `nextEquipId`(5B), `pets { captured, activeSlots }`·`expeditionSummonCharges`(5C)
- `abyss.pets` (5C, 버전은 5 그대로): `captured { [몬스터 id]: { count, level } }`, `activeSlots [id|null ×3]`. 불러올 때 `cleanPets`가 모르는 종·1 미만 count를 버리고 level을 count에서 다시 계산하며, 같은 종 중복·포획하지 않은 종·열리지 않은 칸(기본 1 + petSlots)을 비운다. `expeditionSummonCharges`는 0~99 정수
- 장비 `inventory` 항목에 `locked`(5C, 없으면 false)
- `abyss.equipment` (5B, 버전은 5 그대로): `weapon`·`charm`·`enchant`는 가방 장비 uid 또는 null, `inventory`는 `[{ uid, base, slot, tier, depth, stats { 스탯 id: 포인트 }, affixes { 접사 id: 값 } }]`. `Mul` 접사는 1 + 값으로 저장. 불러올 때 `cleanAbyssEquipment`가 모르는 베이스·희귀도, 같은 uid, 없는 uid 장착, 칸이 맞지 않는 장착, 두 칸 중복 장착을 걸러 낸다. `nextEquipId`가 없는 5A 세이브는 가방의 가장 큰 uid + 1(없으면 1)로 맞춘다
- 심연 지형과 안개는 저장하지 않는다. 탐사 결과는 판이 끝날 때 한 번에 정산한다 (탐사 중 창을 닫으면 쓰러진 것으로 정산). 5B부터 화면이 가려질 때마다 '쓰러짐' 임시 정산을 저장하고, 최종 정산이 판 시작 재료를 기준으로 덮어쓴다. 탐사 중 얻거나 산 장비·젬과 상점에 낸 정수는 탐사 중의 `abyss`에 바로 반영되고 정산 때 함께 저장된다
- `forge.items`: `{ id, recipe, rarity, level, failBonus, spent, sockets? }` 배열. `recipe`는 `data/forge.js`의 `RECIPES` id(무기 `w_틀_지역_부산물`, 부적 `charmQuarry` 등), `level` 0~10, `failBonus` 누적 실패 보너스(0~1), `spent` 강화에 쓴 재료(분해 회수용), `sockets`는 무기만 `[룬|null, ...]` (1~3칸). 룬은 `{ uid, id, tier, level, exp }`
- `forge.runes`: 가방에 있는 룬 `[{ uid, id, tier, level, exp }]`, `nextRuneId`, `runewords { [무기 룬워드 id]: true }` 발견 기록
- `forge.equipped`: `{ pickaxe: { weapon, charm }, sword: ..., mage: ..., hammer: ... }`, 값은 item id 또는 null
- `forge.codex`: `{ [recipe id 또는 룬 id]: true }` 한 번이라도 얻은 것(분해해도 남음)
- 불러오기(`importText`)는 각 항목 모양을 검사하고 `cleanForge`로 모르는 레시피·이상한 값·중복 장착을 걸러 낸다

## 재료·룬 id

| 종류 | id |
|---|---|
| 지역 주재료 | `rockShard` 암석 파편, `iceCrystal` 빙결 수정, `ancientGear` 고대 톱니, `obsidian` 화산 흑요석 |
| 몬스터·보스 부산물 | `miteJaw` 진드기 턱뼈, `beetleShell` 딱정벌레 등갑, `golemCore` 골렘의 핵, `guardianHeart` 수호자의 심장 |
| 룬 12종 (재료가 아니라 `forge.runes`) | `runeStone` 돌, `runeIron` 철, `runeWind` 바람, `runeFlame` 불꽃, `runeFang` 송곳니, `runeAbyss` 심연, 6H `runeEmber` 화염 각인, `runeFrost` 빙결 서리, `runeBolt` 번개 축전, `runeLeech` 흡혈 고동, `runePierce` 파쇄 관통, `runeLuck` 행운 유물 |
| 특수 | `runeExtractor` 룬 추출석 |

## 핵심 수치

| 블록 | 체력 | 파편 |
|---|---|---|
| 외피 | 12 | 1 |
| 중층, 유물, 둥지 | 70 | 3 |
| 코어 (9칸, 칸마다) | 1200 | 0 |
| 레이저 포탑 | 210 (중층 ×3) | 12 |

- 스테이지 배율: 스테이지가 1 오를 때마다 블록 체력 +8%, 몬스터 체력 +10%, 몬스터 공격력 +5%. 6J: 11~20스테이지는 그 위에 블록 ×1.03·몬스터 체력 ×1.06·공격 ×1.08·포탑 ×1.045를 스테이지마다 복리로 곱하고(`MID_SCALING`), 21부터는 블록 ×1.07·몬스터 체력 ×1.085·공격 ×1.05·포탑 ×1.06을 곱한다(`HARD_SCALING`)
- 시작: 곡괭이 소인 5명, 파편 0. 소인 최대 150명
- 소환: 1명 26 (할인 하한 14), 5명은 5배. 곡괭이 35%, 검/방패 25%, 마법사 20%, 대형 망치 20%
- 희귀도 (4.5C): 확률 / 체력 / 피해 / 공격 속도 = 일반 78% ×1/×1/×1, 고급 17% ×3.6/×3.3/×1.15, 에픽 4.5% ×13.5/×11.5/×1.25, 전설 0.5% ×50/×40/×1.35. 3합체 3명 → 1명
  - 위 단계 1명 ÷ 아래 단계 3명: 체력 1.20/1.25/1.23, 초당 피해 1.27/1.26/1.24 (고급/에픽/전설)
- 맵: 25×25 (유물 3, 둥지 4, 정예 2, 포탑 1~2), 31×31 (4, 5, 2, 포탑 2~3), 35×35 (5, 6, 2, 포탑 4~5). 덩어리 반지름 = 격자 × 0.452
- 포탑: 사거리 4.8칸, 조준 0.5초, 간격 1.6초, 피해 16(스테이지 배율), 파괴 연쇄 1칸 30. 포탑끼리 5칸 이상
- 코어 힌트: 4칸 안, 2.5초마다. 코어 깊이는 가장 깊은 곳의 70% 이상
- 토벌전: 골렘(5스테이지 배율, 시작 파편 200, 보스 체력 ×3.2), 수호자(10스테이지 배율, 시작 파편 350, 보스 체력 ×4.2) (`bossHpMul`, 6J)
- 레이드 페이즈 (`RAID_PHASES`): 체력 75/50/25%, 동력 수정 2개(보스에서 2.5~4.5칸, 서로 2칸 이상), 보호막 받는 피해 ×0.6, 그로기 3초·받는 피해 ×1.5
  - 골렘: 페이즈 파편 130, 그로기 파편 90, 수정 체력 90 / 수호자: 220, 150, 130 (수정 체력에 스테이지 블록 배율 곱함)
- 유물 가격: 30, 50, 70... (살 때마다 +20). 등급 배율 ★1 0.6 / ★2 1.0 / ★3 1.5 / ★4 2.2 / ★5 3.2, 기본 확률 50/28/14/6/2%
- 숙련도 Lv.10 기준: 곡괭이 21,000 블록, 망치 10,500 블록(5C), 마법사 5,500 (블록 + 처치×5), 검/방패 55,000 피해
- 보스 (6J): 골렘 체력 1,200 피해 24(범위 1.3칸), 수호자 체력 2,200 피해 33(범위 0.6칸). 모두 스테이지 배율 적용
- 대장간 (`data/forge.js`): 재료 값어치(분해 기준) 일반 주재료 6 + 부산물 3, 보스 주재료 10 + 보스 부산물 1. 드롭·소켓은 아래 6H 수치
- 강화 성공률 +0~4 100%(대성공 15%), +5/+6/+7 65/55/45%(대성공 12%), +8 35%(10%로 +10), +9 30%. 실패 보너스 +10%p. 단계당 기본 스탯 +15%
- 강화 비용: 지역 주재료 2+현재 단계, 부산물 1 + (현재 단계 ÷ 3, 내림). 보스 무기는 부산물 자리에 진드기 턱뼈, +7부터 보스 부산물 1
- 분해 회수: 재료 값어치 55% × 희귀도 배율, 강화 30% (내림). 보스 부산물 → 심연 룬 1

### 6J 목표 승률 (`node scripts/simulate.mjs 40 target`, 조건마다 40판)

승률 (이긴 판 평균 시간). 6I = 조정 전, 6J = 조정 후. 앞의 두 열은 예고를 보고 0.3초 뒤 집결 핑으로 피하는 자동 플레이다.

| 대상 | 숙련도 | 장비 | 목표 | 6I | 6J | 6J 회피 안 함 |
|---|---|---|---|---|---|---|
| 1 | 0 | 무장비 | 75~90% | 95% (108초) | 95% (108초) | 95% (108초) |
| 1 | 0 | +0 일반, 룬 T1 1개 | - | 98% (84초) | 98% (84초) | 98% (84초) |
| 2 | 0 | 무장비 | 75~90% | 98% (119초) | 98% (119초) | 98% (119초) |
| 2 | 0 | +0 일반, 룬 T1 1개 | - | 100% (96초) | 100% (96초) | 100% (96초) |
| 3 | 0 | 무장비 | 75~90% | 90% (119초) | 90% (119초) | 90% (119초) |
| 3 | 0 | +0 일반, 룬 T1 1개 | - | 90% (95초) | 90% (95초) | 90% (95초) |
| 4 | 0 | 무장비 | 75~90% | 75% (129초) | 75% (129초) | 75% (129초) |
| 4 | 0 | +0 일반, 룬 T1 1개 | - | 80% (94초) | 80% (94초) | 80% (94초) |
| 5 | 0 | 무장비 | 75~90% | 100% (130초) | 100% (133초) | 98% (136초) |
| 5 | 0 | +0 일반, 룬 T1 1개 | - | 98% (106초) | 95% (105초) | 98% (109초) |
| 10 | 3 | 무장비 | 35~55% | 65% (168초) | 60% (164초) | 55% (168초) |
| 10 | 3 | +0 일반, 룬 T1 1개 | - | 80% (143초) | 68% (141초) | 73% (142초) |
| 10 | 3 | +5 고급, 룬 T1 2개, 부적 +5 | 75~85% | 90% (113초) | 90% (115초) | 93% (111초) |
| 15 | 4 | 무장비 | - | 88% (149초) | 55% (191초) | 55% (181초) |
| 15 | 4 | +0 일반, 룬 T1 1개 | - | 95% (123초) | 75% (135초) | 68% (133초) |
| 15 | 4 | +5 고급, 룬 T1 2개, 부적 +5 | - | 95% (99초) | 90% (120초) | 93% (122초) |
| 20 | 5 | 무장비 | - | 88% (148초) | 40% (170초) | 45% (175초) |
| 20 | 5 | +0 일반, 룬 T1 1개 | - | 98% (120초) | 50% (174초) | 53% (178초) |
| 20 | 5 | +5 고급, 룬 T1 2개, 부적 +5 | 50~70% | 93% (100초) | 68% (136초) | 68% (144초) |
| 20 | 5 | +5 고급, 룬 T3 2개, 부적 +5 | - | 98% (91초) | 57% (126초) | 57% (122초) |
| 20 | 5 | +8 에픽, 룬 T1 3개, 부적 +8 | - | 95% (86초) | 75% (129초) | 73% (128초) |
| 20 | 5 | +8 에픽, 룬 T3 3개, 부적 +8 | - | 100% (82초) | 78% (108초) | 78% (108초) |
| 25 | 7 | +5 고급, 룬 T1 2개, 부적 +5, 아티팩트 8종 | - | 100% (99초) | 100% (108초) | 98% (105초) |
| 25 | 7 | +8 에픽, 룬 T1 3개, 부적 +8, 아티팩트 8종 | - | 100% (87초) | 100% (94초) | 100% (95초) |
| 25 | 7 | +8 에픽, 룬 T3 3개, 부적 +8, 아티팩트 8종 | 60~80% | 100% (79초) | 93% (92초) | 95% (90초) |
| 30 | 8 | +5 고급, 룬 T1 2개, 부적 +5, 아티팩트 8종 | - | 65% (182초) | 48% (168초) | 45% (167초) |
| 30 | 8 | +8 에픽, 룬 T1 3개, 부적 +8, 아티팩트 8종 | - | 80% (147초) | 60% (128초) | 60% (131초) |
| 30 | 8 | +8 에픽, 룬 T3 3개, 부적 +8, 아티팩트 8종 | 60~80% | 70% (125초) | 73% (141초) | 73% (136초) |
| 골렘 토벌전 | 3 | 무장비 | - | 88% (35초) | 30% (64초) | 35% (60초) |
| 골렘 토벌전 | 3 | +5 고급, 룬 T1 2개, 부적 +5 | 50~75% | 100% (25초) | 78% (53초) | 78% (57초) |
| 수호자 토벌전 | 4 | 무장비 | - | 78% (45초) | 40% (60초) | 35% (66초) |
| 수호자 토벌전 | 4 | +5 고급, 룬 T1 2개, 부적 +5 | 50~75% | 93% (37초) | 83% (60초) | 73% (54초) |

- 목표보다 쉬운 곳: 1·2·5스테이지 무장비(95~100%, 초반 보호를 우선), 10스테이지(목표 상한보다 5%p 위), 25스테이지 +8 T3(93%, 보스가 골렘 하나뿐이라 20·30보다 쉽다), 토벌전 +5(78·83%, 목표 상한 75%)
- 원정에서는 회피가 보스 패턴 피해 비중을 약 30~40%에서 12~28%로 줄이지만 승률 차이는 작다. 패배는 주로 둥지·포탑과 파편 부족에서 온다
- 40판이면 흔들림이 약 ±8%p다

### 6J 기본 전략 (`node scripts/simulate.mjs 10 base`, 조건마다 10판, 장비 없음, 6I 승수 → 6J)

| 스테이지 | 플레이 방식 | 숙련도 0 | 숙련도 5 | 숙련도 10 |
|---|---|---|---|---|
| 1 | 1.5초마다 소환만 | 10/10 → 10/10 (105초) | 10/10 → 10/10 (70초) | 10/10 → 10/10 (62초) |
| 1 | 소환하면서 유물도 구매 | 10/10 → 10/10 (105초) | 10/10 → 10/10 (69초) | 10/10 → 10/10 (62초) |
| 1 | 5초에 1명씩 느긋하게 | 10/10 → 10/10 (146초) | 10/10 → 10/10 (108초) | 10/10 → 10/10 (88초) |
| 1 | 소환·유물 + 포탑 집결 | 10/10 → 10/10 (114초) | 10/10 → 10/10 (70초) | 10/10 → 10/10 (66초) |
| 1 | 소환·유물 + 포탑 집결 + 30명부터 일괄 합체 | 10/10 → 10/10 (112초) | 10/10 → 10/10 (69초) | 10/10 → 10/10 (66초) |
| 5 | 1.5초마다 소환만 | 8/10 → 8/10 (149초, 보스 0.8) | 10/10 → 10/10 (87초, 보스 1.0) | 10/10 → 10/10 (72초, 보스 1.0) |
| 5 | 소환하면서 유물도 구매 | 8/10 → 9/10 (142초, 보스 0.9) | 10/10 → 10/10 (83초, 보스 1.0) | 10/10 → 10/10 (70초, 보스 1.0) |
| 5 | 5초에 1명씩 느긋하게 | 10/10 → 10/10 (184초, 보스 0.9) | 10/10 → 9/10 (176초, 보스 0.9) | 10/10 → 10/10 (118초, 보스 1.0) |
| 5 | 소환·유물 + 포탑 집결 | 9/10 → 10/10 (145초, 보스 1.0) | 10/10 → 10/10 (89초, 보스 1.0) | 10/10 → 10/10 (75초, 보스 1.0) |
| 5 | 소환·유물 + 포탑 집결 + 30명부터 일괄 합체 | 9/10 → 10/10 (142초, 보스 1.0) | 10/10 → 10/10 (87초, 보스 1.0) | 10/10 → 10/10 (75초, 보스 1.0) |
| 10 | 1.5초마다 소환만 | 5/10 → 5/10 (206초, 보스 1.1) | 6/10 → 4/10 (151초, 보스 0.8) | 9/10 → 9/10 (140초, 보스 1.8) |
| 10 | 소환하면서 유물도 구매 | 6/10 → 6/10 (175초, 보스 1.2) | 6/10 → 4/10 (152초, 보스 0.8) | 9/10 → 9/10 (135초, 보스 1.7) |
| 10 | 5초에 1명씩 느긋하게 | 5/10 → 6/10 (338초, 보스 1.1) | 5/10 → 5/10 (231초, 보스 1.0) | 9/10 → 9/10 (157초, 보스 1.6) |
| 10 | 소환·유물 + 포탑 집결 | 6/10 → 6/10 (202초, 보스 1.0) | 6/10 → 4/10 (196초, 보스 0.9) | 8/10 → 9/10 (125초, 보스 1.8) |
| 10 | 소환·유물 + 포탑 집결 + 30명부터 일괄 합체 | 6/10 → 6/10 (199초, 보스 1.0) | 6/10 → 4/10 (194초, 보스 0.9) | 8/10 → 9/10 (124초, 보스 1.8) |
| 20 | 1.5초마다 소환만 | 5/10 → 1/10 (322초, 보스 0.3) | 6/10 → 4/10 (243초, 보스 0.8) | 10/10 → 9/10 (193초, 보스 1.6) |
| 20 | 소환하면서 유물도 구매 | 5/10 → 1/10 (353초, 보스 0.3) | 7/10 → 4/10 (212초, 보스 0.8) | 10/10 → 8/10 (192초, 보스 1.4) |
| 20 | 5초에 1명씩 느긋하게 | 5/10 → 1/10 (350초, 보스 0.2) | 6/10 → 2/10 (213초, 보스 0.6) | 8/10 → 3/10 (179초, 보스 0.6) |
| 20 | 소환·유물 + 포탑 집결 | 7/10 → 2/10 (189초, 보스 0.4) | 7/10 → 2/10 (189초, 보스 0.4) | 8/10 → 3/10 (128초, 보스 0.7) |
| 20 | 소환·유물 + 포탑 집결 + 30명부터 일괄 합체 | 7/10 → 2/10 (188초, 보스 0.4) | 7/10 → 2/10 (188초, 보스 0.4) | 8/10 → 3/10 (127초, 보스 0.7) |

- 1~5스테이지는 그대로다. 10판 표라 한두 판 차이는 잡음이다

### 6J 3합체 A/B (`node scripts/simulate.mjs 20 ab`, 조건마다 20판, 숙련도 5, 장비 없음, 6I → 6J)

| 스테이지 | 조건 | 승률 | 평균 클리어 | 끝날 때 머릿수 |
|---|---|---|---|---|
| 10 | 합체 안 함 | 12/20 → 10/20 | 154초 → 151초 | 49.8 → 43.8 |
| 10 | 3합체 적극 사용 | 14/20 → 13/20 | 133초 → 130초 | 59.1 → 56.8 |
| 20 | 합체 안 함 | 18/20 → 7/20 | 172초 → 213초 | 70.5 → 28.6 |
| 20 | 3합체 적극 사용 | 18/20 → 7/20 | 157초 → 198초 | 89.4 → 35.4 |
| 5 | 합체 안 함 | 20/20 → 20/20 | 100초 → 99초 | 66.4 → 63.1 |
| 5 | 3합체 적극 사용 | 20/20 → 20/20 | 96초 → 94초 | 74.9 → 80.0 |

### 6J 보스 토벌전 (`node scripts/simulate.mjs 20 raid`, 조건마다 20판, 예고를 피하지 않음, 6I → 6J)

| 토벌전 | 합체 | 장비 | 숙련도 0 | 숙련도 5 | 숙련도 10 |
|---|---|---|---|---|---|
| 골렘 토벌전 | 합체 안 함 | 장비 없음 | 9/20 (39초) → 3/20 (55초) | 16/20 (36초) → 6/20 (57초) | 18/20 (30초) → 9/20 (39초) |
| 골렘 토벌전 | 합체 안 함 | 일반 +5 (턱니) | 16/20 (35초) → 5/20 (48초) | 18/20 (29초) → 11/20 (46초) | 19/20 (27초) → 14/20 (41초) |
| 골렘 토벌전 | 3합체 적극 사용 | 장비 없음 | 14/20 (41초) → 4/20 (59초) | 17/20 (28초) → 8/20 (55초) | 20/20 (28초) → 13/20 (45초) |
| 골렘 토벌전 | 3합체 적극 사용 | 일반 +5 (턱니) | 17/20 (33초) → 6/20 (50초) | 19/20 (25초) → 12/20 (45초) | 20/20 (24초) → 15/20 (42초) |
| 수호자 토벌전 | 합체 안 함 | 장비 없음 | 11/20 (48초) → 7/20 (50초) | 13/20 (37초) → 6/20 (44초) | 16/20 (33초) → 8/20 (48초) |
| 수호자 토벌전 | 합체 안 함 | 일반 +5 (턱니) | 13/20 (37초) → 8/20 (44초) | 15/20 (34초) → 12/20 (50초) | 19/20 (33초) → 15/20 (51초) |
| 수호자 토벌전 | 3합체 적극 사용 | 장비 없음 | 12/20 (45초) → 7/20 (65초) | 15/20 (39초) → 8/20 (61초) | 18/20 (38초) → 13/20 (64초) |
| 수호자 토벌전 | 3합체 적극 사용 | 일반 +5 (턱니) | 17/20 (45초) → 10/20 (65초) | 18/20 (40초) → 14/20 (56초) | 20/20 (35초) → 19/20 (55초) |

### 6J 대장간 장비 (조건마다 10판, 6I 승수 → 6J)

| 스테이지 | 장비 | 숙련도 0 | 숙련도 5 |
|---|---|---|---|
| 10 | 장비 없음 | 6/10 → 6/10 (202초) | 6/10 → 4/10 (196초) |
| 10 | 일반 +5 (턱니) | 6/10 → 5/10 (164초) | 8/10 → 8/10 (123초) |
| 10 | 일반 +5 + 부적 +5 | 6/10 → 4/10 (160초) | 9/10 → 9/10 (111초) |
| 10 | 보스 +8 (수호자) + 룬 3개 + 부적 +8 | 9/10 → 9/10 (131초) | 10/10 → 10/10 (91초) |
| 20 | 장비 없음 | 7/10 → 2/10 (189초) | 7/10 → 2/10 (189초) |
| 20 | 일반 +5 (턱니) | 4/10 → 4/10 (300초) | 7/10 → 6/10 (189초) |
| 20 | 일반 +5 + 부적 +5 | 7/10 → 4/10 (215초) | 9/10 → 5/10 (192초) |
| 20 | 보스 +8 (수호자) + 룬 3개 + 부적 +8 | 9/10 → 3/10 (138초) | 10/10 → 6/10 (149초) |

### 숙련도 성장 속도 (숙련도 0, 포탑 집결, 스테이지 1~10 평균, 4.5C)

| 무기 | 판당 점수 | Lv.10까지 |
|---|---|---|
| 곡괭이 | 블록 약 174 | 약 121판 |
| 대형 망치 | 블록 약 86 | 약 140판 |
| 마법사 | 블록+처치×5 약 55 | 약 100판 |
| 검/방패 | 피해 약 690 | 약 80판 |

- 4.5A보다 망치가 느려졌다 (약 103판 → 140판). 소환 값이 올라 소인 수가 줄고, 망치 비중이 높은 판에서 블록을 다른 병종이 나눠 가진 영향으로 본다.

### 판당 평균 재료 (위와 같은 판)

스테이지 1~10, 10판씩: 암석 파편 4.62, 빙결 수정 3.67, 고대 톱니 2.52, 화산 흑요석 2.16, 진드기 턱뼈 2.39, 딱정벌레 등갑 1.00, 골렘의 핵 0.16, 수호자의 심장 0.06, 룬: 바람 0.34, 철 0.25, 돌 0.25, 송곳니 0.26, 불꽃 0.21, 심연 0.28, 룬 추출석 0.30

## 심연 탐사 수치 (5A, 모두 `src/data/abyss*.js`)

- 지도: 폭 29칸(6M부터 37/41/47칸), 청크 25행(1행 = 1m), 출발 0~2행은 뚫려 있음. 청크마다 지렁이 굴 2~4개, 광맥 덩어리 2~4개(40m부터 수정맥). 단단한 암석 비율 8% + 0.35%/m (최대 45%). 50m마다 보스방(관문 위 9행, 좌우 벽 3칸, 윗줄 가운데 3칸 입구)
- 타일: 암석 체력 20·경험치 3, 단단한 암석 45·7, 금맥 28·18(6배), 수정맥 36·24(8배). 타일 체력 ×(1 + 깊이×0.015)
- 몬스터: 체력 ×(1 + 깊이×0.02), 피해 ×(1 + 깊이×0.012), 경험치 ×(1 + 깊이×0.015), 150m 너머 50m마다 ×1.35 추가. 청크당 4 + 0.04/m마리(최대 11)
- 6스탯 (0포인트 값 / 포인트당): 공격력 10 / +1.5, 채굴력 8 / +1.2, 이동 속도 4.2칸/초 / +2%, 공격 간격 0.42초 ÷ (1 + 2%×p), 최대 체력 100 / +12, 포획 스탯 0 / +4%
- 레벨: 요구 경험치 floor(20 × L^1.5), 만렙 50, 레벨마다 공격·채굴·체력 자동 상승 (6H 수치). 레벨업하면 최대 체력의 40% 회복 (6J)
- 시야 5.5칸 + 시야 특성 0.5칸/단계. 대시 3칸 0.15초, 무적 0.26초, 대기 1.6초. 맞은 뒤 무적 0.35초
- 직업 기본 공격 (공격 간격 배율·피해 배율): 견습 굴착꾼 근접 1.25칸 ×0.85·×1, 기사 넓은 베기 170° ×1.05·×1.15, 대마법사 마법탄 6.5칸 ×1.1·×0.95, 대지파괴자 3×3 ×1.45·×1.3, 공허파괴자 200° ×0.9·×1.35
- 액티브 (공격력 배율 / 채굴력 배율 / 대기): 강타 채굴 2.2 / 2.6 / 3초, 화염구 1.8 / 1.4 / 2.5초(관통 1, 폭발 1.2칸), 대지 강타 1.9 / 2 / 5초(반경 2.2, 둔화 45% 2.2초), 회전 베기 0.9×3타 / 0.8 / 4초
- 젬 레벨업 정수 20×레벨(최대 10), 액티브 피해·채굴 +12%/레벨, 수치형 보조 룬 효과 +10%/레벨, 개수·기능형 보조 룬은 링크 스킬 피해 +5%/레벨 (아래 "룬 레벨업 체감 개선에서 정한 것")
- 보스 (깊이 강화 없음, Act 4부터 ×1.35씩): 6J: 동굴 군주 체력 7,500·피해 21, 수정 여왕 18,000·36, 심연의 거신 39,000·50. 강타 예고 0.9초. 처치 정수 25/60/120, 경험치 400/1100/2600
- 드롭: 광맥 보조 룬 2.8%, 액티브 젬 1%, 지역 재료 35%, 정수 30%. 100m부터 광맥 희귀 룬 0.4%. 몬스터 재료 12%, 정수 15%, 보조 룬 0.6%
- 정수 특성 값 = 30 또는 25 × (단계 + 1). 환생 정수 = 최고 깊이 + 깬 Act × 50
- 5A 당시 자동 플레이(곧장 파 내려가며 Q, 포인트는 공격·체력 반반, 10시드): 20m까지 15~25초, 44m까지 40~53초, 첫 판은 Lv 3~4로 동굴 군주 체력을 절반쯤 깎고 쓰러진다 (3판은 그 전에 쓰러짐). 몇 판 레벨을 올리고 광맥·젬을 모아야 Act 1을 깬다

## 심연 5B 수치 (모두 `src/data/abyss*.js`)

- 장비 희귀도 (스탯 배율 / 접사 수 / 접사 배율 / 분해 정수): 일반 1 / 0 / - / 3, 고급 1.6 / 1 / 1 / 8, 에픽 2.4 / 2 / 1.4 / 20, 전설 3.5 / 3 / 1.9 / 50. 스탯 ×(1 + 깊이×1.2%), 분해 ×(1 + 깊이×1%). 가방 40칸, 받는 피해 감소 상한 40% (6J)
- 접사 범위(고급 기준): 스킬 피해 6~12%, 보스 피해 8~15%, 시야 0.5~1칸, 경험치 5~10%, 정수 6~12%, 받는 피해 감소 3~6%
- 상자: 청크당 3번 × 40% × (1 + 0.12 × 특성 단계). 등급 무게 일반 1, 황금 0.12 + 0.004/m, 심연 0.02 + 0.0015/m. 정수 일반 3~6, 황금 8~14, 심연 20~35 (×(1 + 깊이×1%)), 지역 재료 1~2 / 2~3 / 2~4. 장비 희귀도 범위 안에서 낮은 쪽 3 : 높은 쪽 1. 심연 상자 원정 특수 재료 50%
- 상호작용 거리: [F] 1.3칸, 몸으로 상자 열기 0.7칸
- 상인: 12m부터 청크당 14% × (1 + 0.12 × 특성 단계), 한 판 최대 2명, 이웃 청크 금지. 장비 희귀도 고급 5 : 에픽 3 : 전설 1, 장비 값 = 분해 정수 × 4, 액티브 젬 60, 희귀 룬 90, 치유 물약 25, 탐광 등불 35 (젬·소모품은 ×(1 + 깊이×1%))
- 포탈: 환생 1회 이상, 25m부터 청크당 18% × (1 + 0.15 × 특성 단계), 청크당 최대 1기, 재진입 대기 1.2초. 석실 19×19
- 히든 보스 (6J: 환생 1회마다 체력·피해 +40%): 공허의 포식자 체력 13,000·피해 22 / 수정 거울 군주 10,500·20, 반사 수정 2개(체력 160) 12초마다, 수정이 있으면 받는 피해 ×0.4 / 심연의 대장장이 14,000·23. 패턴 수치는 아래 6G. 보상 경험치 900·정수 70
- 장비 드롭: Act 보스 1개(고급 3 : 에픽 1), 광맥 2%(일반~고급)
- 벽 우회 BFS: 반경 9칸, 노드 80개, 0.35초마다

## 6M 수치 (`src/data/abyssBalance.js`, `abyssVillages.js`)

- 폭: Act 1 37칸, Act 2 41칸, Act 3부터 47칸 (예전 29칸의 +28% / +41% / +62%). 마을 층은 마을 쪽으로 14칸 더. 보스방 바닥은 23칸 그대로
- 층: 1층 = 10m. 5층 = 50m 일대, 15층 = 150m, 25층 = 250m (모두 Act 보스를 넘긴 바로 다음이라 체크포인트에서 시작해 갈 수 있다)
- 안전 구역: 가로 반지름 7칸, 세로 4칸 타원. 둘레 3칸은 몬스터가 태어나지 않는다
- 축복(이번 탐사 동안 하나): 이동 속도 +12% / 채굴력 +15% / 드롭률 +15%
- 장로 선물(마을마다 한 번): 고급 서리 망토 / 심연 룬 T3 / 수호자의 심장 2개
- 캠프 상인(깊이 비례로 비싸짐): 물약, 탐광 등불, 강화 재료 두 가지, 방어구 한 벌(태엽 갑옷 고급 / 흑요석 흉갑 희귀 / 심연의 로브 희귀)
- 석판: 6m부터 청크(25m)마다 40%. 경험치 40, 정수 6에서 시작해 1m마다 2% 증가. 10편을 다 모은 뒤에는 40%만

## 6L 수치 (`src/data/armors.js`, `gearDrops.js`, `crossDrops.js`, `theme.js`)

- 방어구(일반 +0, 체력 / 받는 피해 / 저항): 가죽 조끼 +8% / -3%, 채석장 판금 +10% / -5% / 폭발 8%, 서리 망토 +9% / -4% / 빙결 18%, 태엽 갑옷 +12% / -5% / 폭발 12%, 흑요석 흉갑 +10% / -5% / 화염 18%, 심연의 로브 +14% / -6% / 화염·빙결 8%, 골렘 요새 갑주 +20% / -7% / 폭발 14%, 수호자의 판금 +18% / -9% / 세 저항 8%
- 강화 +1마다 기본값의 8% (무기·부적 15%). 희귀도 배율은 무기와 같다. 저항은 40%까지
- 드롭(원정): 유물 블록 1.5%, 정예 1%, 클리어 8%, 준보스 12%, 보스 22%, 토벌전 35%. 보스 방어구는 그중 60%
- 드롭(심연): 일반 상자 1.2%, 황금 5%, 심연 상자 10%, Act 보스 16%, 히든 보스 22%. 심연의 로브는 심연에서만(그중 35%)
- 광채: 원정 장비 +5부터 반짝임, +8부터 오라. 심연 장비는 강화가 없어 에픽 반짝임, 전설 오라

## 6K 수치 (`theme.js`의 `DROP_VIEW`·`DROP_FX`)

- 드롭: 튀기 0.42초·34px, 튕김 0.19초, 머묾 일반 0.26 / 고급 0.62 / 희귀 1.3 / 에픽 2.1초, 흡수 0.36초(심연)·0.52초(원정). 크기 26px(화면에서도 26px 이상) × 1 / 1.1 / 1.25 / 1.4. 한 화면 36개까지, 넘으면 바로 흡수
- 등급: 룬 T1 일반, T2 고급, T3 희귀, T4~5 에픽. 액티브 젬·희귀 보조 룬은 희귀부터. 장비는 일반·고급 / 에픽·전설과 보스 장비는 에픽. 소환권 에픽, 보스 재료 희귀, 룬 추출석 고급
- 빛기둥 희귀 92px, 에픽 168px. 겹 수 품질 높음 3 / 보통 2 / 낮음 1. 배너 2.2초(밀리면 최대 4개), 가장자리 빛 0.62초(0.9초 간격, 낮음 품질·움직임 줄이기에서는 끔)

## 6J 수치 (`src/data/{stages,monsters,abyssMonsters,abyssBalance,abyssEquipment}.js`)

- 스테이지 배율·원정 보스·토벌전은 "핵심 수치", 심연 보스 체력·피해는 "심연 탐사 수치"
- 심연 보스 몰아치기 저항 (`ABYSS_BOSS_RULES.burstResist`): 최근 2초 피해 속도 r(최대 체력 비율/초)이 0.0072를 넘으면 받는 비율 = (0.0072 ÷ r) × (1 + ln(r ÷ 0.0072)). 화력이 셀수록 언제나 더 빨리 잡지만 순식간에 녹지는 않는다. 쉬면 풀린다
- 레벨업 회복 40%, 받는 피해 감소 상한 40%, 히든 보스 환생당 +40%

### 6J 심연 보스 벤치마크 (`node scripts/simulate.mjs 20 abyss`, 조건마다 20판)

예고를 0.25초 뒤 피하는 자동 플레이. 룬워드는 칼날 폭풍 + 운석 탄막.

| 보스 | 스펙 | 룬워드 | 6I 승률 / 시간 / 패턴 | 6J 승률 / 시간 / 패턴 | 6J 회피 안 함 |
|---|---|---|---|---|---|
| 동굴 군주 | 부족 (Lv.9, 공격 26, 체력 204) | 없음 | 100% / 10초 / 3.8회 | 0% / 실패, 보스 체력 33% 남음 / 16.8회 | 0% (실패, 보스 체력 59% 남음) |
| 동굴 군주 | 적정 (Lv.14, 공격 38, 체력 323) | 없음 | 100% / 6초 / 1.9회 | 100% / 54초 / 19.6회 | 40% (55초) |
| 동굴 군주 | 적정 (Lv.14, 공격 38, 체력 323) | T1 2개 | 100% / 2초 / 0.8회 | 100% / 41초 / 14.8회 | 100% (40초) |
| 동굴 군주 | 적정 (Lv.14, 공격 38, 체력 323) | T3 2개 | 100% / 0초 / 0.0회 | 100% / 34초 / 12.2회 | 100% (33초) |
| 동굴 군주 | 환생 3회 (Lv.22, 공격 116, 체력 560) | T3 2개 | 100% / 0초 / 0.0회 | 100% / 19초 / 7.3회 | 100% (19초) |
| 수정 여왕 | 부족 (Lv.17, 공격 47, 체력 392) | 없음 | 100% / 11초 / 4.0회 | 0% / 실패, 보스 체력 40% 남음 / 15.0회 | 0% (실패, 보스 체력 64% 남음) |
| 수정 여왕 | 적정 (Lv.26, 공격 67, 체력 551) | 없음 | 100% / 4초 / 1.6회 | 100% / 49초 / 17.5회 | 50% (51초) |
| 수정 여왕 | 적정 (Lv.26, 공격 67, 체력 551) | T1 2개 | 100% / 1초 / 0.2회 | 100% / 38초 / 13.4회 | 95% (37초) |
| 수정 여왕 | 적정 (Lv.26, 공격 67, 체력 551) | T3 2개 | 100% / 0초 / 0.0회 | 100% / 31초 / 11.2회 | 100% (29초) |
| 수정 여왕 | 환생 3회 (Lv.34, 공격 192, 체력 771) | T3 2개 | 100% / 0초 / 0.0회 | 100% / 21초 / 7.7회 | 100% (20초) |
| 심연의 거신 | 부족 (Lv.25, 공격 62, 체력 508) | 없음 | 100% / 15초 / 6.1회 | 0% / 실패, 보스 체력 55% 남음 / 15.1회 | 0% (실패, 보스 체력 79% 남음) |
| 심연의 거신 | 적정 (Lv.38, 공격 120, 체력 827) | 없음 | 100% / 5초 / 1.8회 | 100% / 51초 / 20.0회 | 20% (53초) |
| 심연의 거신 | 적정 (Lv.38, 공격 120, 체력 827) | T1 2개 | 100% / 1초 / 0.1회 | 100% / 38초 / 15.2회 | 80% (35초) |
| 심연의 거신 | 적정 (Lv.38, 공격 120, 체력 827) | T3 2개 | 100% / 0초 / 0.0회 | 100% / 32초 / 12.6회 | 95% (29초) |
| 심연의 거신 | 환생 4회 (Lv.46, 공격 248, 체력 981) | T3 2개 | 100% / 0초 / 0.0회 | 100% / 23초 / 8.9회 | 100% (21초) |
| 공허의 포식자 | 부족 (Lv.20, 공격 50, 체력 413) | 없음 | 100% / 18초 / 9.3회 | 0% / 실패, 보스 체력 72% 남음 / 13.2회 | 0% (실패, 보스 체력 81% 남음) |
| 공허의 포식자 | 적정 (Lv.30, 공격 92, 체력 637) | 없음 | 100% / 6초 / 3.4회 | 95% / 56초 / 28.1회 | 35% (57초) |
| 공허의 포식자 | 적정 (Lv.30, 공격 92, 체력 637) | T1 2개 | 100% / 3초 / 1.3회 | 100% / 43초 / 21.8회 | 80% (43초) |
| 공허의 포식자 | 적정 (Lv.30, 공격 92, 체력 637) | T3 2개 | 100% / 2초 / 0.5회 | 100% / 36초 / 18.3회 | 90% (35초) |
| 공허의 포식자 | 환생 4회 (Lv.38, 공격 198, 체력 809) | T3 2개 | 100% / 1초 / 0.0회 | 100% / 31초 / 15.8회 | 75% (31초) |
| 수정 거울 군주 | 부족 (Lv.20, 공격 50, 체력 413) | 없음 | 80% / 26초 / 16.3회 | 0% / 실패, 보스 체력 73% 남음 / 20.1회 | 0% (실패, 보스 체력 82% 남음) |
| 수정 거울 군주 | 적정 (Lv.30, 공격 92, 체력 637) | 없음 | 100% / 6초 / 3.3회 | 90% / 71초 / 43.1회 | 10% (78초) |
| 수정 거울 군주 | 적정 (Lv.30, 공격 92, 체력 637) | T1 2개 | 100% / 3초 / 1.1회 | 100% / 48초 / 28.6회 | 65% (53초) |
| 수정 거울 군주 | 적정 (Lv.30, 공격 92, 체력 637) | T3 2개 | 100% / 1초 / 0.3회 | 100% / 38초 / 22.8회 | 95% (41초) |
| 수정 거울 군주 | 환생 4회 (Lv.38, 공격 198, 체력 809) | T3 2개 | 100% / 1초 / 0.0회 | 100% / 33초 / 19.6회 | 55% (36초) |
| 심연의 대장장이 | 부족 (Lv.20, 공격 50, 체력 413) | 없음 | 45% / 22초 / 9.5회 | 0% / 실패, 보스 체력 75% 남음 / 12.2회 | 0% (실패, 보스 체력 84% 남음) |
| 심연의 대장장이 | 적정 (Lv.30, 공격 92, 체력 637) | 없음 | 100% / 7초 / 3.4회 | 65% / 62초 / 26.6회 | 10% (60초) |
| 심연의 대장장이 | 적정 (Lv.30, 공격 92, 체력 637) | T1 2개 | 100% / 4초 / 1.4회 | 90% / 45초 / 21.2회 | 40% (44초) |
| 심연의 대장장이 | 적정 (Lv.30, 공격 92, 체력 637) | T3 2개 | 100% / 2초 / 0.6회 | 100% / 36초 / 16.9회 | 70% (35초) |
| 심연의 대장장이 | 환생 4회 (Lv.38, 공격 198, 체력 809) | T3 2개 | 100% / 1초 / 0.0회 | 95% / 32초 / 14.6회 | 25% (33초) |

- 목표 40~75초: 적정 스펙은 모두 49~71초, T1 룬워드는 38~48초, T3은 31~38초. 패턴은 적정 스펙이면 늘 11번 이상 본다
- 심연에서는 회피가 승패를 가른다 (적정 스펙 거신 100% ↔ 20%, 대장장이 65% ↔ 10%)
- 환생하면 Act 보스는 19~23초로 빨라지고, 히든 보스는 환생당 +40%라 31~33초

## 6I 수치 (`src/data/{monsters,stages,materials,crossDrops,gearDrops,abyssPets}.js`)

- 몬스터 8종의 체력·피해·특성, 양방향 드롭 확률표는 GDD 5장과 14장 6I
- 둥지당 마릿수: 일반 3/4/5 (25/31/35칸), 정예 1~2
- 준보스: 체력 ×0.45, 피해 ×0.65, 크기 ×0.8, 파편 40/80. 주재료 3 확정, 테마 룬 15%, 추출석 12%, 장비 25%
- 원정 룬 확률: 유물 블록 6%(행운 3%), 클리어 25%, 일반 몬스터 0.6%, 정예 약 3%, 보스 40%
- 심연 젬 확률: 광맥 보조 2.8%·액티브 1%, 100m+ 희귀 0.4%, 일반 상자 40%, 황금 상자 희귀 10%, 심연 상자 희귀 25%, Act 보스 40%(첫 처치 확정), 히든 보스 45%

## 6H 수치 (`src/data/{growth,gearDrops,runes,abyssBalance,abyssSkills}.js`)

- 장비 희귀도 일반/고급/에픽/전설: 기본 스탯 ×1/1.1/1.22/1.36, 분해 ×1/1.5/2.2/3.2, 소켓 1/2/3칸 70/26/4, 42/44/14, 16/50/34, 4/36/60%
- 장비 드롭: 유물 블록 12%, 정예 4%, 준보스 25%, 클리어 35%, 보스 70%(그중 보스 장비 75%), 토벌전 1개 확정 + 40%
- 구간별 희귀도(%) · 룬 등급 T1~T4(%): 1~5 86/13/1/0 · 100 | 6~10 60/32/7.5/0.5 · 94/6 | 11~20 36/42/19/3 · 78/20/2 | 21~30 14/40/35/11 · 52/36/11/1 | 31~ 5/28/45/22 · 32/40/23/5. 보스는 한 구간 위, 토벌전 골렘 11~20·수호자 21~30 구간
- 룬 등급 ×1/1.35/1.75/2.2/2.7, 레벨마다 +5%. 요구 경험치 40 × 레벨^1.5, 블록 1·적중 0.05·처치 4·보스 80
- 젬 등급 액티브 ×1/1.2/1.42/1.68/2, 보조 ×1/1.12/1.26/1.42/1.6. 레벨마다 액티브 +8%·보조 +6%. 요구 90 × 레벨^1.5, 블록 1·시전 2·적중 0.25·처치 3·보스 80. 메아리 상한 100%, 재사용 대기 하한 ×0.45
- 젬 드롭 등급 T1~T4(%): 0m 100 | 50m 90/10 | 100m 74/23/3 | 150m 55/34/10/1 | 250m 36/40/20/4. 보스·심연 상자는 한 줄 아래
- 룬워드 등급 배율 0.65/0.8/1/1.15/1.3
- 레벨마다 공격 0.9·채굴 0.7·체력 7. 환생: 레벨 1.5, 깊이 1m 0.8, 보스 25(12마리까지), 만렙 +25%
- 접사 재굴림: 분해 정수 × 1.5

## 6G 수치 (`src/data/abyssMonsters.js`, `monsters.js`, `weapons.js`)

피해는 보스 공격력 배율, 거리는 칸. 괄호 안 "2P"는 2페이즈 값.

- 공통: 2페이즈 체력 50%, 포효 0.6초, 쿨타임 ×0.85, 거리 가중치 2.5칸(가까움)~6칸(멂). 몸이 닿을 때 치는 간격 2.2초
- 패턴 사이 간격: 동굴 군주 2.6초, 수정 여왕 2.4초, 거신 2.2초, 포식자·거울 군주 1.7초, 대장장이 2초
- 동굴 군주: 강타 반경 2.6 ×1.6 / 도약 2.2 ×1.5, 예고 0.85초(2P 2연속) / 거미줄 2곳 반경 1.5, 4.5초, 이동 ×0.65 / 독탄 3발 16° ×0.8(2P 5발)
- 수정 여왕: 강타 2.9 ×1.6 / 십자 광선 13칸 폭 1.1 ×1.4, 예고 0.85초(2P 0.5초 뒤 X자) / 유도 수정 3발 ×0.75, 초당 75° 2.2초 / 도넛 1.8~4.6 ×1.3, 둔화 ×0.6 1.5초
- 거신: 강타 3.2 ×1.7 / 지진파 3단계 반경 1.45 ×1.3, 0.28초 간격 / 흡인 1초 8칸 안 초당 2.4칸(2P 3.12) 뒤 반경 2.6 ×1.8 / 낙석 5~6곳 반경 1.15 ×1.1(2P 2번)
- 포식자: 강타 2.8 ×1.5 / 탄막 3갈래 22° ×0.8(2P 5갈래) / 흡인 초당 2칸(2P 2.6) 뒤 2.4 ×1.4 / 순간이동 강타 2.3 ×1.5, 예고 0.65초(2P)
- 거울 군주: 강타 2.5 ×1.5 / 탄막 8발 ×0.7(2P 3연속, 정·역회전 교대) / 유도 수정 2발 ×0.7 / 연결 빔 폭 0.8 ×0.9, 예고 0.8초, 1.8초 동안 0.45초마다(2P)
- 대장장이: 강타 2.6 ×1.5 / 돌진 7칸 폭 1.6 ×1.6, 예고 0.8초(2P 2연속 ±14°, 불길 폭 1.2 2.5초 0.5초마다 ×0.35) / 용암 3×3 3.5초 0.5초마다 ×0.35
- 원정 보스 (6J): 첫 패턴 2.5초, 이후 4.7초마다 번갈아. 골렘 지진 반경 2.2 ×1.8, 예고 1.2초, 넉백 0.8칸, 경직 0.5초 / 껍질 최대 체력 12%, 곡괭이·망치 ×1.8, 보너스 파편 30. 수호자 레이저 60° 5칸 ×1.8, 예고 1.2초 / 진드기 2마리(동시에 최대 4)

## 심연 5C 수치 (모두 `src/data/abyssPets.js`)

- 포획 기본 확률: 광석 슬라임 16%, 박쥐 14%, 두더지 12%, 거미 10%, 서리 정령 9%, 임프 7%, 골렘 6%, 망령 4% (포획 스탯 +4%/포인트, 상한 95%)
- 펫 레벨 1/3/6/10/15마리, 동행 공격·채굴 +15%/Lv, 아티팩트 +10%/Lv, Lv.5 뒤 포획 정수 12
- 동행 AI: 영웅 뒤 1.5칸, 8칸 넘으면 순간 이동, 영웅 이동 × 1.15, 어그로 6칸, 근접 0.95칸, 채굴 2.2칸
- 소환권 (6I): 100m+ 수정 광맥 0.15%, Act 3+ 보스 3%, 히든 보스 8% (망령 동행 ×1.2), 새로 얻는 상한 5
- 심연 영웅 체급 = 전설 소인 × (1.2 + (영웅 전투력 - 1) × 0.16), 1.2~2.0 (6I). 영웅 전투력 = (공격/10 + 채굴/8 + 체력/100) / 3. 스킬: 피해 배율(스킬 피해 ÷ 공격력 × 타수 × √투사체) 1~4, 반경 1칸(넓은 스킬 2칸), 대기 2초 이상

### 6J 고난도 시뮬레이션 (`node scripts/simulate.mjs 20 c5`, 조건마다 20판, 숙련도 10, 6I → 6J)

심연 영웅은 Lv.40 기사(에픽 장비 3칸, 액티브 2개)를 10초에 부른다.

| 스테이지 | 조건 | 승률 | 평균 클리어 |
|---|---|---|---|
| 20 | 무장비 | 17/20 → 4/20 | 122초 → 126초 |
| 20 | 보스 +8 풀세트 | 20/20 → 17/20 | 83초 → 116초 |
| 20 | 보스 +8 + 아티팩트 8종 Lv.1 | 20/20 → 20/20 | 65초 → 83초 |
| 20 | 보스 +8 + 아티팩트 8종 Lv.1 + 심연 영웅 | 20/20 → 20/20 | 54초 → 62초 |
| 20 | 보스 +8 + 아티팩트 8종 Lv.5 + 심연 영웅 | 20/20 → 20/20 | 53초 → 58초 |
| 25 | 무장비 | 14/20 → 8/20 | 231초 → 227초 |
| 25 | 보스 +8 풀세트 | 20/20 → 15/20 | 145초 → 183초 |
| 25 | 보스 +8 + 아티팩트 8종 Lv.1 | 20/20 → 20/20 | 96초 → 105초 |
| 25 | 보스 +8 + 아티팩트 8종 Lv.1 + 심연 영웅 | 20/20 → 20/20 | 64초 → 64초 |
| 25 | 보스 +8 + 아티팩트 8종 Lv.5 + 심연 영웅 | 20/20 → 20/20 | 63초 → 60초 |
| 30 | 무장비 | 1/20 → 0/20 | 215초 → - |
| 30 | 보스 +8 풀세트 | 3/20 → 2/20 | 337초 → 125초 |
| 30 | 보스 +8 + 아티팩트 8종 Lv.1 | 12/20 → 11/20 | 207초 → 154초 |
| 30 | 보스 +8 + 아티팩트 8종 Lv.1 + 심연 영웅 | 20/20 → 20/20 | 91초 → 84초 |
| 30 | 보스 +8 + 아티팩트 8종 Lv.5 + 심연 영웅 | 20/20 → 20/20 | 88초 → 85초 |

- 30스테이지는 보스 +8만으로 2/20, 아티팩트가 붙으면 11/20, 심연 영웅까지 부르면 20/20
- 숙련도 성장 속도 (`node scripts/simulate.mjs 10 mastery`): 망치 판당 86블록, Lv.10(10,500)까지 약 123판 (목표 90~130판). 곡괭이 약 120판, 검 약 92판, 마법사 약 90판

## 6F 수치

- 3단 화면: 폭 1024px 이상 (`UI_VIEW.wideMinPx`와 `lobby.css` 미디어 쿼리가 같아야 하며 테스트로 확인). 심연 비율 26 / 34 / 40
- 대각선 키를 뗄 때 방향 유예 90ms (`ABYSS_CONTROL.facingGraceMs`)
- 발밑 화살표: 반지름 26px, 불투명도 0.78 (`ABYSS_VIEW.aimMarker`)

## 6E 수치 (`theme.js`의 `EXP_TILE_VIEW`·`ABYSS_VIEW.tiles`·`SPRITE_VIEW`)

- 타일 64×64 → 화면 1칸(32). 심연 바닥은 한 장을 2×2칸에 나눠 깐다
- 몸 높이(px): 진드기 24, 딱정벌레 31, 포탑 38, 동력 수정 42, 깃발 44, 반사 수정 44
- 프레임: 동력 수정 520ms, 깃발 260ms, 포탑 발사 뒤 220ms. 광맥 반짝임 1.9초마다 0.42초
- 그림 812 → 1,075 KB (타일 36 + 시트 6 추가)

## 6D 수치 (`theme.js`의 `SPRITE_VIEW`)

- 몸 높이(px, 1칸 = 32): 광석 슬라임 26, 박쥐 26, 두더지 31, 거미 27, 서리 정령 38, 임프 38, 화석 골렘 44, 망령 42, 펫은 × 0.74. 상자 28 / 32 / 32, 상인 46, 포탈 58
- 포탈 프레임 420ms, 상인 손 흔들기 700ms
- 그림 926 → 812 KB (UI 5 + 아이콘 10 + 시트 30). 로비 JS 200 → 214 KB, CSS 61 → 77 KB

## 6C 수치 (`theme.js`의 `GRAPHICS`·`SPRITE_VIEW`·`AMBIENT`)

- 품질(높음/보통/낮음): 파티클 1 / 0.55 / 0.2, 피해 숫자 풀 60 / 35 / 18, 이펙트 그림 풀 1 / 0.75 / 0.5, 배경 불씨 1 / 0.5 / 0
- 몸 높이(px, 1칸 = 32): 곡괭이 35, 검 38, 마법사 38, 망치 41, 심연 영웅 46, 골렘 104, 수호자 124, 심연 보스 92(반지름 1 기준)

| 항목 | 6C 전 | 6C 뒤 |
|---|---|---|
| 첫 화면에 받는 JS | 1,899 KB (gzip 487) | 1,682 KB (gzip 413) = Phaser 1,482 + 로비 200 |
| 출격할 때 받는 JS | (첫 화면에 포함) | 원정 90 KB / 심연 127 KB + 공용 20 KB |
| 글꼴 2종 | 671 KB | 85 KB (-87%) |
| CSS | 48 KB (gzip 11) | 61 KB (gzip 14) |
| 그림 (`public/assets/`) | 없음 | 926 KB (화면 그림 5장 + 2프레임 시트 17장) |

- 그림이 926 KB 늘어, 전부 합친 첫 방문 전송량은 글꼴 감소분보다 크다. 화면 그림은 필요한 화면에서, 스프라이트 시트는 출격할 때 읽는다

## 6B 수치 (`src/data/elements.js`, `ABYSS_CONTROL`, `theme.js`)

- 조작: 코너 슬립 탐지 0.2칸·최대 0.42칸·속도 × 0.85, 채굴 히스테리시스 10°, 이동 채굴 접촉 0.26칸, 유지 거리 1.6칸, 데드존 10%, 브래킷 알파 0.6·추적 70ms·페이드 90ms, 이중 발동 창 180ms, 손가락 4개
- 속성: 위 "6B단계" 항목과 GDD 14장 6B 표

### 6B 5속성 무기 세트 (`node scripts/simulate.mjs 20 el`, 조건마다 20판, 숙련도 5, 3합체 적극 + 집결, 4병종 모두 같은 속성 +5 무기)

| 세트 | 스테이지 20 | 스테이지 25 | 스테이지 30 | 골렘 토벌전 | 수호자 토벌전 |
|---|---|---|---|---|---|
| 장비 없음 (물리) | 17/20 (146초) | 10/20 (244초) | 3/20 (479초) | 20/20 (25초) | 18/20 (43초) |
| 물리 +5 (암석·턱니) | 18/20 (105초) | 13/20 (190초) | 1/20 (406초) | 20/20 (24초) | 20/20 (39초) |
| 화염 +5 (흑요석·턱니) | 17/20 (103초) | 15/20 (179초) | 2/20 (410초) | 20/20 (23초) | 20/20 (35초) |
| 빙결 +5 (빙결 수정·턱니) | 19/20 (117초) | 15/20 (208초) | 2/20 (511초) | 20/20 (23초) | 20/20 (36초) |
| 번개 +5 (고대 톱니·턱니) | 19/20 (128초) | 16/20 (212초) | 6/20 (326초) | 20/20 (22초) | 20/20 (34초) |
| 심연 +5 (암석·골렘 핵) | 20/20 (115초) | 15/20 (193초) | 0/20 (-) | 20/20 (22초) | 20/20 (37초) |

- 어느 속성도 압도적이지 않다 (25스테이지 13~16/20, 토벌전 모두 20/20). 번개가 30스테이지에서 6/20으로 가장 높고, 심연은 토벌전 시간만 조금 줄인다(보호막 관통). 30스테이지는 여전히 아티팩트·심연 영웅이 필요한 구간

## 심연 6A 수치 (모두 `src/data/abyssSkills.js`)

- 액티브 (공격력 배율 / 채굴력 배율 / 대기): 무기 분신술 0.85 / 1 / 8초 (2자루, 7초, 0.55초마다, 추적 4칸), 점멸 난타 2.1 / 2.4 / 3.2초 (6칸, 5연쇄, 0.08초), 무기 투척 1.5 / 1.7 / 1.8초 (6.5칸, 관통 2, 회전 0.35초·0.12초마다 50%), 회전 톱날 0.65 / 0.85 / 7초 (2개, 1.9칸, 6초, 0.35초마다), 연쇄 번개 1.45 / 1.1 / 2.8초 (6칸, 5번, 튐 3.5칸, 감전 +15% 2초), 운석 낙하 3.4 / 3.8 / 6.5초 (예고 0.45초, 반경 2.6, 화염 2초 0.5초마다 20%)
- 보조 룬: 노바 6방향 ×0.85, 흡인 3칸 둔화 30% 1.5초, 분리 2갈래 45° 75%, 귀환 80%, 추가 소환 +2·지속 ×1.25, 연쇄 도약 +4연쇄·반경 +2·돌진 2칸, 자동 영창 대기 ×1.15, 파쇄 1.5칸 피해 90%·채굴 80%. 개수·기능형 보조 룬은 레벨마다 링크 피해 +5%
- 상한: 영웅 투사체 48, 소환물 8, 점멸 연쇄 12, 포탈 뒤 자동 영창 1.2초 정지
- 드롭: 40m부터 광맥 2% (× 희귀 드롭 배율)

## 기획에 없어 임시로 정한 것

6M에서 정한 것:
- 1층을 10m로 정하고 깊이 옆에 층수를 함께 보인다
- 심연은 아래로 끝이 없어 세로는 늘리지 않았다. Act 길이(50m)를 바꾸면 난이도·체크포인트·최고 기록이 모두 어긋나기 때문이다. 넓이는 가로로만 늘렸다
- 석판은 무작위가 아니라 이야기 순서대로 나온다. 같은 석판을 다시 읽으면 글만 보인다
- 프롤로그를 본 기록과 장로 선물을 받은 기록도 `abyss.storyLogs`에 넣었다 (`prologue`, `gift-마을id`). 세이브 모양은 바뀌지 않는다
- 마을 안에서는 영웅이 피해를 받지 않는다
- 장로 선물과 캠프 상인에게서 산 것은 쓰러져도 잃지 않는다
- 샘은 탐사 한 번에 마을마다 한 번. 축복은 한 번에 하나라 다른 마을에서 고르면 바뀐다
- 층별 폭이 바뀌어 같은 시드라도 예전과 다른 지형이 나온다 (지형은 세이브에 없으므로 영향 없음)

6L에서 정한 것:
- 방어구는 대장간 가방(`forge.items`)에 함께 저장하고, 한 벌은 한 명만 입는다. 심연 영웅은 직업이 바뀌어도 같은 방어구를 입는다
- 40% 상한은 방어구에만 건다. 룬과 부적만으로 이미 40%를 넘긴 장비는 깎지 않되, 방어구를 더해도 더 내려가지 않는다
- 심연 영웅의 무기·부적·인챈트는 강화와 룬이 없어 카드 버튼이 [장착] [재굴림] [스킬 소켓] [분해]로 바뀐다. 심연에만 있는 인챈트 칸도 페이퍼돌에 함께 보인다
- 꽂힌 룬을 바로 바꾸는 데도 추출과 같이 룬 추출석 1개가 든다
- 히든 룬워드는 이미 발견한 조합만 룬 창에서 별표로 알려 준다
- 신발 칸은 `GEAR_SLOTS`에 자리만 있고 화면과 세이브에는 넣지 않았다
- 알림은 모든 화면에서 위쪽에 띄운다 (아래 버튼을 가리지 않게)

6K에서 정한 것:
- 원정에는 주인공이 없어 드롭이 오른쪽 위 전리품 칸으로 날아간다. 심연은 영웅에게 빨려 든다. 얻는 시점은 전과 같고 그림만 늦게 따라간다
- [집결] 칸은 찍어 둔 집결 핑을 거두는 단추다. 핑이 없으면 맵을 누르라고 알려 준다 (그동안 해제는 우클릭이나 같은 자리 누르기뿐이었다)
- 심연에는 배속이 없어 상단 메뉴에 배속 아이콘을 넣지 않았다. 심연의 [귀환]이 로비로 돌아가는 단추를 겸한다
- 원정 보스 눈금은 토벌전에만, 실제로 페이즈가 바뀌는 75·50·25%에 긋는다. 심연 보스는 50%
- 합체는 [합체] 칸이 일괄 합체, 그 위 줄이 병종별 합체
- 보스 재료(골렘의 핵·수호자의 심장)는 희귀 연출. 유물·특성은 새 그림 40종 중 뜻이 가까운 것을 골라 쓴다

6J에서 정한 것:
- 심연 보스는 체력만 올리지 않고 몰아치기 저항을 함께 넣었다. 룬워드 T3·환생 화력은 적정 스펙의 몇 배라 체력만으로 맞추면 룬워드 없는 사람이 몇 분을 때려야 한다. 도감 보스 칸에 한 줄로 알린다
- 원정 패턴 예고는 0.9·0.95초 → 1.2초로 늘렸다. 피해가 두 배가 된 만큼 휴대폰에서도 핑을 찍고 걸어 나갈 시간을 준다
- 토벌전 보스만 체력 배율을 따로 둔다 (일반 스테이지 5·10의 초반 난이도를 지키려고)

6I에서 정한 것:
- 준보스는 정예 둥지 하나를 대신해 숨는다 (전체 마릿수가 지나치게 늘지 않게)
- 준보스 처치는 '보스 처치' 통계와 보스 확정 재료에 넣지 않는다. 원본 보스 재료는 정식 보스와 토벌전의 몫이다
- 심연에서 얻은 원정 전리품은 얻는 순간 저장한다. 그래서 쓰러지거나 앱이 닫혀도 남는다
- 소환권 상한 5는 새로 얻을 때만 본다. 5개를 넘게 가진 예전 세이브는 그대로 쓴다
- 도감의 원정 몬스터는 그 테마가 처음 나오는 스테이지에 닿으면 이름이 보인다

6H에서 정한 것:
- 손으로 찍은 스탯 포인트는 1점당 윤회의 정수 1로 돌려준다. 예전 영구 특성은 단계 그대로 윤회 트리로 옮긴다
- 예전 세이브는 최고 레벨을 적어도 20으로 인정해 이미 쓰던 소켓·펫 칸·환생이 잠기지 않게 했다
- 예전 장비 희귀도는 일반 부산물 '일반', 보스 부산물 '고급'
- 한 종류의 룬이 300개를 넘으면 옮길 때 3개씩 미리 합성한다 (가치는 같다)
- 보스 부산물의 쓰임새가 제작과 함께 사라져서, 보스 장비 +7부터의 강화 재료로 넣었다
- 윤회 트리에 공격력·채굴력·체력 3종을 더했다 (수동 스탯 대신 환생으로 크는 자리)
- 룬워드가 여러 개 맞으면 룬을 많이 쓰는 것 하나만 켜진다
- 일괄 분해는 장착·강화·룬 장착 장비를 남긴다
- 심연의 정수 '특수 재굴림'은 고급 이상 장비의 특수 접사를 종류와 값 모두 다시 굴리는 것으로 정했다

6G에서 정한 것:
- 기본 예고 원 강타는 모든 심연 보스가 계속 쓴다. 대신 다른 패턴과 섞여 나온다
- 히든 보스는 1페이즈 패턴이 둘뿐이면 연속 방지 때문에 번갈아만 나와서 하나씩 더 줬다: 포식자 중력 흡인·강타, 거울 군주 강타·유도 수정, 대장장이 강타
- 반사 수정은 보스를 사이에 두고 마주 보게 놓는다. 연결 빔은 수정 두 개가 모두 살아 있을 때만 쓴다
- 도약·돌진·순간이동은 벽 안에 내려앉지 않게 빈칸으로 맞춘다
- 원정 보스 패턴은 토벌전뿐 아니라 일반 스테이지의 골렘·수호자도 쓴다
- 집결 핑 대피는 골렘 지진 강타에도 통한다. 핑이 예고 범위 안에 있으면 대피하지 않는다
- 수호자가 부른 진드기는 재료를 주지 않는다 (오래 끌며 재료를 모으는 것을 막음)
- 심연 보스가 몸으로 치는 공격이 한 번만 나오던 오류를 고쳤다(공격 간격 값이 빠져 있었음). 2.2초마다 친다
- 휴대폰 세로에서 심연 보스 바를 조이스틱·버튼 위로 올리고, 원정 보스 바가 오른쪽 버튼 밑으로 들어가지 않게 줄였다

6F에서 정한 것:
- Space는 대시에서 공격으로 바뀌었다. 대시는 Shift/C. Shift를 연달아 누르면 Windows 고정 키 안내가 뜰 수 있어 C를 함께 둔다
- 대각선으로 걷다 키를 조금 다르게 떼도 90ms 안이면 대각선 방향을 유지한다
- 기본 공격은 전처럼 가까운 몬스터를 자동으로 노리고, 몬스터가 없으면 바라보는 쪽을 캔다
- 속성 배율 칸은 그 속성 스킬에 곱해지는 값(스킬 피해 × 속성 고정 배율)이고, 밝은 칸이 지금 무기 속성이다
- 룬은 종류를 먼저 고르고 [룬 장착]을 누른다. 넣으면 소모되는 재료라 한 번에 들어가지 않게 했다
- 정수 특성과 펫·유물은 한 창에 나란히, 전직과 환생도 한 창에 둔다. 화면이 1024px 아래로 줄면 창을 닫고 소탭으로 바꾼다
- PC에서 알림은 아래 버튼을 가리지 않게 위쪽에 뜬다

6E에서 정한 것:
- 타일은 화면에서 원본보다 작게 보여 도트가 빠져 자글거린다. 줄일 때만 고르게 줄이고(밉맵) 키울 때는 도트를 또렷하게 둔다
- 얼음 바닥은 모서리 서리를 잘라 냈다. 그대로 이어 깔면 별무늬가 줄지어 보인다
- 탐지된 유물·둥지는 표식 그림 대신 제 타일로 바뀌고 금색·붉은색 빛이 맥동한다. 숨은 포탑 표식은 예전 그대로
- 심연 암석 그림이 한 벌이라 Act 2는 푸른색, Act 3은 붉은색을 옅게 입힌다. 보스방 바닥은 그 Act 바닥에 붉은 기운
- 이미 지나온 관문 줄은 열린 관문 그림으로 남는다

6D에서 정한 것:
- 장비 탭은 고르는 즉시 장착되던 목록 상자 대신, 비교를 먼저 보고 [장착]을 누른다
- 몬스터 도감은 새 기록을 저장하지 않는다. 심연 몬스터는 나오는 깊이까지 내려갔거나 포획했으면, 보스는 처치(심연)·토벌전 해금(원정)이면 발견으로 친다
- 상단 바의 재료·룬은 합계만 보여 주고 누르면 종류별 목록이 열린다. 폭 480px 이하에서는 소환권 칩을 숨긴다 (펫·유물 탭에서 확인)
- 심연 출격 버튼은 출격·스탯 탭 한 곳에만 둔다. 작은 탭 6개 → 5개 (성장을 출격과 합침)
- 터치 기기 로비의 젬 보관함은 옆으로 스크롤한다. 세로로 두면 젬을 위 보드로 끌 때와 겹친다. 탐사 중 Tab 창은 그대로
- 후퇴·복귀 포탈은 차원 포탈 그림에 하늘색·금색을 입힌다

룬 레벨업 체감 개선에서 정한 것:
- 설명과 실제 계산은 같은 함수(심연 abyssSkillEngine.supportMods, 대장간 forgeLogic.runeMods)를 쓴다. 문장은 데이터의 text(m)이 만든다
- 레벨을 올려도 그대로이던 보조 룬 5종과 지속 시간만 오르던 추가 소환을 고쳤다: 광역 폭발(반경), 메아리(위력), 연쇄 튕김(횟수와 튕긴 타격 위력)은 +10%/레벨, 다중 투사체·연쇄 도약·추가 소환은 링크 피해 +5%/레벨
- 튕김 횟수는 정수로 내림해 Lv.6에 3번이 된다. 그 전에는 튕긴 타격 위력이 오른다
- 흡인 소용돌이(반경·둔화)와 파쇄 충격(피해·채굴)은 +10%/레벨을 새로 받고, 전부터 있던 링크 피해 +5%/레벨도 그대로 둔다. 흡인 시간 1.5초와 파쇄 반경 1.5칸은 고정
- 메아리는 상한이 없어 Lv.7부터 위력이 100%를 넘는다 (Lv.10 123.5%)
- 고른 젬이 꽂힌 스킬에서 레벨 효과를 쓰지 않으면(예: 강타 채굴 + 광역 폭발) 레벨업 전에 경고를 보여 준다
- 룬 강화 연동 뒤 시뮬레이션(보스 무기 +8, 룬 3개, 부적 +8, 12판, 숙련도 0 / 5): 20스테이지 12·12승 그대로, 25스테이지 6 → 9승 / 11 → 11승

6C에서 정한 것:
- 타이틀은 접속할 때 한 번만. 전투·심연에서 돌아오면 바로 로비
- [저장 슬롯]은 새 창을 만들지 않고 설정 창의 슬롯 위치로 연다
- 품질 '보통'의 배경 불씨 0.5배, 이펙트 그림 풀 0.75·0.5배 (지시서에 수치 없음)
- 품질은 이미 떠 있는 전투가 아니라 로비에서만 바꾼다. 다음 출격부터 풀 크기가 적용된다
- 화면 그림의 몸 높이(위 "6C 수치"), 보스 숨쉬기 1.8%, 보스 행동 프레임 0.38초
- 도감에서 모르는 조합도 속성 배지는 보여 준다 (속성으로 거르려면 필요). 부적은 속성이 없어 속성을 고르면 숨는다
- 자원 바의 큰 수는 1.2k처럼 줄여 쓴다. 누르면 정확한 수
- 원본 그림 `assets-raw/`는 커밋하지 않는다. 그림을 바꾸려면 원본을 넣고 `npm run assets:build`
- 소스에 새 글자(기호 등)를 쓰면 `npm run fonts:build`를 다시 돌린다. 안 돌리면 그 글자만 기본 글꼴로 보인다

6B에서 정한 것:
- 물리 속성 타격 이펙트는 원래 무기 색을 유지한다 (배지·피해 숫자만 상아색). 4색 이펙트는 화염·빙결·번개·심연
- 심연 부적·인챈트 속성은 표시용. 효과는 무기 칸 속성만
- 대마법사·기사·대지파괴자·견습 기본 공격은 무기 속성을 잇는다. 공허파괴자만 심연 고정
- 룬워드는 따로 속성을 두지 않고 액티브 젬 속성을 따른다 (6A 룬워드 `element` 필드 삭제)
- 심연의 "강적" = Act 보스·히든 보스·고정 구조물(반사 수정 등). 원정의 "강적" = 보스·정예 둥지에서 나온 몬스터·레이저 포탑
- 화염 소폭발 반경 1.1은 가운데 + 상하좌우 4칸 블록·암반과 반경 안 몬스터. 화상이 이미 있으면 시간만 갱신하고 피해는 더 센 쪽 유지 (약한 소폭발이 화상을 깎지 않게)
- 빙결 보호막은 지금 보호막 + 한 번 분량 위로는 쌓이지 않는다
- 심연 속성 적중 수는 몬스터 적중 + 기본 공격 암반 타격으로 센다 (여러 칸 스킬의 암반 타격은 안 셈). 소폭발·전격·화상 피해는 다시 세지 않는다
- 원정 적중 수는 공격 1번(블록이든 몬스터든)마다 센다. 번개 전격은 몬스터에게만
- 펫 공격은 속성이 없다. 멀리 있어 갱신을 건너뛰는 심연 몬스터는 화상도 멈춘다
- 이동 채굴 접촉 거리 0.26칸 (이동 하위 단계 0.25칸보다 조금 크게)
- 이중 발동 막기는 다른 경로(키보드·포인터·click)에서 180ms 안에 같은 동작이 올 때만. 같은 경로 연타는 막지 않는다
- 시뮬레이션 속성 세트는 주재료·부산물마다 기본 스탯이 달라 순수한 속성 차이만은 아니다


6A에서 정한 것:
- 6A 보조 룬은 듣는 태그(appliesTo)가 있고, 효과가 없는 자리에 꽂혀도 룬워드 조합에는 센다 (옛 보조 룬 8종은 모든 스킬에 듣는다)
- 개수·기능형 보조 룬(자동 영창·귀환·다중 투사체 등)도 젬 레벨이 의미 있게 레벨마다 링크 피해 +5%
- 대마법사 투사체 +1은 연쇄 번개에서 줄기 +1, 운석에서 1개 더로 해석했다
- 투사체 48개 상한은 영웅 쪽(영웅·분열·검기)만 센다. 몬스터·펫 탄은 세지 않는다. 넘치면 새 탄이 나가지 않는다
- 소환물 상한을 넘으면 가장 오래된 것부터 사라진다
- 새 광맥 확률 굴림은 40m부터만 한다 (얕은 곳 난수 흐름을 5C와 같게 유지)
- Act 보스는 처치마다 확장팩 액티브 1개, 히든 보스는 확장팩 희귀 룬 1개를 기존 보상과 별도로 준다. 둘 다 프로필 + 이번 판 전리품에서 가진 수가 가장 적은 것부터
- 화염 장판 0.5초마다 낙하 피해의 20%. 귀환 경로는 1번만 맞힌다(무기 폭풍이면 끝없이 관통). 투척 회전 타격 50%, 유령 검무 검기 60%
- 점멸 연쇄는 처치·파괴했을 때만 잇는다. 연쇄 예정 시각을 0.08초씩 쌓아 틱(0.05초)에 맞춰도 평균 간격이 유지된다
- 점멸 착지: 날아가는 길에 부서지지 않는 벽이 있으면 안 되고, 보스방 안팎·관문을 넘는 대상은 고르지 않는다. 몬스터 옆 8방향 중 빈칸, 암반은 부순 칸 (못 부수면 옆 빈칸)
- 자동 영창은 차원 포탈 출입 뒤 1.2초, 대시 중, 상점·Tab 창·지도에서 멈춘다. 자동 시전에는 룬워드 이름 알림을 띄우지 않는다
- 원정 심연 영웅은 새 모양을 지속 타수로 환산한다: 소환물 √(개수 × 고리 × 지속 ÷ 간격), 점멸 √(1 + 연쇄), 번개 √(1 + 연쇄), 운석 1 + 장판 타수 × 20%, 투척 1 + 귀환 × 0.5. 결과는 5C와 같이 1~4배
- 6A에서는 번개 속성을 `lightning`(옅은 하늘색)으로만 두고 상성은 6B에서 정한다
- 룬워드 도감은 발견 기록을 저장하지 않는다(세이브 v5 유지). 가진 젬만 이름이 보이는 힌트로 대신했다


핫픽스에서 정한 것:
- 코어 좌표는 정수가 칸 중심이라 지시서의 '통로 중앙(tile + 0.5)'은 `Math.round(좌표)`로 맞췄다
- 탐사 중 젬 레벨업은 거점 보유 정수만 쓴다 (이번 판 정수는 귀환해야 들어오므로). 탐사 중 보드에는 이번 판에 주운 젬이 아직 없다
- 보관함에는 꽂힌 젬도 함께 보이고 'N번' 표시가 붙는다 (고르면 레벨업, 다른 소켓으로 옮기기)
- 지시서 마지막 문장("젬 레벨업 기능은 젬 선택…")이 잘려 있어, 젬을 고르면 상세 패널에 [레벨업 ◆비용]을 두는 것으로 정했다

5C단계에서 정한 것:
- 심연 전리품은 줍지 않고 바로 들어오므로 슬라임 "자석 회수"는 정수·재료 드롭 확률 ×1.15로 구현했다
- 펫은 화석 골렘만 맞는다(체력 = 영웅 최대 체력 × 0.9, 쓰러지면 8초 뒤 부활). 나머지 펫은 맞지 않는다. 골렘이 영웅보다 1.6배 넘게 가까우면 근접 몬스터가 골렘을 친다 (보스 제외)
- 펫은 옆에 붙지 않아도 2.2칸 안 타일을 판다. 두더지는 영웅 앞 → 아래 → 영웅이 캐는 칸(`state.miningTarget`) 순, 서 있을 때는 아래만. 나머지 펫은 영웅이 캐는 칸 → 영웅 앞 순
- 펫 공격·채굴 = 영웅 공격력·채굴력 × 종별 비율 × 레벨 배율. 펫 처치도 포획·경험치·드롭 판정을 한다
- 망령 '희귀 드롭 +20%'는 광맥 희귀 룬, 광맥 소환권, 히든 보스 소환권에 곱한다
- 박쥐 펄스는 안개 너머의 상자(안 연 것)·상인·포탈·광맥 타일 위치를 2.5초 표시한다 (차원 석실 안에서는 광맥 제외)
- 아티팩트는 statCalculator의 `artifacts` 소스(유물·장비와 같은 mods)와 GameState의 판 규칙(`artifactField`)으로 나눠 넣는다. 세이브를 core에 넘기지 않고 씬이 `artifactBonus(captured)` 결과만 넘긴다
- 아티팩트 레벨 효과는 '1에서 벗어난 몫' × (1 + 0.1 × (Lv-1)). [냉기 공명] 한기 완화는 최대 100%
- [초음파 탐지] '중층 유물·포탑 사전 힌트': 부순 블록에서 2.5칸 안에 묻힌 유물·포탑이 있으면 한 번씩 위치에 빛을 낸다
- [수정 그물] 룬 확률은 6I부터 +5%p 대신 ×1.25 (기본 확률이 낮아져 +5%p가 너무 커졌다)
- 심연 영웅은 원정 무기 id를 틀로 빌리고(`isAbyssHero`), 스탯은 그 병종 전설 소인의 최종 스탯(숙련도·유물·장비·아티팩트 포함) × 체급. 숙련도를 쌓지 않는다
- 영웅 Q/E는 원정에서 지금 노리는 몬스터(없으면 블록)가 사거리 + 반경 + 1칸 안일 때 광역 타격으로 쓴다 (첫 사용은 대기 절반 뒤)
- 소환권은 버튼을 누르는 순간 세이브에서 뺀다 (판을 포기하거나 져도 돌아오지 않음)
- 가방 초과 시 분해 대상: 잠기지 않은 가방 장비 + 새 장비 중 희귀도 → 깊이 → uid가 가장 낮은 것


5B단계에서 정한 것:
- 장비 생성기는 core(`core/abyss/abyssEquipment.js`)에, 베이스·희귀도·접사 수치는 data에 둔다 (지시서의 `src/data/abyssEquipment.js`는 데이터, 굴리는 함수는 core 규칙대로)
- 장비 스탯은 스탯 포인트로 붙는다(배분 포인트와 같은 값어치). 스탯 계산은 `heroStats` 한 곳
- 탐사 중 얻거나 산 장비는 바로 영구 가방에 넣는다 (죽음 보호를 '판 끝 정산 때 지키기'가 아니라 '처음부터 가방'으로 단순화)
- 상점은 이번 판 정수를 먼저 쓴다 (이번 판 정수는 쓰러지면 10%를 잃으므로 플레이어에게 유리). 장부 `ledger { spentRunEssence, spentProfileEssence, purchases }`
- 상자는 타일이 아니라 빈칸 위 물체라 채굴·폭발로 부서지지 않는다. 몸이 0.7칸 안에 닿아도 열린다
- 상인은 한 판 최대 2명, 바로 위 청크에 상인이 있으면 나오지 않는다. 상품 칸(무기·부적·인챈트)은 겹치지 않게
- 포탈은 한 번만 쓴다. 후퇴해도 닫힌다(보스를 다시 노릴 수 없음). 히든 보스 처치는 Act 보스 처치 수(전직 조건)에 넣지 않는다
- 차원 석실은 지도 폭 29를 그대로 쓰고 가운데 19×19만 바닥(뷰·카메라를 그대로 쓰기 위해)
- 히든 보스 종류 = (floor(포탈 깊이/50) + 환생 횟수 - 1) % 3
- 반사 수정이 살아 있으면 거울 군주가 받는 피해 ×0.4. 수정은 움직이지 않고 2.4초마다 탄을 쏜다
- 오브젝트 배치는 청크 지형과 다른 시드를 써서 5A와 같은 시드면 지형이 그대로다
- 화면이 가려질 때 임시 정산은 '쓰러짐' 기준이다 (탭을 버리고 나가도 손실을 피할 수 없게). 돌아와서 귀환하면 최종 정산이 덮어쓴다


5A단계에서 정한 것:
- 채굴 방식: 벽 쪽으로 밀고 있거나 공격(마우스·[공격] 버튼)을 누르고 있으면 그쪽 타일을 친다. 사거리 안에 보이는 몬스터가 있으면 몬스터를 먼저 친다
- 레벨·경험치·전직 조건은 탐사 중 바로 쌓이지만 세이브에는 판이 끝날 때 한 번 정산한다. 탐사 중 창을 닫으면 쓰러진 것으로 정산(손실 회피 방지)
- 보스방 입구는 윗줄 가운데 3칸, 방 벽과 관문은 부술 수 없다. 방에 들어서면 보스가 한 번만 나온다. 보스를 놓치고 귀환해도 다음 판에 다시 나온다
- 체크포인트 Act N 출격은 (N-1)×50m 관문 바로 아래 2m에서 시작하고, 그 위 관문은 모두 열린 상태
- 150m 너머는 Act 4, 5…로 세고 심연의 거신이 50m마다 ×1.35로 다시 나온다 (지형은 Act 3 색)
- bestDepth·bestAct는 환생 회차 기록(환생 때 0), 평생 최고 깊이는 classProgress.maxDepth
- 환생은 평생 첫 보스 처치 뒤 열린다 (bossKills ≥ 1). 환생 정수 보너스는 정수 획득 특성
- 전직 규칙: 초보 → 조건 채운 직업, 1차 → 숨은 직업은 가능, 1차 ↔ 1차는 환생 [전직 초기화]로만
- 보스 첫 처치 희귀 룬: 동굴 군주 다중 투사체, 수정 여왕 연쇄 튕김, 심연의 거신 광역 폭발. 이미 있으면 희귀 룬 무작위
- 젬은 가방 개수 제한 없음. 같은 보조 룬을 한 링크에 둘 넣으면 효과가 곱해진다
- 연쇄 튕김은 3.5칸 안 가장 가까운 적에게 80% 피해, 폭발은 70% 피해와 채굴 60%
- 직업 보정 '*' 태그(공허파괴자)는 모든 스킬에 적용
- 레벨업할 때 최대 체력의 40%를 회복한다 (6J). 기사 보호막은 시전할 때 최대 체력 12%, 다시 쓰면 큰 값으로 갱신
- 포획은 5C에서. 5A는 공식·스탯·몬스터 기본 확률만 둔다
- 수치는 모두 임시값. 자동 플레이로 첫 판에 Act 1 보스를 못 잡도록만 맞췄다
- 심연 영웅 스탯은 `abyssProfile.heroStats`, 스킬 수치는 `abyssSkillEngine.buildSkill`에서만 계산한다 (원정 `statCalculator`와 따로. 보조 룬 mods도 Mul 곱·Add 더하기 규칙)

이전 단계 항목 (계속 유효):
- 유물·둥지 블록의 체력과 파편은 중층 블록과 같다
- 몬스터는 걸어서 가장 가까운 소인을 쫓는다
- 곡괭이와 망치는 몬스터가 바로 옆에 오면 블록 대신 몬스터를 친다
- 망치의 3×3 타격은 블록과 몬스터에게 동시에 들어간다
- 마법탄은 블록 위로 날아가며, 몬스터를 따라간다
- 유물은 재시작하면 초기화
- 파편 사냥꾼은 기본 보급에는 적용되지 않는다. 소수점 파편은 모아 두었다가 1이 되면 준다
- 곡괭이 Lv.8의 옆 블록 피해는 곡괭이의 블록 피해와 같다
- 검/방패 Lv.2와 Lv.8의 피해 감소는 곱한다 (합쳐서 약 28%)
- 숙련도는 지거나 중간에 그만둔 판에서도 쌓인다
- ×5 소환은 빈자리가 5명 이상일 때만 된다
- 숙련도 창을 열면 게임이 멈춘다. 초기화는 진행 중인 판에도 바로 적용된다
- 이펙트 등급은 더하지 않고 가장 높은 것 하나를 쓴다. 3~4등급 크기는 임시값 (`theme.js`의 `VFX_TIERS`)
- 코어는 9칸을 모두 부숴야 클리어, 소환 비용은 오르지 않는다 (유물 비용만 오름)

3단계에서 정한 것:
- 마법사 숙련도 Lv.10 기준을 지시서 값 8,500에서 5,500으로 낮춤 (시뮬레이션 근거, 위 표)
- 검/방패 숙련도는 실제로 깎은 체력만 센다 (처치할 때 넘친 피해는 빼고)
- 마법사 "처치"는 마지막 일격을 마법사(마법탄)가 넣었을 때만
- 숙련도 레벨 곡선 모양은 기존과 같고 최고 기준만 다르다
- 스테이지 배율: 블록 체력 +8%/스테이지, 몬스터 체력 +10%, 몬스터 공격력·지열 분출 피해 +5%
- 빙결 [한기]의 공격 속도 -15%는 공격 간격 ÷ 0.85로 계산
- 고대 기계 [자가 수복]: 대상은 노출되고 상처 난 중층(유물·둥지 포함) 블록, 그중 절반(올림, 최대 12개)을 무작위로 회복
- 화산 [지열 분출]: 분출 지점은 노출 블록과 맞닿은 열린 칸 중 무작위 2~3곳, 반경 1.2칸 안 소인에게 피해 8
- 보스 등장 조건 "코어 인접 블록"은 코어 9칸과 대각선 포함 맞닿은 블록. 이 블록이 노출 없이 사라졌다면 코어가 처음 노출될 때 나온다
- 보스는 코어 옆 블록 앞의 열린 칸에 나온다. 보스가 남아 있어도 코어를 다 부수면 클리어 (보스는 클리어 연출과 함께 사라짐)
- 보스 공격력·체력·속도·범위, 처치 파편(골렘 60, 수호자 150)은 임시값
- 보스는 몸집(`bodyRadius`)만큼 근접 공격이 더 멀리서 닿고, 보스도 그만큼 멀리서 때린다
- 유물 표의 수치는 ★2 기준. ★1~★5 배율 0.6/1.0/1.5/2.2/3.2, 곱셈 효과는 배율만큼 거듭제곱
- 유물 등급 확률: 기본 50/28/14/6/2%, 스테이지당 1.2%p와 얻은 유물당 1%p를 ★1에서 위로 (최대 30%p, ★1 최소 15%)
- 유물 3택 1의 세 후보는 서로 다른 유물이고 등급은 각자 굴린다
- 예전 유물의 최대 중첩 수(maxStacks)는 없애고, 효과 한계(STAT_LIMITS)로만 막는다. 한계에 닿은 유물도 후보에 나온다
- 전리품 소집은 "처치 시 곡괭이 1명"에서 "처치 시 50% 확률로 무작위 무기·희귀도 소인"으로 바뀜. 100%를 넘으면 정수 부분만큼 확정
- 모집 깃발 할인은 1명 비용에 적용하고 반올림, 1명 최소 8 파편. 패배 판정의 기준도 할인된 비용
- 이동 속도 유물(바람 장화)은 곱셈, 둔화 강화(납 추)는 숙련도 둔화에 더하며 유물만 있어도 둔화가 생긴다
- 폭렬 구슬의 폭발 비율은 숙련도 폭발 비율에 더한다 (반경 1칸)
- 재료 드롭률 (`materials.js`): 중층 블록당 그 테마 주재료 6%, 클리어 시 주재료 4개와 테마 룬 40%(4단계에서 60%). 몬스터·보스는 GDD 9장 표
- 재료는 판이 끝날 때 저장한다. 판 도중 새로고침하면 그 판의 재료는 사라진다 (숙련도는 3초마다 저장)
- 세이브를 불러오면 지금 판은 저장하지 않는다
- 효과음 동시 재생 최대 14개, 같은 소리 간격 45~150ms (`theme.js`의 `SOUND`)

4단계에서 정한 것:
- 룬 추출석: 보스 한 마리당 1개 확정(10스테이지는 골렘+수호자라 2개), 보스 없는 스테이지 클리어 시 15%. 보스 스테이지 클리어에는 15%를 따로 굴리지 않는다
- 지역 주재료의 "등급"(암석 1 ~ 흑요석 4)은 표시용. 수치는 주재료별 `mods`가 정한다
- 무기 수치: 주재료 + 부산물 `mods` 합. 주재료(암석 블록 +15%·피해 +5%, 빙결 공격 간격 -10%·이동 +5%·피해 +4%, 고대 체력 +25%·받는 피해 -8%·피해 +4%, 흑요석 피해 +14%), 부산물(턱니 공격 간격 -6%, 갑각 체력 +18%, 골렘의 핵 연쇄 +12%·폭발 +20%·피해 +8%, 수호자의 심장 보스 피해 +30%·피해 +10%)
- 부적 10종의 이름·재료·수치 (GDD 10장)
- 강화 1단계 +15%는 기본 mods에 `Add`는 ×(1+0.15L), `Mul`은 (값)^(1+0.15L)로 적용. 룬 효과는 따로 +5%/단계(Add는 값 ×(1+0.05L), Mul은 1에서 벌어진 만큼 ×(1+0.05L))
- 대성공은 현재 단계 +2(+4에서 대성공이면 +6). +8 대성공은 지시서대로 +10. +10은 강화 불가
- 실패 보너스는 성공률에 더하고 100%를 넘지 않는다. 대성공 확률에는 더하지 않는다
- 강화 비용 공식(위 핵심 수치). 보스 무기는 부산물 자리에 진드기 턱뼈
- 분해 회수는 재료마다 내림. 보스 부산물은 회수 대신 심연 룬 1개(강화에 쓴 턱뼈는 30% 회수)
- 룬과 함께 분해하면 룬은 사라진다. [룬 먼저 회수하기]는 분해를 취소하고 그 장비의 소켓 화면으로 돌아간다(추출은 한 칸씩 직접)
- 일반 무기 +0~4는 Tier 2, 부적은 이펙트 Tier를 바꾸지 않는다. 장착 무기의 Tier는 숙련도 Tier와 비교해 높은 쪽
- 장비의 보스 피해(`bossHitPctAdd`)는 유닛 스탯 `bossDamageMul`로 계산해 유물의 판 전체 보스 피해와 곱한다
- 로비의 대장간 난수 시드는 로비에 들어올 때 새로 뽑는다(`Math.random` 예외 규칙)
- 판 도중 [로비로]는 두 번 눌러야 하고, 그 판의 재료는 사라진다(숙련도는 저장). 판이 끝난 뒤에는 바로 이동
- 출격은 1~최고 스테이지 중 아무 곳이나. 고른 스테이지가 `progress.current`가 된다
- 도감 힌트는 레시피 재료 중 하나라도 1개 이상 가지고 있으면 열린다

4.5C단계에서 정한 것:
- 희귀도 배율은 지시서 첫 수치보다 키웠다 (위 단계 1명이 아래 단계 3명보다 약 1.25배). 소환 값 26·하한 14는 지시서에 없는 조정
- 공격 속도 배율은 공격 간격을 나눈다. 최소 공격 간격 한계는 그대로
- 황금 혈통 수치는 확률표 비율에 맞춰 에픽 +1.5%p, 전설 +0.25%p
- 페이즈는 한 번에 여러 문턱을 넘으면 넘은 만큼 모두 처리한다 (수정도 그만큼 더 솟는다)
- 동력 수정 자리: 보스에서 2.5~4.5칸, 8방향이 모두 비어 있고 소인·몬스터가 0.8칸 안에 없는 칸. 두 번째부터는 앞 수정과 가장 먼 칸(2칸 이상)
- 수정 체력·페이즈 파편·그로기 파편은 보스별 임시값 (위 핵심 수치)
- 보호막과 그로기 배율은 토벌전에서만. 일반 스테이지 보스에는 페이즈가 없다
- 소인은 (사거리 또는 근접 거리) + 0.4칸 안의 수정을 먼저 친다. 집결 핑이 수정 근처면 하던 몬스터 공격도 멈추고 수정으로 간다
- 그로기 중 보스는 움직이지도 공격하지도 않는다. 그로기가 끝나면 `bossRecovered` 이벤트
- 소인 머리를 10×10 → 12×12 도트로 넓혀 실루엣을 넣었다 (머리 크기는 그대로)
- 좌우 방향은 0.01칸 넘게 좌우로 움직였을 때만 바꾼다 (제자리 떨림 방지). 도구는 휘두를 때만 기운다

4.5B단계에서 정한 것:
- "16×16 소인"은 몸통 10×10 도트 + 도구로 해석했다. 몸통이 돌고 도구가 휘두르는 지금 구조를 유지하려고, 텍스처 크기를 예전과 같게 두고 도트 1칸 = 2픽셀로 그렸다
- 보스는 골렘 32×32, 수호자 36×36 도트 (수호자는 가시 때문에 조금 크게)
- 글꼴은 갈무리11 하나(보통·굵게). 다른 크기(7·9·14)는 묶지 않았다. 글꼴 파일이 늦으면 2.5초 뒤 기본 글꼴로 시작
- 체험형 대장간은 판정을 바꾸지 않는다. 두드리는 박자나 타이밍으로 성공률이 바뀌지 않는다
- 화로에는 재료를 개수가 아니라 종류마다 한 번 넣는다 (부적·무기 모두 재료 2종이라 두 번)
- 녹이는 시간 1.2초, 모루 연타 간격 0.15초, 마지막 두드림 뒤 결과까지 0.42초
- [바로 결과] 건너뛰기를 기본으로 켰다 (`FORGE_RITUAL.skip`). 연속 강화가 지루하지 않게
- 룬 박기·추출·분해·장착은 예전처럼 바로 처리한다 (연출은 제작·강화만)

4.5A단계에서 정한 것:
- 포탑 체력은 중층 블록의 3배(지시서 2.5~3.5배의 가운데), 파편 12, 광선 피해 16. 처음 26에서 10스테이지가 너무 어려워 낮춤. 조준 중 소인이 사거리 +0.8칸을 벗어나면 빗나감
- 포탑 파괴 연쇄 피해 30(블록 체력 배율 적용)은 노출된 블록에만 들어간다. 매장물 보호 규칙은 그대로
- 포탑이 드러나면 사거리 +1칸 안의 소인은 하던 블록을 놓고 목표를 다시 고른다. 검/방패가 아닌 소인은 포탑 사거리 안 블록에 목표 점수 +6(덜 선호)
- 코어는 중층 안쪽, 가장 깊은 곳 깊이의 70% 이상에서만 고른다(보스가 너무 일찍 나오지 않게). 코어 주변 2칸에는 유물·둥지·포탑을 두지 않는다
- 31·35 맵의 묻힌 수: 유물 4/5, 둥지 3, 정예 둥지 2 (둥지는 늘리지 않음. 늘리면 10스테이지가 0승)
- 실루엣 모양 수치와 가는 모양의 외피 두께 배율(유적·수정 0.7, 석상 0.6, 상자 0.85)
- 실루엣 순서는 스테이지 번호 순환(1 둥근 바위, 2 상자, 3 유적, 4 수정, 5 동굴, 6 석상, 7 둥근 바위…)
- 코어 힌트 펄스는 2.5초에 한 번, 코어 4칸 안에서 마지막으로 부순 칸(없으면 그 근처를 파는 소인의 목표)에서 나간다
- 전설 소인은 영웅(4.5C부터 에픽) 능력과 전설 능력을 함께 쓴다
- 합체 대상: 같은 병종·등급 중 가장 오래된 소인과 그와 가장 가까운 2명. 새 소인은 세 명의 무게중심에 가장 가까운 소인 자리에서 나온다. 일괄 합체는 낮은 등급부터 연쇄
- 곡괭이 영웅 "블록 피해 +50%"는 연타 때만이 아니라 항상 적용 (`blockDamageMul`)
- 망치 영웅 기절: 0.5초 기절 뒤 0.6초 동안 다시 기절하지 않음(보스 연속 기절 방지). 보스는 넉백 없음
- 검 영웅 보호막은 소환·합체 때 한 번만 생기고 다시 차지 않는다. 검 전설 반격은 0.8초에 한 번, 3.5칸 안 가장 가까운 몬스터에게 공격력만큼
- 마법사 영웅 두 번째 탄은 가까운 다른 목표로, 없으면 같은 목표로
- 토벌전 경기장 테마는 암반, 스테이지 배율은 골렘 5·수호자 10. 시작 파편 골렘 200·수호자 450 (시뮬레이션 근거)
- 토벌전은 보스 처치 드롭 대신 확정 보상만 준다. 지면 그때까지 얻은 재료만 저장. 스테이지 진행(`progress`)은 바꾸지 않는다
- 토벌전 기록은 클리어 횟수만 저장하고, 해금은 `progress.best`로 판단(골렘: best > 5)
- 피해 숫자 강타 기준: 희귀도 3 이상 소인의 타격, 연타·지진·반격 같은 능력 발동 타격
- 저장 슬롯은 내보내기 문자열과 같은 모양을 따로 저장한다. 불러오면 자동 저장 칸에 덮어쓴다

## 남은 이슈

- 6M 화면은 헤드리스 브라우저(PC 1280×720, 휴대폰 390×844, 가로 844×390)로만 확인했다. 마을까지 실제로 파고 가는 데 걸리는 시간과 이정표만으로 찾아지는지는 사람이 해 봐야 안다
- 넓어진 층에서 얻는 광물·경험치 총량이 늘었다. 보스 난이도는 벤치마크로 그대로임을 확인했지만 성장 속도는 재지 않았다
- 6L 화면은 헤드리스 브라우저(PC 1280×720, 휴대폰 390×844, 가로 844×390)로만 확인했다. 방어구가 더해진 뒤의 난이도는 시뮬레이션으로 다시 재지 않았다
- 빙결 저항이 듣는 공격은 얼음 계열 몬스터뿐이라 앞 스테이지에서는 체감이 작다
- 6K 화면은 헤드리스 브라우저(PC 1280×720, 휴대폰 390×844·360×640·가로 844×390)로만 확인했다. 효과음은 실제로 들어 보지 못했고, 빛기둥이 많이 겹칠 때 실제 휴대폰 프레임도 재지 않았다
- 폭 360px 휴대폰에서는 Q 칸 왼쪽 끝이 조이스틱 영역과 조금 겹친다. 단추가 위에 있어 눌리는 데는 문제가 없다
- 6J 수치는 자동 플레이로 맞췄다. 25스테이지(+8 T3 93%)와 토벌전(+5 78·83%)은 목표보다 조금 쉽다. 원정은 회피 여부가 승률을 거의 바꾸지 않는다
- 6I 화면은 헤드리스 브라우저(PC 1280×720, 휴대폰 390×844)로만 확인했다. 드롭이 낮아진 체감은 오래 플레이해 봐야 한다
- 6H 화면은 헤드리스 브라우저(PC 1280×720, 휴대폰 390×844)로만 확인했다. 드롭 빈도와 룬 사용 경험치 속도는 오래 플레이해 봐야 한다
- 룬 등급과 룬워드가 들어간 뒤의 승률은 6J에서 시뮬레이션으로 다시 맞춘다

- 6G 보스 패턴의 회피 난이도(예고 시간, 2페이즈 쿨타임, 도넛 안전지대 폭, 중력 흡인 세기)는 단위 테스트와 헤드리스 화면으로만 확인했다. 사람이 직접 싸워 봐야 함
- 원정 시뮬레이션은 예고를 피하지 않는다. 핑으로 대피했을 때의 난이도는 재지 못했다
- 소인이 많이 붙으면 보스 피격 번쩍임이 암석 껍질을 일부 가린다. 보스 바의 `암석 껍질 N%`로도 확인할 수 있다

- 6F 화면과 조작은 헤드리스 브라우저(PC 1280×720·1440×900·1024×640, 태블릿 1024×768·1180×820, 휴대폰 390×844·가로 844×390)로만 확인했다. 이동 방향 조준의 손맛, 실제 키보드의 동시 입력 한계는 사람이 봐야 함
- 1280×720에서는 가방과 젬 보관함이 칸 안에서 스크롤된다
- 6C 화면은 헤드리스 브라우저(PC 1280×760, 휴대폰 세로 375×740·가로 800×375)로만 확인했다. 실제 휴대폰의 노치 여백, 그래픽 품질별 프레임 수는 재지 못함
- 6D 화면은 헤드리스 브라우저(PC 1280×720, 휴대폰 390×844·360×640·가로 844×390, 태블릿 1024×768)로만 확인했다. 실제 휴대폰에서 독·주소창 높이, 보관함 밀기 감각 확인 필요
- 6E 지형도 헤드리스 브라우저(PC 1280×720, 휴대폰 390×844)로만 확인했다. 실제 휴대폰 프레임 수는 재지 못함
- 원정에서 멀리 볼 때는 가장 가까운 점 필터라 소인의 가는 선이 일부 빠져 보일 수 있다
- 전투 시작 화면(확대 1배)에서는 소인 그림이 작아 병종 구분은 확대했을 때 더 잘 보인다

- 6B 조작감(코너 슬립 0.42칸, 히스테리시스 10°, 붓질 채굴)은 단위 테스트와 헤드리스 브라우저로만 확인했다. 실제 휴대폰 멀티터치(조이스틱 + [공격] + Q 동시)도 CDP 터치 에뮬레이션으로만 확인
- 5속성 밸런스는 임시값. 30스테이지 번개 6/20 vs 심연 0/20처럼 주재료 기본 스탯과 섞여 있어 순수 속성 비교는 아니다. 화염 소폭발·번개 전격이 대형 맵에서 화면을 복잡하게 하는지 확인 필요
- 원정 [심연 영웅 소환]은 기본 공격·스킬 피해에 속성을 싣지만 6A 환산 배율과 겹쳐 상한 4배에 더 자주 닿을 수 있다


- 6A 스킬 손맛(점멸 연쇄 속도, 자동 영창 빈도, 소환물이 화면을 가리는지, 운석·번개 효과 밝기)은 단위 테스트와 헤드리스 화면으로만 확인했다. 플레이 테스트 필요
- 6A 젬 드롭 빈도(40m+ 광맥 2%)와 룬워드 강도(특히 천검진·무한 톱날진의 지속 피해) 밸런스는 임시값
- 원정 심연 영웅의 6A 환산 배율은 상한 4배에 자주 닿을 수 있다. 원정 밸런스 확인 필요

- 5A 손맛은 자동 플레이와 헤드리스 화면으로만 확인했다. 직접 조작(이동 속도, 채굴 간격, 대시 거리, 조이스틱 크기)은 사람이 봐야 함
- 5B 상자·상인·포탈·히든 보스는 헤드리스 화면과 단위 테스트로만 확인했다. 등장 빈도(상자 청크당 약 1.2개, 상인 한 판 0~2명, 포탈 청크당 18%)와 상점 값은 플레이 테스트 필요
- 히든 보스 난이도(환생 1회, 25~60m 기준)는 사람이 직접 싸워 봐야 함. 반사 수정 ×0.4가 너무 답답한지 확인
- 벽 우회 BFS는 반경 9칸 안만 찾는다. 더 먼 우회로는 직선 추적으로 돌아간다
- 5C 펫 AI·포획 확률·소환권 빈도·심연 영웅 체급은 자동 테스트·시뮬레이션·헤드리스 화면으로만 확인했다. 펫이 화면을 가리는지, 영웅이 너무 센지(30스테이지 클리어 시간 226 → 85초) 플레이 테스트 필요
- 30스테이지는 아티팩트 없이 보스 +8만으로 3/10. 아티팩트 의존도가 의도한 만큼인지 Gemini 검토 요청
- 펫 경로 찾기는 직선 + 순간 이동뿐이다 (BFS 없음). 꺾인 굴에서는 8칸 넘게 벌어져야 따라온다

- 4.5C 배율로 20스테이지 장비 없음(숙련도 5)이 78~88%로 쉬워졌다. 5C에서 21스테이지부터 복리 배율을 넣어 25스테이지 무장비 4/10, 30스테이지 0/10
- 소환 값 26은 체감상 비싸게 느껴질 수 있다. 기본 보급(초당 0.5)만으로는 1명에 52초. 플레이 테스트로 확인
- 수호자 토벌전은 장비 없음 숙련도 0에서 15~18/30. 의도한 장비 확인용 난이도인지 확인
- 5스테이지 숙련도 0이 10/10 → 7~8/10. 대형 망치 숙련도는 5C에서 기준을 10,500으로 내려 약 123판
- 시뮬레이션의 합체·집결 전략은 단순하다. 에픽·전설 능력과 포탑 조준선의 손맛은 사람이 봐야 함
- 피해 숫자는 대형 맵에서 화면이 복잡해질 수 있다 (120ms 합치기, 풀 60개). 설정에서 끌 수 있음
- 보스 +8 장비 풀세트면 20스테이지가 숙련도 0에서도 9/10. 장비 성장 이후의 난이도(심연 탐사, 21스테이지 이상 배율)는 5단계에서
- 검/방패 숙련도 속도가 보스 스테이지 비중에 따라 흔들린다 (3단계부터)
- 수호자의 심장이 매우 드물다(1~10스테이지 판당 약 0.03개). 수호자 토벌전이 보충 경로지만 장비가 있어야 깬다
- 강화 비용·분해 비율·부적 수치는 임시값. 실제 재료 수급으로 플레이 테스트 필요
- 실제 휴대폰에서는 확인하지 못함 (PC에서 휴대폰 크기로만 확인. 4.5B 화로·모루 터치도 에뮬레이션으로만 확인)

## 다음 할 일

0. 플레이 테스트: 6H 드롭 장비 빈도, 룬 3합성과 사용 레벨 속도, 추리 힌트 난이도, 회차 특성 균형

0. 플레이 테스트: 6M 마을을 이정표만 보고 찾을 수 있는지, 석판이 너무 자주·드물게 나오지 않는지, 넓어진 층이 지루하지 않은지
0. 플레이 테스트: 6L 방어구 드롭 빈도와 체감 방어력, 휴대폰에서 룬 소켓 칸(26px)을 누르기 편한지
0. 플레이 테스트: 6K 드롭 연출의 세기와 빈도, 새 효과음 4종, 휴대폰에서 아이콘 칸 크기
0. 플레이 테스트: 6J 난이도 (20스테이지 벽, 토벌전, 심연 보스 시간)와 6G 보스 8종의 패턴 회피·2페이즈 (특히 거울 군주 연결 빔, 거신 중력 흡인)
0. 플레이 테스트: 6F 이동 방향 조준과 새 키 배치, 3단 화면 글자 크기
1. 플레이 테스트: 6E 지형(테마별 바닥 밝기, 유물·둥지 빛, 심연 Act 색, 차원 석실 바닥이 복잡하지 않은지)
2. 플레이 테스트: 6D 로비·HUD와 6C 화면(실제 휴대폰)·그래픽 품질, 6B 조작감·멀티터치(실제 휴대폰)·속성 밸런스, 심연 5A~5C 조작감·성장 속도·상자/상인/포탈 빈도·상점 값·히든 보스 난이도·펫 동행·포획 빈도, 원정 합체 이득과 소환 값 26, 심연 영웅 체급
3. 원정 대장간 무기 순서형 룬워드, 속성 상성(+30% / -15% 등)은 공식 제외
