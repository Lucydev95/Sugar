#!/bin/bash
# Runs as root in a Fedora 44 container and turns it into Nobara packages where the mirrors allow.
set -x
for r in baseos appstream nobara; do printf '[nobara-%s]\nname=%s\nmirrorlist=https://mirrors.nobaraproject.org/rolling/%s\ngpgcheck=0\npriority=50\n' $r $r $r; done > /etc/yum.repos.d/nobara.repo
dnf -q repoquery --repo='nobara-*' '*nobara*release*' '*nobara*repos*' fedora-release-common --latest-limit=1
if [ "$NOBARA" = 1 ]; then
  dnf -y swap fedora-release-container nobara-release --allowerasing || dnf -y install nobara-release --allowerasing
  dnf -y distro-sync --allowerasing | tail -40
else rm /etc/yum.repos.d/nobara.repo; fi
cat /etc/os-release; dnf -q repoquery --whatprovides 'libgdk_pixbuf-2.0.so.0()(64bit)'
set -e
dnf -y install --allowerasing nodejs npm openssl python3 sudo procps-ng util-linux xorg-x11-server-Xvfb xorg-x11-xauth xwininfo strace openbox libXtst libX11 dbus-daemon polkit which pulseaudio-utils | tail -5
curl -fsSLO https://github.com/Lucydev95/Sugar/releases/download/v1.3.0/sugar-chat-1.3.0-1.x86_64.rpm
dnf -y install ./sugar-chat-1.3.0-1.x86_64.rpm | tail -8
rpm -q sugar-chat dnf dnf5 polkit pipewire gtk3 mesa-libgbm || true
useradd -m tester; echo 'tester ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/t; chown -R tester .
mkdir -p /run/dbus; dbus-daemon --system --fork; (/usr/lib/polkit-1/polkitd --no-debug >/tmp/polkit.log 2>&1 &); sleep 2
sudo -u tester -H env SHELL=/bin/bash bash -c 'npm install --ignore-scripts --no-audit --no-save playwright@1.66.1 && bash ci/ui.sh RPM out/sugar-chat-1.3.1-1.x86_64.rpm'
