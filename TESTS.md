# Sugar 0.5.0 test results

## Passed

- [Windows x64 installer and startup](https://github.com/Lucydev95/Sugar/actions/runs/50623555984). A GitHub Windows runner checked the setup digest, installed silently, opened a responsive Sugar window and closed it. The bundled helper listed H.264 and AV1 for NVENC, AMF and Quick Sync. This checks availability in the build. Encoding requires compatible hardware and drivers.
- Compared extracted Windows files with the build. Verified Linux package contents, including identical extracted RPM and DEB payloads.
- On Linux with virtual PulseAudio devices and an X11 desktop, tested the packaged app with device changes, meters, output tones, live switching, processing settings, deafen, per-user gains, join muted, keyboard and mouse push-to-talk, global shortcut, privacy, game window and monitor sharing. A small game window at the motion-priority setting initially arrived at 402×240. The monitor reached 1920×1080.
- Two local Electron clients exchanged chat and voice over a forced coturn relay. Stats showed TURN, 5 ms RTT and 0% RTP loss in one sample. Restarting the host triggered guest reconnection with microphone and screen sharing off. To repeat network-test.js, configure a private test relay on port 3478 with user test and supply RELAYIP and RELAYPASS through the environment.
- Tested protocol behavior including certificate pinning and receipt recovery. Tested encoder controls, persistence and reset. Simulated 8,640 hardware selection cases, 240 stream profiles, codec and permission choices, congestion and recovery, update selection, digest mismatch and overwrite handling.

## Viewer performance

**The sustained 1080p60 test failed.** Two clients shared one CPU-only Linux machine with a virtual desktop and simulated capture. After five seconds of warmup, playback-test.js measured the viewer's presentedFrames over 15 two-second intervals. The packaged build held 1920×1080 at every sample and averaged 46.21 fps (37.50–55.44). Viewer opt-in, stop and resume passed.

An earlier software run averaged 57.50 fps using total video frames minus dropped frames. That method produced an impossible negative interval on a repeat, so the current benchmark uses presentation callbacks. These measurements do not predict RTX 5080 performance.

Physical audio devices, GPU encoding under game load, 120 Hz playback, public internet conditions, Wayland and a native Nobara installation remain unverified. For an end-to-end check, run the same version on two computers, share a moving 1080p source, and compare the sender's active encoder and rate with the viewer's playback rate and dropped frames in Stats.
