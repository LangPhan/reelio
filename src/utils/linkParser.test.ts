import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateProductLink,
  isAllowedImageCdnUrl,
  inferCategoryFromText,
  extractShopeeIds,
  extractProductImagesFromHtml,
} from './linkParser';

test('accepts standard Shopee VN product URL and extracts readable slug hint', () => {
  const res = validateProductLink(
    'https://shopee.vn/Tai-Nghe-Bluetooth-Chong-On-ANC-Pro-i.123456.7890123'
  );
  assert.equal(res.valid, true);
  assert.equal(res.platform, 'shopee');
  assert.equal(res.slugHint, 'Tai Nghe Bluetooth Chong On ANC Pro');
});

test('extracts shopId and itemId from Shopee URLs and extracts Shopee CDN gallery images from HTML', () => {
  const ids1 = extractShopeeIds(
    'https://shopee.vn/Tai-Nghe-Bluetooth-Chong-On-ANC-Pro-i.291847.99182734'
  );
  assert.deepEqual(ids1, { shopId: '291847', itemId: '99182734' });

  const ids2 = extractShopeeIds('https://shopee.vn/product/291847/99182734?sp_atk=abc');
  assert.deepEqual(ids2, { shopId: '291847', itemId: '99182734' });

  const sampleHtml = `
    <meta property="og:image" content="https://down-vn.img.susercontent.com/file/vn-11134207-7r98o-lwgm1totbpi120" />
    <div>murl&quot;:&quot;https://down-vn.img.susercontent.com/file/sg-11134201-824he-meaznna4191c24_tn&quot;</div>
    <div>https://evil.example.com/file/hack.jpg</div>
  `;
  const imgs = extractProductImagesFromHtml(sampleHtml);
  assert.deepEqual(imgs, [
    'https://down-vn.img.susercontent.com/file/vn-11134207-7r98o-lwgm1totbpi120',
    'https://down-vn.img.susercontent.com/file/sg-11134201-824he-meaznna4191c24',
  ]);
});

test('accepts Shopee short links and TikTok Shop links', () => {
  const shopeeShort = validateProductLink('https://s.shopee.vn/9K8L7M6N');
  assert.equal(shopeeShort.valid, true);
  assert.equal(shopeeShort.platform, 'shopee');

  const tiktokShop = validateProductLink('https://vt.tiktok.com/ZSY123456/');
  assert.equal(tiktokShop.valid, true);
  assert.equal(tiktokShop.platform, 'tiktok');

  const tiktokFull = validateProductLink('https://shop.tiktok.com/view/product/17293847123');
  assert.equal(tiktokFull.valid, true);
  assert.equal(tiktokFull.platform, 'tiktok');
});

test('rejects empty, non-Shopee/TikTok, javascript:, and SSRF/private URLs', () => {
  assert.equal(validateProductLink('').valid, false);
  assert.equal(validateProductLink('https://example.com/product/123').valid, false);
  assert.equal(validateProductLink('javascript:alert(1)').valid, false);
  assert.equal(validateProductLink('http://127.0.0.1:3000/shopee.vn').valid, false);
  assert.equal(validateProductLink('http://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(validateProductLink('http://localhost/admin').valid, false);
  assert.equal(validateProductLink('https://user:pass@shopee.vn/item').valid, false);
});

test('allows only verified Shopee/TikTok HTTPS CDN URLs for image proxy', () => {
  assert.equal(isAllowedImageCdnUrl('https://down-vn.img.susercontent.com/file/abc.webp'), true);
  assert.equal(isAllowedImageCdnUrl('https://p16-oec-va.ibyteimg.com/tos-maliva/img.jpg'), true);
  assert.equal(isAllowedImageCdnUrl('http://down-vn.img.susercontent.com/file/abc.webp'), false);
  assert.equal(isAllowedImageCdnUrl('https://169.254.169.254/img.png'), false);
  assert.equal(isAllowedImageCdnUrl('https://evil.example.com/img.png'), false);
});

test('infers product category from Vietnamese product text', () => {
  assert.equal(inferCategoryFromText('Serum Vitamin C 15% dưỡng sáng da'), 'beauty');
  assert.equal(inferCategoryFromText('Máy xay sinh tố mini cầm tay sạc USB-C'), 'home');
  assert.equal(inferCategoryFromText('Giày sneaker chạy bộ siêu nhẹ'), 'fashion');
  assert.equal(inferCategoryFromText('Tai nghe Bluetooth chống ồn ANC'), 'tech');
});
