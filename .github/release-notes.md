## Download -Sugar-

| Platform | Installer |
| --- | --- |
| Windows 10 and 11 x64 | [Windows setup](https://github.com/Lucydev95/Sugar/releases/download/v1.1.0/Sugar-1.1.0-Setup-x64.exe) |
| Nobara and Fedora x86-64 | [RPM package](https://github.com/Lucydev95/Sugar/releases/download/v1.1.0/sugar-chat-1.1.0-1.x86_64.rpm) |
| Debian and Ubuntu x86-64 | [DEB package](https://github.com/Lucydev95/Sugar/releases/download/v1.1.0/Sugar-1.1.0-amd64.deb) |
| Linux x64 server and Docker files | [Headless archive](https://github.com/Lucydev95/Sugar/releases/download/v1.1.0/Sugar-1.1.0-server-linux-x64.tar.gz) |

Older versions offer this update by themselves. **Update the host first**, then everyone else.

## New in 1.1

- **Automatic host handover**: pick up to three people you trust under **Server settings → Handover**. When the host leaves or loses connection, one of them takes over and everyone follows. It is off until you choose someone.
- **Reports**: the flag on a message or **Report** in a profile sends a report to the server's owner, or by email to Sugar. The rules and privacy page are in Settings.
- **Support Sugar**: Sugar stays free. If you like it, Settings has a button to the [Ko-fi page](https://ko-fi.com/sugarchat).
- **Right-click menu for channels**: mark as read, mute, join, rename or delete.
- **Moderators can delete channels** they can see.
- **Window buttons** work while a dialog is open.
- **SugarChat** instead of Electron in the Windows Task Manager.

## Good to know

- Handover needs 1.1 on every PC. A stand-in's PC keeps a full, unencrypted copy of the server, including channels their role can't read, so choose only people you trust completely.
- After a crash, the last second or so of messages can be missing. If the network splits, two hosts can run until they find each other again. Messages from both are kept, but some roles, reactions and poll votes can be lost.
- Servers with encrypted history and Docker servers can't hand over.
- Windows Firewall may ask a stand-in to allow Sugar on the local network.
- These installers are unsigned, so Windows may show a warning.

[Everything that changed, with files](https://github.com/Lucydev95/Sugar/blob/v1.1.0/CHANGELOG.md) · [Release checks](https://github.com/Lucydev95/Sugar/blob/v1.1.0/TESTS.md) · [Hosting guide](https://github.com/Lucydev95/Sugar/blob/v1.1.0/HOSTING.md)
