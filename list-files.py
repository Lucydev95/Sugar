"""Writes the file lists for setup.nsi from the "windows" folder beside it."""
from pathlib import Path

root = Path("windows")
found = sorted(root.rglob("*"))


def name(path):
    return str(path.relative_to(root)).replace("/", "\\").replace("$", "$$")


files = [name(p) for p in found if not p.is_dir()]
folders = [name(p) for p in found if p.is_dir()]
with open("remove.nsh", "w") as out:
    for p in reversed(found):
        kind = "RMDir" if p.is_dir() else "Delete"
        print(f'{kind} "$INSTDIR\\{name(p)}"', file=out)
with open("files.nsh", "w") as out:
    # The uninstaller is written by setup itself.
    print("!macro SugarFiles step", file=out)
    for p in files + ["Uninstall.exe"]:
        print(f'!insertmacro "${{step}}" "{p}"', file=out)
    print("!macroend", file=out)
    # RMDir only removes empty folders, so the deepest ones come first there.
    for macro, order in ("SugarFolders", folders), ("SugarFoldersUp", folders[::-1]):
        print(f"!macro {macro} step", file=out)
        for p in order:
            print(f'!insertmacro "${{step}}" "{p}"', file=out)
        print("!macroend", file=out)
