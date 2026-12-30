const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {chromium} = require(process.argv[2] || 'playwright');
const root = path.resolve(process.argv[3] || process.cwd());
const published = process.argv[4] || process.env.BASE_URL;
const marker = '20261211-menu-price-order-1';
const content = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json',
  '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp'
};

function localWebsite() {
  return http.createServer((request, response) => {
    const filename = path.resolve(root, '.' + decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
    try {
      const within = path.relative(root, filename);
      if (within.startsWith('..') || path.isAbsolute(within)) return response.writeHead(403).end();
      const resource = fs.statSync(filename).isDirectory() ? path.join(filename, 'index.html') : filename;
      response.setHeader('Content-Type', content[path.extname(resource)] || 'application/octet-stream');
      response.end(fs.readFileSync(resource));
    } catch {
      response.writeHead(404).end();
    }
  });
}

async function run() {
  const server = published ? null : localWebsite();
  if (server) await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = published || 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({headless: true,
    ...(process.platform === 'win32' ? {executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe'} : {})});
  try {
    const context = await browser.newContext({viewport: {width: 390, height: 844}, isMobile: true,
      hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block',
      userAgent: 'Mozilla/5.0 (Linux; Android 15; SM-S938N) AppleWebKit/537.36 Chrome/142.0.0.0 Mobile Safari/537.36'});
    if (server) await context.route('https://daedong-yeosu-data-api.sisakim.workers.dev/api/**', async route => {
      if (route.request().method() !== 'GET') return route.fulfill({status: 204});
      const response = await fetch(route.request().url(), {headers: {
        Origin: 'https://daedongmap.com', 'X-Daedong-Client': 'daedong-production-web-v1-20260807'}});
      return route.fulfill({status: response.status, body: await response.text(),
        headers: {'content-type': 'application/json', 'access-control-allow-origin': '*'}});
    });
    await context.route('**/api/events', route => route.fulfill({status: 204}));
    await context.addInitScript(() => {
      localStorage.setItem('daedongMenuPriceNoticeSeenV1', '1');
      if (location.hostname === '127.0.0.1') window.DAEDONG_MENU_COMPARISON_PREVIEW = true;
      sessionStorage.setItem('daedongCommunityIntroPlayedV4', '1');
      sessionStorage.setItem('daedongMukkebiIslandExpoEventSeenSessionV1', '1');
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const response = await page.goto(origin + '/?release=' + marker, {waitUntil: 'domcontentloaded'});
    assert.ok(response.ok());
    assert.ok((await response.text()).includes(marker));
    await page.locator('#heroTrack .carousel-slide').first().waitFor({timeout: 45000});
    for (const service of ['errand', 'online-store', 'neighbor-market']) {
      const entry = page.locator('[data-service-planned="' + service + '"]');
      assert.equal(await entry.count(), 1);
      assert.match(await entry.innerText(), /오픈 예정/u);
      assert.equal(await entry.locator('a,button,form').count(), 0);
    }
    await page.locator('#mainSearch').fill('거닐다봄커피숍');
    await page.locator('#searchBtn').click();
    const store = '5a31918e23d330e1';
    await page.locator('[data-store-service-store-id="' + store + '"]').first().click({timeout: 30000});
    const single = page.locator('[data-rc3-single-external="yogiyo"] [data-store-order-details="yogiyo"]');
    await single.getByText('배달 최소 17,000원').waitFor({timeout: 20000});
    await single.getByText('영업시간 기록 10:00~익일 03:00').waitFor({timeout: 10000});
    await page.locator('[data-store-menu-preview="' + store + '"]').first().click();
    const notice = page.getByRole('dialog', {name: '메뉴 가격과 배달 안내'});
    await notice.waitFor({timeout: 10000});
    assert.match(await notice.innerText(), /주문앱별 메뉴 가격과 배달비, 최소주문금액, 영업시간을 계속 업데이트하고 있어요/u);
    await notice.getByRole('button', {name: '확인'}).tap();
    await page.locator('[data-menu-search]').first().fill('과일눈꽃빙수');
    const product = page.locator('[data-menu-select][data-menu-id="yogiyo-' + store + '-1"]');
    await product.locator('[data-menu-card-price-app="yogiyo"]').getByText('17,500원').waitFor({timeout: 15000});
    await product.click();
    const price = page.locator('[data-menu-order-sheet]:not([hidden]) [data-menu-price-app="yogiyo"]');
    await price.getByText('17,500원').waitFor({timeout: 10000});
    assert.equal(await price.getAttribute('href'), 'https://ws.yogiyo.co.kr/ic5uh1');
    assert.equal(await price.locator('.mt-target').innerText(), '가게 보기 ›');
    const card = page.locator('.mt-card').filter({has: page.locator('[data-menu-price-app="yogiyo"]')});
    assert.match(await price.getAttribute('data-checked'), /2026.*8.*11.*확인/u);
    assert.doesNotMatch(await card.innerText(), /가격 확인|20\d{2}[-.]\s*\d{1,2}[-.]\s*\d{1,2}/u);
    const terms = card.locator('[data-menu-order-conditions]');
    assert.equal(await terms.isVisible(), true);
    assert.match(await terms.innerText(), /최소주문 17,000원/u);
    assert.match(await terms.innerText(), /영업시간 기록 10:00~익일 03:00/u);
    assert.equal(await card.getByRole('button',{name:'요기요 가격·배달비 오류 신고'}).count(), 1);

    const bonjuk = 'ba870ddfedb99508';
    await page.goto(origin + '/?store=' + bonjuk, {waitUntil: 'domcontentloaded'});
    const menuEntry = page.locator('[data-store-menu-preview="' + bonjuk + '"]');
    await menuEntry.first().click({timeout: 30000});
    await page.locator('[data-menu-search]').first().fill('쇠고기야채죽');
    await page.locator('[data-menu-select][data-menu-id="ddangyo-1279791-30000014"]').click();
    assert.equal(await notice.isVisible(), false, '같은 날 두 번째 가게에서 팝업이 반복되지 않음');
    const noticeText = page.locator('.mt-notice').first();
    assert.equal(await noticeText.getAttribute('title'), '가격·배달 조건 업데이트 중');
    assert.deepEqual(await noticeText.locator(':scope > *').allInnerTexts(), [
      '선택한 수량을 기준으로 예상 금액을 비교합니다.',
      '주문앱에서 수량을 다시 선택해 주세요.',
      '실제 결제금액은 주문앱에서 확인해 주세요.'
    ]);
    const quantity = page.getByRole('group', {name: '비교 수량'});
    assert.equal(await quantity.locator('span').first().innerText(), '비교 수량');
    assert.equal(await quantity.getAttribute('aria-describedby'), await noticeText.locator('strong').getAttribute('id'));
    const direct = page.locator('[data-menu-order-sheet]:not([hidden]) [data-menu-price-app="coupang"]');
    try {
      await direct.getByText('14,000원').waitFor({timeout: 8000});
    } catch (error) {
      console.log(JSON.stringify(await page.evaluate(async id => {
        const store = await window.daedongDataApi.detail(id);
        const [links, prices] = await Promise.all([
          fetch('data/menu-order-links/' + id + '.json').then(r => r.json()),
          fetch('data/menu-order-prices/' + id + '.json').then(r => r.json())
        ]);
        const item = links.menus['ddangyo-1279791-30000014'];
        return {sheet: document.querySelector('[data-menu-order-sheet]:not([hidden])')?.innerText?.slice(0, 700),
          route: store.routes.find(row => row.key === 'coupang')?.url, bound: links.coupangStoreUrl,
          menu: item?.links?.coupang, amount: prices.prices.coupang?.[item?.links?.coupang]};
      }, bonjuk)));
      throw error;
    }
    assert.equal(new URL(await direct.getAttribute('href')).searchParams.get('dishId'), '86579680');
    assert.equal(await direct.locator('.mt-target').innerText(), '메뉴 보기 ›');
    assert.doesNotMatch(await direct.innerText(), /와우회원|와우 무료배달/u);
    assert.deepEqual(errors, []);
    console.log('PASS production 390×844: release marker, existing services, confirmed store and menu price, conditions and price notice');
  } finally {
    await browser.close();
    if (server) await new Promise(resolve => server.close(resolve));
  }
}

run().catch(error => {console.error(error); process.exitCode = 1;});
