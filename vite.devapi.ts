import type { Plugin } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';

/** Cùng bảng rewrite với vercel.json: link quảng bá và /team đi qua /api/go. */
const REWRITES: Record<string, string> = { '/threads': 'threads', '/story': 'story', '/banbe': 'banbe', '/team': 'team' };

/**
 * Chỉ dùng khi chạy `npm run dev`: phục vụ /api/* bằng chính các file trong thư mục api/
 * (giống Vercel Functions) để thử đường ống dữ liệu trên máy, kể cả với Firestore Emulator.
 * Cookie đi qua nguyên vẹn, Set-Cookie nhiều dòng được giữ riêng từng dòng.
 */
export function devApi(): Plugin {
  return {
    name: 'htx-dev-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next) => {
        const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
        let name: string | undefined;
        if (REWRITES[url.pathname]) { name = 'go'; url.searchParams.set('s', REWRITES[url.pathname]); }
        else name = url.pathname.match(/^\/api\/([a-z0-9-]+)$/)?.[1];
        if (!name) return next();
        try {
          const mod = await server.ssrLoadModule(`/api/${name}.ts`);
          const handler = mod[req.method ?? 'GET'];
          if (typeof handler !== 'function') { res.statusCode = 405; return res.end('method not allowed'); }
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
          const hasBody = chunks.length > 0 && req.method !== 'GET' && req.method !== 'HEAD';
          const request = new Request(url, { method: req.method, headers, body: hasBody ? Buffer.concat(chunks) : undefined });
          const response: Response = await handler(request);
          res.statusCode = response.status;
          response.headers.forEach((v, k) => { if (k !== 'set-cookie') res.setHeader(k, v); });
          const cookies = response.headers.getSetCookie();
          if (cookies.length) res.setHeader('set-cookie', cookies);
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (err) {
          server.config.logger.error(String(err));
          res.statusCode = 500; res.end('dev api error');
        }
      });
    },
  };
}
