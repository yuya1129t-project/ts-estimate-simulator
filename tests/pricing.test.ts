import { describe, expect, it } from 'vitest';
import { calculatePrice, extraPages } from '../src/pricing';
import type { EstimateInput } from '../src/types';

const base: EstimateInput = {
  siteType: 'corporate',
  pages: 5,
  design: 'simple',
  options: [],
  delivery: 'normal',
  maintenance: 'none',
};

describe('calculatePrice', () => {
  it('サイト未選択なら0円', () => {
    const p = calculatePrice({ ...base, siteType: null });
    expect(p.lines).toEqual([]);
    expect(p.total).toBe(0);
  });

  it('基本料金のみ（含まれるページ数以内）', () => {
    const p = calculatePrice(base);
    expect(p.subtotal).toBe(100000);
    expect(p.tax).toBe(10000);
    expect(p.total).toBe(110000);
  });

  it('追加ページは1ページ10,000円', () => {
    expect(extraPages({ ...base, pages: 8 })).toBe(3);
    expect(calculatePrice({ ...base, pages: 8 }).subtotal).toBe(130000);
  });

  it('デザイン倍率は基本料金＋追加ページに掛かる', () => {
    // (100,000 + 30,000) × 0.2 = 26,000
    expect(calculatePrice({ ...base, pages: 8, design: 'standard' }).subtotal).toBe(156000);
  });

  it('オプションは重複しても1回だけ数える', () => {
    const p = calculatePrice({ ...base, options: ['form', 'seo', 'form'] });
    expect(p.subtotal).toBe(100000 + 20000 + 10000);
  });

  it('お急ぎは小計に30%加算', () => {
    const p = calculatePrice({ ...base, options: ['form'], delivery: 'rush' });
    expect(p.subtotal).toBe(Math.floor(120000 * 1.3));
  });

  it('保守の月額は税込で別計上', () => {
    const p = calculatePrice({ ...base, maintenance: 'standard' });
    expect(p.monthly).toBe(5500);
    expect(p.total).toBe(110000);
  });

  it('組み合わせ（EC・12ページ・こだわり・ブログ・多言語・お急ぎ）', () => {
    const p = calculatePrice({
      siteType: 'ec', pages: 12, design: 'premium', options: ['blog', 'multilingual'], delivery: 'rush', maintenance: 'light',
    });
    // 200,000 + 20,000 + 110,000(×0.5) + 30,000 + 50,000 = 410,000 → ×1.3 = 533,000
    expect(p.subtotal).toBe(533000);
    expect(p.tax).toBe(53300);
    expect(p.total).toBe(586300);
    expect(p.monthly).toBe(3300);
  });
});
