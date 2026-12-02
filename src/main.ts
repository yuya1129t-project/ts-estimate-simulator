import './style.css';
import { PRICE_TABLE, calculatePrice, formatYen } from './pricing';
import { hasErrors, validateCustomer, validateStep1, validateStep2 } from './validation';
import { lookupAddress } from './postal';
import type {
  CustomerInfo,
  DesignGrade,
  Delivery,
  EstimateInput,
  EstimateRequest,
  FormState,
  MaintenancePlan,
  OptionId,
  SiteType,
  Step,
  ValidationErrors,
} from './types';

const STEP_LABELS = ['制作内容', 'オプション', 'お客様情報', '確認'] as const;

const state: FormState = {
  step: 1,
  estimate: {
    siteType: null,
    pages: 1,
    design: 'simple',
    options: [],
    delivery: 'normal',
    maintenance: 'none',
  },
  customer: { company: '', name: '', email: '', phone: '', zipcode: '', address: '', note: '' },
};

let errors: Partial<Record<keyof EstimateInput | keyof CustomerInfo, string>> = {};
let postalStatus: { kind: 'idle' | 'loading' | 'ok' | 'error'; message: string } = { kind: 'idle', message: '' };
let receiptNo = '';

const app = document.querySelector<HTMLDivElement>('#app')!;

// ---------- ユーティリティ ----------

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function keys<T extends object>(o: T): (keyof T)[] {
  return Object.keys(o) as (keyof T)[];
}

function errorHtml(field: string): string {
  const msg = errors[field as keyof typeof errors];
  return `<p class="error" data-error-for="${field}" ${msg ? '' : 'hidden'}>${msg ? esc(msg) : ''}</p>`;
}

function invalidClass(field: string): string {
  return errors[field as keyof typeof errors] ? ' is-invalid' : '';
}

// ---------- 描画 ----------

function renderProgress(): string {
  const current = Math.min(state.step, 4);
  const items = STEP_LABELS.map((label, i) => {
    const n = i + 1;
    const cls = n < current || state.step === 5 ? 'done' : n === current ? 'current' : '';
    return `<li class="${cls}"><span class="num">${n < current || state.step === 5 ? '✓' : n}</span><span class="label">${label}</span></li>`;
  }).join('');
  const pct = state.step === 5 ? 100 : ((current - 1) / (STEP_LABELS.length - 1)) * 100;
  return `
    <div class="progress" aria-label="進捗">
      <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
      <ol>${items}</ol>
    </div>`;
}

function renderSummary(): string {
  const p = calculatePrice(state.estimate);
  const lines = p.lines.length
    ? p.lines.map((l) => `<tr><th>${esc(l.label)}</th><td>${formatYen(l.amount)}</td></tr>`).join('')
    : `<tr><td colspan="2" class="muted">サイトの種類を選ぶと金額が表示されます</td></tr>`;
  return `
    <h2>概算お見積もり</h2>
    <table class="lines">${lines}</table>
    <dl class="totals">
      <div><dt>小計</dt><dd>${formatYen(p.subtotal)}</dd></div>
      <div><dt>消費税（10%）</dt><dd>${formatYen(p.tax)}</dd></div>
      <div class="grand"><dt>合計（税込）</dt><dd data-total>${formatYen(p.total)}</dd></div>
      ${p.monthly > 0 ? `<div class="monthly"><dt>保守 月額（税込）</dt><dd>${formatYen(p.monthly)}</dd></div>` : ''}
    </dl>
    <p class="note">※料金はすべてデモ用のダミーです</p>`;
}

function updateSummary(): void {
  const el = document.querySelector('#summary');
  if (el) el.innerHTML = renderSummary();
  const mini = document.querySelector('#mini-total');
  if (mini) mini.textContent = formatYen(calculatePrice(state.estimate).total);
}

function radioCards<K extends string>(
  name: string,
  entries: { value: K; title: string; sub: string }[],
  selected: K | null,
): string {
  return `<div class="cards">${entries
    .map(
      (e) => `
      <label class="card${selected === e.value ? ' selected' : ''}">
        <input type="radio" name="${name}" value="${e.value}" ${selected === e.value ? 'checked' : ''} />
        <span class="card-title">${esc(e.title)}</span>
        <span class="card-sub">${esc(e.sub).replace(/\n/g, '<br />')}</span>
      </label>`,
    )
    .join('')}</div>`;
}

