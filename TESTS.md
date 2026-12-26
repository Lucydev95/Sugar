# Sugar 1.3.1 release checks

- Same round as for 1.3.0, on Windows Server, Ubuntu 24.04 and a Fedora 44 container with Nobara packages, with the update from 1.3.0. `rally-core` and `sugar-link` are the ones from 1.3.0. The Store package was updated from 1.1.0 and 1.2.0 and passed Microsoft's certification kit.
- `gif-search-ui-test.js` checks the notice that KLIPY may track, that a yes from 1.3.0 is asked again, and that the chat stays at the newest message when a GIF opens in a low window. It passed on all three systems and in the Store package. The real KLIPY was tried again on Windows.
- `posts-ui-test.js` failed once on Ubuntu: it could click the older of two polls when the new one arrived late. The test now waits for the right poll and passed six times in a row on the same package.
- Not tested: the same as for 1.3.0.

---

# Sugar 1.3.0 release checks

- The installers were tested on Windows Server, Ubuntu 24.04 and a Fedora 44 container with Nobara packages: a real update from 1.2.0 inside the app that keeps rooms, chat and name, and on Windows a new version that does not start and an update interrupted halfway. The server archive was started with Docker and made an internet invite.
- `rally-core` and `sugar-link` were built new. The desktop tests ran against the installed app on all three systems. Internet invites over the public relays passed on Windows and Ubuntu, both ends on one computer; handing over a server and an address that survives a restart passed over the relays on Ubuntu.
- GIF search was tried with the real KLIPY on Windows, with two installed apps: trending, search, sending, and nothing loads for the other person before they agree. `gif-search-ui-test.js` passed on all three systems with a stand-in for KLIPY.
- The Store package was built from the same files. Updates from 1.1.0 and 1.2.0, removal, the app tests and Microsoft's certification kit passed.
- `presence-test.js` failed on Windows while deleting its own temporary folder, after all its checks had passed. The test was repaired and passed six times in a row on the same installer.
- Not tested: separate home networks, a Windows that is itself in Hungarian or Polish, real microphones, graphics cards and controllers, and a real Nobara or Wayland desktop.

---

# Joined servers and green dots (1.3.0)

- `servers-test.js` asks a real room server who is online as a member, a stranger, a banned and an invisible person, checks the saved list, and restarts a host behind the same internet address. `RELAY=1` does it over the public relays with the real `sugar-link` (passed on Ubuntu, both ends on one computer).
- `servers-ui-test.js` runs three hosts and a fourth client that sees their dots, joins with one click and removes a server. `handover-ui-test.js` checks the dot on an own server that a stand-in hosts.
- `servers-ui-test.js` also passed on Windows and in the Store package. Not tested: hosts and members in separate home networks.

---

# Sugar 1.2.0 release checks

- The installers were tested on Windows Server, Ubuntu 24.04 and a Fedora 44 container with Nobara packages: a real update from 1.1.0 inside the app that keeps rooms, chat and name, and on Windows a new version that does not start and an update interrupted halfway. The server archive was started with Docker.
- The desktop tests ran against the installed app on all three systems. `hide-ip-test.js` makes a call and a stream with a hidden address, also on Windows. `lang-ui-test.js` looks for English leftovers and cut texts in Hungarian and Polish.
- On Windows, setup and the uninstaller were clicked through in English, Hungarian and Polish. The Hungarian and Polish ones were test builds with a fixed language, because the test computer's Windows is English.
- The Store package was built from the same files. The update from 1.1.0, removal, the app tests and Microsoft's certification kit passed.
- `gif-search-ui-test.js` passed on Windows and Ubuntu with a stand-in for KLIPY. GIF search is not switched on in this version.
- Not tested: a Windows that is itself in Hungarian or Polish, hidden addresses between separate home networks, real microphones, graphics cards and controllers, and a real Nobara or Wayland desktop.

---

# Language checks (next version)

- `lang-test.js` finds every text of the app and fails when one has no Hungarian or Polish version, has different `{0}` marks, is no longer used, or was not wrapped in `tr()`. `lang-ui-test.js` picks a language in Settings, then opens the start screen, a room and its dialogs in both languages and looks for English left behind and for buttons that are cut off. Set SHOTS to a folder to save pictures.
- `setup.nsi` was built with all three languages, without warnings.
- Not tested: setup and the Store package running on a Hungarian or Polish Windows. No Polish speaker has read the Polish texts.

