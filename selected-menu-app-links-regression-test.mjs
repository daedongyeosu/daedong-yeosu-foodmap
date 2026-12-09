import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import menuFamilies from './menu-family-model.js';

const storeId = 'ba870ddfedb99508';
const read = name => fs.readFileSync(new URL(name, import.meta.url), 'utf8');
const overlay = JSON.parse(read(`./data/menu-order-links/${storeId}.json`));
const index = JSON.parse(read('./data/menu-order-links/index.json'));
const fixtures = {'index.json': index, [`${storeId}.json`]: overlay};
const seen = [];
const fallback = 'https://s.baemin.com/fallback';
const mockStore = {
  id: storeId,
  channels: {externalOrder: {baemin: {url: fallback}}, primaryOrder: {}}
};
const hooks = ['loadMenuOrderLinks', 'selectedMenuOrderLinks', 'menuLinksForStore', 'otherOrderMarkup', 'primaryOrderMarkup'];
const source = read('./store-menu-preview.js').replace(/\}\)\(\);\s*$/, `window.test = {${hooks}}; })();`);
const window = {addEventListener() {}, navigator: {userAgent: 'Android'}, daedongMenuFamilies: menuFamilies};
vm.runInNewContext(source, {
  window, URL, document: {addEventListener() {}, querySelector() { return null; }},
  resolveStoreChannels: store => store.channels,
  fetch: async path => {
    seen.push(path);
    const result = fixtures[path.split('/').at(-1).split('?')[0]];
    return {ok: Boolean(result), json: async () => result};
  }
});
const {loadMenuOrderLinks, selectedMenuOrderLinks, menuLinksForStore, otherOrderMarkup, primaryOrderMarkup} = window.test;
const storeData = await loadMenuOrderLinks(storeId);
assert.equal(await loadMenuOrderLinks(storeId), storeData);
assert.equal(await loadMenuOrderLinks('aaaaaaaaaaaaaaaa'), null);
assert.equal(await loadMenuOrderLinks('../other'), null);
assert.equal(seen.length, 2);
const {menus} = storeData;
assert.equal(Object.values(menus).filter(row => row.links.baemin).length, 79);
const ordinary = {id: 'ddangyo-1279791-30000026', name: '전복죽 (보양)'};
const special = {id: 'ddangyo-1279791-30000028', name: '특전복죽 (전복3배)'};
const ordinaryLink = selectedMenuOrderLinks(ordinary, menus).baemin;
const specialLink = selectedMenuOrderLinks(special, menus).baemin;
assert.equal(new URL(ordinaryLink).searchParams.get('menuDetail_menuNo'), '203569185');
assert.equal(new URL(specialLink).searchParams.get('menuDetail_menuNo'), '203569220');
assert.equal(menuLinksForStore(mockStore, special, storeData).baemin, undefined);
const sameBaeminStore = {channels: {externalOrder: {baemin: {url: storeData.baeminStoreUrl}}}};
assert.equal(menuLinksForStore(sameBaeminStore, special, storeData).baemin, specialLink);
const yogiyoVariant = {id: 'ddangyo-1279791-30000013', name: '쇠고기듬뿍야채죽(소고기1.5배)'};
const expectedYogiyoStore = {channels: {externalOrder: {yogiyo: {url: storeData.yogiyoStoreUrl}}}};
const expectedDdangyoStore = {channels: {primaryOrder: {ddangyo: {url: storeData.ddangyoStoreUrl}}}};
const expectedCoupangStore = {channels: {externalOrder: {coupangEats: {url: storeData.coupangStoreUrl}}}};
const beefPorridge = {id: 'ddangyo-1279791-30000014', name: '쇠고기야채죽'};
const yogiyoLink = menuLinksForStore(expectedYogiyoStore, yogiyoVariant, storeData).yogiyo;
assert.equal(new URL(yogiyoLink).searchParams.get('shop_id'), '1010834');
assert.equal(new URL(yogiyoLink).searchParams.get('menu_id'), '1686916155');
assert.equal(menuLinksForStore(mockStore, yogiyoVariant, storeData).yogiyo, undefined);
assert.equal(new URL(menuLinksForStore(expectedDdangyoStore, yogiyoVariant, storeData).ddangyo).searchParams.get('menu_id'), '30000013');
assert.equal(menuLinksForStore(mockStore, yogiyoVariant, storeData).ddangyo, undefined);
assert.equal(new URL(menuLinksForStore(expectedCoupangStore, beefPorridge, storeData).coupang).searchParams.get('dishId'), '86579680');
assert.equal(menuLinksForStore(mockStore, beefPorridge, storeData).coupang, undefined);
const crabVariants = [
  {id: 'ddangyo-1279791-30000040', name: '홍게품은죽', dishId: '86579721'},
  {id: 'ddangyo-1279791-30000041', name: '진홍게품은죽 (홍게다리살2배)', dishId: '86579722'},
  {id: 'ddangyo-1279791-30000042', name: '특홍게품은죽 (홍게다리살3배)', dishId: '86579723'}
];
for (const item of crabVariants) {
  assert.equal(new URL(menuLinksForStore(expectedCoupangStore, item, storeData).coupang).searchParams.get('dishId'), item.dishId);
}
assert.equal(menuLinksForStore(expectedCoupangStore, {...crabVariants[0], name: crabVariants[1].name}, storeData).coupang, undefined);
const mukkebiMenu = 'https://app.mukkebi.com/store/147750/menu/286551644';
const expectedMukkebiStore = {channels: {primaryOrder: {mukkebi: {url: storeData.mukkebiStoreUrl.replace('http:', 'https:')}}}};
assert.equal(menuLinksForStore(expectedMukkebiStore, beefPorridge, storeData).mukkebi, mukkebiMenu);
assert.equal(menuLinksForStore(mockStore, beefPorridge, storeData).mukkebi, undefined);
assert.equal(Object.values(menus).filter(entry => entry.links.mukkebi).length, 78);
assert.equal(menuLinksForStore(expectedMukkebiStore, yogiyoVariant, storeData).mukkebi, 'https://app.mukkebi.com/store/147750/menu/286551643');
assert.equal(menuLinksForStore(expectedMukkebiStore, {id: 'coupang-786031-4', name: '[NEW] 본죽팥칼국수'}, storeData).mukkebi, 'https://app.mukkebi.com/store/147750/menu/286551689');
assert.equal(menuLinksForStore(expectedMukkebiStore, {id: 'baemin-13583959-237768307', name: '팥칼국수'}, storeData).mukkebi, undefined);
assert.equal(menuLinksForStore({channels: {primaryOrder: {mukkebi: {url: 'https://mukkebi.com/shop.php?data=147751'}}}}, beefPorridge, storeData).mukkebi, undefined);
window.navigator.userAgent = 'iPhone';
assert.equal(menuLinksForStore(expectedMukkebiStore, beefPorridge, storeData).mukkebi, mukkebiMenu);
assert.equal(menuLinksForStore(expectedYogiyoStore, yogiyoVariant, storeData).yogiyo, undefined);
assert.equal(menuLinksForStore(expectedDdangyoStore, yogiyoVariant, storeData).ddangyo, undefined);
assert.equal(menuLinksForStore(expectedCoupangStore, beefPorridge, storeData).coupang, undefined);
assert.equal(menuLinksForStore(expectedYogiyoStore, {id: 'ddangyo-1279791-30000014', name: '쇠고기야채죽'}, storeData).yogiyo, 'https://ws.yogiyo.co.kr/j0wv4fg');
window.navigator.userAgent = 'Android';
assert.match(otherOrderMarkup(mockStore, {baemin: specialLink}), /메뉴 상세로 이동/);
assert.ok(otherOrderMarkup(mockStore, {baemin: specialLink}).includes('203569220'));
assert.ok(otherOrderMarkup(mockStore, {}).includes(fallback));
assert.match(otherOrderMarkup(mockStore, {}), /가게에서 메뉴 선택/);
assert.equal(selectedMenuOrderLinks({...ordinary, name: special.name}, menus).baemin, undefined);
assert.equal(selectedMenuOrderLinks(ordinary, {
  [ordinary.id]: {name: ordinary.name, links: {baemin: 'https://evil.example/'}}
}).baemin, undefined);
const anotherId = 'second-source';
assert.equal(selectedMenuOrderLinks({...ordinary, __sourceIds: [ordinary.id, anotherId]}, {
  ...menus,
  [anotherId]: {name: ordinary.name, links: {baemin: specialLink}}
}).baemin, undefined);
const promotional = {id: 'promotion-11', name: '[2000원 인하] 쟁반짜장세트'};
const promotionalLink = 'https://web.coupangeats.com/share?storeId=608726&dishId=62790054';
const promotionalLinks = {[promotional.id]: {name: promotional.name, links: {coupang: promotionalLink}}};
const displayedPromotion = {...promotional, name: menuFamilies.publicName(promotional.name)};
assert.equal(selectedMenuOrderLinks(displayedPromotion, promotionalLinks).coupang, promotionalLink);
assert.equal(selectedMenuOrderLinks({...displayedPromotion, name: '쟁반짜장(2인분)'}, promotionalLinks).coupang, undefined);
assert.match(otherOrderMarkup({channels: {}}, {baemin: specialLink}), /data-menu-external-key="baemin"/);
assert.match(primaryOrderMarkup({channels: {}}, {mukkebi: 'https://app.mukkebi.com/share'}), /data-menu-order="mukkebi"/);
assert.match(read('./index.html'), /store-menu-preview\.js\?v=[^"]+20261210-interim-menu-1/);
console.log('PASS 79 Baemin menu links, variant isolation, exact matching, missing store route and fallback');