function renderStep1(): string {
  const e = state.estimate;
  const siteEntries = keys(PRICE_TABLE.siteTypes).map((k) => {
    const s = PRICE_TABLE.siteTypes[k];
    return { value: k, title: s.label, sub: `${formatYen(s.base)}〜\n${s.includedPages}ページまで込み` };
  });
  const designEntries = keys(PRICE_TABLE.design).map((k) => {
    const d = PRICE_TABLE.design[k];
    return { value: k, title: d.label, sub: d.rate === 1 ? '基本料金のまま' : `制作費 ×${d.rate}` };
  });
  const max = e.siteType ? PRICE_TABLE.siteTypes[e.siteType].maxPages : 50;
  return `
    <h1>制作内容を選んでください</h1>
    <fieldset class="field${invalidClass('siteType')}">
      <legend>サイトの種類 <span class="req">必須</span></legend>
      ${radioCards<SiteType>('siteType', siteEntries, e.siteType)}
      ${errorHtml('siteType')}
    </fieldset>
    <div class="field${invalidClass('pages')}">
      <label for="pages">ページ数 <span class="req">必須</span></label>
      <div class="inline">
        <input id="pages" name="pages" type="number" inputmode="numeric" min="1" max="${max}" value="${e.pages}" />
        <span>ページ（追加1ページ ${formatYen(PRICE_TABLE.extraPage)}）</span>
      </div>
      ${errorHtml('pages')}
    </div>
    <fieldset class="field">
      <legend>デザイン</legend>
      ${radioCards<DesignGrade>('design', designEntries, e.design)}
    </fieldset>`;
}

function renderStep2(): string {
  const e = state.estimate;
  const opts = keys(PRICE_TABLE.options)
    .map((k) => {
      const o = PRICE_TABLE.options[k];
      const on = e.options.includes(k);
      return `
      <label class="check${on ? ' selected' : ''}">
        <input type="checkbox" name="options" value="${k}" ${on ? 'checked' : ''} />
        <span>${esc(o.label)}</span><span class="price">+${formatYen(o.price)}</span>
      </label>`;
    })
    .join('');
  const deliveryEntries = keys(PRICE_TABLE.delivery).map((k) => {
    const d = PRICE_TABLE.delivery[k];
    return { value: k, title: d.label, sub: d.rate === 0 ? '追加料金なし' : `制作費 +${Math.round(d.rate * 100)}%` };
  });
  const maintEntries = keys(PRICE_TABLE.maintenance).map((k) => {
    const m = PRICE_TABLE.maintenance[k];
    return { value: k, title: m.label, sub: m.monthly === 0 ? '月額なし' : `月額 ${formatYen(m.monthly)}（税抜）` };
  });
  return `
    <h1>オプションと納期</h1>
    <fieldset class="field${invalidClass('options')}">
      <legend>追加オプション（複数選択可）</legend>
      <div class="checks">${opts}</div>
      ${errorHtml('options')}
    </fieldset>
    <fieldset class="field${invalidClass('delivery')}">
      <legend>納期</legend>
      ${radioCards<Delivery>('delivery', deliveryEntries, e.delivery)}
      ${errorHtml('delivery')}
    </fieldset>
    <fieldset class="field${invalidClass('maintenance')}">
      <legend>公開後の保守</legend>
      ${radioCards<MaintenancePlan>('maintenance', maintEntries, e.maintenance)}
      ${errorHtml('maintenance')}
    </fieldset>`;
}

function textField(
  field: keyof CustomerInfo,
  label: string,
  opts: { type?: string; required?: boolean; placeholder?: string; autocomplete?: string; inputmode?: string } = {},
): string {
  const c = state.customer;
  return `
    <div class="field${invalidClass(field)}">
      <label for="${field}">${label} ${opts.required ? '<span class="req">必須</span>' : '<span class="opt">任意</span>'}</label>
      <input id="${field}" name="${field}" type="${opts.type ?? 'text'}" value="${esc(c[field])}"
        ${opts.placeholder ? `placeholder="${esc(opts.placeholder)}"` : ''}
        ${opts.autocomplete ? `autocomplete="${opts.autocomplete}"` : ''}
        ${opts.inputmode ? `inputmode="${opts.inputmode}"` : ''} />
      ${errorHtml(field)}
    </div>`;
}

