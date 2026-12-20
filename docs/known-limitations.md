# Known limitations

- Processing runs in the active browser session and is not a durable background job.
- Closing the tab or suspending the browser can interrupt processing.
- Available memory varies by device, browser, source duration, sample rate, and channel count.
- The current processing path downmixes the selected audio to mono; stereo imaging is not preserved.
- Automatic tonal correction analyzes the combined mix and cannot isolate vocals from instruments.
- Loudness verification is performed on decoded output, but the documented peak reading is sample peak rather than true peak.
- A peak ceiling can prevent the requested integrated loudness target from being reached.
- Browser worker and touch interactions require real-device testing; automated Node.js tests cannot prove all mobile browser behavior.
