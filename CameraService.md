# PhotoboothCamera

Experimental Windows USB camera service for the Sony ILCE-6000. The service uses Windows Portable Devices and Sony's PTP extensions; it is not the Sony Camera Remote SDK. Connection, property reads, ISO and shutter-speed changes, and RAW capture have been tested with an a6000. Half-shutter autofocus followed by capture has been tested in DMF.

## Setup

1. Set the camera's **USB Connection** to **PC Remote**, connect it with a USB data cable, and close other tethering software. Use single-shot drive mode. For autofocus, select DMF on the camera and point it at a well-lit, high-contrast subject.
2. Build and run the project in Visual Studio. By default the console service listens on `127.0.0.1:8085` and saves images in `captures` relative to its working directory. To configure both:

   ```powershell
   .\PhotoboothCamera.exe --port 8086 --capture-dir "C:\Photobooth Data\captures"
   ```

   The port must be an integer from 1 to 65535. The capture directory can be absolute or relative to the service's working directory; it is created when an image is downloaded. Invalid options and an unavailable port cause startup to fail with a nonzero exit code.

3. Call `POST /connect` before other camera operations. If the camera is disconnected, call `POST /disconnect`, reconnect it and call `POST /connect` again. One ILCE-6000 must be visible to WPD. Use `POST /shutdown` to stop the service gracefully.

To run the original interactive diagnostic instead, start `PhotoboothCamera.exe --diagnostic`.

## API

Every request needs `X-Photobooth-Request: 1` and a Host header of `127.0.0.1:<port>` or `localhost:<port>`, using the configured port. Requests with an `Origin` header are rejected; browser clients require a trusted local backend. The listener is loopback-only, but any local process can use the API. Do not expose it through a proxy or use it as an authentication boundary. Requests are processed sequentially and do not accept bodies.

```powershell
curl.exe -X POST -H "X-Photobooth-Request: 1" http://127.0.0.1:8085/connect
curl.exe -H "X-Photobooth-Request: 1" http://127.0.0.1:8085/status
curl.exe -H "X-Photobooth-Request: 1" http://127.0.0.1:8085/properties
# Set a property using a value advertised by GET /properties:
curl.exe -X POST -H "X-Photobooth-Request: 1" http://127.0.0.1:8085/properties/5005/0400
curl.exe -X POST -H "X-Photobooth-Request: 1" http://127.0.0.1:8085/focus
curl.exe -X POST -H "X-Photobooth-Request: 1" http://127.0.0.1:8085/capture
# Or cancel a held focus without taking a photo:
curl.exe -X POST -H "X-Photobooth-Request: 1" http://127.0.0.1:8085/focus/release
curl.exe -X POST -H "X-Photobooth-Request: 1" http://127.0.0.1:8085/download
curl.exe -X POST -H "X-Photobooth-Request: 1" http://127.0.0.1:8085/disconnect
curl.exe -X POST -H "X-Photobooth-Request: 1" http://127.0.0.1:8085/shutdown
```

`POST /shutdown` attempts to release held focus and disconnect the camera, then stops the listener and exits. On successful disconnect it responds with HTTP 200 and `{"stopping":true}` and exits with code 0; on disconnect failure it responds with HTTP 503 and an error, and exits nonzero. Even on failure the service exits. Because requests are sequential, shutdown must wait for an operation already in progress. Abrupt termination or cable removal cannot guarantee focus release.

`GET /properties` returns the camera's property codes, PTP data types, raw `getSet` and `enabled` flags, defaults, current little-endian hex values, and supported forms. `writeMethod` describes the service's control method: `direct`, `incremental`, or `unavailable` in the current camera state. The raw `getSet` flag only describes direct writes: ISO, shutter speed, aperture and exposure compensation may use incremental control even if `getSet` is 0. For Boolean properties (`boolean: true`), use `00` or `01`. For enumerations (`form: 2`), `values` lists the choices. For scalar ranges (`form: 1`), `range` contains the advertised `min`, `max`, and `step` (also present in `values` in that order). `range` is `null` when the camera reports no range. Available properties and settings depend on the camera, lens and shooting mode.

Set an available property using `POST /properties/CODE/VALUE_HEX`; for example, `POST /properties/5005/0400` writes the bytes `04 00`. Direct writes require an enabled, writable Boolean, enumerated, or scalar range property, and a value allowed by its advertised form. The service reads the property back to confirm the change. Invalid values return HTTP 400; unsupported settings or camera/device errors return HTTP 503.

ISO (`D21E`), shutter speed (`D20D`), aperture (`5007`) and exposure compensation (`5010`) use Sony's incremental controls behind the same endpoint when enabled. ISO and exposure compensation targets must be advertised choices (or a range for exposure compensation); ISO follows the camera's enumeration order. Aperture uses an f-number times 100, encoded as a 16-bit little-endian value (`C800` is f/2). Shutter speed uses a 32-bit value with the numerator in the high 16 bits and denominator in the low 16 bits (`1E000100` is 1/30 second); both must be nonzero. Bulb is not supported by this setter. The broad range advertised for aperture or shutter speed may not list the actual steps available on the lens or camera. The service steps toward the requested value, stopping on overshoot, lack of progress, or after 80 steps; a failed request may leave an intermediate value, so read `/properties` before retrying. Shooting mode may prevent a change even when a property is enabled.

