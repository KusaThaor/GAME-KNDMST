import { describe, expect, it } from 'vitest';
import { walkField } from '../../src/systems/walkField';

const open = () => true;

describe('walkField', () => {
  it('tại chỗ đứng là 0, đi thẳng thì khoảng cách theo mét', () => {
    const f = walkField({ x: 0, z: 0 }, { radius: 5, cell: 0.2, isFree: open });
    expect(f.distance(0, 0)).toBeCloseTo(0, 5);
    expect(f.distance(3, 0)!).toBeCloseTo(3, 1);
    expect(f.distance(0, -2)!).toBeCloseTo(2, 1);
  });

  it('đi chéo ngắn hơn đi hai cạnh', () => {
    const f = walkField({ x: 0, z: 0 }, { radius: 5, cell: 0.2, isFree: open });
    const d = f.distance(2, 2)!;
    expect(d).toBeGreaterThan(2.7);
    expect(d).toBeLessThan(3.1);
  });

  it('ngoài bán kính thì null', () => {
    const f = walkField({ x: 0, z: 0 }, { radius: 3, cell: 0.2, isFree: open });
    expect(f.distance(4, 0)).toBeNull();
    expect(f.distance(2.5, 0)).not.toBeNull();
  });

  it('tường chắn: đi vòng thì dài hơn, chặn kín thì null', () => {
    const wall = (x: number, z: number) => !(Math.abs(x - 2) < 0.15 && z > -2 && z < 2);
    const f = walkField({ x: 0, z: 0 }, { radius: 8, cell: 0.2, isFree: wall });
    expect(f.distance(4, 0)!).toBeGreaterThan(5.5);                      // phải vòng qua đầu tường (z = ±2)
    const sealed = (x: number, z: number) => !(Math.abs(x - 2) < 0.15);
    const g = walkField({ x: 0, z: 0 }, { radius: 8, cell: 0.2, isFree: sealed });
    expect(g.distance(4, 0)).toBeNull();
  });

  it('ô kín (bị tường vây quanh) không tới được, ô chính nó bị chặn cũng null', () => {
    const box = (x: number, z: number) => {
      const inside = Math.abs(x - 3) < 0.5 && Math.abs(z) < 0.5;
      const ring = inside && !(Math.abs(x - 3) < 0.25 && Math.abs(z) < 0.25);
      return !ring;
    };
    const f = walkField({ x: 0, z: 0 }, { radius: 8, cell: 0.2, isFree: box });
    expect(f.distance(3, 0)).toBeNull();
    expect(f.distance(3.4, 0)).toBeNull();
    expect(f.distance(-3, 0)).not.toBeNull();
  });

  it('không cắt góc qua hai ô chéo chặn nhau', () => {
    const diag = (x: number, z: number) => !((Math.abs(x - 0.2) < 0.1 && Math.abs(z) < 0.1) || (Math.abs(x) < 0.1 && Math.abs(z - 0.2) < 0.1));
    const f = walkField({ x: 0, z: 0 }, { radius: 3, cell: 0.2, isFree: diag });
    // (0.2,0.2) chỉ kề chéo với gốc; hai ô kề đều bị chặn → phải vòng
    expect(f.distance(0.2, 0.2)!).toBeGreaterThan(0.5);
  });

  it('cells() liệt kê đúng các ô tới được, kèm khoảng cách', () => {
    const f = walkField({ x: 0, z: 0 }, { radius: 1, cell: 0.2, isFree: open });
    const cs = f.cells();
    expect(cs.length).toBeGreaterThan(50);
    expect(cs.every((c) => Math.hypot(c.x, c.z) <= 1.0001)).toBe(true);
    expect(cs.every((c) => f.distance(c.x, c.z) === c.distance)).toBe(true);
  });

  it('đủ nhanh: bán kính 8 m, ô 0,2 m', () => {
    const t = performance.now();
    walkField({ x: 0, z: 0 }, { radius: 8, cell: 0.2, isFree: open });
    expect(performance.now() - t).toBeLessThan(30);
  });
});
