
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
assert.match(detail, /\.map\(route => rc3CommunityOrderRoute\(store, route\)\)/);
const communityStart = detail.indexOf("function rc3CommunityOrderRoute(");
const communityEnd = detail.indexOf("function rc3RouteButton(", communityStart);
assert.ok(communityStart >= 0 && communityEnd > communityStart, "지역 주문 버튼의 표시 경로를 검사합니다.");

const legacyRouteLink = (route, extraClass) => routeLink(route, extraClass);
const orderFacts = "<small data-store-order-details=\"ddangyo\">배달 최소 14,000원 · 영업시간 미확인</small>";
const templateDocument = {createElement() {
  const template = {innerHTML: ""};
  template.content = {querySelector(selector) {
    assert.equal(selector, "a.detail-route > span");
    return {insertAdjacentHTML(position, value) {
      assert.equal(position, "beforeend");
      template.innerHTML = template.innerHTML.replace("</span>", value + "</span>");
    }};
  }};
  return template;
}};
const makeCommunity = (link, facts) => Function("routeLink", "rc3StoreOrderDetailsMarkup", "document",
  detail.slice(communityStart, communityEnd) + "return rc3CommunityOrderRoute;")(link, facts, templateDocument);
const localRoute = {key: "ddangyo", name: "땡겨요", url: "https://fdofd.ddangyo.com/gateway1.html?276xc0k"};
for (const link of [routeLink, legacyRouteLink]) {
  const html = makeCommunity(link, () => orderFacts)({}, localRoute);
  assert.equal(html.split(orderFacts).length, 2, "최소금액과 시간을 버튼에 한 번만 표시합니다.");
  assert.ok(html.includes(localRoute.url));
}
assert.equal(makeCommunity(legacyRouteLink, () => "")({}, localRoute), legacyRouteLink(localRoute, "local-order-route"));

const api = fs.readFileSync("data-api.js", "utf8");
const compareStart = api.indexOf("  function publicMukkebiStoreId(");
const compareEnd = api.indexOf("  function withPublicOrderRoutes(", compareStart);
assert.ok(compareStart >= 0 && compareEnd > compareStart);
const sameStore = Function(api.slice(compareStart, compareEnd) + "return samePublicDeliveryStore;")();
assert.equal(sameStore("mukkebi", "http://mukkebi.com/shop.php?data=84237", "https://mukkebi.com/shop.php?data=84237"), true);
assert.equal(sameStore("mukkebi", "https://live-api.mukkebi.com/web/deep-link/shops/open?shopId=84237", "https://mukkebi.com/shop.php?data=84237"), true);
assert.equal(sameStore("mukkebi", "https://mukkebi.com/shop.php?data=99999", "https://mukkebi.com/shop.php?data=84237"), false);
assert.equal(sameStore("mukkebi", "https://mukkebi.com/shop.php?data=84237&data=99999", "https://mukkebi.com/shop.php?data=84237"), false);
assert.equal(sameStore("ddangyo", localRoute.url, localRoute.url), true);
assert.equal(sameStore("ddangyo", localRoute.url, "https://fdofd.ddangyo.com/gateway1.html?different"), false);


console.log('Public ordering buttons retain their own delivery conditions: PASS');
