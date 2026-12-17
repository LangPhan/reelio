import type { SceneItem } from '../types/studio';

export const MIN_VIDEO_DURATION = 15;
export const MAX_VIDEO_DURATION = 60;
export const DURATION_PRESETS = [15, 20, 30, 45, 60] as const;

const MIN_SCENE_DURATION = 2.0;

export function clampDuration(seconds: number): number {
  if (!Number.isFinite(seconds)) {
    return 30;
  }
  return Math.round(Math.min(MAX_VIDEO_DURATION, Math.max(MIN_VIDEO_DURATION, seconds)));
}

export function getTotalDuration(scenes: SceneItem[]): number {
  const sum = scenes.reduce((acc, scene) => acc + Math.max(0.5, scene.durationSec), 0);
  return Math.round(sum * 10) / 10;
}

/**
 * Proportionally scales all scene durations so their sum matches `targetDuration`
 * (clamped between 15 and 60 seconds) to 0.1s precision while respecting a minimum
 * readable duration per scene.
 */
export function rebalanceSceneDurations(
  scenes: SceneItem[],
  requestedTargetSec: number
): SceneItem[] {
  if (scenes.length === 0) {
    return [];
  }

  const targetSec = clampDuration(requestedTargetSec);
  const currentTotal = scenes.reduce((sum, s) => sum + Math.max(0.5, s.durationSec), 0);
  const effectiveFloor = Math.min(MIN_SCENE_DURATION, targetSec / scenes.length);

  // Scale proportionally first
  const rawDurations = scenes.map((s) => {
    const ratio = currentTotal > 0 ? Math.max(0.5, s.durationSec) / currentTotal : 1 / scenes.length;
    return Math.max(effectiveFloor, ratio * targetSec);
  });

  // Normalize in tenths of a second to guarantee exact sum === targetSec
  const targetTenths = Math.round(targetSec * 10);
  const floorTenths = Math.floor(effectiveFloor * 10);
  const rawSum = rawDurations.reduce((a, b) => a + b, 0);

  const scaledTenths = rawDurations.map((d) =>
    Math.max(floorTenths, Math.round((d / rawSum) * targetTenths))
  );

  let diff = targetTenths - scaledTenths.reduce((a, b) => a + b, 0);
  let cursor = 0;
  let guard = 0;

  while (diff !== 0 && guard < 1000) {
    const idx = cursor % scaledTenths.length;
    if (diff > 0) {
      scaledTenths[idx] += 1;
      diff -= 1;
    } else if (scaledTenths[idx] > floorTenths) {
      scaledTenths[idx] -= 1;
      diff += 1;
    }
    cursor += 1;
    guard += 1;
  }

  return scenes.map((scene, idx) => ({
    ...scene,
    durationSec: Math.round(scaledTenths[idx]) / 10,
  }));
}

export interface ActiveSceneState {
  activeIndex: number;
  scene: SceneItem;
  sceneStartSec: number;
  localTimeSec: number;
  progress: number;
  subtitleChunk: string;
}

export function splitCaptionForTime(text: string, progress: number): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return '';
  }

  const words = cleaned.split(' ');
  const wordsPerChunk = 8;
  if (words.length <= wordsPerChunk) {
    return cleaned;
  }

  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += wordsPerChunk) {
    chunks.push(words.slice(i, i + wordsPerChunk).join(' '));
  }

  const clampedProgress = Math.min(0.999, Math.max(0, progress));
  const chunkIndex = Math.min(chunks.length - 1, Math.floor(clampedProgress * chunks.length));
  return chunks[chunkIndex];
}

export function getActiveSceneState(
  scenes: SceneItem[],
  currentTimeSec: number
): ActiveSceneState | null {
  if (scenes.length === 0) {
    return null;
  }

  const clampedTime = Math.max(0, currentTimeSec);
  let elapsed = 0;

  for (let i = 0; i < scenes.length; i += 1) {
    const scene = scenes[i];
    const dur = Math.max(0.5, scene.durationSec);
    if (clampedTime < elapsed + dur || i === scenes.length - 1) {
      const localTimeSec = Math.min(dur, Math.max(0, clampedTime - elapsed));
      const progress = Math.min(1, Math.max(0, localTimeSec / dur));
      return {
        activeIndex: i,
        scene,
        sceneStartSec: Math.round(elapsed * 10) / 10,
        localTimeSec,
        progress,
        subtitleChunk: splitCaptionForTime(scene.narration, progress),
      };
    }
    elapsed += dur;
  }

  return null;
}

export function getSceneStartTime(scenes: SceneItem[], sceneIndex: number): number {
  let elapsed = 0;
  for (let i = 0; i < Math.min(sceneIndex, scenes.length); i += 1) {
    elapsed += Math.max(0.5, scenes[i].durationSec);
  }
  return Math.round(elapsed * 10) / 10;
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function recommendedWordCount(durationSec: number): number {
  // Natural Vietnamese short-form review pacing (~2.6 words/sec)
  return Math.round(clampDuration(durationSec) * 2.6);
}
