/**
 * POST /api/feedback — phiếu khảo sát cuối game (câu hỏi ở src/config/survey.ts).
 * Client (FeedbackForm.tsx) vẫn import cleanComment/COMMENT_LIMIT từ đây → re-export từ shared/comment.ts,
 * và chỉ nạp phần server khi thật sự gọi (để bản trình duyệt không kéo firebase-admin).
 */
export { cleanComment, COMMENT_LIMIT } from '../shared/comment.js';

export async function POST(req: Request): Promise<Response> {
  if (import.meta.env?.SSR === false) throw new Error('Server only');
  const [{ makeFeedbackHandler }, { liveDeps }] = await Promise.all([import('./_lib/feedback.js'), import('./_lib/runtime.js')]);
  return makeFeedbackHandler(liveDeps())(req);
}
