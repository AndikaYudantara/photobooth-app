import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPaymentSimulation } from '../src/payment-simulation.mjs';

test('a simulated payment starts one session and cannot be reused', async () => {
  const sessions = [];
  const simulation = createPaymentSimulation(
    () => ({ service: 'ready', connected: true, sessionName: '' }),
    async (name) => sessions.push(name),
  );
  await simulation.pay();
  assert.equal(simulation.paid, true);
  assert.deepEqual(sessions, ['Photobox simulation']);
  await assert.rejects(simulation.pay(), /already been used/);
  assert.equal(sessions.length, 1);
});

test('a concurrent simulated payment cannot start another session', async () => {
  let finish;
  const wait = new Promise((resolve) => {
    finish = resolve;
  });
  let starts = 0;
  const simulation = createPaymentSimulation(
    () => ({ service: 'ready', connected: true, sessionName: '' }),
    async () => {
      starts++;
      await wait;
    },
  );
  const first = simulation.pay();
  await assert.rejects(simulation.pay(), /already being processed/);
  finish();
  await first;
  assert.equal(starts, 1);
});

test('simulation starts without a connected camera or ready camera service', async () => {
  for (const service of ['ready', 'starting']) {
    const sessions = [];
    const simulation = createPaymentSimulation(
      () => ({ service, connected: false, sessionName: '' }),
      async (name) => sessions.push(name),
    );
    await simulation.pay();
    assert.equal(simulation.paid, true);
    assert.deepEqual(sessions, ['Photobox simulation']);
  }
});

test('failed setup stays unpaid and can be retried', async () => {
  let state = { service: 'ready', connected: true, sessionName: 'Existing' };
  let fail = true;
  const simulation = createPaymentSimulation(
    () => state,
    async () => {
      if (fail) throw new Error('Cannot create session');
    },
  );
  await assert.rejects(simulation.pay(), /End the current session/);
  state = { service: 'ready', connected: false, sessionName: '' };
  await assert.rejects(simulation.pay(), /Cannot create session/);
  assert.equal(simulation.paid, false);
  fail = false;
  await simulation.pay();
  assert.equal(simulation.paid, true);
});
