import type { Platform, ProductCategory } from '../types/studio';

export interface LinkValidationResult {
  valid: boolean;
  platform?: Platform;
  normalizedUrl?: string;
  slugHint?: string;
  error?: string;
}

const SHOPEE_EXACT_HOSTS = new Set([
  'shopee.vn',
  'www.shopee.vn',
  'm.shopee.vn',
  's.shopee.vn',
  'shp.ee',
  'shopee.com',
  'www.shopee.com',
  'shopee.sg',
  'shopee.co.th',
  'shopee.com.my',
  'shopee.ph',
  'shopee.co.id',
]);

const TIKTOK_EXACT_HOSTS = new Set([
  'tiktok.com',
  'www.tiktok.com',
  'm.tiktok.com',
  'shop.tiktok.com',
  'vt.tiktok.com',
  'vm.tiktok.com',
  'shop-vn.tiktok.com',
]);

const ALLOWED_IMAGE_HOST_SUFFIXES = [
  '.susercontent.com',
  '.shopee.vn',
  '.shopee.com',
  '.tiktokcdn.com',
  '.tiktokcdn-us.com',
  '.ibyteimg.com',
  '.byteoversea.com',
];

function isIpOrLocalhost(hostname: string): boolean {
  const host = hostname.toLowerCase().trim();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  // Reject IPv4 literals (including loopback, RFC1918, link-local 169.254.x.x)
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return true;
  }
  // Reject IPv6 literals
  if (host.includes(':') || host.startsWith('[')) {
    return true;
  }
  return false;
}

export function detectPlatformFromHost(hostname: string): Platform | null {
  const host = hostname.toLowerCase();
  if (isIpOrLocalhost(host)) {
    return null;
  }
  if (SHOPEE_EXACT_HOSTS.has(host) || host.endsWith('.shopee.vn') || host.endsWith('.shopee.com')) {
    return 'shopee';
  }
  if (TIKTOK_EXACT_HOSTS.has(host) || host.endsWith('.tiktok.com')) {
    return 'tiktok';
  }
  return null;
}

export function extractSlugHint(parsedUrl: URL, platform: Platform): string {
  const rawPath = decodeURIComponent(parsedUrl.pathname || '').replace(/^\/+|\/+$/g, '');
  if (!rawPath) {
    return '';
  }

  if (platform === 'shopee') {
    // Typical Shopee URL: /Tai-Nghe-Bluetooth-Chong-On-ANC-Pro-i.123456.789012
    const firstSegment = rawPath.split('/')[0] || '';
    const cleaned = firstSegment
      .replace(/-i\.\d+\.\d+$/i, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length >= 4 && !/^product$/i.test(cleaned)) {
      return cleaned.slice(0, 120);
    }
  }

  if (platform === 'tiktok') {
    // Typical TikTok Shop URL: /view/product/123456 or /@shop/video/123
    const segments = rawPath.split('/').filter(Boolean);
    const descriptive = segments.find(
      (seg) =>
        seg.length > 8 &&
        !/^\d+$/.test(seg) &&
        !['view', 'product', 'video', 'shop', 't'].includes(seg.toLowerCase())
    );
    if (descriptive) {
      return descriptive.replace(/^@/, '').replace(/[-_]+/g, ' ').trim().slice(0, 120);
    }
  }

  return '';
}

export function validateProductLink(rawInput: string): LinkValidationResult {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Vui lòng dán đường link sản phẩm Shopee hoặc TikTok Shop.',
    };
  }

  if (trimmed.length > 2048) {
    return {
      valid: false,
      error: 'Đường link quá dài. Vui lòng kiểm tra lại URL sản phẩm.',
    };
  }

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    // Reject dangerous schemes like javascript:, data:, file:, ftp:
    if (/^[a-z][a-z0-9+.-]*:/i.test(candidate)) {
      return {
        valid: false,
        error: 'Chỉ hỗ trợ liên kết HTTP/HTTPS từ Shopee hoặc TikTok Shop.',
      };
    }
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      error: 'Định dạng URL không hợp lệ. Ví dụ: https://shopee.vn/... hoặc https://vt.tiktok.com/...',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      error: 'Chỉ hỗ trợ liên kết HTTP/HTTPS từ Shopee hoặc TikTok Shop.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      error: 'URL không hợp lệ. Vui lòng sử dụng link sản phẩm công khai.',
    };
  }

  const platform = detectPlatformFromHost(parsed.hostname);
  if (!platform) {
    return {
      valid: false,
      error: 'Chỉ hỗ trợ link sản phẩm từ Shopee (shopee.vn, shp.ee) hoặc TikTok Shop (tiktok.com, vt.tiktok.com).',
    };
  }

  const slugHint = extractSlugHint(parsed, platform);
  return {
    valid: true,
    platform,
    normalizedUrl: parsed.toString(),
    slugHint,
  };
}

