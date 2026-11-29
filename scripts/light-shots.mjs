// Chụp ảnh so sánh ánh sáng ở các Ngày ký ức (Chrome headless, không cần máy thật).
// Dùng: node scripts/light-shots.mjs [thư-mục-ra] [preset ...]
// Ví dụ: node scripts/light-shots.mjs shots/light-after late_afternoon golden_sunset
// Ảnh chỉ để xem màu, KHÔNG dùng để đo FPS (Chrome headless vẽ bằng CPU).
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const PORT = 5181;
const OUT = process.argv[2] ?? 'shots/light';
const ONLY = process.argv.slice(3);
mkdirSync(OUT, { recursive: true });

/** Ngày + vị trí đứng + các preset cần chụp ở Ngày đó. */
const CASES = [
  { day: 'd.g06.01', presets: ['morning_sun'] },
  { day: 'd.g07.01', presets: ['late_afternoon', 'golden_sunset', 'dusk'] },
  { day: 'd.g07.03', presets: ['rain_shower', 'after_rain_rainbow'] },
];

/** Kéo chuột dọc (px) để hạ góc nhìn; kéo ngang để quay về phía dãy lớp học + cây. */
const PITCH_PX = Number(process.env.PITCH_PX ?? -190);
const YAW_PX = { 'd.g06.01': Number(process.env.YAW_PX ?? 0), 'd.g07.01': Number(process.env.YAW_PX ?? 0), 'd.g07.03': Number(process.env.YAW_PX ?? 0) };

/** Chỗ đứng: giữa sân nhìn về dãy lớp học; mép sân nhìn ra bãi cỏ (thấy cây, sương xa). */
const VIEWS = [
  { name: 'lophoc', at: [-2, 6, Math.PI] },
  { name: 'baico', at: [20, 4, Math.PI / 2] },
];

// detached + kill(-pid): tắt cả tiến trình vite con, tránh server cũ còn giữ cổng ở lần chạy sau.
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 4000));
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'],
});

async function freeInDay(page) {
  const t0 = Date.now();
  while (Date.now() - t0 < 120_000) {
    const ok = await page.evaluate(() => {
      const g = window.__game;
      if (!g) return false;
      const s = g.state();
      if (g.ready() && s.mode === 'day' && !s.ui.dialogue && !s.ui.narrator && !s.ui.titleCard && !s.ui.panel && s.camera && !s.camera.locked) return true;
      if (s.mode !== 'day' || s.ui.dialogue || s.ui.narrator) g.botStep({ name: 'Bot' });
      return false;
    });
    if (ok) return;
    await page.waitForTimeout(150);
  }
  throw new Error('không vào được Ngày');
}

const errors = [];
try {
  for (const c of CASES) {
    const presets = c.presets.filter((p) => !ONLY.length || ONLY.includes(p));
    if (!presets.length) continue;
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => errors.push(`${c.day}: ${e.message}`));
    await page.goto(`http://localhost:${PORT}/?play=1&day=${c.day}`);
    await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
    await freeInDay(page);
    // Hạ góc camera xuống gần ngang + lùi xa để thấy trời, cây, tường (mặc định camera nhìn chúc xuống sân).
    await page.mouse.move(640, 360);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(640 + i * YAW_PX[c.day] / 10, 360 + i * PITCH_PX / 10);
    await page.mouse.up();
    for (const v of VIEWS) {
      await page.evaluate(([x, z, f]) => window.__game.teleport(x, z, f), v.at);
      await page.waitForTimeout(900);
      for (const p of presets) {
        const ok = await page.evaluate((name) => window.__game.setWeather(name, 0), p);
        if (!ok) { errors.push(`${c.day}: không đặt được preset ${p}`); continue; }
        await page.waitForTimeout(1000);
        const file = `${OUT}/${c.day.replaceAll('.', '_')}__${v.name}__${p}.png`;
        await page.screenshot({ path: file });
        console.log(`✓ ${file}`);
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
  try { process.kill(-server.pid); } catch { /* đã tắt */ }
}
if (errors.length) { console.error('Lỗi:\n' + errors.join('\n')); process.exitCode = 1; }
