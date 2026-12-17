import test from 'node:test';
import assert from 'node:assert/strict';
import type { SceneItem } from '../types/studio';
import {
  clampDuration,
  rebalanceSceneDurations,
  getTotalDuration,
  getActiveSceneState,
  formatTimecode,
  splitCaptionForTime,
} from './timelineEngine';

const sampleScenes: SceneItem[] = [
  {
    id: 's1',
    label: 'Hook',
    headline: 'Mở đầu',
    narration: 'Nếu bạn đang tìm tai nghe chống ồn dưới 500 nghìn thì dừng lại ngay nhé.',
    callout: 'Chống ồn 42dB',
    durationSec: 5,
    motion: 'zoom_in',
    imageUrl: '/img1.jpg',
  },
  {
    id: 's2',
    label: 'Thiết kế',
    headline: 'Thiết kế gọn nhẹ',
    narration: 'Hộp sạc phủ nhám titan cầm rất chắc tay và không bám vân tay.',
    callout: 'Vỏ nhám Titan',
    durationSec: 8,
    motion: 'pan_left',
    imageUrl: '/img2.jpg',
  },
  {
    id: 's3',
    label: 'Trải nghiệm',
    headline: 'Chất âm thực tế',
    narration: 'Nghe thử ở quán cà phê đông người mà lọc ồn cực kỳ êm tai.',
    callout: 'Pin 36 giờ',
    durationSec: 10,
    motion: 'spotlight',
    imageUrl: '/img3.jpg',
  },
  {
    id: 's4',
    label: 'Chốt đơn',
    headline: 'Giá hời hôm nay',
    narration: 'Link chính hãng mình gắn góc trái màn hình, săn voucher kẻo hết nhé.',
    callout: 'Giảm 35% hôm nay',
    durationSec: 7,
    motion: 'zoom_out',
    imageUrl: '/img4.jpg',
  },
];

test('clamps duration strictly within 15 to 60 seconds', () => {
  assert.equal(clampDuration(5), 15);
  assert.equal(clampDuration(15), 15);
  assert.equal(clampDuration(32.4), 32);
  assert.equal(clampDuration(60), 60);
  assert.equal(clampDuration(120), 60);
  assert.equal(clampDuration(Number.NaN), 30);
});

test('rebalances scene durations to match exact target between 15s and 60s', () => {
  for (const target of [15, 20, 30, 45, 60]) {
    const balanced = rebalanceSceneDurations(sampleScenes, target);
    assert.equal(getTotalDuration(balanced), target);
    for (const s of balanced) {
      assert.ok(s.durationSec >= 2.0, `Expected scene duration >= 2.0, got ${s.durationSec}`);
    }
  }
});

test('resolves active scene and progress accurately across playhead timestamps', () => {
  const startState = getActiveSceneState(sampleScenes, 0);
  assert.ok(startState);
  assert.equal(startState.activeIndex, 0);
  assert.equal(startState.progress, 0);

  const midState = getActiveSceneState(sampleScenes, 9);
  assert.ok(midState);
  assert.equal(midState.activeIndex, 1);
  assert.equal(midState.sceneStartSec, 5);
  assert.equal(midState.localTimeSec, 4);
  assert.equal(midState.progress, 0.5);

  const endState = getActiveSceneState(sampleScenes, 40);
  assert.ok(endState);
  assert.equal(endState.activeIndex, 3);
  assert.equal(endState.progress, 1);
});

test('splits longer Vietnamese narration into clean subtitle chunks by progress', () => {
  const longLine =
    'Một hai ba bốn năm sáu bảy tám chín mười mười một mười hai mười ba mười bốn mười lăm mười sáu';
  const early = splitCaptionForTime(longLine, 0.1);
  const late = splitCaptionForTime(longLine, 0.9);
  assert.notEqual(early, late);
  assert.ok(early.startsWith('Một hai ba'));
});

test('formats tabular timecodes consistently', () => {
  assert.equal(formatTimecode(0), '00:00.0');
  assert.equal(formatTimecode(15.4), '00:15.4');
  assert.equal(formatTimecode(60), '01:00.0');
});
