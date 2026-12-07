/**
 * /api/go — đếm lượt vào từ link quảng bá (/threads, /facebook, /banbe), đánh dấu máy nhóm (/team) và bộ đếm trước khi chọn cách chơi.
 * Chi tiết: docs/MEASUREMENT_MVP.md mục 4.
 */
import { makeGoHandler } from './_lib/go.js';
import { liveDeps } from './_lib/runtime.js';

const h = makeGoHandler(liveDeps());
export const GET = h.GET, HEAD = h.HEAD, POST = h.POST;
