// 画面イメージを撮る： npm run build && npm run shots
// PC（1440px）とスマホ（390px）で各ステップを撮り、隅に「デモ画面（再現）」を入れて shots/ に保存する。
import { preview } from 'vite';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const outDir = fileURLToPath(new URL('../shots/', import.meta.url));
await mkdir(outDir, { recursive: true });

// 空いているポートを自動で使う（他のプロセスと衝突しないように）
const server = await preview({ preview: { port: 4391, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];

const LABEL_CSS = `
  #demo-label { position: absolute; right: 12px; z-index: 9999;
    font: 700 12px/1 'Hiragino Sans', sans-serif; color: #fff; background: rgba(19,35,58,.78);
    padding: 6px 10px; border-radius: 4px; letter-spacing: .04em; pointer-events: none; }`;

async function addLabel(page, fixed = false) {
  await page.evaluate(([css, fixed]) => {
    (document.activeElement)?.blur?.();
    window.scrollTo(0, 0);
    let d = document.getElementById('demo-label');
    if (!d) {
      const st = document.createElement('style');
      st.textContent = css;
      document.head.appendChild(st);
      d = document.createElement('div');
      d.id = 'demo-label';
      d.textContent = 'デモ画面（再現）';
      document.body.appendChild(d);
    }
    // fullPage撮影はページ全体の右下、画面サイズの撮影は画面の右下に置く
    d.style.position = fixed ? 'fixed' : 'absolute';
    d.style.top = '0px';
    const h = fixed ? window.innerHeight : Math.max(document.documentElement.scrollHeight, window.innerHeight);
    d.style.top = `${h - d.offsetHeight - 12}px`;
  }, [LABEL_CSS, fixed]);
}

const browser = await chromium.launch();
const devices = [
  { key: 'pc', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  { key: 'sp', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];

const saved = [];
for (const d of devices) {
  const { key, ...ctxOpts } = d;
  const ctx = await browser.newContext({ ...ctxOpts, locale: 'ja-JP' });
  const page = await ctx.newPage();
  const shot = async (name, fullPage = true) => {
    await addLabel(page);
    await page.waitForTimeout(350); // 進捗バーのアニメーション待ち
    const file = `${outDir}${key}-${name}.png`;
    await page.screenshot({ path: file, fullPage });
    saved.push(`${key}-${name}.png`);
  };
  const next = () => page.click('.btn-next');

  await page.goto(url);
  await shot('01-step1');

  // バリデーションエラー（未選択のまま次へ）
  await next();
  await shot('02-step1-error');

  // 選択に応じて金額が変わる
  await page.click('label.card:has-text("コーポレートサイト")');
  await page.fill('#pages', '8');
  await page.click('label.card:has-text("スタンダード")');
  await page.locator('#pages').blur();
  await shot('03-step1-price');

  await next();
  await shot('04-step2');
  for (const t of ['お問い合わせフォーム', 'ブログ機能', 'SEO初期設定']) await page.click(`label.check:has-text("${t}")`);
  await page.click('label.card:has-text("お急ぎ")');
  await page.click('label.card:has-text("ライト")');
  await shot('05-step2-price-changed');

  await next();
  // 入力エラー（空欄と形式違い）
  await page.fill('#email', 'taro@example');
  await page.fill('#phone', '090-0000');
  await next();
  await shot('06-step3-error');

  // 正しく入力（郵便番号から住所を自動入力）
  await page.fill('#company', 'サンプル株式会社');
  await page.fill('#name', '見積 太郎');
  await page.fill('#email', 'taro@example.com');
  await page.fill('#phone', '090-0000-0000');
  await page.fill('#zipcode', '100-0001');
  await page.waitForSelector('.postal-status.ok, .postal-status.error', { timeout: 10000 });
  const addr = await page.inputValue('#address');
  await page.fill('#address', `${addr}1-1 サンプルビル3F`);
  await page.fill('#note', '公開は3か月後を希望します。（デモ入力）');
  await page.locator('#note').blur();
  await shot('07-step3-filled');

  await next();
  await shot('08-confirm');

  await next();
  await shot('09-complete');

  await ctx.close();
}

// カード用の代表画像（PC表示・1600×1000・画面サイズで撮影）
{
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1, locale: 'ja-JP' });
  const page = await ctx.newPage();
  await page.goto(url);
  await page.click('label.card:has-text("コーポレートサイト")');
  await page.fill('#pages', '8');
  await page.click('label.card:has-text("スタンダード")');
  await page.click('.btn-next');
  for (const t of ['お問い合わせフォーム', 'ブログ機能', 'SEO初期設定']) await page.click(`label.check:has-text("${t}")`);
  await page.click('label.card:has-text("お急ぎ")');
  await page.click('label.card:has-text("ライト")');
  await addLabel(page, true);
  await page.waitForTimeout(350);
  const file = fileURLToPath(new URL('../card.png', import.meta.url));
  await page.screenshot({ path: file });
  saved.push('../card.png');
  await ctx.close();
}

await browser.close();
await new Promise((r) => server.httpServer.close(r));
console.log(`url: ${url}\nsaved ${saved.length} files:\n${saved.join('\n')}`);
