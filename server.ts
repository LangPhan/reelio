import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  extractProductImagesFromHtml,
  extractShopeeIds,
  extractSlugHint,
  inferCategoryFromText,
  isAllowedImageCdnUrl,
  validateProductLink,
} from './src/utils/linkParser.ts';
import {
  clampDuration,
  rebalanceSceneDurations,
  recommendedWordCount,
} from './src/utils/timelineEngine.ts';
import {
  clampOmniDuration,
  formatOmniDuration,
  isValidInteractionId,
  parseOmniCurlOrInteractionInput,
} from './src/utils/omniPromptBuilder.ts';
import {
  formatFriendlyGeminiError,
  isTransientGeminiError,
  withGeminiRetry,
  withModelFallback,
} from './src/utils/geminiRetry.ts';
import type {
  GroundingSource,
  MotionPreset,
  Platform,
  ProductCategory,
  ReviewTone,
  SceneItem,
  VoiceOption,
} from './src/types/studio.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;

const MOBILE_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const DESKTOP_CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng kiểm tra mục Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getBetaAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng kiểm tra mục Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface ExtractedPageMeta {
  title: string;
  description: string;
  imageUrls: string[];
  finalUrl: string;
  slugHint: string;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function extractMetaTag(html: string, attrName: string, attrValue: string): string {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern1 = new RegExp(
    `<meta[^>]+${attrName}=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
    'i'
  );
  const pattern2 = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${escaped}["']`,
    'i'
  );
  const match = html.match(pattern1) || html.match(pattern2);
  return match?.[1] ? decodeHtmlEntities(match[1]) : '';
}

/**
 * Safely fetches OpenGraph metadata and embedded CDN image URLs from validated Shopee / TikTok Shop URLs.
 * Re-validates every redirect hop against the allowlist to prevent SSRF.
 */
async function safeFetchProductMetadata(validatedUrl: string): Promise<ExtractedPageMeta> {
  const initialCheck = validateProductLink(validatedUrl);
  const fallback: ExtractedPageMeta = {
    title: '',
    description: '',
    imageUrls: [],
    finalUrl: validatedUrl,
    slugHint: initialCheck.slugHint || '',
  };

  let currentUrl = validatedUrl;
  const maxRedirects = 5;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const check = validateProductLink(currentUrl);
    if (!check.valid || !check.normalizedUrl || !check.platform) {
      return fallback;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(check.normalizedUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': MOBILE_SAFARI_UA,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          return {
            ...fallback,
            finalUrl: check.normalizedUrl,
            slugHint: check.slugHint || fallback.slugHint,
          };
        }
        const nextUrl = new URL(location, check.normalizedUrl).toString();
        currentUrl = nextUrl;
        continue;
      }

      const resolvedSlug =
        extractSlugHint(new URL(check.normalizedUrl), check.platform) ||
        check.slugHint ||
        fallback.slugHint;

      if (!response.ok) {
        return { ...fallback, finalUrl: check.normalizedUrl, slugHint: resolvedSlug };
      }

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
        return { ...fallback, finalUrl: check.normalizedUrl, slugHint: resolvedSlug };
      }

      // Cap HTML read to 350KB
      const reader = response.body?.getReader();
      if (!reader) {
        return { ...fallback, finalUrl: check.normalizedUrl, slugHint: resolvedSlug };
      }
      const chunks: Uint8Array[] = [];
      let totalBytes = 0;
      const limit = 350 * 1024;
      while (totalBytes < limit) {
        const { done, value } = await reader.read();
        if (done || !value) break;
        chunks.push(value);
        totalBytes += value.byteLength;
      }
      await reader.cancel().catch(() => {});

      const html = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
      const ogTitle =
        extractMetaTag(html, 'property', 'og:title') ||
        extractMetaTag(html, 'name', 'twitter:title');
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      const rawTitle = ogTitle || (titleMatch?.[1] ? decodeHtmlEntities(titleMatch[1]) : '');
      const isGenericShellTitle =
        /^(shopee việt nam|shopee|tiktok shop|tiktok|captcha|verify|login)/i.test(rawTitle.trim()) &&
        rawTitle.trim().length < 40;
      const cleanTitle = isGenericShellTitle
        ? ''
        : rawTitle.replace(/\s*[|-]\s*(Shopee Việt Nam|Shopee|TikTok Shop).*$/i, '').trim();

      const description =
        extractMetaTag(html, 'property', 'og:description') ||
        extractMetaTag(html, 'name', 'description');

      const imageSet = new Set<string>();
      const ogImage =
        extractMetaTag(html, 'property', 'og:image') ||
        extractMetaTag(html, 'name', 'twitter:image');
      if (ogImage && isAllowedImageCdnUrl(ogImage)) {
        imageSet.add(ogImage);
      }
      for (const extracted of extractProductImagesFromHtml(html, 8)) {
        imageSet.add(extracted);
      }

      return {
        title: cleanTitle.slice(0, 180),
        description: description.slice(0, 400),
        imageUrls: Array.from(imageSet).slice(0, 8),
        finalUrl: check.normalizedUrl,
        slugHint: resolvedSlug,
      };
    } catch {
      return { ...fallback, finalUrl: currentUrl };
    } finally {
      clearTimeout(timer);
    }
  }

  return fallback;
}

/**
 * Verifies candidate Shopee / TikTok CDN image URLs in parallel to ensure they are live,
 * publicly reachable product photos (not 404 or non-image responses).
 */
async function verifyReachableCdnImages(candidates: string[], maxCount = 6): Promise<string[]> {
  const unique = Array.from(new Set(candidates.filter((u) => isAllowedImageCdnUrl(u)))).slice(0, 10);
  if (unique.length === 0) return [];

  const checks = await Promise.all(
    unique.map(async (url) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      try {
        const resp = await fetch(url, {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': DESKTOP_CHROME_UA,
            Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
            Range: 'bytes=0-2047',
          },
        });
        await resp.body?.cancel().catch(() => {});
        const ct = (resp.headers.get('content-type') || '').toLowerCase();
        if ((resp.ok || resp.status === 206) && ct.startsWith('image/')) {
          return url;
        }
        return null;
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    })
  );

  return checks.filter((u): u is string => Boolean(u)).slice(0, maxCount);
}

