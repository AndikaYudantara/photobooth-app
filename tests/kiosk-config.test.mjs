import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createKioskConfig, validatePackages } from '../src/kiosk-config.mjs';

const item = {
  id: 'basic',
  name: 'Basic',
  price: 20000,
  captureLimit: 3,
  printLimit: 0,
  captureSeconds: 300,
  deliverySeconds: 120,
};

test('settings persist without exposing the PIN and reject invalid packages', async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'photobooth-config-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'config.json');
  const config = createKioskConfig(file);
  await config.save({ paymentMode: 'qris', packages: [item] });
  await config.setPin('2468');
  const saved = await config.get();
  assert.deepEqual(saved.packages, [item]);
  assert.equal(saved.pinConfigured, true);
  assert.equal(saved.paymentMode, 'qris');
  assert.equal((await readFile(file, 'utf8')).includes('2468'), false);
  assert.equal(await config.verifyPin('2468'), true);
  assert.throws(() => validatePackages([item, item]), /unique/);
  assert.throws(() => validatePackages([{ ...item, price: -1 }]), /Price/);
});

test('PIN attempts are throttled and a correct PIN unlocks after cooldown', async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'photobooth-pin-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  let time = 0;
  const config = createKioskConfig(path.join(dir, 'config.json'), () => time);
  await config.setPin('2468');
  for (let i = 0; i < 5; i++)
    await assert.rejects(config.verifyPin('0000'), /Incorrect/);
  await assert.rejects(config.verifyPin('2468'), /Wait/);
  time = 30000;
  assert.equal(await config.verifyPin('2468'), true);
});
