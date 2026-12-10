
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync('app.js', 'utf8');
const start = source.indexOf('function routeLink(');
const end = source.indexOf('function orderAppContinueLabel(', start);
assert.ok(start >= 0 && end > start, '가게 주문 링크의 공통 마크업을 검사합니다.');
const escapeHtml = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;');
const routeLink = Function('escapeHtml', 'appIcon', source.slice(start, end) + 'return routeLink;')(escapeHtml, () => '');

for (const [key, name, url] of [
  ['mukkebi', '먹깨비', 'https://live-api.mukkebi.com/web/deep-link/shops/open?shopId=83888'],
  ['ddangyo', '땡겨요', 'https://fdofd.ddangyo.com/gateway1.html?N4HnAMr']
]) {
  const orderDetails = '<small><span>배달 최소 22,000원</span><span>영업시간 미확인</span></small>';
  const route = {key, name, url};
  const html = routeLink(route, 'local-order-route', orderDetails);
  assert.ok(html.includes('href="' + url + '"'));
  assert.ok(html.includes('target="_blank" rel="noopener"'));
  assert.ok(html.includes('<span>' + name + orderDetails + '</span>'));
  assert.doesNotMatch(routeLink(route, 'local-order-route'), /배달 최소|영업시간/);
}

const preparing = routeLink({key:'direct', name:'가게바로주문', url:'https://example.test'}, 'local-order-route');
assert.match(preparing, /disabled/);
assert.match(preparing, /준비중/);

const detail = fs.readFileSync('rc3-fixes.js', 'utf8');
assert.match(detail, /routeLink\(route, 'local-order-route', rc3StoreOrderDetailsMarkup\(store, route\.key\)\)/);

console.log('Public ordering buttons retain their own delivery conditions: PASS');
