// 7E-1 맥락형 안내의 세이브와 화면 연결. 장면은 지금 단계와 가리킬 곳만 알려 주고, 직접 해 본 순간 done()을 부른다
import { cleanAbyss } from '../core/abyss/abyssProfile.js';
import { cleanProgress } from '../core/metaProgress.js';
import { completeSteps, readTutorial, resetTutorial, skipGroup } from '../core/tutorial.js';
import { TutorialOverlay } from '../view/tutorialOverlay.js';

export class GuideRun {
  constructor(save) {
    this.save = save;
    this.view = new TutorialOverlay({ onSkip: (step) => this._set(skipGroup(this.tut, step)) });
    this.reload();
  }

  /** 세이브를 읽는다. 처음이면 지금까지의 기록으로 정한 시작 상태를 바로 저장한다 (나중에 기록이 늘어 저절로 건너뛰지 않게) */
  reload() {
    const saved = this.save.get('tutorial');
    const abyss = cleanAbyss(this.save.get('abyss'));
    this.tut = readTutorial(saved, { best: cleanProgress(this.save.get('progress')).best, depth: Math.max(abyss.bestDepth, abyss.classProgress.maxDepth) });
    if (!Array.isArray(saved?.done)) this.save.set('tutorial', this.tut);
  }

  _set(tut) {
    if (tut === this.tut) return;
    this.tut = tut;
    this.save.set('tutorial', tut);
    this.view.hide();
  }

  done(...ids) {
    this._set(completeSteps(this.tut, ids));
  }

  replay() {
    this._set(resetTutorial());
  }

  show(step, target, options) {
    this.view.show(step, target, options);
  }

  hide() {
    this.view.hide();
  }

  destroy() {
    this.view.destroy();
  }
}
