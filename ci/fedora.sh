set -ex
timeout 1000 dnf -y install --setopt=install_weak_deps=False --setopt=fastestmirror=True --allowerasing sudo procps-ng util-linux xorg-x11-server-Xvfb xorg-x11-xauth dbus-daemon polkit which ./out/*.rpm
useradd -m tester; echo 'tester ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/t
mkdir -p /run/dbus; dbus-daemon --system --fork; (/usr/lib/polkit-1/polkitd --no-debug >/tmp/polkit.log 2>&1 &); sleep 2
sudo -u tester -H timeout 240 bash -x ci/linux.sh out/*.rpm