# GIF search checks (next release)

- `klipy-test.js` checks the addresses Sugar asks for, how it reads answers, which pictures it may load, that errors never contain the key, and that the privacy page mentions KLIPY once a key is set.
- `gif-search-ui-test.js` runs two desktop clients on Linux against a local server that stands in for KLIPY. It covers no key, asking first, searching, scrolling, errors, sending with a half-written message, GIFs from others before and after agreeing, reduced motion and turning it off, and checks that no cookie, name or identifier is sent.
- Not tested: the real KLIPY service, because there is no key yet, and Windows.

# Hidden IP checks (next release)

- `hide-ip-test.js` checks rewritten connection checks and cleaned descriptions, then runs a host, a member who hides their IP and another member. It reads everything the others receive from the hidden member, including the connection checks inside the relayed packets, and looks for this computer's addresses. It covers voice both ways, a stream, and a host that stops answering for a while. `LEGACY=<app folder>` gives the other member an older version, `MODE=relay` a TURN relay they require, and `ONLY=units` needs no desktop. It needs Linux.
- `handover-test.js` checks that a stand-in's address disappears and comes back with the switch.
- Not tested: Windows, separate home networks, and how much delay a real host adds.

# Keeping chats when uninstalling (next release)

- `data-test.js` checks the questions, their safe defaults and every way to say no, and that deleting waits until Sugar has closed. `data-ui-test.js` opens a server again from the same data folder and deletes everything through Settings. `store-test.js` moves the data of the 1.1.0 Store version, also from another drive and with a full disk.
- `setup-test.sh` answers the uninstaller's questions by keyboard under Wine when `xdotool` and a display are there.
- Checked with real packages of this version: the uninstaller on Windows Server (silent, Sugar still open, cancel, keep, delete), the Store package (update from 1.1.0, removal, new installation), and the app menu entry on Ubuntu 24.04 and Fedora 44.
- Not tested: an install from the Store itself, a Store app on a second drive, and the real password prompt on a Nobara desktop.

---

# Sugar 1.1.0 release checks

- The installers were tested on Windows Server, Ubuntu 24.04 and a Fedora 44 container with Nobara packages: a real update from 1.0.0 inside the app that keeps rooms, chat and name, and on Windows a new version that does not start and an update interrupted halfway. The server archive was started with Docker.
- The desktop tests ran against the installed app on all three systems, including host handover, reports, the channel menu and the donation button.
- `rules-ui-test.js` checks the Store version's settings only from the source, because an installed app cannot pretend to be the Store version.
- Not tested: handover between separate home networks and with sleeping PCs, real microphones, graphics cards and controllers, and a real Nobara or Wayland desktop.

---

# Donation button checks (next release)

- `support-test.js` checks the link in `app/support.js` and that the README and the GitHub Sponsor button use the same one. `support-ui-test.js` opens Settings with and without a link on Linux and checks that the button only appears with one, always opens that page, and says so when no browser opens.
- Not tested: Windows, and opening a real browser.

---

# Microsoft Store and report checks (next release)

- `store-test.js` checks the Store version's own parts without Windows: its data folder, the sign-in entry, the pages it may open, the report text, and that the app and the website show the same rules and address. `rules-ui-test.js` drives two desktop clients through reports to the owner and by email, reports about harm to children, the rules, and the Store version's update settings.
- The package was installed on Windows Server 2025 (build 26100): Microsoft's App Certification Kit, hosting, an internet invite, an invitation link, the sign-in entry, an update that keeps the room and chat, and removal.
- Not tested: Windows starting the app at sign-in, and an install from the Store itself.

---

# Host handover checks (next release)