/**
 * Discovers real Shopee (`down-*.img.susercontent.com/file/...`, `cf.shopee.vn/file/...`)
 * or TikTok Shop (`*.ibyteimg.com/...`) product images when the marketplace URL returns
 * a client-side rendered SPA shell without server-side OpenGraph image tags.
 */
async function discoverShopeeOrTikTokProductImages(options: {
  finalUrl: string;
  platform: Platform;
  titleHint: string;
  maxImages?: number;
}): Promise<string[]> {
  const maxImages = options.maxImages ?? 6;
  const shopeeIds = options.platform === 'shopee' ? extractShopeeIds(options.finalUrl) : null;
  const cleanHint = options.titleHint
    .replace(/[^\p{L}\p{N}\s.-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const queries: string[] = [];
  if (cleanHint) {
    const shortWords = cleanHint.split(' ').slice(0, 9).join(' ');
    queries.push(
      options.platform === 'shopee'
        ? `${shortWords} shopee`
        : `${shortWords} tiktok shop`
    );
  }
  if (shopeeIds) {
    queries.push(`shopee ${shopeeIds.shopId} ${shopeeIds.itemId}`);
  }
  if (queries.length === 0) {
    queries.push(options.platform === 'shopee' ? 'shopee.vn product' : 'tiktok shop vietnam');
  }

  const collected = new Set<string>();

  for (const query of queries) {
    if (collected.size >= maxImages) break;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const searchUrl = `https://www.bing.com/images/search?q=${encodeURIComponent(query)}&form=HDRSC2&first=1`;
      const resp = await fetch(searchUrl, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'User-Agent': DESKTOP_CHROME_UA,
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
        },
      });
      if (!resp.ok) continue;
      const html = await resp.text();
      const extracted = extractProductImagesFromHtml(html, 12);
      // Prioritize platform-matching CDN hosts first
      const prioritized = extracted.sort((a, b) => {
        const aMatchesPlatform =
          options.platform === 'shopee'
            ? /susercontent\.com|shopee\.vn/i.test(a)
            : /ibyteimg\.com|tiktokcdn\.com/i.test(a);
        const bMatchesPlatform =
          options.platform === 'shopee'
            ? /susercontent\.com|shopee\.vn/i.test(b)
            : /ibyteimg\.com|tiktokcdn\.com/i.test(b);
        return Number(bMatchesPlatform) - Number(aMatchesPlatform);
      });
      for (const img of prioritized) {
        collected.add(img);
      }
    } catch {
      // Ignore search timeout and fall back gracefully
    } finally {
      clearTimeout(timer);
    }
  }

  if (collected.size === 0) return [];
  return verifyReachableCdnImages(Array.from(collected), maxImages);
}

const VALID_TONES = new Set<ReviewTone>([
  'review_chan_that',
  'san_sale_nhanh',
  'unboxing_sang_trong',
  'so_sanh_chuyen_sau',
]);

type ScriptFramework = 'PAS' | 'AIDA' | 'HOOK_STORY_OFFER';
const VALID_FRAMEWORKS = new Set<ScriptFramework>(['PAS', 'AIDA', 'HOOK_STORY_OFFER']);

const VALID_VOICES = new Set<VoiceOption>(['Kore', 'Puck', 'Zephyr', 'Fenrir']);
const VALID_MOTIONS: MotionPreset[] = ['zoom_in', 'zoom_out', 'pan_left', 'pan_right', 'spotlight'];
const VALID_CATEGORIES = new Set<ProductCategory>(['tech', 'beauty', 'home', 'fashion']);

function describeTone(tone: ReviewTone): string {
  switch (tone) {
    case 'san_sale_nhanh':
      return 'Nhanh, hào hứng, đánh mạnh vào deal hời và Flash Sale, tạo cảm giác FOMO vừa phải';
    case 'unboxing_sang_trong':
      return 'Tinh tế, editorial, mô tả chất liệu và cảm giác trải nghiệm cao cấp';
    case 'so_sanh_chuyen_sau':
      return 'Chuyên gia đánh giá công tâm, nêu rõ thông số, ưu điểm thực tế và ai nên mua';
    case 'review_chan_that':
    default:
      return 'Tự nhiên, gần gũi như KOL/KOC dùng thật chia sẻ lại, mở đầu bằng hook giữ chân 3 giây';
  }
}

function describeFramework(framework: ScriptFramework): string {
  switch (framework) {
    case 'AIDA':
      return 'AIDA (Attention: Gây chú ý 3s đầu -> Interest: Thông số ấn tượng -> Desire: Lợi ích thực tế -> Action: Chốt deal giỏ hàng)';
    case 'HOOK_STORY_OFFER':
      return 'Hook - Story - Offer (Mở đầu bắt trend -> Câu chuyện trải nghiệm thực tế -> Ưu đãi & voucher giới hạn)';
    case 'PAS':
    default:
      return 'PAS (Problem: Nêu đúng nỗi đau người mua -> Agitate: Nhấn mạnh sự bất tiện -> Solution: Sản phẩm giải quyết triệt để + CTA)';
  }
}

