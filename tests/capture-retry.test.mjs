import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureWithRetry } from '../src/capture-retry.mjs';

const timeout = () =>
  Object.assign(new Error('Timed out'), { hresult: '0x800705B4' });

test('retries a timed-out capture after checking for pending images', async () => {
  let attempts = 0;
  let checks = 0;
  let notices = 0;
  const result = await captureWithRetry({
    capture: async () => {
      if (++attempts === 1) throw timeout();
    },
    recover: async () => {
      checks++;
      return false;
    },
    cancelled: () => false,
    retrying: () => notices++,
    wait: async () => {},
  });
  assert.equal(result, true);
  assert.equal(attempts, 2);
  assert.equal(checks, 1);
  assert.equal(notices, 1);
});

test('recovers a pending image without another shutter press', async () => {
  let attempts = 0;
  const result = await captureWithRetry({
    capture: async () => {
      attempts++;
      throw timeout();
    },
    recover: async () => true,
    cancelled: () => false,
    retrying: () => assert.fail('Should not retry'),
    wait: async () => assert.fail('Should not wait'),
  });
  assert.equal(result, true);
  assert.equal(attempts, 1);
});

test('does not retry busy errors or timeouts after cancellation', async () => {
  const busy = Object.assign(new Error('Busy'), { hresult: '0x800700AA' });
  for (const [error, isCancelled] of [
    [busy, false],
    [timeout(), true],
  ]) {
    let cancelledChecks = 0;
    await assert.rejects(
      captureWithRetry({
        capture: async () => {
          throw error;
        },
        recover: async () => assert.fail('Should not recover'),
        cancelled: () => ++cancelledChecks > 1 && isCancelled,
        retrying: () => assert.fail('Should not retry'),
        wait: async () => assert.fail('Should not wait'),
      }),
      (error) => error === busy || error.hresult === '0x800705B4',
    );
  }
});

test('stops after cancellation during the retry wait', async () => {
  let cancelled = false;
  let attempts = 0;
  const result = await captureWithRetry({
    capture: async () => {
      attempts++;
      throw timeout();
    },
    recover: async () => false,
    cancelled: () => cancelled,
    retrying: () => {},
    wait: async () => {
      cancelled = true;
    },
  });
  assert.equal(result, false);
  assert.equal(attempts, 1);
});
