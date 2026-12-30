import { promises as fs } from 'node:fs';
import path from 'node:path';

function validKey(key) {
  return (
    typeof key === 'string' &&
    /^(pb|booth)_(test|live)_\S+$/.test(key) &&
    key.length <= 512
  );
}

export function createDoitKeyStore(file, encryption, environmentKey) {
  return {
    async get() {
      let data;
      try {
        data = await fs.readFile(file);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        const key = environmentKey()?.trim() ?? '';
        return { key, source: key ? 'environment' : 'missing' };
      }
      if (!encryption.isEncryptionAvailable())
        throw new Error(
          'Credential encryption is unavailable. Cannot read the saved Doit key.',
        );
      let key;
      try {
        key = encryption.decryptString(data);
      } catch {
        throw new Error(
          'Cannot decrypt the saved Doit key. Save it again in Photobooth settings.',
        );
      }
      if (!validKey(key))
        throw new Error(
          'The saved Doit key is invalid. Save it again in Photobooth settings.',
        );
      return { key, source: 'saved' };
    },
    async save(value) {
      const key = typeof value === 'string' ? value.trim() : '';
      if (!validKey(key))
        throw new Error(
          'Enter a booth token (booth_test_ / booth_live_) or a valid Doit key (pb_test_ / pb_live_).',
        );
      if (!encryption.isEncryptionAvailable())
        throw new Error(
          'Credential encryption is unavailable. The Doit key was not saved.',
        );
      const encrypted = encryption.encryptString(key);
      await fs.mkdir(path.dirname(file), { recursive: true });
      const temporary = `${file}.tmp`;
      await fs.writeFile(temporary, encrypted, { mode: 0o600 });
      await fs.rename(temporary, file);
    },
    async clear() {
      try {
        await fs.unlink(file);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    },
  };
}
