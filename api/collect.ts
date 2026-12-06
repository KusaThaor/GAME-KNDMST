/**
 * POST /api/collect — nhận số đếm (mọi người chơi) và event thô (chỉ người research), ghi vào Firestore.
 * Chi tiết: docs/MEASUREMENT_MVP.md mục 4.
 */
import { makeCollectHandler } from './_lib/collect.js';
import { liveDeps } from './_lib/runtime.js';

export const POST = makeCollectHandler(liveDeps());