function describeVoiceStyle(tone: ReviewTone): string {
  switch (tone) {
    case 'san_sale_nhanh':
      return 'Energetic, upbeat Vietnamese short-form video reviewer with crisp pacing';
    case 'unboxing_sang_trong':
      return 'Warm, refined, calm editorial Vietnamese product reviewer';
    case 'so_sanh_chuyen_sau':
      return 'Clear, authoritative, trustworthy Vietnamese tech and lifestyle reviewer';
    case 'review_chan_that':
    default:
      return 'Friendly, natural, conversational Vietnamese TikTok and Shopee reviewer';
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/capabilities', (_req, res) => {
    const hasMuseConfig = Boolean(
      process.env.MUSE_AI_API_KEY?.trim() && process.env.MUSE_AI_API_BASE_URL?.trim()
    );
    res.json({
      geminiReady: Boolean(process.env.GEMINI_API_KEY?.trim()),
      omniFlashModel: 'gemini-omni-1.2-flash',
      museApiConfigured: hasMuseConfig,
    });
  });

  app.post('/api/extract-product-images', async (req, res) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
      const linkCheck = validateProductLink(rawUrl);
      if (!linkCheck.valid || !linkCheck.normalizedUrl || !linkCheck.platform) {
        return res.status(400).json({ error: linkCheck.error || 'Đường link không hợp lệ.' });
      }

      const pageMeta = await safeFetchProductMetadata(linkCheck.normalizedUrl);
      const resolvedHint = pageMeta.title || pageMeta.slugHint || linkCheck.slugHint || '';
      const rawCdnImages = new Set<string>(pageMeta.imageUrls);

      if (rawCdnImages.size < 4) {
        const discovered = await discoverShopeeOrTikTokProductImages({
          finalUrl: pageMeta.finalUrl,
          platform: linkCheck.platform,
          titleHint: resolvedHint,
          maxImages: 6,
        });
        for (const img of discovered) {
          rawCdnImages.add(img);
        }
      }

      const proxiedImages = Array.from(rawCdnImages)
        .slice(0, 8)
        .map((imgUrl) => `/api/proxy-image?url=${encodeURIComponent(imgUrl)}`);

      return res.json({
        imageUrls: proxiedImages,
        count: proxiedImages.length,
        title: resolvedHint,
        platform: linkCheck.platform,
        finalUrl: pageMeta.finalUrl,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Không thể trích xuất ảnh từ đường dẫn này.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/analyze-product', async (req, res) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
      const rawDuration = Number(req.body?.duration ?? 30);
      const rawTone =
        typeof req.body?.tone === 'string' && VALID_TONES.has(req.body.tone as ReviewTone)
          ? (req.body.tone as ReviewTone)
          : 'review_chan_that';
      const rawFramework: ScriptFramework =
        typeof req.body?.framework === 'string' &&
        VALID_FRAMEWORKS.has(req.body.framework as ScriptFramework)
          ? (req.body.framework as ScriptFramework)
          : 'PAS';
      const affiliateUrl =
        typeof req.body?.affiliateUrl === 'string' ? req.body.affiliateUrl.trim().slice(0, 500) : '';

      const linkCheck = validateProductLink(rawUrl);
      if (!linkCheck.valid || !linkCheck.normalizedUrl || !linkCheck.platform) {
        return res.status(400).json({ error: linkCheck.error || 'Đường link không hợp lệ.' });
      }

      const durationSec = clampDuration(rawDuration);
      const sceneCount = durationSec <= 20 ? 4 : durationSec <= 40 ? 5 : 6;
      const targetWords = recommendedWordCount(durationSec);

      const pageMeta = await safeFetchProductMetadata(linkCheck.normalizedUrl);
      const ai = getAiClient();

      // Step 1: Search-grounded product research (using free-tier gemini-4-hydrogen)
      let groundedSummary = '';
      const groundingSources: GroundingSource[] = [];
      try {
        const researchPrompt = [
          `Hãy tìm thông tin sản phẩm thương mại điện tử tại Việt Nam cho đường dẫn sau:`,
          `URL: ${pageMeta.finalUrl}`,
          `Sàn: ${linkCheck.platform === 'shopee' ? 'Shopee' : 'TikTok Shop'}`,
          linkCheck.slugHint ? `Gợi ý tên từ đường dẫn: ${linkCheck.slugHint}` : '',
          pageMeta.title ? `Tiêu đề trang: ${pageMeta.title}` : '',
          pageMeta.description ? `Mô tả trang: ${pageMeta.description}` : '',
          `Tóm tắt ngắn gọn tên sản phẩm chính xác, thương hiệu, mức giá tham khảo tại Việt Nam (VNĐ), đánh giá, và 3-4 điểm nổi bật thực tế nhất để làm video Affiliate review.`,
        ]
          .filter(Boolean)
          .join('\n');

        const searchRes = await withModelFallback(
          ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
          (model) =>
            ai.models.generateContent({
              model,
              contents: researchPrompt,
              config: {
                tools: [{ googleSearch: {} }],
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              },
            }),
          { attemptsPerModel: 2, baseDelayMs: 600 }
        );

        groundedSummary = (searchRes.text || '').trim();
        const chunks = searchRes.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        for (const chunk of chunks) {
          const web = chunk.web;
          if (web?.uri && /^https?:\/\//i.test(web.uri)) {
            groundingSources.push({
              title: web.title || web.uri,
              uri: web.uri,
            });
          }
        }
      } catch {
        // Proceed with slug/metadata context if search grounding is temporarily unavailable
      }

      // Step 2: AI Affiliate Director Agent - Storyboard + 3 Hook Variants + SEO Affiliate Pack
      const storyboardPrompt = `Bạn là hệ thống Đạo diễn AI Affiliate (Director AI Agent) chuyên tự động tạo video review bán hàng chuyển đổi cao cho Shopee Affiliate & TikTok Shop tại Việt Nam.
Dựa trên thông tin sản phẩm bên dưới, hãy tạo trọn bộ:
1) Hồ sơ sản phẩm & tỷ lệ hoa hồng ước tính
2) Kịch bản phân cảnh video dọc 9:16
3) 3 biến thể Hook 3 giây đầu khác nhau để A/B test nhiều video từ 1 link
4) Bộ nội dung đăng bài chuẩn SEO Affiliate (Caption thu hút, bộ Hashtag xu hướng, và Bình luận ghim gắn link mua hàng).

THÔNG TIN ĐẦU VÀO:
- Sàn TMĐT: ${linkCheck.platform === 'shopee' ? 'Shopee' : 'TikTok Shop'}
- URL gốc: ${pageMeta.finalUrl}
- Link Affiliate rút gọn (nếu có): ${affiliateUrl || pageMeta.finalUrl}
- Gợi ý tên sản phẩm: ${pageMeta.title || linkCheck.slugHint || 'Sản phẩm hot trên sàn'}
- Mô tả trang: ${pageMeta.description || 'Không có'}
- Nghiên cứu sản phẩm: ${groundedSummary || 'Suy luận hợp lý từ tên sản phẩm và đặc trưng ngành hàng tại Việt Nam'}
- Thời lượng mục tiêu chính xác: ${durationSec} giây
- Số cảnh yêu cầu: đúng ${sceneCount} cảnh
- Tổng độ dài lời thoại (narration cộng lại): khoảng ${targetWords} từ tiếng Việt (tốc độ đọc ~2.6 từ/giây để vừa khít ${durationSec} giây)
- Phong cách review: ${describeTone(rawTone)}
- Cấu trúc kịch bản Affiliate: ${describeFramework(rawFramework)}

YÊU CẦU CHẤT LƯỢNG:
1. Cảnh 1 phải là Hook 3-5 giây gây chú ý mạnh. Đồng thời tạo 3 phương án trong mảng hookVariants (phương án 1 trùng với Cảnh 1, phương án 2 và 3 khai thác góc độ nỗi đau / săn sale / so sánh khác nhau).
2. Các cảnh giữa lần lượt giới thiệu thiết kế/mở hộp, tính năng ăn tiền nhất (USP) và trải nghiệm dùng thực tế.
3. Cảnh cuối là tổng kết giá trị và lời kêu gọi hành động (CTA) bấm vào link/giỏ hàng ${linkCheck.platform === 'shopee' ? 'Shopee' : 'TikTok Shop'}.
4. Tổng trường durationSec của tất cả các cảnh phải cộng lại đúng bằng ${durationSec}.
5. Mỗi cảnh có headline ngắn (tối đa 7 từ), callout ngắn gọn (tối đa 5 từ), narration tự nhiên không dùng emoji.
6. category chỉ chọn 1 trong 4 giá trị: "tech", "beauty", "home", "fashion".
7. motion chọn luân phiên trong: "zoom_in", "pan_left", "spotlight", "pan_right", "zoom_out".`;

      const structuredRes = await withModelFallback(
        ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
        (model) =>
          ai.models.generateContent({
            model,
            contents: storyboardPrompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  product: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      brand: { type: Type.STRING },
                      category: { type: Type.STRING },
                      priceText: { type: Type.STRING },
                      originalPriceText: { type: Type.STRING },
                      commissionRateText: { type: Type.STRING },
                      ratingText: { type: Type.STRING },
                      soldText: { type: Type.STRING },
                      highlights: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      ctaText: { type: Type.STRING },
                    },
                    required: [
                      'name',
                      'brand',
                      'category',
                      'priceText',
                      'commissionRateText',
                      'ratingText',
                      'soldText',
                      'highlights',
                      'ctaText',
                    ],
                  },
                  hookVariants: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        styleLabel: { type: Type.STRING },
                        headline: { type: Type.STRING },
                        narration: { type: Type.STRING },
                      },
                      required: ['styleLabel', 'headline', 'narration'],
                    },
                  },
                  affiliateSeo: {
                    type: Type.OBJECT,
                    properties: {
                      targetAudience: { type: Type.STRING },
                      keySellingAngle: { type: Type.STRING },
                      caption: { type: Type.STRING },
                      hashtags: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      pinnedComment: { type: Type.STRING },
                    },
                    required: [
                      'targetAudience',
                      'keySellingAngle',
                      'caption',
                      'hashtags',
                      'pinnedComment',
                    ],
                  },
                  scenes: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING },
                        headline: { type: Type.STRING },
                        narration: { type: Type.STRING },
                        callout: { type: Type.STRING },
                        durationSec: { type: Type.NUMBER },
                        motion: { type: Type.STRING },
                      },
                      required: [
                        'label',
                        'headline',
                        'narration',
                        'callout',
                        'durationSec',
                        'motion',
                      ],
                    },
                  },
                },
                required: ['product', 'hookVariants', 'affiliateSeo', 'scenes'],
              },
            },
          }),
        { attemptsPerModel: 3, baseDelayMs: 800 }
      );

      const rawJson = (structuredRes.text || '').trim();
      if (!rawJson) {
        return res.status(502).json({ error: 'AI không trả về dữ liệu kịch bản. Vui lòng thử lại.' });
      }

      const parsed = JSON.parse(rawJson) as {
        product: {
          name: string;
          brand: string;
          category: string;
          priceText: string;
          originalPriceText?: string;
          commissionRateText?: string;
          ratingText: string;
          soldText: string;
          highlights: string[];
          ctaText: string;
        };
        hookVariants?: Array<{
          styleLabel: string;
          headline: string;
          narration: string;
        }>;
        affiliateSeo?: {
          targetAudience: string;
          keySellingAngle: string;
          caption: string;
          hashtags: string[];
          pinnedComment: string;
        };
        scenes: Array<{
          label: string;
          headline: string;
          narration: string;
          callout: string;
          durationSec: number;
          motion: string;
        }>;
      };

      const productName = (
        parsed.product?.name ||
        pageMeta.title ||
        pageMeta.slugHint ||
        linkCheck.slugHint ||
        'Sản phẩm review'
      ).trim();
      const rawCat = (parsed.product?.category || '').toLowerCase() as ProductCategory;
      const category: ProductCategory = VALID_CATEGORIES.has(rawCat)
        ? rawCat
        : inferCategoryFromText(`${productName} ${pageMeta.description}`);

      const combinedCdnImages = new Set<string>(pageMeta.imageUrls);
      if (combinedCdnImages.size < 3) {
        const discovered = await discoverShopeeOrTikTokProductImages({
          finalUrl: pageMeta.finalUrl,
          platform: linkCheck.platform,
          titleHint: pageMeta.title || pageMeta.slugHint || linkCheck.slugHint || productName,
          maxImages: 6,
        });
        for (const imgUrl of discovered) {
          combinedCdnImages.add(imgUrl);
        }
      }

      const proxiedImages = Array.from(combinedCdnImages)
        .slice(0, 8)
        .map((imgUrl) => `/api/proxy-image?url=${encodeURIComponent(imgUrl)}`);

      const mappedScenes: SceneItem[] = (parsed.scenes || []).slice(0, 8).map((sc, idx) => {
        const motion = VALID_MOTIONS.includes(sc.motion as MotionPreset)
          ? (sc.motion as MotionPreset)
          : VALID_MOTIONS[idx % VALID_MOTIONS.length];
        return {
          id: `scene-${Date.now()}-${idx + 1}`,
          label: (sc.label || `Cảnh ${idx + 1}`).trim(),
          headline: (sc.headline || productName.slice(0, 32)).trim(),
          narration: (sc.narration || '').trim(),
          callout: (sc.callout || '').trim(),
          durationSec: Number.isFinite(sc.durationSec) ? Math.max(2, sc.durationSec) : durationSec / sceneCount,
          motion,
          imageUrl: proxiedImages[idx % Math.max(1, proxiedImages.length)] || '',
        };
      });

      const balancedScenes = rebalanceSceneDurations(mappedScenes, durationSec);

      const hookVariants = (parsed.hookVariants || []).slice(0, 3).map((hv, idx) => ({
        id: `hook-${Date.now()}-${idx + 1}`,
        styleLabel: (hv.styleLabel || `Biến thể Hook ${idx + 1}`).trim(),
        headline: (hv.headline || balancedScenes[0]?.headline || '').trim(),
        narration: (hv.narration || balancedScenes[0]?.narration || '').trim(),
      }));

      const resolvedAffiliateUrl = affiliateUrl || linkCheck.normalizedUrl;

      return res.json({
        product: {
          name: productName,
          brand: (parsed.product?.brand || (linkCheck.platform === 'shopee' ? 'Shopee Mall' : 'TikTok Shop')).trim(),
          platform: linkCheck.platform,
          sourceUrl: linkCheck.normalizedUrl,
          affiliateUrl: resolvedAffiliateUrl,
          category,
          priceText: (parsed.product?.priceText || '299.000đ').trim(),
          originalPriceText: parsed.product?.originalPriceText?.trim() || undefined,
          commissionRateText: (parsed.product?.commissionRateText || 'Hoa hồng 12%').trim(),
          ratingText: (parsed.product?.ratingText || '4.9 ★').trim(),
          soldText: (parsed.product?.soldText || 'Đã bán 1,2k+').trim(),
          highlights: (parsed.product?.highlights || []).slice(0, 4),
          ctaText:
            parsed.product?.ctaText?.trim() ||
            (linkCheck.platform === 'shopee' ? 'Săn deal Shopee góc trái' : 'Bấm giỏ hàng TikTok Shop'),
          imageUrls: proxiedImages,
          groundingSources: groundingSources.slice(0, 4),
        },
        hookVariants,
        activeHookId: hookVariants[0]?.id,
        affiliateSeo: parsed.affiliateSeo
          ? {
              targetAudience: parsed.affiliateSeo.targetAudience || 'Người mua hàng online trên Shopee & TikTok',
              keySellingAngle: parsed.affiliateSeo.keySellingAngle || productName,
              caption: parsed.affiliateSeo.caption || '',
              hashtags: (parsed.affiliateSeo.hashtags || []).map((h) =>
                h.startsWith('#') ? h : `#${h.replace(/\s+/g, '')}`
              ),
              pinnedComment:
                parsed.affiliateSeo.pinnedComment ||
                `Link săn sale chính hãng tại đây nhé: ${resolvedAffiliateUrl}`,
            }
          : undefined,
        scenes: balancedScenes,
        targetDurationSec: durationSec,
        tone: rawTone,
        framework: rawFramework,
      });
    } catch (err: unknown) {
      const formatted = formatFriendlyGeminiError(err, 'Đạo diễn AI');
      return res.status(formatted.status).json({
        error: formatted.message,
        retryable: formatted.retryable,
      });
    }
  });

  app.post('/api/generate-voiceover', async (req, res) => {
    try {
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const voiceName: VoiceOption =
        typeof req.body?.voiceName === 'string' && VALID_VOICES.has(req.body.voiceName as VoiceOption)
          ? (req.body.voiceName as VoiceOption)
          : 'Kore';
      const tone: ReviewTone =
        typeof req.body?.tone === 'string' && VALID_TONES.has(req.body.tone as ReviewTone)
          ? (req.body.tone as ReviewTone)
          : 'review_chan_that';

      if (!text || text.length < 4) {
        return res.status(400).json({ error: 'Nội dung lời thoại quá ngắn để tạo giọng đọc.' });
      }
      if (text.length > 2400) {
        return res.status(400).json({ error: 'Lời thoại vượt quá giới hạn 2400 ký tự.' });
      }

      const ai = getBetaAiClient();
      const ttsResponse = await withModelFallback(
        ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'],
        (model) =>
          ai.models.generateContent({
            model,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text,
                    speechMetadata: {
                      style: describeVoiceStyle(tone),
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          }),
        { attemptsPerModel: 2, baseDelayMs: 750 }
      );

      const part = ttsResponse.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      const base64Audio = part?.inlineData?.data;
      const mimeType = part?.inlineData?.mimeType || 'audio/wav';

      if (!base64Audio) {
        return res.status(502).json({ error: 'Không nhận được dữ liệu âm thanh từ mô hình TTS.' });
      }

      return res.json({
        audioBase64: base64Audio,
        mimeType,
      });
    } catch (err: unknown) {
      const formatted = formatFriendlyGeminiError(err, 'Giọng đọc AI TTS');
      return res.status(formatted.status).json({
        error: formatted.message,
        retryable: formatted.retryable,
      });
    }
  });

  // Optional server-side connector for an official external Muse AI REST API
  // Uses strictly server-side environment secrets (Settings > Secrets), never user passwords.
  app.post('/api/muse-video', async (req, res) => {
    const apiKey = process.env.MUSE_AI_API_KEY?.trim();
    const baseUrl = process.env.MUSE_AI_API_BASE_URL?.trim();
    const model = process.env.MUSE_AI_MODEL?.trim() || 'muse-video';

    if (!apiKey || !baseUrl) {
      return res.status(503).json({
        error:
          'Chưa cấu hình MUSE_AI_API_KEY và MUSE_AI_API_BASE_URL trong Settings > Secrets. Hiện tại bạn có thể xuất video trực tiếp bằng công cụ kết xuất HD tích hợp.',
      });
    }

    let endpoint: URL;
    try {
      endpoint = new URL('/v1/videos', baseUrl);
      if (endpoint.protocol !== 'https:') {
        throw new Error('Invalid protocol');
      }
    } catch {
      return res.status(400).json({ error: 'MUSE_AI_API_BASE_URL phải là địa chỉ HTTPS hợp lệ.' });
    }

    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 1200) : '';
    const duration = clampDuration(Number(req.body?.duration ?? 15));
    if (!prompt) {
      return res.status(400).json({ error: 'Thiếu mô tả cảnh quay để gửi tới API.' });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const upstream = await fetch(endpoint.toString(), {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          prompt,
          duration: Math.min(15, duration),
          aspect_ratio: '9:16',
        }),
      });
      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        return res.status(upstream.status).json({
          error: (data as { error?: { message?: string } })?.error?.message || 'Muse AI API trả về lỗi.',
        });
      }
      return res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Không kết nối được tới Muse AI API.';
      return res.status(502).json({ error: message });
    } finally {
      clearTimeout(timeout);
    }
  });

  // =========================================================================
  // Gemini Omni 1.2 Flash Video Generation, Editing & Extension (Interactions API)
  // =========================================================================
  const OMNI_MODEL = 'gemini-omni-1.2-flash';
  const ALLOWED_OMNI_RESOLUTIONS = new Set(['360p', '720p', '1080p']);
  const ALLOWED_OMNI_ASPECTS = new Set(['9:16', '16:9']);
  const ALLOWED_REF_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
  const OMNI_CACHE_MAX = 8;
  const omniVideoCache = new Map<string, { buffer: Buffer; mimeType: string }>();

  function cacheOmniVideo(id: string, buffer: Buffer, mimeType: string) {
    if (omniVideoCache.has(id)) {
      omniVideoCache.delete(id);
    }
    omniVideoCache.set(id, { buffer, mimeType });
    while (omniVideoCache.size > OMNI_CACHE_MAX) {
      const oldestKey = omniVideoCache.keys().next().value;
      if (oldestKey) omniVideoCache.delete(oldestKey);
    }
  }

  function extractOmniVideoPart(interaction: unknown): { data: string; mimeType: string } | null {
    const obj = interaction as {
      output_video?: { data?: string; mime_type?: string };
      steps?: Array<{
        type?: string;
        content?: Array<{ type?: string; data?: string; mime_type?: string }>;
      }>;
    };
    if (obj?.output_video?.data) {
      return {
        data: obj.output_video.data,
        mimeType: obj.output_video.mime_type || 'video/mp4',
      };
    }
    if (Array.isArray(obj?.steps)) {
      for (const step of obj.steps) {
        if (step?.type === 'model_output' && Array.isArray(step.content)) {
          const videoPart = step.content.find((c) => c?.type === 'video' && c?.data);
          if (videoPart?.data) {
            return {
              data: videoPart.data,
              mimeType: videoPart.mime_type || 'video/mp4',
            };
          }
        }
      }
    }
    return null;
  }

  function formatOmniApiError(err: unknown): { status: number; message: string } {
    const raw = err instanceof Error ? err.message : String(err || 'Lỗi không xác định');
    if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
      return {
        status: 429,
        message:
          'API key hiện tại đã vượt hạn mức hoặc chưa bật thanh toán cho gemini-omni-1.2-flash. Vui lòng cập nhật GEMINI_API_KEY trả phí trong mục Settings > Secrets.',
      };
    }
    if (/PERMISSION_DENIED|API_KEY_INVALID|UNAUTHENTICATED|403|billing|paid/i.test(raw)) {
      return {
        status: 403,
        message:
          'Mô hình gemini-omni-1.2-flash yêu cầu GEMINI_API_KEY gói trả phí (Paid tier). Vui lòng kiểm tra mục Settings > Secrets hoặc sử dụng chế độ Dựng nhanh 9:16.',
      };
    }
    if (/400|INVALID_ARGUMENT/i.test(raw)) {
      return {
        status: 400,
        message: `Yêu cầu tới gemini-omni-1.2-flash không hợp lệ: ${raw.slice(0, 220)}`,
      };
    }
    return {
      status: 500,
      message: `Lỗi kết nối gemini-omni-1.2-flash: ${raw.slice(0, 220)}`,
    };
  }

  async function resolveOmniReferenceImage(body: {
    referenceImageUrl?: unknown;
    referenceImageBase64?: unknown;
    referenceImageMimeType?: unknown;
  }): Promise<{ data: string; mimeType: string } | null> {
    // Option 1: Inline base64 uploaded from client
    if (typeof body.referenceImageBase64 === 'string' && body.referenceImageBase64.trim()) {
      const mime =
        typeof body.referenceImageMimeType === 'string' &&
        ALLOWED_REF_MIMES.has(body.referenceImageMimeType)
          ? body.referenceImageMimeType
          : 'image/jpeg';
      const cleaned = body.referenceImageBase64.replace(/^data:image\/[a-z+]+;base64,/i, '').trim();
      if (cleaned.length <= 7 * 1024 * 1024) {
        return { data: cleaned, mimeType: mime };
      }
      return null;
    }

    if (typeof body.referenceImageUrl !== 'string' || !body.referenceImageUrl.trim()) {
      return null;
    }

    const refUrl = body.referenceImageUrl.trim();

    // Option 2: Strictly confined local studio assets under /src/assets/images/
    if (refUrl.startsWith('/src/assets/images/')) {
      const assetsDir = path.resolve(__dirname, 'src/assets/images');
      const relativeName = refUrl.slice('/src/assets/images/'.length);
      if (!relativeName || relativeName.includes('..') || relativeName.includes('\\')) {
        return null;
      }
      const resolvedPath = path.resolve(assetsDir, relativeName);
      if (!resolvedPath.startsWith(assetsDir + path.sep) || !fs.existsSync(resolvedPath)) {
        return null;
      }
      const ext = path.extname(resolvedPath).toLowerCase();
      const mimeType =
        ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      const bytes = await fs.promises.readFile(resolvedPath);
      if (bytes.byteLength > 5 * 1024 * 1024) return null;
      return { data: bytes.toString('base64'), mimeType };
    }

    // Option 3: Verified Shopee/TikTok CDN image via our proxy path
    if (refUrl.startsWith('/api/proxy-image?')) {
      const parsed = new URL(refUrl, 'http://localhost');
      const upstreamUrl = parsed.searchParams.get('url') || '';
      if (!isAllowedImageCdnUrl(upstreamUrl)) return null;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const resp = await fetch(upstreamUrl, {
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': DESKTOP_CHROME_UA,
            Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          },
        });
        if (!resp.ok) return null;
        const ct = (resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        if (!ALLOWED_REF_MIMES.has(ct)) return null;
        const buf = Buffer.from(await resp.arrayBuffer());
        if (buf.byteLength > 5 * 1024 * 1024) return null;
        return { data: buf.toString('base64'), mimeType: ct };
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    }

    return null;
  }

  app.post('/api/omni-video/generate', async (req, res) => {
    try {
      const rawPromptInput = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      const parsedFromPrompt = parseOmniCurlOrInteractionInput(rawPromptInput);

      const rawPrompt = (parsedFromPrompt.prompt || rawPromptInput).trim();
      if (!rawPrompt || rawPrompt.length < 4) {
        return res.status(400).json({
          error: 'Vui lòng nhập mô tả cảnh quay hoặc yêu cầu chỉnh sửa cho gemini-omni-1.2-flash.',
        });
      }
      const prompt = rawPrompt.slice(0, 1500);

      const rawPrevId =
        typeof req.body?.previousInteractionId === 'string' &&
        req.body.previousInteractionId.trim()
          ? req.body.previousInteractionId.trim()
          : parsedFromPrompt.interactionId;

      const parsedPrev = rawPrevId ? parseOmniCurlOrInteractionInput(rawPrevId) : {};
      const previousInteractionId = parsedPrev.interactionId || rawPrevId || undefined;

      if (previousInteractionId && !isValidInteractionId(previousInteractionId)) {
        return res.status(400).json({ error: 'Mã phiên video trước đó không hợp lệ.' });
      }

      const mode: 'generate' | 'extend' | 'edit' =
        req.body?.mode === 'extend'
          ? 'extend'
          : req.body?.mode === 'edit'
          ? 'edit'
          : 'generate';

      const isExtension = mode === 'extend';
      const durationSec = clampOmniDuration(Number(req.body?.durationSec ?? (isExtension ? 8 : 8)), isExtension);
      const durationStr = formatOmniDuration(durationSec, isExtension);
      const aspectRatio =
        typeof req.body?.aspectRatio === 'string' && ALLOWED_OMNI_ASPECTS.has(req.body.aspectRatio)
          ? (req.body.aspectRatio as '9:16' | '16:9')
          : '9:16';
      const resolution =
        typeof req.body?.resolution === 'string' && ALLOWED_OMNI_RESOLUTIONS.has(req.body.resolution)
          ? (req.body.resolution as '360p' | '720p' | '1080p')
          : '720p';

      // Resolve reference images for initial generation AND for consistency-lock edit turns
      const shouldResolveRefImages =
        req.body?.useReferenceImage !== false && (mode === 'generate' || mode === 'edit');

      const refProductImage = shouldResolveRefImages
        ? await resolveOmniReferenceImage({
            referenceImageUrl: req.body?.referenceImageUrl,
            referenceImageBase64: req.body?.referenceImageBase64,
            referenceImageMimeType: req.body?.referenceImageMimeType,
          })
        : null;

      const refPresenterImage = shouldResolveRefImages
        ? await resolveOmniReferenceImage({
            referenceImageUrl: req.body?.presenterImageUrl,
            referenceImageBase64: req.body?.presenterImageBase64,
            referenceImageMimeType: req.body?.presenterImageMimeType,
          })
        : null;

      const ai = getBetaAiClient();

      const imageParts: Array<{ type: 'image'; mime_type: string; data: string }> = [];
      if (refPresenterImage) {
        imageParts.push({
          type: 'image',
          mime_type: refPresenterImage.mimeType,
          data: refPresenterImage.data,
        });
      }
      if (refProductImage) {
        imageParts.push({
          type: 'image',
          mime_type: refProductImage.mimeType,
          data: refProductImage.data,
        });
      }

      const buildInputPayload = (includeImages: boolean) =>
        includeImages && imageParts.length > 0
          ? [
              ...imageParts,
              {
                type: 'text' as const,
                text: prompt,
              },
            ]
          : prompt;

      const buildResponseFormat = (effectiveMode: 'generate' | 'extend' | 'edit'): Record<string, string> =>
        effectiveMode === 'edit'
          ? { type: 'video' }
          : effectiveMode === 'extend'
          ? { type: 'video', duration: durationStr }
          : {
              type: 'video',
              aspect_ratio: aspectRatio,
              duration: durationStr,
              resolution,
            };

      const interactionsClient = ai.interactions as unknown as {
        create: (params: Record<string, unknown>) => Promise<{
          id?: string;
          status?: string;
          output_video?: { data?: string; mime_type?: string };
          steps?: unknown[];
        }>;
      };

      // Use Interactions API in background mode with store: true so the user can extend/edit multi-turn.
      // Automatically retry transient 503 UNAVAILABLE ("high demand") spikes with exponential backoff.
      let interaction: {
        id?: string;
        status?: string;
        output_video?: { data?: string; mime_type?: string };
        steps?: unknown[];
      };

      try {
        interaction = await withGeminiRetry(
          () =>
            interactionsClient.create({
              model: OMNI_MODEL,
              input: buildInputPayload(!previousInteractionId),
              ...(previousInteractionId ? { previous_interaction_id: previousInteractionId } : {}),
              background: true,
              store: true,
              stream: false,
              response_format: buildResponseFormat(mode),
            }),
          { maxAttempts: 4, baseDelayMs: 1000, maxDelayMs: 5500 }
        );
      } catch (firstErr: unknown) {
        const rawErrMsg = firstErr instanceof Error ? firstErr.message : String(firstErr || '');
        // If a pasted v1_ previous_interaction_id from another session is not found or expired,
        // seamlessly fall back to a fresh consistency-locked generation with the product reference image.
        if (
          previousInteractionId &&
          /404|NOT_FOUND|400|INVALID_ARGUMENT|previous_interaction_id|interaction/i.test(rawErrMsg)
        ) {
          interaction = await withGeminiRetry(
            () =>
              interactionsClient.create({
                model: OMNI_MODEL,
                input: buildInputPayload(true),
                background: true,
                store: true,
                stream: false,
                response_format: buildResponseFormat('generate'),
              }),
            { maxAttempts: 3, baseDelayMs: 1000, maxDelayMs: 4500 }
          );
        } else {
          throw firstErr;
        }
      }

      const interactionId = interaction?.id;
      if (!interactionId) {
        return res.status(502).json({
          error: 'gemini-omni-1.2-flash không trả về mã phiên xử lý. Vui lòng thử lại.',
          retryable: true,
        });
      }

      // If synchronous completion happened immediately, cache video bytes now
      const immediateVideo = extractOmniVideoPart(interaction);
      if (immediateVideo) {
        const videoBuffer = Buffer.from(immediateVideo.data, 'base64');
        cacheOmniVideo(interactionId, videoBuffer, immediateVideo.mimeType);
        return res.json({
          interactionId,
          status: 'completed',
          durationSec,
          videoUrl: `/api/omni-video/${encodeURIComponent(interactionId)}/file`,
          mimeType: immediateVideo.mimeType,
          fileSizeBytes: videoBuffer.byteLength,
          usedReferenceImage: imageParts.length > 0,
        });
      }

      return res.json({
        interactionId,
        status: interaction.status || 'in_progress',
        durationSec,
        usedReferenceImage: imageParts.length > 0,
      });
    } catch (err: unknown) {
      const formatted = formatFriendlyGeminiError(err, 'gemini-omni-1.2-flash');
      return res.status(formatted.status).json({
        error: formatted.message,
        retryable: formatted.retryable,
      });
    }
  });

  app.get('/api/omni-video/:interactionId', async (req, res) => {
    const interactionId = req.params.interactionId;
    if (!isValidInteractionId(interactionId)) {
      return res.status(400).json({ error: 'Mã phiên video không hợp lệ.' });
    }

    const cached = omniVideoCache.get(interactionId);
    if (cached) {
      return res.json({
        interactionId,
        status: 'completed',
        videoUrl: `/api/omni-video/${encodeURIComponent(interactionId)}/file`,
        mimeType: cached.mimeType,
        fileSizeBytes: cached.buffer.byteLength,
      });
    }

    try {
      const ai = getBetaAiClient();
      const result = await withGeminiRetry(
        () =>
          (ai.interactions as unknown as {
            get: (id: string) => Promise<{
              id?: string;
              status?: string;
              error?: { message?: string };
              output_video?: { data?: string; mime_type?: string };
              steps?: unknown[];
            }>;
          }).get(interactionId),
        { maxAttempts: 3, baseDelayMs: 800, maxDelayMs: 3500 }
      );

      const status = result?.status || 'in_progress';
      if (status === 'completed') {
        const videoPart = extractOmniVideoPart(result);
        if (!videoPart) {
          return res.json({
            interactionId,
            status: 'failed',
            error: 'gemini-omni-1.2-flash đã hoàn tất nhưng không trả về dữ liệu video.',
          });
        }
        const buffer = Buffer.from(videoPart.data, 'base64');
        cacheOmniVideo(interactionId, buffer, videoPart.mimeType);
        return res.json({
          interactionId,
          status: 'completed',
          videoUrl: `/api/omni-video/${encodeURIComponent(interactionId)}/file`,
          mimeType: videoPart.mimeType,
          fileSizeBytes: buffer.byteLength,
        });
      }

      if (status === 'failed' || status === 'cancelled') {
        const rawStepErr = result?.error?.message || '';
        const friendly = rawStepErr
          ? formatFriendlyGeminiError(rawStepErr, 'gemini-omni-1.2-flash').message
          : 'Quá trình tạo video bằng gemini-omni-1.2-flash bị gián đoạn. Vui lòng thử lại.';
        return res.json({
          interactionId,
          status: 'failed',
          error: friendly,
          retryable: true,
        });
      }

      return res.json({
        interactionId,
        status,
      });
    } catch (err: unknown) {
      // If polling hits a temporary 503 high-demand spike while the job is already running,
      // keep the polling loop alive instead of aborting the user's in-progress video generation.
      if (isTransientGeminiError(err)) {
        return res.json({
          interactionId,
          status: 'in_progress',
          transientRetry: true,
        });
      }
      const formatted = formatFriendlyGeminiError(err, 'gemini-omni-1.2-flash');
      return res.status(formatted.status).json({
        error: formatted.message,
        retryable: formatted.retryable,
      });
    }
  });

  app.get('/api/omni-video/:interactionId/file', async (req, res) => {
    const interactionId = req.params.interactionId;
    if (!isValidInteractionId(interactionId)) {
      return res.status(400).json({ error: 'Mã phiên video không hợp lệ.' });
    }

    let entry = omniVideoCache.get(interactionId);
    if (!entry) {
      try {
        const ai = getBetaAiClient();
        const result = await (ai.interactions as unknown as {
          get: (id: string) => Promise<{ status?: string; output_video?: { data?: string; mime_type?: string }; steps?: unknown[] }>;
        }).get(interactionId);
        const videoPart = extractOmniVideoPart(result);
        if (videoPart) {
          const buffer = Buffer.from(videoPart.data, 'base64');
          cacheOmniVideo(interactionId, buffer, videoPart.mimeType);
          entry = { buffer, mimeType: videoPart.mimeType };
        }
      } catch {
        return res.status(404).json({ error: 'Không tìm thấy tệp video đã tạo.' });
      }
    }

    if (!entry) {
      return res.status(404).json({ error: 'Video chưa sẵn sàng hoặc đã hết hạn bộ nhớ đệm.' });
    }

    const totalSize = entry.buffer.byteLength;
    const range = req.headers.range;
    res.setHeader('Content-Type', entry.mimeType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, max-age=3600');

    if (range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (match) {
        const start = Math.min(totalSize - 1, Number(match[1]));
        const end = match[2] ? Math.min(totalSize - 1, Number(match[2])) : totalSize - 1;
        const chunk = entry.buffer.subarray(start, end + 1);
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
        res.setHeader('Content-Length', chunk.byteLength);
        return res.send(chunk);
      }
    }

    res.setHeader('Content-Length', totalSize);
    return res.send(entry.buffer);
  });

  // Safe image proxy strictly restricted to verified Shopee / TikTok CDN hosts
  app.get('/api/proxy-image', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (!isAllowedImageCdnUrl(rawUrl)) {
      return res.status(400).json({ error: 'Nguồn ảnh không nằm trong danh sách cho phép.' });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const upstream = await fetch(rawUrl, {
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': DESKTOP_CHROME_UA,
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        },
      });

      if (!upstream.ok) {
        return res.status(404).end();
      }
      const contentType = upstream.headers.get('content-type') || '';
      if (!contentType.startsWith('image/')) {
        return res.status(415).end();
      }
      const arrayBuffer = await upstream.arrayBuffer();
      if (arrayBuffer.byteLength > 5 * 1024 * 1024) {
        return res.status(413).end();
      }

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.send(Buffer.from(arrayBuffer));
    } catch {
      return res.status(502).end();
    } finally {
      clearTimeout(timer);
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Reelio Studio server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
