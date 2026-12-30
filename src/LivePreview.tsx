import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Focus,
  LayoutTemplate,
  Printer,
  RefreshCw,
  Video,
  X,
} from 'lucide-react';
import { buildFrameDataUrl } from './frame-presets';
import { resolveOrnamentSrc } from './ornaments';
import {
  FILTERS,
  LAYOUTS,
  TIMER_OPTIONS,
  findFilter,
} from './print-options.mjs';
import { usePrinters } from './usePrinters';
import { QRCodeSVG } from 'qrcode.react';
import { useDrive } from './useDrive';
import {
  loadTemplates,
  resolveLayout,
  templateToLayout,
  type ResolvedLayout,
} from './templates';
import { MIRROR_STORAGE_KEY } from './compose';

const DEVICE_KEY = 'photobooth.videoDevice';
const VIDEO_RATIO = 16 / 9;

function useCameraState() {
  const [camera, setCamera] = useState<CameraState | null>(null);
  useEffect(() => {
    const unsubscribe = window.camera.onState((next) =>
      setCamera((current) =>
        current ? { ...current, ...next } : (next as CameraState),
      ),
    );
    void window.camera.getState().then((next) => setCamera(next));
    return unsubscribe;
  }, []);
  return camera;
}

function CropGuide({ layoutId }: { layoutId: string }) {
  const cell = resolveLayout(layoutId)?.cells[0];
  if (!cell) return null;
  const ratio = cell.w / cell.h;
  const style =
    ratio >= VIDEO_RATIO
      ? { width: '100%', aspectRatio: String(ratio) }
      : { height: '100%', aspectRatio: String(ratio) };
  return (
    <div className="crop-guide" aria-hidden="true">
      <div style={style} />
    </div>
  );
}

