import { normalizeZipcode } from './validation';
import type { PostalLookupResult, PostalSource, ZipcloudAddress, ZipcloudResponse } from './types';

/** 公開API：zipcloud（郵便番号検索API） https://zipcloud.ibsnet.co.jp/doc/api */
export const ZIPCLOUD_ENDPOINT = 'https://zipcloud.ibsnet.co.jp/api/search';

/** 受け取ったJSONがzipcloudの形かを確かめる（型ガード） */
export function isZipcloudResponse(value: unknown): value is ZipcloudResponse {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  if (typeof v.status !== 'number') return false;
  if (!(v.message === null || typeof v.message === 'string')) return false;
  if (v.results === null) return true;
  return Array.isArray(v.results) && v.results.every(isZipcloudAddress);
}

function isZipcloudAddress(value: unknown): value is ZipcloudAddress {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return ['address1', 'address2', 'address3', 'zipcode'].every((k) => typeof v[k] === 'string');
}

/** APIレスポンスを画面で使う結果に変換する（純粋関数） */
export function toLookupResult(res: ZipcloudResponse, source: PostalSource = 'api'): PostalLookupResult {
  if (res.status === 400) return { ok: false, reason: 'invalid' };
  if (res.status !== 200) return { ok: false, reason: 'network' };
  const first = res.results?.[0];
  if (!first) return { ok: false, reason: 'not_found' };
  return { ok: true, address: `${first.address1}${first.address2}${first.address3}`, source };
}

/**
 * モック（VITE_POSTAL_MOCK=true のとき、または公開APIに届かないとき＝CORS・通信エラーに使用）。
 * 登録は 100-0001 のみ。
 */
const MOCK_DATA: Record<string, ZipcloudAddress> = {
  '1000001': {
    address1: '東京都', address2: '千代田区', address3: '千代田',
    kana1: 'ﾄｳｷｮｳﾄ', kana2: 'ﾁﾖﾀﾞｸ', kana3: 'ﾁﾖﾀﾞ', prefcode: '13', zipcode: '1000001',
  },
};

export async function fetchMock(zip: string): Promise<ZipcloudResponse> {
  await new Promise((r) => setTimeout(r, 300));
  const hit = MOCK_DATA[zip];
  return { message: null, results: hit ? [hit] : null, status: 200 };
}

export type Fetcher = (zip: string) => Promise<unknown>;

const zipcloudFetcher: Fetcher = async (zip) => {
  const res = await fetch(`${ZIPCLOUD_ENDPOINT}?zipcode=${encodeURIComponent(zip)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
};

export const useMock = import.meta.env.VITE_POSTAL_MOCK === 'true';

async function fetchAndConvert(fetcher: Fetcher, zip: string, source: PostalSource): Promise<PostalLookupResult> {
  const json = await fetcher(zip);
  if (!isZipcloudResponse(json)) return { ok: false, reason: 'network' };
  return toLookupResult(json, source);
}

/**
 * 郵便番号から住所を引く。
 * 公開APIに届かない（CORSで拒否・通信エラー・HTTPエラー）ときは、fallback（既定はモック）に自動で切り替える。
 */
export async function lookupAddress(
  input: string,
  fetcher: Fetcher = useMock ? fetchMock : zipcloudFetcher,
  fallback: Fetcher | null = useMock ? null : fetchMock,
): Promise<PostalLookupResult> {
  const zip = normalizeZipcode(input);
  if (!/^\d{7}$/.test(zip)) return { ok: false, reason: 'invalid' };
  const primary: PostalSource = fetcher === fetchMock ? 'mock' : 'api';
  try {
    return await fetchAndConvert(fetcher, zip, primary);
  } catch {
    if (!fallback) return { ok: false, reason: 'network' };
    try {
      return await fetchAndConvert(fallback, zip, 'mock');
    } catch {
      return { ok: false, reason: 'network' };
    }
  }
}
