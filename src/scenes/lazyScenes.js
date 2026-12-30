/** 전투·심연 장면은 출격할 때 처음 읽는다 (MVP 6C). 처음 여는 타이틀·로비에는 필요 없다 */
const LOADERS = {
  GameScene: () => import('./GameScene.js').then((m) => m.GameScene),
  AbyssScene: () => import('./AbyssScene.js').then((m) => m.AbyssScene),
};
let busy = false;

/** 장면을 읽어 등록하고 시작한다. 실패하면 false (로비에 그대로 남아 다시 누를 수 있다) */
export async function startLazy(scene, key, data) {
  if (busy) return true;
  busy = true;
  const cover = document.getElementById('loading');
  cover.hidden = false;
  try {
    const Scene = await LOADERS[key]();
    if (!scene.scene.manager.keys[key]) scene.scene.add(key, Scene, false);
    scene.scene.start(key, data); // data는 core/sceneEntry.js가 만든 객체 (빠뜨리면 지난번 데이터가 다시 쓰인다)
    scene.game.events.once('poststep', () => { cover.hidden = true; });
    return true;
  } catch (error) {
    console.warn('장면을 읽지 못했습니다', error);
    cover.hidden = true;
    return false;
  } finally {
    busy = false;
  }
}

/** 로비가 한가할 때 미리 받아 두어 출격이 바로 되게 한다 */
export function prefetchScenes() {
  const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 1500));
  idle(() => { for (const load of Object.values(LOADERS)) load().catch(() => {}); });
}
