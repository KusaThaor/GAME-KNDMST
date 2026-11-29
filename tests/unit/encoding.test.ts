/**
 * Chặn lỗi vỡ font tiếng Việt (mojibake — "Vùng Ký Ức" thành chuỗi ký tự lạ) và BOM đầu file trước khi lên Preview.
 * Hay gặp khi một công cụ trên Windows lưu file UTF-8 bằng bảng mã Windows-1252 rồi lưu ngược lại.
 * Lỗi ở test này: mở file đó, chép lại chữ đúng (hoặc `git checkout -- <file>`), lưu "UTF-8" (không BOM).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'shots', 'test-results', 'playwright-report', 'public', 'tools']);
const EXT = /\.(ts|tsx|mts|js|mjs|cjs|html|json|md|css|rules|yml|yaml)$/;
/** Cặp ký tự chỉ xuất hiện khi chữ Việt UTF-8 bị đọc nhầm thành Windows-1252/Latin-1 (ù, ạ, —, đ, ư bị vỡ). Dựng từ mã số để file này không tự dính. */
const ch = (n: number) => String.fromCharCode(n);
const MOJIBAKE = new RegExp([
  `${ch(0xc3)}[${ch(0xa0)}-${ch(0xbf)}]`,
  `${ch(0xe1)}[${ch(0xbb)}${ch(0xba)}]`,
  `${ch(0xe2)}${ch(0x20ac)}`,
  `${ch(0xc4)}[${ch(0x2018)}${ch(0x90)}-${ch(0xbf)}]`,
  `${ch(0xc6)}[${ch(0xb0)}${ch(0xa1)}]`,
].join('|'));
/** Đọc nhầm UTF-8 thành Windows-1252 — dựng mẫu lỗi để tự kiểm bộ dò (không ghi chữ vỡ vào file này). */
const CP1252: Record<number, string> = { 0x80: '€', 0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x96: '–', 0x97: '—' };
const asCp1252 = (s: string) => Array.from(Buffer.from(s, 'utf8'), (b) => CP1252[b] ?? String.fromCharCode(b)).join('');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (EXT.test(name) && st.size < 2_000_000) out.push(p);
  }
  return out;
}

describe('mã hóa file (UTF-8, không BOM, không vỡ font)', () => {
  const files = walk(ROOT);

  it('quét được file nguồn', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it('không file nào có BOM', () => {
    const bom = files.filter((f) => { const b = readFileSync(f); return b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf; });
    expect(bom.map((f) => relative(ROOT, f))).toEqual([]);
  });

  it('không file nào có chữ Việt vỡ font', () => {
    const bad: string[] = [];
    for (const f of files) {
      const lines = readFileSync(f, 'utf8').split('\n');
      lines.forEach((line, i) => { const m = MOJIBAKE.exec(line); if (m) bad.push(`${relative(ROOT, f)}:${i + 1}: …${line.slice(Math.max(0, m.index - 12), m.index + 20)}…`); });
    }
    expect(bad).toEqual([]);
  });

  it('tên game hiển thị là "Vùng Ký Ức"', () => {
    expect(readFileSync(join(ROOT, 'index.html'), 'utf8')).toContain('<title>Vùng Ký Ức</title>');
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { name: string; description: string };
    expect(pkg.name).toBe('vung-ky-uc');
    expect(pkg.description.startsWith('Vùng Ký Ức')).toBe(true);
  });

  it('bộ dò bắt được mẫu lỗi thật', () => {
    expect(MOJIBAKE.test(asCp1252('<title>Vùng Ký Ức</title>'))).toBe(true);
    expect(MOJIBAKE.test(asCp1252('Vùng Ký Ức — game 3D, đường, ưu tiên'))).toBe(true);
    expect(MOJIBAKE.test('Vùng Ký Ức — NGÃ TƯ, Đường, ưu tiên')).toBe(false);
  });
});
