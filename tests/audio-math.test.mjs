import test from 'node:test';
import assert from 'node:assert/strict';
import {
  measureLufs,
  chooseOutputSampleRate,
  measureSampleStats,
  maxAbs,
  percentile,
  rms,
  processAudio,
  estimateTonalCorrections,
  applyTonalCorrections
} from '../processor.js';

function sine(sampleRate, seconds, amplitude = 1, frequency = 997) {
  const samples = new Float32Array(Math.floor(sampleRate * seconds));
  for (let i = 0; i < samples.length; i++) {
    samples[i] = amplitude * Math.sin(2 * Math.PI * frequency * i / sampleRate);
  }
  return samples;
}

test('ITU reference: a 0 dBFS 997 Hz sine reads approximately -3.01 LKFS', () => {
  for (const sampleRate of [44100, 48000, 96000]) {
    const reading = measureLufs(sine(sampleRate, 2), sampleRate);
    assert.ok(Math.abs(reading - (-3.01)) < 0.06,
      `${sampleRate} Hz reference sine read ${reading.toFixed(3)} LKFS`);
  }
});

test('LUFS changes by approximately 6.0206 LU when signal amplitude doubles', () => {
  const sampleRate = 48000;
  const quiet = measureLufs(sine(sampleRate, 2, 0.25), sampleRate);
  const loud = measureLufs(sine(sampleRate, 2, 0.5), sampleRate);
  assert.ok(Math.abs((loud - quiet) - 6.0205999) < 0.03);
});

test('digital silence is below the absolute loudness gate', () => {
  assert.equal(measureLufs(new Float32Array(48000), 48000), -70);
});

test('K-weighted loudness is sample-rate invariant across multiple tones', () => {
  for (const frequency of [100, 997, 6000, 10000]) {
    const readings = [44100, 48000, 96000].map((sampleRate) =>
      measureLufs(sine(sampleRate, 2, 0.5, frequency), sampleRate)
    );
    const spread = Math.max(...readings) - Math.min(...readings);
    assert.ok(spread < 0.02,
      `${frequency} Hz tone differs by ${spread.toFixed(4)} LU across sample rates`);
  }
});



test('the relative gate largely ignores a long silent tail', () => {
  const sampleRate = 48000;
  const programme = sine(sampleRate, 20, 0.2);
  const withSilence = new Float32Array(programme.length + sampleRate * 3);
  withSilence.set(programme);
  const original = measureLufs(programme, sampleRate);
  const padded = measureLufs(withSilence, sampleRate);
  assert.ok(Math.abs(original - padded) < 0.15,
    `programme=${original.toFixed(3)} LKFS, padded=${padded.toFixed(3)} LKFS`);
});

test('sample statistics calculate sample peak, RMS, and crest factor independently', () => {
  const stats = measureSampleStats(new Float32Array([1, -1, 0, 0]));
  assert.ok(Math.abs(stats.measuredPeak) < 1e-10);
  assert.ok(Math.abs(stats.measuredRms - (-3.0102999566)) < 0.0001);
  assert.ok(Math.abs(stats.crestFactor - 3.0102999566) < 0.0001);
  assert.equal(stats.dcOffsetDbfs, -120);
});

test('DC offset is measured independently from AC RMS', () => {
  const stats = measureSampleStats(new Float32Array([1, 1, 1, -1]));
  assert.ok(Math.abs(stats.measuredPeak) < 1e-10);
  assert.ok(Math.abs(stats.measuredRms) < 1e-10);
  assert.ok(Math.abs(stats.crestFactor) < 1e-10);
  assert.ok(Math.abs(stats.dcOffsetDbfs - (-6.020599913)) < 0.0001);
});

test('basic sample helpers return exact known results', () => {
  assert.equal(maxAbs(new Float32Array([-0.25, 0.5, -0.75])), 0.75);
  assert.ok(Math.abs(rms(new Float32Array([3, 4])) - Math.sqrt(12.5)) < 1e-6);
  assert.equal(percentile(new Float32Array([5, 1, 3, 2, 4]), 0), 1);
  assert.equal(percentile(new Float32Array([5, 1, 3, 2, 4]), 0.5), 3);
  assert.equal(percentile(new Float32Array([5, 1, 3, 2, 4]), 1), 5);
});