function renderStep3(): string {
  const c = state.customer;
  const ps = postalStatus;
  return `
    <h1>お客様情報</h1>
    ${textField('company', '会社名', { placeholder: '例）サンプル株式会社', autocomplete: 'organization' })}
    ${textField('name', 'お名前', { required: true, placeholder: '例）見積 太郎', autocomplete: 'name' })}
    ${textField('email', 'メールアドレス', { type: 'email', required: true, placeholder: '例）taro@example.com', autocomplete: 'email' })}
    ${textField('phone', '電話番号', { type: 'tel', required: true, placeholder: '例）090-0000-0000', autocomplete: 'tel', inputmode: 'tel' })}
    <div class="field${invalidClass('zipcode')}">
      <label for="zipcode">郵便番号 <span class="req">必須</span></label>
      <div class="inline">
        <input id="zipcode" name="zipcode" type="text" inputmode="numeric" autocomplete="postal-code" placeholder="例）100-0001" value="${esc(c.zipcode)}" class="zip" />
        <button type="button" class="btn-sub" data-action="lookup" ${ps.kind === 'loading' ? 'disabled' : ''}>住所を検索</button>
      </div>
      <p class="postal-status ${ps.kind}" data-postal-status ${ps.message ? '' : 'hidden'}>${esc(ps.message)}</p>
      ${errorHtml('zipcode')}
    </div>
    ${textField('address', '住所', { required: true, placeholder: '郵便番号から自動入力されます。番地以降を追記してください', autocomplete: 'street-address' })}
    <div class="field${invalidClass('note')}">
      <label for="note">ご要望 <span class="opt">任意</span></label>
      <textarea id="note" name="note" rows="4" placeholder="参考サイトや公開希望時期など">${esc(c.note)}</textarea>
      ${errorHtml('note')}
    </div>`;
}

function renderStep4(): string {
  const e = state.estimate;
  const c = state.customer;
  const p = calculatePrice(e);
  const row = (k: string, v: string) => `<tr><th>${k}</th><td>${v}</td></tr>`;
  const optLabels = e.options.map((id) => PRICE_TABLE.options[id].label).join('、') || 'なし';
  return `
    <h1>入力内容の確認</h1>
    <p class="lead">内容をご確認のうえ「この内容で送信する」を押してください。</p>
    <section class="confirm">
      <div class="confirm-head"><h2>制作内容</h2><button type="button" class="link" data-goto="1">修正する</button></div>
      <table>
        ${row('サイトの種類', e.siteType ? esc(PRICE_TABLE.siteTypes[e.siteType].label) : '')}
        ${row('ページ数', `${e.pages}ページ`)}
        ${row('デザイン', esc(PRICE_TABLE.design[e.design].label))}
      </table>
    </section>
    <section class="confirm">
      <div class="confirm-head"><h2>オプション・納期</h2><button type="button" class="link" data-goto="2">修正する</button></div>
      <table>
        ${row('追加オプション', esc(optLabels))}
        ${row('納期', esc(PRICE_TABLE.delivery[e.delivery].label))}
        ${row('公開後の保守', esc(PRICE_TABLE.maintenance[e.maintenance].label))}
      </table>
    </section>
    <section class="confirm">
      <div class="confirm-head"><h2>お客様情報</h2><button type="button" class="link" data-goto="3">修正する</button></div>
      <table>
        ${row('会社名', esc(c.company) || '—')}
        ${row('お名前', esc(c.name))}
        ${row('メールアドレス', esc(c.email))}
        ${row('電話番号', esc(c.phone))}
        ${row('住所', `〒${esc(c.zipcode)}<br />${esc(c.address)}`)}
        ${row('ご要望', esc(c.note).replace(/\n/g, '<br />') || '—')}
      </table>
    </section>
    <section class="confirm total-box">
      <div class="confirm-head"><h2>お見積もり金額</h2></div>
      <p class="big">${formatYen(p.total)} <small>（税込）</small></p>
      ${p.monthly > 0 ? `<p>保守 月額 ${formatYen(p.monthly)}（税込）</p>` : ''}
    </section>`;
}

