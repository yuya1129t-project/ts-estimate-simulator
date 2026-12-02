import { describe, expect, it } from 'vitest';
import { hasErrors, normalizeZipcode, validateCustomer, validateStep1, validateStep2 } from '../src/validation';
import type { CustomerInfo, EstimateInput } from '../src/types';

const est: EstimateInput = { siteType: 'landing', pages: 1, design: 'simple', options: [], delivery: 'normal', maintenance: 'none' };
const ok: CustomerInfo = {
  company: '', name: '見積 太郎', email: 'taro@example.com', phone: '090-0000-0000', zipcode: '100-0001', address: '東京都千代田区千代田1-1', note: '',
};

describe('validateStep1', () => {
  it('正しい入力ならエラーなし', () => {
    expect(hasErrors(validateStep1(est))).toBe(false);
  });
  it('サイト未選択はエラー', () => {
    expect(validateStep1({ ...est, siteType: null }).siteType).toBeDefined();
  });
  it('ページ数0や小数はエラー', () => {
    expect(validateStep1({ ...est, pages: 0 }).pages).toBeDefined();
    expect(validateStep1({ ...est, pages: 1.5 }).pages).toBeDefined();
  });
  it('種類ごとの上限を超えるとエラー', () => {
    expect(validateStep1({ ...est, pages: 4 }).pages).toBe('ランディングページは3ページまでです');
    expect(validateStep1({ ...est, siteType: 'corporate', pages: 30 }).pages).toBeUndefined();
  });
});

describe('validateStep2', () => {
  it('表にないオプションは弾く', () => {
    const bad = { ...est, options: ['unknown'] } as unknown as EstimateInput;
    expect(validateStep2(bad).options).toBeDefined();
    expect(hasErrors(validateStep2({ ...est, options: ['form', 'seo'] }))).toBe(false);
  });
});

describe('validateCustomer', () => {
  it('正しい入力ならエラーなし', () => {
    expect(validateCustomer(ok)).toEqual({});
  });
  it('必須欄が空ならそれぞれエラー', () => {
    const e = validateCustomer({ ...ok, name: ' ', email: '', phone: '', zipcode: '', address: '' });
    expect(Object.keys(e).sort()).toEqual(['address', 'email', 'name', 'phone', 'zipcode']);
  });
  it('メール形式', () => {
    expect(validateCustomer({ ...ok, email: 'taro@example' }).email).toBe('メールアドレスの形式が正しくありません');
  });
  it('電話番号は全角・ハイフンを許容し、桁数を見る', () => {
    expect(validateCustomer({ ...ok, phone: '０９０－００００－００００' }).phone).toBeUndefined();
    expect(validateCustomer({ ...ok, phone: '090-0000-00' }).phone).toBeDefined();
    expect(validateCustomer({ ...ok, phone: '1234567890' }).phone).toBeDefined();
  });
  it('郵便番号は7桁', () => {
    expect(validateCustomer({ ...ok, zipcode: '１００－０００１' }).zipcode).toBeUndefined();
    expect(validateCustomer({ ...ok, zipcode: '100-001' }).zipcode).toBe('郵便番号は7桁の数字で入力してください');
  });
  it('文字数の上限', () => {
    expect(validateCustomer({ ...ok, note: 'あ'.repeat(501) }).note).toBeDefined();
    expect(validateCustomer({ ...ok, company: 'あ'.repeat(51) }).company).toBeDefined();
  });
});

describe('normalizeZipcode', () => {
  it('ハイフンと全角を取り除く', () => {
    expect(normalizeZipcode('１００-０００１')).toBe('1000001');
  });
});
