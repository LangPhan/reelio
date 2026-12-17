import type { VideoProject } from '../types/studio';

export const OMNI_MIN_DURATION_SEC = 3;
export const OMNI_MAX_INITIAL_DURATION_SEC = 15;
export const OMNI_MAX_EXTENSION_DURATION_SEC = 10;
export const OMNI_MAX_TOTAL_EXTENDED_SEC = 30;

export const OMNI_INITIAL_DURATION_PRESETS = [5, 8, 10, 15] as const;
export type OmniResolution = '360p' | '720p' | '1080p';

export interface OmniRefinementPreset {
  id: string;
  label: string;
  instruction: string;
}

export const QUICK_OMNI_REFINEMENT_PRESETS: OmniRefinementPreset[] = [
  {
    id: 'fix_keyboard_product_consistency',
    label: 'Đồng nhất hình ảnh bàn phím / sản phẩm',
    instruction:
      'hình ảnh bàn phím chưa đồng nhất, hãy khóa chặt thiết kế, bố cục phím, màu sắc và tỉ lệ sản phẩm giống hệt ảnh gốc xuyên suốt mọi cảnh quay',
  },
  {
    id: 'lock_reviewer_identity',
    label: 'Giữ đồng nhất nhân vật Reviewer',
    instruction:
      'giữ gương mặt, trang phục và biểu cảm của nhân vật Reviewer đồng nhất 100% với ảnh chân dung tham chiếu trong mọi góc máy',
  },
  {
    id: 'macro_product_texture',
    label: 'Tăng chi tiết cận cảnh sắc nét',
    instruction:
      'tăng độ sắc nét cận cảnh bề mặt sản phẩm, chữ in và chất liệu thực tế, không làm biến dạng chi tiết khi chuyển cảnh',
  },
];

export function clampOmniDuration(seconds: number, isExtension = false): number {
  const max = isExtension ? OMNI_MAX_EXTENSION_DURATION_SEC : OMNI_MAX_INITIAL_DURATION_SEC;
  if (!Number.isFinite(seconds)) {
    return 10;
  }
  return Math.round(Math.min(max, Math.max(OMNI_MIN_DURATION_SEC, seconds)));
}

export function formatOmniDuration(seconds: number, isExtension = false): string {
  return `${clampOmniDuration(seconds, isExtension)}s`;
}

export function isValidInteractionId(id: string): boolean {
  const trimmed = (id || '').trim();
  return trimmed.length >= 4 && trimmed.length <= 200 && /^[a-zA-Z0-9._:-]+$/.test(trimmed);
}

/**
 * Safely parses either a direct interaction ID (e.g. "v1_ChZNOWNTYTV...") or a pasted
 * CreateInteractionStream curl snippet, extracting only the safe interactionId and user prompt
 * while discarding any headers or tokens.
 */
