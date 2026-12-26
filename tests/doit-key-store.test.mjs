import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createDoitKeyStore } from '../src/doit-key-store.mjs';

const encryption = {
  isEncryptionAvailable: () => true,
  encryptString: (value) => Buffer.from(value).reverse(),
  decryptString: (value) => Buffer.from(value).reverse().toString(),
};

test('saved encrypted key survives restart, overrides the environment, and can be removed', async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'photobooth-key-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'key.bin');
  const create = () =>
    createDoitKeyStore(file, encryption, () => 'pb_test_env');
  assert.deepEqual(await create().get(), {
    key: 'pb_test_env',
    source: 'environment',
  });
  await create().save('  pb_live_saved  ');
  assert.equal((await readFile(file)).includes('pb_live_saved'), false);
  assert.deepEqual(await create().get(), {
    key: 'pb_live_saved',
    source: 'saved',
  });
  await create().clear();
  assert.deepEqual(await create().get(), {
    key: 'pb_test_env',
    source: 'environment',
  });
  assert.deepEqual(
    await createDoitKeyStore(file, encryption, () => undefined).get(),
    { key: '', source: 'missing' },
  );
});

test('invalid keys and unavailable or damaged encryption fail without replacing the saved key', async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'photobooth-key-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'key.bin');
  const store = createDoitKeyStore(file, encryption, () => 'pb_test_env');
  await store.save('pb_test_existing');
  await assert.rejects(store.save('pb_test_'), /valid Doit key/);
  const unavailable = createDoitKeyStore(
    file,
    { ...encryption, isEncryptionAvailable: () => false },
    () => 'pb_test_env',
  );
  await assert.rejects(
    unavailable.save('pb_live_new'),
    /encryption is unavailable/,
  );
  await assert.rejects(unavailable.get(), /encryption is unavailable/);
  assert.equal((await store.get()).key, 'pb_test_existing');
  await writeFile(file, 'damaged');
  await assert.rejects(store.get(), /saved Doit key is invalid/);
});
