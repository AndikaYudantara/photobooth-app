export async function captureWithRetry({
  capture,
  recover,
  cancelled,
  retrying,
  wait,
}) {
  while (!cancelled()) {
    try {
      await capture();
      return true;
    } catch (error) {
      if (error?.hresult !== '0x800705B4') throw error;
      if (cancelled()) throw error;
      if (await recover()) return true;
      if (cancelled()) return false;
      retrying();
      await wait();
    }
  }
  return false;
}
