/** POST /api/contact — Email/Zalo nhận tin về bản chính thức. Chi tiết: docs/MEASUREMENT_MVP.md mục 4. */
import { makeContactHandler } from './_lib/contact.js';
import { liveDeps } from './_lib/runtime.js';

export const POST = makeContactHandler(liveDeps());
