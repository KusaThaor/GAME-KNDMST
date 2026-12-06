// Công cụ quản trị của chủ dự án (xem tools/admin/README.md). Chạy các hàm TypeScript trong tools/admin/cli.ts bằng Vite, giống scripts/world.mjs.
//   npm run admin -- --help
import { createServer } from 'vite';

const server = await createServer({
  configFile: false, logLevel: 'error', appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});
let code = 1;
try {
  const cli = await server.ssrLoadModule('/tools/admin/cli.ts');
  code = await cli.run(process.argv.slice(2));
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
} finally {
  await server.close();
}
process.exit(code);
