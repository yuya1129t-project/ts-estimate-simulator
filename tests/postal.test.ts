import { describe, expect, it } from 'vitest';
import { fetchMock, isZipcloudResponse, lookupAddress, toLookupResult } from '../src/postal';

const hit = {
  message: null,
  results: [{ address1: '東京都', address2: '千代田区', address3: '千代田', kana1: '', kana2: '', kana3: '', prefcode: '13', zipcode: '1000001' }],
  status: 200,
};

describe('postal（APIレスポンスの型と変換）', () => {
  it('型ガード', () => {
    expect(isZipcloudResponse(hit)).toBe(true);
    expect(isZipcloudResponse({ message: null, results: null, status: 200 })).toBe(true);
    expect(isZipcloudResponse({ results: [] })).toBe(false);
    expect(isZipcloudResponse({ message: null, results: [{ address1: 1 }], status: 200 })).toBe(false);
  });

  it('住所を連結して返す', () => {
    expect(toLookupResult(hit)).toEqual({ ok: true, address: '東京都千代田区千代田', source: 'api' });
  });

  it('該当なし・パラメータ不正', () => {
    expect(toLookupResult({ message: null, results: null, status: 200 })).toEqual({ ok: false, reason: 'not_found' });
    expect(toLookupResult({ message: '不正', results: null, status: 400 })).toEqual({ ok: false, reason: 'invalid' });
  });

  it('lookupAddress：7桁でなければAPIを呼ばない', async () => {
    let called = false;
    const r = await lookupAddress('100-00', async () => { called = true; return hit; });
    expect(r).toEqual({ ok: false, reason: 'invalid' });
    expect(called).toBe(false);
  });

  it('lookupAddress：正規化した郵便番号で呼ぶ', async () => {
    let got = '';
    const r = await lookupAddress('１００-０００１', async (zip) => { got = zip; return hit; });
    expect(got).toBe('1000001');
    expect(r.ok).toBe(true);
  });

  it('lookupAddress：通信失敗（fallbackなし）・想定外の形はnetwork', async () => {
    expect(await lookupAddress('1000001', async () => { throw new Error('offline'); }, null)).toEqual({ ok: false, reason: 'network' });
    expect(await lookupAddress('1000001', async () => ({ foo: 1 }), null)).toEqual({ ok: false, reason: 'network' });
  });

  it('lookupAddress：公開APIに届かない（CORS等）ときはモックに自動で切り替える', async () => {
    const cors = async () => { throw new TypeError('Failed to fetch'); };
    expect(await lookupAddress('100-0001', cors, fetchMock)).toEqual({ ok: true, address: '東京都千代田区千代田', source: 'mock' });
    expect(await lookupAddress('999-9999', cors, fetchMock)).toEqual({ ok: false, reason: 'not_found' });
  });

  it('lookupAddress：APIが応答すればモックは使わない', async () => {
    let fallbackCalled = false;
    const r = await lookupAddress('1000001', async () => hit, async () => { fallbackCalled = true; return hit; });
    expect(r).toEqual({ ok: true, address: '東京都千代田区千代田', source: 'api' });
    expect(fallbackCalled).toBe(false);
  });
});
