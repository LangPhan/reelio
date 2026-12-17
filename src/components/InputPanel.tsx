import React, { useRef } from 'react';
import {
  CheckCircle2,
  ImageDown,
  Layers,
  Link2,
  Loader2,
  Upload,
  UserPlus,
  Wand2,
} from 'lucide-react';
import type {
  MusicTrack,
  PresenterConfig,
  PresenterLayout,
  PresenterProfile,
  ReviewTone,
  ScriptFramework,
  VoiceOption,
} from '../types/studio';
import { DURATION_PRESETS, MAX_VIDEO_DURATION, MIN_VIDEO_DURATION } from '../utils/timelineEngine';
import { QUICK_SAMPLE_LINKS, REVIEWER_CHARACTERS } from '../data/demoProjects';
import { validateProductLink } from '../utils/linkParser';

interface InputPanelProps {
  productUrl: string;
  onProductUrlChange: (value: string) => void;
  onExtractImagesFromUrl: (urlOverride?: string) => void;
  isExtractingImages: boolean;
  extractedImageUrls: string[];
  onSelectExtractedImageForActiveScene: (imageUrl: string) => void;
  affiliateUrl: string;
  onAffiliateUrlChange: (value: string) => void;
  durationSec: number;
  onDurationChange: (seconds: number) => void;
  tone: ReviewTone;
  onToneChange: (tone: ReviewTone) => void;
  framework: ScriptFramework;
  onFrameworkChange: (framework: ScriptFramework) => void;
  presenter: PresenterConfig;
  onSelectPresenterCharacter: (profile: PresenterProfile) => void;
  onChangePresenterLayout: (layout: PresenterLayout) => void;
  onUploadPresenterImage: (file: File) => void;
  voice: VoiceOption;
  onVoiceChange: (voice: VoiceOption) => void;
  music: MusicTrack;
  onMusicChange: (music: MusicTrack) => void;
  showSubtitles: boolean;
  onToggleSubtitles: (checked: boolean) => void;
  showPriceOverlay: boolean;
  onTogglePriceOverlay: (checked: boolean) => void;
  isGenerating: boolean;
  generationStage: string;
  generationStepIndex: number;
  errorMessage: string | null;
  onSubmitAnalyze: (e: React.FormEvent) => void;
  onQuickLoadDemo: (projectId: string) => void;
  onUploadProductImages: (files: FileList) => void;
  onOpenBatchMode: () => void;
}

const TONE_OPTIONS: Array<{ id: ReviewTone; label: string }> = [
  { id: 'review_chan_that', label: 'Chân thật' },
  { id: 'san_sale_nhanh', label: 'Săn sale nhanh' },
  { id: 'unboxing_sang_trong', label: 'Sang trọng' },
  { id: 'so_sanh_chuyen_sau', label: 'Đánh giá sâu' },
];

const FRAMEWORK_OPTIONS: Array<{ id: ScriptFramework; label: string; desc: string }> = [
  { id: 'PAS', label: 'PAS', desc: 'Nỗi đau → Giải pháp' },
  { id: 'AIDA', label: 'AIDA', desc: 'Thu hút → Chốt đơn' },
  { id: 'HOOK_STORY_OFFER', label: 'Hook-Offer', desc: 'Bắt trend → Tung deal' },
];

const VOICE_OPTIONS: Array<{ id: VoiceOption; label: string }> = [
  { id: 'Kore', label: 'Kore — Nữ tự nhiên' },
  { id: 'Zephyr', label: 'Zephyr — Nữ trẻ trung' },
  { id: 'Puck', label: 'Puck — Nam năng động' },
  { id: 'Fenrir', label: 'Fenrir — Nam trầm ấm' },
];

const MUSIC_OPTIONS: Array<{ id: MusicTrack; label: string }> = [
  { id: 'lofi_chill', label: 'Lofi ấm áp' },
  { id: 'upbeat_shop', label: 'Upbeat TikTok' },
  { id: 'minimal_tech', label: 'Minimal Studio' },
  { id: 'none', label: 'Không nhạc nền' },
];

