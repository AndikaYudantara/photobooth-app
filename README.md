# Photobooth

Windows Electron app for the Sony ILCE-6000 camera service. Set the camera's USB Connection to PC Remote, connect it via a USB data cable, close other tethering applications, and use single-shot drive mode. Start the app and choose **Connect camera**, then **Take photo**. Captures are saved to the Windows Pictures folder under `Photobooth`.

Images are named using local capture date and time, for example `2026-11-20_09-08-07-006.jpg`; RAW and JPEG files from the same capture share a base name. A numeric suffix avoids overwriting existing files. The latest JPEG is displayed after capture. RAW files are saved but not previewed. In RAW+JPEG mode, the app automatically downloads all pending files after each shot. If a transfer fails, use **Download pending image** to recover the remaining files before taking another photo.

After a camera-reported capture timeout, the app checks for a pending image and retries the shutter if none is found. A delayed image can still arrive after the check, so retries may produce duplicate photos. Cancel stops further attempts after the current camera operation finishes; the camera service cannot interrupt an in-progress request. A busy error may indicate an earlier pending image: use **Download pending image** before retrying. Autofocus can prevent the camera from firing even on repeated attempts; use manual focus if necessary.

Select **Focus** to hold the half shutter until focus locks, then take a photo or select **Release focus** to cancel. A failed focus or capture can leave release unconfirmed; select **Release focus** before continuing. Use DMF and a well-lit, high-contrast subject for autofocus. The service attempts to release focus on disconnect or normal shutdown, but abrupt termination or unplugging cannot guarantee release.

## Live HDMI preview

Connect the camera's HDMI output to the Mirabox capture device, and connect the Mirabox to the computer. The Live view automatically selects a video device whose name contains `Mirabox`; use the source selector if it has another name. Use the refresh button after connecting or changing the device. Close OBS or any other application using the capture device if Windows cannot open it, and allow camera access in Windows privacy settings. The HDMI preview is separate from the camera's USB control connection and does not record audio.

## Camera settings

When connected, the camera settings panel shows the camera's advertised ISO options, shutter speed, and aperture. ISO and shutter speed can be adjusted when supported by the camera and its current shooting mode. Aperture is read-only because the camera service does not have a tested aperture control. The service may pass through intermediate ISO values and a change can time out; the app refreshes the camera's settings after an error. For shutter speed, use a mode that permits manual adjustment.

## Development and distribution

The Release x64 `PhotoboothCamera.exe` is copied into `camera` and packaged into `resources/camera`, outside the ASAR. After rebuilding the camera service, replace that copy and rebuild the app. A target machine may need the Microsoft Visual C++ runtime. Run `npm install`, `npm start` for development, or `npm run make` for a Windows installer in `out/make/squirrel.windows/x64`.

The app starts and stops the service automatically and checks the Windows listener's process ID before communicating. The service has no authenticated protocol, so this check does not eliminate local race conditions or provide a security boundary against other local processes. See `CameraService.md` for the service's setup, troubleshooting, and experimental limitations.