export function parseOmniCurlOrInteractionInput(rawInput: string): {
  interactionId?: string;
  prompt?: string;
} {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return {};

  // Case 1: Direct interaction ID
  if (isValidInteractionId(trimmed) && !trimmed.includes(' ')) {
    return { interactionId: trimmed };
  }

  const result: { interactionId?: string; prompt?: string } = {};

  // Look for v1_... interaction ID inside curl / JSON payload
  const v1Match = trimmed.match(/["'](v1_[A-Za-z0-9_-]{12,180})["']/);
  if (v1Match?.[1] && isValidInteractionId(v1Match[1])) {
    result.interactionId = v1Match[1];
  }

  // Look for nested protobuf-JSON prompt array [[[[[[["..."]]]]]]]
  const nestedPromptMatch = trimmed.match(/\[\[\[\[\[\[\["([^"\\]*(?:\\.[^"\\]*)*)"\]\]\]\]\]\]\]/);
  if (nestedPromptMatch?.[1]) {
    const cleanedPrompt = nestedPromptMatch[1].replace(/\\"/g, '"').trim();
    if (cleanedPrompt) {
      result.prompt = cleanedPrompt;
    }
  }

  return result;
}

export interface SanitizedAiStudioInput {
  interactionId?: string;
  prompt?: string;
  strippedCredentials: boolean;
  detectedCookieOnly: boolean;
}

/**
 * Inspects a user-pasted AI Studio DevTools snippet (cURL, headers, or cookie string),
 * immediately strips and discards all cookies (SID, SAPISID, __Secure-1PSID, SAPISIDHASH)
 * and API keys, and returns only the non-sensitive v1_ interactionId and video prompt.
 */
export function sanitizeAiStudioPayloadInput(rawInput: string): SanitizedAiStudioInput {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    return { strippedCredentials: false, detectedCookieOnly: false };
  }

  const hasCredentialPatterns =
    /SAPISIDHASH|SAPISID|__Secure-[0-9]PSID|HSID=|SSID=|APISID=|X-Goog-Api-Key|AIza[0-9A-Za-z_-]{20,}|Cookie:/i.test(
      trimmed
    );

  const parsed = parseOmniCurlOrInteractionInput(trimmed);
  const hasUsefulPayload = Boolean(parsed.interactionId || parsed.prompt);

  return {
    interactionId: parsed.interactionId,
    prompt: parsed.prompt,
    strippedCredentials: hasCredentialPatterns,
    detectedCookieOnly: hasCredentialPatterns && !hasUsefulPayload,
  };
}

/**
 * Builds a commercial 9:16 vertical e-commerce review video prompt for gemini-omni-1.2-flash
 * with strict visual consistency locks so product geometry (e.g., keyboard layout, keycaps, casing)
 * never drifts across camera cuts.
 */
export function buildOmniVideoPrompt(project: VideoProject): string {
  const { product, scenes, tone, presenter } = project;
  const highlights = product.highlights.slice(0, 3).join('; ');
  const sceneFlow = scenes
    .slice(0, 4)
    .map((sc, idx) => `Shot ${idx + 1} (${sc.label}): ${sc.headline} — ${sc.callout || sc.narration}`)
    .join('. ');

  const lightingMood =
    tone === 'unboxing_sang_trong'
      ? 'luxury editorial studio lighting, shallow depth of field, smooth slow-motion macro details'
      : tone === 'san_sale_nhanh'
      ? 'energetic commercial lighting, crisp dynamic camera pushes, vibrant retail showcase'
      : tone === 'so_sanh_chuyen_sau'
      ? 'clean tech studio lighting, sharp focus close-ups highlighting craftsmanship and textures'
      : 'warm natural lifestyle lighting, authentic handheld UGC commercial cinematography';

  const consistencyDirective = `STRICT PRODUCT CONSISTENCY: Lock the exact physical geometry, layout, keycaps/buttons, color scheme, and proportions of "${product.name}" to the reference product image across every frame and cut—never morph or alter the product design between shots.`;

  const hasHumanPresenter = Boolean(
    presenter && presenter.layout !== 'product_only' && presenter.imageUrl
  );

  if (hasHumanPresenter && presenter) {
    return [
      `Vertical 9:16 real human KOC product review video for "${product.name}" by ${product.brand}.`,
      `Host character (matched to the reviewer reference portrait): ${presenter.name} (${presenter.promptDescription || 'a friendly Vietnamese KOC reviewer'}) talking expressively to the camera, holding and demonstrating the exact product shown in the product reference image.`,
      `Style: ${lightingMood}. Lifelike facial expressions, natural hand gestures interacting with the product, high-conversion TikTok Shop & Shopee Affiliate creator aesthetic.`,
      highlights ? `Key product features the reviewer demonstrates on camera: ${highlights}.` : '',
      sceneFlow ? `Visual narrative flow: ${sceneFlow}.` : '',
      consistencyDirective,
    ]
      .filter(Boolean)
      .join(' ')
      .slice(0, 1450);
  }

  return [
    `Vertical 9:16 commercial product review video for "${product.name}" by ${product.brand}.`,
    `Style: ${lightingMood}. Smooth cinematic camera movement, photorealistic textures, high conversion TikTok Shop / Shopee Video aesthetic.`,
    highlights ? `Key product features to showcase visually: ${highlights}.` : '',
    sceneFlow ? `Visual sequence: ${sceneFlow}.` : '',
    consistencyDirective,
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 1450);
}

/**
 * Enhances a user multi-turn refinement instruction (e.g. "hình ảnh bàn phím chưa đồng nhất")
 * with explicit visual consistency constraints anchored to the product profile.
 */
export function buildOmniConsistencyEditPrompt(
  userInstruction: string,
  project: VideoProject
): string {
  const raw = (userInstruction || '').trim();
  const productName = project.product.name;

  if (/chưa đồng nhất|không đồng nhất|khác nhau|biến dạng|bàn phím|đồng nhất/i.test(raw)) {
    return [
      `Yêu cầu chỉnh sửa: ${raw}.`,
      `STRICT CONSISTENCY FIX: Keep the exact same physical design, keycap/button layout, casing shape, color palette, and proportions of "${productName}" strictly identical to the provided reference product image across every single shot and camera angle. Do not change or morph the keyboard/product appearance between cuts.`,
    ]
      .join(' ')
      .slice(0, 1400);
  }

  return [
    `${raw}.`,
    `Maintain 100% visual consistency of "${productName}" (exact shape, layout, colors, and details from the reference image) across all shots.`,
  ]
    .join(' ')
    .slice(0, 1400);
}

export function buildOmniExtensionPrompt(
  project: VideoProject,
  customInstruction?: string
): string {
  const trimmed = (customInstruction || '').trim();
  if (trimmed) {
    return `Continue the scene seamlessly while keeping the exact same product appearance and geometry: ${trimmed}`.slice(
      0,
      1000
    );
  }
  const closingScene = project.scenes[project.scenes.length - 1];
  const hasHumanPresenter = Boolean(
    project.presenter && project.presenter.layout !== 'product_only'
  );
  return [
    `Continue the commercial product video for "${project.product.name}" seamlessly while locking 100% visual consistency of the product design, layout, and colors.`,
    hasHumanPresenter && project.presenter
      ? `The reviewer ${project.presenter.name} smiles warmly at the camera while holding up the exact same product for a final recommendation and call to action.`
      : '',
    closingScene
      ? `Highlight closing message: ${closingScene.headline} (${closingScene.callout}).`
      : 'Smoothly orbit around the product for a clean hero closing shot with warm rim lighting.',
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 1000);
}
