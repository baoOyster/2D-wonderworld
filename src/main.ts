import './style.css';
import { RENDER_SCALE } from './core/config.ts';
import { Engine, type RendererFactory, type Scene } from './core/engine.ts';
import { attachInput } from './core/input.ts';
import { Renderer } from './core/renderer.ts';
import { demoNames, resolveDemo } from './demo/index.ts';
import { createSceneObjects } from './scene/index.ts';
import { DayNightCycle } from './scene/theme.ts';
import { World } from './scene/world.ts';
import { mountUi } from './ui/index.ts';

const found = document.querySelector<HTMLCanvasElement>('#stage');
if (!found) throw new Error('Không tìm thấy canvas #stage');
const canvas: HTMLCanvasElement = found;

const params = new URLSearchParams(location.search);
const debug = params.get('debug') === '1';
const demoName = params.get('demo');
const showUi = params.get('ui') !== '0';

/** Cùng một factory cho framebuffer chính và các framebuffer cache. */
const makeRenderer: RendererFactory = (framebuffer, camera) => new Renderer(framebuffer, camera);

let dispose: () => void = () => {};

/**
 * Trang chính: toàn cảnh thật qua `World` + cache raster.
 *
 * `?phase=day|night` đứng yên một pha (tiện chụp ảnh); mặc định tự đổi
 * ngày/đêm mỗi 20 giây. `?debug=1` chồng FPS/thời gian vẽ; `?ui=0` ẩn UI.
 */
function runWorldScene(): void {
  const engine = new Engine(canvas, makeRenderer);
  const theme = new DayNightCycle();
  const fixedPhase = params.get('phase');
  const autoCycle = fixedPhase !== 'day' && fixedPhase !== 'night';

  if (fixedPhase === 'night') {
    theme.toggle();
    theme.update(1);
  }

  const world = new World(
    engine.camera,
    createSceneObjects(),
    theme,
    {},
    {
      framebuffer: engine.framebuffer,
      makeRenderer: (framebuffer) => makeRenderer(framebuffer, engine.camera, false),
    },
  );

  const uiCleanup = showUi ? mountUi(document.body, engine, world) : () => {};
  const detachInput = attachInput(canvas, engine, world);

  let cycleElapsed = 0;

  const scene: Scene = {
    opaqueBackground: true,
    update(dt, time) {
      world.update(dt, time);
      if (!autoCycle) return;
      cycleElapsed += dt;
      if (cycleElapsed >= 20) {
        cycleElapsed = 0;
        world.toggleDayNight();
      }
    },
    draw(renderer) {
      world.draw(renderer);
    },
    drawOverlay(renderer) {
      world.drawOverlay(renderer);
      if (!debug) return;

      renderer.text(
        `FPS ${engine.fps.toFixed(0)}  ·  Zoom ${engine.camera.zoom.toFixed(2)}x  ·  vẽ ${engine.renderTime.toFixed(1)} ms`,
        14,
        14,
        0xfff8e7ff,
        1,
        'left',
        0x000000b0,
      );
      renderer.text(
        `${world.sceneObjects.length} vật thể  ·  ${world.cacheLayers} lớp cache  ·  RENDER_SCALE ${RENDER_SCALE}`,
        14,
        46,
        0xfff8e7ff,
        1,
        'left',
        0x000000b0,
      );
    },
  };

  engine.mount(scene);
  engine.start();

  dispose = () => {
    engine.stop();
    detachInput();
    uiCleanup();
  };
}

/**
 * Trang demo từng vật thể (`?demo=<tên>`), giữ cho các issue #3–#23 và để so
 * sánh thuật toán. Demo tự vẽ vào framebuffer của engine, không dùng `World`.
 */
function runDemo(name: string): void {
  const demo = resolveDemo(name);
  const label = demoNames.includes(name) ? name : 'gradient';

  const engine = new Engine(canvas, makeRenderer);
  const scene: Scene = {
    update() {
      // Demo tự dùng `time` khi vẽ.
    },
    draw() {
      demo(engine.framebuffer, engine.time);
    },
    drawOverlay(renderer) {
      if (!debug) return;
      renderer.text(
        `demo=${label}  ·  FPS ${engine.fps.toFixed(0)}  ·  Zoom ${engine.camera.zoom.toFixed(2)}x  ·  vẽ ${engine.renderTime.toFixed(1)} ms`,
        14,
        14,
        0xfff8e7ff,
        1,
        'left',
        0x000000b0,
      );
    },
  };

  engine.mount(scene);
  engine.start();
  dispose = () => engine.stop();
}

if (demoName !== null) {
  runDemo(demoName);
} else {
  runWorldScene();
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => dispose());
}
