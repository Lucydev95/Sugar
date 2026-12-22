%global debug_package %{nil}
%global __os_install_post %{nil}
%global _binary_payload w6.zstdio
Name: sugar-chat
Version: 1.1.0
Release: 1
Summary: Self-hosted chat, voice and screen sharing
License: MIT AND BSD-3-Clause AND Apache-2.0
ExclusiveArch: x86_64
AutoReqProv: no
Requires: gtk3, gdk-pixbuf2, nss, alsa-lib, mesa-libgbm, libxkbcommon, libX11, libXcomposite, libXrandr, libXdamage, libXfixes, libnotify, cups-libs, systemd-libs
Recommends: google-noto-color-emoji-fonts, pulseaudio-utils
%description
-Sugar- is a desktop client and Rust server for small groups.
%install
mkdir -p "%{buildroot}"
cp -a "%{sugardir}/opt" "%{sugardir}/usr" "%{buildroot}/"
echo rpm > "%{buildroot}/opt/sugar-chat/resources/app/package-format"
%files
%defattr(-,root,root,-)
/opt/sugar-chat
/usr/bin/sugar-chat
/usr/share/applications/sugar-chat.desktop
/usr/share/icons/hicolor/128x128/apps/sugar-chat.png
