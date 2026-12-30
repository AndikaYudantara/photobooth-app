import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Aperture,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  BatteryWarning,
  Camera,
  Check,
  CircleAlert,
  FolderOpen,
  Image,
  Power,
  RefreshCw,
  Download,
  Usb,
  Focus,
  Monitor,
  Menu,
  Printer,
  LayoutTemplate,
} from 'lucide-react';
import './index.css';
import { CameraSettingsPanel } from './CameraSettingsPanel';
import { Galleries } from './Galleries';
import { TemplateEditor } from './TemplateEditor';
import { CUSTOM_PREFIX, loadTemplates, type Template } from './templates';
import { LivePreview } from './LivePreview';
import { composeLayout, MIRROR_STORAGE_KEY } from './compose';
import { LAYOUTS, TIMER_OPTIONS } from './print-options.mjs';
import { usePrinters } from './usePrinters';
import { useDrive } from './useDrive';
import { KioskSettings } from './KioskSettings';
import { KioskApp } from './KioskApp';

const initial: CameraState = {
  service: 'starting',
  connected: false,
  message: 'Starting camera service...',
  lastFile: '',
  preview: '',
  directory: '',
  sessionName: '',
  timerSeconds: 0,
  countdown: 0,
  layoutId: 'landscape-1',
  filterId: 'none',
  shot: 0,
  shots: 0,
  finalPreview: '',
  settings: null,
  focus: 'released',
};

