import { defineConfig } from '@playwright/test';

// Bot kiểm thử trình duyệt. Chạy: npm run test:e2e
// (Muốn thử cả đường ống dữ liệu: bật Firestore Emulator và đặt FIRESTORE_EMULATOR_HOST trước.)
// PW_GPU=1: vẽ bằng GPU thật (D3D11) thay vì swiftshader phần mềm — nhanh hơn ~60 lần, dùng khi cần FPS/khung hình thật.
const gpuArgs = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'];
const softArgs = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

/** Mọi ca đã "xem hướng dẫn máy ảnh" rồi nên bảng không tự bật giữa chừng; riêng ca kiểm lần đầu (photo_mode.spec.ts) mở context với localStorage trống. Khóa = PHOTO_MODE_CONFIG.help_seen_key. */
const seenCameraHelp = { cookies: [], origins: [{ origin: 'http://localhost:5174', localStorage: [{ name: 'vky_camera_help_seen', value: '1' }] }] };

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5174',
    channel: 'chrome',
    storageState: seenCameraHelp,
    launchOptions: { args: process.env.PW_GPU === '1' ? gpuArgs : softArgs },
  },
  webServer: {
    command: 'npx vite --port 5174 --strictPort',
    url: 'http://localhost:5174',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