- `handover-test.js` runs up to five computers with their own profiles against the real room server, over a stand-in for the relay network that can be cut. It covers who may ask for a copy, leaving, two crashes in a row, a split network with members on both sides, a stand-in that lost its own network, returning owners, old invites, bans, merged messages, failed takeovers and encrypted servers. `ONLY=rights,leaving,crash,split,alone,failing` picks parts. `RELAY=1` uses `sugar-link` and the public relays for `leaving` and `crash`.
- `handover-ui-test.js` drives three desktop clients through asking, leaving, taking back, a killed host, the start screen and quitting, with calls and unsent text. Set SHOT to a folder to save pictures.
- Not tested: separate home networks, a PC that goes to sleep, and very large servers.

---

# Sugar 1.0.0 release checks

- Three separate reviews of the combined version found 21 bugs, all fixed before the release. `final-test.js` floods the room server with status changes and polls, sends oversized pictures, padded events and broken text. `final-ui-test.js` crashes the window six times and checks the room, relay and unsent text each time, then alerts, votes, renamed channels and edits.
- The installers of this release were tested on Windows Server, Ubuntu 24.04 and a Fedora 44 container with Nobara packages: a real update from 0.9.1 inside the app that keeps rooms, chat and name, updating again, going back, and on Windows a new version that does not start and an update interrupted halfway.
- Starting at sign-in, reading the Spotify title, the away status and tray alerts were tested on Windows with a stand-in for Spotify.
- `notify-sounds-test.js` and `presence-ui-test.js` need Linux sound and D-Bus tools and do not run on Windows.
- Not tested: real microphones and speakers in calls, real graphics cards, HDR displays, physical controllers, a real Nobara or Wayland desktop with its password prompt, and separate home networks.

---

# UI overhaul checks (1.0.0)

- `window-buttons-test.js` presses minimize, maximize and close with the real X11 pointer, on the start screen, in a room, with a dialog open and with a header reaching under them. Playwright's own clicks skip the window's drag areas and would miss a covered button.
- `theme-test.js` covers the theme editor, sharing, damaged settings, measured text contrast, OLED black, glass, wallpaper and accessibility options. `layout-test.js` drags, moves and hides panels with real mouse input and checks channel transitions and voice rings. `notify-sounds-test.js` records what the speakers play for each event and tries unusable sound files. `ui-together-test.js` checks that these parts and the separate windows work with each other.
- Not tested: Windows, Wayland, several real monitors and real speakers.

---

# Separate windows checks (1.0.0)

- `popout-test.js` runs two desktop clients under X11. It pops out a shared screen and the chat, and checks moving video, playback reports, volume, full screen, always on top, themes, two streams at once, messages both ways, replies, reactions, edits, GIFs, deletes, roles, unread marks and drafts. It also covers the tray, a stream ending, leaving, a lost connection, reload, quitting, remembered positions and refused windows.
- Not tested: Windows, Wayland and several real monitors. On Wayland, Sugar cannot place windows or keep them on top, so it hides that button.

---

# Reliability and performance checks (1.0.0)

- `lifecycle-test.js` kills the window, room server, graphics process and whole app, freezes the window, and checks the startup entry and hidden start. `ONLY=rooms,power,loops,hang,graphics,login` picks parts.
- `rollback-test.js` checks the update and rollback logic with stand-ins for both systems, stalled downloads and old installer cleanup. `rollback-ui-test.js` self-tests a working copy and nine broken ones in real Electron.
- `linux-rollback-test.sh` installs, fails and goes back with real `.deb` packages and apt. It changes system packages, so use a disposable machine and set `SUGAR_TEST_DISPOSABLE=1`. `setup-test.sh` runs the Windows setup under Wine with a stand-in program: upgrade, failed self-test, an exchange killed halfway, an open app, a custom folder and removal.
- `diagnostics-test.js` covers the connection check, grading and report scrubbing. `quality-ui-test.js` runs three clients with real packet loss and searches the saved report for that session's private values. It needs root, `iptables` and its own network namespace.
- `idle-test.js` checks that the home screen and a room without a call run no fast timers and that animations pause in the tray. `benchmark.js` measures startup, processor time and memory. Set `BASE` to another version's `app` folder to compare.
- Not tested: any of this on real Windows, Fedora and Nobara rollback, a real system approval prompt, a real keyring or tray panel, real STUN, TURN and relay servers, and a real graphics card.

---

# Bug run checks (1.0.0)