function App() {
  const [camera, setCamera] = useState(initial);
  const [busy, setBusy] = useState('');
  const [view, setView] = useState<
    'live' | 'gallery' | 'template' | 'packages'
  >('live');

  const [failed, setFailed] = useState(false);
  const [guestMode, setGuestMode] = useState<'guest' | 'kiosk' | null>(null);
  const [sameMonitor, setSameMonitor] = useState(false);
  const [sessionInput, setSessionInput] = useState('');
  const [templates, setTemplates] = useState<Template[]>(loadTemplates);
  const { printers, available: printerAvailable } = usePrinters();
  const [printerError, setPrinterError] = useState('');
  const [checkingPrinters, setCheckingPrinters] = useState(false);
  const [openingPrinterPreferences, setOpeningPrinterPreferences] =
    useState(false);
  const [printerPreferencesError, setPrinterPreferencesError] = useState('');
  const [savingPrintMargin, setSavingPrintMargin] = useState(false);
  const [printMarginError, setPrintMarginError] = useState('');
  const drive = useDrive();
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveError, setDriveError] = useState('');

  async function connectDrive() {
    setDriveBusy(true);
    setDriveError('');
    try {
      await window.camera.connectDrive();
    } catch (error) {
      setDriveError(
        error instanceof Error
          ? error.message.replace(
              /^Error invoking remote method '[^']+': Error: /,
              '',
            )
          : String(error),
      );
    } finally {
      setDriveBusy(false);
    }
  }

  async function retryDrive() {
    setDriveError('');
    try {
      await window.camera.retryDrive();
    } catch (error) {
      setDriveError(
        error instanceof Error
          ? error.message.replace(
              /^Error invoking remote method '[^']+': Error: /,
              '',
            )
          : String(error),
      );
    }
  }

  async function refreshPrinters() {
    setCheckingPrinters(true);
    try {
      await window.camera.refreshPrinters();
      setPrinterError('');
    } catch (error) {
      setPrinterError(
        error instanceof Error
          ? error.message.replace(
              /^Error invoking remote method '[^']+': Error: /,
              '',
            )
          : String(error),
      );
    } finally {
      setCheckingPrinters(false);
    }
  }

  useEffect(() => {
    void refreshPrinters();
    const timer = setInterval(() => void refreshPrinters(), 30000);
    return () => clearInterval(timer);
  }, []);

  async function changePrinter(name: string) {
    try {
      await window.camera.selectPrinter(name);
      setPrinterError('');
    } catch (error) {
      setPrinterError(
        error instanceof Error
          ? error.message.replace(
              /^Error invoking remote method '[^']+': Error: /,
              '',
            )
          : String(error),
      );
    }
  }

  async function openPrinterPreferences() {
    setOpeningPrinterPreferences(true);
    setPrinterPreferencesError('');
    try {
      await window.camera.openPrinterPreferences();
    } catch (error) {
      setPrinterPreferencesError(
        error instanceof Error
          ? error.message.replace(
              /^Error invoking remote method '[^']+': Error: /,
              '',
            )
          : String(error),
      );
    } finally {
      setOpeningPrinterPreferences(false);
    }
  }

  async function changePrintMargin(value: number) {
    setSavingPrintMargin(true);
    try {
      await window.camera.setPrintSafeMargin(value);
      setPrintMarginError('');
    } catch (error) {
      setPrintMarginError(
        error instanceof Error
          ? error.message.replace(
              /^Error invoking remote method '[^']+': Error: /,
              '',
            )
          : String(error),
      );
    } finally {
      setSavingPrintMargin(false);
    }
  }

  useEffect(() => {
    if (view !== 'template') setTemplates(loadTemplates());
  }, [view]);

  // Keep the main process in sync when the active custom template is edited or deleted.
  useEffect(() => {
    if (
      guestMode === 'kiosk' ||
      !camera.layoutId.startsWith(CUSTOM_PREFIX) ||
      camera.shots > 0
    )
      return;
    const active = templates.find(
      (item) => CUSTOM_PREFIX + item.id === camera.layoutId,
    );
    void window.camera
      .setLayout(active ? camera.layoutId : 'landscape-1', active?.slots.length)
      .catch(() => undefined);
  }, [templates, camera.layoutId, camera.shots, guestMode]);

  async function sessionAction(action: () => Promise<void>) {
    try {
      await action();
    } catch (error) {
      setFailed(true);
      setCamera((current) => ({
        ...current,
        message:
          error instanceof Error
            ? error.message.replace(
                /^Error invoking remote method '[^']+': Error: /,
                '',
              )
            : String(error),
      }));
    }
  }

  useEffect(() => {
    const unsubscribe = window.camera.onState((next) => {
      if (next.message !== undefined) setFailed(false);
      setCamera((current) => ({ ...current, ...next }));
    });
    let receivedGuestUpdate = false;
    const offGuest = window.camera.onGuest((mode) => {
      receivedGuestUpdate = true;
      setGuestMode(mode);
    });
    void window.camera.getGuestMode().then((mode) => {
      if (!receivedGuestUpdate) setGuestMode(mode);
    });
    const offCompose = window.camera.onCompose((id, payload) => {
      composeLayout(
        payload.layoutId,
        payload.filterId,
        payload.images,
        localStorage.getItem(MIRROR_STORAGE_KEY) === 'true',
      )
        .then((data) => window.camera.finishCompose(id, data))
        .catch((error) =>
          window.camera.finishCompose(
            id,
            undefined,
            error instanceof Error ? error.message : String(error),
          ),
        );
    });
    void window.camera
      .getState()
      .then((next) => setCamera((current) => ({ ...current, ...next })));
    return () => {
      unsubscribe();
      offGuest();
      offCompose();
    };
  }, []);

  async function run(
    action:
      | 'connect'
      | 'disconnect'
      | 'capture'
      | 'download'
      | 'focus'
      | 'focus-release',
  ) {
    setBusy(action);
    try {
      await window.camera.command(action);
    } catch (error) {
      setFailed(true);
      setCamera((current) => ({
        ...current,
        message:
          error instanceof Error
            ? error.message.replace(
                /^Error invoking remote method '[^']+': Error: /,
                '',
              )
            : String(error),
      }));
    } finally {
      setBusy('');
    }
  }

  async function restart() {
    setBusy('restart');
    try {
      await window.camera.restart();
    } catch (error) {
      setFailed(true);
      setCamera((current) => ({
        ...current,
        message:
          error instanceof Error
            ? error.message.replace(
                /^Error invoking remote method '[^']+': Error: /,
                '',
              )
            : String(error),
      }));
    } finally {
      setBusy('');
    }
  }

  async function changeProperty(code: string, valueHex: string) {
    setBusy('setting');
    try {
      await window.camera.setProperty(code, valueHex);
    } catch (error) {
      setFailed(true);
      setCamera((current) => ({
        ...current,
        message:
          error instanceof Error
            ? error.message.replace(
                /^Error invoking remote method '[^']+': Error: /,
                '',
              )
            : String(error),
      }));
    } finally {
      setBusy('');
    }
  }

  const ready = camera.service === 'ready';
  const kioskRunning = guestMode === 'kiosk';
  const battery = camera.connected ? (camera.settings?.battery ?? null) : null;
  const BatteryIcon =
    battery === null
      ? BatteryFull
      : battery < 15
        ? BatteryWarning
        : battery < 35
          ? BatteryLow
          : battery < 75
            ? BatteryMedium
            : BatteryFull;
  if (view === 'packages')
    return <KioskSettings onBack={() => setView('live')} />;
  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <Aperture size={21} />
          </div>
          <div>
            <strong>photobooth</strong>
            <span>LOKA DEWATA PRODUCTION</span>
          </div>
        </div>
        <div className="header-right">
          <button
            type="button"
            className="secondary-button"
            disabled={kioskRunning}
            onClick={() => setView('packages')}
          >
            Photobooth settings
          </button>
          <span className="header-label">STATUS</span>
          <span className={`status-pill ${camera.connected ? 'online' : ''}`}>
            <i />
            {camera.connected ? 'Camera connected' : 'Camera offline'}
          </span>
        </div>
      </header>
      <main className="workspace">
        <div className="page-heading">
          <div>
            <div className="eyebrow">
              <span /> CAPTURE STUDIO
            </div>
            <h1>Make a moment.</h1>
            <p>Your camera, your frame, your story.</p>
            {kioskRunning && (
              <p role="status">
                Photobooth is running. Use its window to manage photos and
                sessions.
              </p>
            )}
          </div>
          <div className="edition">
            PHOTOBOOTH <span> / </span> 01
          </div>
        </div>
        <div className="studio-grid">
          <section className="capture-area" aria-label="Camera preview">
            <div className="section-bar">
              <div
                className="preview-tabs"
                role="group"
                aria-label="Preview view"
              >
                <button
                  className={view === 'live' ? 'active' : ''}
                  aria-pressed={view === 'live'}
                  onClick={() => setView('live')}
                >
                  <Camera size={16} /> LIVE
                </button>
                <button
                  className={view === 'gallery' ? 'active' : ''}
                  aria-pressed={view === 'gallery'}
                  onClick={() => setView('gallery')}
                >
                  <Image size={16} /> GALLERIES
                </button>
                <button
                  className={view === 'template' ? 'active' : ''}
                  aria-pressed={view === 'template'}
                  disabled={kioskRunning}
                  onClick={() => setView('template')}
                >
                  <LayoutTemplate size={16} /> TEMPLATE EDITOR
                </button>
              </div>
            </div>
            {view === 'template' && <TemplateEditor />}
            <LivePreview
              visible={view === 'live'}
              controlsLocked={kioskRunning}
            />
            <Galleries
              visible={view === 'gallery'}
              sessionName={camera.sessionName}
              directory={camera.directory}
              lastFile={camera.lastFile}
              printerAvailable={printerAvailable && !kioskRunning}
              onError={(message) => {
                setFailed(true);
                setCamera((current) => ({ ...current, message }));
              }}
            />
            <div className="photo-footer" hidden={view !== 'live'}>
              <div>
                <span className="footer-label">LAST CAPTURE</span>
                <strong>{camera.lastFile || 'No photos yet'}</strong>
              </div>
              <button
                className="icon-button"
                title="Open photos folder"
                aria-label="Open photos folder"
                onClick={() => {
                  void window.camera.openFolder().then((error) => {
                    if (error)
                      setCamera((current) => ({ ...current, message: error }));
                  });
                }}
              >
                <FolderOpen size={19} />
              </button>
            </div>
            <div
              className="capture-actions"
              aria-label="Capture controls"
              hidden={view !== 'live'}
            >
              <div className="capture-buttons">
                <button
                  className={`focus-button ${camera.focus !== 'released' ? 'active' : ''}`}
                  disabled={
                    kioskRunning || !ready || !camera.connected || !!busy
                  }
                  aria-pressed={
                    camera.focus === 'unknown'
                      ? 'mixed'
                      : camera.focus === 'held'
                  }
                  title={
                    camera.focus === 'released'
                      ? 'Press and hold the half shutter to focus'
                      : 'Release the half shutter'
                  }
                  onClick={() =>
                    void run(
                      camera.focus === 'released' ? 'focus' : 'focus-release',
                    )
                  }
                >
                  <Focus size={17} />
                  {busy === 'focus'
                    ? 'Focusing...'
                    : busy === 'focus-release'
                      ? 'Releasing...'
                      : camera.focus === 'released'
                        ? 'Focus'
                        : 'Release focus'}
                </button>
                <button
                  className="capture-button"
                  disabled={
                    kioskRunning ||
                    !ready ||
                    !camera.connected ||
                    (!!busy && camera.shots === 0)
                  }
                  onClick={() => void run('capture')}
                >
                  <span className="shutter-icon">
                    <span />
                  </span>
                  {camera.shots > 0
                    ? `Cancel (${camera.shot}/${camera.shots})`
                    : busy === 'capture'
                      ? 'Capturing...'
                      : 'Take photo'}
                </button>
                <button
                  className="download-button"
                  disabled={
                    kioskRunning || !ready || !camera.connected || !!busy
                  }
                  onClick={() => void run('download')}
                >
                  <Download size={15} />
                  {busy === 'download'
                    ? 'Downloading...'
                    : 'Download pending image'}
                </button>
              </div>
              <div className="save-location">
                <FolderOpen size={16} />
                <div>
                  <span>PHOTO DESTINATION</span>
                  <strong title={camera.directory}>
                    {camera.directory || 'Pictures / Photobooth'}
                  </strong>
                </div>
              </div>
            </div>
            <div className="guest-bar" hidden={view !== 'live'}>
              <label className="guest-same">
                <input
                  type="checkbox"
                  checked={sameMonitor}
                  disabled={guestMode === 'kiosk'}
                  onChange={(event) => setSameMonitor(event.target.checked)}
                />
                This monitor
              </label>
              <button
                className="secondary-button guest-toggle"
                aria-pressed={guestMode === 'guest'}
                disabled={guestMode === 'kiosk'}
                onClick={() =>
                  void sessionAction(async () => {
                    await window.camera.toggleGuest(sameMonitor);
                  })
                }
              >
                <Monitor size={15} />{' '}
                {guestMode === 'kiosk'
                  ? 'Photobooth running'
                  : guestMode === 'guest'
                    ? 'Close guest display'
                    : 'Open guest display'}
              </button>
            </div>
          </section>
          <aside className="controls">
            <div className="panel-heading">
              <div>
                <span className="eyebrow small">YOUR SETUP</span>
                <h2>Camera control</h2>
              </div>
              <div className="control-icon">
                <Usb size={19} />
              </div>
            </div>
            <div className="divider" />
            <div className="device">
              <div className="device-icon">
                <Camera size={22} />
              </div>
              <div className="device-copy">
                <strong>Sony camera</strong>
                <span>USB remote connection</span>
              </div>
              <span
                className={`device-indicator ${camera.connected ? 'active' : ''}`}
              />
            </div>
            <div className="connection-line">
              <span>CONNECTION</span>
              <strong>
                {camera.connected
                  ? 'Connected'
                  : ready
                    ? 'Not connected'
                    : camera.service === 'starting'
                      ? 'Starting'
                      : 'Unavailable'}
              </strong>
            </div>
            {battery !== null && (
              <div
                className={`connection-line battery-line ${battery <= 20 ? 'low' : ''}`}
              >
                <span>BATTERY</span>
                <strong aria-label="Camera battery">
                  <BatteryIcon size={15} /> {battery}%
                </strong>
              </div>
            )}
            <button
              className="secondary-button"
              disabled={kioskRunning || !!busy || !ready}
              onClick={() =>
                void run(camera.connected ? 'disconnect' : 'connect')
              }
            >
              <Power size={16} />{' '}
              {busy === 'connect'
                ? 'Connecting...'
                : busy === 'disconnect'
                  ? 'Disconnecting...'
                  : camera.connected
                    ? 'Disconnect camera'
                    : 'Connect camera'}
            </button>
            {camera.service === 'error' && (
              <button
                className="retry-button"
                disabled={kioskRunning || !!busy}
                onClick={() => void restart()}
              >
                <RefreshCw size={15} /> Retry service
              </button>
            )}
            <div className="divider spacious" />
            <div className="settings-heading">
              <span className="eyebrow small">SESSION</span>
              <h3>{camera.sessionName || 'No active session'}</h3>
            </div>
            {camera.sessionName ? (
              <button
                className="secondary-button"
                disabled={kioskRunning || !!busy}
                onClick={() =>
                  void sessionAction(() => window.camera.endSession())
                }
              >
                End session
              </button>
            ) : (
              <form
                className="session-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void sessionAction(async () => {
                    await window.camera.startSession(sessionInput);
                    setSessionInput('');
                  });
                }}
              >
                <input
                  type="text"
                  value={sessionInput}
                  disabled={kioskRunning}
                  maxLength={80}
                  placeholder="Session name, e.g. Wedding"
                  aria-label="Session name"
                  onChange={(event) => setSessionInput(event.target.value)}
                />
                <button
                  className="secondary-button"
                  type="submit"
                  disabled={kioskRunning || !!busy || !sessionInput.trim()}
                >
                  Start session
                </button>
              </form>
            )}
            <div className="divider spacious" />
            <div className="settings-heading">
              <span className="eyebrow small">DIGITAL COPIES</span>
              <h3>Google Drive</h3>
            </div>
            <p className="printer-help">
              {drive.connected
                ? `Connected: ${drive.email}`
                : 'Connect a personal Google Drive to share individual photos.'}
            </p>
            <button
              type="button"
              className="secondary-button"
              disabled={kioskRunning || driveBusy}
              onClick={() => void connectDrive()}
            >
              {driveBusy
                ? 'Waiting for Google sign-in...'
                : drive.connected
                  ? 'Reconnect Google Drive'
                  : 'Connect Google Drive'}
            </button>
            <p className="printer-help">
              Existing and new final photos upload automatically. Drive copies
              are removed after 30 days while the app is running; local photos
              are kept.
            </p>
            {(driveError || drive.error) && (
              <p className="printer-error" role="alert">
                Drive: {driveError || drive.error}
              </p>
            )}
            {drive.connected && drive.error && (
              <button
                type="button"
                className="secondary-button"
                onClick={() => void retryDrive()}
              >
                Retry Drive sync
              </button>
            )}
            <div className="divider spacious" />
            <div className="settings-heading">
              <span className="eyebrow small">BOOTH</span>
              <h3>Print & timer</h3>
            </div>
            <div className="setting-row">
              <label htmlFor="default-printer">
                <Printer size={15} /> Default printer
              </label>
              <select
                id="default-printer"
                value={printers.selectedName}
                disabled={kioskRunning}
                onChange={(event) => void changePrinter(event.target.value)}
              >
                {!printers.selectedName && (
                  <option value="">No printer available</option>
                )}
                {printers.selectedName &&
                  !printers.printers.some(
                    (printer) => printer.name === printers.selectedName,
                  ) && (
                    <option value={printers.selectedName}>
                      Selected printer unavailable
                    </option>
                  )}
                {printers.printers.map((printer) => (
                  <option key={printer.name} value={printer.name}>
                    {printer.displayName} ({printer.status})
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="icon-button printer-refresh"
                disabled={checkingPrinters}
                title="Refresh printers"
                aria-label="Refresh printers"
                onClick={() => void refreshPrinters()}
              >
                <RefreshCw size={15} />
              </button>
            </div>
            {printerError && (
              <p className="printer-error" role="alert">
                Printer check: {printerError}
              </p>
            )}
            <button
              type="button"
              className="secondary-button"
              disabled={
                kioskRunning ||
                openingPrinterPreferences ||
                !printers.printers.some(
                  (printer) => printer.name === printers.selectedName,
                )
              }
              onClick={() => void openPrinterPreferences()}
            >
              <Printer size={16} />{' '}
              {openingPrinterPreferences
                ? 'Printer preferences open'
                : 'Printer preferences'}
            </button>
            {printerPreferencesError && (
              <p className="printer-error" role="alert">
                Printer preferences: {printerPreferencesError}
              </p>
            )}
            <p className="printer-help">
              Set paper size, paper type and quality in the printer driver.
            </p>
            <div className="setting-row">
              <label htmlFor="print-safe-margin">Print safe margin</label>
              <select
                id="print-safe-margin"
                value={printers.safeMargin}
                disabled={kioskRunning || savingPrintMargin}
                onChange={(event) =>
                  void changePrintMargin(Number(event.target.value))
                }
              >
                <option value={0}>Off</option>
                {[1, 2, 3, 4, 5].map((value) => (
                  <option key={value} value={value}>
                    {value}%
                  </option>
                ))}
              </select>
            </div>
            {printMarginError && (
              <p className="printer-error" role="alert">
                Print safe margin: {printMarginError}
              </p>
            )}
            <p className="printer-help">
              Shrinks the print and extends its edges to protect borders from
              driver expansion. Start with 2% and test; saved photos are
              unchanged.
            </p>
            <div className="setting-row">
              <label htmlFor="camera-layout">Print layout (4R)</label>
              <select
                id="camera-layout"
                value={camera.layoutId}
                disabled={kioskRunning || camera.shots > 0}
                onChange={(event) => {
                  const custom = templates.find(
                    (item) => CUSTOM_PREFIX + item.id === event.target.value,
                  );
                  void sessionAction(() =>
                    window.camera.setLayout(
                      event.target.value,
                      custom?.slots.length,
                    ),
                  );
                }}
              >
                {templates.length > 0 && (
                  <optgroup label="Custom templates">
                    {templates.map((item) => (
                      <option key={item.id} value={CUSTOM_PREFIX + item.id}>
                        {item.name} ({item.slots.length})
                      </option>
                    ))}
                  </optgroup>
                )}
                {(['landscape', 'portrait'] as const).map((orientation) => (
                  <optgroup
                    key={orientation}
                    label={
                      orientation === 'landscape' ? 'Landscape' : 'Portrait'
                    }
                  >
                    {LAYOUTS.filter(
                      (item) => item.orientation === orientation,
                    ).map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div className="setting-row">
              <label htmlFor="camera-timer">Self-timer</label>
              <select
                id="camera-timer"
                value={camera.timerSeconds}
                disabled={kioskRunning || camera.shots > 0}
                onChange={(event) =>
                  void sessionAction(() =>
                    window.camera.setTimer(Number(event.target.value)),
                  )
                }
              >
                {TIMER_OPTIONS.map((seconds) => (
                  <option key={seconds} value={seconds}>
                    {seconds === 0 ? 'Off' : `${seconds} seconds`}
                  </option>
                ))}
              </select>
            </div>
            <div className="divider spacious" />
            <div className="settings-heading">
              <span className="eyebrow small">PROPERTIES</span>
              <h3>Camera settings</h3>
            </div>
            <CameraSettingsPanel
              settings={camera.settings}
              connected={camera.connected}
              ready={ready}
              busy={kioskRunning || !!busy || camera.shots > 0}
              onChangeProperty={(code, valueHex) =>
                void changeProperty(code, valueHex)
              }
            />
          </aside>
        </div>
        <div
          className={`notice ${camera.service === 'error' || failed ? 'error' : ''}`}
          role="status"
        >
          {camera.service === 'error' || failed ? (
            <CircleAlert size={16} />
          ) : (
            <Check size={16} />
          )}
          <span>{camera.message}</span>
          <span className="notice-end">LOCAL SESSION</span>
        </div>
      </main>
      <footer className="app-footer">
        <span>MADE FOR THE MOMENT</span>
        <span>PHOTOBOOTH STUDIO &nbsp; / &nbsp; 2026</span>
      </footer>
    </div>
  );
}

const guestMode = location.hash === '#guest';
const kioskMode = location.hash === '#kiosk';

function GuestApp() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState('');

  async function returnToAdmin() {
    setError('');
    try {
      await window.camera.returnToAdmin();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') void returnToAdmin();
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);
  return (
    <div className="guest-shell">
      <LivePreview visible guest />
      <div className="guest-menu">
        <button
          type="button"
          className="guest-menu-toggle"
          aria-label="Guest display menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <Menu size={24} />
        </button>
        {menuOpen && (
          <div className="guest-menu-panel">
            <button type="button" onClick={() => void returnToAdmin()}>
              Back to admin
            </button>
          </div>
        )}
        {error && (
          <div className="guest-menu-error" role="alert">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  kioskMode ? <KioskApp /> : guestMode ? <GuestApp /> : <App />,
);
