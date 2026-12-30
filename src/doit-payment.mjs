import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

export function createDoitPayment({
  file,
  apiKey,
  getState,
  startSession,
  canStart = () => true,
  fetcher = fetch,
  boothUrl = 'https://lokadewata.com/api/booth.php',
}) {
  let inFlight;
  let active = false;

  async function read() {
    try {
      const record = JSON.parse(await fs.readFile(file, 'utf8'));
      if (
        !record ||
        typeof record.reference !== 'string' ||
        !/^photobooth-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          record.reference,
        ) ||
        !Number.isSafeInteger(record.amount) ||
        record.amount < 1 ||
        !['test', 'live'].includes(record.environment) ||
        typeof record.consumed !== 'boolean' ||
        (record.orderId !== undefined &&
          record.orderId !== null &&
          (typeof record.orderId !== 'string' ||
            !/^[0-9a-f-]{36}$/i.test(record.orderId))) ||
        (record.id !== null && typeof record.id !== 'string')
      )
        throw new Error('Invalid saved payment record. Contact the operator.');
      return record;
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }

  async function write(record) {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const temporary = `${file}.tmp`;
    await fs.writeFile(temporary, JSON.stringify(record), { mode: 0o600 });
    await fs.rename(temporary, file);
  }

  async function keyInfo() {
    const key = (await apiKey())?.trim();
    const match = /^(?:pb|booth)_(test|live)_/.exec(key ?? '');
    if (!match)
      throw new Error(
        'Configure a booth token or Doit key in Photobooth settings.',
      );
    return { key, environment: match[1] };
  }

  // A booth token goes through our backend; a Doit key calls Doit directly.
  function target(key, endpoint) {
    if (!key.startsWith('booth_'))
      return {
        url: `https://pay.doit.id/v1/payments${endpoint}`,
        auth: { Authorization: `Bearer ${key}` },
      };
    const [, id, action] = endpoint.split('/');
    const query = id ? `?id=${id}${action ? `&action=${action}` : ''}` : '';
    return { url: `${boothUrl}${query}`, auth: { 'X-Booth-Token': key } };
  }

  async function request(key, endpoint, options = {}) {
    const { url, auth } = target(key, endpoint);
    const response = await fetcher(url, {
      ...options,
      headers: {
        ...auth,
        'Content-Type': 'application/json',
        ...options.headers,
      },
      // The backend itself waits on Doit, so allow it more time.
      signal: AbortSignal.timeout(key.startsWith('booth_') ? 45000 : 15000),
    });
    if (!response.ok)
      throw new Error(
        `Doit payment request failed (HTTP ${response.status}). Please contact the operator.`,
      );
    return response.json();
  }

  function validate(payment, record) {
    if (
      !payment ||
      typeof payment.id !== 'string' ||
      !payment.id ||
      payment.reference !== record.reference ||
      payment.amount !== record.amount ||
      payment.total_amount !== record.amount ||
      (record.id && payment.id !== record.id) ||
      (payment.status === 'paid' && payment.rail !== 'qris') ||
      (payment.status === 'paid' && payment.refunded_amount !== 0) ||
      (payment.qr_content && payment.rail !== 'qris') ||
      !['pending', 'paid', 'expired', 'failed', 'refunded'].includes(
        payment.status,
      )
    )
      throw new Error(
        'Doit returned an unexpected payment. Contact the operator.',
      );
    return payment;
  }

  function exclusive(action) {
    if (inFlight)
      throw new Error(
        'A payment request is already in progress. Please retry.',
      );
    inFlight = action().finally(() => {
      inFlight = undefined;
    });
    return inFlight;
  }

  return {
    get active() {
      return active;
    },
    end() {
      active = false;
    },
    async current() {
      const record = await read();
      return record
        ? {
            orderId: record.orderId ?? null,
            consumed: record.consumed,
            amount: record.amount,
          }
        : null;
    },
    /** @param {number} amount @param {string | null} [orderId] */
    async prepare(amount, orderId = null) {
      return exclusive(async () => {
        const { environment } = await keyInfo();
        if (!Number.isSafeInteger(amount) || amount < 1)
          throw new Error('Enter a positive whole-rupiah price.');
        if (
          orderId !== null &&
          (typeof orderId !== 'string' || !/^[0-9a-f-]{36}$/i.test(orderId))
        )
          throw new Error('Invalid checkout order.');
        const state = getState();
        if (state.sessionName)
          throw new Error('End the current session first.');
        if (state.service !== 'ready' || !state.connected)
          throw new Error('Connect the camera before opening QRIS checkout.');
        const previous = await read();
        if (previous && !previous.consumed) {
          if ((previous.orderId ?? null) !== orderId)
            throw new Error(
              'Another checkout is still outstanding. Contact the operator.',
            );
          if (previous.environment !== environment)
            throw new Error(
              'The outstanding payment uses a different Doit environment. Restore its key.',
            );
          if (previous.amount !== amount)
            throw new Error(
              `An outstanding payment for Rp${previous.amount} must be resolved first. Reopen it with the same price.`,
            );
          return;
        }
        if (previous && orderId !== null && previous.orderId === orderId)
          throw new Error(
            'This payment was already used. Contact the operator.',
          );
        if (previous)
          await fs.rename(
            file,
            path.join(path.dirname(file), `doit-${previous.reference}.json`),
          );
        await write({
          reference: `photobooth-${randomUUID()}`,
          amount,
          environment,
          id: null,
          consumed: false,
          orderId,
        });
      });
    },
    check(regenerate = false) {
      return exclusive(async () => {
        const { key, environment } = await keyInfo();
        const record = await read();
        if (!record || record.environment !== environment)
          throw new Error(
            'Payment record unavailable or key environment changed.',
          );
        if (record.consumed) {
          if (active) return { status: 'paid' };
          throw new Error(
            'This payment was already used. Contact the operator.',
          );
        }
        let payment;
        if (!record.id) {
          payment = validate(
            await request(key, '', {
              method: 'POST',
              headers: { 'Idempotency-Key': record.reference },
              body: JSON.stringify({
                amount: record.amount,
                rail: 'qris',
                reference: record.reference,
              }),
            }),
            record,
          );
          record.id = payment.id;
          await write(record);
        } else {
          payment = validate(
            await request(
              key,
              `/${encodeURIComponent(record.id)}${regenerate ? '/regenerate-qr' : ''}`,
              regenerate ? { method: 'POST' } : {},
            ),
            record,
          );
        }
        if (payment.status === 'paid') {
          const state = getState();
          if (
            state.sessionName ||
            state.service !== 'ready' ||
            !state.connected ||
            !canStart()
          )
            throw new Error(
              'Payment received, but the camera is not ready. Ask the operator to reconnect it and retry.',
            );
          record.consumed = true;
          await write(record);
          try {
            await startSession(
              `Photobox ${record.reference}`,
              record.orderId ?? null,
            );
          } catch (error) {
            record.consumed = false;
            await write(record);
            throw error;
          }
          active = true;
          return { status: 'paid' };
        }
        return {
          status: payment.status,
          amount: record.amount,
          reference: record.reference,
          qrContent:
            typeof payment.qr_content === 'string' ? payment.qr_content : '',
          environment,
        };
      });
    },
    archive() {
      return exclusive(async () => {
        const { key, environment } = await keyInfo();
        const record = await read();
        if (!record || record.consumed || record.environment !== environment)
          throw new Error(
            'No unresolved payment can be archived. Check the Doit portal.',
          );
        if (!record.id) {
          await fs.rename(
            file,
            path.join(path.dirname(file), `doit-${record.reference}.json`),
          );
          return 'unknown';
        }
        const payment = validate(
          await request(key, `/${encodeURIComponent(record.id)}`),
          record,
        );
        if (!['expired', 'failed', 'refunded'].includes(payment.status))
          throw new Error(
            'The payment is not expired, failed, or refunded. Reopen checkout to resolve it.',
          );
        await fs.rename(
          file,
          path.join(path.dirname(file), `doit-${record.reference}.json`),
        );
        return payment.status;
      });
    },
  };
}
