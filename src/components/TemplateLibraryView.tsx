import type { VideoProject } from '../types/studio';
import { ArrowRight } from 'lucide-react';

interface TemplateLibraryViewProps {
  templates: VideoProject[];
  onUseTemplate: (project: VideoProject) => void;
}

export function TemplateLibraryView({ templates, onUseTemplate }: TemplateLibraryViewProps) {
  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 py-8 sm:px-6">
      <div className="mb-8 flex flex-col gap-2">
        <h1 className="font-display text-2xl font-bold tracking-tight text-white">
          Thư viện kịch bản mẫu Shopee &amp; TikTok Shop
        </h1>
        <p className="max-w-2xl text-sm text-zinc-400">
          Chọn một mẫu cấu trúc review tối ưu tỷ lệ chuyển đổi theo ngành hàng, mở trực tiếp trong
          Studio để thay link sản phẩm và xuất video 15–60 giây.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {templates.map((tpl) => {
          const cover = tpl.scenes[0]?.imageUrl || '';
          return (
            <article
              key={tpl.id}
              className="flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#13161D] transition-colors hover:border-white/[0.18]"
            >
              <div className="relative aspect-[9/14] w-full overflow-hidden bg-[#0B0D11]">
                {cover ? (
                  <img
                    src={cover}
                    alt={tpl.product.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : null}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0D11] via-transparent to-transparent" />
                <div className="absolute right-3 bottom-3 left-3">
                  <p className="font-mono text-xs text-[#FF6B4A] tabular-nums">
                    {tpl.targetDurationSec}s · {tpl.scenes.length} cảnh
                  </p>
                  <h2 className="mt-0.5 font-display text-sm font-bold text-white line-clamp-2">
                    {tpl.product.name}
                  </h2>
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between gap-4 p-4">
                <div className="flex flex-col gap-1.5 text-xs text-zinc-400">
                  <div className="flex items-center gap-1.5">
                    <span>{tpl.product.platform === 'shopee' ? 'Shopee' : 'TikTok Shop'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-zinc-200 tabular-nums">
                      {tpl.product.priceText}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{tpl.product.ratingText}</span>
                  </div>
                  <p className="line-clamp-2 leading-relaxed text-zinc-400">
                    {tpl.scenes[0]?.narration}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onUseTemplate(tpl)}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 text-xs font-semibold text-white transition-colors hover:border-[#FF4D2E] hover:bg-[#FF4D2E] cursor-pointer whitespace-nowrap"
                >
                  <span>Dùng mẫu này</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