function TemplatePicker({
  camera,
  onClose,
  onError,
}: {
  camera: CameraState;
  onClose: () => void;
  onError: (message: string) => void;
}) {
  const [templates] = useState(loadTemplates);
  const groups: { title: string; items: ResolvedLayout[] }[] = [
    {
      title: 'Custom templates',
      items: templates
        .filter((item) => item.slots.length > 0)
        .map(templateToLayout),
    },
    { title: 'Presets', items: LAYOUTS as ResolvedLayout[] },
  ];

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function choose(layout: ResolvedLayout) {
    try {
      await window.camera.setLayout(layout.id, layout.count);
      onClose();
    } catch (cause) {
      onError(
        cause instanceof Error
          ? cause.message.replace(
              /^Error invoking remote method '[^']+': Error: /,
              '',
            )
          : String(cause),
      );
    }
  }

  return (
    <div
      className="template-picker"
      role="dialog"
      aria-label="Choose a template"
    >
      <div className="template-picker-head">
        <strong>Choose a template</strong>
        <button aria-label="Back to live view" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      <div className="template-picker-body">
        {groups
          .filter((group) => group.items.length > 0)
          .map((group) => (
            <section key={group.title}>
              <h3>{group.title}</h3>
              <div className="template-picker-grid">
                {group.items.map((layout) => (
                  <button
                    key={layout.id}
                    className={`template-card ${camera.layoutId === layout.id ? 'active' : ''}`}
                    aria-pressed={camera.layoutId === layout.id}
                    onClick={() => void choose(layout)}
                  >
                    <svg
                      viewBox={`0 0 ${layout.width} ${layout.height}`}
                      style={{
                        aspectRatio: `${layout.width} / ${layout.height}`,
                      }}
                    >
                      <rect
                        width={layout.width}
                        height={layout.height}
                        fill={layout.background ?? '#fff'}
                      />
                      {layout.cells.map((cell, index) => (
                        <g key={index}>
                          <rect
                            x={cell.x}
                            y={cell.y}
                            width={cell.w}
                            height={cell.h}
                            fill="#9fb09a"
                            fillOpacity={0.9}
                            stroke="#4c594a"
                            strokeWidth={6}
                          />
                          <text
                            x={cell.x + cell.w / 2}
                            y={cell.y + cell.h / 2}
                            fontSize={Math.min(cell.w, cell.h) / 3}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill="#2d3a2b"
                          >
                            {index + 1}
                          </text>
                        </g>
                      ))}
                      {layout.framePresetId &&
                        layout.framePresetId !== 'none' &&
                        (() => {
                          const presetHref = buildFrameDataUrl(
                            layout.framePresetId,
                            layout.width,
                            layout.height,
                            layout.cells,
                            layout.background ?? '#fff',
                            layout.frameDepth ?? 'deep',
                          );
                          return presetHref ? (
                            <image
                              href={presetHref}
                              width={layout.width}
                              height={layout.height}
                              preserveAspectRatio="none"
                            />
                          ) : null;
                        })()}
                      {(layout.frameImage ?? layout.backgroundImage) && (
                        <image
                          href={layout.frameImage ?? layout.backgroundImage}
                          width={layout.width}
                          height={layout.height}
                          preserveAspectRatio="none"
                        />
                      )}
                      {layout.ornaments?.map((orn) => {
                        const href = resolveOrnamentSrc(orn);
                        if (!href) return null;
                        return (
                          <image
                            key={orn.id}
                            href={href}
                            x={orn.x}
                            y={orn.y}
                            width={orn.w}
                            height={orn.h}
                            opacity={orn.opacity ?? 1}
                            transform={
                              orn.rotation
                                ? `rotate(${orn.rotation} ${orn.x} ${orn.y})`
                                : undefined
                            }
                          />
                        );
                      })}
                      {layout.texts?.map((item) => {
                        const anchor =
                          item.align === 'center'
                            ? 'middle'
                            : item.align === 'right'
                              ? 'end'
                              : 'start';
                        const tx =
                          item.align === 'center'
                            ? item.x + item.w / 2
                            : item.align === 'right'
                              ? item.x + item.w
                              : item.x;
                        return (
                          <text
                            key={item.id}
                            x={tx}
                            y={item.y + item.fontSize * 0.9}
                            fontSize={item.fontSize}
                            fontFamily={item.fontFamily}
                            fontWeight={item.fontWeight}
                            fontStyle={item.fontStyle}
                            fill={item.color}
                            textAnchor={anchor}
                            transform={
                              item.rotation
                                ? `rotate(${item.rotation} ${item.x} ${item.y})`
                                : undefined
                            }
                          >
                            {item.text.split(/\r?\n/)[0]}
                          </text>
                        );
                      })}
                    </svg>
                    <span>{layout.label}</span>
                    <small>
                      {layout.count} photo{layout.count === 1 ? '' : 's'} ·{' '}
                      {layout.orientation}
                    </small>
                  </button>
                ))}
              </div>
            </section>
          ))}
      </div>
    </div>
  );
}

