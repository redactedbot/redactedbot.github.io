const AUDIO_EXTENSIONS = new Set([
  'mp3', 'wav', 'flac', 'ogg', 'oga', 'm4a', 'aac', 'wma', 'opus', 'aif', 'aiff'
]);

const VIDEO_EXTENSIONS = new Set([
  'mp4', 'm4v', 'mov', 'mkv', 'webm', 'avi', 'wmv', 'flv',
  'mpeg', 'mpg', 'mpe', '3gp', '3g2', 'ts', 'mts', 'm2ts', 'ogv'
]);

function extensionOf(name) {
  const match = String(name || '').match(/\.([a-z0-9]+)$/i);
  return match ? match[1].toLowerCase() : '';
}

/**
 * Classify local media input using MIME metadata first-class and common
 * container extensions as a fallback for browsers that return empty MIME.
 */
export function getMediaInputKind(file) {
  if (!file || typeof file !== 'object') return null;
  const type = String(file.type || '').toLowerCase();
  const extension = extensionOf(file.name);

  if (type.startsWith('video/') || VIDEO_EXTENSIONS.has(extension)) return 'video';
  if (type.startsWith('audio/') || AUDIO_EXTENSIONS.has(extension)) return 'audio';
  return null;
}

export function isSupportedMediaFile(file) {
  return getMediaInputKind(file) !== null;
}
