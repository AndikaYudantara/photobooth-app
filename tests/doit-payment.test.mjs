import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createDoitPayment } from '../src/doit-payment.mjs';

async function fixture(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'photobooth-doit-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'payment.json');
  const state = { service: 'ready', connected: true, sessionName: '' };
  const calls = [];
  let status = 'pending';
  let responseOverride = {};
  let fail = false;
  let starts = 0;
  const fetcher = async (url, options) => {
    calls.push({ url, options });
    if (fail) throw new Error('network unavailable');
    const record = JSON.parse(await readFile(file, 'utf8'));
    return {
      ok: true,
      json: async () => ({
        id: 'pay_test',
        reference: record.reference,
        amount: record.amount,
        total_amount: record.amount,
        status,
        rail: 'qris',
        qr_content: 'qr-data',
        refunded_amount: 0,
        ...responseOverride,
      }),
    };
  };
  const make = () =>
    createDoitPayment({
      file,
      apiKey: async () => 'pb_test_fixture',
      getState: () => state,
      fetcher,
      startSession: async () => {
        starts++;
        state.sessionName = 'paid session';
      },
    });
  return {
    file,
    state,
    calls,
    make,
    setStatus(value) {
      status = value;
    },
    setOverride(value) {
      responseOverride = value;
    },
    setFail(value) {
      fail = value;
    },
    get starts() {
      return starts;
    },
  };
}

test('booth token routes every request through the backend without a Doit key', async (t) => {
  const f = await fixture(t);
  const payment = createDoitPayment({
    file: f.file,
    apiKey: async () => 'booth_test_fixture',
    boothUrl: 'https://booth.example/api/booth.php',
    getState: () => f.state,
    startSession: async () => {},
    fetcher: async (url, options) => {
      f.calls.push({ url, options });
      const record = JSON.parse(await readFile(f.file, 'utf8'));
      return {
        ok: true,
        json: async () => ({
          id: 'pay_test',
          reference: record.reference,
          amount: record.amount,
          total_amount: record.amount,
          status: 'pending',
          rail: 'qris',
          qr_content: 'qr-data',
          refunded_amount: 0,
        }),
      };
    },
  });
  await payment.prepare(10000);
  assert.equal((await payment.check()).environment, 'test');
  await payment.check();
  await payment.check(true);
  assert.deepEqual(
    f.calls.map((call) => call.url),
    [
      'https://booth.example/api/booth.php',
      'https://booth.example/api/booth.php?id=pay_test',
      'https://booth.example/api/booth.php?id=pay_test&action=regenerate-qr',
    ],
  );
  for (const { options } of f.calls) {
    assert.equal(options.headers['X-Booth-Token'], 'booth_test_fixture');
    assert.equal(options.headers.Authorization, undefined);
  }
});

test('pending checkout survives restart and only verified payment starts one session', async (t) => {
  const f = await fixture(t);
  let payment = f.make();
  await payment.prepare(20000);
  const pending = await payment.check();
  assert.equal(pending.status, 'pending');
  assert.equal(pending.qrContent, 'qr-data');
  assert.equal(f.starts, 0);
  payment = f.make();
  await payment.prepare(20000);
  f.setStatus('paid');
  assert.equal((await payment.check()).status, 'paid');
  assert.equal(payment.active, true);
  assert.equal((await payment.check()).status, 'paid');
  assert.equal(f.starts, 1);
  payment = f.make();
  await assert.rejects(payment.check(), /already used/);
});

test('creation retries retain the original idempotency key and price', async (t) => {
  const f = await fixture(t);
  const payment = f.make();
  await payment.prepare(20000);
  f.setFail(true);
  await assert.rejects(payment.check(), /network unavailable/);
  await assert.rejects(payment.prepare(30000), /outstanding payment/);
  f.setFail(false);
  await payment.check();
  assert.equal(
    f.calls[0].options.headers['Idempotency-Key'],
    f.calls[1].options.headers['Idempotency-Key'],
  );
  assert.equal(f.calls.length, 2);
});