- `recovery-test.js` drives two desktop clients through a failed join, a lost connection the host has not noticed, notices over dialogs, a muted party switch, the global talk key with a dialog open, a channel deleted behind a party, inbox updates and removing an offline friend.
- `admin-test.js` also covers hidden channels in the activity log, roles after a ban, connection setup bursts, edited messages after a channel is deleted, and moving a server to a new host profile.
- Checked by hand-run scripts on Linux: eight guests joining at once with three network addresses, vanished members leaving the list, microphone processing after changing settings in a call, and resizing a shared window.
- Not tested: these fixes on Windows, real microphones, and a physical controller.

---

# Server management checks (1.0.0)

- `node admin-test.js` runs the room server directly. It checks kicks, temporary and permanent bans across restarts, moderator limits, invite uses with simultaneous joins, revocation and link resets, channel permissions, history access, renames and deletions across restarts, voice moves, the activity log, invalid commands, snapshots, templates and the headless owner.
- `node backup-test.js` backs up a room while people are posting, restores it, restores the older backup format, and checks retention, password storage, retry timing, overlap and headless schedules.
- `admin-ui-test.js` runs three desktop clients under X11 through the same features, including the ban notice, limited invites, AFK moves and a real backup file. Set SHOT to a folder to save pictures.
- `channel-menu-test.js` runs the right-click menu of channels and voice rooms with an owner, a moderator and a member, including the keyboard, a simulated older host and a role that changes while the menu is open.
- `admin-test.js`, `party-test.js`, `robustness-test.js`, `privacy-test.js` and the desktop part of `backup-test.js` also passed on a Windows runner with a Windows build of the room server.
- Not tested: the new screens on Windows, a real system keyring, limited invites over public relays, Docker, and AFK over real elapsed time.

# Voice quality checks (next release)

- `cleanup-test.js` runs the bundled RNNoise build on synthetic speech: noise reduction in pauses, preserved speech level, click removal, automatic volume, peaks, live switching and bad samples. `effects-test.js`, `devices-test.js` and `cutoff-test.js` cover the other processing and the headset decisions without a desktop.
- With virtual microphones and outputs on Linux, `mictest-test.js`, `listen-test.js`, `music-test.js`, `voice-test.js` and `options-test.js` drive two or three clients through mic test playback, headset connects and disconnects during a call, the equalizer, spatial seats and stereo channels including simulated older clients.
- Generated speech over pink noise in a two-client call: noise between words fell from -45 dBFS to silence and speech stayed within 1 dB.
- RNNoise used about 14% of one core on the cloud test machine, and about 1% while muted.
- Not tested: real voices, physical headsets and Bluetooth, Windows, and real older versions of Sugar. `gaming-test.js` and `extras-test.js` fail on this test machine with and without these changes.

---

# Sugar 0.9.1 release checks

