export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  sleepFn?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export function extractRawErrorMessage(err: unknown): string {
  if (!err) return 'Lỗi không xác định';
  if (err instanceof Error) return err.message || String(err);
  if (typeof err === 'string') return err;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

/**
 * Detects transient Gemini API errors such as 503 UNAVAILABLE ("experiencing high demand"),
 * 502/504 gateway hiccups, DEADLINE_EXCEEDED, or network socket resets.
 */
export function isTransientGeminiError(err: unknown): boolean {
  const msg = extractRawErrorMessage(err);
  return /503|UNAVAILABLE|experiencing high demand|Spikes in demand|overloaded|temporarily unavailable|502|504|DEADLINE_EXCEEDED|INTERNAL|ECONNRESET|ETIMEDOUT|fetch failed/i.test(
    msg
  );
}

/**
 * Retries an async Gemini operation with exponential backoff + jitter when transient 503/UNAVAILABLE spikes occur.
 */
export async function withGeminiRetry<T>(
  operation: (attempt: number) => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 4);
  const baseDelayMs = Math.max(50, options.baseDelayMs ?? 900);
  const maxDelayMs = Math.max(baseDelayMs, options.maxDelayMs ?? 6000);
  const sleep = options.sleepFn ?? defaultSleep;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation(attempt);
    } catch (err: unknown) {
      lastError = err;
      if (attempt >= maxAttempts || !isTransientGeminiError(err)) {
        throw err;
      }
      const expDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(1.85, attempt - 1));
      const jitter = Math.round(expDelay * (0.85 + Math.random() * 0.3));
      await sleep(jitter);
    }
  }

  throw lastError;
}

/**
 * Attempts a Gemini operation across an ordered list of compatible models (e.g. primary + fallback),
 * retrying transient 503 spikes on each model before falling back to the next model.
 */
export async function withModelFallback<T>(
  models: readonly string[],
  operation: (model: string, attempt: number) => Promise<T>,
  options: RetryOptions & { attemptsPerModel?: number } = {}
): Promise<T> {
  if (models.length === 0) {
    throw new Error('Không có mô hình AI nào được cấu hình.');
  }
  const attemptsPerModel = Math.max(1, options.attemptsPerModel ?? 2);
  let lastError: unknown;

  for (let mIdx = 0; mIdx < models.length; mIdx += 1) {
    const model = models[mIdx];
    try {
      return await withGeminiRetry((attempt) => operation(model, attempt), {
        ...options,
        maxAttempts: attemptsPerModel,
      });
    } catch (err: unknown) {
      lastError = err;
      // Only fall back to the next model if the failure is a transient 503 / overload / 429 error
      const msg = extractRawErrorMessage(err);
      const canFallback =
        isTransientGeminiError(err) || /RESOURCE_EXHAUSTED|429/i.test(msg);
      if (!canFallback || mIdx === models.length - 1) {
        throw err;
      }
    }
  }

  throw lastError;
}

/**
 * Converts raw Gemini SDK / JSON error payloads into clean, actionable Vietnamese messages.
 */
export function formatFriendlyGeminiError(
  err: unknown,
  modelLabel = 'AI'
): { status: number; message: string; retryable: boolean } {
  const raw = extractRawErrorMessage(err);

  if (isTransientGeminiError(err)) {
    return {
      status: 503,
      retryable: true,
      message: `Máy chủ ${modelLabel} đang có lượng truy cập tăng đột biến tạm thời (503 High Demand). Hệ thống đã tự động thử lại nhưng máy chủ vẫn bận — bạn hãy bấm "Thử lại ngay" sau vài giây hoặc dùng chế độ Dựng nhanh 9:16.`,
    };
  }

  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      status: 429,
      retryable: true,
      message: `API key hiện tại đã chạm giới hạn tần suất (429) hoặc chưa bật gói trả phí cho ${modelLabel}. Vui lòng kiểm tra GEMINI_API_KEY trong mục Settings > Secrets hoặc thử lại sau ít phút.`,
    };
  }

  if (/PERMISSION_DENIED|API_KEY_INVALID|UNAUTHENTICATED|403|billing|paid/i.test(raw)) {
    return {
      status: 403,
      retryable: false,
      message: `Mô hình ${modelLabel} yêu cầu GEMINI_API_KEY hợp lệ có bật thanh toán (Paid tier). Vui lòng kiểm tra mục Settings > Secrets hoặc sử dụng chế độ Dựng nhanh 9:16.`,
    };
  }

  // Strip raw embedded JSON blobs if present
  let cleanDetail = raw;
  try {
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as {
        error?: { message?: string; status?: string };
      };
      if (parsed?.error?.message) {
        cleanDetail = parsed.error.message;
      }
    }
  } catch {
    // keep raw text
  }

  if (/400|INVALID_ARGUMENT/i.test(raw)) {
    return {
      status: 400,
      retryable: false,
      message: `Yêu cầu gửi tới ${modelLabel} không hợp lệ: ${cleanDetail.slice(0, 200)}`,
    };
  }

  return {
    status: 500,
    retryable: true,
    message: `Không thể xử lý yêu cầu với ${modelLabel}: ${cleanDetail.slice(0, 200)}`,
  };
}