const AGENT_PIPELINE_STEPS = [
  '01. Trích xuất dữ liệu & hình ảnh từ link sàn',
  '02. Đạo diễn AI phân tích USP & chia phân cảnh',
  '03. Tạo 3 biến thể Hook 3s & Caption SEO Affiliate',
  '04. Tổng hợp giọng đọc AI tiếng Việt & dựng 9:16',
];

const PRESENTER_LAYOUT_OPTIONS: Array<{ id: PresenterLayout; label: string }> = [
  { id: 'split_host', label: 'Người dẫn + Cận cảnh' },
  { id: 'pip_corner', label: 'PiP góc màn hình' },
  { id: 'full_host', label: 'Người dẫn toàn cảnh' },
  { id: 'product_only', label: 'Chỉ sản phẩm' },
];

export function InputPanel({
  productUrl,
  onProductUrlChange,
  onExtractImagesFromUrl,
  isExtractingImages,
  extractedImageUrls,
  onSelectExtractedImageForActiveScene,
  affiliateUrl,
  onAffiliateUrlChange,
  durationSec,
  onDurationChange,
  tone,
  onToneChange,
  framework,
  onFrameworkChange,
  presenter,
  onSelectPresenterCharacter,
  onChangePresenterLayout,
  onUploadPresenterImage,
  voice,
  onVoiceChange,
  music,
  onMusicChange,
  showSubtitles,
  onToggleSubtitles,
  showPriceOverlay,
  onTogglePriceOverlay,
  isGenerating,
  generationStage,
  generationStepIndex,
  errorMessage,
  onSubmitAnalyze,
  onQuickLoadDemo,
  onUploadProductImages,
  onOpenBatchMode,
}: InputPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const presenterInputRef = useRef<HTMLInputElement>(null);
  const liveLinkCheck = productUrl.trim() ? validateProductLink(productUrl) : null;
  const hasRealProxiedImages = extractedImageUrls.some((u) => u.startsWith('/api/proxy-image'));

  return (
    <aside className="flex flex-col gap-3.5 border-b border-white/[0.08] bg-[#13161D] p-4 sm:p-5 lg:border-r lg:border-b-0">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="font-display text-lg font-bold tracking-tight text-white">
            AI Affiliate Video Studio
          </h1>
          <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
            Dán link sản phẩm Shopee hoặc TikTok Shop, tự động lấy ảnh sản phẩm thực tế, chia cảnh,
            lồng tiếng Việt và xuất video 15–60 giây.
          </p>
        </div>
      </div>

      <form onSubmit={onSubmitAnalyze} className="flex flex-col gap-3" noValidate>
        {/* URL Paste Input */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="product-url-input" className="text-xs font-medium text-zinc-200">
              Link sản phẩm Shopee / TikTok Shop
            </label>
            {liveLinkCheck?.valid && liveLinkCheck.platform ? (
              <span className="text-xs font-medium text-emerald-400">
                {liveLinkCheck.platform === 'shopee' ? 'Shopee' : 'TikTok Shop'}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Link2
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500"
                aria-hidden="true"
              />
              <input
                id="product-url-input"
                type="url"
                value={productUrl}
                onChange={(e) => onProductUrlChange(e.target.value)}
                onPaste={(e) => {
                  const pasted = e.clipboardData?.getData('text')?.trim();
                  if (pasted) {
                    const check = validateProductLink(pasted);
                    if (check.valid && check.normalizedUrl) {
                      window.setTimeout(() => {
                        onExtractImagesFromUrl(pasted);
                      }, 60);
                    }
                  }
                }}
                placeholder="https://shopee.vn/... hoặc https://vt.tiktok.com/..."
                className="h-9 w-full rounded-lg border border-white/[0.12] bg-[#0B0D11] pr-3 pl-9 text-xs text-white placeholder:text-zinc-500 transition-colors focus:border-[#FF4D2E] focus:outline-none focus:ring-2 focus:ring-[#FF4D2E]/25"
                aria-invalid={Boolean(errorMessage)}
                aria-describedby={errorMessage ? 'url-error-message' : undefined}
              />
            </div>

            <button
              type="button"
              data-testid="extract-link-images-btn"
              disabled={isExtractingImages || isGenerating}
              onClick={() => onExtractImagesFromUrl()}
              title="Trích xuất trực tiếp bộ ảnh sản phẩm gốc từ link Shopee / TikTok Shop"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#FF4D2E]/40 bg-[#FF4D2E]/15 px-2.5 text-xs font-semibold text-[#FF6B4A] transition-colors hover:border-[#FF4D2E] hover:bg-[#FF4D2E]/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {isExtractingImages ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Đang lấy ảnh...</span>
                </>
              ) : (
                <>
                  <ImageDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Lấy ảnh từ link</span>
                </>
              )}
            </button>
          </div>

          {errorMessage ? (
            <p
              id="url-error-message"
              role="alert"
              className="text-xs leading-relaxed text-red-400"
            >
              {errorMessage}
            </p>
          ) : null}

          {/* Extracted Shopee / Product Images Preview Strip */}
          {extractedImageUrls.length > 0 ? (
            <div
              data-testid="extracted-images-strip"
              className="mt-1 flex flex-col gap-1.5 rounded-lg border border-white/[0.08] bg-[#0B0D11] p-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-zinc-300">
                  {hasRealProxiedImages
                    ? `Đã lấy ${extractedImageUrls.length} ảnh gốc từ link sàn`
                    : `Bộ ảnh sản phẩm (${extractedImageUrls.length} ảnh)`}
                </span>
                <span className="text-[10px] text-zinc-500">Bấm ảnh để gán vào cảnh</span>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {extractedImageUrls.slice(0, 6).map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    data-testid={`extracted-product-thumb-${idx}`}
                    onClick={() => onSelectExtractedImageForActiveScene(imgUrl)}
                    className="group relative h-11 w-11 shrink-0 overflow-hidden rounded-md border border-white/[0.14] bg-zinc-900 transition-transform hover:scale-105 hover:border-[#FF4D2E] cursor-pointer"
                    title={`Gán ảnh #${idx + 1} vào phân cảnh đang chọn`}
                  >
                    <img
                      src={imgUrl}
                      alt={`Ảnh sản phẩm ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute right-0.5 bottom-0.5 rounded bg-black/75 px-1 font-mono text-[9px] font-semibold text-white">
                      #{idx + 1}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-zinc-500">Mẫu nhanh:</span>
            {QUICK_SAMPLE_LINKS.map((sample) => (
              <button
                key={sample.projectId}
                type="button"
                onClick={() => onQuickLoadDemo(sample.projectId)}
                className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:border-white/[0.18] hover:bg-white/[0.07] hover:text-white cursor-pointer whitespace-nowrap"
              >
                {sample.label}
              </button>
            ))}
          </div>

          {/* Optional Affiliate Tracking Shortlink */}
          <div className="mt-1 flex flex-col gap-1">
            <label htmlFor="affiliate-url-input" className="text-[11px] font-medium text-zinc-400">
              Link Affiliate rút gọn để gắn bình luận (tùy chọn)
            </label>
            <input
              id="affiliate-url-input"
              type="url"
              value={affiliateUrl}
              onChange={(e) => onAffiliateUrlChange(e.target.value)}
              placeholder="VD: https://s.shopee.vn/xyz hoặc https://vt.tiktok.com/..."
              className="h-8 w-full rounded-lg border border-white/[0.08] bg-[#0B0D11] px-2.5 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-[#FF4D2E] focus:outline-none"
            />
          </div>
        </div>

        {/* Duration Selector: 15s to 60s */}
        <div className="flex flex-col gap-1.5 border-t border-white/[0.08] pt-3">
          <div className="flex items-baseline justify-between">
            <label htmlFor="duration-slider" className="text-xs font-medium text-zinc-200">
              Thời lượng video
            </label>
            <span
              data-testid="duration-readout"
              className="font-mono text-sm font-semibold text-white tabular-nums"
            >
              {durationSec} giây
            </span>
          </div>

          <div
            role="group"
            aria-label="Mốc thời lượng nhanh"
            className="grid grid-cols-5 gap-1 rounded-lg bg-[#0B0D11] p-1 border border-white/[0.08]"
          >
            {DURATION_PRESETS.map((preset) => {
              const active = durationSec === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onDurationChange(preset)}
                  className={`h-7 rounded-md font-mono text-xs font-medium transition-colors tabular-nums cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#FF4D2E] text-white'
                      : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200'
                  }`}
                >
                  {preset}s
                </button>
              );
            })}
          </div>

          <div>
            <input
              id="duration-slider"
              type="range"
              min={MIN_VIDEO_DURATION}
              max={MAX_VIDEO_DURATION}
              step={1}
              value={durationSec}
              onChange={(e) => onDurationChange(Number(e.target.value))}
              className="studio-slider w-full"
            />
            <div className="flex justify-between font-mono text-[10px] text-zinc-500 tabular-nums">
              <span>15s</span>
              <span>30s</span>
              <span>45s</span>
              <span>60s</span>
            </div>
          </div>
        </div>

        {/* Human Reviewer Character & Layout Selector */}
        <div
          data-testid="presenter-selector-section"
          className="flex flex-col gap-2 border-t border-white/[0.08] pt-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-200">
              Nhân vật Reviewer (Người thật)
            </span>
            <input
              ref={presenterInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onUploadPresenterImage(file);
                  e.target.value = '';
                }
              }}
            />
            <button
              type="button"
              data-testid="upload-custom-presenter-btn"
              onClick={() => presenterInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-md border border-white/[0.12] bg-white/[0.04] px-2 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:border-white/[0.24] hover:bg-white/[0.08] hover:text-white cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="h-3 w-3 shrink-0 text-[#FF6B4A]" aria-hidden="true" />
              <span>Tải ảnh nhân vật</span>
            </button>
          </div>

          {/* 3 Built-in Vietnamese KOC Characters + Custom Active Card */}
          <div className="grid grid-cols-3 gap-1.5">
            {REVIEWER_CHARACTERS.map((char) => {
              const isSelected =
                presenter.layout !== 'product_only' && presenter.characterId === char.id;
              return (
                <button
                  key={char.id}
                  type="button"
                  data-testid={`presenter-card-${char.id}`}
                  onClick={() => onSelectPresenterCharacter(char)}
                  className={`flex items-center gap-1.5 rounded-lg border px-1.5 py-1.5 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#FF4D2E] bg-[#FF4D2E]/15 text-white'
                      : 'border-white/[0.08] bg-[#0B0D11] text-zinc-300 hover:border-white/[0.18]'
                  }`}
                >
                  <img
                    src={char.imageUrl}
                    alt={char.name}
                    className="h-8 w-8 shrink-0 rounded-md object-cover border border-white/[0.12]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold leading-tight text-white whitespace-nowrap">
                      {char.name}
                    </p>
                    <p className="truncate text-[10px] leading-tight text-zinc-400 mt-0.5">
                      {char.roleLabel}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {presenter.characterId === 'custom' && presenter.imageUrl ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[#FF4D2E] bg-[#FF4D2E]/15 px-2.5 py-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={presenter.imageUrl}
                  alt={presenter.name}
                  className="h-8 w-8 shrink-0 rounded-md object-cover border border-white/[0.2]"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white">{presenter.name}</p>
                  <p className="truncate text-[10px] text-zinc-300">Ảnh nhân vật tải lên</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => presenterInputRef.current?.click()}
                className="text-[11px] font-medium text-white underline underline-offset-2 cursor-pointer whitespace-nowrap"
              >
                Đổi ảnh
              </button>
            </div>
          ) : null}

          {/* Presenter Layout Mode Buttons */}
          <div className="grid grid-cols-2 gap-1.5">
            {PRESENTER_LAYOUT_OPTIONS.map((opt) => {
              const active = presenter.layout === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`presenter-layout-${opt.id}`}
                  onClick={() => onChangePresenterLayout(opt.id)}
                  className={`h-7 rounded-md border px-2 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-white/40 bg-white text-[#0B0D11] font-semibold'
                      : 'border-white/[0.08] bg-[#0B0D11] text-zinc-400 hover:border-white/[0.18] hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Director AI Script Framework + Review Tone */}
        <div className="flex flex-col gap-2 border-t border-white/[0.08] pt-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-200">Công thức Đạo diễn AI</span>
            <span className="text-[11px] text-zinc-500">Chuẩn chuyển đổi Affiliate</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {FRAMEWORK_OPTIONS.map((fw) => {
              const active = framework === fw.id;
              return (
                <button
                  key={fw.id}
                  type="button"
                  onClick={() => onFrameworkChange(fw.id)}
                  className={`flex flex-col items-start rounded-lg border px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#FF4D2E] bg-[#FF4D2E]/15 text-white'
                      : 'border-white/[0.08] bg-[#0B0D11] text-zinc-400 hover:border-white/[0.16] hover:text-zinc-200'
                  }`}
                >
                  <span className="text-xs font-semibold whitespace-nowrap">{fw.label}</span>
                  <span className="text-[10px] text-zinc-400 truncate w-full">{fw.desc}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            {TONE_OPTIONS.map((item) => {
              const active = tone === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onToneChange(item.id)}
                  className={`h-7 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-[#FF4D2E] bg-[#FF4D2E]/15 text-white'
                      : 'border-white/[0.08] bg-[#0B0D11] text-zinc-400 hover:border-white/[0.16] hover:text-zinc-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Voice & Music Selects */}
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <label htmlFor="voice-select" className="text-[11px] font-medium text-zinc-400">
              Giọng đọc AI
            </label>
            <select
              id="voice-select"
              value={voice}
              onChange={(e) => onVoiceChange(e.target.value as VoiceOption)}
              className="h-8 rounded-lg border border-white/[0.1] bg-[#0B0D11] px-2 text-xs text-zinc-100 focus:border-[#FF4D2E] focus:outline-none"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="music-select" className="text-[11px] font-medium text-zinc-400">
              Nhạc nền
            </label>
            <select
              id="music-select"
              value={music}
              onChange={(e) => onMusicChange(e.target.value as MusicTrack)}
              className="h-8 rounded-lg border border-white/[0.1] bg-[#0B0D11] px-2 text-xs text-zinc-100 focus:border-[#FF4D2E] focus:outline-none"
            >
              {MUSIC_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Overlay Toggles */}
        <div className="grid grid-cols-2 gap-2 border-t border-white/[0.08] pt-2.5">
          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showSubtitles}
              onChange={(e) => onToggleSubtitles(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#FF4D2E]"
            />
            <span>Phụ đề tiếng Việt</span>
          </label>
          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showPriceOverlay}
              onChange={(e) => onTogglePriceOverlay(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#FF4D2E]"
            />
            <span>Thẻ giá &amp; giỏ</span>
          </label>
        </div>

        {/* Live AI Agent Pipeline Proof-of-Work Stepper when generating */}
        {isGenerating ? (
          <div className="flex flex-col gap-1.5 rounded-lg border border-[#FF4D2E]/30 bg-[#0B0D11] p-3">
            <span className="text-[11px] font-semibold text-[#FF6B4A]">
              Tiến trình AI Affiliate Agent:
            </span>
            {AGENT_PIPELINE_STEPS.map((stepText, idx) => {
              const done = idx < generationStepIndex;
              const current = idx === generationStepIndex;
              return (
                <div
                  key={stepText}
                  className={`flex items-center gap-2 text-xs ${
                    done
                      ? 'text-emerald-400'
                      : current
                      ? 'font-medium text-white'
                      : 'text-zinc-500'
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : current ? (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#FF4D2E]" aria-hidden="true" />
                  ) : (
                    <span className="h-3.5 w-3.5 shrink-0 text-center font-mono text-[10px]">·</span>
                  )}
                  <span className="truncate">{stepText}</span>
                </div>
              );
            })}
          </div>
        ) : null}

        {/* Submit Primary Generate Button */}
        <div className="flex flex-col gap-2 pt-1">
          <button
            type="submit"
            disabled={isGenerating}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#FF4D2E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#FF6247] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{generationStage || 'Đạo diễn AI đang dựng...'}</span>
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4" aria-hidden="true" />
                <span>Phân tích link &amp; Dựng video AI</span>
              </>
            )}
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onUploadProductImages(e.target.files);
                  e.target.value = '';
                }
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] bg-transparent px-2.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/[0.24] hover:bg-white/[0.04] hover:text-white cursor-pointer whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Tải ảnh sản phẩm</span>
            </button>

            <button
              type="button"
              onClick={onOpenBatchMode}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] bg-transparent px-2.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/[0.24] hover:bg-white/[0.04] hover:text-white cursor-pointer whitespace-nowrap"
            >
              <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Tạo hàng loạt</span>
            </button>
          </div>
        </div>
      </form>
    </aside>
  );
}