- The extracted DEB and RPM both registered a StatusNotifierItem with a simulated Linux tray host running on a private D-Bus session under X11. Activating the icon restored the room. The RPM exposed Show Sugar and Quit Sugar via its D-Bus menu, and invoking Quit Sugar while hidden ended the process. Ctrl+Q exited the DEB build.
- The desktop checks exercised maximize and restore, minimize, X, native close, native minimize, second-instance restore, unsent drafts and continued chat in the same hosted room. An incoming invite restored the hidden host and could be dismissed while staying in the room.
- A two-client test transmitted a generated tone while the sender was hidden, crossed the listener’s peak cutoff, then recovered before restoring the sender. The test checks native visibility because background throttling is disabled. Appearance, minimum width, gaming mode, inbox, room management, installer format selection and the headless server test passed.
- Compared extracted Windows, Debian and RPM contents with staging and checked RPM digests. The RPM chose the correct format for manual and automatic checks against a simulated newer release listing the DEB first.
- [Windows](https://github.com/Lucydev95/Sugar/actions/runs/50873519459) and [Linux](https://github.com/Lucydev95/Sugar/actions/runs/50873083659) passed the packaged voice, inbox, social, privacy and fallback media checks. Short virtual 1080p playback samples measured 59.3 FPS on Windows and 49.4 FPS on Linux.
- In the first Windows run, native close and shortcut restore worked but the installer test timed out after sending Ctrl+Q through Windows Script Host. The rerun used the same installer, verified the restored window had focus, and sent Ctrl+Q directly via Playwright. Setup waited through hiding and relaunching, then completed after quit. The shortcut and launch opt-out wizard also passed.
- Tray visibility and placement depend on the desktop environment. Tests used virtual machines and a simulated Linux tray host, without a physical Nobara Wayland session or manual Windows tray icon inspection. The installers are unsigned.

---

# Sugar 0.9.0 release checks

- Two Electron clients on Linux passed inbox search, exact display-name mentions, HTML displayed as text, edits and deletion while searching, pinned results, channel navigation, draft restoration, mark all read and clearing on disconnect. The extracted DEB and RPM passed inbox tests with separate clients.
- Voice cutoff, room controls, theme, appearance, minimum width, social features, roles, encrypted history, backups, transfers, headless server, invitation, TLS and update checks passed.
- A capture test originally assumed an RTP video sender even in Auto mode. The test now explicitly selects WebRTC to inspect its sender parameters. Game-window selection, virtual input audio, fullscreen, cleanup and 1080p monitor playback passed under X11 with virtual audio. No change to the streaming engine or high-refresh performance claim.
- Installer payloads were extracted and compared against staging on Linux. RPM digests passed. After extraction finished, the packaged RPM selected RPM for both automatic and manual updates with a simulated 0.9.1 listing DEB first.
- The [Windows run](https://github.com/Lucydev95/Sugar/actions/runs/50842247824) verified the installer hash, current-user installation, protocol registration, internet invites, inbox, room controls, voice cutoff, private messages, social features, two-way audio and screen playback. The installer waited for the app to close. The interactive wizard created the requested shortcut and respected the launch opt-out.
- The [Linux run](https://github.com/Lucydev95/Sugar/actions/runs/50842424512) passed the packaged inbox, voice, privacy, room, social and fallback media checks. The extracted headless server passed password, private invite, refresh and shutdown checks.
- Short 1920 × 1080 fallback playback samples on virtual runners measured 19.0 FPS with 108 drops on Windows and 56.4 FPS with 37 drops on Linux. The tests check delivery and playback. Sustained 60 FPS, high-refresh gaming hardware and physical Nobara machines remain unverified. Installers are unsigned.

---

# Sugar 0.8.2 release checks

- The [Linux release run](https://github.com/Lucydev95/Sugar/actions/runs/50783414343) passed the new voice checks on the desktop package via internet invites. Privacy, social controls, voice room separation, two-way audio and screen sharing over the fallback route also passed. The virtual viewer presented 45.1 FPS at 1920 × 1080 with 149 drops in a short sample.
- The two-client test joined by room name and verified Leave voice only appeared while connected. A generated 440 Hz tone passed through the sender's mic chain and WebRTC into the receiver's cutoff. We raised and lowered it across each threshold separately, measured the signal after the receiving filter, and verified recovery, manual mute, teardown and rejoining.
- Audio processor tests covered positive and negative peaks, equality at the threshold, a single-sample spike at the end of a stereo block, repeated peaks, independent participants, quiet time, fade-in, bypass and shutdown at 44.1, 48 and 96 kHz.
- Virtual Linux device tests passed live mic and output switching, input meters, persisted settings, per-person volume, transmitted audio, mute, deafen and push-to-talk. Server, TLS, deletion, permission, file transfer, privacy, backup, invitation, update and source-selection regression tests passed. The extracted server and a Docker container accepted test connections.
- Extracted Windows, DEB and RPM packages matched their intended contents. In the RPM build, manual and automatic update checks chose the RPM even with a DEB listed first in a simulated newer release. The RPM also passed the two-client voice test. Cold and warm invite handling passed on Linux.
- The appearance test initially checked the preview too early. After replacing a fixed delay with a wait for the dialog to close, appearance, persistence, reset, cancellation and speaking indicators passed.
- The [Windows release run](https://github.com/Lucydev95/Sugar/actions/runs/50783762702) passed the same voice checks, invitation, privacy, room and social tests. Screen sharing showed the live indicator and presented 48.4 FPS at 1920 × 1080 with 61 drops. Setup waited for application exit and completed. The interactive wizard created the requested shortcut and respected the launch opt-out.

These tests used virtual machines, virtual devices and generated audio. They did not measure headset loudness, test physical Nobara gaming hardware or complete an automatic upgrade from an older installed version. Digital peak detection cannot guarantee hearing safety. Frame rates vary by hardware and network. Installers are unsigned.

---

## 0.8.1 RPM revision 2

- `node linux-update-test.js` covers package markers, distro IDs and families, legacy identification files, unknown systems, missing formats and numeric RPM revision ordering. Existing platform and updater tests also passed.
- Ran `rpm-ui-test.js` with EXE pointing to the extracted RPM under a Linux virtual display. The manual button and automatic staging both requested the RPM from a simulated release listing the DEB first. No installer was launched. The RPM digests and extracted payload were checked. No physical Nobara machine was tested.

# Sugar 0.8.1 release checks

- The [Linux installer test](https://github.com/Lucydev95/Sugar/actions/runs/50696702857) exercised two clients over internet invites. Both joined voice rooms, changed rooms, exchanged audio and tested sharing via the host fallback. The viewer decoded 1920 × 1080 and presented 41.4 FPS with 187 drops during a short motion sample. The live dot appeared on start and closed on stop.
- The room test selected Evil, verified the 20% initial gate, created both channel types, checked visibility for members, measured the scheduled local cue notes, tested mute and deafen, used both right-click entry points, verified voice and stream volume and local mute, and confirmed a guest post disappeared on both clients after host deletion.
- The local Linux device test used virtual microphones and outputs to exercise meters, device changes, mute, global shortcuts, keyboard and pointer push-to-talk, deafen, gain, member volume and transmitted audio. The extracted package passed appearance, layout, voice indicators, and cold and warm invite launch checks.
- Server integration tests verified that a moderator cannot delete a channel message and that an owner's deletion removes a pinned post from the shared history after restart. The underlying log retains the original entry. Also passed privacy, backup and migration, role, transfer, update, TLS, source selection, invite and headless server checks. A local Docker instance built from the server archive accepted a client.
- Two Windows runs verified invitation handling, privacy, room controls, social features, two-way audio, the live dot and 1920 × 1080 fallback playback. The [first sample](https://github.com/Lucydev95/Sugar/actions/runs/50696898882) presented 13.4 FPS with 88 drops and the [second sample](https://github.com/Lucydev95/Sugar/actions/runs/50697168223) presented 59.2 FPS with four drops. Both completed a silent reinstall after app exit without recreating a removed desktop shortcut. Those jobs later failed in the interactive wizard automation. The original automation tried to access a window too early, then tried unsupported control patterns. Windows UI Automation also did not expose the individual components of the installer tree.
- The [interactive Windows wizard test](https://github.com/Lucydev95/Sugar/actions/runs/50778013554) passed on the same installer after switching from synthetic control messages to a mouse click on the shortcut checkbox. It verified that the shortcut was recreated on request, setup exited successfully and disabling launch kept the app closed. The Windows, RPM and DEB payloads matched the staged builds.

The tests used virtual machines, with both test clients on the same machine per run. These figures do not predict sustained gameplay FPS. The tests confirmed the dot window's lifecycle but did not verify the absence of OS-managed capture borders on every display or in exclusive fullscreen. The packages are unsigned. No independent security audit or hardware-specific gaming test was performed.

---

# Sugar 0.8.0 privacy, hosting and updates

## Local release checks

- Ran two clients from the extracted Linux desktop package. Tested wrong and correct guest passwords, matching DM security codes, encrypted delivery, changed-key blocking, history unlock and migration. File dialogs were simulated. Repeated the social suite including a generated WebM preview, appearance and voice indicators, and cold and warm invite handling.
- Rust integration checks covered pinned TLS, receipt recovery, restart, permissions, old pins after 501 posts, wrong passwords, a two-second ticket expiring without disconnecting an existing guest, and sealed history including edits. Tested encrypted exports, wrong passphrases, altered archives, duplicate refusal and joining the restored server.
- Checked source selection and audio consent with simulated Electron APIs, invite filtering, adaptive bitrate and file writes including cancellation, size mismatches and a 65 MiB plus 15 byte digest check.
- Ran the extracted headless server with Node.js. Checked protected joins, invite permissions and renewal, and graceful shutdown. Built the Docker image from the archive and joined a server running as a non-root user without a desktop.
- Compared extracted Windows, Debian and RPM contents with the staged builds. Exercised stable GitHub asset selection, origin and integrity checks, verified cached installers, cancellation, deferral and launch on quit using controlled release data and simulated process launch.

## Packaged desktop integration

- The [Linux job](https://github.com/Lucydev95/Sugar/actions/runs/50691991207) passed privacy and social checks over internet invites. Forced fallback delivered audio in both directions and decoded 1920 × 1080 on the viewer. The short moving-screen sample presented 57.2 FPS with 29 dropped frames. A slower local virtual display on the earlier build presented 4.4 FPS with 64 drops. The first automated Linux runs timed out selecting a monitor. Bringing the sharing window to the foreground before selection resolved that in the rerun.
- The [Windows job](https://github.com/Lucydev95/Sugar/actions/runs/50692133174) installed the current-user setup, checked protocol registration, native helpers and encoder availability, and passed the public relay, privacy, social and fallback media tests. The viewer presented 57.6 FPS at 1920 × 1080 with 12 drops. Setup waited for a running Sugar instance to close and completed a silent same-version reinstall. An earlier build lost a wrong-password notification over the bridge. The rebuilt server allows time to deliver it before closing, and the password retry passed.

## Limits of this testing

The clients ran on the same virtual machine per test with simulated microphones. These runs do not establish sustained 60 FPS, GPU encoding under game load, or connectivity between separate home networks. No live VPS deployment, interactive Nobara or Debian package elevation, or unattended cross-version desktop upgrade was tested. The builds are unsigned, and these checks are functional tests, not an independent security audit.

---

# Sugar 0.7.0 social update

## Release checks

- Two Electron clients tested custom profile photos and banners, status, friend request and acceptance, direct delivery and unread indicators, public history exclusion, custom text and voice channels, voice mute state across channels, server icon and background, replies, edits, reactions, pins, library search, uploaded emoji, stickers and GIFs. The tests also checked drag-and-drop, peer selection, save confirmation, file bytes, image decoding, read-only restrictions and rejoin with saved identity. The save dialog was simulated.
- The [Linux package test](https://github.com/Lucydev95/Sugar/actions/runs/50661877377) ran those checks with an internet invite. A separate forced fallback test verified the selected path, received audio packets in both directions and decoded screen sharing at 1920 × 1080. The virtual Linux viewer measured 45.0 FPS with 151 drops in a short moving-screen sample.
- The local extracted DEB also transferred a multi-chunk WebM generated by a virtual canvas and decoded it in the recipient's video preview. File writer tests verified cancellation, incomplete or oversized writes and a SHA-256 match for a synthetic 65 MiB plus 15 byte stream. The large stream exercised disk writing independently of WebRTC.
- A separate Rust server integration test checked rejection of unauthorized message editing, pinning and self-promotion. A moderator created a channel and pinned an owner's post. After appending 501 synthetic newer posts and restarting the server, the moderator still had the role, the edited pin and the channel. The moderator could unpin the older post.
- Also passed invite validation, pinned TLS and host identity, receipt recovery, legacy chat restart, update integrity and version selection, adaptive rate checks and simulated Windows source/audio opt-in.

- [Windows installer test](https://github.com/Lucydev95/Sugar/actions/runs/50662026045) passed per-user setup, URL protocol registration, internet room entry and shutdown, helper and encoder checks, all two-client social checks, fallback two-way audio and 1920 × 1080 screen decoding, window responsiveness and exit. The virtual viewer measured 27.4 FPS with 68 drops in the timed sample.
- Linux cold and warm invite handling, dismissing a new invite while hosting, appearance, minimum-width layout, gaming mode, voice indicators and muting passed on the packaged app. Windows payload and helper comparisons, RPM digests and extracted DEB/RPM file comparisons passed.

## Limits

These tests used two clients per machine, virtual displays, simulated microphones and automated actions. They do not cover independent residential networks, physical GPUs, native Nobara or Wayland, long-running large groups or manual testing of every accessibility and operating-system dialog. The 1080p60 setting is a target. The measured rates vary across virtual desktops. The installers are unsigned.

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
