import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

function integer(value, label, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max)
    throw new Error(
      `${label} must be a whole number between ${min} and ${max}.`,
    );
  return value;
}

export function validatePackages(packages) {
  if (!Array.isArray(packages) || packages.length > 20)
    throw new Error('Provide at most 20 packages.');
  const ids = new Set();
  return packages.map((item) => {
    if (
      !item ||
      typeof item !== 'object' ||
      typeof item.id !== 'string' ||
      !/^[a-zA-Z0-9-]{1,64}$/.test(item.id) ||
      ids.has(item.id)
    )
      throw new Error('Each package needs a unique valid ID.');
    ids.add(item.id);
    if (
      typeof item.name !== 'string' ||
      !item.name.trim() ||
      item.name.trim().length > 48
    )
      throw new Error('Package names must contain 1 to 48 characters.');
    return {
      id: item.id,
      name: item.name.trim(),
      price: integer(item.price, 'Price', 1, 100000000),
      captureLimit: integer(item.captureLimit, 'Photo limit', 1, 100),
      printLimit: integer(item.printLimit, 'Print limit', 0, 100),
      captureSeconds: integer(item.captureSeconds, 'Capture seconds', 30, 3600),
      deliverySeconds: integer(
        item.deliverySeconds,
        'Delivery seconds',
        30,
        3600,
      ),
    };
  });
}

export function createKioskConfig(file, now = Date.now) {
  let failures = 0;
  let blockedUntil = 0;

  async function read() {
    try {
      const data = JSON.parse(await fs.readFile(file, 'utf8'));
      if (
        !data ||
        !['simulation', 'qris'].includes(data.paymentMode) ||
        !Array.isArray(data.packages) ||
        (data.pin !== null &&
          (!data.pin ||
            typeof data.pin.salt !== 'string' ||
            !/^[0-9a-f]{32}$/.test(data.pin.salt) ||
            typeof data.pin.hash !== 'string' ||
            !/^[0-9a-f]{64}$/.test(data.pin.hash)))
      )
        throw new Error('Invalid saved photobooth settings.');
      return {
        paymentMode: data.paymentMode,
        packages: validatePackages(data.packages),
        pin: data.pin,
      };
    } catch (error) {
      if (error.code === 'ENOENT')
        return { paymentMode: 'simulation', packages: [], pin: null };
      throw error;
    }
  }

  async function write(data) {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const temporary = `${file}.tmp`;
    await fs.writeFile(temporary, JSON.stringify(data), { mode: 0o600 });
    await fs.rename(temporary, file);
  }

  return {
    async get() {
      const data = await read();
      return {
        paymentMode: data.paymentMode,
        packages: data.packages,
        pinConfigured: !!data.pin,
      };
    },
    async save(settings) {
      if (!settings || !['simulation', 'qris'].includes(settings.paymentMode))
        throw new Error('Choose a valid payment mode.');
      const packages = validatePackages(settings.packages);
      const data = await read();
      await write({ ...data, paymentMode: settings.paymentMode, packages });
    },
    async setPin(pin) {
      if (typeof pin !== 'string' || !/^\d{4,8}$/.test(pin))
        throw new Error('The admin PIN must contain 4 to 8 digits.');
      const data = await read();
      const salt = randomBytes(16).toString('hex');
      const hash = scryptSync(pin, salt, 32).toString('hex');
      await write({ ...data, pin: { salt, hash } });
      failures = 0;
      blockedUntil = 0;
    },
    async verifyPin(pin) {
      if (now() < blockedUntil)
        throw new Error('Too many incorrect PIN attempts. Wait 30 seconds.');
      const data = await read();
      if (!data.pin)
        throw new Error('Set an admin PIN before starting photobooth mode.');
      const candidate =
        typeof pin === 'string' && /^\d{4,8}$/.test(pin) ? pin : '';
      const actual = scryptSync(candidate, data.pin.salt, 32);
      const valid = timingSafeEqual(actual, Buffer.from(data.pin.hash, 'hex'));
      if (!valid) {
        failures++;
        if (failures >= 5) {
          blockedUntil = now() + 30000;
          failures = 0;
        }
        throw new Error('Incorrect admin PIN.');
      }
      failures = 0;
      return true;
    },
  };
}
