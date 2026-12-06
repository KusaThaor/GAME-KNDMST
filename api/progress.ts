/** GET/PUT /api/progress — đồng bộ tiến độ của tài khoản giữa các máy. */
import { makeProgressHandler } from './_lib/progress.js';
import { liveDeps } from './_lib/runtime.js';

const h = makeProgressHandler(liveDeps());
export const GET = h.GET;
export const PUT = h.PUT;
