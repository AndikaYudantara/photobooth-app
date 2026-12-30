import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Galleries } from './Galleries';
import { LivePreview } from './LivePreview';
import { usePrinters } from './usePrinters';

function messageOf(error: unknown) {
  return error instanceof Error
    ? error.message.replace(
        /^Error invoking remote method '[^']+': Error: /,
        '',
      )
    : String(error);
}

function duration(seconds: number) {
  const value = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
}

export function KioskApp() {
  const [state, setState] = useState<KioskState | null>(null);
  const [camera, setCamera] = useState<CameraState | null>(null);
  const [invoice, setInvoice] = useState<QrisPaymentState | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [finishConfirmOpen, setFinishConfirmOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [now, setNow] = useState(Date.now());
  const { available: printerAvailable } = usePrinters();

  useEffect(() => {
    const offKiosk = window.camera.onKioskState(setState);
    const offCamera = window.camera.onState((next) =>
      setCamera((current) => (current ? { ...current, ...next } : null)),
    );
    void window.camera
      .getKioskState()
      .then(setState)
      .catch((cause) => setError(messageOf(cause)));
    void window.camera
      .getState()
      .then(setCamera)
      .catch((cause) => setError(messageOf(cause)));
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      offKiosk();
      offCamera();
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (state?.stage !== 'payment' || state.paymentMode !== 'qris') {
      setInvoice(null);
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    async function check() {
      try {
        const result = await window.camera.checkKioskPayment();
        if (cancelled) return;
        setInvoice(result);
        setError('');
      } catch (cause) {
        if (!cancelled) setError(messageOf(cause));
      }
      if (!cancelled) timer = setTimeout(() => void check(), 5000);
    }
    void check();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [state?.stage, state?.paymentMode, state?.selected?.id]);

  useEffect(() => {
    setFinishConfirmOpen(false);
  }, [
    state?.stage,
    state?.session?.phase,
    state?.session?.reviewing,
    state?.session?.capturing,
  ]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  const session = state?.session;
  const deadline =
    session?.phase === 'capture'
      ? session.captureDeadline
      : session?.deliveryDeadline;
  const reviewing = !!session?.reviewing || !!session?.capturing;
  return (
    <div className="kiosk-shell">
      <button
        className="kiosk-admin-button"
        type="button"
        onClick={() => {
          setError('');
          setAdminOpen(true);
        }}
      >
        Admin
      </button>
      {!state && (
        <div className="kiosk-center">
          <h1>Loading photobooth...</h1>
        </div>
      )}
      {state?.stage === 'select' && (
        <div className="kiosk-center">
          <span className="kiosk-eyebrow">WELCOME TO THE PHOTOBOOTH</span>
          <h1>Choose your package</h1>
          {state.paymentMode === 'simulation' && (
            <p className="kiosk-simulation">
              SIMULATION MODE — NO PAYMENT TAKEN
            </p>
          )}
          <div className="kiosk-package-grid">
            {state.packages.map((item) => (
              <button
                key={item.id}
                className="kiosk-package"
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(() => window.camera.selectKioskPackage(item.id))
                }
              >
                <strong>{item.name}</strong>
                <span className="kiosk-price">
                  Rp{item.price.toLocaleString('id-ID')}
                </span>
                <span>
                  {item.captureLimit === 100
                    ? 'All digital photos'
                    : `${item.captureLimit} saved photo${item.captureLimit === 1 ? '' : 's'}`}{' '}
                  · {item.printLimit} print
                  {item.printLimit === 1 ? '' : 's'}
                </span>
                <span>
                  {duration(item.captureSeconds)} capture ·{' '}
                  {duration(item.deliverySeconds)} delivery
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      {state?.stage === 'payment' && state.selected && (
        <div className="kiosk-center">
          <span className="kiosk-eyebrow">{state.selected.name}</span>
          <h1>Rp{state.selected.price.toLocaleString('id-ID')}</h1>
          {state.paymentMode === 'simulation' ? (
            <>
              <p className="kiosk-simulation">
                SIMULATION ONLY — NO PAYMENT TAKEN
              </p>
              <button
                className="kiosk-primary"
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(() => window.camera.simulateKioskPayment())
                }
              >
                Simulate payment & start
              </button>
              <button
                className="kiosk-secondary"
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(() => window.camera.cancelKioskSimulation())
                }
              >
                Choose another package
              </button>
            </>
          ) : (
            <>
              {invoice?.environment === 'test' && (
                <p className="kiosk-simulation">
                  DOIT SANDBOX — NO REAL PAYMENT
                </p>
              )}
              {invoice?.status === 'pending' && invoice.qrContent && (
                <QRCodeSVG
                  value={invoice.qrContent}
                  size={250}
                  marginSize={3}
                />
              )}
              {invoice?.status === 'pending' && (
                <p>
                  Scan with your banking or e-wallet app. Waiting for
                  confirmation...
                </p>
              )}
              {invoice?.status === 'pending' && !invoice.qrContent && (
                <button
                  className="kiosk-primary"
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      setInvoice(await window.camera.checkKioskPayment(true));
                    })
                  }
                >
                  Generate a new QR
                </button>
              )}
              {invoice && !['pending', 'paid'].includes(invoice.status) && (
                <p>
                  Payment {invoice.status}. Please ask the operator for help.
                </p>
              )}
              {!invoice && !error && <p>Preparing QRIS...</p>}
              {invoice?.reference && (
                <small>Reference: {invoice.reference}</small>
              )}
            </>
          )}
        </div>
      )}
      {state?.stage === 'session' && session && (
        <>
          {session.phase === 'capture' ||
          (session.phase === 'delivery' && reviewing) ? (
            <LivePreview visible guest kioskSession={session} />
          ) : session.phase === 'delivery' && camera ? (
            <div className="kiosk-gallery">
              <Galleries
                guest
                visible
                sessionName={camera.sessionName}
                directory={camera.directory}
                lastFile={camera.lastFile}
                printerAvailable={
                  printerAvailable && session.prints < session.printLimit
                }
                onError={setError}
              />
            </div>
          ) : (
            <div className="kiosk-center">
              <h1>Finishing your session...</h1>
            </div>
          )}
          <div className="kiosk-session-bar">
            {state.paymentMode === 'simulation' && (
              <strong>SIMULATION · NO PAYMENT</strong>
            )}
            <strong>{state.selected?.name}</strong>
            <span>
              {session.phase === 'capture' ? 'Capture' : 'Delivery'}:{' '}
              {deadline ? duration((deadline - now) / 1000) : '0:00'}
            </span>
            <span>
              Photos: {session.captures}/{session.captureLimit}
            </span>
            <span>
              Prints: {session.prints}/{session.printLimit}
            </span>
            {session.phase === 'capture' && (
              <button
                type="button"
                disabled={busy || session.capturing || session.saving}
                onClick={() =>
                  void run(() => window.camera.startKioskDelivery())
                }
              >
                Finish photos / print
              </button>
            )}
            {session.phase === 'delivery' && !reviewing && (
              <button
                type="button"
                disabled={busy || session.printing || session.saving}
                onClick={() => setFinishConfirmOpen(true)}
              >
                Done
              </button>
            )}
            {session.phase === 'ended' && state.error && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(() => window.camera.finishKioskSession())
                }
              >
                Retry finishing
              </button>
            )}
          </div>
        </>
      )}
      {!adminOpen && (error || state?.error) && (
        <div className="kiosk-error" role="alert">
          {error || state?.error}
        </div>
      )}
      {finishConfirmOpen &&
        state?.stage === 'session' &&
        session?.phase === 'delivery' &&
        !reviewing && (
          <div
            className="kiosk-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="finish-session-title"
            onKeyDown={(event) => {
              if (event.key === 'Escape') setFinishConfirmOpen(false);
              if (event.key === 'Tab') {
                const buttons =
                  event.currentTarget.querySelectorAll<HTMLButtonElement>(
                    'button:not(:disabled)',
                  );
                if (!buttons.length) return;
                if (event.shiftKey && document.activeElement === buttons[0]) {
                  event.preventDefault();
                  buttons[buttons.length - 1].focus();
                } else if (
                  !event.shiftKey &&
                  document.activeElement === buttons[buttons.length - 1]
                ) {
                  event.preventDefault();
                  buttons[0].focus();
                }
              }
            }}
          >
            <div className="kiosk-modal-card">
              <h2 id="finish-session-title">End this session?</h2>
              <p>Return to package selection?</p>
              <div className="kiosk-modal-actions">
                <button
                  type="button"
                  disabled={busy || session.printing || session.saving}
                  onClick={() => {
                    setFinishConfirmOpen(false);
                    void run(() => window.camera.finishKioskSession());
                  }}
                >
                  End session
                </button>
                <button
                  type="button"
                  autoFocus
                  onClick={() => setFinishConfirmOpen(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      {adminOpen && (
        <div
          className="kiosk-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Admin PIN"
        >
          <form
            className="kiosk-modal-card"
            onSubmit={(event) => {
              event.preventDefault();
              void run(() => window.camera.unlockKiosk(pin));
            }}
          >
            <h2>Admin access</h2>
            <p>
              {state?.stage === 'session'
                ? 'Unlocking ends the current session.'
                : state?.stage === 'payment' && state.paymentMode === 'qris'
                  ? 'The pending checkout will be saved for recovery.'
                  : 'Enter the admin PIN to return to setup.'}
            </p>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              value={pin}
              onChange={(event) => setPin(event.target.value)}
              aria-label="Admin PIN"
              autoFocus
            />
            {error && <p role="alert">{error}</p>}
            <div className="kiosk-modal-actions">
              <button type="submit" disabled={busy || !pin}>
                Unlock
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setPin('');
                  setError('');
                  setAdminOpen(false);
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
