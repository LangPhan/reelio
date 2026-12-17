import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatFriendlyGeminiError,
  isTransientGeminiError,
  withGeminiRetry,
  withModelFallback,
} from './geminiRetry';

test('detects 503 UNAVAILABLE high demand JSON error payload as transient', () => {
  const highDemandJson =
    '{"error":{"code":503,"message":"This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.","status":"UNAVAILABLE"}}';
  assert.equal(isTransientGeminiError(new Error(highDemandJson)), true);
  assert.equal(isTransientGeminiError(new Error('403 PERMISSION_DENIED')), false);
});

test('retries transient 503 errors with exponential backoff and succeeds when recovered', async () => {
  let calls = 0;
  const delays: number[] = [];
  const result = await withGeminiRetry(
    async (attempt) => {
      calls += 1;
      if (attempt < 3) {
        throw new Error(
          '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}'
        );
      }
      return 'video-ok';
    },
    {
      maxAttempts: 4,
      baseDelayMs: 100,
      sleepFn: async (ms) => {
        delays.push(ms);
      },
    }
  );

  assert.equal(result, 'video-ok');
  assert.equal(calls, 3);
  assert.equal(delays.length, 2);
});

test('falls back to secondary model when primary model remains 503 UNAVAILABLE', async () => {
  const triedModels: string[] = [];
  const output = await withModelFallback(
    ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
    async (model) => {
      triedModels.push(model);
      if (model === 'gemini-4-hydrogen') {
        throw new Error('503 UNAVAILABLE: This model is currently experiencing high demand.');
      }
      return `success-from-${model}`;
    },
    {
      attemptsPerModel: 2,
      baseDelayMs: 50,
      sleepFn: async () => {},
    }
  );

  assert.equal(output, 'success-from-gemini-3.1-flash-lite');
  assert.deepEqual(triedModels, [
    'gemini-4-hydrogen',
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
  ]);
});

test('formats raw 503 JSON error into clean Vietnamese message without raw JSON dump', () => {
  const raw503 = new Error(
    '{"error":{"code":503,"message":"This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.","status":"UNAVAILABLE"}}'
  );
  const formatted = formatFriendlyGeminiError(raw503, 'gemini-omni-1.2-flash');
  assert.equal(formatted.status, 503);
  assert.equal(formatted.retryable, true);
  assert.ok(formatted.message.includes('503 High Demand'));
  assert.ok(!formatted.message.includes('"status":"UNAVAILABLE"'));
});
