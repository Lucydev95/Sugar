# Sugar 0.9.1 server for Linux x64

The standalone archive includes a Rust room server, the Rust Iroh helper, a Node.js service wrapper, Dockerfile and Compose configuration. No desktop, phone number, account or telemetry service is required. This is a preview for trusted groups. Keep room files and invitations private.

## Docker on a Linux VPS

Install Docker Engine and Compose, download the **server-linux-x64.tar.gz** release asset and SHA256SUMS.txt, and verify the download. Run the following in a dedicated directory.

```sh
grep 'Sugar-0.9.1-server-linux-x64.tar.gz$' SHA256SUMS.txt | sha256sum -c
mkdir sugar-host
tar -xzf Sugar-0.9.1-server-linux-x64.tar.gz -C sugar-host
cd sugar-host
docker compose up --build -d
docker compose logs sugar
docker compose exec -T sugar cat /data/internet.invite
```

The last command prints a private link. Copy it only to intended guests. The sample service keeps data on a named volume, restarts unless stopped, runs as UID 1000 and requests a 24-hour internet invitation. No inbound port is published. Outbound access to public Iroh relay infrastructure is required. Internet discovery can take a few seconds. To issue a new link use `docker compose kill -s SIGHUP sugar`, wait for the invite file to change and read it again. Earlier timed links remain valid until their deadline or server shutdown. A restart invalidates internet links. Never post invite files in support logs.

For a password or encrypted history, configure these **before the first start**. Create a private secrets directory outside the build directory with files readable only by the container user. Add read-only mounts to the existing service volumes and matching environment entries. For example, mount `/srv/secrets/guest:/run/secrets/guest:ro` and set `SUGAR_PASSWORD_FILE: /run/secrets/guest`. Mount a separate history secret and set SUGAR_HISTORY_FILE the same way. Keep secret contents out of Compose, shell arguments and source control. On SELinux systems use an appropriate container file label.

## Native service

Use a maintained Node.js 22+ runtime, glibc 2.34+ and an unprivileged user. From the extracted directory run `node server.js serve`. The default binds TCP 47820 on all IPv4 interfaces. Restrict inbound traffic with your firewall. The default direct invitation is for localhost. Set SUGAR_INTERNET=1 to request the internet link or set SUGAR_ADDRESS to a reachable IPv4 address or host name for direct access. Do not expose a server unnecessarily. For 24/7 service, use the Compose restart policy above or a service manager configured with the extracted directory, a persistent data path and restart on failure.

| Variable | Meaning |
| --- | --- |
| SUGAR_DATA | Room directory. Defaults to ./data or /data in Docker |
| SUGAR_TITLE, SUGAR_PORT | Room name and port on creation. Defaults are Sugar and 47820 |
| SUGAR_ID | Room UUID. Required to select among multiple rooms. Use `node server.js list` |
| SUGAR_TTL | 1–604800 seconds. Zero uses session internet links and persistent legacy direct invites |
| SUGAR_PASSWORD_FILE | Guest password on creation. At least 8 characters. A salted verifier stays in the room configuration |
| SUGAR_HISTORY_FILE | History passphrase on creation and every encrypted restart. At least 10 characters. Keep separate from the guest password |
| SUGAR_BACKUP_FILE | Independent backup password for export or import, at least 10 characters |
| SUGAR_MODERATOR | Trusted member's 32-character ID from My profile. Grants moderator permissions on launch. Role changes can persist in room metadata |
| SUGAR_OWNER | Your 32-character ID from My profile. Grants full owner permissions while this setting is present. Set it only to a member you trust completely |
| SUGAR_INVITE_USES | 0–1000 new members per link written to the invite files. Zero, the default, is unlimited |
| SUGAR_BACKUP_DIR, SUGAR_BACKUP_HOURS | Folder for automatic backups and the hours between them, 1–720. Set both, together with SUGAR_BACKUP_FILE |
| SUGAR_BACKUP_KEEP | Automatic backups to keep, 1–100. Defaults to 7 |

The service writes direct.invite and optionally internet.invite in SUGAR_DATA. Restarting a room does not change the guest password or remove old persistent direct invitations. Use a new room for different access rules. People who joined with their own Sugar profile become known members. They can rejoin after a link expires, reaches its use limit or is reset, as long as the server address or relay is reachable for them. To remove someone, kick or ban them. A kicked person can only return with a link that still works, a banned person stays out until the ban ends. The owner can reset all links in the app. The old links then stop working and the service writes new invite files within a few seconds. If the relay is unavailable, the internet-enabled service exits with an error so a service manager can retry. A password alone does not encrypt history.

## Backup and migration

Stop the host before exporting. Use `node server.js backup /safe/location/room.sugarbackup` with SUGAR_BACKUP_FILE set. Use `node server.js restore /safe/location/room.sugarbackup` on a stopped destination with the same backup password. For Compose, stop the service with `docker compose stop`, mount the backup directory and password file, then use `docker compose run --rm sugar backup /backups/room.sugarbackup` or the corresponding restore command. Start a single host after migration. Keep the original data until the destination has been verified.

For automatic backups set SUGAR_BACKUP_DIR, SUGAR_BACKUP_HOURS and SUGAR_BACKUP_FILE. They run while the server is online, without interrupting it. The first one is made shortly after starting when none exists or the newest is older than the interval. Files are named `Sugar-<first 8 characters of the room ID>-YYYYMMDD-HHMMSS.sugarbackup` in UTC. After each successful backup the oldest files of the same room beyond SUGAR_BACKUP_KEEP are deleted. Other files in the folder stay untouched. Failures are written to the service log and retried after 5 minutes, then at growing intervals up to 6 hours. For Compose, mount a host folder writable by UID 1000, for example `/srv/sugar-backups:/backups`, and set `SUGAR_BACKUP_DIR: /backups`. Keep a copy on another machine too.

Desktop backups use the same format. Sugar 0.9.2 and newer also store known members, bans, invites and the audit log, and still restore older backups. Older versions cannot open the new files. The restored room keeps its TLS key, identity, port, guest password verifier, history, roles and artwork. Its main invite secret rotates. Separate direct invites that were still valid at the time of the backup work again until they are revoked or reset. Copy fresh links after migration. Never run both hosts at once. The archive excludes client contacts, private messages, device keys and personal preferences. Possession of an unlocked backup gives control of the room. Keep the original history passphrase too. There is no password recovery.

## Updating

The desktop updater does not modify a running service. Back up first, extract the newer verified server archive separately and reuse the same data directory or Compose project and volume. Never delete the volume during upgrade. A VPS provider may charge for hosting or bandwidth.

## Building the server from the source repository

Build the helpers on Linux with `cargo build --manifest-path core/Cargo.toml --release --locked --features headless` and `cargo build --manifest-path link/Cargo.toml --release --locked`. Copy core/target/release/rally-core and link/target/release/sugar-link into app/ before starting the service or building the Docker image. Build the desktop core without the headless feature before packaging desktop installers.
