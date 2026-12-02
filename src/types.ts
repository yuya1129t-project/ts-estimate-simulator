/**
 * 型定義：入力データ・料金・バリデーション・外部APIレスポンス
 * （料金はすべてダミー。実際の納品物の料金体系とは無関係）
 */

// ---------- 入力データ ----------

/** サイトの種類 */
export type SiteType = 'corporate' | 'landing' | 'ec';

/** デザインの作り込み */
export type DesignGrade = 'simple' | 'standard' | 'premium';

/** 追加オプション */
export type OptionId = 'form' | 'blog' | 'multilingual' | 'seo' | 'reservation';

/** 納期 */
export type Delivery = 'normal' | 'rush';

/** 公開後の保守（月額） */
export type MaintenancePlan = 'none' | 'light' | 'standard';

/** ステップ1〜2：見積もり内容 */
export interface EstimateInput {
  siteType: SiteType | null;
  pages: number;
  design: DesignGrade;
  options: OptionId[];
  delivery: Delivery;
  maintenance: MaintenancePlan;
}

/** ステップ3：お客様情報 */
export interface CustomerInfo {
  company: string;
  name: string;
  email: string;
  phone: string;
  zipcode: string;
  address: string;
  note: string;
}

/** 1=制作内容 2=オプション 3=お客様情報 4=確認 5=完了 */
export type Step = 1 | 2 | 3 | 4 | 5;

export interface FormState {
  step: Step;
  estimate: EstimateInput;
  customer: CustomerInfo;
}

// ---------- 料金 ----------

export interface SiteTypeSpec {
  label: string;
  base: number;
  includedPages: number;
  maxPages: number;
}

export interface PriceTable {
  siteTypes: Record<SiteType, SiteTypeSpec>;
  extraPage: number;
  design: Record<DesignGrade, { label: string; rate: number }>;
  options: Record<OptionId, { label: string; price: number }>;
  delivery: Record<Delivery, { label: string; rate: number }>;
  maintenance: Record<MaintenancePlan, { label: string; monthly: number }>;
  taxRate: number;
}

export interface PriceLine {
  label: string;
  amount: number;
}

export interface PriceBreakdown {
  lines: PriceLine[];
  subtotal: number;
  tax: number;
  total: number;
  /** 月額（税込） */
  monthly: number;
}

// ---------- バリデーション ----------

/** フィールド名 → エラーメッセージ */
export type ValidationErrors<T> = Partial<Record<keyof T, string>>;

// ---------- 外部API（郵便番号検索 zipcloud） ----------

/** zipcloud APIの1件分 */
export interface ZipcloudAddress {
  address1: string;
  address2: string;
  address3: string;
  kana1: string;
  kana2: string;
  kana3: string;
  prefcode: string;
  zipcode: string;
}

/** zipcloud APIのレスポンス全体 */
export interface ZipcloudResponse {
  message: string | null;
  results: ZipcloudAddress[] | null;
  status: number;
}

/** 住所の取得元（公開API／モック） */
export type PostalSource = 'api' | 'mock';

/** 住所検索の結果（呼び出し側はこの型だけを扱う） */
export type PostalLookupResult =
  | { ok: true; address: string; source: PostalSource }
  | { ok: false; reason: 'invalid' | 'not_found' | 'network' };

// ---------- 送信データ ----------

export interface EstimateRequest {
  estimate: EstimateInput & { siteType: SiteType };
  customer: CustomerInfo;
  price: PriceBreakdown;
}
