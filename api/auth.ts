/** POST /api/auth — đăng ký / đăng nhập / đăng xuất / me. Chi tiết: docs/MEASUREMENT_MVP.md mục 4. */
import { makeAuthHandler } from './_lib/auth.js';
import { liveDeps } from './_lib/runtime.js';

export const POST = makeAuthHandler(liveDeps());
