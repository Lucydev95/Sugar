# -Sugar- 0.4.0 validation

## Viewer performance

Two clients ran locally on one CPU-only Debian 13 machine with a virtual X11 display, simulated 1920 × 1080 motion at 60 fps, isolated test profiles and the Electron test sandbox flag. After five seconds of warmup, the test measured the change in total video frames minus dropped frames over 30 seconds. Auto selected WebCodecs with H.264 and a software preference. Stop, resume and stop-sharing checks passed.

All 15 samples were 1920 × 1080. The viewer averaged 53.77 fps, ranging from 45.45 to 57.90 fps. The 60 fps minimum failed. These values are specific to this machine and benchmark. They do not predict performance on a Windows PC, RTX 5080 or internet connection.

| Interval (s) | Dimensions | Presented fps |
|---|---|---|
| 0–2 | 1920 × 1080 | 55.38 |
| 2–4 | 1920 × 1080 | 50.42 |
| 4–6 | 1920 × 1080 | 45.45 |
| 6–8 | 1920 × 1080 | 50.49 |
| 8–10 | 1920 × 1080 | 55.46 |
| 10–12 | 1920 × 1080 | 56.49 |
| 12–14 | 1920 × 1080 | 54.99 |
| 14–16 | 1920 × 1080 | 55.97 |
| 16–18 | 1920 × 1080 | 56.49 |
| 18–20 | 1920 × 1080 | 55.99 |
| 20–22 | 1920 × 1080 | 56.00 |
| 22–24 | 1920 × 1080 | 54.99 |
| 24–26 | 1920 × 1080 | 46.99 |
| 26–28 | 1920 × 1080 | 53.48 |
| 28–30 | 1920 × 1080 | 57.90 |

## Encoder checks

- The Windows helper was cross-compiled for x86-64 with all six NVENC, AMF and Quick Sync encoders for H.264 and AV1. The test machine has no GPU device. Physical driver startup, throughput, Windows installation and real game capture remain unverified.
- Two-client integration tests used software x264 and libaom as test-only substitutes in a separate copy of the FFmpeg path. Both delivered 1280 × 720 video, supported stopping and restarting the viewer and returned to conventional WebRTC when the viewer rejected the new stream. The H.264 path also played at 1920 × 1080 with the software substitute. The software substitute is slower than direct WebCodecs in this environment.
- 8,640 simulated capability combinations checked eligible encoder and codec choices. Priority checks covered hardware AV1 decoding, H.264 fallback and encoder failure. Simulated capture and sender tests covered 180 quality profiles. These are configuration checks.
- In the Electron settings UI the five encoder choices, three codec choices, compatibility-mode disablement, persistence across reloads and reset passed. Windows display and loopback audio permission checks used simulated Electron APIs.
- The previous 0.3.0 benchmark averaged 24.4 fps. The 0.4.0 WebRTC compatibility path with Gaming averaged 42.0 fps at 1080p on a separate run. Performance varies with load.

## Check a Windows installation

Run version 0.4.0 on both machines. Start with Auto, Full HD, 60 fps, Gaming and a 30 Mbps target. Share a game with steady motion for at least 60 seconds. Compare the sharing bar's encoder rate with the viewer's displayed rate and dimensions. Repeat with NVIDIA NVENC and H.264 or AV1. Check Video Encode activity for the relevant GPU in Task Manager. An encoded frame may still be dropped before display.
