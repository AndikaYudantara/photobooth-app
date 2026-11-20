This folder contains the Release x64 camera service and any required runtime DLLs. Electron Forge copies it outside the application ASAR into `resources/camera`.

Rebuild and replace `PhotoboothCamera.exe` after changes to the camera service. The target machine also needs the appropriate Visual C++ runtime. See `CameraService.md` for camera setup and service limitations.
