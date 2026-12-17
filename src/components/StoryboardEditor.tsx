import React, { useRef, useState } from 'react';
import { Check, Copy, ExternalLink, ImagePlus, Plus, Trash2 } from 'lucide-react';
import type { HookVariant, MotionPreset, SceneItem, VideoProject } from '../types/studio';
import { getSceneStartTime } from '../utils/timelineEngine';

interface StoryboardEditorProps {
  project: VideoProject;
  selectedSceneIndex: number;
  onSelectScene: (index: number) => void;
  onUpdateScene: (sceneId: string, patch: Partial<SceneItem>) => void;
  onSelectHookVariant: (hook: HookVariant) => void;
  onAddScene: () => void;
  onRemoveScene: (sceneId: string) => void;
  onReplaceSceneImage: (sceneId: string, file: File) => void;
  fullWidth?: boolean;
}

const MOTION_OPTIONS: Array<{ id: MotionPreset; label: string }> = [
  { id: 'zoom_in', label: 'Zoom vào chậm' },
  { id: 'zoom_out', label: 'Zoom ra toàn cảnh' },
  { id: 'pan_left', label: 'Lia máy sang trái' },
  { id: 'pan_right', label: 'Lia máy sang phải' },
  { id: 'spotlight', label: 'Nhấn cận cảnh' },
];