export function isAllowedImageCdnUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (isIpOrLocalhost(host)) {
      return false;
    }
    return ALLOWED_IMAGE_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
  } catch {
    return false;
  }
}

export interface ShopeeItemIds {
  shopId: string;
  itemId: string;
}

/**
 * Extracts Shopee (shopId, itemId) from standard Shopee URLs:
 * - https://shopee.vn/Ten-San-Pham-i.123456.7890123
 * - https://shopee.vn/product/123456/7890123
 * - https://shopee.vn/shopname/7890123 (when query or path includes shopId/itemId)
 */
export function extractShopeeIds(rawUrl: string): ShopeeItemIds | null {
  try {
    const parsed = new URL(rawUrl);
    const pathname = decodeURIComponent(parsed.pathname || '');

    // Format 1: -i.<shopId>.<itemId>
    const slugMatch = pathname.match(/-i\.(\d+)\.(\d+)(?:$|[/?#])/i);
    if (slugMatch?.[1] && slugMatch?.[2]) {
      return { shopId: slugMatch[1], itemId: slugMatch[2] };
    }

    // Format 2: /product/<shopId>/<itemId> or /item/<shopId>/<itemId>
    const productPathMatch = pathname.match(/\/(?:product|item)\/(\d+)\/(\d+)(?:$|[/?#])/i);
    if (productPathMatch?.[1] && productPathMatch?.[2]) {
      return { shopId: productPathMatch[1], itemId: productPathMatch[2] };
    }

    // Format 3: query parameters item_id / shop_id
    const qShop = parsed.searchParams.get('shopid') || parsed.searchParams.get('shop_id');
    const qItem = parsed.searchParams.get('itemid') || parsed.searchParams.get('item_id');
    if (qShop && qItem && /^\d+$/.test(qShop) && /^\d+$/.test(qItem)) {
      return { shopId: qShop, itemId: qItem };
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Extracts and deduplicates verified Shopee & TikTok Shop CDN product image URLs
 * from raw HTML (OpenGraph tags, JSON-LD, or search result markup).
 */
export function extractProductImagesFromHtml(html: string, maxImages = 8): string[] {
  if (!html) return [];

  const unescaped = html
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\\u002F/gi, '/')
    .replace(/\\\//g, '/');

  const candidates: string[] = [];

  // 1. Direct Shopee susercontent.com & cf.shopee.vn product file URLs
  const shopeeRegex =
    /https:\/\/(?:down-[a-z0-9-]+\.img\.susercontent\.com|[a-z0-9.-]*susercontent\.com|cf\.shopee\.vn)\/file\/[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9]+)?/gi;
  for (const match of unescaped.matchAll(shopeeRegex)) {
    const url = match[0].replace(/_tn$/i, '');
    candidates.push(url);
  }

  // 2. Direct TikTok Shop ibyteimg / tiktokcdn product image URLs
  const tiktokRegex =
    /https:\/\/[a-z0-9.-]+(?:\.ibyteimg\.com|\.tiktokcdn\.com|\.tiktokcdn-us\.com)\/[^\s"'<>\\]+/gi;
  for (const match of unescaped.matchAll(tiktokRegex)) {
    candidates.push(match[0]);
  }

  // Deduplicate by base file path while strictly enforcing isAllowedImageCdnUrl
  const seenKeys = new Set<string>();
  const uniqueUrls: string[] = [];

  for (const raw of candidates) {
    if (!isAllowedImageCdnUrl(raw)) continue;
    // Normalize key by stripping trailing size suffix or query params for Shopee hashes
    const key = raw.split('?')[0].replace(/_tn$/i, '');
    if (seenKeys.has(key)) continue;
    // Skip tiny UI icons / avatars
    if (/avatar|icon|logo|badge|banner|sprite/i.test(key)) continue;
    seenKeys.add(key);
    uniqueUrls.push(raw);
    if (uniqueUrls.length >= maxImages) break;
  }

  return uniqueUrls;
}

export function inferCategoryFromText(text: string): ProductCategory {
  const lower = text.toLowerCase();
  if (
    /(serum|kem|son|mỹ phẩm|skincare|chống nắng|sữa rửa mặt|nước hoa|dưỡng da|retinol|vitamin c|collagen|toner)/.test(
      lower
    )
  ) {
    return 'beauty';
  }
  if (
    /(giày|sneaker|áo|quần|váy|túi|balo|thời trang|kính|đồng hồ|ví|hoodie|jacket)/.test(lower)
  ) {
    return 'fashion';
  }
  if (
    /(máy xay|nồi chiên|bình giữ nhiệt|gia dụng|bếp|nhà cửa|máy hút bụi|quạt|đèn ngủ|cốc|ly)/.test(
      lower
    )
  ) {
    return 'home';
  }
  return 'tech';
}
