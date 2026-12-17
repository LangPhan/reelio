import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_PROJECTS } from '../data/demoProjects';
import {
  buildOmniConsistencyEditPrompt,
  buildOmniExtensionPrompt,
  buildOmniVideoPrompt,
  clampOmniDuration,
  formatOmniDuration,
  isValidInteractionId,
  parseOmniCurlOrInteractionInput,
  sanitizeAiStudioPayloadInput,
} from './omniPromptBuilder';

test('clamps and formats Omni Flash durations for initial and extension turns', () => {
  assert.equal(clampOmniDuration(1, false), 3);
  assert.equal(clampOmniDuration(10, false), 10);
  assert.equal(clampOmniDuration(15, false), 15);
  assert.equal(clampOmniDuration(45, false), 15);
  assert.equal(formatOmniDuration(12, false), '12s');

  assert.equal(clampOmniDuration(2, true), 3);
  assert.equal(clampOmniDuration(8, true), 8);
  assert.equal(clampOmniDuration(15, true), 10);
  assert.equal(formatOmniDuration(15, true), '10s');
});

test('validates safe interaction IDs including v1_ CreateInteractionStream IDs', () => {
  assert.equal(isValidInteractionId('int_abc123-XYZ.9'), true);
  assert.equal(
    isValidInteractionId('v1_ChZNOWNTYTVYUU9leUlxdHNQc0k3Nk1BEhZNOWNTYTVYUU9leUlxdHNQc0k3Nk1B'),
    true
  );
  assert.equal(isValidInteractionId(''), false);
  assert.equal(isValidInteractionId('../etc/passwd'), false);
  assert.equal(isValidInteractionId('id with spaces'), false);
});

test('parses interactionId and prompt safely from CreateInteractionStream curl snippet without retaining headers', () => {
  const sampleCurl = `curl --url 'https://alkalimakersuite-pa.clients6.google.com/$rpc/google.internal.alkali.applications.makersuite.v1.MakerSuiteService/CreateInteractionStream' \\
  -H 'Authorization: SAPISIDHASH 123_abc' \\
  --data-raw $'[1,1,null,[null,"v1_ChZNOWNTYTVYUU9leUlxdHNQc0k3Nk1BEhZNOWNTYTVYUU9leUlxdHNQc0k3Nk1B",["models/gemini-omni-1.2-flash"],[[[[[[["hình ảnh bàn phím chưa đồng nhất"]]]]]]]]]'`;

  const sanitized = sanitizeAiStudioPayloadInput(sampleCurl);
  assert.equal(
    sanitized.interactionId,
    'v1_ChZNOWNTYTVYUU9leUlxdHNQc0k3Nk1BEhZNOWNTYTVYUU9leUlxdHNQc0k3Nk1B'
  );
  assert.equal(sanitized.prompt, 'hình ảnh bàn phím chưa đồng nhất');
  assert.equal(sanitized.strippedCredentials, true);
  assert.equal(sanitized.detectedCookieOnly, false);

  const cookieOnly = sanitizeAiStudioPayloadInput('SID=abc; SAPISID=xyz; __Secure-1PSID=123');
  assert.equal(cookieOnly.strippedCredentials, true);
  assert.equal(cookieOnly.detectedCookieOnly, true);
  assert.equal(cookieOnly.interactionId, undefined);

  const directId = parseOmniCurlOrInteractionInput(
    'v1_ChZNOWNTYTVYUU9leUlxdHNQc0k3Nk1BEhZNOWNTYTVYUU9leUlxdHNQc0k3Nk1B'
  );
  assert.equal(
    directId.interactionId,
    'v1_ChZNOWNTYTVYUU9leUlxdHNQc0k3Nk1BEhZNOWNTYTVYUU9leUlxdHNQc0k3Nk1B'
  );
});

test('builds detailed commercial video prompt and consistency edit prompt', () => {
  const prompt = buildOmniVideoPrompt(DEMO_PROJECTS[0]);
  assert.ok(prompt.includes(DEMO_PROJECTS[0].product.name));
  assert.ok(prompt.includes('Vertical 9:16'));
  assert.ok(prompt.includes('Minh Quân'));
  assert.ok(prompt.includes('STRICT PRODUCT CONSISTENCY'));
  assert.ok(prompt.length <= 1450);

  const editPrompt = buildOmniConsistencyEditPrompt(
    'hình ảnh bàn phím chưa đồng nhất',
    DEMO_PROJECTS[0]
  );
  assert.ok(editPrompt.includes('hình ảnh bàn phím chưa đồng nhất'));
  assert.ok(editPrompt.includes('STRICT CONSISTENCY FIX'));

  const extPrompt = buildOmniExtensionPrompt(
    DEMO_PROJECTS[0],
    'Camera orbits slowly around the open case'
  );
  assert.ok(extPrompt.includes('Camera orbits slowly around the open case'));
});