function CaptureOverlay({
  camera,
  kioskSession,
  controlsLocked,
}: {
  camera: CameraState | null;
  kioskSession?: KioskSession;
  controlsLocked: boolean;
}) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [picking, setPicking] = useState(false);
  const { available: printerAvailable } = usePrinters();
  const drive = useDrive();
  const [dismissedShare, setDismissedShare] = useState('');

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(''), 5000);
    return () => clearTimeout(timer);
  }, [error]);

  async function run(action: 'capture' | 'focus' | 'focus-release') {
    setBusy(action);
    setError('');
    try {
      await window.camera.command(action);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message.replace(
              /^Error invoking remote method '[^']+': Error: /,
              '',
            )
          : String(cause),
      );
    } finally {
      setBusy('');
    }
  }

  async function decideFinal(action: 'save' | 'save-print' | 'cancel') {
    setBusy(action);
    setError('');
    try {
      if (action === 'save') await window.camera.saveFinal();
      else if (action === 'save-print') await window.camera.saveAndPrint();
      else await window.camera.cancelFinal();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message.replace(
              /^Error invoking remote method '[^']+': Error: /,
              '',
            )
          : String(cause),
      );
    } finally {
      setBusy('');
    }
  }

  async function setTimer(seconds: number) {
    setBusy('timer');
    setError('');
    try {
      await window.camera.setTimer(seconds);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message.replace(
              /^Error invoking remote method '[^']+': Error: /,
              '',
            )
          : String(cause),
      );
    } finally {
      setBusy('');
    }
  }

  const counting = (camera?.countdown ?? 0) > 0;
  const active = (camera?.shots ?? 0) > 0;
  const reviewing = !!camera?.finalPreview;
  const disabled =
    controlsLocked ||
    camera?.service !== 'ready' ||
    !camera.connected ||
    (!!busy && !active) ||
    (!!kioskSession &&
      (kioskSession.phase !== 'capture' ||
        kioskSession.captures >= kioskSession.captureLimit));
  const focusHeld = camera?.focus !== 'released';
  const currentLayout = camera ? resolveLayout(camera.layoutId) : undefined;
  return (
    <div className="capture-overlay">
      {camera && !reviewing && <CropGuide layoutId={camera.layoutId} />}
      {counting && (
        <div className="countdown" aria-live="assertive">
          <span key={`${camera!.shot}-${camera!.countdown}`}>
            {camera!.countdown}
          </span>
        </div>
      )}
      {active && (
        <div className="shot-counter">
          Photo {camera!.shot} of {camera!.shots}
        </div>
      )}
      {active && camera?.message && (
        <div className="sequence-message" role="status">
          {camera.message}
        </div>
      )}
      {reviewing && (
        <div
          className="final-preview"
          role="dialog"
          aria-label="Final photo review"
        >
          <img src={camera!.finalPreview} alt="Final photo" />
          <div className="final-actions">
            <button
              className="final-cancel"
              disabled={
                controlsLocked ||
                !!busy ||
                (!!kioskSession && kioskSession.phase === 'ended')
              }
              onClick={() => void decideFinal('cancel')}
            >
              <X size={16} />
              {busy === 'cancel' ? 'Cancelling...' : 'Cancel'}
            </button>
            <button
              className="final-save"
              disabled={controlsLocked || !!busy}
              onClick={() => void decideFinal('save')}
            >
              <Check size={16} />
              {busy === 'save' ? 'Saving...' : 'Save photo'}
            </button>
            {printerAvailable && !kioskSession && (
              <button
                className="final-save"
                disabled={controlsLocked || !!busy}
                onClick={() => void decideFinal('save-print')}
              >
                <Printer size={16} />
                {busy === 'save-print'
                  ? 'Saving & printing...'
                  : 'Save & print'}
              </button>
            )}
          </div>
        </div>
      )}
      {!reviewing &&
        !active &&
        drive.connected &&
        drive.currentPath &&
        dismissedShare !== drive.currentPath && (
          <div className="drive-share" role="status">
            <button
              type="button"
              className="drive-share-close"
              aria-label="Close download QR code"
              onClick={() => setDismissedShare(drive.currentPath)}
            >
              <X size={18} />
            </button>
            {drive.photo.status === 'ready' && drive.photo.url ? (
              <>
                <strong>Scan to download your photo</strong>
                <QRCodeSVG value={drive.photo.url} size={180} marginSize={4} />
                <small>Available for 30 days</small>
              </>
            ) : (
              <strong>
                {drive.photo.status === 'expired'
                  ? 'Photo link expired'
                  : drive.error
                    ? 'Upload delayed. Please ask the attendant.'
                    : 'Preparing your download...'}
              </strong>
            )}
          </div>
        )}
      {!active && !reviewing && (
        <div className="filter-bar" role="group" aria-label="Filters">
          {FILTERS.map((filter) => (
            <button
              key={filter.id}
              className={camera?.filterId === filter.id ? 'active' : ''}
              aria-pressed={camera?.filterId === filter.id}
              disabled={controlsLocked}
              onClick={() => void window.camera.setFilter(filter.id)}
            >
              {filter.label}
            </button>
          ))}
        </div>
      )}
      {!active && !reviewing && (
        <button
          className="template-button"
          title="Choose template"
          disabled={controlsLocked}
          onClick={() => setPicking(true)}
        >
          <LayoutTemplate size={16} />
          {currentLayout?.label ?? 'Template'}
        </button>
      )}
      {picking && camera && !active && !reviewing && !controlsLocked && (
        <TemplatePicker
          camera={camera}
          onClose={() => setPicking(false)}
          onError={setError}
        />
      )}
      {error && (
        <div className="overlay-error" role="alert">
          {error}
        </div>
      )}
      {!reviewing && (
        <div className="overlay-controls">
          <button
            className={`overlay-focus ${focusHeld ? 'active' : ''}`}
            disabled={disabled || active}
            title={focusHeld ? 'Release focus' : 'Focus'}
            aria-label={focusHeld ? 'Release focus' : 'Focus'}
            aria-pressed={focusHeld}
            onClick={() => void run(focusHeld ? 'focus-release' : 'focus')}
          >
            <Focus size={22} />
          </button>
          <button
            className={`overlay-shutter ${active ? 'counting' : ''}`}
            disabled={disabled}
            title={active ? 'Cancel' : 'Take photo'}
            aria-label={active ? 'Cancel' : 'Take photo'}
            onClick={() => void run('capture')}
          >
            <span />
          </button>
          {camera && !active && (
            <select
              className="overlay-timer"
              aria-label="Self-timer"
              value={camera.timerSeconds}
              disabled={
                controlsLocked ||
                !!busy ||
                (!!kioskSession && kioskSession.phase !== 'capture')
              }
              onChange={(event) => void setTimer(Number(event.target.value))}
            >
              {TIMER_OPTIONS.map((seconds) => (
                <option key={seconds} value={seconds}>
                  {seconds === 0 ? 'Timer off' : `${seconds} seconds`}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
    </div>
  );
}

export function LivePreview({
  visible,
  guest = false,
  kioskSession,
  controlsLocked = false,
}: {
  visible: boolean;
  guest?: boolean;
  kioskSession?: KioskSession;
  controlsLocked?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const camera = useCameraState();
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selected, setSelected] = useState('');
  const [status, setStatus] = useState('Looking for video sources...');
  const [refresh, setRefresh] = useState(0);
  const [streamVersion, setStreamVersion] = useState(0);
  const [mirror, setMirror] = useState(
    () => localStorage.getItem(MIRROR_STORAGE_KEY) === 'true',
  );

  useEffect(() => {
    const follow = (event: StorageEvent) => {
      if (event.key === MIRROR_STORAGE_KEY)
        setMirror(event.newValue === 'true');
    };
    window.addEventListener('storage', follow);
    return () => window.removeEventListener('storage', follow);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function findDevices() {
      try {
        let available = (
          await navigator.mediaDevices.enumerateDevices()
        ).filter((device) => device.kind === 'videoinput');
        if (available.length && available.every((device) => !device.label)) {
          const permission = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
          permission.getTracks().forEach((track) => track.stop());
          available = (await navigator.mediaDevices.enumerateDevices()).filter(
            (device) => device.kind === 'videoinput',
          );
        }
        if (cancelled) return;
        setDevices(available);
        setSelected((current) => {
          const saved = localStorage.getItem(DEVICE_KEY) || '';
          for (const id of [current, saved])
            if (id && available.some((device) => device.deviceId === id))
              return id;
          return (
            available.find((device) => /mirabox/i.test(device.label))
              ?.deviceId || ''
          );
        });
        if (!available.length) setStatus('No video sources found.');
      } catch (error) {
        if (!cancelled)
          setStatus(
            error instanceof Error
              ? `Video unavailable: ${error.message}`
              : 'Video unavailable.',
          );
      }
    }
    void findDevices();
    const changed = () => {
      void findDevices();
    };
    navigator.mediaDevices?.addEventListener('devicechange', changed);
    return () => {
      cancelled = true;
      navigator.mediaDevices?.removeEventListener('devicechange', changed);
    };
  }, [refresh]);

  useEffect(() => {
    if (!selected && devices.length) setStatus('Select a video source.');
  }, [selected, devices.length]);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    let stream: MediaStream | undefined;
    setStatus('Starting live preview...');
    async function start() {
      try {
        const acquired = await navigator.mediaDevices.getUserMedia({
          video: {
            deviceId: { exact: selected },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
            aspectRatio: { ideal: 16 / 9 },
          },
          audio: false,
        });
        if (cancelled) {
          acquired.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = acquired;
        const track = acquired.getVideoTracks()[0];
        track.addEventListener('ended', () => {
          if (!cancelled) setStatus('Video source disconnected.');
        });
        if (video.current) {
          video.current.srcObject = acquired;
          await video.current.play();
        }
        if (!cancelled) setStatus('');
      } catch (error) {
        stream?.getTracks().forEach((track) => track.stop());
        if (!cancelled)
          setStatus(
            error instanceof Error
              ? `Video unavailable: ${error.message}`
              : 'Video unavailable.',
          );
      }
    }
    void start();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
      if (video.current) video.current.srcObject = null;
    };
  }, [selected, streamVersion]);

  useEffect(() => {
    if (!guest) return;
    const follow = (event: StorageEvent) => {
      if (event.key === DEVICE_KEY) setSelected(event.newValue || '');
    };
    window.addEventListener('storage', follow);
    return () => window.removeEventListener('storage', follow);
  }, [guest]);

  return (
    <div className={`live-preview ${guest ? 'guest' : ''}`} hidden={!visible}>
      <div className="live-toolbar" hidden={guest}>
        <label htmlFor="preview-device">
          <Video size={15} /> VIDEO SOURCE
        </label>
        <select
          id="preview-device"
          value={selected}
          disabled={controlsLocked}
          onChange={(event) => {
            setSelected(event.target.value);
            if (event.target.value)
              localStorage.setItem(DEVICE_KEY, event.target.value);
            else {
              localStorage.removeItem(DEVICE_KEY);
              setStatus('Select a video source.');
            }
          }}
        >
          <option value="">Select a device</option>
          {devices.map((device, index) => (
            <option key={device.deviceId} value={device.deviceId}>
              {device.label || `Video device ${index + 1}`}
            </option>
          ))}
        </select>
        <button
          className="icon-button"
          title="Refresh video preview"
          aria-label="Refresh video preview"
          onClick={() => {
            setRefresh((value) => value + 1);
            setStreamVersion((value) => value + 1);
          }}
        >
          <RefreshCw size={16} />
        </button>
        <label className="mirror-toggle">
          <input
            type="checkbox"
            aria-label="Mirror preview and final photos like a selfie"
            checked={mirror}
            onChange={(event) => {
              const enabled = event.target.checked;
              setMirror(enabled);
              localStorage.setItem(MIRROR_STORAGE_KEY, String(enabled));
            }}
          />
          MIRROR LIKE SELFIE
        </label>
      </div>
      <div className="photo-stage live-stage">
        <video
          ref={video}
          autoPlay
          muted
          playsInline
          aria-label="Live video preview"
          style={{
            filter: findFilter(camera?.filterId ?? 'none')?.css,
            transform: mirror ? 'scaleX(-1)' : undefined,
          }}
        />
        {status && (
          <div className="live-status" role="status">
            <Camera size={28} strokeWidth={1.3} />
            <span>{status}</span>
          </div>
        )}
        <CaptureOverlay
          camera={camera}
          kioskSession={kioskSession}
          controlsLocked={controlsLocked}
        />
      </div>
    </div>
  );
}
