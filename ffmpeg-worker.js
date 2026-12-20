/* Minimal local worker host for the official single-threaded ffmpeg.wasm core. */
let ffmpegCore = null;

async function loadCore(config) {
  if (ffmpegCore) return true;
  const coreURL = config.coreURL;
  const wasmURL = config.wasmURL;
  if (!coreURL || !wasmURL) throw new Error('FFmpeg core URLs were not provided.');
  const imported = await import(coreURL);
  const factory = imported.default || imported.createFFmpegCore || self.createFFmpegCore;
  if (typeof factory !== 'function') throw new Error('The FFmpeg WebAssembly core did not expose its module factory.');
  const workerURL = config.workerURL || coreURL.replace(/\.js(?:[?#].*)?$/i, '.worker.js');
  const startupURL = `${coreURL}#${btoa(JSON.stringify({ wasmURL, workerURL }))}`;
  ffmpegCore = await factory({ mainScriptUrlOrBlob: startupURL });
  ffmpegCore.setLogger((data) => self.postMessage({ type: 'log', data }));
  ffmpegCore.setProgress((data) => self.postMessage({ type: 'progress', data }));
  return true;
}

self.onmessage = async (event) => {
  const { id, type, data } = event.data || {};
  try {
    let result;
    switch (type) {
      case 'load':
        result = await loadCore(data);
        break;
      case 'writeFile':
        if (!ffmpegCore) throw new Error('FFmpeg has not been loaded.');
        ffmpegCore.FS.writeFile(data.path, data.data);
        result = true;
        break;
      case 'readFile':
        if (!ffmpegCore) throw new Error('FFmpeg has not been loaded.');
        result = ffmpegCore.FS.readFile(data.path, { encoding: data.encoding || 'binary' });
        break;
      case 'deleteFile':
        if (!ffmpegCore) throw new Error('FFmpeg has not been loaded.');
        ffmpegCore.FS.unlink(data.path);
        result = true;
        break;
      case 'exec':
        if (!ffmpegCore) throw new Error('FFmpeg has not been loaded.');
        ffmpegCore.setTimeout(Number.isFinite(data.timeout) ? data.timeout : -1);
        try {
          ffmpegCore.exec(...data.args);
          result = ffmpegCore.ret;
        } finally {
          ffmpegCore.reset();
        }
        break;
      default:
        throw new Error(`Unsupported FFmpeg operation: ${String(type)}`);
    }
    const transfers = result instanceof Uint8Array ? [result.buffer] : [];
    self.postMessage({ id, type, data: result }, transfers);
  } catch (error) {
    self.postMessage({ id, type: 'error', data: error?.message || String(error) });
  }
};
