# Media file support

The filename extension and MIME type are used to classify likely audio and video inputs. Classification is only an initial filter; the FFmpeg decoder determines whether the actual media contents can be processed.

## Audio extensions

MP3, WAV, FLAC, OGG, OGA, M4A, AAC, WMA, OPUS, AIF, and AIFF.

## Video extensions

MP4, M4V, MOV, MKV, WEBM, AVI, WMV, FLV, MPEG, MPG, MPE, 3GP, 3G2, TS, MTS, M2TS, and OGV.

Video inputs contribute audio only. The application does not render or export the video stream.
