# Web制作 見積もりシミュレーション（TypeScript）

サイトの種類・ページ数・オプションなどを選ぶと、料金をその場で計算するステップ式の見積もりフォームです。TypeScript + Vite（フレームワークなし）で作っています。

**デモ:** https://zone-web.jp/demo/ts-estimate-simulator/

![PC表示](shots/card.png)

## このリポジトリについて

受託開発で担当した機能を、ダミーデータで再現したデモです。実際の納品物のコード・画面・社名は含みません。掲載の会社名・人名・商品・数値はすべて架空です。

## 主な機能

| 機能 | 内容 | 主なファイル |
|---|---|---|
| 料金の自動計算 | サイトの種類・ページ数・デザイン・オプション・納期・保守を選ぶたびに、内訳と合計（税込）・月額をその場で再計算 | `src/pricing.ts` |
| ステップ式入力フォーム | 制作内容 → オプション → お客様情報 → 確認 の4ステップ。上部に進捗表示、戻る・確認画面からの「修正する」に対応 | `src/main.ts` |
| バリデーション | 必須・形式（メール・電話・郵便番号）・文字数・種類ごとのページ上限をチェックし、欄の下にエラー表示。直した欄はその場でエラーが消える | `src/validation.ts` |
| 確認画面 | 入力内容と見積もり金額を一覧表示 | `src/main.ts` |
| 外部API連携 | 郵便番号から住所を自動入力（公開API [zipcloud](https://zipcloud.ibsnet.co.jp/doc/api)） | `src/postal.ts` |
| 型定義によるデータ管理 | 入力データ・料金表・内訳・エラー・APIレスポンス・送信データに型を定義 | `src/types.ts` |

送信はデモのため行いません（完了画面に受付番号を表示するだけで、入力内容はどこにも送信・保存されません）。
画面上部には常に「デモ（ダミーデータで再現・実際の納品物ではありません）／送信しても、入力内容はどこにも送られません」の帯を表示しています。

## 型定義の構成（`src/types.ts`）

- **入力データ**
  - `SiteType` / `DesignGrade` / `OptionId` / `Delivery` / `MaintenancePlan` … 選択肢の文字列リテラル型
  - `EstimateInput` … ステップ1〜2の見積もり内容
  - `CustomerInfo` … ステップ3のお客様情報
  - `Step` / `FormState` … 画面の状態
- **料金**
  - `PriceTable` … 料金表の形。実データ`PRICE_TABLE`は`as const satisfies PriceTable`で、表の書き漏れを型で検出
  - `PriceLine` / `PriceBreakdown` … 計算結果の内訳・小計・税・合計・月額
- **バリデーション**
  - `ValidationErrors<T>` … `Partial<Record<keyof T, string>>`。フィールド名の打ち間違いを型で防ぐ
- **外部API**
  - `ZipcloudAddress` / `ZipcloudResponse` … APIレスポンスの型。`isZipcloudResponse()`型ガードで実行時にも形を確認
  - `PostalLookupResult` … `{ ok: true; address; source } | { ok: false; reason }`の判別共用体。画面側はこの型だけを扱う（`source`は`'api' | 'mock'`）
- **送信データ**
  - `EstimateRequest` … 確認後に組み立てる送信データ（`siteType`が必ず決まっている型）

## 料金の計算方法（ダミー）

```
制作費 = 基本料金 + 追加ページ × 10,000円
       + (基本料金 + 追加ページ) × (デザイン倍率 − 1)
       + オプション合計
お急ぎ = 上記 × 30%
合計   = 小計 + 消費税10%（端数切り捨て）
保守   = 月額（税込）を別に表示
```

小数の誤差を避けるため、率は整数のパーセントにしてから掛けています（`applyRate()`）。

## 技術スタック

TypeScript / Vite / Vitest / Playwright（画面イメージの撮影のみ）。外部APIは郵便番号検索のzipcloud。

## 動かし方（ローカル）

```bash
npm install
npm run dev        # 開発サーバー
npm run build      # 型チェック＋本番ビルド（dist/）
npm run preview    # ビルド結果の確認
npm run shots      # 画面イメージの撮影（ビルド後に実行・Playwright）
```

## テスト

```bash
npm test           # 単体テスト（Vitest：料金計算・バリデーション・APIレスポンス変換・モック切替）
npm run typecheck  # tsc --noEmit
```

## 公開（静的ファイル）

- `vite.config.ts`の`base`は、サブパス（`/demo/ts-estimate-simulator/`）で公開する前提です。ルートや別のパスに置く場合は、この`base`を置き先に合わせて変えてからビルドしてください（ルートなら`'/'`）。
- `npm run build`の出力`dist/`を置けば動きます（サーバー側の処理は不要）。

### 郵便番号APIについて

- 公開APIのzipcloudをブラウザから直接呼びます（CORS対応・APIキー不要）。
- APIに届かない（CORSで拒否・通信エラー・HTTPエラー）ときは、自動でデモ用のモックに切り替え、画面に「モックで検索」と表示します。モックに登録しているのは`100-0001`のみです。
- 常にモックで確認したい場合は次のように起動します。

```bash
VITE_POSTAL_MOCK=true npm run dev
```

## ディレクトリ構成

```
src/       pricing.ts（料金計算）・validation.ts・postal.ts（郵便番号API）・types.ts・main.ts・style.css
tests/     単体テスト
scripts/   画面イメージの撮影
shots/     スクリーンショット
```

## 画面イメージ（`shots/`）

PC（1440px）とスマホ（390px）で撮影。右下に「デモ画面（再現）」と入れています。

| ファイル | 内容 |
|---|---|
| `*-01-step1.png` | ステップ1（初期表示） |
| `*-02-step1-error.png` | 未選択のまま「次へ」を押したときのエラー表示 |
| `*-03-step1-price.png` | 選択に応じて金額が表示された状態 |
| `*-04-step2.png` | ステップ2（オプション選択前） |
| `*-05-step2-price-changed.png` | オプション・お急ぎ・保守を選んで金額が変わった状態 |
| `*-06-step3-error.png` | お客様情報の入力エラー（空欄・形式違い） |
| `*-07-step3-filled.png` | 郵便番号から住所を自動入力した状態 |
| `*-08-confirm.png` | 確認画面 |
| `*-09-complete.png` | 完了画面 |

`*`は`pc` / `sp`。