test('percentile quickselect matches a sorted reference over deterministic data', () => {
  let seed = 0x5eed1234;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  const probabilities = [0, 0.01, 0.1, 0.25, 0.5, 0.75, 0.9, 0.99, 1];
  for (let length = 1; length <= 128; length++) {
    const values = Float32Array.from({ length }, () => Math.floor(random() * 31) - 15);
    const sorted = [...values].sort((a, b) => a - b);
    for (const probability of probabilities) {
      const expected = sorted[Math.floor((length - 1) * probability)];
      assert.equal(percentile(values, probability), expected,
        `length=${length}, p=${probability}`);
    }
  }
});





test('automatic tonal correction stays neutral for a balanced mix profile', () => {
  const correction = estimateTonalCorrections({
    sub_ratio: 0.42,
    warmth_ratio: 1.0,
    brightness_ratio: 0.24,
    percussive_factor: 0.15,
    noisy_highs: false
  }, 48000);
  assert.deepEqual(correction, { bassDb: 0, trebleDb: 0 });
});

test('automatic tonal correction detects excess bass and treble with bounded cuts', () => {
  const correction = estimateTonalCorrections({
    sub_ratio: 1.6,
    warmth_ratio: 1.0,
    brightness_ratio: 1.1,
    percussive_factor: 0.1,
    noisy_highs: false
  }, 48000);
  assert.ok(correction.bassDb <= -1.5 && correction.bassDb >= -2.4);
  assert.ok(correction.trebleDb <= -1.5 && correction.trebleDb >= -2.0);
});

test('automatic treble correction protects bright transient-heavy content', () => {
  const smooth = estimateTonalCorrections({
    sub_ratio: 0.4,
    warmth_ratio: 1.0,
    brightness_ratio: 1.1,
    percussive_factor: 0.1,
    noisy_highs: false
  }, 48000);
  const percussive = estimateTonalCorrections({
    sub_ratio: 0.4,
    warmth_ratio: 1.0,
    brightness_ratio: 1.1,
    percussive_factor: 0.95,
    noisy_highs: true
  }, 48000);
  assert.ok(percussive.trebleDb > smooth.trebleDb);
});

test('automatic low and high shelves reduce extremes while preserving vocal presence', () => {
  const sampleRate = 48000;
  const samples = new Float32Array(sampleRate * 2);
  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate;
    samples[i] = 0.35 * Math.sin(2 * Math.PI * 60 * time)
      + 0.15 * Math.sin(2 * Math.PI * 1000 * time)
      + 0.28 * Math.sin(2 * Math.PI * 8000 * time);
  }
  const corrected = applyTonalCorrections(samples, sampleRate, { bassDb: -2, trebleDb: -2 });
  const amplitudeAt = (signal, frequency) => {
    const start = sampleRate / 2;
    let real = 0;
    let imaginary = 0;
    for (let i = start; i < signal.length; i++) {
      const phase = 2 * Math.PI * frequency * i / sampleRate;
      real += signal[i] * Math.cos(phase);
      imaginary += signal[i] * Math.sin(phase);
    }
    const length = signal.length - start;
    return 2 * Math.hypot(real, imaginary) / length;
  };
  assert.ok(amplitudeAt(corrected, 60) < amplitudeAt(samples, 60) * 0.85);
  assert.ok(amplitudeAt(corrected, 8000) < amplitudeAt(samples, 8000) * 0.85);
  const vocalPresenceRatio = amplitudeAt(corrected, 1000) / amplitudeAt(samples, 1000);
  assert.ok(vocalPresenceRatio > 0.98 && vocalPresenceRatio < 1.02);
});

test('WAV and FLAC preserve supported source rates; OGG respects the Vorbis rate limit', () => {
  for (const sourceRate of [8000, 11025, 22050, 32000, 44100, 48000, 88200, 96000, 192000, 384000]) {
    for (const format of ['wav', 'flac']) {
      assert.equal(chooseOutputSampleRate(sourceRate, format), sourceRate,
        `${format} should preserve ${sourceRate} Hz`);
    }
    assert.equal(chooseOutputSampleRate(sourceRate, 'ogg'), Math.min(sourceRate, 192000),
      `OGG should preserve ${sourceRate} Hz when supported and cap higher rates at 192 kHz`);
  }
  assert.equal(chooseOutputSampleRate(384000, 'ogg'), 192000);
});

