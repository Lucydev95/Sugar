# Changelog

## 1.3.1

- **KLIPY says plainly that it may track:** Sugar doesn't track anyone, but KLIPY may use searches and IP addresses for statistics and ads. The question before the first GIF search now says so and has to be accepted (`gifQuestion` in `app/gif-search.js`). The same is said on a received GIF, next to **Show** and **Always show**, and at the switch in Settings (`app/network.js`), in all three languages.
- **Fix:** opening a GIF at the bottom of the chat no longer leaves new messages out of view (`gifMessage` in `app/gif-search.js`).
- **Asked again:** whoever turned GIF search on in 1.3.0 is asked once more, because that question didn't mention tracking (`klipyTold` in `app/settings.js`). Test: `gif-search-ui-test.js`.

## 1.3.0

- **GIF search is on:** `app/klipy.js` has the key that KLIPY approved. How it works is under 1.2.0. The privacy pages name KLIPY in all three languages.
- **Your servers, with a green dot:** the start screen lists the servers you joined (`app/joined.js`, `app/joined-main.js`). A green dot shows where somebody else is online, checked every minute while the start screen is open. One click joins again without an invite. The dot also appears on your own servers while a stand-in hosts them. A switch in Settings > Network & updates turns the checks off. The list holds addresses, never invite secrets.
- **What a server tells:** a member can ask "is anybody here?" without joining (`glance` in `core/src/presence.rs`). The answer is only yes or no. Strangers and banned people get none, and invisible members don't count. The host has to update for the dot to work.
- **Internet address that stays:** a server shared by internet link keeps the same address after a restart, and goes back online there when it is hosted again (`address` in `app/internet.js`). Before, members needed a new link each time. Old links still end when the server closes: only people who were members before get back in. Tests: `servers-test.js`, `servers-ui-test.js`.
- **Internet invites on the current Iroh:** `sugar-link` moves from Iroh 0.95.1 to 1.7.0 (`link/`), so it has to be rebuilt for every platform. The free relays for 0.95 were promised only until 30 September 2026 and may stop at any time, which would end internet invites in 1.2.0 and older. Links keep their format, and links made before still work. Old and new versions still reach each other while the old relays run: a new host also waits on the old relay, and a new guest tries it after 3 seconds. **Check my connection** tests the new relays (`app/probe.js`).
- **Fix:** a script error that could appear while the window was still loading (`settleArt` in `app/emoji.js` ran before `app/gif-search.js` was there).
- **Building for Windows:** `rally-core.exe` is now built on Windows, like `sugar-link.exe`. Built with MinGW and the current Rust, it crashed at start. `package.sh` needs `SUGAR_CORE_WINDOWS`.

## 1.2.0

- **Hide my IP from other members:** a switch in Settings > Network & updates, off at first. Calls, camera, streams, private messages, clips and files then go through the host, and only the host sees the address. Sugar sends no connection candidates, ignores those of others (`app/media.js`, `app/network.js`), and removes the address from the answers inside the connection checks (`mask` in `app/media-route.js`). Members on 1.1.0 can't see the address either. Stand-ins keep their home network address private until they host (`app/handover-main.js`). The room server did not change. Test: `hide-ip-test.js`.
- **Way through the host:** it now also works when the connection uses another network adapter than the first one, for example with a VPN or virtual machines installed (`app/media-route.js`).
- **Hungarian and Polish:** the app, the Windows setup and the website's invite, rules and privacy pages now speak both. Sugar follows the computer's language, and **Settings > Appearance > Language** changes it. Texts stay in English in the code: `tr("Save clip")` looks them up in `app/lang-hu.js` and `app/lang-pl.js` (how it works: `app/lang.js`). Setup texts are in `setup-lang.nsh`. Channel names, messages and everything sent to other computers stay as they are, so people with different languages can share a server. Tests: `lang-test.js`, `lang-ui-test.js`.
- **GIF search (not switched on in 1.2.0):** It waits for a key that KLIPY has approved. A new tab in the GIF picker searches KLIPY, and a click sends the GIF (`app/gif-search.js`, `app/emoji.js`). The requests, the content level and the place for the key are in `app/klipy.js`. Without a key the search is hidden and Sugar never contacts KLIPY. Sugar asks each person before anything goes to KLIPY, also for GIFs that others send, and Settings > Network & updates turns it off. A sent GIF is a normal message with its address, so hosts need no update. Tests: `klipy-test.js`, `gif-search-ui-test.js`.
- **Uninstalling keeps your chats:** The Windows uninstaller asks if chats, servers and settings should stay (`un.askData` in `setup.nsi`). Yes is the default, deleting needs a second answer, and silent removals and updates never delete anything. After installing Sugar again everything is back. It also waits until Sugar is closed (`swap.nsh`).
- **Store version:** Windows deletes the AppData of Store apps without asking, so the data now lives in `%USERPROFILE%\.sugarchat`. The first start moves the data of 1.1.0 there (`app/store.js`).
- **Linux:** "Uninstall Sugar" in the app menu (`sugar-chat.desktop`) and in Settings asks the same question and then removes the package.
- **Server without a desktop:** `archive.js` now needs `lang.js`, so the Docker files and the server archive include it.
- **Delete everything:** Settings > Startup & data shows the data folder and can delete it (`app/data.js`, `app/data-main.js`, `app/erase.js`). The Startup tab has this new name. Tests: `data-test.js`, `data-ui-test.js`, `store-test.js`, `setup-test.sh`.

