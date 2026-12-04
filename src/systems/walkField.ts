/**
 * Trường đường đi: loang từ chỗ đứng trên lưới ô vuông, đi 8 hướng, khoảng cách tính bằng mét (Dijkstra).
 * Hàm thuần — `isFree` do bên gọi cấp (va chạm, độ cao…). Dùng để chọn chỗ xuất phát luôn có đường về.
 */
export interface WalkFieldOptions {
  /** Chỉ loang trong bán kính này (m) quanh chỗ đứng. */
  radius: number;
  /** Cạnh ô lưới (m). */
  cell: number;
  isFree(x: number, z: number): boolean;
}

export interface WalkField {
  /** Quãng đường đi bộ (m) từ chỗ đứng tới ô gần (x, z) nhất; null = ngoài bán kính, bị chặn hoặc không tới được. */
  distance(x: number, z: number): number | null;
  /** Mọi ô tới được (tâm ô, quãng đường). */
  cells(): { x: number; z: number; distance: number }[];
  /** Các tâm ô trên đường ngắn nhất từ (x, z) về chỗ đứng (ô cuối = chỗ đứng); null = không tới được. Đứng sát vật cản thì lấy ô tới được kề bên. */
  path(x: number, z: number): { x: number; z: number }[] | null;
}

const SQRT2 = Math.SQRT2;
const DIRS: readonly [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function walkField(from: { x: number; z: number }, opts: WalkFieldOptions): WalkField {
  const { radius, cell, isFree } = opts;
  const n = Math.ceil(radius / cell);
  const w = 2 * n + 1;
  const dist = new Float64Array(w * w).fill(Infinity);
  const freeMemo = new Int8Array(w * w);                               // 0 chưa hỏi, 1 trống, -1 chắn
  const px = (i: number) => from.x + (i - n) * cell;
  const pz = (j: number) => from.z + (j - n) * cell;
  const free = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= w || j >= w) return false;
    const k = j * w + i;
    if (freeMemo[k] === 0) {
      const inside = Math.hypot((i - n) * cell, (j - n) * cell) <= radius + 1e-9;
      freeMemo[k] = inside && isFree(px(i), pz(j)) ? 1 : -1;
    }
    return freeMemo[k] === 1;
  };

  // Hàng đợi ưu tiên: đống nhị phân (khoảng cách, chỉ số ô).
  const heapD: number[] = [], heapK: number[] = [];
  const push = (d: number, k: number) => {
    let i = heapD.length;
    heapD.push(d); heapK.push(k);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapD[p] <= d) break;
      heapD[i] = heapD[p]; heapK[i] = heapK[p]; i = p;
    }
    heapD[i] = d; heapK[i] = k;
  };
  const pop = () => {
    const d0 = heapD[0], k0 = heapK[0];
    const d = heapD.pop()!, k = heapK.pop()!;
    const len = heapD.length;
    if (len > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= len) break;
        if (c + 1 < len && heapD[c + 1] < heapD[c]) c++;
        if (heapD[c] >= d) break;
        heapD[i] = heapD[c]; heapK[i] = heapK[c]; i = c;
      }
      heapD[i] = d; heapK[i] = k;
    }
    return [d0, k0] as const;
  };

  // Chỗ đứng luôn là ô gốc (kể cả khi isFree báo chắn do sai số), để loang được từ đó.
  const start = n * w + n;
  freeMemo[start] = 1;
  dist[start] = 0;
  push(0, start);
  while (heapD.length) {
    const [d, k] = pop();
    if (d > dist[k]) continue;
    const i = k % w, j = (k - i) / w;
    for (const [di, dj] of DIRS) {
      const a = i + di, b = j + dj;
      if (!free(a, b)) continue;
      if (di !== 0 && dj !== 0 && !(free(i + di, j) && free(i, j + dj))) continue;   // chéo cần hai ô kề trống
      const nd = d + (di !== 0 && dj !== 0 ? SQRT2 : 1) * cell;
      const nk = b * w + a;
      if (nd < dist[nk]) { dist[nk] = nd; push(nd, nk); }
    }
  }

  return {
    distance(x, z) {
      const i = Math.round((x - from.x) / cell) + n, j = Math.round((z - from.z) / cell) + n;
      if (i < 0 || j < 0 || i >= w || j >= w) return null;
      const d = dist[j * w + i];
      return Number.isFinite(d) ? d : null;
    },
    path(x, z) {
      const ci = Math.round((x - from.x) / cell) + n, cj = Math.round((z - from.z) / cell) + n;
      let k = -1, near = Infinity;
      for (let r = 0; r <= 2 && k < 0; r++) for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (i < 0 || j < 0 || i >= w || j >= w || !Number.isFinite(dist[j * w + i])) continue;
        const d = Math.hypot(px(i) - x, pz(j) - z);
        if (d < near) { near = d; k = j * w + i; }
      }
      if (k < 0) return null;
      const out: { x: number; z: number }[] = [];
      for (;;) {
        const i = k % w, j = (k - i) / w;
        out.push({ x: px(i), z: pz(j) });
        if (k === start) return out;
        let next = -1;
        for (const [di, dj] of DIRS) {
          const a = i + di, b = j + dj;
          if (!free(a, b) || (di !== 0 && dj !== 0 && !(free(a, j) && free(i, b)))) continue;
          const nk = b * w + a;
          if (dist[nk] < dist[k] && (next < 0 || dist[nk] + Math.hypot(di, dj) * cell < dist[next] + Math.hypot((next % w) - i, Math.floor(next / w) - j) * cell)) next = nk;
        }
        if (next < 0) return null;
        k = next;
      }
    },
    cells() {
      const out: { x: number; z: number; distance: number }[] = [];
      for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
        const d = dist[j * w + i];
        if (Number.isFinite(d)) out.push({ x: px(i), z: pz(j), distance: d });
      }
      return out;
    },
  };
}