function renderStep5(): string {
  return `
    <div class="complete">
      <div class="complete-icon">✓</div>
      <h1>お見積もり依頼を受け付けました</h1>
      <p>受付番号：<strong>${esc(receiptNo)}</strong></p>
      <p class="muted">これはデモ画面のため、入力内容はどこにも送信・保存されていません。</p>
      <button type="button" class="btn-sub" data-action="restart">最初からやり直す</button>
    </div>`;
}

function renderNav(): string {
  if (state.step === 5) return '';
  const back = state.step > 1 ? `<button type="button" class="btn-back" data-action="back">戻る</button>` : '<span></span>';
  const nextLabel = state.step === 3 ? '確認画面へ' : state.step === 4 ? 'この内容で送信する' : '次へ';
  return `<div class="nav">${back}<button type="submit" class="btn-next">${nextLabel}</button></div>`;
}

function render(): void {
  const body =
    state.step === 1 ? renderStep1()
    : state.step === 2 ? renderStep2()
    : state.step === 3 ? renderStep3()
    : state.step === 4 ? renderStep4()
    : renderStep5();
  const showSummary = state.step <= 3;
  app.innerHTML = `
    <div class="demo-band" role="note">
      <strong>デモ（ダミーデータで再現・実際の納品物ではありません）</strong>
      <span>送信しても、入力内容はどこにも送られません</span>
    </div>
    <header class="site-header">
      <div class="inner">
        <span class="brand">Web制作 見積もりシミュレーション</span>
        <span class="badge">DEMO</span>
      </div>
    </header>
    <main class="inner">
      ${renderProgress()}
      ${showSummary ? `<div class="mini-total">概算合計（税込）<strong id="mini-total">${formatYen(calculatePrice(state.estimate).total)}</strong></div>` : ''}
      <div class="layout${showSummary ? '' : ' single'}">
        <form id="form" class="panel" novalidate>
          ${body}
          ${renderNav()}
        </form>
        ${showSummary ? `<aside id="summary" class="panel summary">${renderSummary()}</aside>` : ''}
      </div>
    </main>`;
}

// ---------- エラー表示の部分更新（入力中にフォーカスを失わないため） ----------

function setFieldError(field: string, msg: string | undefined): void {
  if (msg) errors[field as keyof typeof errors] = msg;
  else delete errors[field as keyof typeof errors];
  const p = document.querySelector<HTMLElement>(`[data-error-for="${field}"]`);
  if (p) {
    p.textContent = msg ?? '';
    p.hidden = !msg;
    p.closest('.field')?.classList.toggle('is-invalid', !!msg);
  }
}

function setPostalStatus(kind: typeof postalStatus.kind, message: string): void {
  postalStatus = { kind, message };
  const p = document.querySelector<HTMLElement>('[data-postal-status]');
  if (p) {
    p.className = `postal-status ${kind}`;
    p.textContent = message;
    p.hidden = !message;
  }
  const btn = document.querySelector<HTMLButtonElement>('[data-action="lookup"]');
  if (btn) btn.disabled = kind === 'loading';
}

// ---------- 外部API連携 ----------

let lastLookup = '';
async function runLookup(): Promise<void> {
  const zip = state.customer.zipcode;
  lastLookup = zip;
  setPostalStatus('loading', '住所を検索しています…');
  const result = await lookupAddress(zip);
  if (lastLookup !== zip) return; // 古い応答は捨てる
  if (result.ok) {
    state.customer.address = result.address;
    const input = document.querySelector<HTMLInputElement>('#address');
    if (input) input.value = result.address;
    setFieldError('address', undefined);
    setFieldError('zipcode', undefined);
    setPostalStatus(
      'ok',
      result.source === 'mock'
        ? '住所を入力しました（公開APIに接続できないためデモ用のモックで検索）。番地以降を追記してください。'
        : '住所を入力しました。番地以降を追記してください。',
    );
  } else {
    const msg =
      result.reason === 'invalid' ? '郵便番号は7桁の数字で入力してください'
      : result.reason === 'not_found' ? '該当する住所が見つかりませんでした'
      : '住所検索に失敗しました。住所を直接入力してください';
    setPostalStatus('error', msg);
  }
}

// ---------- 画面遷移 ----------

function goTo(step: Step): void {
  state.step = step;
  errors = {};
  render();
  window.scrollTo({ top: 0 });
}

