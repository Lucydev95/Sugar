"""Writes the texts of the macOS permission questions into the app, in the
three languages of Sugar. Usage: reasons.py <SugarChat.app>"""
import pathlib
import plistlib
import sys

REASONS = {
    "NSMicrophoneUsageDescription": (
        "Friends hear you in voice rooms and voice messages.",
        "Így hallanak a barátaid a hangszobákban és a hangüzenetekben.",
        "Dzięki temu znajomi słyszą cię w pokojach głosowych i wiadomościach głosowych.",
    ),
    "NSCameraUsageDescription": (
        "Friends see you when you turn on your camera.",
        "Így látnak a barátaid, amikor bekapcsolod a kamerádat.",
        "Dzięki temu znajomi widzą cię, gdy włączysz kamerę.",
    ),
    "NSAudioCaptureUsageDescription": (
        "Friends hear your game or your computer when you share your screen with sound.",
        "Így hallják a barátaid a játékodat vagy a gépedet, amikor hanggal osztod meg a képernyődet.",
        "Dzięki temu znajomi słyszą twoją grę lub komputer, gdy udostępniasz ekran z dźwiękiem.",
    ),
    "NSLocalNetworkUsageDescription": (
        "Sugar connects directly to friends in your home network.",
        "A Sugar közvetlenül kapcsolódik az otthoni hálózatodon lévő barátaidhoz.",
        "Sugar łączy się bezpośrednio ze znajomymi w twojej sieci domowej.",
    ),
    "NSAppleEventsUsageDescription": (
        "Sugar asks Spotify which song is playing, to show it to your friends.",
        "A Sugar megkérdezi a Spotifyt, melyik szám szól, hogy megmutassa a barátaidnak.",
        "Sugar pyta Spotify, jaki utwór jest odtwarzany, aby pokazać go twoim znajomym.",
    ),
}
contents = pathlib.Path(sys.argv[1]) / "Contents"
with open(contents / "Info.plist", "rb") as f:
    info = plistlib.load(f)
# Electron has general texts of its own for things that Sugar never uses.
for key in [k for k in info if k.endswith("UsageDescription")]:
    del info[key]
info.update({key: texts[0] for key, texts in REASONS.items()})
with open(contents / "Info.plist", "wb") as f:
    plistlib.dump(info, f)
for index, language in enumerate(("en", "hu", "pl")):
    folder = contents / "Resources" / (language + ".lproj")
    folder.mkdir(exist_ok=True)
    with open(folder / "InfoPlist.strings", "wb") as f:
        plistlib.dump({key: texts[index] for key, texts in REASONS.items()}, f)
