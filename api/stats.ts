/** GET /api/stats — số liệu cho Apps Script (khóa ở header x-stats-key). Chi tiết: docs/MEASUREMENT_MVP.md mục 4–5. */
import { liveDeps } from './_lib/runtime.js';
import { makeStatsHandler } from './_lib/stats.js';

export const GET = makeStatsHandler(liveDeps());