test('mismatched provider data and unavailable camera cannot unlock', async (t) => {
  const f = await fixture(t);
  const payment = f.make();
  await payment.prepare(20000);
  f.setStatus('paid');
  f.setOverride({ amount: 1 });
  await assert.rejects(payment.check(), /unexpected payment/);
  f.setOverride({ total_amount: 1 });
  await assert.rejects(payment.check(), /unexpected payment/);
  f.setOverride({ refunded_amount: 1 });
  await assert.rejects(payment.check(), /unexpected payment/);
  f.setOverride({});
  f.state.connected = false;
  await assert.rejects(payment.check(), /Payment received/);
  assert.equal(f.starts, 0);
  f.state.connected = true;
  await payment.check();
  assert.equal(f.starts, 1);
});

test('expired payments remain recoverable until explicitly archived', async (t) => {
  const f = await fixture(t);
  const payment = f.make();
  await payment.prepare(20000);
  await payment.check();
  await assert.rejects(payment.archive(), /not expired/);
  f.setStatus('expired');
  assert.equal((await payment.check()).status, 'expired');
  f.setStatus('paid');
  assert.equal((await payment.check()).status, 'paid');
  assert.equal(f.starts, 1);
});

test('an expired payment can be archived and a new invoice prepared', async (t) => {
  const f = await fixture(t);
  const payment = f.make();
  await payment.prepare(20000);
  await payment.check();
  f.setStatus('expired');
  assert.equal(await payment.archive(), 'expired');
  await payment.prepare(30000);
  assert.equal(JSON.parse(await readFile(f.file, 'utf8')).amount, 30000);
});

test('paid checkout waits for the guest display and failed session start is retryable', async (t) => {
  const f = await fixture(t);
  let displayOpen = false;
  let starts = 0;
  const payment = createDoitPayment({
    file: f.file,
    apiKey: () => 'pb_test_fixture',
    getState: () => f.state,
    canStart: () => displayOpen,
    startSession: async () => {
      starts++;
      if (starts === 1) throw new Error('Cannot start session');
    },
    fetcher: async () => {
      const record = JSON.parse(await readFile(f.file, 'utf8'));
      return {
        ok: true,
        json: async () => ({
          id: 'pay_test',
          reference: record.reference,
          amount: record.amount,
          total_amount: record.amount,
          status: 'paid',
          rail: 'qris',
          refunded_amount: 0,
        }),
      };
    },
  });
  await payment.prepare(20000);
  await assert.rejects(payment.check(), /Payment received/);
  displayOpen = true;
  await assert.rejects(payment.check(), /Cannot start session/);
  assert.equal((await payment.check()).status, 'paid');
  assert.equal(starts, 2);
});

test('an unconfirmed creation can be archived without losing its reference', async (t) => {
  const f = await fixture(t);
  const payment = f.make();
  await payment.prepare(20000);
  const oldRecord = JSON.parse(await readFile(f.file, 'utf8'));
  f.setFail(true);
  await assert.rejects(payment.check(), /network unavailable/);
  assert.equal(await payment.archive(), 'unknown');
  const archived = path.join(
    path.dirname(f.file),
    `doit-${oldRecord.reference}.json`,
  );
  assert.equal(
    JSON.parse(await readFile(archived, 'utf8')).reference,
    oldRecord.reference,
  );
  await payment.prepare(30000);
});

test('a consumed invoice is retained when preparing the next checkout', async (t) => {
  const f = await fixture(t);
  const payment = f.make();
  await payment.prepare(20000);
  f.setStatus('paid');
  await payment.check();
  f.state.sessionName = '';
  payment.end();
  await payment.prepare(30000);
  const files = await readdir(path.dirname(f.file));
  assert.equal(files.filter((name) => name.startsWith('doit-')).length, 1);
});

test('checkout orders cannot share or reuse a payment even at the same price', async (t) => {
  const f = await fixture(t);
  const payment = f.make();
  const first = '00000000-0000-4000-8000-000000000001';
  const second = '00000000-0000-4000-8000-000000000002';
  await payment.prepare(20000, first);
  await payment.check();
  await assert.rejects(payment.prepare(20000, second), /another checkout/i);
  f.setStatus('paid');
  await payment.check();
  f.state.sessionName = '';
  payment.end();
  await assert.rejects(payment.prepare(20000, first), /already used/i);
  await payment.prepare(20000, second);
  assert.equal((await payment.current()).orderId, second);
});