Focus mode (`500A`) and other properties without an available control remain unavailable; the service cannot guarantee complete remote control of settings that this camera or mode does not expose. On the connected a6000, direct changes to `5004`, `5005`, `5013`, `D201`, `D203`, `D210`, `D21C`, and `D211`, and incremental changes to ISO, shutter speed and aperture were tested and restored. Incremental exposure compensation has not been tested on this camera.

`POST /focus` presses and holds the half shutter and waits up to five seconds for Sony focus indication `D213` to report focus locked (2) or tracking focused (6). A successful response includes `focused`, `halfPressed` and the numeric `state`. The hold remains active so you can manually refine focus with the lens in DMF, then call `POST /capture`. Alternatively call `POST /focus/release` to cancel. A failed focus request attempts to release the half shutter and returns an error; low contrast, manual-focus mode, or a stale focus indication may prevent lock. Check the console if release fails. Repeated focus requests while held check the current status rather than pressing again. The service attempts to release a held half shutter on disconnect, but an abrupt process termination or cable removal cannot guarantee release.

`POST /capture` uses an existing half-shutter hold if present, or otherwise presses it as before, then releases both shutter controls, waits up to 30 seconds for an image and saves the first file. A timeout does not guarantee that no photograph was taken; do not blindly retry. The operation refuses to shoot while an image is already pending. `POST /download` saves one pending file without taking a photo; repeat until property `D215` is zero, particularly for RAW+JPEG. Both return a `file` path under the configured capture directory: relative if the directory was relative, absolute if it was absolute. JSON is UTF-8 and paths use forward slashes. Sony RAW and JPEG use `.arw` and `.jpg` when the camera reports the corresponding format; other formats use `.bin`. Directory or file creation failures are reported before the image is read from the camera. An incomplete file may remain if transfer or saving fails. Download consumes the camera buffer, so ensure the target drive has sufficient space.

Autofocus can prevent the shutter from firing when focus cannot be acquired. Check the lens, subject and focus settings or switch to manual focus if capture times out. Errors are JSON with an HRESULT; see the service console for details. Keep the camera powered and use a fully charged battery. This is an experimental local tool, not a production-ready photobooth service.

## WebSocket events

Connect to `ws://127.0.0.1:8085/events` using the configured port. The upgrade request requires `X-Photobooth-Request: 1` and the same Host and Origin restrictions as HTTP. It is an event stream, not a command endpoint: continue to use HTTP for commands. Sending text or binary messages to the stream closes it; ping/pong and close control frames are supported. Up to 16 clients can subscribe. A slow or disconnected client may be dropped.

Events are UTF-8 JSON text messages:

- `{"type":"status","connected":false}` is sent on subscription and when the service's connection state changes. This is the service's last known state, not a guarantee that the USB cable is still connected.
- `{"type":"operation","phase":"started","path":"/capture"}` announces an HTTP camera command before it runs. The matching `finished` event includes `ok` and either `result` (the successful HTTP JSON body) or `error` (the error JSON body). Capture and download results include the saved `file` path. Validation failures also produce an error result.
- `{"type":"properties","data":{"properties":[...]}}` contains the same raw property structure as `GET /properties`. While connected and at least one client is subscribed, the service polls the camera, sends an initial snapshot, and broadcasts subsequent snapshots when values or metadata change. This can detect changes made on the camera, subject to the properties the camera exposes.
- `{"type":"poll_error","error":{"error":"Camera polling failed","hresult":"0x..."}}` reports a failed property poll. A repeated identical failure is not repeatedly broadcast; recovery sends a fresh properties snapshot. Some device errors also cause a disconnected status; other errors do not prove the device is disconnected.

Polls are scheduled three seconds after the preceding poll completes. Camera commands, requests and polling all share one thread, so slow USB operations delay polling, other requests, and WebSocket control-frame handling. Events are best-effort: there is no history or replay. On reconnect, use the initial status and fresh property snapshot to rebuild UI state, and handle errors and disconnects explicitly. `/shutdown` emits operation events before closing subscribers with close code 1001. Abrupt termination may close without an event or close frame.

The WebSocket has the same security limitations as HTTP: the header is not authentication, and any local process can subscribe. No listener identity verification is implemented. Do not expose it through a proxy or connect from a browser renderer.

Polling was tested with an a6000 by changing ISO through the HTTP API and observing the WebSocket snapshots; changing settings directly on the camera has not yet been verified. For no-camera integration checks after building Debug x64, run `python .\tests\test_camera_events.py .\x64\Debug\PhotoboothCamera.exe`. These tests do not verify polling against a real camera.

