import test from 'node:test';
import assert from 'node:assert/strict';
import { getMediaInputKind, isSupportedMediaFile } from '../media-input.js';

test('common video containers are identified from their filename extensions', () => {
  for (const extension of [
    'mp4', 'm4v', 'mov', 'mkv', 'webm', 'avi', 'wmv', 'flv',
    'mpeg', 'mpg', 'mpe', '3gp', '3g2', 'ts', 'mts', 'm2ts', 'ogv'
  ]) {
    const file = { name: `clip.${extension}`, type: 'application/octet-stream' };
    assert.equal(getMediaInputKind(file), 'video', extension);
    assert.equal(isSupportedMediaFile(file), true, extension);
  }
});

test('video MIME types are accepted even without a recognized extension', () => {
  const file = { name: 'camera-export', type: 'video/mp4' };
  assert.equal(getMediaInputKind(file), 'video');
  assert.equal(isSupportedMediaFile(file), true);
});

test('audio MIME types and common audio extensions remain supported', () => {
  for (const file of [
    { name: 'music.mp3', type: 'audio/mpeg' },
    { name: 'music.wav', type: 'application/octet-stream' },
    { name: 'music.flac', type: '' },
    { name: 'music.ogg', type: 'application/ogg' },
    { name: 'voice.opus', type: '' }
  ]) {
    assert.equal(getMediaInputKind(file), 'audio', file.name);
    assert.equal(isSupportedMediaFile(file), true, file.name);
  }
});

test('video container extension takes priority over a generic MIME type', () => {
  assert.equal(
    getMediaInputKind({ name: 'recording.MOV', type: 'application/octet-stream' }),
    'video'
  );
});

test('unsupported files and invalid inputs are rejected', () => {
  for (const file of [
    { name: 'notes.txt', type: 'text/plain' },
    { name: 'image.png', type: 'image/png' },
    { name: 'unknown', type: '' }
  ]) {
    assert.equal(getMediaInputKind(file), null);
    assert.equal(isSupportedMediaFile(file), false);
  }
  assert.equal(getMediaInputKind(null), null);
  assert.equal(isSupportedMediaFile(undefined), false);
});