export function StoryboardEditor({
  project,
  selectedSceneIndex,
  onSelectScene,
  onUpdateScene,
  onSelectHookVariant,
  onAddScene,
  onRemoveScene,
  onReplaceSceneImage,
  fullWidth = false,
}: StoryboardEditorProps) {
  const replaceFileInputRef = useRef<HTMLInputElement>(null);
  const pendingSceneIdRef = useRef<string | null>(null);
  const [copiedField, setCopiedField] = useState<'caption' | 'comment' | null>(null);

  const handleOpenImagePicker = (sceneId: string) => {
    pendingSceneIdRef.current = sceneId;
    replaceFileInputRef.current?.click();
  };

  const handleCopyText = async (text: string, field: 'caption' | 'comment') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Fallback for restricted clipboard contexts
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    }
  };

  const seo = project.affiliateSeo;
  const fullPostCaption = seo
    ? `${seo.caption}\n\n${seo.hashtags.join(' ')}`
    : '';

  return (
    <section
      className={`flex flex-col bg-[#13161D] ${
        fullWidth
          ? 'mx-auto w-full max-w-[1140px] rounded-xl border border-white/[0.08] p-6'
          : 'border-t border-white/[0.08] p-4 sm:p-5 lg:border-t-0 lg:border-l'
      }`}
    >
      {/* Product Brief Header (Unboxed clean metadata, no pills) */}
      <div className="border-b border-white/[0.08] pb-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-white leading-snug">
              {project.product.name}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400">
              <span>{project.product.platform === 'shopee' ? 'Shopee' : 'TikTok Shop'}</span>
              <span aria-hidden="true">·</span>
              <span>{project.product.brand}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-[#FF6B4A] tabular-nums">
                {project.product.priceText}
              </span>
              {project.product.commissionRateText ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-emerald-400 tabular-nums">
                    {project.product.commissionRateText}
                  </span>
                </>
              ) : null}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{project.product.ratingText}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{project.product.soldText}</span>
            </div>
          </div>
          <a
            href={project.product.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Mở link sản phẩm gốc"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/[0.1] text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        {project.product.groundingSources && project.product.groundingSources.length > 0 ? (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500">
            <span>Nguồn tham khảo:</span>
            {project.product.groundingSources.slice(0, 3).map((src, idx) => (
              <a
                key={`${src.uri}-${idx}`}
                href={src.uri}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-white/20 underline-offset-2 hover:text-zinc-300 truncate max-w-[180px]"
              >
                {src.title}
              </a>
            ))}
          </div>
        ) : null}
      </div>

      {/* Director AI Hook Variants (A/B Test 3s Opening Hooks) */}
      {project.hookVariants && project.hookVariants.length > 0 ? (
        <div className="border-b border-white/[0.08] py-3.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-zinc-200">
              Đạo diễn AI: Biến thể Hook 3 giây đầu (A/B Test)
            </span>
            <span className="text-[11px] text-zinc-500">Chạm để đổi Cảnh 1</span>
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {project.hookVariants.map((hv, idx) => {
              const isActive =
                project.activeHookId === hv.id ||
                project.scenes[0]?.headline === hv.headline;
              return (
                <button
                  key={hv.id}
                  type="button"
                  onClick={() => onSelectHookVariant(hv)}
                  className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[#FF4D2E] bg-[#FF4D2E]/12 text-white'
                      : 'border-white/[0.08] bg-[#0B0D11] text-zinc-300 hover:border-white/[0.18]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#FF6B4A]">
                      Phương án {idx + 1} · {hv.styleLabel}
                    </span>
                    {isActive ? (
                      <span className="text-[10px] font-medium text-emerald-400">
                        Đang áp dụng
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-xs font-semibold text-white">{hv.headline}</p>
                  <p className="mt-0.5 text-[11px] text-zinc-400 line-clamp-1">{hv.narration}</p>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Storyboard Header */}
      <div className="mt-3.5 mb-2.5 flex items-center justify-between">
        <div>
          <h3 className="font-display text-sm font-semibold text-white">
            Kịch bản phân cảnh ({project.scenes.length} cảnh)
          </h3>
          <p className="text-xs text-zinc-500">
            Chỉnh sửa lời thoại, phụ đề hoặc chuyển động camera từng cảnh
          </p>
        </div>
        <button
          type="button"
          onClick={onAddScene}
          disabled={project.scenes.length >= 8}
          className="inline-flex h-8 items-center gap-1 rounded-md border border-white/[0.12] px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.06] disabled:opacity-40 cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Thêm cảnh</span>
        </button>
      </div>

      <input
        ref={replaceFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          const targetId = pendingSceneIdRef.current;
          if (file && targetId) {
            onReplaceSceneImage(targetId, file);
          }
          e.target.value = '';
        }}
      />

      {/* Scene List */}
      <div
        className={`flex flex-col divide-y divide-white/[0.08] ${
          fullWidth ? '' : 'max-h-[420px] overflow-y-auto pr-1'
        }`}
      >
        {project.scenes.map((scene, index) => {
          const isSelected = selectedSceneIndex === index;
          const startSec = getSceneStartTime(project.scenes, index);
          const endSec = Math.round((startSec + scene.durationSec) * 10) / 10;

          return (
            <div
              key={scene.id}
              className={`py-3.5 transition-colors ${isSelected ? 'bg-white/[0.025] -mx-2 px-2 rounded-lg' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectScene(index)}
                  className="flex items-center gap-2 text-left cursor-pointer group"
                >
                  <span className="font-mono text-xs font-semibold text-[#FF6B4A] tabular-nums">
                    {String(index + 1).padStart(2, '0')}.
                  </span>
                  <span className="text-sm font-semibold text-white group-hover:text-[#FF6B4A] transition-colors">
                    {scene.label}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                    {startSec.toFixed(1)}s – {endSec.toFixed(1)}s ({scene.durationSec.toFixed(1)}s)
                  </span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleOpenImagePicker(scene.id)}
                    aria-label={`Đổi ảnh nền cảnh ${index + 1}`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded border border-white/[0.08] text-zinc-400 hover:bg-white/[0.08] hover:text-white cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  {project.scenes.length > 2 ? (
                    <button
                      type="button"
                      onClick={() => onRemoveScene(scene.id)}
                      aria-label={`Xóa cảnh ${index + 1}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded border border-white/[0.08] text-zinc-400 hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="mt-2.5 grid grid-cols-[64px_1fr] gap-3">
                {/* 9:16 Thumbnail */}
                <button
                  type="button"
                  onClick={() => handleOpenImagePicker(scene.id)}
                  aria-label={`Chọn ảnh khác cho cảnh ${index + 1}`}
                  className="relative aspect-[9/16] w-16 overflow-hidden rounded-md border border-white/[0.1] bg-[#0B0D11] cursor-pointer group"
                >
                  {scene.imageUrl ? (
                    <img
                      src={scene.imageUrl}
                      alt={scene.headline}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[10px] text-zinc-500">
                      Ảnh
                    </div>
                  )}
                </button>

                {/* Editable Fields */}
                <div className="flex flex-col gap-2 min-w-0">
                  <input
                    type="text"
                    aria-label={`Tiêu đề cảnh ${index + 1}`}
                    value={scene.headline}
                    onFocus={() => onSelectScene(index)}
                    onChange={(e) => onUpdateScene(scene.id, { headline: e.target.value })}
                    placeholder="Tiêu đề hiển thị trên video"
                    className="h-8 w-full rounded-md border border-white/[0.1] bg-[#0B0D11] px-2.5 text-xs font-medium text-white focus:border-[#FF4D2E] focus:outline-none"
                  />

                  <textarea
                    rows={3}
                    aria-label={`Lời thoại cảnh ${index + 1}`}
                    value={scene.narration}
                    onFocus={() => onSelectScene(index)}
                    onChange={(e) => onUpdateScene(scene.id, { narration: e.target.value })}
                    placeholder="Lời thoại đọc review và phụ đề..."
                    className="w-full resize-none rounded-md border border-white/[0.1] bg-[#0B0D11] p-2 text-xs leading-relaxed text-zinc-200 focus:border-[#FF4D2E] focus:outline-none"
                  />

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      aria-label={`Điểm nhấn cảnh ${index + 1}`}
                      value={scene.callout}
                      onFocus={() => onSelectScene(index)}
                      onChange={(e) => onUpdateScene(scene.id, { callout: e.target.value })}
                      placeholder="Điểm nhấn ngắn"
                      className="h-8 w-full rounded-md border border-white/[0.08] bg-[#0B0D11] px-2 text-[11px] text-[#FF6B4A] focus:border-[#FF4D2E] focus:outline-none"
                    />
                    <select
                      aria-label={`Chuyển động camera cảnh ${index + 1}`}
                      value={scene.motion}
                      onFocus={() => onSelectScene(index)}
                      onChange={(e) =>
                        onUpdateScene(scene.id, { motion: e.target.value as MotionPreset })
                      }
                      className="h-8 w-full rounded-md border border-white/[0.1] bg-[#0B0D11] px-2 text-[11px] text-zinc-200 focus:border-[#FF4D2E] focus:outline-none"
                    >
                      {MOTION_OPTIONS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* SEO Affiliate Post & Pinned Link Pack */}
      {seo ? (
        <div className="mt-4 flex flex-col gap-2.5 border-t border-white/[0.08] pt-4">
          <div className="flex items-center justify-between">
            <h4 className="font-display text-xs font-bold text-white">
              Bộ đăng bài SEO Affiliate (TikTok / Reels / Shorts)
            </h4>
            <button
              type="button"
              onClick={() => handleCopyText(fullPostCaption, 'caption')}
              className="inline-flex h-7 items-center gap-1 rounded border border-white/[0.12] bg-white/[0.04] px-2 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.1] cursor-pointer whitespace-nowrap"
            >
              {copiedField === 'caption' ? (
                <>
                  <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                  <span className="text-emerald-400">Đã chép Caption</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  <span>Chép Caption + Hashtag</span>
                </>
              )}
            </button>
          </div>

          <div className="rounded-lg border border-white/[0.08] bg-[#0B0D11] p-2.5 text-xs text-zinc-300">
            <p className="leading-relaxed">{seo.caption}</p>
            <p className="mt-1.5 font-mono text-[11px] text-[#FF6B4A]">
              {seo.hashtags.join(' ')}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#0B0D11] p-2.5">
            <div className="min-w-0">
              <span className="text-[11px] font-medium text-zinc-400">
                Bình luận ghim gắn link Affiliate:
              </span>
              <p className="truncate text-xs text-zinc-200">{seo.pinnedComment}</p>
            </div>
            <button
              type="button"
              onClick={() => handleCopyText(seo.pinnedComment, 'comment')}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded border border-white/[0.12] bg-white/[0.04] px-2 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.1] cursor-pointer whitespace-nowrap"
            >
              {copiedField === 'comment' ? (
                <>
                  <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                  <span className="text-emerald-400">Đã chép</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  <span>Chép bình luận</span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
