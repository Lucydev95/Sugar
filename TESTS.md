# Sugar 0.6.2 internet invites and media fallback

- [Windows and Linux transport tests](https://github.com/Lucydev95/Sugar/actions/runs/50658704212) exercised public Iroh relay discovery, encrypted echo, pinned TLS room entry, message delivery and shutdown. Tested invite parsing, malformed links, host identity, chat recovery, consent, update integrity and version selection locally.
- Linux Electron tests checked cold and second-instance launch, confirmation before joining, dismissing an invitation while hosting, local invitations, appearance preferences and speaking indicators. Verified the launcher HTML and script against the published GitHub Pages files.
- Checked all three package payloads against the build inputs, compared the extracted Linux payloads, and verified RPM digests.
- [Linux desktop test](https://github.com/Lucydev95/Sugar/actions/runs/50659486756) joined through an internet invite with ordinary ICE candidates suppressed. Both clients received simulated microphone packets. The viewer decoded a 1920 × 1080 desktop. The selected candidate port and bidirectional traffic confirmed use of the room route.
- The timed test adds a moving canvas, waits 2.5 seconds and measures video frame counts minus reported drops over about ten seconds. With both apps on the local four-vCPU virtual display, the 1080p target produced 3.3 displayed FPS via the room and 3.4 direct. The direct comparison used a local invite.
- [Windows installed app](https://github.com/Lucydev95/Sugar/actions/runs/50659836524) passed setup, URL registration, helper checks, internet join, shutdown, two-way audio and forced host-routed video. The viewer measured 42.4 FPS at 1920 × 1080 with 8 dropped frames during the measured interval. [Linux packaged app](https://github.com/Lucydev95/Sugar/actions/runs/50659836626) measured 58.0 FPS at 1920 × 1080 with 20 drops in the equivalent test.
- Each test ran two processes on a single machine. These results do not measure separate home networks, sustained relay bandwidth, physical microphones, a real game or an RTX 5080. The Iroh connection may switch to a direct path underneath the room. No 60 FPS guarantee. Native Nobara and Wayland remain untested.

Run `node media-route-test.js` with Playwright, a graphical session and EXE set to the absolute path of the installed desktop executable. Set INTERNET=1 for public relay discovery, MOTION=1 for the timed sample, or DIRECT=1 for the direct comparison.

# Sugar 0.6.1 appearance update

- Tested the Linux desktop build with Playwright, X11 and simulated microphones. Checked palette selection, custom accent and panel colors, transparency, density, motion settings, persistence on reload, cancel, reset and the channel header at 900 × 625. Switched gaming mode on and off.
- Copied a private invite through the host interface and joined from a second local client. Both voice indicators lit up, then one stopped after muting. These tests used loopback networking. External port forwarding and physical microphones were not tested.
- [Windows installer test](https://github.com/Lucydev95/Sugar/actions/runs/50629181171) checked the installed version, helper startup, invalid audio window rejection, encoder availability, responsive window and shutdown.
- Verified installed files against the packaging inputs, compared the extracted Linux payloads, and checked RPM digests. Native Nobara, Wayland and exclusive fullscreen behavior remain unverified. This release changes appearance and does not guarantee 60 fps.

# Sugar 0.6.0 test report

## Gaming and consent

- Ran up to three Electron clients against the Rust host on an isolated Linux X11 desktop. The packaged Linux app opened the click-through overlay and showed the local speaker. X11 test events pressed and released F8 with the second window focused, opening and closing the microphone. Ctrl+Alt+1 triggered a soundboard effect in the background. Checked the noise gate setting and soundboard registration.
- A simulated webcam reached the second client. Picture-in-picture opened and closed. The same viewer played the camera and a separate screen share simultaneously. Stopping both cleared the viewer.
- Checked no recording buffers existed before permission. Tested refusal, approval, withdrawal, and a third member joining during replay. Verified both WebM files with ffprobe, including decodable 1280×720 VP8 frames. Separately simulated timeout, stale and duplicate votes, unanimous authorization, buffer rotation, withdrawal and roster changes with record-test.js.
- Tested Linux per-application isolation with two simultaneous tones on the same virtual output. The selected 440 Hz signal dominated the excluded 880 Hz signal by over 100×. A sample game window was recognized by title. The picker maintained video-only defaults, carried the explicitly selected GameAudio input and captured both a window and monitor.
- Tested virtual device changes, microphone meters, output tones, live switching, DSP settings, gain, member volume, deafen, global mute, join muted, keyboard and mouse talk controls, and voice cleanup. Six built-in sound effects and a WAV import reached a peer while the mic was muted.

## Regression coverage

- Tested TLS certificate pinning, host identification, direct chat, fallback, receipt recovery, saved history, legacy profiles, invitations and emoji. A forced local coturn relay carried chat and audio. The guest reconnected after host restart with microphone and screen sharing off.
- Tested encoder selection controls, reload and reset. Simulations covered 8,640 capability combinations and 240 stream profiles, codec and permission choices, congestion and recovery, release selection, digest mismatch and overwrite refusal.
- Verified soundboard persistence across reloads and removal. Checked that every installer extracted to its expected files, including the Rust and media helpers. RPM and DEB payloads matched.
- [Windows x64 runner](https://github.com/Lucydev95/Sugar/actions/runs/50627593214) verified the installer checksum, installed silently and verified version 0.6.0. The installed talk helper stayed running, application capture rejected an invalid window, and the encoder listed AV1 and H.264 for NVENC, AMF and Quick Sync. The app opened a responsive window and closed cleanly.

## Performance and limits

The sustained 1080p60 check failed. On one CPU-only Linux machine with two clients, a virtual display and simulated capture, playback-test.js measures presented frames in 15 two-second intervals after a five-second warmup. The packaged 0.6 viewer held 1920×1080 at every sample. It averaged 21.1 fps during concurrent package compression, with an explicit CPU limitation reported, and 30.4 fps on a second run after compression. Watch, stop and resume passed.

A further pair of consecutive 30-second runs on the same machine averaged 23.98 fps for 0.5 and 28.93 fps for 0.6. Both used software H.264 and reported 1920×1080 throughout. The shared machine's load varied. These runs cannot establish a speedup or predict performance on a gaming PC.

Real GPU encoding and physical webcams, game audio on Windows, physical audio hardware, native Nobara installation, Wayland overlays, exclusive fullscreen and public internet conditions remain unverified. On Windows the audio helper test covered invalid-window rejection only. Installation packages are unsigned.
