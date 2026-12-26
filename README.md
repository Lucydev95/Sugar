# -Sugar- 1.2.0

A self-hosted desktop chat app for small groups. The server is written in Rust using Tokio and rustls. The desktop interface runs in Electron 45.8.2 with JavaScript and Chromium WebRTC. No subscription, account, central room directory or paid feature gates.

[Download Sugar 1.2.0](https://github.com/Lucydev95/Sugar/releases/tag/v1.2.0) · [What changed](CHANGELOG.md) · [Test results](TESTS.md)

Sugar is free. If you like it, you can [support it on Ko-fi](https://ko-fi.com/sugarchat). Donations are optional and unlock nothing.

## Sugar Party Mode

Click **Start party** in the sidebar to open a temporary space for a gaming session. Everyone on the server sees it and can join with one click. Hosts and guests both need a version with Party Mode.

- **Voice and chat** are separate from the server's rooms. The start dialog and the **Join with my mic** switch decide whether joining turns on your microphone.
- **Ready check** gives everyone 60 seconds to answer.
- **Game vote** lets each member vote for every game they would play. The leader picks the winner, and ties are broken at random.
- **Party sounds** play on each member's own device, outside the voice mix, with a volume control for yourself. Members can add up to 12 sounds of 500 KB and 30 seconds each.
- **Streams** shows a small picture of what party members are sharing, with one click to watch.
- **Highlights** collects the clips members post during the party. Add clips you posted earlier, or play the whole reel in order. Clips are also posted to the server, and they need the poster to stay connected until you have opened them.

A party closes when the last member leaves. If the last member loses their connection, it waits 60 seconds for them to return. The leader, the server owner and moderators can end it for everyone. Readers can join, talk, vote and play sounds, but cannot start parties, chat, or add games and sounds. A server can run 8 parties at once.

The host keeps party chat, votes, sounds and the highlight list in memory only. Clips go directly between members. They are never written to its disk.

## Voice messages, polls and events · new in 1.0

The host needs this version. Older apps show voice messages and polls as plain text.

- **Voice messages**: click the microphone beside the message box, talk, click **Stop**, listen, then **Send**. Esc discards. They use your chosen microphone and voice settings, last up to 5 minutes, and never change your call or its mute button. If you are unmuted in a call, people there still hear you. Playback has seeking and 1×, 1.5× and 2× speed.
- The host keeps the sound in a `.voice` file beside the chat history, encrypted if the room is, so people who were away can listen later. It holds about 200 MB per server. After that the oldest recordings are erased and show as no longer available. Deleting a post erases its sound from that file, but not from backups made earlier.
- **Polls**: click **+** beside the message box. Two to ten answers, one or several choices, an optional time limit, and votes that can be changed or withdrawn. The author and moderators can close a poll early. Anonymous polls show nobody who voted, but the hosting computer stores the votes, so whoever controls that computer could look. Readers cannot vote. A server keeps up to 300 polls and drops the oldest finished ones. Each member can have 30 open at once.
- **Events**: open **Events** in the sidebar to plan one, once or repeating daily or weekly. Everyone sees it in their own time zone, and repeats keep the creator's local time when clocks change. Readers can answer too. People who answered Going or Maybe get a reminder 10 minutes before and at the start, while Sugar is open and connected, with a button to join the voice channel. For repeats, Going and Maybe carry over to the next date and Can't is cleared.
- Creators change their own events, moderators any event. Voice channels that someone cannot join are left out of what they see.

Backups include all of this. Backups made by this version need this version to restore, and older ones still work. Tests: `posts-test.js` and `posts-ui-test.js`.

## Search, bookmarks and notifications · new in 1.0

- **Search the full history** with **Inbox** or **Ctrl+K**. Use words in any order or "a phrase", and narrow by channel, person, dates or links. The host reads its history, so it must run this version. With an older host, Sugar searches the newest 500 messages and says so. Open an older result to read the messages around it. Hidden channels, deleted messages and replaced text are never shown. One limit: a message that was edited **before** the host updated, and is older than the newest 500, still shows its original text, because older hosts forgot the edit.
- **Private messages** in the Inbox menu searches your private chats on this device only.
- **Bookmarks**: point at a message and choose the bookmark icon. Find, annotate and open your bookmarks next to the pins or from the Inbox. They are readable copies on this device, up to 500 per server, and known deletions remove them.
- **Mentions**: type @ to pick a person. **@everyone** and **@here** work only for the owner and moderators. @here skips people who are away.
- **Notifications**: by default Sugar alerts you to mentions and private messages, and plays only a sound for other messages. Use the bell, **Settings → Notifications**, or right-click a channel and choose **Notification settings**, to choose all messages, only mentions or nothing, or to mute it for 1 hour, 8 hours or until you turn it back on. While you use Sugar, alerts appear inside it. In the background or the tray they are desktop notifications, and a click opens the message. Bursts are grouped. Muted channels and Do Not Disturb silence the sounds too. Turn off **Show message text in notifications** to keep the text off your screen.

## Status and activity · new in 1.0

Click your name at the bottom of the sidebar to choose a status. Sugar remembers it for each server. The host needs this version too. With an older host everyone stays online.

- **Online** turns to **Idle** after 10 minutes without input anywhere on your computer, or when you lock it. It stays online during calls and while you share.
- **Do Not Disturb** stops alerts and can end by itself after 30 minutes, 1 hour or 8 hours. Event reminders and stream invitations then show only inside Sugar.
- **Invisible** makes you look as if you had left, from the first moment you connect. The host keeps you out of the member list and closes your direct connections, so voice, sharing, parties, private messages, files and friend requests need you to be visible. Sugar asks before anything makes you visible again. The owner and moderators still see you in **Server settings**, and your name stays on what you post, edit or react to.
- **Show the game I'm playing** shares only the name of a game Sugar recognizes and how long it has been open. Other window titles never leave your computer, and you can hide single games. It does not work on Wayland.
- **Show the song I'm listening to** reads the artist and title from the Spotify app on your computer, without an account. Click a member to open their song in your own Spotify.

Both activity switches are off until you turn them on. The host keeps status and activity in memory only.

Tests: `presence-test.js` and `presence-ui-test.js`. The desktop test also needs `dbus-daemon`, `busctl` and Python with the dbus and gi modules. Reading Spotify on Windows has not been tested.

## Animated emojis and stream invitations · new in 1.0

- **One picker** holds recent emojis, this server's emojis, the Unicode set, stickers and GIFs, with search, arrow keys and skin tones. In a message, type `:` and two letters for suggestions. Messages with one to six emojis show them larger.
- **Manage** in the picker adds animated GIF, WebP and APNG files or still pictures. Sugar scales them down on your computer, drops frames when needed, and shows the result and its size first. Members can rename and delete their own, moderators all of them. Deleting frees the 6 MB of shared storage. Older messages then show the `:name:` as text.
- **Reactions** take any Unicode emoji or server emoji, up to 20 different ones per message. Point at one to see who reacted.
- Emojis stand still in gaming mode, with reduced motion and while the window is hidden. Point at one to play it.
- **Invite to watch** is in the source picker, the panel of your running stream and member profiles. **Ask to share their screen** is in member profiles. The other person gets a card, and nothing is shared until they choose a source. Invitations go directly between the two members, end after two minutes or with the stream, and can be muted per person until you quit.

Hosts need this version for new reactions and for renaming and deleting. Members on older versions see new pictures, but no invitations. Tests: `emoji-test.js` and `emoji-ui-test.js`. `social-all-ui-test.js` covers how all of these features work together.

## A new look · new in 1.0

- **Panels:** drag the line beside a panel to resize it, or the dots at its top to move it to the other side. Buttons above the chat hide and show panels, and streams can sit above or beside the chat.
- **Windows of their own:** open the chat or any stream in a separate window, for example on a second screen. Closing it brings it back. Reactions, polls, voice messages, bookmarks, emojis and the @ and : suggestions work there too. To record a voice message or start a poll, use the main window.
- **Themes and OLED black:** make, save and share themes under **Settings → Appearance**. See [Appearance](#appearance-in-061).
- **Notification sounds:** pick a sound for messages, mentions, direct messages, voice, parties, invitations and events under **Settings → Notifications**, or add your own file of up to 5 seconds.
- **Accessibility:** reduced motion, high contrast, larger text, less transparency, clear focus outlines and state marks that do not rely on color.

## Go Live and streaming · new in 1.0

- **Go Live** appears in the sidebar. When Sugar recognizes an open game it names it, and one click starts the stream with your saved quality. With no game found, or on Wayland, it opens the source picker. The game's own sound is included where Sugar can match it, never other apps. Turn that off under **Settings → Screen sharing**.
- **Previews** show members a small picture of a stream, about every 10 seconds, before they join. The person streaming can turn this off under **Screen sharing**.
- Watched streams and cameras sit in a grid. Enlarge one, or set its volume on the tile without changing voice volume.
- **Performance mode** caps new shares at 1080p, 30 fps and 15 Mbps, reduces Sugar's own effects while sharing, and lowers the frame rate to 24 or 20 fps when the GPU is saturated. GPU load is only available for NVIDIA cards and some Linux drivers.
- **HDR correction** adjusts washed-out captures. Sugar receives 8-bit frames, so this corrects contrast and color and is not true HDR tone mapping.
- **Controllers** with a standard layout can navigate Sugar while its window is focused. Press Select for the button map. Options are under **Appearance**.

Tests: `golive-logic-test.js`, `golive-test.js`, `previews-test.js`, `performance-test.js` and `controller-test.js`. The desktop tests need an isolated X11 display and Playwright. Windows capture, real GPUs, HDR displays and physical controllers have not been tested.

## Voice quality · new in 1.0

Open **Settings → Voice & audio**. All voice processing runs on your computer.

- **AI noise removal** uses RNNoise to strip fans, hum and background noise. It is on by default, adds about 30 ms of delay and uses some CPU while your mic is on. It rests while you are muted. Turn it off to use the browser's lighter **Noise suppression** instead. If you had switched noise suppression off before, it stays off.
- **Remove keyboard and mouse clicks** mutes leftover key and mouse sounds between words. **Automatic mic volume** evens out quiet and loud speech.
- **Test mic** plays your mic back the way friends hear it, including cleanup and effects. Nothing goes to the room, and your call mic is silent during the test. Wear headphones to avoid feedback, or switch **Hear yourself** off.
- **Switch when a headset connects** moves your call to a newly connected headset and goes back when it disconnects. If your mic disappears during a call, Sugar moves to another one instead of leaving voice.
- **Voice changer**: Deep, High, Chipmunk, Giant, Robot, Radio, Cave or Alien. Most add about 25 ms of delay.
- **Equalizer**: right-click a member to adjust Bass, Mids and Treble for their voice, or pick a preset. Sugar remembers it for that person on this device. Only you hear the change.
- **Spatial voice** spreads people from left to right. Best with headphones.
- **Music channels**: turn on **Music quality (stereo)** when creating a voice channel, or later in Server settings. Mics are sent in stereo at up to 256 kbps per listener, without echo cancellation, noise removal, gate or effects. If loud passages cut out, lower your mic gain or raise the loud voice cutoff. The host and everyone in the channel need an updated Sugar for stereo.

## Reliability and performance · new in 1.0

### If something crashes

Sugar brings its window back and returns you to your room with unsent channel messages in place. Your microphone, camera and screen share stay off until you turn them on. If you host, your friends stay connected while your window restarts. If the room server itself stops, Sugar restarts it and friends reconnect. Internet invites nobody has used yet stop working then, so copy a new one. After repeated crashes Sugar stops retrying and tells you.

If the whole app or computer goes down, Sugar offers to reopen the room next time. An invite is saved only when your system can encrypt it. Otherwise Sugar shows the room name and you paste the invite again. Leaving the room removes it.

The last 20 crashes are listed in `crash-log.json` in Sugar's data folder, without room names, invites or messages. Nothing is sent anywhere.

### Start with your computer

Turn on **Settings → Startup & data → Start Sugar when I sign in**. It is off by default. **Start in the tray** keeps the window hidden. Without a tray, Sugar starts minimized. Open Sugar again to show it.

### Connection help

- **Bars beside each name** show how good your connection to that person is. Point at them for the delay. A small ring means the connection goes through the host.
- **Check my connection** finds out what works and what to do about the rest. Find it in **Settings → Network & updates** or in **Stats**. It contacts github.com, two STUN servers (Google and Cloudflare), the Iroh relays and your TURN relay if you set one, and only when you press the button.
- **Diagnostic report** shows technical details you can read, save or copy. Names, addresses, invites and messages are left out, and Sugar never sends it anywhere.

## GIF search

The **GIF search** tab in the picker finds GIFs on [KLIPY](https://klipy.com). Click one to send it, or Shift+click to send several. It appears only in builds with a KLIPY key.

- KLIPY is an outside company. It gets the words you search for and your IP address, so Sugar asks before the first search. Until you agree, GIFs that others send show a **Show** button instead of loading.
- Turn it on or off under **Settings → Network & updates**.
- Sugar asks for KLIPY's strictest content level, sends no name or identifier, and refuses its cookies.
- A GIF is sent as its address on KLIPY, because KLIPY does not allow copies. Older versions show a link, and a GIF that KLIPY removes disappears from the chat.

**To turn it on in a build:** put a key from [partner.klipy.com](https://partner.klipy.com) into `app/klipy.js`, and add the text in `store/privacy-klipy.md` to the privacy page. The key can be read by everyone who has the app or this source, so use one that is only for Sugar. Tests: `klipy-test.js` and `gif-search-ui-test.js`.

## Rules, reports and privacy

Sugar speaks English, Hungarian and Polish. It follows your computer, or your choice under **Settings → Appearance → Language**.

**Settings → Rules and privacy** shows the [rules](docs/rules.html) and opens the [privacy policy](docs/privacy.html). Choose the flag on a message, or **Report** in someone's profile, to tell the owner of the server in a private message. You choose whether the message is included. The makers of Sugar have no access to servers, so an email to them is only the second choice.

## Microsoft Store version

The Store version is called SugarChat. It is the same app with these differences:

- The Store installs and updates it, so Sugar's own updater is off.
- It has its own data folder. Servers and chats from the normal version do not appear in it. Move a server with **Privacy & backups**.
- Removing it also removes its data folder. Back up your servers first.
- It needs Windows 10 version 2004 or later.

The package is built from `store/`: draw the logos with `node store/logos.js`, then run `store/build.ps1` on an unpacked Windows build. `store/screenshots.js` takes the pictures for the listing. Tests: `store-test.js` and `rules-ui-test.js`.

## Window and tray controls in 0.9.1

Drag the welcome artwork or an empty part of the room header to move Sugar. The top-right buttons minimize to tray, maximize or restore, and close to tray. X and minimize keep your room, microphone, camera and screen share running. Stop sharing or mute first if you want privacy.

- Open the Sugar tray icon or select **Show Sugar**. On Windows, check the hidden icons near the clock. On Linux, tray visibility depends on the desktop and its extensions. You can also launch Sugar again to restore the existing window. If the window is off screen on Windows, open **Restore Sugar** from the Start menu.
- To shut down or install a pending update, choose **Quit Sugar** from the tray, right-click X and choose **Quit Sugar**, or press **Ctrl+Q** while Sugar is focused. Quitting disconnects calls and stops local hosting.

## Server inbox in 0.9.0

Open **Inbox** in the sidebar or press **Ctrl+K**. Choose **Unread**, **Mentions** or **Pinned**, then click a result to jump to the message. See above for searching.

- **Mentions** use display names. Right-click a member and choose **Mention in #channel** or type @ followed by their name. People sharing a display name can see the same mention.
- **Unread** tracks new posts in other text channels during this connection. An @ badge indicates a mention. Opening a channel takes you to the first unread post and marks the channel read. Choosing an inbox result jumps directly to that post. **Mark all read** clears all channel counts.
- **Drafts** keep unsent text while switching channels. Reply targets clear when switching. Disconnecting or reconnecting clears drafts and unread state. After a crash, Sugar restores your drafts. No drafts are written to chat history.

## Voice changes in 0.8.2

- Click a voice room's name to join or switch. **Leave voice** appears while connected.
- Right-click a member and adjust **Loud voice cutoff** to silence sudden loud peaks from that person on your device. Each connection starts at 75%. This works even if the other person has an older client. The cutoff applies to their voice channel audio, including soundboard clips. Stream audio remains separate.
- **Settings → Voice & audio → Loud mic cutoff** controls your own microphone after mic gain. Save to keep the value on this device. The mic stays open for level detection while transmission of your voice is silenced. Your own soundboard remains separate.
- Lower the percentage for a stricter cutoff. Set it to 0 to disable. At or above the threshold, Sugar drops the audio block. After 250 ms below the threshold it fades back in over 10 ms. Manual mute, deafen and push-to-talk still apply.
- The percentage measures digital peaks. Actual listening volume depends on your operating system, output device and headphones. Keep your playback volume comfortable.
- Linux updates follow the installed package format. If an older Nobara installation offers a DEB, quit Sugar and manually install the 0.8.2 RPM once.

## What's new in 0.8.1

![Evil theme showing voice rooms and muted microphone](docs/evil-theme.png)

- Click a voice room to join or switch. Each room shows its occupants. The **+** beside each channel group lets owners and moderators create channels.
- Right-click a text channel to mark it as read, mute it or open its notification settings. Right-click a voice room to join or leave it. Owners and moderators can also rename and delete both there.
- Right-click someone in the member list or a voice room to change their voice and stream volume, mute them locally, manage friendship or send a private message. Owners can also change roles. Individual audio changes last for this connection.
- Owners can hover over a channel post, click **×** and confirm deletion. Update the host and all clients. Deleted messages disappear from the live feed, pins, search and reloaded chat. Original entries remain in the host's append-only log and may remain in backups and older clients.
- Voice joins, mute and deafen have local sound cues. Muting turns the mic button red. The default noise gate is 20%. Existing saved preferences stay unchanged.
- Choose **Settings → Appearance → Evil** for a dark palette with red trim and a red-eyed cube. Switches animate unless reduced motion or gaming mode is enabled.
- A small red dot at the top right indicates screen sharing. Windows uses the alternative WebRTC capture path to avoid the Windows Graphics Capture outline. OS privacy indicators may still appear. If a game window is black, try sharing the monitor.
- Windows setup now offers a desktop shortcut and launch on completion. Silent updates preserve a removed shortcut. These preview binaries remain unsigned. Windows may show an unknown publisher or reputation warning.

## What's new in 0.8.0

Upgrade both peers and the host. Existing servers continue to open. For a password or history encryption, create a new server and select **Privacy & backups** before hosting. Neither option is enabled merely by upgrading or restoring a plaintext room.

### Privacy and access

1. Choose a guest password of at least eight characters if desired. Share it separately from the invite. The server verifies it over pinned TLS using a salted PBKDF2-HMAC-SHA256 verifier.
2. To protect room history on disk, choose a separate history passphrase of at least ten characters. Use a long, unique passphrase and keep a copy in a password manager. It is required whenever you reopen an encrypted room. There is no recovery service.
3. Under **Invite friends**, set a lifetime of 15 minutes, an hour, a day, a week or no expiry, a maximum number of uses, and an optional name. The options apply to internet and direct links. The host checks them when someone joins. Stopping the host expires every internet link. People who already joined stay members after a link expires, runs out or is revoked, unless they are kicked or banned. See and revoke links in **Server settings → Invites**.
4. For private messages, open a member's profile and choose **Private messages**. Compare the displayed security code over a separate trusted channel before sending sensitive information. The code must match on both devices. A changed key blocks sending until you compare the new code, approve it and rejoin.

Private messages use non-exportable per-server P-256 device keys in IndexedDB. Sugar remembers peer keys on first contact. The two clients derive directional AES-256-GCM keys with ECDH and HKDF-SHA-256 and per-connection random values. Numbered messages travel over the WebRTC data channel without plaintext fallback. This implementation has not received an independent security audit. It does not provide forward secrecy at the application layer or verify the person behind a new identity. A dishonest host can misrepresent new members. Verify codes independently. Local DM history, contacts and profile data remain readable in the device profile.

Optional room encryption uses a separately salted PBKDF2-HMAC-SHA256 key with 600,000 iterations and AES-256-GCM for room posts and shared metadata, including edits and pins. The running host sees public messages. The server name, port, password verifier, certificate, invite secret and TLS private key remain in local configuration. Protect your device, profile and backups. No email, phone number, ads or telemetry are required. Update checks, STUN and public relays involve external network requests.

### Keep the server running without your PC

By default the server stops when its host leaves. With **Server settings → Handover** the owner can ask up to three people who are online to be stand-ins. Everyone needs a version with this feature.

- Each person is asked first. After that their PC keeps a copy of the server and updates it while they are connected.
- If you choose **Hand over and leave**, or quit Sugar, a stand-in continues at once. If your PC or network fails, the first stand-in in the list takes over after about 15 seconds and the next ones wait longer. Everyone reconnects by themselves. Calls resume with the same mute setting. Screen shares and parties end.
- A stand-in hosts, but does not become the owner. Roles, bans, invites and channel rules stay the same.
- When you come back, choose your server under **Host again**. If someone is standing in, you join them, and **Take hosting back** moves the server to your PC. Your previous files stay in `rooms/.before-<server id>` until the next time.
- **Stop the server for everyone** ends it without a takeover. A stand-in can still open it from their start screen.
- After a network failure two computers can host for a short time. Sugar notices, one of them steps back, and messages from both sides are kept. Roles, reactions, polls and other changes made on the losing side in that time are lost. After a sudden failure, the last second or so of messages can be missing.
- Internet links made while a stand-in is set keep working when the server moves. Direct links lead to one PC only.

**Choose only people you trust completely.** A stand-in's PC holds the server's private key and all messages, including channels their role cannot read, without a password. Whoever has that key can pose as the server. Removing someone deletes their copy the next time they connect and gives the server new internet addresses, but a modified app could keep the copy. Addresses of stand-ins in home and VPN networks are shown to members so they can find each other. Servers with encrypted history and headless servers cannot be handed over.

### Backups and moving hosts

While hosting, **Server settings → Backups** makes encrypted copies on a schedule or on demand, keeps the number you choose and removes older ones from that folder. Automatic backups run while Sugar is open. The password is kept in the system keyring. Without one, enter it again each time Sugar starts.

You can also stop hosting, then choose **Privacy & backups → Back up** for a saved server. Use a separate backup password. Backups made by this version cannot be restored by 0.9.1 or older. Older backups can still be restored here. Transfer the encrypted .sugarbackup file privately to the new host. On the destination choose **Restore a backup** and unlock the restored server under **Host again**. Never share a backup with a guest. An unlocked backup grants control of the room. Never run two copies simultaneously. Restoring preserves the certificate, chat, roles and artwork, rotates the direct invitation secret, and refuses to replace an existing server. Prior history and guest passwords remain in effect. Device identities and private conversations are excluded.

[Standalone Linux server, Docker, VPS and migration guide](HOSTING.md)

### Automatic desktop updates

Sugar uses the latest stable GitHub Release from [Lucydev95/Sugar](https://github.com/Lucydev95/Sugar/releases/latest). Pushing a commit by itself will not update clients. Install 0.8.0 manually once. In **Settings → Network & updates**, enable the three options for checks, downloads and automatic installation. New profiles start with all three on. Existing profiles with saved 0.7 download settings need to opt into installation.

Sugar checks at launch and every six hours. It chooses the correct Windows x64, Debian or Fedora/Nobara installer, checks its size and SHA-256 digest against GitHub metadata, stages it locally and verifies it again before installation.

- **Windows** installs when you quit Sugar. Reopen it after setup finishes. Click the pending update badge to postpone it until the next check.
- **Linux** installs while Sugar is open and then restarts it. Automatic installation waits until you leave the room and the window is visible. Approve the system prompt, which needs pkexec and DNF or APT. To update sooner, choose **Install and restart** in **Network & updates**. Choose **Download only** to install the package yourself.

A failed or cancelled installation leaves the current version available for a later retry.

**If an update fails.** Sugar tests a new version with an empty profile before it replaces the old one. If the test fails, you keep or get back the version you had. On Linux your system asks for approval again. If a new version fails to start twice, Sugar offers to go back. Your chats and settings stay on this computer. A version that failed is not installed automatically again, but you can still choose it under **Check for updates**. Sugar keeps the installer of your current version for this and removes older ones. If Windows setup is interrupted, the old version is restored at your next sign-in.

This protection covers updates started from a version that has it. Updating from 0.9.1 is only partly protected on Windows and not on Linux.

These installers are unsigned. The checks depend on GitHub and repository security. They do not independently authenticate an author or protect against a compromised publisher. Only install releases you trust.

## Social features in 0.7.0

[View the social update in a two-client test](previews/Social.png)

Update the host and all guests. Older clients do not understand channel separation or roles.

- **Friends and messages** — Click a member to send a friend request or start a private chat. Accept requests and revisit conversations under **Friends**. Both peers must be online in the same room to send. Private messages use the WebRTC data channel. They are saved locally on each device and stay out of the server chat log. There is no offline delivery. Compare security codes independently.
- **Profile** — Open **My profile** in the member sidebar to choose a photo, banner and short status for this server. Select another member to see their banner and identity prefix. Exit gaming mode to show the sidebar.
- **Messages** — Hover over a post to reply, react or edit your own message. Click a reaction again to remove yours. Owners and moderators can pin and unpin. Use the pin beside **Friends** to see saved posts in the current text channel. Pins remain available beyond the 500 loaded posts. Edits are overlays, so the host's original log still contains the original text.
- **GIFs and stickers** — The GIF button searches eight bundled animations and the server's uploaded library by name or type. This search stays on your computer. For GIFs from the internet, see [GIF search](#gif-search). Choose a short name and type before picking an upload. Use small GIFs up to 64,000 bytes for the shared picker. Still images are resized. Library items are represented as `:name:` in messages. Shared server metadata, including artwork, has a 6 MB storage budget.
- **Files** — Drop files into the room or use the paperclip. Choose a connected recipient. They must accept and select a save location. The transfer streams in 32 KiB chunks with no app-imposed total file size limit. Both parties must remain connected and interrupted transfers need restarting. The receiving app previews supported images and videos up to 64 MiB after saving. Only open files from people you trust.
- **Server settings** — Click the sliders next to the server name to add text or voice channels. The owner can also set an icon and background. Click a voice room to route microphone and soundboard audio. Text channels are public within the room. Camera and screen broadcasts remain available across the server.

### Roles and storage

### Managing a server

Owners and moderators open **Server settings** beside the server name.

- **Overview** shows who is connected, uptime, storage and traffic passing through the server. Direct calls, streams and files are not counted.
- **Channels** renames and deletes channels, sets who can read, post or join, and picks an AFK room. Moderators can delete the channels they can read and any voice room, if the host runs 1.1.0 or newer. Only the owner can change permissions and pick the AFK room. Deleted channels disappear from Sugar, but their posts remain in the append-only log.
- **Members**, **Bans** and **Invites** cover kicks, bans from an hour to permanent, and links. A ban covers one Sugar profile. Someone can make a new profile, so also reset the invite links to keep them out. Moderators can only remove members and readers.
- **Activity** lists the last 200 management actions.
- **Look** and **Backups** are for the owner and the hosting computer.

Channel read permissions are enforced by the host, and Sugar sends direct copies only to people who can read the channel. Everyone should update first, since 0.9.1 and older send direct copies of a post to all connected members.

New servers can start from a template. Save your own under **Server settings → Channels**.

Select a member as owner to assign a role. Members can post and upload artwork. Moderators can also create channels and manage pins. Readers can read, use voice and exchange private messages, but cannot post to the room, react, or add shared artwork. The normal client also disables sending files for readers. Assignments are per local identity and server. They are useful for trusted groups. A fresh device or deleted profile can join as a new member with the invite.

Sugar saves a random per-server identity in the app data directory. It sends this identifier over pinned TLS to the room host on join. The host can impersonate users, so only join hosts you trust. Contacts, direct chat and profile details are stored in the local browser profile without separate at-rest encryption. The host saves roles, custom channels, message changes, pins and artwork alongside history in a `.social` file. Keep these files private and include them in backups.

## Appearance in 0.6.1

Open **Settings → Appearance** to change how Sugar looks. A small preview and the app behind it follow every change. Save keeps it, closing without saving restores the previous look.

- **Theme:** five built-in themes, or your own accent, panel, background, message and text colors, corner roundness and text size. Sugar warns you when text would be hard to read. Save up to 24 themes, and swap them with friends as text or a small file.
- **OLED black:** pure black surfaces with any accent.
- **Glass:** the transparency slider changes panels, menus and dialogs.
- **Server wallpaper:** the owner's background can fill the whole room or only the message area. Dim, blur or hide it, or pick your own for each server. Your picture stays on this device.
- **Accessibility:** reduced motion, high contrast, larger text, reduced transparency, focus outlines, and marks that do not rely on color.

**Gaming → Enter gaming mode** expands the stream area, hides the member sidebar and reduces effects. Use the same menu to exit.

[Chat preview](previews/Chat.png) · [Appearance settings](previews/Appearance.png)

## Gaming in 0.6

Run 0.6 on the host and all clients. Use **Gaming** in the channel header for the camera, overlay and recording controls. See the [roadmap](ROADMAP.md) for future milestones.

- **Show speaker overlay** opens a click-through panel on the primary display. Voice activity uses microphone and incoming audio levels. Borderless or windowed games work best. Exclusive fullscreen and Wayland may hide the panel.
- **Voice & audio** offers an optional F6–F10 global hold key for push-to-talk on Windows and X11. The helper checks the selected key only while voice is joined. Leave it off if the game uses that key. The regular letter and mouse controls remain available. Enable noise suppression and raise the noise gate gradually to close the mic during quiet background noise. Member volume is per session.
- **Soundboard** imports clips into the local profile and lets you remove them. Optional global Ctrl+Alt+1–6 plays built-in effects. Ctrl+Alt+7–9 plays the first three imported clips in the displayed order. Check that order after a restart. Muting the mic leaves these sounds enabled.
- **Games & windows** prioritizes recognizable game titles in the picker. Detection uses a title list and runs only when picking a source. Confirm the thumbnail before sharing. On Windows 11 choose **Selected window process only** to capture the process and its children, which can include several windows. On Linux, play sound before opening the picker and choose an **App** entry for an active PulseAudio stream. This needs pactl and parec with compatible monitor support. Applications may use several streams. If the selected stream changes, share again. No automatic system-audio fallback.
- **Start camera** shares the selected webcam with all server members, including later arrivals. Stop it from Gaming. Each user can send one camera plus one screen, and watch multiple members at once. Click **PiP** on a playing tile to float it above other apps. Each viewer adds upload traffic.
- **Request recording** or **Request instant replay** after starting a share. Only your shared video and selected stream audio are captured. Whole-system audio can include calls. Every other member has to agree within 45 seconds. Decline, withdrawal, leaving, a membership change or stopping the share discards unsaved capture. Save before stopping the share. Files already saved remain on disk. This cannot prevent independent capture outside Sugar.
- **Stop & save** writes WebM to the system Videos folder under Sugar. Recording saves automatically at 512 MiB to bound memory. Capture adds CPU and memory load.
- **Instant replay** keeps the last 30, 60, 90 or 120 seconds in memory with one extra video encoder. Choose the length under **Gaming** before requesting it. The request tells everyone the length and that clips may be posted to this server. **Save clip** opens a preview while replay keeps running. Post the clip, save it to Videos/Sugar or discard it. Clips start at a keyframe and can run about two seconds longer than chosen. An optional Ctrl+Alt+C shortcut saves straight to disk from inside a game on Windows and X11.
- **Clips** posted to the server appear above the message box and under **Gaming**. A clip is only downloaded from its poster when someone presses Play or Save. It disappears when the poster leaves, unless you already loaded it. The poster can remove it from the list for everyone. Copies already saved to disk remain. If someone agreed with an older version, the clip can only be saved. Read-only members cannot post.

## Connectivity and performance

- Click **Stats** in a room to inspect connection type, round-trip time, incoming RTP loss, peer bandwidth, encoder, viewer playback and dropped frames. The connection grade is an estimate based on latency and loss. Round-trip time excludes capture and rendering. RTP loss excludes data channel traffic. GPU and encoder use appear where NVIDIA SMI or Linux DRM can report them.
- Choose **Settings → Screen sharing** to set a 120 fps target. Full HD at 60 fps remains the default. The direct WebCodecs path can lower its bitrate when the send queue grows, then recover up to the configured target. Other paths use WebRTC congestion control or the selected FFmpeg driver settings. Windows requests Chromium’s native Windows Graphics Capture paths. The operating system and Chromium decide which capture backend runs. NVENC accepts I420 frames directly when available.
- **Network & updates** controls automatic GitHub checks, downloads and installation. See Automatic desktop updates above.
- A disconnected guest retries a previously joined server up to six times. Close the retry dialog to cancel. Voice and screen sharing remain off after reconnecting.

## Install

- **Windows 10 or 11 x64** — Run `Sugar-1.2.0-Setup-x64.exe`. This unsigned installer adds a Start menu entry and an optional desktop shortcut for the current user. Windows may show a reputation warning. Remove -Sugar- through Installed apps. The uninstaller asks if you want to keep your chats, servers and settings.
- **Nobara or Fedora x86-64** — Save `sugar-chat-1.2.0-1.x86_64.rpm` and open a terminal in the folder containing it. Run `sudo dnf install ./sugar-chat-1.2.0-1.x86_64.rpm` and launch `sugar-chat` as your normal user. This build is unsigned. On Wayland, allow capture in the desktop sharing dialog. Remove the app with `sudo dnf remove sugar-chat`.
- **Debian or Ubuntu x86-64** — On a recent Ubuntu or Debian desktop run `sudo apt install ./Sugar-1.2.0-amd64.deb` in the download folder. Launch -Sugar- from the desktop menu or run `sugar-chat`. On Wayland, enable PipeWire and your desktop's screen sharing portal. Remove the app with `sudo apt remove sugar-chat`.

### Uninstall

Removing Sugar keeps your chats, private messages, servers and settings unless you choose otherwise. Install Sugar again and they are back.

- **Windows:** the uninstaller asks if you want to keep them. Deleting takes a second confirmation. A silent removal (`/S`) keeps everything.
- **Microsoft Store:** Windows removes Store apps without letting them ask, so SugarChat keeps its data in `%USERPROFILE%\.sugarchat`. Version 1.1.0 kept it in the package, where Windows deletes it. The first start of a newer version moves it.
- **Linux:** right-click Sugar in the app menu and choose **Uninstall Sugar**, or use the button in Settings. Both ask. Removing the package with `dnf`, `apt` or a software center keeps everything.

To leave nothing behind, choose **Settings → Startup & data → Delete everything** before you remove Sugar. It closes Sugar and deletes its data folder, including servers you host. Files, clips and backups you saved elsewhere stay.

If you used Rally 0.1.0, close it before starting -Sugar-. The new build reuses an existing Rally profile containing a rooms directory and accepts old rally:// invites. Internet invites use HTTPS, direct invites use sugar://. Update both sides for the new screen sharing protocol. The old app can remain installed separately.

## Start a conversation

1. Enter a display name, choose **Host a server**, name it and click **Create & host**.
2. Select **Invite friends → Copy internet invite** and send the full link privately. Keep Sugar running and the room open. No port forwarding or VPN is required for this option.
3. Friends install 0.8.2 or newer, follow the link, allow the browser to open Sugar, enter a name and confirm **Join server**. If the browser blocks it, paste the complete link into **Join a server**. The internet link expires when hosting stops. Copy a new one after restarting. People who were members before don't need it: they click the server under **Your servers** on their start screen. The optional direct address invite needs a reachable TCP port and remains valid after restart.
4. Choose **general**, **gaming** or **off-topic**. Enter sends, Shift+Enter adds a line, and the smile button opens the emoji picker. Search filters loaded messages in the current channel.
5. Click a voice room name and grant microphone access. Other members must join the same voice channel to hear you. **Soundboard** plays six built-in effects or custom audio files stored locally. Mic mute leaves soundboard playback enabled.
6. **Share screen** lets you select a screen or window. All connected members can click **Watch** to view it, including new arrivals. Click the video to expand it and Esc to exit full screen. Click × to stop watching. Click **Stop sharing** to finish. Stream audio starts off. Both participants should use version 0.8.0 for hardware video and separate stream audio.
7. Keep the host app open. Leaving stops the server. Select its name under **Host again** to restore it.

## Devices and controls

Click the gear on the welcome screen or beside your name in a room. Select **Save settings** to apply your changes. The app remembers your preferences on this computer. The close button discards edits. To revert, select **Reset defaults**, then save.

- **Voice & audio** lets you select a microphone and playback device, test the input meter locally and play two notes on the selected output. The list updates when devices change. Click Refresh if necessary. Select System default if a saved device is unavailable.
- Set microphone gain, echo cancellation, noise suppression and automatic gain. Start at 100% gain. Reduce gain if you hear distortion. Adjust incoming voice, incoming stream audio and your own soundboard clips separately. The soundboard slider also changes the level sent to others. Member volume applies to the current session.
- Choose open mic or push to talk. Hold V, T, B or X as configured, or hold the talk button. Letter-key push to talk requires focus on -Sugar- outside a text field. For games, turn on global mute to toggle your voice mic with Ctrl+Shift+M while another app has focus. Shortcut availability depends on the desktop and other apps. Join muted silences your mic initially.
- **Deafen** silences incoming voice and stream audio and closes your voice mic. Muting or deafening does not stop separately shared stream audio or outbound soundboard clips. Stop sharing to end stream audio.

## Share a game, window or display

1. Open a game in a window or borderless mode. Click **Share screen** and choose **Games & windows** or **Monitors**. Search by title, refresh after opening an app, select its thumbnail and confirm. On Wayland, a system portal may choose the source first. A full monitor includes notifications. Exclusive full-screen, protected or minimized windows may be unavailable.
2. Choose 720p, 1080p, 1440p or 2160p, then choose 15, 30, 60 or 120 fps. The per-viewer bitrate ceiling can be 4, 8, 15, 30 or 50 Mbps. Gaming uses a motion hint while retaining the source dimensions when WebRTC adapts. Favor motion permits a lower resolution during congestion. Favor resolution permits a lower frame rate. A source below the requested resolution or frame rate cannot supply the missing detail or motion.
3. **Stream audio** defaults to Off every time. Select a dedicated audio input such as a virtual device carrying the game mix. On Windows, All computer audio includes calls, alerts and other apps even when only one window is visible. This may cause feedback. Linux can also capture a single playing application stream. Choose carefully because this track is independent of voice mute.
4. Save preferred quality and viewer statistics visibility in **Settings → Screen sharing**. Overrides in the source picker affect one share. Stop and start a new share to change its source or quality.

## Network and privacy

Live messages travel over reliable encrypted WebRTC data channels when available. The host also receives each message over certificate-pinned TLS for storage and fallback delivery. A recipient can request a missing message using its receipt. Hover over a member to check direct connectivity. WebRTC uses ICE with Google STUN to discover paths, retries failed ICE connections and supports an optional TURN relay. Open **Settings → Network & updates** on each client, enter the URL of your own authenticated coturn server (for example `turns:relay.example.org:5349`), username and password, save, then rejoin. Credentials stay in memory until you quit. Enable relay-only mode on both clients to test TURN. A TURN server can see traffic metadata. Relay-only mode requires TURN and disables the automatic room path.

The public GitHub Pages launcher uses the part after # to open Sugar. That part stays out of the HTTP request, but anyone with the full link can join. Keep it out of public chats and screenshots. Opening a page shares normal request metadata with GitHub. Sugar contacts public n0 Iroh relays for internet invites. They can see connection metadata and forward encrypted traffic when needed. The host still stores room history locally. Relay availability and capacity are outside the project's control.

For voice, webcam and screen sharing, WebRTC tries direct paths first. If still connecting after 2.5 seconds, Sugar adds a local IPv4 ICE candidate that forwards encrypted packets through the host's existing room connection. Live performance shows **Via host** for this path. It uses extra host bandwidth, can add delay, and may drop packets under congestion. Both peers and the host need this update. Direct media and the optional TURN settings remain available. No guaranteed frame rate or universal firewall compatibility.

**Hide my IP from other members** in **Settings → Network & updates** sends everything through the host instead: calls, camera, streams, clips, private messages and files. It is off at first and starts the next time you join. It needs no extra server, and members on older versions can't see your address either, but connecting to them takes a few seconds longer. Know its limits:

- The host still sees your address, because you connect to the host. Private messages, calls and files stay encrypted between you and the other member.
- It adds the delay of the way through the host and uses the host's upload. Your streams, and streams sent to you without the direct encoder, are limited to 8 Mbps.
- It can't hide you while your computer hosts, also as a stand-in, because members then connect to it. Until then a stand-in keeps its home network address private too.
- If you require your own TURN relay, that relay carries your traffic instead. With a member who hides through the host, Sugar uses the host for both of you.
- It can't take back an address that members saw before you turned it on.

Use this early build with people you trust. Room members may see each other's network addresses unless they hide them, see below. Anyone with the invite can join and read recent messages. Display names are self-selected. The host can read or change stored messages. There are no independent accounts, and a ban applies to one Sugar profile. Avoid posting invitations publicly.

For rooms without history encryption the host saves plain JSON Lines history and private configuration files under the Electron user data folder, usually `%APPDATA%\-Sugar-\rooms` or `~/.config/-Sugar-/rooms`. The app loads the latest 500 posts across channels on connection. The full log remains on disk. Keep the room folder private, including backups. See [Uninstall](#uninstall) for keeping or deleting it.

## Video performance

Choose a 1920 × 1080 display running at 60 Hz or faster. Smaller windows can give a lower resolution. Have a friend click **Watch** and move content on the shared display. Static desktops may only send changed frames. Look at the video caption or the sharing bar for the viewer’s rate, measured over roughly two seconds. Hover over the viewer’s stats on the sharing computer to see the negotiated codec, encoder information when available, and any reported quality limit.

### Encoder choice

Use **Auto** for the encoder and codec. For new profiles, the target is Full HD, 60 fps, Gaming and 30 Mbps per viewer. Upgrades keep previous settings. Set the same values manually after an upgrade. Restart the share after making changes. Both clients should run 0.8.0.

Auto first checks whether Chromium can encode frames directly with hardware preferred, avoiding a copy of every raw frame to a helper. Sugar ranks compatible codecs using the viewer’s reported decoding capabilities. It favors AV1 for efficient AV1 decoders and H.264 for broad compatibility. Hardware preference in WebCodecs cannot prove which physical GPU was used. If needed, Sugar can try a matching driver through FFmpeg, then direct software H.264 and standard WebRTC. This is capability-based selection. It does not benchmark every GPU on your computer.

To choose a driver explicitly, pick **NVIDIA NVENC**, **AMD AMF** or **Intel Quick Sync**. For an RTX 5080, try NVIDIA NVENC and Auto codec if you want to test the dedicated NVIDIA driver. The available list reflects probes that encoded a keyframe using a 1920 × 1080 test input. This check does not measure sustained FPS. A failed manual choice falls back to WebRTC. Select **WebRTC · compatibility** to use Chromium's normal video transport directly. Windows includes an FFmpeg helper built for all six driver/codec pairs. Linux uses /usr/bin/ffmpeg if installed. Supported Linux encoders depend on the FFmpeg build, GPU and driver. No extra software is needed for standard WebRTC.

### Check the viewer

The sharing bar lists the encoder and viewers’ playback reports. Compare the rate marked “encoded” with the frame rate next to the viewer’s name. The second number is reported from the viewer’s video element. A low rate with a still desktop is normal. Test a moving game or video and watch for a full minute. Check the Video Encode graph for the specific GPU in Windows Task Manager. For a sustained test use wired networking, a 60 Hz or faster display and enough upload capacity for every viewer.

Direct modes share one compressed video stream across compatible viewers over separate encrypted WebRTC data channels. Each viewer still needs its own upload bandwidth. A slow viewer, a decoder error or an unsupported client can fall back to a normal WebRTC video track. Audio continues on separate tracks. Direct mode uses the selected bitrate as an encoder target. Short bursts, packet overhead and retransmissions can exceed it. The separate video transport may drift from audio or experience stalls on lossy networks. Choose WebRTC compatibility if playback stutters. A 60 fps minimum cannot be guaranteed.

### Measured performance

See TESTS.md for measured receiver performance and platform coverage.

## Mac

This version is new, has no download on the release page yet, and needs people with a real Mac to try it. It runs on macOS 13 or later, on Apple chips (M1 and later) and Intel.

**Install:** open the `.dmg` file and drag SugarChat to Applications. Sugar has no paid Apple signature, so macOS stops it the first time. Try to open it once, then choose **Open Anyway** in **System Settings → Privacy & Security**. Updates that Sugar installs itself don't need this again.

- **Permissions:** macOS asks before Sugar uses the microphone, the camera, the screen or its sound. After allowing the screen, restart Sugar. Without an Apple signature, macOS can ask again after an update.
- **Streaming with sound** needs macOS 14.2 or later: the whole computer, or only the app of the shared window. The helper is `mac/app-audio.m`.
- **Closing** the window keeps Sugar in the menu bar. **⌘Q** quits it.
- **Updates** are installed when you quit. A script tests the new version first and keeps the old one if it does not start (`app/mac-install.js`). This needs SugarChat in Applications.
- **After a crash** Sugar does not remember the invite of the room you were in, because macOS would ask for your password after every update.

**Build:** with the Xcode command line tools, Rust and Node.js on a Mac:

```sh
chip=arm64 triple=aarch64-apple-darwin   # Intel: x64 and x86_64-apple-darwin
export MACOSX_DEPLOYMENT_TARGET=13.0
cargo build --manifest-path core/Cargo.toml --release --locked --target $triple
cargo build --manifest-path link/Cargo.toml --release --locked --target $triple
bash mac/fetch.sh $chip
bash mac/package.sh $chip
```

Without a Mac, run **Build for Mac** under Actions on GitHub (`.github/workflows/mac.yml`). It builds both versions, tests them and publishes nothing.

## Build from source

Use a Linux x64 build machine with Rust 1.91, Cargo, Node.js 22+, curl, unzip, Python 3, dpkg-deb, NSIS 3 CMake 3.31, nasm, make, pkg-config and x86-64 MinGW-w64 POSIX C/C++ compilers. Run in the source directory.

```sh
bash fetch.sh
rustup target add x86_64-pc-windows-gnu
cargo build --manifest-path core/Cargo.toml --release --locked
cargo build --manifest-path core/Cargo.toml --release --locked --target x86_64-pc-windows-gnu
cargo build --manifest-path link/Cargo.toml --release --locked
# On Windows, with the MSVC toolchain. A MinGW build of sugar-link crashes at start:
cargo build --manifest-path link/Cargo.toml --release --locked
cp core/target/release/rally-core app/
(cd encoder && sha256sum -c SOURCES.sha256 && bash build-win.sh)
x86_64-w64-mingw32-g++-posix -O2 -static -s process-audio.cpp -lole32 -luuid -o sugar-audio.exe
bash package.sh
```

The release uses native Windows and Linux builds of sugar-link. Set SUGAR_LINK_WINDOWS to the absolute path of the Windows build before running package.sh. SUGAR_LINK_LINUX does the same for another Linux build.

The Mac version is built on any Mac, once for each kind of chip (`arm64` for Apple's, `x64` for Intel). See [Mac](#mac).

To package the same Linux build for Nobara, install rpmbuild and run `bash build-rpm.sh` after packaging.

The fetch script downloads both Electron archives and checks them against the release checksums, and installs the small tool in `branding/` that gives the Windows program its name (SugarChat) and icon. Packages appear under ../output. To run locally after building the Linux core, use `linux/electron app` on a desktop with Chromium sandbox support. No runtime npm install is required.

The source archive includes the FFmpeg 7.1.2 source and encoder header and dispatcher sources for rebuilding the Windows helper. Run `node linux-install-test.js` to check in-app Linux updates with a simulated package manager. Run `node hardware-test.js` and `node matrix-test.js` to check selection and profile settings. For protocol tests run `node core-test.js`. Run `node robustness-test.js` to check recovery from damaged history, dead connections, busy password checks and full artwork storage. Run `node codec-test.js` for codec preference and bitrate checks with simulated capability data. For the two-window smoke test install `playwright@1.66.1` with npm and run `node test.js` in an isolated Linux test desktop. The test uses simulated devices, separate profiles and a sandbox-disabled Electron test process. Production launchers use the default sandbox. Use `node upgrade-test.js` to check profile compatibility under Linux, or `node pictures.js` to generate UI screenshots with sample users and messages. Test ports 47820, 47837 and 47839 must be free.

Run `node playback-test.js` in the same isolated test desktop for the sustained playback check. The test verifies viewer opt-in, measures frames submitted for presentation on the viewer, and checks stop and resume. Exit status 2 means at least one sample fell below 1080p60.

Run `node extras-test.js` in an isolated Linux test desktop for all four talk keys, soundboard effects, WAV loading and emoji delivery. Run `node matrix-test.js` and `node consent-test.js` to check stream configurations and source permissions with simulated APIs. For the Linux device tests install Xvfb, Openbox, PulseAudio, pulseaudio-utils, libXtst, Python 3 and Playwright. Run `bash linux-media-test.sh` in an isolated Linux test environment with no desktop on :92. These tests use private virtual devices, an X11 test display and a sample game window. Set EXE to the absolute path of a packaged executable to test it.

On an isolated X11 desktop with ffmpeg, run `node clips-test.js` to trim real recordings. With Openbox, Python 3 and libXtst, run `node clips-ui-test.js` for clip consent, posting, playback and removal between two clients. On an isolated X11 desktop with ffprobe, Python 3 and libXtst, run `node gaming-test.js` for the overlay, global hold key, camera, concurrent sharing, PiP, replay and consent tests. Use port 47883. The media suite includes two concurrent tones for application isolation.

The original app code is MIT licensed. Bundled dependencies carry their own notices. See app/LICENSE, the font and icon licenses, Rust-notices.txt and Electron's bundled license files.


### Party tests

Copy the native core into app first. Run `node party-test.js` for the host rules. In an isolated desktop session with Playwright, run `node party-ui-test.js` for three clients using voice, chat, votes and shared sounds. Test ports 47893 and 47894 must be free.

### Social tests

Use Node.js and Playwright in an isolated desktop session. Build and copy the native core into app first. Run `node social-history-test.js` and `node transfer-test.js`. For two-client UI tests, set EXE to the installed executable and run `node social-test.js`. Set VIDEO_TEST=1 to check a generated WebM and INTERNET=1 for a public relay invite. Tests use virtual devices, temporary profiles and a simulated save dialog.
