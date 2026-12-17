import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Film,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import type { OmniVideoState, VideoProject } from '../types/studio';
import {
  OMNI_INITIAL_DURATION_PRESETS,
  OMNI_MAX_TOTAL_EXTENDED_SEC,
  parseOmniCurlOrInteractionInput,
  QUICK_OMNI_REFINEMENT_PRESETS,
  type OmniResolution,
} from '../utils/omniPromptBuilder';
import {
  formatTimecode,
  getActiveSceneState,
  getSceneStartTime,
  getTotalDuration,
} from '../utils/timelineEngine';
import {
  loadImageElement,
  renderFrameToCanvas,
  type LoadedImageMap,
} from '../utils/videoCompositor';

export type StageMode = 'canvas' | 'omni';

interface VideoPreviewStageProps {
  project: VideoProject;
  stageMode: StageMode;
  onStageModeChange: (mode: StageMode) => void;
  currentTimeSec: number;
  isPlaying: boolean;
  onTimeChange: (timeSec: number) => void;
  onTogglePlay: () => void;
  onRestart: () => void;
  onSelectScene: (index: number) => void;
  onGenerateVoiceover: () => void;
  onExportVideo: () => void;
  onCancelExport: () => void;
  isExporting: boolean;
  exportProgress: number;
  exportElapsedSec: number;
  exportError: string | null;
  omniState: OmniVideoState;
  omniElapsedSec: number;
  onUpdateOmniState: (patch: Partial<OmniVideoState>) => void;
  onResetOmniPrompt: () => void;
  onGenerateOmniVideo: () => void;
  onExtendOmniVideo: () => void;
  onEditOmniVideo: (instruction: string, customInteractionId?: string) => void;
  onCancelOmniVideo: () => void;
}

