import { PRICE_TABLE } from './pricing';
import type { CustomerInfo, EstimateInput, PriceTable, ValidationErrors } from './types';

/** ステップ1：制作内容 */
export function validateStep1(input: EstimateInput, table: PriceTable = PRICE_TABLE): ValidationErrors<EstimateInput> {
  const errors: ValidationErrors<EstimateInput> = {};
  if (input.siteType === null) {
    errors.siteType = 'サイトの種類を選択してください';
  }
  if (!Number.isInteger(input.pages) || input.pages < 1) {
    errors.pages = 'ページ数は1以上の整数で入力してください';
  } else if (input.siteType !== null) {
    const max = table.siteTypes[input.siteType].maxPages;
    if (input.pages > max) {
      errors.pages = `${table.siteTypes[input.siteType].label}は${max}ページまでです`;
    }
  }
  return errors;
}

/** ステップ2：オプション・納期（選択式のため、表にない値だけを弾く） */
export function validateStep2(input: EstimateInput, table: PriceTable = PRICE_TABLE): ValidationErrors<EstimateInput> {
  const errors: ValidationErrors<EstimateInput> = {};
  if (input.options.some((id) => !(id in table.options))) {
    errors.options = '選択できないオプションが含まれています';
  }
  if (!(input.delivery in table.delivery)) {
    errors.delivery = '納期を選択してください';
  }
  if (!(input.maintenance in table.maintenance)) {
    errors.maintenance = '保守プランを選択してください';
  }
  return errors;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** 全角数字・ハイフン類を半角にそろえる */
export function normalizeDigits(value: string): string {
  return value
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[－ー―‐−]/g, '-');
}

/** 郵便番号を7桁の数字に（ハイフン・全角を許容） */
export function normalizeZipcode(value: string): string {
  return normalizeDigits(value).replace(/-/g, '').trim();
}

/** ステップ3：お客様情報 */
export function validateCustomer(c: CustomerInfo): ValidationErrors<CustomerInfo> {
  const errors: ValidationErrors<CustomerInfo> = {};

  if (c.company.length > 50) errors.company = '会社名は50文字以内で入力してください';

  if (c.name.trim() === '') errors.name = 'お名前を入力してください';
  else if (c.name.length > 30) errors.name = 'お名前は30文字以内で入力してください';

  if (c.email.trim() === '') errors.email = 'メールアドレスを入力してください';
  else if (!EMAIL_RE.test(c.email.trim())) errors.email = 'メールアドレスの形式が正しくありません';

  const phoneDigits = normalizeDigits(c.phone).replace(/-/g, '');
  if (c.phone.trim() === '') errors.phone = '電話番号を入力してください';
  else if (!/^0\d{9,10}$/.test(phoneDigits)) errors.phone = '電話番号は0から始まる10〜11桁で入力してください';

  const zip = normalizeZipcode(c.zipcode);
  if (zip === '') errors.zipcode = '郵便番号を入力してください';
  else if (!/^\d{7}$/.test(zip)) errors.zipcode = '郵便番号は7桁の数字で入力してください';

  if (c.address.trim() === '') errors.address = '住所を入力してください';

  if (c.note.length > 500) errors.note = 'ご要望は500文字以内で入力してください';

  return errors;
}

export function hasErrors<T>(errors: ValidationErrors<T>): boolean {
  return Object.keys(errors).length > 0;
}
