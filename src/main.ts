import '@fontsource/nunito/400.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import '@fontsource/patrick-hand/400.css';
import './styles.css';
import { cleanLegacyAnalytics } from './analytics/tracker';
import { readIdentity } from './account/identity';
import { validConsent } from './landing/consentState';
import { RELEASES } from './content/release';
import { initFullscreen } from './game/fullscreen';

/**
 * Điểm vào. `/` là landing (src/landing, tải riêng, không kéo gói game).
 * `?play=1` mở game (chỉ khi bản phát hành của môi trường này có Ngày ký ức — xem content/release.ts) NẾU người chơi đã chọn cách chơi
 * (src/account/identity.ts) hoặc đã đồng ý ở landing (vku.consent đúng phiên bản; khi đó game hiện màn chọn tài khoản); chưa thì về landing. Ngoại lệ chỉ ở bản test: bot kiểm thử (navigator.webdriver) hoặc có tham số công cụ
 * (?bot=, ?day=, ?step=, ?cast=) → vào thẳng như khách; `?gate=1` ép hiện landing.
 * Ở môi trường test có thêm các trang thử (?lab=sheet, ?lab=yard, ?lab=noodle) và công cụ test (nằm cuối landing, trong <details>).
 * Ở production các công cụ này bị loại khỏi bản build (__DEV_TOOLS__ = false).
 */
const app = document.getElementById('app')!;
const params = new URLSearchParams(location.search);

/** Bản phát hành của môi trường này có nội dung để chơi không (production đang để trống cho tới khi D-03 chốt). */
const HAS_GAME = RELEASES[__APP_ENV__].memory_day_ids.length > 0;

/** Đường dẫn trang chính sách (khai thêm rewrite ở vercel.json). */
const POLICY_PATHS: Record<string, 'privacy' | 'terms'> = { '/chinh-sach-du-lieu': 'privacy', '/dieu-khoan': 'terms' };

// Tập chữ tải theo ký tự (unicode-range): đưa chữ có dấu vào để canvas (biển, Polaroid) không vẽ bằng font thay thế.
const FONT_SAMPLE = 'Tiếng Việt: ăâđêôơư Ạ Ữ';
const loadFonts = () => Promise.all(['800 32px Nunito', '400 16px Nunito', '400 32px "Patrick Hand"'].map((f) => document.fonts.load(f, FONT_SAMPLE))).catch(() => undefined);

/** Bản test: bot kiểm thử / có tham số công cụ thì vào thẳng như khách (trừ khi ?gate=1). */
function testBypass(): boolean {
  if (!__DEV_TOOLS__ || params.get('gate') === '1') return false;
  return navigator.webdriver === true || (params.get('review') === '1') || ['bot', 'day', 'step', 'cast'].some((k) => params.has(k));
}

async function boot() {
  cleanLegacyAnalytics();
  const lab = __DEV_TOOLS__ ? params.get('lab') : null;
  if (lab) await loadFonts();
  if (lab === 'sheet') {
    document.body.classList.add('lab');
    const { runCharacterSheet } = await import('./lab/characterSheet');
    runCharacterSheet(app, params);
    return;
  }
  if (lab === 'yard') {
    document.body.classList.add('lab');
    const { runYardScene } = await import('./lab/yardScene');
    runYardScene(app, params);
    return;
  }
  if (lab === 'survey') {
    document.body.classList.add('lab');
    const { runSurveyLab } = await import('./lab/surveyLab');
    runSurveyLab(app, params);
    return;
  }
  if (lab === 'noodle') {
    const { runStandaloneNoodle } = await import('./lab/standaloneNoodle');
    runStandaloneNoodle(app);
    return;
  }
  const policy = POLICY_PATHS[location.pathname.replace(/\/+$/, '')];     // /chinh-sach-du-lieu, /dieu-khoan: trang đọc, không đếm landing
  if (policy) { const { mountPolicy } = await import('./landing'); mountPolicy(app, policy); return; }
  if (params.has('play') && HAS_GAME && (readIdentity() || validConsent() || testBypass())) { await startGame(); return; }
  const { mountLanding } = await import('./landing');
  mountLanding(app);
}

async function startGame() {
  document.body.classList.add('game');
  initFullscreen();                                   // trước khi tải game: lần chạm đầu có thể đến sớm
  await loadFonts();                                  // mọi đường vào game (kể cả từ landing) đều có chữ viết tay trước khi dựng canvas
  const { runGame } = await import('./game/game');
  if (__DEV_TOOLS__) {
    const tools = await import('./lab/gameTools');
    const handle = await runGame(app, tools.runOptionsFromUrl(params));
    tools.attachGameTools(handle, params);
    (await import('./lab/reviewControls')).attachReviewControls(handle);
    return;
  }
  await runGame(app);
}

void boot();
