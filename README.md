# Photobooth

Windows Electron app for the Sony ILCE-6000 camera service. Set the camera's USB Connection to PC Remote, connect it via a USB data cable, close other tethering applications, and use single-shot drive mode. Start the app and choose **Connect camera**, then **Take photo**. Captures are saved to the Windows Pictures folder under `Photobooth`.

Images are named using local capture date and time, for example `2026-11-20_09-08-07-006.jpg`; RAW and JPEG files from the same capture share a base name. A numeric suffix avoids overwriting existing files. The latest JPEG is displayed after capture. RAW files are saved but not previewed. In RAW+JPEG mode, the app automatically downloads all pending files after each shot. If a transfer fails, use **Download pending image** to recover the remaining files before taking another photo.

After a camera-reported capture timeout, the app checks for a pending image and retries the shutter if none is found. A delayed image can still arrive after the check, so retries may produce duplicate photos. Cancel stops further attempts after the current camera operation finishes; the camera service cannot interrupt an in-progress request. A busy error may indicate an earlier pending image: use **Download pending image** before retrying. Autofocus can prevent the camera from firing even on repeated attempts; use manual focus if necessary.

Select **Focus** to hold the half shutter until focus locks, then take a photo or select **Release focus** to cancel. A failed focus or capture can leave release unconfirmed; select **Release focus** before continuing. Use DMF and a well-lit, high-contrast subject for autofocus. The service attempts to release focus on disconnect or normal shutdown, but abrupt termination or unplugging cannot guarantee release.

## Live HDMI preview

Connect the camera's HDMI output to the Mirabox capture device, and connect the Mirabox to the computer. The Live view automatically selects a video device whose name contains `Mirabox`; use the source selector if it has another name. Use the refresh button after connecting or changing the device. Close OBS or any other application using the capture device if Windows cannot open it, and allow camera access in Windows privacy settings. The HDMI preview is separate from the camera's USB control connection and does not record audio.

Select **This monitor** and **Open guest display** to show the guest view borderless and fullscreen on the admin monitor. The guest interface fills the display, including 1920 × 1200 monitors. On a touchscreen, use the menu in the upper-right corner and select **Back to admin** to close the guest display and return to the admin window. The video and final photo retain their aspect ratios, so black bars may appear on screens with a different shape.

Touchscreen controls are enlarged throughout the app. For text entry, enable the Windows touch keyboard in Windows settings and set it to appear when no physical keyboard is attached; Windows dialogs and file selection also use the system interface.

## QRIS payment simulation

With the camera connected and no active session, select **This monitor** if desired, then **Test QRIS simulation**. Select **Simulate payment & start session** to create a local session and open the guest preview. This is a button-only test: it does not generate a QR code, contact a payment provider, or take money. Return to admin and end the session before running another test. Photobox session timers, attempt limits, PIN protection, and a session-wide download link are not yet connected; do not use this simulation as an unattended paid booth.

## Camera settings

When connected, the camera settings panel shows the camera's advertised ISO options, shutter speed, and aperture. ISO and shutter speed can be adjusted when supported by the camera and its current shooting mode. Aperture is read-only because the camera service does not have a tested aperture control. The service may pass through intermediate ISO values and a change can time out; the app refreshes the camera's settings after an error. For shutter speed, use a mode that permits manual adjustment.

## Printing

Install the printer in Windows and select it under **Print & timer**. The app initially selects the Windows default printer when available; selecting a printer saves an app-specific default without changing the Windows default. Refresh the list after connecting a printer (the app also checks every 30 seconds). An offline or missing selected printer cannot be used; an unknown status means Windows did not report a definite connection state. Installed printers can include virtual printers, and Windows status may not immediately reflect a physical disconnection.

