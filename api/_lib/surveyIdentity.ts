import type { FeedbackDoc } from './store.js';

/** Gộp các mã phiếu trỏ tới cùng người trả lời. */
export function feedbackPersonKeys(docs: readonly FeedbackDoc[]): string[] {
  const parent = new Map<string, string>();
  const aliases = docs.map((doc) => {
    const keys: string[] = [];
    if (typeof doc.aid === 'string' && doc.aid.trim()) keys.push(`aid:${doc.aid.trim().toLowerCase()}`);
    if (typeof doc.attempt_id === 'string' && doc.attempt_id.trim()) keys.push(`attempt:${doc.attempt_id.trim().toLowerCase()}`);
    if (typeof doc.page1_attempt_id === 'string' && doc.page1_attempt_id.trim()) keys.push(`attempt:${doc.page1_attempt_id.trim().toLowerCase()}`);
    return keys;
  });

  const root = (key: string): string => {
    let current = key;
    while (parent.has(current) && parent.get(current) !== current) current = parent.get(current)!;
    if (!parent.has(current)) parent.set(current, current);
    while (key !== current) {
      const next = parent.get(key)!;
      parent.set(key, current);
      key = next;
    }
    return current;
  };
  const join = (a: string, b: string): void => {
    const ra = root(a), rb = root(b);
    if (ra !== rb) parent.set(rb, ra);
  };

  aliases.forEach((keys) => {
    for (let i = 1; i < keys.length; i++) join(keys[0], keys[i]);
  });

  const page1Owners = new Set<string>();
  docs.forEach((doc, i) => {
    if (doc.placement === 'page1' && aliases[i].length) page1Owners.add(root(aliases[i][0]));
  });
  if (page1Owners.size === 1) {
    const [page1Owner] = page1Owners;
    docs.forEach((doc, i) => {
      if (doc.carried === true && !doc.page1_attempt_id && aliases[i].length) join(aliases[i][0], page1Owner);
    });
  }

  return aliases.map((keys, i) => keys.length ? root(keys[0]) : `doc:${i}`);
}