function focusFirstError(): void {
  const el = document.querySelector<HTMLElement>('.is-invalid input, .is-invalid textarea');
  el?.focus();
}

function handleNext(): void {
  let errs: ValidationErrors<EstimateInput> | ValidationErrors<CustomerInfo> = {};
  if (state.step === 1) errs = validateStep1(state.estimate);
  else if (state.step === 2) errs = validateStep2(state.estimate);
  else if (state.step === 3) errs = validateCustomer(state.customer);

  if (hasErrors(errs)) {
    errors = { ...errs };
    render();
    focusFirstError();
    return;
  }
  if (state.step === 4) {
    submit();
    return;
  }
  goTo((state.step + 1) as Step);
}

function submit(): void {
  const { siteType } = state.estimate;
  if (siteType === null) return goTo(1);
  // 型付きの送信データを組み立てる（デモのため送信はしない）
  const payload: EstimateRequest = {
    estimate: { ...state.estimate, siteType },
    customer: { ...state.customer },
    price: calculatePrice(state.estimate),
  };
  console.info('[demo] 送信データ（未送信）', payload);
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  receiptNo = `DEMO-${ymd}-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`;
  goTo(5);
}

// ---------- イベント ----------

app.addEventListener('submit', (ev) => {
  ev.preventDefault();
  handleNext();
});

app.addEventListener('click', (ev) => {
  const t = ev.target as HTMLElement;
  const action = t.closest<HTMLElement>('[data-action]')?.dataset.action;
  if (action === 'back') goTo((state.step - 1) as Step);
  if (action === 'lookup') void runLookup();
  if (action === 'restart') {
    state.estimate = { siteType: null, pages: 1, design: 'simple', options: [], delivery: 'normal', maintenance: 'none' };
    state.customer = { company: '', name: '', email: '', phone: '', zipcode: '', address: '', note: '' };
    postalStatus = { kind: 'idle', message: '' };
    goTo(1);
  }
  const gotoStep = t.closest<HTMLElement>('[data-goto]')?.dataset.goto;
  if (gotoStep) goTo(Number(gotoStep) as Step);
});

app.addEventListener('change', (ev) => {
  const t = ev.target as HTMLInputElement;
  const e = state.estimate;
  switch (t.name) {
    case 'siteType': {
      e.siteType = t.value as SiteType;
      const spec = PRICE_TABLE.siteTypes[e.siteType];
      if (e.pages > spec.maxPages) e.pages = spec.maxPages;
      if (e.pages < spec.includedPages) e.pages = spec.includedPages;
      delete errors.siteType;
      delete errors.pages;
      render();
      return;
    }
    case 'design':
      e.design = t.value as DesignGrade;
      break;
    case 'delivery':
      e.delivery = t.value as Delivery;
      break;
    case 'maintenance':
      e.maintenance = t.value as MaintenancePlan;
      break;
    case 'options': {
      const id = t.value as OptionId;
      e.options = t.checked ? [...e.options, id] : e.options.filter((o) => o !== id);
      t.closest('label')?.classList.toggle('selected', t.checked);
      updateSummary();
      return;
    }
    default:
      return;
  }
  // ラジオカードの選択表示
  document.querySelectorAll<HTMLInputElement>(`input[name="${t.name}"]`).forEach((r) => {
    r.closest('label')?.classList.toggle('selected', r.checked);
  });
  updateSummary();
});

app.addEventListener('input', (ev) => {
  const t = ev.target as HTMLInputElement | HTMLTextAreaElement;
  if (t.name === 'pages') {
    state.estimate.pages = t.value === '' ? 0 : Number(t.value);
    if (errors.pages) setFieldError('pages', validateStep1(state.estimate).pages);
    updateSummary();
    return;
  }
  if (t.name in state.customer) {
    const field = t.name as keyof CustomerInfo;
    state.customer[field] = t.value;
    // 一度エラーを出した欄は、直ったらすぐ消す
    if (errors[field]) setFieldError(field, validateCustomer(state.customer)[field]);
    if (field === 'zipcode') {
      const digits = t.value.replace(/\D/g, '');
      if (digits.length === 7 && digits !== lastLookup.replace(/\D/g, '')) void runLookup();
    }
  }
});

render();
