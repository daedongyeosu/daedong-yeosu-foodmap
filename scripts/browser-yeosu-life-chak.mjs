import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const loadBrowserRuntime = async () => {
  try {
    const playwright = await import('playwright');
    return {chromium: playwright.chromium, launchOptions: {headless: true}};
  } catch {}
  const runtimeModules = process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES;
  if (!runtimeModules) throw new Error('playwright 패키지를 찾을 수 없습니다.');
  const playwright = await import(pathToFileURL(path.join(runtimeModules, 'playwright', 'index.mjs')).href);
  const executablePath = process.env.CODEX_BROWSER_EXECUTABLE_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  return {chromium: playwright.chromium, launchOptions: {headless: true, executablePath}};
};

const {chromium, launchOptions} = await loadBrowserRuntime();
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch(launchOptions);
const context = await browser.newContext({viewport: {width: 390, height: 844}, locale: 'ko-KR'});
await context.addInitScript(() => {
  sessionStorage.setItem('daedongCommunityIntroPlayedV4', '1');
  sessionStorage.setItem('daedongMukkebiYearEnd2026EventSeenSessionV1', '1');
});
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', error => pageErrors.push(error.message));
await page.route('**/api/events', route => route.fulfill({status: 204, body: ''}));

let stage = 'load';
try {
await page.goto(baseURL, {waitUntil: 'domcontentloaded'});
// Finish the normal fresh-entry pageshow reset and catalog layout before
// positioning the fixture. Otherwise an early smooth scroll can be reset to
// the home top, leaving the offscreen highlights correctly unhydrated.
await page.waitForLoadState('load');
stage = 'catalog';
await page.waitForFunction(() => window.__daedongCatalogProgress?.complete === true);
const introClose = page.locator('#communityIntroClose');
if (await introClose.isVisible()) await introClose.click();
const section = page.locator('#yeosuLifeSection');
await section.waitFor({state: 'visible', timeout: 10000});
stage = 'first-gesture';
// The normal late-restoration guard intentionally rejects programmatic scroll
// until a real gesture occurs. Remote command latency can otherwise let that
// guard return the fixture to the top before its subsequent ArrowDown arrives.
await page.keyboard.press('ArrowDown');
await page.waitForFunction(() => window.daedongEarlyHomeInteraction === true);
stage = 'section-position';
await section.scrollIntoViewIfNeeded();
await page.waitForFunction(() => {
  const box = document.querySelector('#yeosuLifeSection').getBoundingClientRect();
  return Math.min(box.bottom, innerHeight) - Math.max(box.top, 0) >= box.height * 0.25;
});
stage = 'highlights';
// Exercise navigation while the target is in view as a customer would; fixture
// positioning alone is not the user gesture required by this lazy section.
await page.keyboard.press('ArrowDown');
await page.waitForFunction(() => document.querySelectorAll('#yeosuLifeHighlights .yeosu-life-highlight').length === 3);

const homeAudit = await page.evaluate(() => ({
  viewport: [window.innerWidth, window.innerHeight],
  orderText: document.querySelector('.order-grid')?.textContent || '',
  highlightCount: document.querySelectorAll('#yeosuLifeHighlights .yeosu-life-highlight').length,
  gatewayCount: document.querySelectorAll('.yeosu-life-gateways .yeosu-life-gateway').length,
  gatewayColumns: getComputedStyle(document.querySelector('.yeosu-life-gateways')).gridTemplateColumns.split(' ').length,
  gatewaySmallFont: parseFloat(getComputedStyle(document.querySelector('.yeosu-life-gateway small')).fontSize),
  accidentOneLine: (() => {
    const label = document.querySelector('#carAccidentBtn strong');
    const style = getComputedStyle(label);
    return label.getBoundingClientRect().height <= parseFloat(style.lineHeight) * 1.2;
  })(),
  sectionWidth: document.querySelector('#yeosuLifeSection')?.getBoundingClientRect().width || 0,
  horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth
}));
if (homeAudit.viewport.join('x') !== '390x844') throw new Error(`unexpected viewport ${homeAudit.viewport.join('x')}`);
if (/CHAK|섬섬여수페이/.test(homeAudit.orderText)) throw new Error('CHAK leaked into order methods');
if (homeAudit.highlightCount !== 3) throw new Error(`expected 3 highlights, got ${homeAudit.highlightCount}`);
if (homeAudit.gatewayCount !== 8 || homeAudit.gatewayColumns !== 2) throw new Error('life gateway mobile grid is incomplete');
if (homeAudit.gatewaySmallFont < 13) throw new Error(`life gateway supporting text is too small: ${homeAudit.gatewaySmallFont}px`);
if (!homeAudit.accidentOneLine) throw new Error('car accident contact label wrapped on mobile');
if (homeAudit.sectionWidth > 390 || homeAudit.horizontalOverflow) throw new Error('mobile horizontal overflow detected');

fs.mkdirSync('artifacts', {recursive: true});
await page.evaluate(() => {
  window.daedongMarkHomeInteraction?.();
  document.querySelector('#yeosuLifeSection')?.scrollIntoView({block: 'start', behavior: 'instant'});
});
await page.waitForTimeout(250);
await page.screenshot({path: 'artifacts/yeosu-life-home-390x844.png', fullPage: false});

stage = 'yeosu-gage-smart-link';
await page.locator('#yeosuGageHomeEntry').click();
const yeosuGageModal = page.locator('#modal:not([hidden]) .yeosu-gage-guide');
await yeosuGageModal.waitFor({state: 'visible'});
const yeosuGageText = await yeosuGageModal.innerText();
if (!yeosuGageText.includes('여수가게 앱 열기')) throw new Error('Yeosu Gage smart app button missing');
if (!yeosuGageText.includes('아이폰은 App Store, 안드로이드는 Google Play')) {
  throw new Error('Yeosu Gage platform fallback guidance missing');
}
if (await yeosuGageModal.locator('[data-open-yeosu-gage]').count() !== 1) {
  throw new Error('Yeosu Gage smart launch target missing');
}
await page.locator('.modal-close').click();

stage = 'chak-guide';
await page.locator('#chakBenefitBtn').click();
const chakModal = page.locator('#modal:not([hidden]) .chak-guide');
await chakModal.waitFor({state: 'visible'});
const chakText = await chakModal.innerText();
for (const text of ['주문앱이 아닙니다', '충전 할인율과 판매 여부', 'CHAK 앱에서 반드시 확인', '먹깨비나 땡겨요 주문 결제에 자동으로 적용된다고 표시하지 않습니다.']) {
  if (!chakText.includes(text)) throw new Error(`missing CHAK safeguard: ${text}`);
}
if (await chakModal.locator('[data-life-url]').count() !== 3) throw new Error('CHAK install/official links missing');
await page.screenshot({path: 'artifacts/chak-guide-390x844.png', fullPage: false});

stage = 'life-categories';
await page.locator('.modal-close').click();
await page.locator('#yeosuLifeNewsBtn').click();
const lifeModal = page.locator('#modal:not([hidden]) .yeosu-life-modal');
await lifeModal.waitFor({state: 'visible'});
if (await lifeModal.locator('.yeosu-life-tabs button').count() !== 6) throw new Error('life news category tabs missing');
await lifeModal.locator('[data-life-filter="교통"]').click();
const trafficLabels = await page.locator('#modal:not([hidden]) .life-news-list .life-news-category').allTextContents();
if (!trafficLabels.length || trafficLabels.some(category => category !== '교통')) throw new Error('category filtering failed');

if (pageErrors.length) throw new Error(`page errors: ${pageErrors.join(' | ')}`);
console.log(JSON.stringify({success: true, homeAudit, pageErrors}, null, 2));
} catch (error) {
  const state = await page.evaluate(() => ({
    scrollY,
    section: document.querySelector('#yeosuLifeSection')?.getBoundingClientRect().toJSON(),
    highlights: document.querySelectorAll('#yeosuLifeHighlights .yeosu-life-highlight').length,
    catalogComplete: window.__daedongCatalogProgress?.complete,
    homeInteraction: window.daedongEarlyHomeInteraction,
    rootClass: document.documentElement.className,
    bodyClass: document.body.className
  })).catch(() => null);
  const failure = {success: false, stage, error: error.message, pageErrors, state};
  fs.mkdirSync('artifacts', {recursive: true});
  fs.writeFileSync('artifacts/yeosu-life-failure.json', JSON.stringify(failure, null, 2));
  await page.screenshot({path: 'artifacts/yeosu-life-failure.png', timeout: 5000}).catch(() => {});
  console.error(JSON.stringify(failure, null, 2));
  throw error;
} finally {
await browser.close();
}
