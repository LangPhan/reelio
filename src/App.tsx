import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { InputPanel } from './components/InputPanel';
import { VideoPreviewStage, type StageMode } from './components/VideoPreviewStage';
import { StoryboardEditor } from './components/StoryboardEditor';
import { BatchAffiliateView } from './components/BatchAffiliateView';
import { TemplateLibraryView } from './components/TemplateLibraryView';
import { ExportHistoryView } from './components/ExportHistoryView';
import { StudioSettingsModal } from './components/StudioSettingsModal';
import {
  DEMO_PROJECTS,
  getCategoryFallbackImages,
  getDefaultPresenterForCategory,
  REVIEWER_CHARACTERS,
} from './data/demoProjects';
import type {
  AffiliateSeoPack,
  ExportedVideo,
  HookVariant,
  MusicTrack,
  OmniVideoState,
  PresenterConfig,
  PresenterLayout,
  PresenterProfile,
  ProductProfile,
  ReviewTone,
  SceneItem,
  ScriptFramework,
  StudioView,
  VideoProject,
  VoiceOption,
} from './types/studio';
import { validateProductLink } from './utils/linkParser';
import {
  buildOmniConsistencyEditPrompt,
  buildOmniExtensionPrompt,
  buildOmniVideoPrompt,
  OMNI_MAX_TOTAL_EXTENDED_SEC,
  parseOmniCurlOrInteractionInput,
} from './utils/omniPromptBuilder';
import {
  clampDuration,
  getActiveSceneState,
  getSceneStartTime,
  getTotalDuration,
  rebalanceSceneDurations,
} from './utils/timelineEngine';
import { exportReviewVideo } from './utils/videoCompositor';

function base64ToAudioBlobUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

function createDefaultOmniState(proj: VideoProject): OmniVideoState {
  return {
    status: 'idle',
    durationSec: 8,
    totalGeneratedSec: 0,
    resolution: '720p',
    prompt: buildOmniVideoPrompt(proj),
    useReferenceImage: true,
  };
}