export function VideoPreviewStage({
  project,
  stageMode,
  onStageModeChange,
  currentTimeSec,
  isPlaying,
  onTimeChange,
  onTogglePlay,
  onRestart,
  onSelectScene,
  onGenerateVoiceover,
  onExportVideo,
  onCancelExport,
  isExporting,
  exportProgress,
  exportElapsedSec,
  exportError,
  omniState,
  omniElapsedSec,
  onUpdateOmniState,
  onResetOmniPrompt,
  onGenerateOmniVideo,
  onExtendOmniVideo,
  onEditOmniVideo,
  onCancelOmniVideo,
}: VideoPreviewStageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [imageMap, setImageMap] = useState<LoadedImageMap>({});
  const [isMuted, setIsMuted] = useState(false);
  const [editInstruction, setEditInstruction] = useState('');

  const totalDuration = getTotalDuration(project.scenes);
  const activeState = getActiveSceneState(project.scenes, currentTimeSec);
  const activeReferenceImage =
    activeState?.scene.imageUrl || project.scenes[0]?.imageUrl || project.product.imageUrls[0] || '';
  const hasHumanPresenter = Boolean(
    project.presenter &&
      project.presenter.layout !== 'product_only' &&
      project.presenter.imageUrl
  );

  // Preload scene images + presenter portrait for the current project
  useEffect(() => {
    let cancelled = false;
    const uniqueUrls = Array.from(
      new Set(
        [
          ...project.scenes.map((s) => s.imageUrl),
          project.presenter?.imageUrl || '',
        ].filter(Boolean)
      )
    );
    Promise.all(
      uniqueUrls.map(async (url) => [url, await loadImageElement(url)] as const)
    ).then((entries) => {
      if (cancelled) return;
      const next: LoadedImageMap = {};
      for (const [url, img] of entries) {
        if (img) next[url] = img;
      }
      setImageMap(next);
    });
    return () => {
      cancelled = true;
    };
  }, [project.scenes, project.presenter?.imageUrl]);

  // Draw canvas frame whenever state changes
  useEffect(() => {
    if (stageMode !== 'canvas') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderFrameToCanvas(ctx, canvas.width, canvas.height, project, currentTimeSec, imageMap);
  }, [stageMode, project, currentTimeSec, imageMap]);

  // Sync HTMLAudioElement with playback state
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !project.voiceoverUrl) return;
    audio.muted = isMuted;
    if (isPlaying && stageMode === 'canvas') {
      if (Math.abs(audio.currentTime - currentTimeSec) > 0.35 && currentTimeSec < audio.duration) {
        audio.currentTime = currentTimeSec;
      }
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [isPlaying, isMuted, stageMode, project.voiceoverUrl]);

  const handleScrubClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const nextTime = ratio * totalDuration;
    onTimeChange(nextTime);
    if (audioRef.current && project.voiceoverUrl && Number.isFinite(audioRef.current.duration)) {
      audioRef.current.currentTime = Math.min(audioRef.current.duration, nextTime);
    }
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = editInstruction.trim();
    if (!trimmed) return;
    const parsed = parseOmniCurlOrInteractionInput(trimmed);
    const effectiveInstruction = parsed.prompt || trimmed;
    const effectiveId = parsed.interactionId || omniState.interactionId;
    if (parsed.interactionId) {
      onUpdateOmniState({ interactionId: parsed.interactionId });
    }
    onEditOmniVideo(effectiveInstruction, effectiveId);
    setEditInstruction('');
  };

  const canExtend =
    omniState.status === 'completed' &&
    Boolean(omniState.interactionId) &&
    omniState.totalGeneratedSec < OMNI_MAX_TOTAL_EXTENDED_SEC;

  return (
    <section className="flex flex-col items-center justify-start gap-3 bg-[#0B0D11] px-4 py-3.5 sm:px-6 lg:sticky lg:top-16 lg:self-start">
      {/* Stage Mode Switcher & Product Meta Line */}
      <div className="flex w-full max-w-[540px] flex-col gap-2">
        <div
          role="tablist"
          aria-label="Chế độ dựng video"
          className="grid grid-cols-2 rounded-lg border border-white/[0.08] bg-[#13161D] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={stageMode === 'canvas'}
            data-testid="stage-mode-canvas"
            onClick={() => onStageModeChange('canvas')}
            className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              stageMode === 'canvas'
                ? 'bg-white text-[#0B0D11]'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Film className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Dựng nhanh 9:16</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={stageMode === 'omni'}
            data-testid="stage-mode-omni"
            onClick={() => onStageModeChange('omni')}
            className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              stageMode === 'omni'
                ? 'bg-[#FF4D2E] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>AI Video (Omni 1.2 Flash)</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-medium text-zinc-200 truncate">{project.product.name}</span>
          </div>
          <div className="flex items-center gap-2 font-mono tabular-nums shrink-0 text-zinc-400">
            {stageMode === 'canvas' ? (
              <>
                <span>9:16 HD</span>
                <span aria-hidden="true">·</span>
                <span>{totalDuration.toFixed(0)}s</span>
                <span aria-hidden="true">·</span>
                <span>{project.scenes.length} cảnh</span>
              </>
            ) : (
              <>
                <span>9:16 {omniState.resolution}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {omniState.status === 'completed'
                    ? `${omniState.totalGeneratedSec}s`
                    : `${omniState.durationSec}s`}
                </span>
                <span aria-hidden="true">·</span>
                <span>gemini-omni-1.2-flash</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Dominant Focal Anchor: 9:16 Vertical Preview Frame */}
      <div
        className={`relative flex w-full items-center justify-center ${
          stageMode === 'omni' ? 'max-w-[238px]' : 'max-w-[285px]'
        }`}
      >
        <div className="relative aspect-[9/16] w-full overflow-hidden rounded-2xl border border-white/[0.12] bg-[#13161D] shadow-2xl">
          {stageMode === 'canvas' ? (
            <>
              <canvas
                ref={canvasRef}
                width={540}
                height={960}
                data-testid="video-stage-canvas"
                className="h-full w-full block cursor-pointer"
                onClick={onTogglePlay}
              />

              {/* Exporting Overlay */}
              {isExporting ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B0D11]/88 px-6 text-center backdrop-blur-sm"
                >
                  <Loader2 className="h-8 w-8 animate-spin text-[#FF4D2E]" aria-hidden="true" />
                  <p className="mt-4 font-display text-base font-bold text-white">
                    Đang kết xuất video review...
                  </p>
                  <p className="mt-1 font-mono text-sm text-zinc-300 tabular-nums">
                    {exportProgress}% · {formatTimecode(exportElapsedSec)} / {formatTimecode(totalDuration)}
                  </p>
                  <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/[0.12]">
                    <div
                      className="h-full bg-[#FF4D2E] transition-all duration-150"
                      style={{ width: `${exportProgress}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={onCancelExport}
                    className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.16] px-3.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.08] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Hủy xuất</span>
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            <>
              {omniState.status === 'completed' && omniState.videoUrl ? (
                <video
                  key={omniState.videoUrl}
                  src={omniState.videoUrl}
                  controls
                  playsInline
                  loop
                  data-testid="omni-video-player"
                  className="h-full w-full object-cover bg-black"
                />
              ) : (
                <div className="relative h-full w-full bg-[#13161D]">
                  {hasHumanPresenter && project.presenter ? (
                    <>
                      <img
                        src={project.presenter.imageUrl}
                        alt={project.presenter.name}
                        className="h-full w-full object-cover opacity-90"
                      />
                      {activeReferenceImage ? (
                        <div className="absolute top-3 right-3 h-24 w-20 overflow-hidden rounded-xl border border-white/25 bg-[#0B0D11] shadow-xl">
                          <img
                            src={activeReferenceImage}
                            alt={project.product.name}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      ) : null}
                    </>
                  ) : activeReferenceImage ? (
                    <img
                      src={activeReferenceImage}
                      alt={project.product.name}
                      className="h-full w-full object-cover opacity-85"
                    />
                  ) : null}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B0D11] via-[#0B0D11]/88 to-transparent p-4">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-[#FF6247]">
                      {hasHumanPresenter && project.presenter
                        ? `Reviewer: ${project.presenter.name} + Ảnh sản phẩm`
                        : omniState.useReferenceImage
                        ? 'Khung hình mẫu (Image-to-Video)'
                        : 'Tạo từ mô tả (Text-to-Video)'}
                    </p>
                    <p className="mt-1 text-xs font-medium text-zinc-200 line-clamp-2">
                      {project.product.name}
                    </p>
                  </div>
                </div>
              )}

              {/* Omni Generating Overlay */}
              {omniState.status === 'generating' ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B0D11]/90 px-6 text-center backdrop-blur-sm"
                >
                  <Loader2 className="h-8 w-8 animate-spin text-[#FF4D2E]" aria-hidden="true" />
                  <p className="mt-4 font-display text-base font-bold text-white">
                    Đang tạo video AI...
                  </p>
                  <p className="mt-1 font-mono text-xs text-zinc-300 tabular-nums">
                    gemini-omni-1.2-flash · {omniElapsedSec}s
                  </p>
                  <p className="mt-2 text-xs text-zinc-400">
                    Đang xử lý video 9:16 ({omniState.resolution}). Quá trình này có thể mất 30–90 giây.
                  </p>
                  <button
                    type="button"
                    onClick={onCancelOmniVideo}
                    className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.16] px-3.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.08] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Hủy tạo</span>
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>

      {/* Hidden Audio Element for AI Voiceover Playback */}
      {project.voiceoverUrl ? (
        <audio ref={audioRef} src={project.voiceoverUrl} preload="auto" />
      ) : null}

      {/* Bottom Controls: Canvas Timeline OR Omni 1.2 Flash Controls */}
      {stageMode === 'canvas' ? (
        <div className="flex w-full max-w-[540px] flex-col gap-2.5 rounded-xl border border-white/[0.08] bg-[#13161D] p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Tạm dừng xem trước' : 'Phát xem trước'}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-white text-[#0B0D11] transition-colors hover:bg-zinc-200 cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                ) : (
                  <Play className="h-4 w-4 fill-current translate-x-0.5" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={onRestart}
                aria-label="Phát lại từ đầu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/[0.1] text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-white cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/[0.1] text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-white cursor-pointer"
              >
                {isMuted ? (
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>

            <div
              data-testid="timecode-readout"
              className="font-mono text-sm font-medium text-zinc-200 tabular-nums"
            >
              {formatTimecode(currentTimeSec)} <span className="text-zinc-500">/</span>{' '}
              {formatTimecode(totalDuration)}
            </div>
          </div>

          {/* Interactive Timeline Track */}
          <div className="flex flex-col gap-1.5">
            <div
              role="slider"
              tabIndex={0}
              aria-label="Thanh thời gian video"
              aria-valuemin={0}
              aria-valuemax={totalDuration}
              aria-valuenow={Math.round(currentTimeSec * 10) / 10}
              onClick={handleScrubClick}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') onTimeChange(Math.min(totalDuration, currentTimeSec + 1));
                if (e.key === 'ArrowLeft') onTimeChange(Math.max(0, currentTimeSec - 1));
              }}
              className="relative flex h-9 w-full cursor-pointer items-stretch gap-1 overflow-hidden rounded-lg bg-[#0B0D11] p-1"
            >
              {project.scenes.map((scene, idx) => {
                const widthPct = (scene.durationSec / Math.max(0.1, totalDuration)) * 100;
                const isCurrent = activeState?.activeIndex === idx;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectScene(idx);
                      onTimeChange(getSceneStartTime(project.scenes, idx));
                    }}
                    style={{ width: `${widthPct}%` }}
                    className={`flex items-center justify-between overflow-hidden rounded px-2 text-left text-[11px] font-medium transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-[#FF4D2E]/25 text-white border border-[#FF4D2E]/70'
                        : 'bg-white/[0.06] text-zinc-400 hover:bg-white/[0.1] hover:text-zinc-200'
                    }`}
                  >
                    <span className="truncate">{String(idx + 1).padStart(2, '0')}. {scene.label}</span>
                    <span className="ml-1 hidden font-mono text-[10px] opacity-80 sm:inline tabular-nums">
                      {scene.durationSec.toFixed(1)}s
                    </span>
                  </button>
                );
              })}

              {/* Playhead indicator line */}
              <div
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow"
                style={{ left: `${Math.min(100, (currentTimeSec / Math.max(0.1, totalDuration)) * 100)}%` }}
              />
            </div>
          </div>

          {/* Voiceover & Export Action Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-3">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <button
                type="button"
                onClick={onGenerateVoiceover}
                disabled={project.voiceoverStatus === 'generating'}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[0.12] bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {project.voiceoverStatus === 'generating' ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Đang tạo giọng AI...</span>
                  </>
                ) : (
                  <span>
                    {project.voiceoverStatus === 'ready'
                      ? 'Tạo lại giọng đọc AI'
                      : 'Tạo giọng đọc AI (Tiếng Việt)'}
                  </span>
                )}
              </button>
              {project.voiceoverStatus === 'ready' ? (
                <span className="text-emerald-400">Đã sẵn sàng</span>
              ) : project.voiceoverStatus === 'error' ? (
                <span className="text-red-400">{project.voiceoverError || 'Lỗi tạo giọng'}</span>
              ) : null}
            </div>

            <button
              type="button"
              onClick={onExportVideo}
              disabled={isExporting}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#FF4D2E] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#FF6247] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tải xuống video HD</span>
            </button>
          </div>

          {exportError ? (
            <p role="alert" className="text-xs text-red-400">
              {exportError}
            </p>
          ) : null}
        </div>
      ) : (
        <div
          data-testid="omni-controls-panel"
          className="flex w-full max-w-[540px] flex-col gap-2.5 rounded-xl border border-white/[0.08] bg-[#13161D] p-3.5"
        >
          {/* Prompt Header & Textarea */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="omni-prompt-input"
                className="text-xs font-semibold text-zinc-200"
              >
                Mô tả cảnh quay (gemini-omni-1.2-flash)
              </label>
              <button
                type="button"
                onClick={onResetOmniPrompt}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-white cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Tự viết lại từ kịch bản</span>
              </button>
            </div>
            <textarea
              id="omni-prompt-input"
              data-testid="omni-prompt-input"
              rows={3}
              value={omniState.prompt}
              onChange={(e) => {
                const rawVal = e.target.value;
                const parsed = parseOmniCurlOrInteractionInput(rawVal);
                if (parsed.interactionId && parsed.prompt) {
                  onUpdateOmniState({
                    interactionId: parsed.interactionId,
                    prompt: parsed.prompt,
                  });
                  setEditInstruction(parsed.prompt);
                  return;
                }
                onUpdateOmniState({ prompt: rawVal });
              }}
              placeholder="Mô tả góc quay, ánh sáng, chuyển động sản phẩm (hoặc dán lệnh curl CreateInteractionStream)..."
              className="w-full resize-none rounded-lg border border-white/[0.1] bg-[#0B0D11] px-3 py-2 text-xs leading-relaxed text-zinc-200 placeholder:text-zinc-500 focus:border-[#FF4D2E] focus:outline-none"
            />
          </div>

          {/* Duration, Resolution & Reference Image Settings */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-zinc-400 mr-1">Độ dài:</span>
              {OMNI_INITIAL_DURATION_PRESETS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onUpdateOmniState({ durationSec: sec })}
                  className={`h-7 rounded-md px-2 font-mono text-xs tabular-nums transition-colors cursor-pointer ${
                    omniState.durationSec === sec
                      ? 'bg-white text-[#0B0D11] font-semibold'
                      : 'border border-white/[0.1] bg-[#0B0D11] text-zinc-300 hover:border-white/[0.25]'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="omni-resolution-select" className="text-[11px] text-zinc-400">
                Độ phân giải:
              </label>
              <select
                id="omni-resolution-select"
                value={omniState.resolution}
                onChange={(e) =>
                  onUpdateOmniState({ resolution: e.target.value as OmniResolution })
                }
                className="h-7 rounded-md border border-white/[0.1] bg-[#0B0D11] px-2 font-mono text-xs text-zinc-200 focus:border-[#FF4D2E] focus:outline-none"
              >
                <option value="360p">360p</option>
                <option value="720p">720p</option>
                <option value="1080p">1080p</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-2.5">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={omniState.useReferenceImage}
                onChange={(e) => onUpdateOmniState({ useReferenceImage: e.target.checked })}
                className="h-3.5 w-3.5 accent-[#FF4D2E] cursor-pointer"
              />
              <span>
                {hasHumanPresenter
                  ? 'Khóa đồng nhất ảnh Reviewer + sản phẩm gốc'
                  : 'Khóa đồng nhất theo ảnh sản phẩm gốc'}
              </span>
            </label>

            <button
              type="button"
              data-testid="omni-generate-btn"
              onClick={onGenerateOmniVideo}
              disabled={omniState.status === 'generating' || !omniState.prompt.trim()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#FF4D2E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#FF6247] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              {omniState.status === 'generating' ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Đang tạo video...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tạo video với gemini-omni-1.2-flash</span>
                </>
              )}
            </button>
          </div>

          {/* Multi-turn Consistency Refinement & Interaction Session Bar (Always Available) */}
          <div
            data-testid="omni-multiturn-panel"
            className="flex flex-col gap-2 rounded-lg border border-white/[0.08] bg-[#0B0D11] p-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-zinc-200">
                Tinh chỉnh đồng nhất &amp; Multi-turn (Interaction Stream)
              </span>
              {omniState.interactionId ? (
                <span
                  data-testid="active-interaction-badge"
                  className="max-w-[210px] truncate rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300"
                  title={omniState.interactionId}
                >
                  Phiên: {omniState.interactionId.slice(0, 22)}...
                </span>
              ) : null}
            </div>

            {/* Quick 1-click consistency & refinement presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_OMNI_REFINEMENT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`omni-preset-${preset.id}`}
                  onClick={() => setEditInstruction(preset.instruction)}
                  className="rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:border-[#FF4D2E]/50 hover:bg-[#FF4D2E]/15 hover:text-white cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Optional previous_interaction_id input (supports v1_... or pasted curl) */}
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="omni-interaction-id-input"
                className="shrink-0 font-mono text-[10px] text-zinc-400"
              >
                Mã phiên (v1_...):
              </label>
              <input
                id="omni-interaction-id-input"
                data-testid="omni-interaction-id-input"
                type="text"
                value={omniState.interactionId || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  const parsed = parseOmniCurlOrInteractionInput(val);
                  if (parsed.interactionId) {
                    onUpdateOmniState({ interactionId: parsed.interactionId });
                    if (parsed.prompt) {
                      setEditInstruction(parsed.prompt);
                    }
                    return;
                  }
                  onUpdateOmniState({ interactionId: val.trim() || undefined });
                }}
                placeholder="Tùy chọn: v1_ChZNOWNTYTV... hoặc dán curl"
                className="h-7 flex-1 rounded border border-white/[0.08] bg-[#13161D] px-2 font-mono text-[11px] text-zinc-200 placeholder:text-zinc-600 focus:border-[#FF4D2E] focus:outline-none"
              />
            </div>

            <form onSubmit={handleEditSubmit} className="flex items-center gap-1.5">
              <input
                type="text"
                data-testid="omni-multiturn-input"
                value={editInstruction}
                onChange={(e) => {
                  const val = e.target.value;
                  const parsed = parseOmniCurlOrInteractionInput(val);
                  if (parsed.interactionId && parsed.prompt) {
                    onUpdateOmniState({ interactionId: parsed.interactionId });
                    setEditInstruction(parsed.prompt);
                    return;
                  }
                  setEditInstruction(val);
                }}
                placeholder='VD: "hình ảnh bàn phím chưa đồng nhất" (hoặc dán lệnh curl)...'
                className="h-8 flex-1 rounded-md border border-white/[0.12] bg-[#13161D] px-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#FF4D2E] focus:outline-none"
              />
              <button
                type="submit"
                data-testid="omni-multiturn-submit-btn"
                disabled={omniState.status === 'generating' || !editInstruction.trim()}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-[#FF4D2E]/50 bg-[#FF4D2E]/20 px-3 text-xs font-semibold text-white transition-colors hover:bg-[#FF4D2E] disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sửa đồng nhất</span>
              </button>
            </form>
          </div>

          {/* Post-Generation Actions: Download & Extend (+8s) */}
          {omniState.status === 'completed' && omniState.videoUrl ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-2.5">
              <a
                href={omniState.videoUrl}
                download={`reelio-omni-${project.product.platform}-${omniState.totalGeneratedSec}s.mp4`}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-white px-3 text-xs font-semibold text-[#0B0D11] hover:bg-zinc-200 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tải xuống MP4</span>
              </a>

              <button
                type="button"
                onClick={onExtendOmniVideo}
                disabled={!canExtend}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[0.14] bg-white/[0.05] px-3 text-xs font-medium text-zinc-100 hover:bg-white/[0.1] disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Mở rộng thêm +8s ({omniState.totalGeneratedSec}/{OMNI_MAX_TOTAL_EXTENDED_SEC}s)
                </span>
              </button>
            </div>
          ) : null}

          {/* Error Feedback with Quick Recovery Actions */}
          {omniState.status === 'error' && omniState.error ? (
            <div
              role="alert"
              data-testid="omni-error-alert"
              className="flex flex-col gap-2 rounded-lg border border-red-500/30 bg-red-950/35 px-3 py-2.5 text-xs leading-relaxed text-red-200"
            >
              <p>{omniState.error}</p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={onGenerateOmniVideo}
                  className="inline-flex h-7 items-center gap-1.5 rounded-md bg-[#FF4D2E] px-2.5 text-xs font-semibold text-white hover:bg-[#FF6247] cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  <span>Thử lại ngay</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStageModeChange('canvas')}
                  className="inline-flex h-7 items-center gap-1.5 rounded-md border border-white/20 bg-white/10 px-2.5 text-xs font-medium text-white hover:bg-white/15 cursor-pointer whitespace-nowrap"
                >
                  <Film className="h-3 w-3" aria-hidden="true" />
                  <span>Chuyển sang Dựng nhanh 9:16 (Có người thật)</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