test('Roblox upload FLAC always renders at the supported 48 kHz limit', () => {
  for (const sourceRate of [8000, 11025, 22050, 32000, 44100, 48000, 96000, 192000, 384000]) {
    assert.equal(chooseOutputSampleRate(sourceRate, 'roblox-flac'), 48000,
      `Roblox FLAC should render ${sourceRate} Hz input at 48000 Hz`);
  }
});

test('restricted encoders use the nearest rate they support, not a site-wide default', () => {
  assert.equal(chooseOutputSampleRate(96000, 'ogg'), 96000);
  assert.equal(chooseOutputSampleRate(96000, 'mp3'), 48000);
  assert.equal(chooseOutputSampleRate(44100, 'mp3'), 44100);
  assert.equal(chooseOutputSampleRate(32000, 'mp3'), 32000);

  assert.equal(chooseOutputSampleRate(96000, 'm4a'), 96000);
  assert.equal(chooseOutputSampleRate(384000, 'm4a'), 96000);
  assert.equal(chooseOutputSampleRate(44100, 'm4a'), 44100);

  assert.equal(chooseOutputSampleRate(96000, 'opus'), 48000);
  assert.equal(chooseOutputSampleRate(44100, 'opus'), 48000);
  assert.equal(chooseOutputSampleRate(24000, 'opus'), 24000);
  assert.equal(chooseOutputSampleRate(8000, 'opus'), 8000);
});

test('sample-rate selection rejects invalid rates and unknown formats', () => {
  assert.throws(() => chooseOutputSampleRate(0, 'wav'), /valid source sample rate/);
  assert.throws(() => chooseOutputSampleRate(44100, 'unknown'), /no sample-rate policy/);
});

test('positive dBFS peak ceilings are rejected before DSP begins', async () => {
  await assert.rejects(
    processAudio(new Float32Array([0.1]), 44100, {
      format: 'wav', targetLufs: -14, targetDbfs: '0.1'
    }),
    /Peak ceiling must be between -30 and 0 dBFS/
  );
});

test('non-finite decoded samples are rejected', async () => {
  await assert.rejects(
    processAudio(new Float32Array([0.1, Number.NaN]), 44100, {
      format: 'wav', targetLufs: -14, targetDbfs: ''
    }),
    /invalid sample values/
  );
});

test('digital silence is not reported as a successfully mastered signal', async () => {
  await assert.rejects(
    processAudio(new Float32Array(1024), 44100, {
      format: 'wav', targetLufs: -14, targetDbfs: ''
    }),
    /digital silence/
  );
});


test('combined mastering records independent EQ decisions for every source track', async () => {
  const sampleRate = 48000;
  const length = sampleRate;
  const bassHeavy = new Float32Array(length);
  const brightHeavy = new Float32Array(length);
  for (let index = 0; index < length; index++) {
    const time = index / sampleRate;
    bassHeavy[index] = 0.48 * Math.sin(2 * Math.PI * 60 * time)
      + 0.12 * Math.sin(2 * Math.PI * 1000 * time);
    brightHeavy[index] = 0.18 * Math.sin(2 * Math.PI * 1000 * time)
      + 0.42 * Math.sin(2 * Math.PI * 9000 * time);
  }
  const result = await processAudio([bassHeavy, brightHeavy], sampleRate, {
    format: 'wav',
    targetLufs: -14,
    targetDbfs: '',
    mobileMemoryMode: true
  });
  assert.equal(result.trackTonalCorrections.length, 2);
  for (const correction of result.trackTonalCorrections) {
    assert.ok(Number.isFinite(correction.bassDb));
    assert.ok(Number.isFinite(correction.trebleDb));
    assert.equal(correction.sampleCount, length);
  }
  assert.ok(result.trackTonalCorrections.some((correction) => correction.bassDb !== 0 || correction.trebleDb !== 0));
});

test('iPad memory mode preserves source sample rate for WAV', async () => {
  const sampleRate = 96000;
  const samples = new Float32Array(sampleRate * 2);
  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate;
    samples[i] = 0.22 * Math.sin(2 * Math.PI * 1000 * time)
      + 0.08 * Math.sin(2 * Math.PI * 30000 * time);
  }
  const result = await processAudio(samples, sampleRate, {
    format: 'wav',
    targetLufs: -14,
    targetDbfs: '',
    mobileMemoryMode: true
  });
  assert.equal(result.sampleRate, 96000);
  assert.equal(result.samples.length, 192000);
  assert.ok(Number.isFinite(result.measuredLufs));
});