## 1.1.0

- **Microsoft Store version:** Sugar can be packed for the Microsoft Store as SugarChat (`store/build.ps1`, `store/AppxManifest.xml`, `app/store.js`). There, the Store does the updates and Windows starts it at sign-in (`core/src/startup.rs`). It keeps its data apart from the normal version, which still updates itself. Test: `store-test.js`.
- **Reports and rules:** A flag on messages and a Report button in profiles (`app/rules.js`, `app/social.js`). A report goes to the server's owner as a private message, or by email to Sugar. Reports are words only. For content that harms children, the form shows the police and hotlines first and leaves the message out. Settings has a "Rules and privacy" button, and both pages are online (`docs/rules.html`, `docs/privacy.html`). Test: `rules-ui-test.js`.
- **Automatic host handover:** The owner picks up to three stand-ins under Server settings > Handover, and each of them agrees first. Their PCs keep a copy of the server. When the host leaves, or is gone for about 15 seconds, the first one takes over and everyone follows. The owner can take hosting back with one click. Rules: `core/src/handover.rs`. The copy, the takeover and finding the server: `app/handover-main.js`. Screens: `app/handover.js`. Tests: `handover-test.js`, `handover-ui-test.js`.
- **Internet invites that last:** On a server with a stand-in, internet links keep working after a restart and while someone stands in (`app/internet.js`, and `link/src/main.rs`, so `sugar-link` was rebuilt).
- **Channel menu:** right-click a text channel to mark it as read, mute it, open its notification settings, rename or delete it. Right-click a voice room to join, leave, rename or delete it (`app/channel-menu.js`). Renaming and deleting show only for the owner and moderators. Test: `channel-menu-test.js`.
- **Moderators can delete channels:** before, only the owner could (`core/src/admin.rs`, `app/server-admin.js`). Channels hidden from moderators stay out of their reach. The host has to update: it announces `moderator-delete` in its welcome message (`core/src/extra.rs`), and without that Sugar hides Delete from moderators.
- **Name on Windows:** Task Manager shows "SugarChat" with Sugar's icon instead of "Electron" (`branding/brand.js`, run by `package.sh`). The program file is still `-Sugar-.exe` and the profile folder stays the same, so updates, shortcuts and saved rooms are not affected.
- **Window buttons:** Minimize, maximize and close now also work while a dialog such as Settings is open (`keepControls` in `app/client.js`). They also come last in the page (`app/index.html`), so a header can never take their clicks again, as it did in rooms in 0.9.1. Test: `window-buttons-test.js`.
- **Support Sugar:** an optional donation button at the bottom of Settings opens the donation page in the browser. It unlocks nothing (`app/support.js`, `app/settings.js`). [#14](https://github.com/Lucydev95/Sugar/pull/14)

## 1.0.0

Everything that changed since 0.9.1. The first part is for people who use Sugar, the second for anyone who works on the code. [Compare the code](https://github.com/Lucydev95/Sugar/compare/v0.9.1...v1.0.0).

Version 0.9.2 was never released. Its fixes are part of 1.0.0.

### New features

| Area | What is new | Main files | Pull request |
| --- | --- | --- | --- |
| Party Mode | Temporary space with its own voice and chat, ready check, game vote, soundboard and highlight reel | `app/party.js`, `core/src/party.rs` | [#2](https://github.com/Lucydev95/Sugar/pull/2) |
| Go Live | One-click game streaming, stream previews, volume per stream | `app/golive.js`, `app/previews.js` | [#3](https://github.com/Lucydev95/Sugar/pull/3) |
| Clips | Save, trim or post the last 30 to 120 seconds, once everyone agrees | `app/clips.js`, `app/record.js` | [#3](https://github.com/Lucydev95/Sugar/pull/3) |
| Performance mode and controllers | Lighter streaming profile, HDR color correction, gamepad navigation | `app/performance.js`, `app/controller.js` | [#3](https://github.com/Lucydev95/Sugar/pull/3) |
| Voice | RNNoise noise removal, mic test, headset switching, voice changer, equalizer per person, spatial voice, stereo music channels | `app/voice-*.js`, `app/music-room.js` | [#5](https://github.com/Lucydev95/Sugar/pull/5) |
| Server management | Kick and ban, invites with limits, channel permissions, activity log, scheduled encrypted backups, dashboard, AFK room, templates | `app/server-admin.js`, `app/backups.js`, `core/src/admin.rs` | [#6](https://github.com/Lucydev95/Sugar/pull/6) |
| Look and layout | Theme editor, wallpapers, movable panels, chat and streams in separate windows, notification sounds, accessibility options | `app/theme.js`, `app/layout.js`, `app/popout.js`, `app/notify-sounds.js` | [#10](https://github.com/Lucydev95/Sugar/pull/10) |
| Messages | Voice messages, polls, events with reminders, animated emojis | `app/voice-notes.js`, `app/polls.js`, `app/events.js`, `app/emoji.js` and the matching files in `core/src/` | [#12](https://github.com/Lucydev95/Sugar/pull/12) |
| Finding things | Search through the full history, bookmarks | `app/search.js`, `app/bookmarks.js`, `core/src/search.rs` | [#12](https://github.com/Lucydev95/Sugar/pull/12) |
| People | Mentions, notification rules, idle, Do Not Disturb, invisible, game and Spotify status, stream invitations | `app/notify.js`, `app/presence.js`, `app/activity.js`, `app/stream-invites.js`, `core/src/presence.rs` | [#12](https://github.com/Lucydev95/Sugar/pull/12) |
| Reliability | Return to the room after a crash, start with the computer, tested updates that can be undone, connection check, diagnostic report, less work while idle | `app/lifecycle.js`, `app/recovery.js`, `app/update-guard.js`, `app/rollback.js`, `app/diagnostics.js`, `app/idle.js` | [#11](https://github.com/Lucydev95/Sugar/pull/11) |

### Fixes

- **From the unreleased 0.9.2:** Linux updates install while Sugar is open and reopen it afterwards, the RPM requires `gdk-pixbuf2`, off-screen windows come back on Windows, and one unreadable room no longer breaks the list. [#1](https://github.com/Lucydev95/Sugar/pull/1)
- **14 fixes** for damaged history, stuck joins, reconnecting, passwords and edited messages. [#4](https://github.com/Lucydev95/Sugar/pull/4)
- **25 fixes** after the first features were combined, mainly for returning members, connection limits, moderation privacy and mic settings. [#8](https://github.com/Lucydev95/Sugar/pull/8)
- **21 fixes** from the final bug run and security review. [#9](https://github.com/Lucydev95/Sugar/pull/9) The serious ones:
  - Sugar sometimes did not return to the room after a crash, or lost unsent text.
  - Returning after a crash forgot "Require relay".
  - One member could disconnect everyone with very quick status changes.
  - Creating many polls could remove other people's running polls.
  - Pictures with huge pixel sizes could freeze everyone's window.
  - Text in the separate chat window was lost after a crash.
  - An edited message could show its original text again.

### Changed behavior

- Update the host first, then the members. New features stay hidden or unavailable on an older host.
- Update every member before restricting channels. Sugar 0.9.1 sends copies of posts directly to everyone, including posts in restricted channels.
- Backups made by 1.0.0 cannot be restored by older versions. Older backups still work.
- Someone who joined before can rejoin after their invite expires or is reset, unless they were kicked or banned.
- Noise removal is on by default, unless noise suppression was switched off before.
- Game and Spotify status, performance mode and starting with the computer are off by default.

### For developers

**How the code is divided**

- `app/` is the Electron client in plain JavaScript, without a framework or bundler. The window's files are classic scripts that share globals, so their order in `index.html` matters.
- `core/` is the room server in Rust. It checks every permission. Hiding a button in the client is only a convenience.
- `link/` (internet invites), `encoder/` and `process-audio.cpp` did not change since 0.9.1.

**What works differently now**

- The entry point is `app/boot.js` instead of `main.js`. It stays small so that a broken `main.js` can be noticed and undone.
- `--self-test` starts the app once with an empty profile and exits with 0 if it works. Updates use it before they replace the old version.
- The Windows setup unpacks beside the old version, tests the new one, then swaps the folders (`setup.nsi`, `swap.nsh`).
- The host's welcome message has a `features` list. The client checks it with `hostHas(name)`.
- A room can have new files beside its log: `.admin` for bans, invites and the activity log, `.extra` for polls and events, and `.voice` for recordings.
- The backup format is now `SUGAR10`. `app/archive.js` still reads the older ones.
- The page's content policy allows WebAssembly, for the bundled `rnnoise.wasm`.

**Rules to keep when changing code**

- Keep `defer` on every script, and `idle.js` right after `client.js`.
- Keep `theme.css` as the last stylesheet, and use its variables instead of fixed colors.
- Host code that lists or relays members must check `Room::hidden(uid)`, or it reveals invisible members.
- New kinds of messages go through `postRow(m, view)`, so they also appear in the separate chat window. Desktop alerts go through `alertUser()`.
- Timers that only matter in a call go through `duringCall` in `app/idle.js`.
- Code that joins a room must wait for the page's `load` event.

### Testing

The 1.0.0 installers passed on Windows, Ubuntu 24.04 and Fedora 44 with Nobara packages, including real updates from 0.9.1. Not tested: real microphones, graphics cards and controllers, a real Nobara or Wayland desktop, and calls between separate home networks. Details are in [TESTS.md](TESTS.md).

The installers are unsigned, so Windows may show a warning.
