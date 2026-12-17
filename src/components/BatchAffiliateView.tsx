import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Layers,
  Loader2,
  Play,
} from 'lucide-react';
import type {
  AffiliateSeoPack,
  BatchQueueItem,
  HookVariant,
  ProductProfile,
  ReviewTone,
  SceneItem,
  ScriptFramework,
  VideoProject,
  VoiceOption,
} from '../types/studio';
import { DEMO_PROJECTS, getCategoryFallbackImages } from '../data/demoProjects';
import { validateProductLink } from '../utils/linkParser';
import { DURATION_PRESETS } from '../utils/timelineEngine';

interface BatchAffiliateViewProps {
  defaultDurationSec: number;
  defaultTone: ReviewTone;
  defaultFramework: ScriptFramework;
  defaultVoice: VoiceOption;
  onOpenProjectInStudio: (project: VideoProject) => void;
  onOpenAndExportProject: (project: VideoProject) => void;
}

const SAMPLE_BATCH_URLS = [
  DEMO_PROJECTS[0].product.sourceUrl,
  DEMO_PROJECTS[1].product.sourceUrl,
  DEMO_PROJECTS[2].product.sourceUrl,
].join('\n');

export function BatchAffiliateView({
  defaultDurationSec,
  defaultTone,
  defaultFramework,
  defaultVoice,
  onOpenProjectInStudio,
  onOpenAndExportProject,
}: BatchAffiliateViewProps) {
  const [rawLinksText, setRawLinksText] = useState<string>(SAMPLE_BATCH_URLS);
  const [durationSec, setDurationSec] = useState<number>(defaultDurationSec);
  const [framework, setFramework] = useState<ScriptFramework>(defaultFramework);
  const [queue, setQueue] = useState<BatchQueueItem[]>(() =>
    DEMO_PROJECTS.slice(0, 3).map((proj, idx) => ({
      id: `batch-init-${idx}`,
      url: proj.product.sourceUrl,
      status: 'done',
      project: proj,
    }))
  );
  const [isRunningBatch, setIsRunningBatch] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);

  const handleRunBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = rawLinksText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      setBatchError('Vui lòng dán ít nhất 1 đường link sản phẩm Shopee hoặc TikTok Shop.');
      return;
    }

    if (lines.length > 6) {
      setBatchError('Mỗi đợt xử lý tối đa 6 link sản phẩm để đảm bảo chất lượng kịch bản.');
      return;
    }

    for (const line of lines) {
      const check = validateProductLink(line);
      if (!check.valid) {
        setBatchError(`Link không hợp lệ: "${line}". ${check.error}`);
        return;
      }
    }

    setBatchError(null);
    const initialQueue: BatchQueueItem[] = lines.map((url, idx) => ({
      id: `batch-${Date.now()}-${idx}`,
      url,
      status: 'pending',
    }));
    setQueue(initialQueue);
    setIsRunningBatch(true);

    for (let i = 0; i < initialQueue.length; i += 1) {
      const currentItem = initialQueue[i];
      setQueue((prev) =>
        prev.map((item, idx) => (idx === i ? { ...item, status: 'processing' } : item))
      );

      // Check if matches one of our instant pre-analyzed demo links first or call live Gemini API
      try {
        const resp = await fetch('/api/analyze-product', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: currentItem.url,
            duration: durationSec,
            tone: defaultTone,
            framework,
          }),
        });
        const payload = (await resp.json()) as {
          product?: ProductProfile;
          scenes?: SceneItem[];
          hookVariants?: HookVariant[];
          activeHookId?: string;
          affiliateSeo?: AffiliateSeoPack;
          targetDurationSec?: number;
          error?: string;
        };

        if (!resp.ok || !payload.product || !payload.scenes) {
          throw new Error(payload.error || 'Không thể phân tích link này.');
        }

        const fallbackImgs = getCategoryFallbackImages(payload.product.category);
        const productImages =
          payload.product.imageUrls.length > 0 ? payload.product.imageUrls : fallbackImgs;
        const hydratedScenes = payload.scenes.map((sc, idx) => ({
          ...sc,
          imageUrl: sc.imageUrl || productImages[idx % productImages.length] || fallbackImgs[0],
        }));

        const builtProject: VideoProject = {
          id: `proj-batch-${Date.now()}-${i}`,
          product: {
            ...payload.product,
            imageUrls: productImages,
          },
          targetDurationSec: payload.targetDurationSec || durationSec,
          tone: defaultTone,
          framework,
          voice: defaultVoice,
          music: 'lofi_chill',
          showSubtitles: true,
          showPriceOverlay: true,
          scenes: hydratedScenes,
          hookVariants: payload.hookVariants,
          activeHookId: payload.activeHookId,
          affiliateSeo: payload.affiliateSeo,
          voiceoverStatus: 'idle',
          createdAt: new Date().toISOString(),
        };

        setQueue((prev) =>
          prev.map((item, idx) =>
            idx === i ? { ...item, status: 'done', project: builtProject } : item
          )
        );
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Lỗi phân tích sản phẩm';
        setQueue((prev) =>
          prev.map((item, idx) =>
            idx === i ? { ...item, status: 'error', error: message } : item
          )
        );
      }
    }

    setIsRunningBatch(false);
  };

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            Tạo Video AI Affiliate Hàng Loạt (Mass Production)
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">
            Dán danh sách nhiều link sản phẩm Shopee hoặc TikTok Shop (mỗi dòng 1 link, copy trực
            tiếp từ Google Sheets / Excel) để Đạo diễn AI tự động tạo kịch bản, 3 biến thể Hook và
            Caption SEO hàng loạt.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[440px_1fr]">
        {/* Left: Batch Links Input Form */}
        <form
          onSubmit={handleRunBatch}
          className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#13161D] p-5"
        >
          <div className="flex items-center justify-between">
            <label htmlFor="batch-links-textarea" className="text-sm font-semibold text-white">
              Danh sách link Shopee / TikTok Shop
            </label>
            <button
              type="button"
              onClick={() => {
                setRawLinksText(SAMPLE_BATCH_URLS);
                setBatchError(null);
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#FF6B4A] hover:underline cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Nạp 3 link mẫu</span>
            </button>
          </div>

          <textarea
            id="batch-links-textarea"
            rows={5}
            value={rawLinksText}
            onChange={(e) => {
              setRawLinksText(e.target.value);
              if (batchError) setBatchError(null);
            }}
            placeholder="Mỗi dòng 1 link sản phẩm Shopee hoặc TikTok Shop..."
            className="w-full rounded-lg border border-white/[0.12] bg-[#0B0D11] p-3 font-mono text-xs leading-relaxed text-zinc-200 placeholder:text-zinc-500 focus:border-[#FF4D2E] focus:outline-none"
          />

          {batchError ? (
            <p role="alert" className="text-xs text-red-400">
              {batchError}
            </p>
          ) : null}

          <div className="grid grid-cols-2 gap-3 border-t border-white/[0.08] pt-4">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-zinc-300">Thời lượng đồng loạt</span>
              <div className="grid grid-cols-5 gap-1 rounded-lg bg-[#0B0D11] p-1 border border-white/[0.08]">
                {DURATION_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDurationSec(preset)}
                    className={`h-7 rounded font-mono text-xs font-medium tabular-nums cursor-pointer ${
                      durationSec === preset
                        ? 'bg-[#FF4D2E] text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {preset}s
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="batch-framework-select" className="text-xs font-medium text-zinc-300">
                Công thức kịch bản AI
              </label>
              <select
                id="batch-framework-select"
                value={framework}
                onChange={(e) => setFramework(e.target.value as ScriptFramework)}
                className="h-9 rounded-lg border border-white/[0.1] bg-[#0B0D11] px-2.5 text-xs text-zinc-100 focus:border-[#FF4D2E] focus:outline-none"
              >
                <option value="PAS">PAS — Nỗi đau &amp; Giải pháp</option>
                <option value="AIDA">AIDA — Thu hút &amp; Chốt đơn</option>
                <option value="HOOK_STORY_OFFER">Hook - Story - Offer</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={isRunningBatch}
            className="mt-1 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#FF4D2E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#FF6247] disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {isRunningBatch ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Đạo diễn AI đang chạy hàng đợi...</span>
              </>
            ) : (
              <>
                <Layers className="h-4 w-4" aria-hidden="true" />
                <span>Chạy AI tạo kịch bản &amp; video hàng loạt</span>
              </>
            )}
          </button>
        </form>

        {/* Right: Batch Queue Results Table / Cards */}
        <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#13161D] p-5">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
            <h2 className="font-display text-base font-bold text-white">
              Hàng đợi chiến dịch AI Affiliate ({queue.length} sản phẩm)
            </h2>
            <span className="font-mono text-xs text-zinc-400 tabular-nums">
              Hoàn tất: {queue.filter((q) => q.status === 'done').length}/{queue.length}
            </span>
          </div>

          <div className="flex flex-col divide-y divide-white/[0.08]">
            {queue.map((item, idx) => (
              <div key={item.id} className="py-4 first:pt-1 last:pb-1">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#FF6B4A] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      {item.project ? (
                        <h3 className="font-display text-sm font-bold text-white truncate">
                          {item.project.product.name}
                        </h3>
                      ) : (
                        <span className="font-mono text-xs text-zinc-300 truncate">
                          {item.url}
                        </span>
                      )}
                    </div>

                    {item.project ? (
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-zinc-400">
                        <span>
                          {item.project.product.platform === 'shopee' ? 'Shopee' : 'TikTok Shop'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-[#FF6B4A] tabular-nums">
                          {item.project.product.priceText}
                        </span>
                        {item.project.product.commissionRateText ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-emerald-400 tabular-nums">
                              {item.project.product.commissionRateText}
                            </span>
                          </>
                        ) : null}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {item.project.targetDurationSec}s ({item.project.scenes.length} cảnh)
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {item.project.hookVariants?.length || 1} biến thể Hook
                        </span>
                      </div>
                    ) : null}

                    {item.project?.scenes[0] ? (
                      <p className="mt-1.5 text-xs text-zinc-300 line-clamp-1">
                        <strong className="text-zinc-200">Hook 3s:</strong>{' '}
                        {item.project.scenes[0].narration}
                      </p>
                    ) : null}

                    {item.error ? (
                      <p className="mt-1 text-xs text-red-400">{item.error}</p>
                    ) : null}
                  </div>

                  {/* Status / Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    {item.status === 'processing' ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FF6B4A]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        <span>Đang phân tích...</span>
                      </span>
                    ) : item.status === 'pending' ? (
                      <span className="text-xs text-zinc-500">Đang chờ</span>
                    ) : item.status === 'done' && item.project ? (
                      <>
                        <span className="hidden sm:inline-flex items-center gap-1 text-xs text-emerald-400 mr-1">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Sẵn sàng</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenProjectInStudio(item.project!)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 text-xs font-medium text-white hover:bg-white/[0.1] cursor-pointer whitespace-nowrap"
                        >
                          <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                          <span>Mở trong Studio</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenAndExportProject(item.project!)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#FF4D2E] px-3 text-xs font-semibold text-white hover:bg-[#FF6247] cursor-pointer whitespace-nowrap"
                        >
                          <Download className="h-3 w-3" aria-hidden="true" />
                          <span>Xuất video ngay</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