Use **Printer preferences** to open the selected printer's Windows driver settings. For the Epson L8050, install the [genuine Epson driver](https://www.epson.com.ph/Ink-Tank-Printers/L-Series/Epson-L8050/s/SPT_C11CK37501), choose the actual paper size (for 4R, 4 x 6 in / 10 x 15 cm), select a paper type matching the paper loaded, and choose a high photo quality where available. To print without margins, enable **Borderless** in the Epson driver's Main tab for a supported paper type and size. Driver options depend on the media and driver version. Apply the preferences before printing; these are Windows printer preferences and can affect other applications. See Epson's [Windows printer driver guide](https://download4.epson.biz/sec_pubs/l8050_series/useg/en/GUID-1FDA343A-BADF-475B-AFAE-231DEB05E072.htm) and [borderless guidance](https://download4.epson.biz/sec_pubs/l8050_series/useg/en/GUID-FFDB91EA-0FEE-4EDC-B887-D85EA935882E.htm).

Choose **Save & print** on the final photo review, or open a photo in **Galleries** and select **Print**. The image is saved before printing, so if printing fails it can be retried from the gallery. Jobs are submitted directly to the chosen printer using its Windows default paper size and settings. The app chooses orientation from the image and fits it without cropping; borderless driver expansion may still crop the edges. Driver and printer behavior can differ, so check the output with a test print. A submitted job does not guarantee that the printer has physically completed it.

To protect a custom border from borderless expansion, set **Print safe margin** under **Print & timer**. The app proportionally shrinks the artwork for printing and stretches its outermost pixels into the surrounding bleed; saved images are unchanged. The setting applies to both new and gallery prints and is remembered between sessions. It defaults to Off. Start at 2% (about 2 mm on the short side of 4 x 6 in paper), use the smallest driver expansion that avoids white edges, and adjust after test prints. The long-side margin is proportionally larger. Match the paper size and image aspect ratio: mismatches or printer alignment can still cause white edges or cropping, and stretched edge details may be visible.

## Google Drive digital copies

You can use a personal Google account and its existing Drive storage. To set it up:

1. While signed in to that account, use [Google's Personal mode setup](https://console.cloud.google.com/auth/overview/personal) to create a project and an OAuth client of type **Desktop app**. Download the client JSON and keep it private. Personal mode is for the account that created the client; it cannot later be changed to another audience type.
2. Enable the [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com) in the same project.
3. In the app, select **Connect Google Drive**, choose the downloaded JSON, and complete Google sign-in in your browser. Use the same Google account that owns the personal-mode project. Keep the JSON for reconnecting; never commit or share it.

The app uploads both existing and newly saved final photos to a private Drive folder named **Photobooth digital copies**. Each uploaded photo is individually shared as **anyone with the link can view**; anyone receiving a link can forward it. A QR code appears after saving, and each photo's QR code is also available in Galleries. The QR opens the Drive photo page, where guests can download it. Raw captures are not uploaded. Local saving and printing do not wait for Drive.

Drive copies are permanently deleted 30 days after the upload first starts; local originals are retained. Cleanup and retries require this app to be running, online, and signed in, so links can remain accessible longer when it is closed, offline, or authorization fails. Run only one app instance and keep this installation's app data: it contains the records needed to clean up uploaded files. The app retries failed uploads and cleanup; check the Drive error in the settings and reconnect with the same account and OAuth client when necessary. Windows encrypts the saved authorization using the current user's credentials. If you instead use an external OAuth app in Testing mode, Google's refresh tokens expire after seven days and you must reconnect.

## Development and distribution

The Release x64 `PhotoboothCamera.exe` is copied into `camera` and packaged into `resources/camera`, outside the ASAR. After rebuilding the camera service, replace that copy and rebuild the app. A target machine may need the Microsoft Visual C++ runtime. Run `npm install`, `npm start` for development, or `npm run make` for a Windows installer in `out/make/squirrel.windows/x64`.

The app starts and stops the service automatically and checks the Windows listener's process ID before communicating. The service has no authenticated protocol, so this check does not eliminate local race conditions or provide a security boundary against other local processes. See `CameraService.md` for the service's setup, troubleshooting, and experimental limitations.
