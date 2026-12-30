import { useEffect, useState } from 'react';

type SettingsDraft = Pick<KioskSettings, 'packages' | 'paymentMode'>;

// 100 saved photos is the maximum and is shown to guests as "all digital".
const STANDARD_PACKAGES: PhotoboothPackage[] = [
  {
    id: 'basic',
    name: 'Basic',
    price: 10000,
    captureLimit: 3,
    printLimit: 0,
    captureSeconds: 180,
    deliverySeconds: 120,
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 20000,
    captureLimit: 5,
    printLimit: 1,
    captureSeconds: 300,
    deliverySeconds: 180,
  },
  {
    id: 'pro-max',
    name: 'Pro Max',
    price: 30000,
    captureLimit: 100,
    printLimit: 3,
    captureSeconds: 360,
    deliverySeconds: 240,
  },
];

export function KioskSettings({ onBack }: { onBack: () => void }) {
  const [draft, setDraft] = useState<SettingsDraft>({
    packages: [],
    paymentMode: 'simulation',
  });
  const [pinConfigured, setPinConfigured] = useState(false);
  const [keyEnvironment, setKeyEnvironment] =
    useState<KioskSettings['keyEnvironment']>('missing');
  const [keySource, setKeySource] =
    useState<KioskSettings['keySource']>('missing');
  const [doitKey, setDoitKey] = useState('');
  const [pin, setPin] = useState('');
  const [sameMonitor, setSameMonitor] = useState(false);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');

  function updateKeyStatus(settings: KioskSettings) {
    setKeyEnvironment(settings.keyEnvironment);
    setKeySource(settings.keySource);
  }

  async function load() {
    const settings = await window.camera.getKioskSettings();
    setDraft({
      packages: settings.packages,
      paymentMode: settings.paymentMode,
    });
    setPinConfigured(settings.pinConfigured);
    updateKeyStatus(settings);
  }

  useEffect(() => {
    void load()
      .catch((error: unknown) =>
        setMessage(error instanceof Error ? error.message : String(error)),
      )
      .finally(() => setBusy(false));
  }, []);

  async function run(action: () => Promise<void>, success = '') {
    setBusy(true);
    setMessage('');
    try {
      await action();
      setMessage(success);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message.replace(
              /^Error invoking remote method '[^']+': Error: /,
              '',
            )
          : String(error),
      );
    } finally {
      setBusy(false);
    }
  }

  function updatePackage(id: string, patch: Partial<PhotoboothPackage>) {
    setDraft((current) => ({
      ...current,
      packages: current.packages.map((item) =>
        item.id === id ? { ...item, ...patch } : item,
      ),
    }));
  }

  return (
    <div className="kiosk-settings-page">
      <header className="kiosk-settings-header">
        <button
          type="button"
          className="secondary-button"
          onClick={onBack}
          disabled={busy}
        >
          Back to studio
        </button>
        <h1>Photobooth settings</h1>
      </header>
      <p>
        Configure packages, payment mode, camera, and printer before starting.
      </p>
      <section className="kiosk-settings-section">
        <h2>Payment</h2>
        <label>
          Payment mode
          <select
            value={draft.paymentMode}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                paymentMode:
                  event.target.value === 'qris' ? 'qris' : 'simulation',
              }))
            }
          >
            <option value="simulation">Simulation — no payment taken</option>
            <option value="qris">Doit QRIS</option>
          </select>
        </label>
        <p>
          Payment key:{' '}
          {keyEnvironment === 'test'
            ? 'sandbox'
            : keyEnvironment === 'live'
              ? 'LIVE — real charges'
              : 'not configured'}
          {keySource === 'saved'
            ? ' (saved in this app)'
            : keySource === 'environment'
              ? ' (environment)'
              : ''}
          .
        </p>
        <p>
          Save a key here to use it in the installed app. It is encrypted for
          this Windows account.
        </p>
        <div className="kiosk-settings-row">
          <input
            type="password"
            autoComplete="new-password"
            value={doitKey}
            onChange={(event) => setDoitKey(event.target.value)}
            aria-label="Booth token or Doit API key"
            placeholder="booth_test_... (or pb_test_...)"
          />
          <button
            type="button"
            disabled={busy || !doitKey.trim()}
            onClick={() =>
              void run(async () => {
                await window.camera.setDoitKey(doitKey);
                setDoitKey('');
                updateKeyStatus(await window.camera.getKioskSettings());
              }, 'Doit key saved.')
            }
          >
            Save key
          </button>
          {keySource === 'saved' && (
            <button
              type="button"
              className="secondary-button"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await window.camera.clearDoitKey();
                  setDoitKey('');
                  updateKeyStatus(await window.camera.getKioskSettings());
                }, 'Saved Doit key removed.')
              }
            >
              Remove saved key
            </button>
          )}
        </div>
      </section>
      <section className="kiosk-settings-section">
        <h2>Admin PIN</h2>
        <p>
          {pinConfigured
            ? 'PIN configured. Enter a new PIN to replace it.'
            : 'Set a 4–8 digit PIN before starting.'}
        </p>
        <div className="kiosk-settings-row">
          <input
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            maxLength={8}
            value={pin}
            onChange={(event) => setPin(event.target.value)}
            aria-label="Admin PIN"
            placeholder="4–8 digits"
          />
          <button
            type="button"
            disabled={busy || !pin}
            onClick={() =>
              void run(async () => {
                await window.camera.setKioskPin(pin);
                setPin('');
                setPinConfigured(true);
              }, 'Admin PIN saved.')
            }
          >
            Save PIN
          </button>
        </div>
      </section>
      <section className="kiosk-settings-section">
        <h2>Packages</h2>
        <p>
          Photo limits count saved final designs. Prints are available during
          delivery; set prints to 0 for digital-only packages.
        </p>
        {draft.packages.map((item) => (
          <fieldset className="kiosk-package-editor" key={item.id}>
            <legend>{item.name || 'New package'}</legend>
            <label>
              Name
              <input
                value={item.name}
                maxLength={48}
                onChange={(event) =>
                  updatePackage(item.id, { name: event.target.value })
                }
              />
            </label>
            <label>
              Price (Rp)
              <input
                type="number"
                min="1"
                step="1"
                value={item.price}
                onChange={(event) =>
                  updatePackage(item.id, { price: Number(event.target.value) })
                }
              />
            </label>
            <label>
              Saved photos
              <input
                type="number"
                min="1"
                max="100"
                step="1"
                value={item.captureLimit}
                onChange={(event) =>
                  updatePackage(item.id, {
                    captureLimit: Number(event.target.value),
                  })
                }
              />
            </label>
            <label>
              Prints
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={item.printLimit}
                onChange={(event) =>
                  updatePackage(item.id, {
                    printLimit: Number(event.target.value),
                  })
                }
              />
            </label>
            <label>
              Capture time (seconds)
              <input
                type="number"
                min="30"
                max="3600"
                step="1"
                value={item.captureSeconds}
                onChange={(event) =>
                  updatePackage(item.id, {
                    captureSeconds: Number(event.target.value),
                  })
                }
              />
            </label>
            <label>
              Delivery time (seconds)
              <input
                type="number"
                min="30"
                max="3600"
                step="1"
                value={item.deliverySeconds}
                onChange={(event) =>
                  updatePackage(item.id, {
                    deliverySeconds: Number(event.target.value),
                  })
                }
              />
            </label>
            <button
              type="button"
              className="secondary-button"
              onClick={() =>
                setDraft((current) => ({
                  ...current,
                  packages: current.packages.filter(
                    (entry) => entry.id !== item.id,
                  ),
                }))
              }
            >
              Remove package
            </button>
          </fieldset>
        ))}
        <button
          type="button"
          className="secondary-button"
          disabled={draft.packages.length >= 20}
          onClick={() =>
            setDraft((current) => ({
              ...current,
              packages: [
                ...current.packages,
                {
                  id: crypto.randomUUID(),
                  name: 'New package',
                  price: 20000,
                  captureLimit: 3,
                  printLimit: 0,
                  captureSeconds: 300,
                  deliverySeconds: 120,
                },
              ],
            }))
          }
        >
          Add package
        </button>
        <button
          type="button"
          className="secondary-button"
          disabled={busy}
          onClick={() => {
            if (
              !draft.packages.length ||
              confirm('Replace the packages with Basic, Pro, and Pro Max?')
            )
              setDraft((current) => ({
                ...current,
                packages: STANDARD_PACKAGES,
              }));
          }}
        >
          Use standard packages
        </button>
      </section>
      <div className="kiosk-settings-actions">
        <label className="kiosk-same-monitor">
          <input
            type="checkbox"
            checked={sameMonitor}
            disabled={busy}
            onChange={(event) => setSameMonitor(event.target.checked)}
          />
          This monitor
        </label>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void run(
              () => window.camera.saveKioskSettings(draft),
              'Settings saved.',
            )
          }
        >
          Save settings
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await window.camera.saveKioskSettings(draft);
              await window.camera.startKiosk(sameMonitor);
              onBack();
            })
          }
        >
          Start photobooth mode
        </button>
        <button
          type="button"
          className="secondary-button"
          disabled={busy}
          onClick={() => {
            if (
              confirm(
                'Resolve the saved kiosk checkout only after checking Doit. Late or unconfirmed payments may still arrive and need manual assistance or refund.',
              )
            )
              void run(
                () => window.camera.resolveKioskPayment(),
                'Saved checkout resolved. Continue reconciling late payments in Doit.',
              );
          }}
        >
          Resolve saved QRIS checkout
        </button>
      </div>
      {message && (
        <p role="status" className="kiosk-settings-message">
          {message}
        </p>
      )}
    </div>
  );
}