For opt-in hardware checks, start a service on port 18085, connect the a6000 with `POST /connect`, and run `$env:PHOTOBOOTH_LIVE_TEST='1'; python .\tests\test_camera_properties_live.py`. Set `PHOTOBOOTH_LIVE_PORT` to use another port. These tests actively change settings and attempt to restore them; check the camera afterward, especially if a test fails or is interrupted. The targets were verified in manual mode with an f/1.8 lens, and may be unavailable with another mode or lens. The tests skip absent or unavailable properties; they do not prove every camera setting is remotely controllable.

## Electron + React integration

The Electron app should launch the camera service executable automatically; users do not need to start it manually. Keep the C++ service as a separate program rather than moving its source files into React. The intended architecture is:

```text
React UI <-> Electron preload/IPC <-> Electron main process <-> HTTP commands / WebSocket events <-> camera service <-> USB camera
Capture card -> HDMI video preview in the app
```

### Build and package

Build the camera project in Visual Studio using **Release | x64**. The executable is normally `x64\Release\PhotoboothCamera.exe` under this project directory. During development, Electron can launch that file directly. For distribution, configure your Electron packaging tool to copy the executable and any required runtime dependencies into the app's resources, outside the ASAR archive. The packaged example below expects `camera\PhotoboothCamera.exe` under `process.resourcesPath`. Packaging settings depend on the tool used. Test the packaged app on a Windows machine with the necessary Visual C++ runtime installed.

### Launch from the main process

Use `child_process.spawn` with an argument array and no shell. The following is a launch example, not a complete lifecycle implementation. Call it after `app.whenReady()` and replace the development path with the actual location on your machine:

```js
const { app } = require("electron");
const { spawn } = require("node:child_process");
const path = require("node:path");

function startCameraService() {
	const exePath = app.isPackaged
		? path.join(process.resourcesPath, "camera", "PhotoboothCamera.exe")
		: "C:\\path\\to\\PhotoboothCamera\\x64\\Release\\PhotoboothCamera.exe";
	const captureDir = path.join(app.getPath("userData"), "captures");

	const child = spawn(
		exePath,
		["--port", "8086", "--capture-dir", captureDir],
		{ shell: false },
	);

	child.stdout.on("data", (data) => console.log("[camera]", data.toString()));
	child.stderr.on("data", (data) => console.error("[camera]", data.toString()));
	child.on("error", (error) =>
		console.error("Camera service failed to start:", error),
	);
	child.on("exit", (code, signal) =>
		console.log("Camera service exited:", code, signal),
	);
	return child;
}
```

Use an absolute, writable capture directory, such as a directory under `app.getPath('userData')`. Monitor the child's `error`, `exit`, and console output. Poll `GET /status` with the required header for readiness, with a timeout, while also checking that the child has not exited. A port collision causes the child to exit nonzero. **Do not assume a responding listener belongs to your child:** the service currently has no authentication or identity verification, so polling and process monitoring alone cannot establish ownership. Treat a collision or uncertain ownership as a startup failure; don't send camera commands or shutdown requests to an unverified listener. A production integration needs an ownership/authentication mechanism added to the service.

### Commands and shutdown

Send HTTP requests from Electron's main process and expose only the required operations to React through a restricted preload/IPC interface. Browser-origin requests are intentionally rejected. For example, after startup and ownership have been verified:

```js
const response = await fetch("http://127.0.0.1:8086/connect", {
	method: "POST",
	headers: { "X-Photobooth-Request": "1" },
});
const result = await response.json();
if (!response.ok)
	throw new Error(`Camera connect failed: ${result.error} (${result.hresult})`);
```

For events, use a WebSocket client in the Electron **main process** that supports custom headers, such as the `ws` npm package installed in the Electron app. Standard browser WebSocket clients cannot set the required header, and browser Origin requests are rejected. After startup and listener ownership have been verified, for example:

```js
const WebSocket = require("ws");
const events = new WebSocket("ws://127.0.0.1:8086/events", {
	headers: { "X-Photobooth-Request": "1" },
});
events.on("message", (data) => {
	try {
		const event = JSON.parse(data.toString());
		console.log("Camera event:", event);
		// Forward selected, validated events to the renderer through IPC.
	} catch (error) {
		console.error("Invalid camera event:", error);
	}
});
events.on("error", (error) =>
	console.error("Camera event stream error:", error),
);
events.on("close", (code, reason) =>
	console.log("Camera event stream closed:", code, reason.toString()),
);
```

This is an event-handling example, not a complete reconnection or ownership implementation. Handle disconnects, reconnect with backoff only while the owned service is running, and rebuild state from the new initial status and properties snapshot. Treat event data as untrusted when forwarding it to the UI.

Use the HTTP API above for status, focus, capture and settings. Keep the returned capture paths in the main process and expose only the access the UI needs. On app exit, request `POST /shutdown` from the owned service and wait for the child to exit before allowing Electron to quit. Handle a failed response, unexpected exit, or timeout explicitly; shutdown can wait behind a long-running camera operation. Forced termination is a last resort and cannot guarantee camera cleanup. Keep HDMI capture-card preview separate from this USB control service.
