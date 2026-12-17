import type { MusicTrack, SceneItem, VideoProject } from '../types/studio';
import { getActiveSceneState, getTotalDuration } from './timelineEngine';

export interface LoadedImageMap {
  [url: string]: HTMLImageElement;
}

export function loadImageElement(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!url) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        lines.push(rest);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function drawImageWithMotion(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  width: number,
  height: number,
  scene: SceneItem,
  progress: number
) {
  if (!img || !img.naturalWidth || !img.naturalHeight) {
    // Rich dark studio gradient backdrop fallback
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#181C26');
    grad.addColorStop(0.5, '#11141C');
    grad.addColorStop(1, '#090B0F');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  const ease = 0.5 - Math.cos(progress * Math.PI) / 2;
  let scale = 1.06;
  let offsetX = 0;
  let offsetY = 0;

  switch (scene.motion) {
    case 'zoom_in':
      scale = 1.0 + 0.14 * ease;
      break;
    case 'zoom_out':
      scale = 1.15 - 0.12 * ease;
      break;
    case 'pan_left':
      scale = 1.14;
      offsetX = (0.5 - ease) * width * 0.08;
      break;
    case 'pan_right':
      scale = 1.14;
      offsetX = (ease - 0.5) * width * 0.08;
      break;
    case 'spotlight':
      scale = 1.04 + 0.1 * Math.sin(progress * Math.PI);
      offsetY = (0.5 - ease) * height * 0.04;
      break;
  }

  const imgRatio = img.naturalWidth / img.naturalHeight;
  const canvasRatio = width / height;
  let drawW = width;
  let drawH = height;

  if (imgRatio > canvasRatio) {
    drawH = height * scale;
    drawW = drawH * imgRatio;
  } else {
    drawW = width * scale;
    drawH = drawW / imgRatio;
  }

  const x = (width - drawW) / 2 + offsetX;
  const y = (height - drawH) / 2 + offsetY;
  ctx.drawImage(img, x, y, drawW, drawH);
}

function drawCoverImageInBox(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  scale = 1.04,
  shiftX = 0,
  shiftY = 0
) {
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = boxW / boxH;
  let drawW = boxW;
  let drawH = boxH;
  if (imgRatio > boxRatio) {
    drawH = boxH * scale;
    drawW = drawH * imgRatio;
  } else {
    drawW = boxW * scale;
    drawH = drawW / imgRatio;
  }
  const dx = boxX + (boxW - drawW) / 2 + shiftX;
  const dy = boxY + (boxH - drawH) / 2 + shiftY;
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

function drawVoiceWaveformBars(
  ctx: CanvasRenderingContext2D,
  x: number,
  centerY: number,
  currentTimeSec: number,
  scaleFactor: number
) {
  const barCount = 5;
  const barW = Math.max(2, Math.round(3 * scaleFactor));
  const gap = Math.max(2, Math.round(3 * scaleFactor));
  ctx.fillStyle = '#FF4D2E';
  for (let i = 0; i < barCount; i += 1) {
    const wave =
      0.42 +
      0.58 *
        Math.abs(
          Math.sin(currentTimeSec * 8.4 + i * 1.15) * Math.cos(currentTimeSec * 5.2 - i * 0.7)
        );
    const h = Math.max(4, Math.round((8 + 14 * wave) * scaleFactor));
    drawRoundedRect(
      ctx,
      x + i * (barW + gap),
      centerY - h / 2,
      barW,
      h,
      barW / 2
    );
    ctx.fill();
  }
}

export function renderFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  project: VideoProject,
  currentTimeSec: number,
  imageMap: LoadedImageMap
) {
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  const state = getActiveSceneState(project.scenes, currentTimeSec);
  if (!state) {
    ctx.fillStyle = '#0B0D11';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return;
  }

  const { activeIndex, scene, progress, subtitleChunk } = state;
  const productImg = imageMap[scene.imageUrl] || null;
  const presenterConfig = project.presenter;
  const presenterLayout = presenterConfig?.layout || 'product_only';
  const presenterImg =
    presenterConfig && presenterLayout !== 'product_only' && presenterConfig.imageUrl
      ? imageMap[presenterConfig.imageUrl] || null
      : null;

  const totalScenes = project.scenes.length;
  // Determine whether the human reviewer is the primary full-screen anchor on this scene
  const isHostFullPrimary =
    Boolean(presenterImg) &&
    (presenterLayout === 'full_host' ||
      (presenterLayout === 'split_host' &&
        (activeIndex === 0 || activeIndex === totalScenes - 1)));

  const isHostPipCorner =
    Boolean(presenterImg) &&
    (presenterLayout === 'pip_corner' ||
      (presenterLayout === 'split_host' &&
        activeIndex > 0 &&
        activeIndex < totalScenes - 1));

  const scaleFactor = width / 720;
  const padX = Math.round(28 * scaleFactor);

  // 1. Primary Full-Screen Background Layer (Human Reviewer OR Product Scene)
  if (isHostFullPrimary && presenterImg) {
    // Natural creator camera presence with subtle breathing + focus movement
    const hostSceneProxy: SceneItem = {
      ...scene,
      motion: activeIndex === 0 ? 'zoom_in' : 'spotlight',
    };
    drawImageWithMotion(ctx, presenterImg, width, height, hostSceneProxy, progress);
  } else {
    drawImageWithMotion(ctx, productImg, width, height, scene, progress);

    // Subtle crossfade from previous scene during first 0.25s
    if (activeIndex > 0 && state.localTimeSec < 0.28) {
      const prevScene = project.scenes[activeIndex - 1];
      const prevImg = imageMap[prevScene.imageUrl] || null;
      const alpha = 1 - state.localTimeSec / 0.28;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      drawImageWithMotion(ctx, prevImg, width, height, prevScene, 1);
      ctx.restore();
    }
  }

  // 2. Measured editorial contrast scrims (top + bottom) for >= 4.5:1 text legibility
  const topGrad = ctx.createLinearGradient(0, 0, 0, height * 0.26);
  topGrad.addColorStop(0, 'rgba(8, 10, 14, 0.78)');
  topGrad.addColorStop(0.6, 'rgba(8, 10, 14, 0.28)');
  topGrad.addColorStop(1, 'rgba(8, 10, 14, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, width, height * 0.26);

  const botGrad = ctx.createLinearGradient(0, height * 0.48, 0, height);
  botGrad.addColorStop(0, 'rgba(8, 10, 14, 0)');
  botGrad.addColorStop(0.45, 'rgba(8, 10, 14, 0.56)');
  botGrad.addColorStop(1, 'rgba(8, 10, 14, 0.92)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, height * 0.48, width, height * 0.52);

  // 3. Top segmented story progress bars
  const topY = Math.round(24 * scaleFactor);
  const barGap = Math.round(8 * scaleFactor);
  const barH = Math.max(3, Math.round(4 * scaleFactor));
  const segWidth = (width - padX * 2 - barGap * (totalScenes - 1)) / totalScenes;

  for (let i = 0; i < totalScenes; i += 1) {
    const sx = padX + i * (segWidth + barGap);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
    drawRoundedRect(ctx, sx, topY, segWidth, barH, barH / 2);
    ctx.fill();

    let fillRatio = 0;
    if (i < activeIndex) fillRatio = 1;
    else if (i === activeIndex) fillRatio = progress;

    if (fillRatio > 0) {
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, sx, topY, segWidth * fillRatio, barH, barH / 2);
      ctx.fill();
    }
  }

  // 4. Clean top metadata header (Platform · Brand · Scene label)
  const metaY = Math.round(60 * scaleFactor);
  const platformLabel = project.product.platform === 'shopee' ? 'Shopee Review' : 'TikTok Shop';
  ctx.font = `600 ${Math.round(20 * scaleFactor)}px "DM Sans", sans-serif`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `${platformLabel}  ·  ${project.product.brand}`,
    padX,
    metaY
  );

  ctx.font = `500 ${Math.round(18 * scaleFactor)}px "JetBrains Mono", monospace`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  const sceneCounter = `${String(activeIndex + 1).padStart(2, '0')}/${String(totalScenes).padStart(2, '0')}`;
  const counterW = ctx.measureText(sceneCounter).width;
  ctx.fillText(sceneCounter, width - padX - counterW, metaY);

  // 4b. Picture-in-Picture Overlay Card (Product B-Roll when Host is Full-Screen, OR Live Reviewer Cam when Product is Full-Screen)
  if (isHostFullPrimary && presenterConfig) {
    // Reviewer identity badge with live speaking audio waveform at top-left
    const badgeY = Math.round(92 * scaleFactor);
    const badgeH = Math.round(42 * scaleFactor);
    ctx.font = `600 ${Math.round(17 * scaleFactor)}px "DM Sans", sans-serif`;
    const hostText = `${presenterConfig.name} · ${presenterConfig.roleLabel}`;
    const textW = ctx.measureText(hostText).width;
    const badgeW = textW + Math.round(70 * scaleFactor);

    ctx.fillStyle = 'rgba(11, 13, 17, 0.82)';
    drawRoundedRect(ctx, padX, badgeY, badgeW, badgeH, Math.round(12 * scaleFactor));
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = Math.max(1, scaleFactor);
    ctx.stroke();

    drawVoiceWaveformBars(
      ctx,
      padX + Math.round(14 * scaleFactor),
      badgeY + badgeH / 2,
      currentTimeSec,
      scaleFactor
    );

    ctx.fillStyle = '#F9FAFB';
    ctx.textBaseline = 'middle';
    ctx.fillText(hostText, padX + Math.round(52 * scaleFactor), badgeY + badgeH / 2);

    // Floating Product B-Roll Showcase Card at top-right so product remains clearly visible while host speaks
    if (productImg && productImg.naturalWidth > 0) {
      const brollW = Math.round(178 * scaleFactor);
      const brollH = Math.round(224 * scaleFactor);
      const brollX = width - padX - brollW;
      const brollY = Math.round(146 * scaleFactor);
      const brollR = Math.round(18 * scaleFactor);

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = Math.round(24 * scaleFactor);
      ctx.shadowOffsetY = Math.round(8 * scaleFactor);
      ctx.fillStyle = '#13161D';
      drawRoundedRect(ctx, brollX, brollY, brollW, brollH, brollR);
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, brollX, brollY, brollW, brollH, brollR);
      ctx.clip();
      drawCoverImageInBox(
        ctx,
        productImg,
        brollX,
        brollY,
        brollW,
        brollH,
        1.05 + 0.06 * progress
      );
      const tagGrad = ctx.createLinearGradient(0, brollY + brollH * 0.62, 0, brollY + brollH);
      tagGrad.addColorStop(0, 'rgba(11, 13, 17, 0)');
      tagGrad.addColorStop(1, 'rgba(11, 13, 17, 0.9)');
      ctx.fillStyle = tagGrad;
      ctx.fillRect(brollX, brollY + brollH * 0.62, brollW, brollH * 0.38);

      ctx.font = `700 ${Math.round(16 * scaleFactor)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = '#FF6B4A';
      ctx.textBaseline = 'bottom';
      ctx.fillText(
        project.product.priceText,
        brollX + Math.round(12 * scaleFactor),
        brollY + brollH - Math.round(10 * scaleFactor)
      );
      ctx.restore();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = Math.max(1.5, 1.8 * scaleFactor);
      drawRoundedRect(ctx, brollX, brollY, brollW, brollH, brollR);
      ctx.stroke();
    }
  } else if (isHostPipCorner && presenterImg && presenterConfig) {
    // Floating vertical Picture-in-Picture Human Reviewer Camera in top-right corner
    const pipW = Math.round(186 * scaleFactor);
    const pipH = Math.round(248 * scaleFactor);
    const pipX = width - padX - pipW;
    const pipY = Math.round(96 * scaleFactor);
    const pipR = Math.round(20 * scaleFactor);
    const floatY = Math.sin(currentTimeSec * 2.4) * 3 * scaleFactor;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = Math.round(26 * scaleFactor);
    ctx.shadowOffsetY = Math.round(10 * scaleFactor);
    ctx.fillStyle = '#13161D';
    drawRoundedRect(ctx, pipX, pipY + floatY, pipW, pipH, pipR);
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, pipX, pipY + floatY, pipW, pipH, pipR);
    ctx.clip();
    const zoom = 1.04 + 0.04 * Math.sin(currentTimeSec * 1.9);
    drawCoverImageInBox(ctx, presenterImg, pipX, pipY + floatY, pipW, pipH, zoom);

    const pipGrad = ctx.createLinearGradient(
      0,
      pipY + floatY + pipH * 0.65,
      0,
      pipY + floatY + pipH
    );
    pipGrad.addColorStop(0, 'rgba(11, 13, 17, 0)');
    pipGrad.addColorStop(1, 'rgba(11, 13, 17, 0.92)');
    ctx.fillStyle = pipGrad;
    ctx.fillRect(pipX, pipY + floatY + pipH * 0.65, pipW, pipH * 0.35);

    drawVoiceWaveformBars(
      ctx,
      pipX + Math.round(12 * scaleFactor),
      pipY + floatY + pipH - Math.round(18 * scaleFactor),
      currentTimeSec,
      scaleFactor * 0.85
    );

    ctx.font = `600 ${Math.round(15 * scaleFactor)}px "DM Sans", sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      presenterConfig.name,
      pipX + Math.round(44 * scaleFactor),
      pipY + floatY + pipH - Math.round(18 * scaleFactor)
    );
    ctx.restore();

    // Active speaking coral border
    ctx.strokeStyle = 'rgba(255, 77, 46, 0.85)';
    ctx.lineWidth = Math.max(2, 2.5 * scaleFactor);
    drawRoundedRect(ctx, pipX, pipY + floatY, pipW, pipH, pipR);
    ctx.stroke();
  }

  // 5. Scene Headline + Callout anchor (Upper-Mid / Mid-Lower area)
  const isInitialPausedFrame = state.localTimeSec < 0.02;
  const slideOffset = isInitialPausedFrame
    ? 0
    : Math.max(0, 1 - Math.min(1, state.localTimeSec / 0.28)) * 14 * scaleFactor;
  const headlineAlpha = isInitialPausedFrame
    ? 1
    : Math.min(1, 0.3 + state.localTimeSec / 0.22);

  ctx.save();
  ctx.globalAlpha = headlineAlpha;

  const contentMaxW = width - padX * 2;
  const headlineBaseY = Math.round(height * (project.showPriceOverlay ? 0.57 : 0.65) + slideOffset);

  if (scene.callout) {
    ctx.font = `600 ${Math.round(20 * scaleFactor)}px "DM Sans", sans-serif`;
    ctx.fillStyle = '#FF6B4A';
    ctx.fillText(scene.callout, padX, headlineBaseY - Math.round(34 * scaleFactor));
  }

  ctx.font = `800 ${Math.round(42 * scaleFactor)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = '#FFFFFF';
  const headlineLines = wrapTextLines(ctx, scene.headline, contentMaxW, 2);
  const headlineLineH = Math.round(50 * scaleFactor);
  headlineLines.forEach((line, idx) => {
    ctx.fillText(line, padX, headlineBaseY + idx * headlineLineH);
  });
  ctx.restore();

  // 6. Kinetic Vietnamese Subtitles
  if (project.showSubtitles && subtitleChunk) {
    const subFontSize = Math.round(26 * scaleFactor);
    ctx.font = `600 ${subFontSize}px "DM Sans", sans-serif`;
    const subLines = wrapTextLines(ctx, subtitleChunk, contentMaxW - Math.round(36 * scaleFactor), 3);
    const subLineH = Math.round(36 * scaleFactor);
    const boxPadX = Math.round(20 * scaleFactor);
    const boxPadY = Math.round(14 * scaleFactor);
    const boxH = subLines.length * subLineH + boxPadY * 2;
    const boxY = Math.round(height * (project.showPriceOverlay ? 0.725 : 0.81));

    ctx.fillStyle = 'rgba(11, 13, 17, 0.76)';
    drawRoundedRect(ctx, padX, boxY, contentMaxW, boxH, Math.round(14 * scaleFactor));
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = Math.max(1, scaleFactor);
    ctx.stroke();

    ctx.fillStyle = '#F9FAFB';
    ctx.textBaseline = 'top';
    subLines.forEach((line, idx) => {
      ctx.fillText(line, padX + boxPadX, boxY + boxPadY + idx * subLineH);
    });
  }

  // 7. Bottom Product Deal Card (Shopee / TikTok Shop anchor)
  if (project.showPriceOverlay) {
    const cardH = Math.round(112 * scaleFactor);
    const cardY = height - cardH - Math.round(32 * scaleFactor);
    const cardW = contentMaxW;

    ctx.fillStyle = 'rgba(18, 21, 28, 0.9)';
    drawRoundedRect(ctx, padX, cardY, cardW, cardH, Math.round(16 * scaleFactor));
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = Math.max(1, scaleFactor);
    ctx.stroke();

    const innerPad = Math.round(18 * scaleFactor);
    ctx.textBaseline = 'top';

    // Product title (single truncated line)
    ctx.font = `600 ${Math.round(20 * scaleFactor)}px "DM Sans", sans-serif`;
    ctx.fillStyle = '#E5E7EB';
    let titleStr = project.product.name;
    const maxTitleW = cardW - innerPad * 2 - Math.round(170 * scaleFactor);
    while (titleStr.length > 6 && ctx.measureText(`${titleStr}…`).width > maxTitleW) {
      titleStr = titleStr.slice(0, -1);
    }
    if (titleStr !== project.product.name) titleStr = `${titleStr.trim()}…`;
    ctx.fillText(titleStr, padX + innerPad, cardY + innerPad);

    // Price & Rating row
    ctx.font = `700 ${Math.round(28 * scaleFactor)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#FF5A3C';
    ctx.fillText(project.product.priceText, padX + innerPad, cardY + Math.round(54 * scaleFactor));

    const priceW = ctx.measureText(project.product.priceText).width;
    ctx.font = `500 ${Math.round(17 * scaleFactor)}px "DM Sans", sans-serif`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.fillText(
      `${project.product.ratingText}  ·  ${project.product.soldText}`,
      padX + innerPad + priceW + Math.round(16 * scaleFactor),
      cardY + Math.round(63 * scaleFactor)
    );

    // CTA button visual on the right of card
    const ctaW = Math.round(156 * scaleFactor);
    const ctaH = Math.round(44 * scaleFactor);
    const ctaX = padX + cardW - ctaW - innerPad;
    const ctaY = cardY + Math.round((cardH - ctaH) / 2);

    ctx.fillStyle = project.product.platform === 'shopee' ? '#EE4D2D' : '#FE2C55';
    drawRoundedRect(ctx, ctaX, ctaY, ctaW, ctaH, Math.round(10 * scaleFactor));
    ctx.fill();

    ctx.font = `700 ${Math.round(18 * scaleFactor)}px "DM Sans", sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    const ctaLabel = project.product.platform === 'shopee' ? 'Mua Shopee' : 'Giỏ TikTok';
    const ctaTextW = ctx.measureText(ctaLabel).width;
    ctx.fillText(ctaLabel, ctaX + (ctaW - ctaTextW) / 2, ctaY + ctaH / 2);
  }

  ctx.restore();
}

/**
 * Schedules a tasteful, subtle procedural Web Audio background loop
 * mixed underneath the AI voiceover during video export.
 */
function scheduleBackgroundMusic(
  audioCtx: AudioContext,
  dest: AudioNode,
  track: MusicTrack,
  durationSec: number
): AudioNode[] {
  if (track === 'none') return [];
  const createdNodes: AudioNode[] = [];
  const masterGain = audioCtx.createGain();
  masterGain.gain.value = track === 'upbeat_shop' ? 0.08 : 0.055;
  masterGain.connect(dest);
  createdNodes.push(masterGain);

  const startTime = audioCtx.currentTime + 0.05;
  const chords =
    track === 'lofi_chill'
      ? [
          [220, 261.63, 329.63],
          [174.61, 220, 261.63],
          [196, 246.94, 293.66],
          [164.81, 196, 246.94],
        ]
      : track === 'upbeat_shop'
      ? [
          [261.63, 329.63, 392.0],
          [293.66, 369.99, 440.0],
          [246.94, 293.66, 392.0],
          [220.0, 261.63, 329.63],
        ]
      : [
          [196, 293.66, 392],
          [220, 329.63, 440],
          [174.61, 261.63, 349.23],
          [196, 293.66, 392],
        ];

  const stepSec = track === 'upbeat_shop' ? 1.5 : 2.5;
  const steps = Math.ceil(durationSec / stepSec);

  for (let i = 0; i < steps; i += 1) {
    const t0 = startTime + i * stepSec;
    const t1 = Math.min(startTime + durationSec, t0 + stepSec);
    if (t0 >= startTime + durationSec) break;
    const freqs = chords[i % chords.length];

    for (const freq of freqs) {
      const osc = audioCtx.createOscillator();
      const env = audioCtx.createGain();
      osc.type = track === 'minimal_tech' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t0);

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.32, t0 + 0.12);
      env.gain.exponentialRampToValueAtTime(0.001, Math.max(t0 + 0.15, t1));

      osc.connect(env);
      env.connect(masterGain);
      osc.start(t0);
      osc.stop(t1 + 0.05);
      createdNodes.push(osc, env);
    }
  }

  return createdNodes;
}

export interface ExportVideoResult {
  blob: Blob;
  blobUrl: string;
  mimeType: string;
  fileExtension: string;
  thumbnailUrl: string;
  durationSec: number;
  resolution: string;
}

export async function exportReviewVideo(
  project: VideoProject,
  onProgress: (percent: number, elapsedSec: number, totalSec: number) => void,
  abortSignal?: AbortSignal
): Promise<ExportVideoResult> {
  const width = 720;
  const height = 1280;
  const totalSec = getTotalDuration(project.scenes);

  // Preload all unique scene images + presenter character image
  const uniqueUrls = Array.from(
    new Set(
      [...project.scenes.map((s) => s.imageUrl), project.presenter?.imageUrl || ''].filter(Boolean)
    )
  );
  const loadedEntries = await Promise.all(
    uniqueUrls.map(async (url) => [url, await loadImageElement(url)] as const)
  );
  const imageMap: LoadedImageMap = {};
  for (const [url, img] of loadedEntries) {
    if (img) imageMap[url] = img;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ Canvas 2D để kết xuất video.');
  }

  // Capture crisp thumbnail from frame 1
  renderFrameToCanvas(ctx, width, height, project, 0.6, imageMap);
  const thumbnailUrl = canvas.toDataURL('image/jpeg', 0.82);

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Trình duyệt hiện tại không hỗ trợ MediaRecorder để xuất video.');
  }

  const videoStream = canvas.captureStream(30);
  const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

  // Mix Web Audio (AI Voiceover WAV + optional background groove)
  let audioCtx: AudioContext | null = null;
  let voiceSource: AudioBufferSourceNode | null = null;

  try {
    const AudioCtxCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtxCtor) {
      audioCtx = new AudioCtxCtor();
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }
      const dest = audioCtx.createMediaStreamDestination();

      if (project.voiceoverUrl) {
        try {
          const resp = await fetch(project.voiceoverUrl);
          const audioBytes = await resp.arrayBuffer();
          const decoded = await audioCtx.decodeAudioData(audioBytes);
          voiceSource = audioCtx.createBufferSource();
          voiceSource.buffer = decoded;
          const voiceGain = audioCtx.createGain();
          voiceGain.gain.value = 1.0;
          voiceSource.connect(voiceGain);
          voiceGain.connect(dest);
        } catch {
          // Continue exporting video even if voice decoding fails
        }
      }

      if (project.music !== 'none') {
        scheduleBackgroundMusic(audioCtx, dest, project.music, totalSec);
      }

      const audioTracks = dest.stream.getAudioTracks();
      if (audioTracks.length > 0) {
        combinedTracks.push(...audioTracks);
      }
    }
  } catch {
    // Proceed with video-only stream if AudioContext unavailable
  }

  const combinedStream = new MediaStream(combinedTracks);

  const preferredMimes = [
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const selectedMime =
    preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
  const fileExtension = selectedMime.startsWith('video/mp4') ? 'mp4' : 'webm';

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(combinedStream, {
    mimeType: selectedMime,
    videoBitsPerSecond: 3_500_000,
  });

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  return new Promise<ExportVideoResult>((resolve, reject) => {
    let rafId = 0;
    let finished = false;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      try {
        voiceSource?.stop();
      } catch {
        // ignore
      }
      combinedTracks.forEach((t) => t.stop());
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
    };

    const handleAbort = () => {
      if (finished) return;
      finished = true;
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        // ignore
      }
      cleanup();
      reject(new Error('Đã hủy quá trình xuất video.'));
    };

    if (abortSignal) {
      if (abortSignal.aborted) {
        handleAbort();
        return;
      }
      abortSignal.addEventListener('abort', handleAbort, { once: true });
    }

    recorder.onerror = () => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new Error('Quá trình ghi hình video gặp sự cố.'));
    };

    recorder.onstop = () => {
      if (finished) return;
      finished = true;
      cleanup();
      const blob = new Blob(chunks, { type: selectedMime });
      const blobUrl = URL.createObjectURL(blob);
      onProgress(100, totalSec, totalSec);
      resolve({
        blob,
        blobUrl,
        mimeType: selectedMime,
        fileExtension,
        thumbnailUrl,
        durationSec: totalSec,
        resolution: `${width}x${height} (9:16 HD)`,
      });
    };

    const startMs = performance.now();
    recorder.start(250);
    try {
      voiceSource?.start(audioCtx ? audioCtx.currentTime + 0.05 : 0);
    } catch {
      // ignore
    }

    const tick = () => {
      if (finished) return;
      const elapsedSec = (performance.now() - startMs) / 1000;
      const clampedElapsed = Math.min(totalSec, elapsedSec);

      renderFrameToCanvas(ctx, width, height, project, clampedElapsed, imageMap);
      onProgress(
        Math.min(99, Math.round((clampedElapsed / totalSec) * 100)),
        clampedElapsed,
        totalSec
      );

      if (elapsedSec >= totalSec) {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}
