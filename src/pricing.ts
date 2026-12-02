import type { EstimateInput, PriceBreakdown, PriceLine, PriceTable } from './types';

/** ダミーの料金表（実在の料金ではありません） */
export const PRICE_TABLE = {
  siteTypes: {
    corporate: { label: 'コーポレートサイト', base: 100000, includedPages: 5, maxPages: 30 },
    landing: { label: 'ランディングページ', base: 50000, includedPages: 1, maxPages: 3 },
    ec: { label: 'ECサイト', base: 200000, includedPages: 10, maxPages: 50 },
  },
  extraPage: 10000,
  design: {
    simple: { label: 'シンプル', rate: 1.0 },
    standard: { label: 'スタンダード', rate: 1.2 },
    premium: { label: 'こだわり', rate: 1.5 },
  },
  options: {
    form: { label: 'お問い合わせフォーム', price: 20000 },
    blog: { label: 'ブログ機能', price: 30000 },
    multilingual: { label: '多言語対応（英語）', price: 50000 },
    seo: { label: 'SEO初期設定', price: 10000 },
    reservation: { label: '予約機能', price: 40000 },
  },
  delivery: {
    normal: { label: '通常（約1か月）', rate: 0 },
    rush: { label: 'お急ぎ（約2週間）', rate: 0.3 },
  },
  maintenance: {
    none: { label: 'なし', monthly: 0 },
    light: { label: 'ライト', monthly: 3000 },
    standard: { label: 'スタンダード', monthly: 5000 },
  },
  taxRate: 0.1,
} as const satisfies PriceTable;

/** 追加ページ数（含まれるページ数を超えた分） */
export function extraPages(input: EstimateInput, table: PriceTable = PRICE_TABLE): number {
  if (input.siteType === null) return 0;
  const spec = table.siteTypes[input.siteType];
  return Math.max(0, input.pages - spec.includedPages);
}

/** 小数の誤差を避けるため、率を整数のパーセントにしてから掛けて切り捨てる */
export function applyRate(amount: number, rate: number): number {
  const percent = Math.round(rate * 100);
  return Math.floor((amount * percent) / 100);
}

/**
 * 選択内容から料金を計算する（純粋関数）。
 * 制作費 = (基本料金 + 追加ページ) × デザイン倍率 + オプション、お急ぎは小計に加算率を掛ける。
 * 端数は各行で切り捨て。
 */
export function calculatePrice(input: EstimateInput, table: PriceTable = PRICE_TABLE): PriceBreakdown {
  const lines: PriceLine[] = [];

  if (input.siteType !== null) {
    const spec = table.siteTypes[input.siteType];
    lines.push({ label: `${spec.label}（${spec.includedPages}ページ込み）`, amount: spec.base });

    const extra = extraPages(input, table);
    if (extra > 0) {
      lines.push({ label: `追加ページ ×${extra}`, amount: extra * table.extraPage });
    }

    const design = table.design[input.design];
    const baseAndPages = spec.base + extra * table.extraPage;
    const designAdd = applyRate(baseAndPages, design.rate - 1);
    if (designAdd > 0) {
      lines.push({ label: `デザイン：${design.label}（×${design.rate}）`, amount: designAdd });
    }
  }

  // 重複を除いて表の順に並べる
  const optionIds = (Object.keys(table.options) as (keyof PriceTable['options'])[]).filter((id) =>
    input.options.includes(id),
  );
  for (const id of optionIds) {
    const opt = table.options[id];
    lines.push({ label: opt.label, amount: opt.price });
  }

  const beforeRush = lines.reduce((sum, l) => sum + l.amount, 0);
  const rush = table.delivery[input.delivery];
  if (rush.rate > 0 && beforeRush > 0) {
    lines.push({ label: `${rush.label}（+${Math.round(rush.rate * 100)}%）`, amount: applyRate(beforeRush, rush.rate) });
  }

  const subtotal = lines.reduce((sum, l) => sum + l.amount, 0);
  const tax = applyRate(subtotal, table.taxRate);
  const monthlyBase = table.maintenance[input.maintenance].monthly;
  const monthly = monthlyBase + applyRate(monthlyBase, table.taxRate);

  return { lines, subtotal, tax, total: subtotal + tax, monthly };
}

export function formatYen(n: number): string {
  return `${n.toLocaleString('ja-JP')}円`;
}
