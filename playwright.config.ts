import { defineConfig } from '@playwright/test';

// Bot kiểm thử trình duyệt. Chạy: npm run test:e2e
// (Muốn thử cả đường ống dữ liệu: bật Firestore Emulator và đặt FIRESTORE_EMULATOR_HOST trước.)
// PW_GPU=1: vẽ bằng GPU thật (D3D11) thay vì swiftshader phần mềm — nhanh hơn ~60 lần, dùng khi cần FPS/khung hình thật.
// PW_PORT=519x: chạy song song nhiều worktree, mỗi cái một cổng (mặc định 5174).
// PW_FAST=1: chạy nhanh khi đang làm — bật GPU, thao tác chờ tối đa 15 s / expect 8 s (không treo cả ca khi thiếu một nút),
//            dùng lại vite đang chạy ở cổng đó. Mặc định (không đặt) giữ nguyên hành vi cũ.
const fast = process.env.PW_FAST === '1';
const port = Number(process.env.PW_PORT || 5174);
const origin = `http://localhost:${port}`;
const gpuArgs = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'];
const softArgs = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

/** Mọi ca đã "xem hướng dẫn máy ảnh" rồi nên bảng không tự bật giữa chừng; riêng ca kiểm lần đầu (photo_mode.spec.ts) mở context với localStorage trống. Khóa = PHOTO_MODE_CONFIG.help_seen_key. */
const seenCameraHelp = { cookies: [], origins: [{ origin, localStorage: [{ name: 'vky_camera_help_seen', value: '1' }] }] };

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  reporter: [['list']],
  ...(fast ? { expect: { timeout: 8_000 } } : {}),
  use: {
    baseURL: origin,
    channel: 'chrome',
    storageState: seenCameraHelp,
    launchOptions: { args: process.env.PW_GPU === '1' || fast ? gpuArgs : softArgs },
    ...(fast ? { actionTimeout: 15_000 } : {}),
  },
  webServer: {
    command: `npx vite --port ${port} --strictPort`,
    url: origin,
    reuseExistingServer: fast,
    timeout: 60_000,
  },
});