async function blobUrlToBase64(
  blobUrl: string
): Promise<{ base64: string; mimeType: string } | null> {
  try {
    const resp = await fetch(blobUrl);
    const blob = await resp.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const commaIdx = result.indexOf(',');
        if (commaIdx === -1) {
          resolve(null);
          return;
        }
        resolve({
          base64: result.slice(commaIdx + 1),
          mimeType: blob.type || 'image/jpeg',
        });
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<StudioView>('studio');
  const [project, setProject] = useState<VideoProject>(() => DEMO_PROJECTS[0]);
  const [productUrl, setProductUrl] = useState<string>(DEMO_PROJECTS[0].product.sourceUrl);
  const [affiliateUrl, setAffiliateUrl] = useState<string>(
    DEMO_PROJECTS[0].product.affiliateUrl || ''
  );
  const [urlError, setUrlError] = useState<string | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStage, setGenerationStage] = useState('');
  const [generationStepIndex, setGenerationStepIndex] = useState(0);
  const [isExtractingImages, setIsExtractingImages] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Playback & Stage mode state
  const [stageMode, setStageMode] = useState<StageMode>('canvas');
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedSceneIndex, setSelectedSceneIndex] = useState(0);

  // Export state
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportElapsedSec, setExportElapsedSec] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportsList, setExportsList] = useState<ExportedVideo[]>([]);
  const [lastExportBanner, setLastExportBanner] = useState<ExportedVideo | null>(null);

  // Omni 1.2 Flash runtime refs & elapsed counter
  const [omniElapsedSec, setOmniElapsedSec] = useState(0);
  const omniAbortRef = useRef<AbortController | null>(null);
  const omniPollTimerRef = useRef<number | null>(null);

  const exportAbortRef = useRef<AbortController | null>(null);
  const totalDuration = getTotalDuration(project.scenes);
  const resolvedOmniState: OmniVideoState =
    project.omniVideo ?? createDefaultOmniState(project);

  // Elapsed timer while Omni 1.2 Flash is generating
  useEffect(() => {
    if (resolvedOmniState.status !== 'generating') {
      setOmniElapsedSec(0);
      return;
    }
    const startedAt = Date.now();
    const interval = window.setInterval(() => {
      setOmniElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [resolvedOmniState.status]);

  // Cleanup any active Omni polling timer on unmount
  useEffect(() => {
    return () => {
      if (omniPollTimerRef.current !== null) {
        window.clearTimeout(omniPollTimerRef.current);
      }
      omniAbortRef.current?.abort();
    };
  }, []);

  // Playback RAF loop
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastFrameMs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameMs) / 1000);
      lastFrameMs = now;
      setCurrentTimeSec((prev) => {
        const next = prev + dt;
        if (next >= totalDuration) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, totalDuration]);

  // Keep selected scene synced with playhead
  useEffect(() => {
    const active = getActiveSceneState(project.scenes, currentTimeSec);
    if (active && active.activeIndex !== selectedSceneIndex) {
      setSelectedSceneIndex(active.activeIndex);
    }
  }, [currentTimeSec, project.scenes, selectedSceneIndex]);

  const handleDurationChange = useCallback((rawSeconds: number) => {
    const nextDuration = clampDuration(rawSeconds);
    setProject((prev) => ({
      ...prev,
      targetDurationSec: nextDuration,
      scenes: rebalanceSceneDurations(prev.scenes, nextDuration),
    }));
    setCurrentTimeSec((prev) => Math.min(prev, nextDuration));
  }, []);

  const handleGenerateVoiceoverForProject = useCallback(
    async (targetProject: VideoProject) => {
      const fullNarration = targetProject.scenes
        .map((s) => s.narration.trim())
        .filter(Boolean)
        .join(' ');
      if (!fullNarration) return;

      setProject((prev) => ({
        ...prev,
        voiceoverStatus: 'generating',
        voiceoverError: undefined,
      }));

      try {
        const resp = await fetch('/api/generate-voiceover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: fullNarration,
            voiceName: targetProject.voice,
            tone: targetProject.tone,
          }),
        });
        const data = (await resp.json()) as {
          audioBase64?: string;
          mimeType?: string;
          error?: string;
        };

        if (!resp.ok || !data.audioBase64) {
          throw new Error(data.error || 'Không thể tạo giọng đọc AI.');
        }

        const audioUrl = base64ToAudioBlobUrl(data.audioBase64, data.mimeType || 'audio/wav');
        setProject((prev) => {
          if (prev.voiceoverUrl && prev.voiceoverUrl.startsWith('blob:')) {
            URL.revokeObjectURL(prev.voiceoverUrl);
          }
          return {
            ...prev,
            voiceoverUrl: audioUrl,
            voiceoverStatus: 'ready',
            voiceoverError: undefined,
          };
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Lỗi kết nối TTS.';
        setProject((prev) => ({
          ...prev,
          voiceoverStatus: 'error',
          voiceoverError: message,
        }));
      }
    },
    []
  );

  const handleSubmitAnalyze = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const validation = validateProductLink(productUrl);
      if (!validation.valid || !validation.normalizedUrl) {
        setUrlError(validation.error || 'Vui lòng nhập link Shopee hoặc TikTok Shop hợp lệ.');
        return;
      }

      setUrlError(null);
      setExportError(null);
      setIsPlaying(false);
      setIsGenerating(true);
      setGenerationStepIndex(0);
      setGenerationStage('Trích xuất dữ liệu sản phẩm...');

      const stepTimer1 = setTimeout(() => {
        setGenerationStepIndex(1);
        setGenerationStage('Đạo diễn AI đang viết kịch bản...');
      }, 1200);
      const stepTimer2 = setTimeout(() => {
        setGenerationStepIndex(2);
        setGenerationStage('Tạo 3 biến thể Hook & Caption SEO...');
      }, 2600);

      try {
        const resp = await fetch('/api/analyze-product', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: validation.normalizedUrl,
            affiliateUrl: affiliateUrl.trim() || undefined,
            duration: project.targetDurationSec,
            tone: project.tone,
            framework: project.framework || 'PAS',
          }),
        });

        clearTimeout(stepTimer1);
        clearTimeout(stepTimer2);

        const payload = (await resp.json()) as {
          product?: ProductProfile;
          scenes?: SceneItem[];
          hookVariants?: HookVariant[];
          activeHookId?: string;
          affiliateSeo?: AffiliateSeoPack;
          targetDurationSec?: number;
          tone?: ReviewTone;
          framework?: ScriptFramework;
          error?: string;
        };

        if (!resp.ok || !payload.product || !payload.scenes) {
          throw new Error(payload.error || 'Không thể tạo kịch bản review từ link này.');
        }

        const fallbackImgs = getCategoryFallbackImages(payload.product.category);
        const productImages =
          payload.product.imageUrls.length > 0 ? payload.product.imageUrls : fallbackImgs;

        const hydratedScenes = payload.scenes.map((sc, idx) => ({
          ...sc,
          imageUrl: sc.imageUrl || productImages[idx % productImages.length] || fallbackImgs[0],
        }));

        const nextProject: VideoProject = {
          id: `proj-${Date.now()}`,
          product: {
            ...payload.product,
            imageUrls: productImages,
          },
          targetDurationSec: payload.targetDurationSec || project.targetDurationSec,
          tone: payload.tone || project.tone,
          framework: payload.framework || project.framework || 'PAS',
          voice: project.voice,
          music: project.music,
          showSubtitles: project.showSubtitles,
          showPriceOverlay: project.showPriceOverlay,
          presenter:
            project.presenter || getDefaultPresenterForCategory(payload.product.category),
          scenes: hydratedScenes,
          hookVariants: payload.hookVariants,
          activeHookId: payload.activeHookId,
          affiliateSeo: payload.affiliateSeo,
          voiceoverStatus: 'idle',
          createdAt: new Date().toISOString(),
        };

        setProject(nextProject);
        setCurrentTimeSec(0);
        setSelectedSceneIndex(0);
        setActiveView('studio');

        setGenerationStepIndex(3);
        setGenerationStage('Đang lồng tiếng AI tiếng Việt...');
        await handleGenerateVoiceoverForProject(nextProject);
      } catch (err: unknown) {
        clearTimeout(stepTimer1);
        clearTimeout(stepTimer2);
        const message =
          err instanceof Error ? err.message : 'Đã xảy ra lỗi khi phân tích sản phẩm.';
        setUrlError(message);
      } finally {
        setIsGenerating(false);
        setGenerationStage('');
        setGenerationStepIndex(0);
      }
    },
    [
      productUrl,
      affiliateUrl,
      project.targetDurationSec,
      project.tone,
      project.framework,
      project.voice,
      project.music,
      project.showSubtitles,
      project.showPriceOverlay,
      project.presenter,
      handleGenerateVoiceoverForProject,
    ]
  );

  const resolvedPresenter: PresenterConfig =
    project.presenter ?? getDefaultPresenterForCategory(project.product.category);

  const handleSelectPresenterCharacter = useCallback((profile: PresenterProfile) => {
    setProject((prev) => {
      const currentLayout =
        prev.presenter?.layout && prev.presenter.layout !== 'product_only'
          ? prev.presenter.layout
          : 'split_host';
      const nextPresenter: PresenterConfig = {
        characterId: profile.id,
        name: profile.name,
        roleLabel: profile.roleLabel,
        imageUrl: profile.imageUrl,
        promptDescription: profile.promptDescription,
        layout: currentLayout,
      };
      const updatedProj: VideoProject = {
        ...prev,
        presenter: nextPresenter,
        voice: profile.recommendedVoice,
      };
      if (!prev.omniVideo || prev.omniVideo.status === 'idle') {
        updatedProj.omniVideo = {
          ...(prev.omniVideo ?? createDefaultOmniState(updatedProj)),
          prompt: buildOmniVideoPrompt(updatedProj),
        };
      }
      return updatedProj;
    });
  }, []);

  const handleChangePresenterLayout = useCallback((layout: PresenterLayout) => {
    setProject((prev) => {
      const basePresenter =
        prev.presenter ?? getDefaultPresenterForCategory(prev.product.category);
      const nextPresenter: PresenterConfig = {
        ...basePresenter,
        layout,
      };
      const updatedProj: VideoProject = {
        ...prev,
        presenter: nextPresenter,
      };
      if (!prev.omniVideo || prev.omniVideo.status === 'idle') {
        updatedProj.omniVideo = {
          ...(prev.omniVideo ?? createDefaultOmniState(updatedProj)),
          prompt: buildOmniVideoPrompt(updatedProj),
        };
      }
      return updatedProj;
    });
  }, []);

  const handleUploadPresenterImage = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) return;
    const blobUrl = URL.createObjectURL(file);
    const cleanName = file.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 24) || 'Reviewer riêng';
    setProject((prev) => {
      const currentLayout =
        prev.presenter?.layout && prev.presenter.layout !== 'product_only'
          ? prev.presenter.layout
          : 'split_host';
      const nextPresenter: PresenterConfig = {
        characterId: 'custom',
        name: cleanName,
        roleLabel: 'KOC / Reviewer tùy chỉnh',
        imageUrl: blobUrl,
        promptDescription:
          'the Vietnamese creator shown in the custom reviewer reference portrait speaking naturally on camera and reviewing the product',
        layout: currentLayout,
      };
      const updatedProj: VideoProject = {
        ...prev,
        presenter: nextPresenter,
      };
      if (!prev.omniVideo || prev.omniVideo.status === 'idle') {
        updatedProj.omniVideo = {
          ...(prev.omniVideo ?? createDefaultOmniState(updatedProj)),
          prompt: buildOmniVideoPrompt(updatedProj),
        };
      }
      return updatedProj;
    });
  }, []);

  const handleQuickLoadDemo = useCallback((projectId: string) => {
    const found = DEMO_PROJECTS.find((p) => p.id === projectId);
    if (!found) return;
    setIsPlaying(false);
    setUrlError(null);
    setExportError(null);
    setProject(found);
    setProductUrl(found.product.sourceUrl);
    setAffiliateUrl(found.product.affiliateUrl || '');
    setCurrentTimeSec(0);
    setSelectedSceneIndex(0);
    setActiveView('studio');
  }, []);

  const handleExtractImagesFromUrl = useCallback(
    async (urlOverride?: string) => {
      const targetRawUrl = (urlOverride ?? productUrl).trim();
      const validation = validateProductLink(targetRawUrl);
      if (!validation.valid || !validation.normalizedUrl) {
        setUrlError(validation.error || 'Vui lòng nhập link Shopee hoặc TikTok Shop hợp lệ.');
        return;
      }

      setUrlError(null);
      setIsExtractingImages(true);
      try {
        const resp = await fetch('/api/extract-product-images', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: validation.normalizedUrl }),
        });
        const data = (await resp.json()) as {
          imageUrls?: string[];
          title?: string;
          platform?: 'shopee' | 'tiktok';
          finalUrl?: string;
          error?: string;
        };

        if (!resp.ok) {
          throw new Error(data.error || 'Không thể lấy ảnh từ đường dẫn này.');
        }

        const extracted = data.imageUrls ?? [];
        if (extracted.length === 0) {
          setUrlError(
            'Không tìm thấy ảnh trực tiếp từ link này. Bạn có thể bấm "Tải ảnh sản phẩm" để thêm thủ công.'
          );
          return;
        }

        setProject((prev) => {
          const nextName =
            data.title && data.title.trim().length > 4 ? data.title.trim() : prev.product.name;
          return {
            ...prev,
            product: {
              ...prev.product,
              name: nextName,
              platform: data.platform || validation.platform || prev.product.platform,
              sourceUrl: data.finalUrl || validation.normalizedUrl || prev.product.sourceUrl,
              imageUrls: extracted,
            },
            scenes: prev.scenes.map((sc, idx) => ({
              ...sc,
              imageUrl: extracted[idx % extracted.length],
            })),
          };
        });
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Lỗi khi trích xuất ảnh sản phẩm từ link.';
        setUrlError(message);
      } finally {
        setIsExtractingImages(false);
      }
    },
    [productUrl]
  );

  const handleSelectExtractedImageForActiveScene = useCallback(
    (imageUrl: string) => {
      setProject((prev) => ({
        ...prev,
        scenes: prev.scenes.map((sc, idx) =>
          idx === selectedSceneIndex ? { ...sc, imageUrl } : sc
        ),
      }));
    },
    [selectedSceneIndex]
  );

  const handleUploadProductImages = useCallback((files: FileList) => {
    const urls = Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, 8)
      .map((f) => URL.createObjectURL(f));
    if (urls.length === 0) return;

    setProject((prev) => ({
      ...prev,
      product: {
        ...prev.product,
        imageUrls: [...urls, ...prev.product.imageUrls],
      },
      scenes: prev.scenes.map((sc, idx) => ({
        ...sc,
        imageUrl: urls[idx % urls.length],
      })),
    }));
  }, []);

  const handleUpdateScene = useCallback((sceneId: string, patch: Partial<SceneItem>) => {
    setProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((sc) => (sc.id === sceneId ? { ...sc, ...patch } : sc)),
    }));
  }, []);

  const handleSelectHookVariant = useCallback((hook: HookVariant) => {
    setProject((prev) => {
      if (prev.scenes.length === 0) return prev;
      const updatedFirstScene: SceneItem = {
        ...prev.scenes[0],
        headline: hook.headline,
        narration: hook.narration,
      };
      return {
        ...prev,
        activeHookId: hook.id,
        scenes: [updatedFirstScene, ...prev.scenes.slice(1)],
      };
    });
    setSelectedSceneIndex(0);
    setCurrentTimeSec(0);
  }, []);

  const handleAddScene = useCallback(() => {
    setProject((prev) => {
      if (prev.scenes.length >= 8) return prev;
      const fallbackImg =
        prev.product.imageUrls[prev.scenes.length % Math.max(1, prev.product.imageUrls.length)] ||
        getCategoryFallbackImages(prev.product.category)[0];
      const newScene: SceneItem = {
        id: `scene-${Date.now()}`,
        label: `Cảnh ${prev.scenes.length + 1}`,
        headline: 'Điểm cộng đáng chú ý',
        narration: 'Trải nghiệm thực tế cho thấy độ hoàn thiện rất tốt so với tầm giá hiện tại.',
        callout: 'Đáng tiền nhất phân khúc',
        durationSec: 5,
        motion: 'zoom_in',
        imageUrl: fallbackImg,
      };
      const nextScenes = rebalanceSceneDurations(
        [...prev.scenes, newScene],
        prev.targetDurationSec
      );
      return { ...prev, scenes: nextScenes };
    });
  }, []);

  const handleRemoveScene = useCallback((sceneId: string) => {
    setProject((prev) => {
      if (prev.scenes.length <= 2) return prev;
      const filtered = prev.scenes.filter((s) => s.id !== sceneId);
      return {
        ...prev,
        scenes: rebalanceSceneDurations(filtered, prev.targetDurationSec),
      };
    });
    setCurrentTimeSec(0);
    setSelectedSceneIndex(0);
  }, []);

  const handleReplaceSceneImage = useCallback((sceneId: string, file: File) => {
    if (!file.type.startsWith('image/')) return;
    const blobUrl = URL.createObjectURL(file);
    setProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((sc) => (sc.id === sceneId ? { ...sc, imageUrl: blobUrl } : sc)),
    }));
  }, []);

  const runExportForProject = useCallback(
    async (targetProj: VideoProject) => {
      if (isExporting) return;
      setActiveView('studio');
      setIsPlaying(false);
      setExportError(null);
      setLastExportBanner(null);
      setIsExporting(true);
      setExportProgress(0);
      setExportElapsedSec(0);

      const controller = new AbortController();
      exportAbortRef.current = controller;

      try {
        const result = await exportReviewVideo(
          targetProj,
          (percent, elapsed) => {
            setExportProgress(percent);
            setExportElapsedSec(elapsed);
          },
          controller.signal
        );

        const exportedItem: ExportedVideo = {
          id: `exp-${Date.now()}`,
          projectTitle: targetProj.product.name,
          platform: targetProj.product.platform,
          durationSec: result.durationSec,
          resolution: result.resolution,
          fileSizeBytes: result.blob.size,
          mimeType: result.mimeType,
          fileExtension: result.fileExtension,
          blobUrl: result.blobUrl,
          thumbnailUrl: result.thumbnailUrl,
          createdAt: new Date().toISOString(),
        };

        setExportsList((prev) => [exportedItem, ...prev]);
        setLastExportBanner(exportedItem);

        const anchor = document.createElement('a');
        anchor.href = result.blobUrl;
        anchor.download = `reelio-review-${targetProj.product.platform}-${Math.round(result.durationSec)}s.${result.fileExtension}`;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Không thể xuất video.';
        setExportError(message);
      } finally {
        setIsExporting(false);
        exportAbortRef.current = null;
      }
    },
    [isExporting]
  );

  const handleExportVideo = useCallback(() => {
    runExportForProject(project);
  }, [project, runExportForProject]);

  const handleCancelExport = useCallback(() => {
    exportAbortRef.current?.abort();
  }, []);

  const handleUpdateOmniState = useCallback((patch: Partial<OmniVideoState>) => {
    setProject((prev) => {
      const base = prev.omniVideo ?? createDefaultOmniState(prev);
      return {
        ...prev,
        omniVideo: {
          ...base,
          ...patch,
        },
      };
    });
  }, []);

  const handleResetOmniPrompt = useCallback(() => {
    setProject((prev) => {
      const base = prev.omniVideo ?? createDefaultOmniState(prev);
      return {
        ...prev,
        omniVideo: {
          ...base,
          prompt: buildOmniVideoPrompt(prev),
          error: undefined,
        },
      };
    });
  }, []);

  const handleCancelOmniVideo = useCallback(() => {
    if (omniPollTimerRef.current !== null) {
      window.clearTimeout(omniPollTimerRef.current);
      omniPollTimerRef.current = null;
    }
    omniAbortRef.current?.abort();
    omniAbortRef.current = null;
    setProject((prev) => {
      const base = prev.omniVideo ?? createDefaultOmniState(prev);
      return {
        ...prev,
        omniVideo: {
          ...base,
          status: base.videoUrl ? 'completed' : 'idle',
          error: undefined,
        },
      };
    });
  }, []);

  const runOmniVideoFlow = useCallback(
    async (options: {
      mode: 'generate' | 'extend' | 'edit';
      prompt: string;
      durationSec: number;
      previousInteractionId?: string;
    }) => {
      if (omniPollTimerRef.current !== null) {
        window.clearTimeout(omniPollTimerRef.current);
        omniPollTimerRef.current = null;
      }
      omniAbortRef.current?.abort();

      const controller = new AbortController();
      omniAbortRef.current = controller;

      const targetProjectId = project.id;
      const currentOmni = project.omniVideo ?? createDefaultOmniState(project);
      const nextTotalDuration =
        options.mode === 'extend'
          ? Math.min(OMNI_MAX_TOTAL_EXTENDED_SEC, currentOmni.totalGeneratedSec + options.durationSec)
          : options.mode === 'edit'
          ? Math.max(options.durationSec, currentOmni.totalGeneratedSec)
          : options.durationSec;

      setProject((prev) => {
        const base = prev.omniVideo ?? createDefaultOmniState(prev);
        return {
          ...prev,
          omniVideo: {
            ...base,
            status: 'generating',
            error: undefined,
          },
        };
      });

      const recordCompletedVideo = (
        interactionId: string,
        videoUrl: string,
        mimeType: string,
        fileSizeBytes: number
      ) => {
        setProject((prev) => {
          if (prev.id !== targetProjectId) return prev;
          const base = prev.omniVideo ?? createDefaultOmniState(prev);
          return {
            ...prev,
            omniVideo: {
              ...base,
              status: 'completed',
              interactionId,
              videoUrl,
              mimeType,
              totalGeneratedSec: nextTotalDuration,
              error: undefined,
            },
          };
        });

        const exportedItem: ExportedVideo = {
          id: `omni-${Date.now()}`,
          projectTitle: `${project.product.name} (Omni 1.2 Flash)`,
          platform: project.product.platform,
          durationSec: nextTotalDuration,
          resolution: `9:16 ${currentOmni.resolution}`,
          fileSizeBytes: fileSizeBytes || 0,
          mimeType: mimeType || 'video/mp4',
          fileExtension: 'mp4',
          blobUrl: videoUrl,
          thumbnailUrl: project.scenes[0]?.imageUrl || project.product.imageUrls[0] || '',
          createdAt: new Date().toISOString(),
        };
        setExportsList((prev) => [exportedItem, ...prev]);
        setLastExportBanner(exportedItem);
      };

      try {
        let referenceImageUrl: string | undefined;
        let referenceImageBase64: string | undefined;
        let referenceImageMimeType: string | undefined;
        let presenterImageUrl: string | undefined;
        let presenterImageBase64: string | undefined;
        let presenterImageMimeType: string | undefined;

        if (
          (options.mode === 'generate' || options.mode === 'edit') &&
          currentOmni.useReferenceImage
        ) {
          const activeImg =
            project.scenes[selectedSceneIndex]?.imageUrl ||
            project.scenes[0]?.imageUrl ||
            project.product.imageUrls[0] ||
            '';
          if (activeImg.startsWith('blob:')) {
            const converted = await blobUrlToBase64(activeImg);
            if (converted) {
              referenceImageBase64 = converted.base64;
              referenceImageMimeType = converted.mimeType;
            }
          } else if (activeImg) {
            referenceImageUrl = activeImg;
          }

          const activePresenter =
            project.presenter ?? getDefaultPresenterForCategory(project.product.category);
          if (activePresenter.layout !== 'product_only' && activePresenter.imageUrl) {
            if (activePresenter.imageUrl.startsWith('blob:')) {
              const convertedPresenter = await blobUrlToBase64(activePresenter.imageUrl);
              if (convertedPresenter) {
                presenterImageBase64 = convertedPresenter.base64;
                presenterImageMimeType = convertedPresenter.mimeType;
              }
            } else {
              presenterImageUrl = activePresenter.imageUrl;
            }
          }
        }

        const requestBody = JSON.stringify({
          mode: options.mode,
          prompt: options.prompt,
          durationSec: options.durationSec,
          aspectRatio: '9:16',
          resolution: currentOmni.resolution,
          previousInteractionId: options.previousInteractionId,
          useReferenceImage:
            (options.mode === 'generate' || options.mode === 'edit') &&
            currentOmni.useReferenceImage,
          referenceImageUrl,
          referenceImageBase64,
          referenceImageMimeType,
          presenterImageUrl,
          presenterImageBase64,
          presenterImageMimeType,
        });

        let startResp = await fetch('/api/omni-video/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: requestBody,
        });

        // If server still returned 503 after server-side retries, wait 2.5s and try once more
        if (startResp.status === 503 && !controller.signal.aborted) {
          await new Promise((r) => setTimeout(r, 2500));
          if (!controller.signal.aborted) {
            startResp = await fetch('/api/omni-video/generate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: requestBody,
            });
          }
        }

        const startData = (await startResp.json()) as {
          interactionId?: string;
          status?: string;
          videoUrl?: string;
          mimeType?: string;
          fileSizeBytes?: number;
          error?: string;
        };

        if (!startResp.ok || !startData.interactionId) {
          throw new Error(
            startData.error || 'Không thể khởi tạo phiên tạo video với gemini-omni-1.2-flash.'
          );
        }

        if (startData.status === 'completed' && startData.videoUrl) {
          recordCompletedVideo(
            startData.interactionId,
            startData.videoUrl,
            startData.mimeType || 'video/mp4',
            startData.fileSizeBytes || 0
          );
          return;
        }

        const interactionId = startData.interactionId;
        setProject((prev) => {
          if (prev.id !== targetProjectId) return prev;
          const base = prev.omniVideo ?? createDefaultOmniState(prev);
          return {
            ...prev,
            omniVideo: {
              ...base,
              interactionId,
            },
          };
        });
        let transientPollFailures = 0;

        const pollStatus = async () => {
          if (controller.signal.aborted) return;
          try {
            const pollResp = await fetch(
              `/api/omni-video/${encodeURIComponent(interactionId)}`,
              { signal: controller.signal }
            );
            const pollData = (await pollResp.json()) as {
              status?: string;
              videoUrl?: string;
              mimeType?: string;
              fileSizeBytes?: number;
              error?: string;
              retryable?: boolean;
            };

            if (!pollResp.ok) {
              if (
                (pollResp.status === 503 || pollResp.status === 502 || pollResp.status === 504) &&
                transientPollFailures < 5
              ) {
                transientPollFailures += 1;
                omniPollTimerRef.current = window.setTimeout(
                  pollStatus,
                  4000 + transientPollFailures * 1500
                );
                return;
              }
              throw new Error(pollData.error || 'Lỗi kiểm tra tiến độ gemini-omni-1.2-flash.');
            }

            transientPollFailures = 0;

            if (pollData.status === 'completed' && pollData.videoUrl) {
              recordCompletedVideo(
                interactionId,
                pollData.videoUrl,
                pollData.mimeType || 'video/mp4',
                pollData.fileSizeBytes || 0
              );
              return;
            }

            if (pollData.status === 'failed' || pollData.status === 'cancelled') {
              throw new Error(
                pollData.error || 'Quá trình tạo video AI thất bại. Vui lòng thử lại.'
              );
            }

            omniPollTimerRef.current = window.setTimeout(pollStatus, 4000);
          } catch (pollErr: unknown) {
            if (controller.signal.aborted) return;
            const message =
              pollErr instanceof Error ? pollErr.message : 'Mất kết nối khi theo dõi video AI.';
            setProject((prev) => {
              if (prev.id !== targetProjectId) return prev;
              const base = prev.omniVideo ?? createDefaultOmniState(prev);
              return {
                ...prev,
                omniVideo: {
                  ...base,
                  status: 'error',
                  error: message,
                },
              };
            });
          }
        };

        omniPollTimerRef.current = window.setTimeout(pollStatus, 4000);
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        const message =
          err instanceof Error ? err.message : 'Lỗi kết nối gemini-omni-1.2-flash.';
        setProject((prev) => {
          if (prev.id !== targetProjectId) return prev;
          const base = prev.omniVideo ?? createDefaultOmniState(prev);
          return {
            ...prev,
            omniVideo: {
              ...base,
              status: 'error',
              error: message,
            },
          };
        });
      }
    },
    [project, selectedSceneIndex]
  );

  const handleGenerateOmniVideo = useCallback(() => {
    const prompt = resolvedOmniState.prompt.trim() || buildOmniVideoPrompt(project);
    runOmniVideoFlow({
      mode: 'generate',
      prompt,
      durationSec: resolvedOmniState.durationSec,
    });
  }, [project, resolvedOmniState.durationSec, resolvedOmniState.prompt, runOmniVideoFlow]);

  const handleExtendOmniVideo = useCallback(() => {
    if (!resolvedOmniState.interactionId) return;
    runOmniVideoFlow({
      mode: 'extend',
      prompt: buildOmniExtensionPrompt(project),
      durationSec: 8,
      previousInteractionId: resolvedOmniState.interactionId,
    });
  }, [project, resolvedOmniState.interactionId, runOmniVideoFlow]);

  const handleEditOmniVideo = useCallback(
    (instruction: string, customInteractionId?: string) => {
      const trimmed = instruction.trim();
      if (!trimmed) return;

      const parsed = parseOmniCurlOrInteractionInput(trimmed);
      const effectiveRawInstruction = parsed.prompt || trimmed;
      const effectiveInteractionId =
        customInteractionId?.trim() ||
        parsed.interactionId ||
        resolvedOmniState.interactionId;

      const consistencyLockedPrompt = buildOmniConsistencyEditPrompt(
        effectiveRawInstruction,
        project
      );

      if (effectiveInteractionId) {
        runOmniVideoFlow({
          mode: 'edit',
          prompt: consistencyLockedPrompt,
          durationSec: resolvedOmniState.durationSec,
          previousInteractionId: effectiveInteractionId,
        });
      } else {
        runOmniVideoFlow({
          mode: 'generate',
          prompt: `${buildOmniVideoPrompt(project)} ${consistencyLockedPrompt}`.slice(0, 1480),
          durationSec: resolvedOmniState.durationSec,
        });
      }
    },
    [project, resolvedOmniState.durationSec, resolvedOmniState.interactionId, runOmniVideoFlow]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0D11] text-[#F3F4F6]">
      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        onTriggerExport={handleExportVideo}
        onOpenSettings={() => setIsSettingsOpen(true)}
        isExporting={isExporting}
        historyCount={exportsList.length}
      />

      <StudioSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        activeInteractionId={resolvedOmniState.interactionId}
        activeOmniPrompt={resolvedOmniState.prompt}
        onApplyExtractedSession={({ interactionId, prompt, runImmediately }) => {
          setIsPlaying(false);
          setActiveView('studio');
          setStageMode('omni');
          setProject((prev) => {
            const base = prev.omniVideo ?? createDefaultOmniState(prev);
            return {
              ...prev,
              omniVideo: {
                ...base,
                ...(interactionId ? { interactionId } : {}),
                ...(prompt ? { prompt } : {}),
                error: undefined,
              },
            };
          });
          if (runImmediately) {
            if (prompt) {
              handleEditOmniVideo(prompt, interactionId);
            } else {
              handleGenerateOmniVideo();
            }
          }
        }}
      />

      {/* Export Completed Confirmation Bar */}
      {lastExportBanner && activeView === 'studio' ? (
        <div
          role="status"
          className="border-b border-emerald-500/25 bg-emerald-950/35 px-4 py-2.5 text-sm text-emerald-200"
        >
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
            <span>
              Đã xuất xong video review <strong>{lastExportBanner.projectTitle}</strong> (
              {lastExportBanner.durationSec.toFixed(0)}s · {lastExportBanner.resolution}).
            </span>
            <div className="flex items-center gap-3">
              <a
                href={lastExportBanner.blobUrl}
                download={`reelio-review-${lastExportBanner.platform}-${Math.round(lastExportBanner.durationSec)}s.${lastExportBanner.fileExtension}`}
                className="font-semibold text-white underline underline-offset-4 hover:text-emerald-200"
              >
                Tải lại file .{lastExportBanner.fileExtension}
              </a>
              <button
                type="button"
                onClick={() => setActiveView('history')}
                className="text-xs font-medium text-emerald-300 hover:text-white cursor-pointer"
              >
                Xem lịch sử xuất
              </button>
              <button
                type="button"
                onClick={() => setLastExportBanner(null)}
                className="text-xs text-zinc-400 hover:text-white cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <main className="flex-1 flex flex-col">
        {activeView === 'studio' ? (
          <div className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)_400px]">
            <InputPanel
              productUrl={productUrl}
              onProductUrlChange={(val) => {
                setProductUrl(val);
                if (urlError) setUrlError(null);
              }}
              onExtractImagesFromUrl={handleExtractImagesFromUrl}
              isExtractingImages={isExtractingImages}
              extractedImageUrls={project.product.imageUrls}
              onSelectExtractedImageForActiveScene={handleSelectExtractedImageForActiveScene}
              affiliateUrl={affiliateUrl}
              onAffiliateUrlChange={setAffiliateUrl}
              durationSec={project.targetDurationSec}
              onDurationChange={handleDurationChange}
              tone={project.tone}
              onToneChange={(tone: ReviewTone) => setProject((prev) => ({ ...prev, tone }))}
              framework={project.framework || 'PAS'}
              onFrameworkChange={(framework: ScriptFramework) =>
                setProject((prev) => ({ ...prev, framework }))
              }
              presenter={resolvedPresenter}
              onSelectPresenterCharacter={handleSelectPresenterCharacter}
              onChangePresenterLayout={handleChangePresenterLayout}
              onUploadPresenterImage={handleUploadPresenterImage}
              voice={project.voice}
              onVoiceChange={(voice: VoiceOption) => setProject((prev) => ({ ...prev, voice }))}
              music={project.music}
              onMusicChange={(music: MusicTrack) => setProject((prev) => ({ ...prev, music }))}
              showSubtitles={project.showSubtitles}
              onToggleSubtitles={(showSubtitles) =>
                setProject((prev) => ({ ...prev, showSubtitles }))
              }
              showPriceOverlay={project.showPriceOverlay}
              onTogglePriceOverlay={(showPriceOverlay) =>
                setProject((prev) => ({ ...prev, showPriceOverlay }))
              }
              isGenerating={isGenerating}
              generationStage={generationStage}
              generationStepIndex={generationStepIndex}
              errorMessage={urlError}
              onSubmitAnalyze={handleSubmitAnalyze}
              onQuickLoadDemo={handleQuickLoadDemo}
              onUploadProductImages={handleUploadProductImages}
              onOpenBatchMode={() => setActiveView('batch')}
            />

            <VideoPreviewStage
              project={project}
              stageMode={stageMode}
              onStageModeChange={(mode) => {
                setIsPlaying(false);
                setStageMode(mode);
              }}
              currentTimeSec={currentTimeSec}
              isPlaying={isPlaying}
              onTimeChange={(t) => {
                setCurrentTimeSec(t);
              }}
              onTogglePlay={() => setIsPlaying((p) => !p)}
              onRestart={() => {
                setCurrentTimeSec(0);
                setIsPlaying(true);
              }}
              onSelectScene={(idx) => {
                setSelectedSceneIndex(idx);
                setCurrentTimeSec(getSceneStartTime(project.scenes, idx));
              }}
              onGenerateVoiceover={() => handleGenerateVoiceoverForProject(project)}
              onExportVideo={handleExportVideo}
              onCancelExport={handleCancelExport}
              isExporting={isExporting}
              exportProgress={exportProgress}
              exportElapsedSec={exportElapsedSec}
              exportError={exportError}
              omniState={resolvedOmniState}
              omniElapsedSec={omniElapsedSec}
              onUpdateOmniState={handleUpdateOmniState}
              onResetOmniPrompt={handleResetOmniPrompt}
              onGenerateOmniVideo={handleGenerateOmniVideo}
              onExtendOmniVideo={handleExtendOmniVideo}
              onEditOmniVideo={handleEditOmniVideo}
              onCancelOmniVideo={handleCancelOmniVideo}
            />

            <StoryboardEditor
              project={project}
              selectedSceneIndex={selectedSceneIndex}
              onSelectScene={(idx) => {
                setSelectedSceneIndex(idx);
                setCurrentTimeSec(getSceneStartTime(project.scenes, idx));
              }}
              onUpdateScene={handleUpdateScene}
              onSelectHookVariant={handleSelectHookVariant}
              onAddScene={handleAddScene}
              onRemoveScene={handleRemoveScene}
              onReplaceSceneImage={handleReplaceSceneImage}
            />
          </div>
        ) : null}

        {activeView === 'script' ? (
          <div className="mx-auto w-full max-w-[1280px] px-4 py-8 sm:px-6">
            <StoryboardEditor
              project={project}
              selectedSceneIndex={selectedSceneIndex}
              onSelectScene={(idx) => {
                setSelectedSceneIndex(idx);
                setCurrentTimeSec(getSceneStartTime(project.scenes, idx));
              }}
              onUpdateScene={handleUpdateScene}
              onSelectHookVariant={handleSelectHookVariant}
              onAddScene={handleAddScene}
              onRemoveScene={handleRemoveScene}
              onReplaceSceneImage={handleReplaceSceneImage}
              fullWidth
            />
          </div>
        ) : null}

        {activeView === 'batch' ? (
          <BatchAffiliateView
            defaultDurationSec={project.targetDurationSec}
            defaultTone={project.tone}
            defaultFramework={project.framework || 'PAS'}
            defaultVoice={project.voice}
            onOpenProjectInStudio={(proj) => {
              setIsPlaying(false);
              setUrlError(null);
              setProject(proj);
              setProductUrl(proj.product.sourceUrl);
              setAffiliateUrl(proj.product.affiliateUrl || '');
              setCurrentTimeSec(0);
              setSelectedSceneIndex(0);
              setActiveView('studio');
            }}
            onOpenAndExportProject={(proj) => {
              setIsPlaying(false);
              setUrlError(null);
              setProject(proj);
              setProductUrl(proj.product.sourceUrl);
              setAffiliateUrl(proj.product.affiliateUrl || '');
              setCurrentTimeSec(0);
              setSelectedSceneIndex(0);
              runExportForProject(proj);
            }}
          />
        ) : null}

        {activeView === 'templates' ? (
          <TemplateLibraryView
            templates={DEMO_PROJECTS}
            onUseTemplate={(tpl) => {
              setIsPlaying(false);
              setUrlError(null);
              setProject(tpl);
              setProductUrl(tpl.product.sourceUrl);
              setAffiliateUrl(tpl.product.affiliateUrl || '');
              setCurrentTimeSec(0);
              setSelectedSceneIndex(0);
              setActiveView('studio');
            }}
          />
        ) : null}

        {activeView === 'history' ? (
          <ExportHistoryView
            exportsList={exportsList}
            onBackToStudio={() => setActiveView('studio')}
          />
        ) : null}
      </main>
    </div>
  );
}
