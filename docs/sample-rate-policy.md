# Sample-rate policy

The application preserves the source sample rate when the selected output codec supports it. Some codecs have narrower supported rate sets or maximum rates.

The authoritative policy is stored in [config/export-formats.json](../config/export-formats.json) and exercised by the automated tests.

A displayed output rate should describe the decoded export. It should not simply echo the source rate or a user-selected preference when the encoder has changed it.
