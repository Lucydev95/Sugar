"use strict";
// Hungarian. The key is the English text, see lang.js.
const hungarian = {
  "Only join hosts you trust. The host can see your IP address, other members can't.":
    "Csak megbízható hoszthoz csatlakozz. A hoszt láthatja az IP-címedet, a többi tag nem.",
  "Only join hosts you trust. Members can see your IP address. You can hide it in Settings, under Network & updates.":
    "Csak megbízható hoszthoz csatlakozz. A tagok láthatják az IP-címedet. Elrejtheted a Beállításokban, a Hálózat és frissítések alatt.",
  "Internet invitation · Join only if you trust the sender. The host can see your IP, other members can't. Your microphone and camera start off.":
    "Internetes meghívó · Csak akkor csatlakozz, ha megbízol a küldőben. A hoszt láthatja az IP-címedet, a többi tag nem. A mikrofonod és a kamerád kikapcsolva indul.",
  "Internet invitation · Join only if you trust the sender. Members may see your IP. Your microphone and camera start off.":
    "Internetes meghívó · Csak akkor csatlakozz, ha megbízol a küldőben. A tagok láthatják az IP-címedet. A mikrofonod és a kamerád kikapcsolva indul.",
  "Settings saved. Leave and join again to change who can see your IP.":
    "A beállítások mentve. Lépj ki, és csatlakozz újra, hogy megváltozzon, ki láthatja az IP-címedet.",
  "Hide my IP from other members": "Az IP-címem elrejtése a többi tag elől",
  "Your calls, camera, streams, private messages and files then go through the host's PC. The host still sees your IP address. This adds some delay and uses the host's internet, so your streams are limited to 8 Mbps. It starts the next time you join a server. It can't hide you on servers you host, or while you host for someone else, because members connect to your PC then.":
    "A hívásaid, a kamerád, a streamjeid, a privát üzeneteid és a fájljaid ilyenkor a hoszt gépén mennek át. A hoszt továbbra is látja az IP-címedet. Ez egy kis késéssel jár, és a hoszt internetét használja, ezért a streamjeid legfeljebb 8 Mbps-osak lehetnek. Akkor lép életbe, amikor legközelebb csatlakozol egy szerverhez. Nem tud elrejteni azokon a szervereken, amelyeket te hosztolsz, és addig sem, amíg más helyett hosztolsz, mert a tagok olyankor a te gépedhez kapcsolódnak.",
  "Optional. Use your own TURN service. Credentials stay in memory until you quit. Rejoin to apply. If you require the relay, it carries your traffic instead of the host. Without relay-only mode, Sugar can route media through the room if direct connections fail.":
    "Nem kötelező. Használd a saját TURN-szolgáltatásodat. Az adatok kilépésig a memóriában maradnak. Az alkalmazásukhoz csatlakozz újra. Ha előírod a közvetítőt, a hoszt helyett az továbbítja a forgalmadat. Ha nem írod elő, a Sugar a szobán keresztül is küldheti a médiát, amikor a közvetlen kapcsolat nem sikerül.",
  "This counts only traffic passing through this server. Calls, streams and files usually go directly between people and are not included, except when a direct connection fails or a member hides their IP. Then the server passes them on.":
    "Ez csak az ezen a szerveren átmenő forgalmat számolja. A hívások, streamek és fájlok általában közvetlenül mennek az emberek között, így nincsenek benne, kivéve, ha nem sikerül a közvetlen kapcsolat, vagy egy tag elrejti az IP-címét. Ilyenkor a szerver továbbítja őket.",
  "Graphics acceleration is off because the graphics driver kept failing. You can turn it on again in Settings, under Startup & data.":
    "A grafikus gyorsítás ki van kapcsolva, mert a grafikus illesztőprogram többször hibázott. Visszakapcsolhatod a Beállításokban, az Indítás és adatok alatt.",
  "Startup & data": "Indítás és adatok",
  "GIF search": "GIF-keresés",
  "Sent a GIF": "GIF-et küldött",
  "This GIF could not be loaded.": "Ezt a GIF-et nem sikerült betölteni.",
  "GIF from KLIPY": "GIF a KLIPY-tól",
  "Loading it shows KLIPY your IP address.":
    "Ha betöltöd, a KLIPY látja az IP-címedet.",
  Show: "Megjelenítés",
  "Always show": "Megjelenítés mindig",
  "Search GIFs with KLIPY?": "Keresel GIF-eket a KLIPY-val?",
  "KLIPY is an outside company with its own rules. It did not make or approve Sugar. It gets the words you search for and your IP address. GIFs that others send you load from KLIPY too. It never gets your name or your messages.":
    "A KLIPY egy külső cég, saját szabályokkal. A Sugart nem ő készítette, és nem is ő hagyta jóvá. Megkapja a szavakat, amelyekre keresel, és az IP-címedet. A másoktól kapott GIF-ek is a KLIPY-tól töltődnek be. A nevedet és az üzeneteidet soha nem kapja meg.",
  "KLIPY is for people aged 13 or older, and 16 or older in the EU. You can turn this off again in Settings, under Network & updates.":
    "A KLIPY-t csak 13 éves kortól lehet használni, az EU-ban 16 éves kortól. Később kikapcsolhatod a Beállításokban, a Hálózat és frissítések alatt.",
  "Turn on": "Bekapcsolás",
  "Keep off": "Maradjon kikapcsolva",
  "Its privacy policy": "A KLIPY adatvédelmi szabályzata",
  "Too many searches right now. Try again in a while.":
    "Most túl sok a keresés. Próbáld újra kicsit később.",
  "KLIPY could not be reached. Check your connection and try again.":
    "A KLIPY nem érhető el. Ellenőrizd a kapcsolatodat, és próbáld újra.",
  "GIF search is not available in this version.":
    "Ebben a verzióban nincs GIF-keresés.",
  "GIF search and GIFs from KLIPY": "GIF-keresés és GIF-ek a KLIPY-tól",
  "KLIPY is an outside company. While this is on, it gets your GIF searches and your IP address.":
    "A KLIPY egy külső cég. Amíg ez be van kapcsolva, megkapja a GIF-kereséseidet és az IP-címedet.",
  "Your data": "Az adataid",
  "Open folder": "Mappa megnyitása",
  "The folder could not be opened.": "A mappát nem sikerült megnyitni.",
  "That did not work. Nothing was deleted.":
    "Ez nem sikerült. Semmi sem törlődött.",
  "Delete everything…": "Minden törlése…",
  "Uninstall Sugar…": "A Sugar eltávolítása…",
  "Your chats, servers and settings stay on this computer when you uninstall SugarChat, and come back when you install it again. Windows does not let Store apps ask about this. To leave nothing behind, choose Delete everything first, then uninstall.":
    "A csevegéseid, szervereid és beállításaid ezen a számítógépen maradnak, amikor eltávolítod a SugarChatet, és visszajönnek, ha újra telepíted. A Windows nem engedi, hogy a Store alkalmazásai rákérdezzenek erre. Ha semmit sem akarsz itt hagyni, először válaszd a Minden törlése gombot, és csak utána távolítsd el.",
  "Your chats, servers and settings are in a folder on this computer. When you uninstall Sugar, it asks if you want to keep them. Kept chats come back when you install Sugar again.":
    "A csevegéseid, szervereid és beállításaid egy mappában vannak ezen a számítógépen. Amikor eltávolítod a Sugart, megkérdezi, hogy meg akarod-e tartani őket. A megtartott csevegések visszajönnek, ha újra telepíted a Sugart.",
  "Your chats, servers and settings are in a folder in your home. They stay there when you uninstall Sugar, and come back when you install it again.":
    "A csevegéseid, szervereid és beállításaid a saját mappád egyik mappájában vannak. Ott maradnak, amikor eltávolítod a Sugart, és visszajönnek, ha újra telepíted.",
  "Delete all Sugar data on this computer?":
    "Törlöd a Sugar minden adatát erről a számítógépről?",
  "This deletes your chats, private messages, settings and every server you host here, for all of its members. It cannot be undone.\n\nFiles, clips and backups you saved elsewhere stay.":
    "Ez törli a csevegéseidet, a privát üzeneteidet, a beállításaidat és minden szervert, amelyet itt hosztolsz, az összes tagja számára. Nem lehet visszavonni.\n\nA máshová mentett fájlok, klipek és biztonsági mentések megmaradnak.",
  "Delete everything": "Minden törlése",
  "Uninstall Sugar?": "Eltávolítod a Sugart?",
  "You can keep your chats, servers and settings on this computer. They come back when you install Sugar again.":
    "A csevegéseidet, szervereidet és beállításaidat megtarthatod ezen a számítógépen. Visszajönnek, ha újra telepíted a Sugart.",
  "Uninstall and keep my chats": "Eltávolítás, a csevegéseim maradjanak",
  "Sugar could not be uninstalled.": "A Sugart nem sikerült eltávolítani.",
  "Nothing was deleted. Try again, or use your software center.":
    "Semmi sem törlődött. Próbáld újra, vagy használd a szoftverközpontot.",
  OK: "OK",
  Restore: "Előző méret",
  Maximize: "Teljes méret",
  "Join server": "Csatlakozás",
  "Create & host": "Létrehozás és hosztolás",
  "History stays on this computer. Keep -Sugar- open to host.":
    "Az előzmények ezen a gépen maradnak. A hosztoláshoz hagyd nyitva a -Sugar- alkalmazást.",
  "Some saved rooms could not be read. Their files were left in place.":
    "Néhány mentett szobát nem sikerült beolvasni. A fájljaik a helyükön maradtak.",
  "Show which servers have people online":
    "Mutassa, melyik szerveren van fent valaki",
  "While the start screen is open, Sugar asks the servers you joined every minute. Their hosts can see your IP address then.":
    "Amíg a kezdőképernyő nyitva van, a Sugar percenként megkérdezi azokat a szervereket, amelyekhez már csatlakoztál. A hosztjaik ilyenkor láthatják az IP-címedet.",
  "Someone is online": "Van fent valaki",
  "Your servers": "Szervereid",
  "Remove {0} from the list?": "Eltávolítod a listáról: {0}?",
  "Remove from the list": "Eltávolítás a listáról",
  "Only this list changes. To come back later, you need an invite again.":
    "Csak ez a lista változik. Ha később vissza akarsz térni, újra meghívó kell.",
  "Host again": "Hosztolás újra",
  "Enter your display name": "Add meg a megjelenő nevedet",
  "Paste an invite": "Illessz be egy meghívót",
  "Connecting…": "Kapcsolódás…",
  "Reconnecting…": "Újrakapcsolódás…",
  "Retrying in {0} seconds. Microphone and screen sharing will stay off.":
    "Újrapróbálás {0} másodperc múlva. A mikrofon és a képernyőmegosztás kikapcsolva marad.",
  Cancel: "Mégse",
  "Stop hosting?": "Leállítod a hosztolást?",
  "Everyone will disconnect. You can reopen this server with its saved history.":
    "Mindenki lecsatlakozik. A szervert később újra megnyithatod a mentett előzményekkel.",
  "Stop server": "Szerver leállítása",
  "Invite friends": "Barátok meghívása",
  "Share a private internet link. No router setup needed. Keep this server open. Anyone who joins can read recent messages in the channels open to them.":
    "Ossz meg egy privát internetes linket. A routeren semmit sem kell beállítani. Hagyd nyitva ezt a szervert. Aki csatlakozik, elolvashatja a számára nyitott csatornák legutóbbi üzeneteit.",
  "No expiry": "Nem jár le",
  "Copy internet invite": "Internetes meghívó másolása",
  "Connecting to relay…": "Kapcsolódás a közvetítőhöz…",
  "Internet invite copied. Send it privately.":
    "Internetes meghívó másolva. Privátban küldd el.",
  "Could not reach the relay. Retry or use the local invite below.":
    "A közvetítő nem érhető el. Próbáld újra, vagy használd lent a helyi meghívót.",
  "Uses Iroh relays for encrypted connections. {0} People who already joined stay members when a link ends.":
    "Iroh-közvetítőket használ a titkosított kapcsolatokhoz. {0} Aki már csatlakozott, a link megszűnése után is tag marad.",
  "Internet links keep working when a stand-in takes over.":
    "Az internetes linkek akkor is működnek, amikor egy helyettes veszi át a szervert.",
  "Internet links also stop working when you stop hosting.":
    "Az internetes linkek akkor sem működnek tovább, ha leállítod a hosztolást.",
  "Direct connection · optional": "Közvetlen kapcsolat · nem kötelező",
  "For a direct LAN or VPN invite, use your address on that network. TCP port {0}.":
    "Közvetlen LAN- vagy VPN-meghívóhoz az azon a hálózaton használt címedet add meg. TCP-port: {0}.",
  "The options above apply to this link too. You can see and revoke links in Server settings.":
    "A fenti beállítások erre a linkre is érvényesek. A linkeket a Szerverbeállításokban láthatod és vonhatod vissza.",
  "Direct connection address": "Közvetlen kapcsolat címe",
  "Copy private invite": "Privát meghívó másolása",
  "Invite copied": "Meghívó másolva",
  "Could not create the invite. Try again.":
    "A meghívót nem sikerült létrehozni. Próbáld újra.",
  " (you)": " (te)",
  "Peer-to-peer connected": "Közvetlen kapcsolat a tagok között",
  "Host chat fallback": "Csevegés a hoszton keresztül",
  Draft: "Piszkozat",
  "The gathering spot for everyone.": "Itt gyűlik össze mindenki.",
  "Find teammates and plan a session.":
    "Keress csapattársakat, és szervezz közös játékot.",
  "Anything else on your mind?": "Van még valami a fejedben?",
  "No channels": "Nincs csatorna",
  "Welcome to #{0}": "Üdv itt: #{0}",
  "Nothing to read yet": "Még nincs mit olvasni",
  "A custom channel for this server.": "A szerver egyéni csatornája.",
  "No text channels are open to your role.":
    "A te rangodhoz egy szöveges csatorna sem elérhető.",
  "Your role can't post in this channel.":
    "A te rangoddal nem lehet írni ebbe a csatornába.",
  "Password required or incorrect. Try again.":
    "Jelszó szükséges, vagy a megadott hibás. Próbáld újra.",
  "You joined this server from another device.":
    "Egy másik eszközről csatlakoztál ehhez a szerverhez.",
  "●  Connected": "●  Kapcsolódva",
  "●  Hosting locally": "●  Helyi hosztolás",
  "Finish connecting first, then open the invite again.":
    "Előbb várd meg, amíg létrejön a kapcsolat, aztán nyisd meg újra a meghívót.",
  "Open another server?": "Megnyitsz egy másik szervert?",
  "This will stop your server and disconnect everyone.":
    "Ez leállítja a szerveredet, és mindenki lecsatlakozik.",
  "Leave this server and review the new invite?":
    "Kilépsz erről a szerverről, és megnézed az új meghívót?",
  "Stay here": "Maradok",
  "Stop hosting and review": "Leállítás és megnézés",
  "Leave and review": "Kilépés és megnézés",
  "Drag to resize. Double-click to reset.":
    "Húzással átméretezhető. Dupla kattintás: alaphelyzet.",
  "{0} pixels": "{0} képpont",
  "Resize channels": "Csatornasáv átméretezése",
  "Resize members": "Tagsáv átméretezése",
  "Resize streams": "Streamek átméretezése",
  channels: "csatornák",
  members: "tagok",
  "There is no room beside the chat yet. Make the window wider or hide a panel.":
    "Most nincs hely a csevegés mellett. Szélesítsd az ablakot, vagy rejts el egy panelt.",
  "Move {0} to the left side": "Áthelyezés a bal oldalra: {0}",
  "Move {0} to the right side": "Áthelyezés a jobb oldalra: {0}",
  "{0}. Drag or press Enter.": "{0}. Húzd, vagy nyomj Entert.",
  "Put streams beside the chat": "Streamek a csevegés mellé",
  "Put streams above the chat": "Streamek a csevegés fölé",
  Panels: "Panelek",
  "Drag the line beside a panel to resize it, or the dots at its top to move it to the other side. Buttons above the chat hide and show panels.":
    "A panel melletti vonallal átméretezheted, a tetején lévő pontokkal áthúzhatod a másik oldalra. A csevegés fölötti gombok elrejtik és megjelenítik a paneleket.",
  "Reset layout": "Elrendezés visszaállítása",
  "Undo reset": "Visszaállítás visszavonása",
  "{0}×{1} · {2} fps": "{0}×{1} · {2} fps",
  "Waiting for video": "Várakozás a videóra",
  "Full screen unavailable. Try maximizing the window.":
    "A teljes képernyő nem érhető el. Próbáld teljes méretre állítani az ablakot.",
  "Stop watching": "Nézés befejezése",
  Video: "Videó",
  "{0} fps encoded": "{0} kódolt fps",
  "Limited by {0}": "Korlátozza: {0}",
  "Sharing {0}{1}": "Megosztás: {0}{1}",
  " · Audio on": " · Hang be",
  "Waiting for viewers": "Várakozás nézőkre",
  "Waiting for playback data": "Várakozás a lejátszási adatokra",
  "Measuring playback": "Lejátszás mérése",
  "WebCodecs · software preferred": "WebCodecs · szoftveres kódolás előnyben",
  "WebCodecs · GPU preferred": "WebCodecs · GPU előnyben",
  "Source resized · restarting": "A forrás mérete megváltozott · újraindítás",
  "Encoder unavailable · WebRTC fallback":
    "A kódoló nem érhető el · WebRTC tartalék",
  "WebRTC automatic": "WebRTC automatikus",
  "Requested combination unavailable · WebRTC fallback":
    "A kért kombináció nem érhető el · WebRTC tartalék",
  "{0} · {1} · starting": "{0} · {1} · indul",
  "{0} · {1} · {2} fps encoded": "{0} · {1} · {2} kódolt fps",
  "Source format changed": "A forrás formátuma megváltozott",
  "Output unavailable. Choose a device in Settings.":
    "A kimenet nem érhető el. Válassz eszközt a Beállításokban.",
  "Could not configure media for {0}":
    "Nem sikerült beállítani a médiát ennél a tagnál: {0}",
  "Unmute mic": "Mikrofon be",
  "Mute mic": "Mikrofon némítása",
  "Stop sharing": "Megosztás leállítása",
  "Share screen": "Képernyő megosztása",
  "Check microphone permission and audio devices in Settings.":
    "Ellenőrizd a mikrofonengedélyt és a hangeszközöket a Beállításokban.",
  "Click a voice room to play sounds.":
    "Hangok lejátszásához kattints egy hangszobára.",
  Soundboard: "Hangpult",
  "Sounds play for everyone in your voice channel, even with your mic muted.":
    "A hangokat a hangcsatornádban mindenki hallja, akkor is, ha némítva van a mikrofonod.",
  "Add a meme clip from this computer": "Mém hang hozzáadása erről a gépről",
  "Unable to open this audio file. Try WAV or MP3.":
    "Ezt a hangfájlt nem lehet megnyitni. Próbálj WAV vagy MP3 fájlt.",
  " Ctrl+Alt+{0}": " Ctrl+Alt+{0}",
  "Remove {0}": "Eltávolítás: {0}",
  "📯  Air horn": "📯  Légkürt",
  "🎺  Sad trombone": "🎺  Szomorú harsona",
  "🪙  Power up": "🪙  Erősítés",
  "💥  Bass drop": "💥  Bass drop",
  "👾  Game over": "👾  Játék vége",
  "🎉  Victory": "🎉  Győzelem",
  "Noise removal stopped working. Your mic is still on.":
    "A zajszűrés leállt. A mikrofonod továbbra is be van kapcsolva.",
  "Voice effect stopped working. Your mic is still on.":
    "A hangeffekt leállt. A mikrofonod továbbra is be van kapcsolva.",
  Bass: "Mély",
  Mids: "Közép",
  Treble: "Magas",
  Flat: "Semleges",
  "Clearer voice": "Tisztább hang",
  Warmer: "Melegebb",
  "Less harsh": "Kevésbé éles",
  "Local storage full. Equalizer changes last until you close Sugar.":
    "Megtelt a helyi tárhely. A hangszínszabályzó módosításai a Sugar bezárásáig maradnak meg.",
  "Equalizer and spatial voice stopped working. You can still hear.":
    "A hangszínszabályzó és a térhatású hang leállt. A többieket továbbra is hallod.",
  "Voice equalizer": "Hangszínszabályzó",
  "Equalizer · saved for this person":
    "Hangszínszabályzó · ehhez a taghoz mentve",
  Reset: "Alaphelyzet",
  "Reset equalizer": "Hangszínszabályzó alaphelyzetbe",
  "{0} decibels": "{0} decibel",
  "Equalizer presets": "Hangszínprofilok",
  "Microphone unavailable. Check Settings and rejoin.":
    "A mikrofon nem érhető el. Nézd meg a Beállításokat, és csatlakozz újra.",
  "Could not reopen the mic. Still using its previous settings.":
    "A mikrofont nem sikerült újranyitni. A korábbi beállításokkal működik tovább.",
  "Music quality was not changed. The host may need to update Sugar.":
    "A zenei minőség nem változott. Lehet, hogy a hosztnak frissítenie kell a Sugart.",
  "Sends mics in stereo at a higher bitrate, without echo cancellation, noise removal, gate or effects. Use headphones.":
    "A mikrofonok hangját sztereóban, nagyobb bitrátával küldi, visszhangszűrés, zajszűrés, zajkapu és effektek nélkül. Használj fejhallgatót.",
  "No donation page": "Nincs támogatói oldal",
  "Output switching unavailable": "A kimenet nem váltható",
  Undeafen: "Hang vissza",
  Deafen: "Süketítés",
  Talking: "Beszélsz",
  "Hold {0} to talk here": "Beszédhez tartsd nyomva itt: {0}",
  "Video encoder": "Videókódoló",
  "Auto · best available": "Automatikus · a legjobb elérhető",
  "WebRTC · compatibility": "WebRTC · kompatibilitás",
  "Preferred codec": "Előnyben részesített kodek",
  "Auto · match viewer": "Automatikus · a nézőhöz igazodik",
  "Checking video encoders…": "Videókódolók ellenőrzése…",
  "Chromium negotiates the codec for each viewer.":
    "A kodeket a Chromium egyezteti minden nézővel.",
  "Available · {0}": "Elérhető · {0}",
  "No matching driver detected. Auto can also use WebCodecs. WebRTC remains available.":
    "Nem található megfelelő illesztőprogram. Az Automatikus a WebCodecs-et is tudja használni. A WebRTC továbbra is elérhető.",
  Resolution: "Felbontás",
  "HD · 720p": "HD · 720p",
  "Full HD · 1080p": "Full HD · 1080p",
  "QHD · 1440p": "QHD · 1440p",
  "Frame rate": "Képkockasebesség",
  "Max bitrate per viewer": "Legnagyobb bitráta nézőnként",
  "When bandwidth drops": "Ha csökken a sávszélesség",
  "Gaming · keep resolution": "Játék · felbontás megtartása",
  "Favor motion": "Folyamatos mozgás előnyben",
  "Favor resolution": "Felbontás előnyben",
  "Support Sugar": "Sugar támogatása",
  "Opened {0} in your browser. Donations are optional and unlock nothing.":
    "Megnyílt a böngésződben: {0}. Az adomány önkéntes, és semmit sem old fel.",
  "Could not open your browser. The page is {0}":
    "A böngésződet nem sikerült megnyitni. Az oldal címe: {0}",
  "Optional donation. Opens {0} in your browser.":
    "Önkéntes adomány. A böngésződben nyílik meg: {0}.",
  Settings: "Beállítások",
  "Voice & audio": "Beszéd és hang",
  "Screen sharing": "Képernyőmegosztás",
  "Network & updates": "Hálózat és frissítések",
  Appearance: "Megjelenés",
  Language: "Nyelv",
  "Same as this computer": "Mint a számítógépé",
  Notifications: "Értesítések",
  "Devices and test": "Eszközök és teszt",
  "Microphone level after cleanup and effects":
    "Mikrofonszint a tisztítás és az effektek után",
  "Test mic": "Mikrofonteszt",
  "Refresh devices": "Eszközök frissítése",
  "Mic paused · too loud": "Mikrofon szünetel · túl hangos",
  "The test plays your mic the way friends hear it, and only to you. Wear headphones to avoid feedback.":
    "A teszt úgy játssza le a mikrofonodat, ahogy a barátaid hallják, és csak te hallod. A gerjedés ellen viselj fejhallgatót.",
  "Microphone cleanup": "Mikrofon tisztítása",
  "AI noise removal": "MI-alapú zajszűrés",
  "Remove keyboard and mouse clicks":
    "Billentyűzet- és egérkattogás eltávolítása",
  "Noise suppression": "Zajcsökkentés",
  "Echo cancellation": "Visszhangszűrés",
  "Automatic mic volume": "Automatikus mikrofonhangerő",
  "Background noise gate": "Háttérzaj-kapu",
  "Loud mic cutoff": "Hangos mikrofon letiltása",
  "A higher gate blocks louder background sounds. Mic peaks at or above the cutoff pause your voice until it stays below the limit for ¼ second. Lower is stricter, 0 is off. Right-click a member to adjust their incoming cutoff.":
    "A magasabb zajkapu a hangosabb háttérzajt is kiszűri. Ha a mikrofon csúcsa eléri a letiltási szintet, a hangod szünetel, amíg ¼ másodpercig a határ alatt nem marad. Az alacsonyabb érték szigorúbb, a 0 kikapcsolja. Kattints jobb gombbal egy tagra, ha nála szeretnéd állítani a letiltást.",
  "Voice effect": "Hangeffekt",
  "Voice changer": "Hangváltoztató",
  None: "Nincs",
  Deep: "Mély",
  High: "Magas",
  Chipmunk: "Mókus",
  Giant: "Óriás",
  Robot: "Robot",
  Radio: "Rádió",
  Cave: "Barlang",
  Alien: "Űrlény",
  Levels: "Szintek",
  "Microphone gain": "Mikrofon erősítése",
  "Voice playback": "Beszédhangerő",
  "Soundboard level": "Hangpult szintje",
  "Stream playback": "Streamhangerő",
  "Voice mode": "Beszédmód",
  "Open mic": "Nyitott mikrofon",
  "Push to talk": "Beszéd gombnyomásra",
  "Talk key in -Sugar-": "Beszédgomb a -Sugar- ablakában",
  "Global hold key · push-to-talk mode":
    "Globális beszédgomb · gombnyomásos mód",
  Off: "Ki",
  "Letter keys work inside Sugar. Global keys work in other apps on Windows and X11 while in voice.":
    "A betűgombok a Sugarban működnek. A globális gombok hangszobában, Windowson és X11-en más alkalmazásokban is.",
  Listening: "Hallgatás",
  "Spreads friends out around you. Works best with headphones.":
    "Körülötted helyezi el a barátaidat a térben. Fejhallgatóval a legjobb.",
  "Noise suppression is off while AI noise removal does its job.":
    "A zajcsökkentés ki van kapcsolva, amíg az MI-alapú zajszűrés dolgozik.",
  "AI noise removal is unavailable. Noise suppression is used instead.":
    "Az MI-alapú zajszűrés nem érhető el. Helyette a zajcsökkentés működik.",
  "Turn on AI noise removal to filter clicks too.":
    "A kattogás szűréséhez kapcsold be az MI-alapú zajszűrést.",
  "Defaults for your next share. You can adjust them each time you choose a game, window or monitor.":
    "A következő megosztásod alapbeállításai. Minden alkalommal módosíthatod őket, amikor játékot, ablakot vagy monitort választasz.",
  "The capture source, encoder and connection determine the quality viewers receive. A higher bitrate uses more upload bandwidth for each viewer.":
    "A nézők által kapott minőség a forrástól, a kódolótól és a kapcsolattól függ. A nagyobb bitráta nézőnként több feltöltési sávszélességet használ.",
  "Join a server to choose which of its messages you hear about.":
    "Csatlakozz egy szerverhez, hogy kiválaszd, mely üzeneteiről kapj értesítést.",
  "Save settings": "Beállítások mentése",
  "Device list refreshed.": "Az eszközlista frissült.",
  Microphone: "Mikrofon",
  "Headphones or speakers": "Fejhallgató vagy hangszóró",
  "Unavailable · choose another": "Nem érhető el · válassz másikat",
  "System default": "Rendszer alapértelmezése",
  "Could not read the device list.": "Az eszközlistát nem sikerült beolvasni.",
  "Using {0} while it is connected. Pick a device to change that.":
    "Amíg csatlakoztatva van, ezt használja: {0}. Válassz eszközt, ha mást szeretnél.",
  "Your usual device is disconnected. Sugar returns to it when it is back.":
    "A megszokott eszközöd nincs csatlakoztatva. A Sugar visszavált rá, amint újra elérhető.",
  "That microphone was disconnected.": "Ez a mikrofon lecsatlakozott.",
  "That device is unavailable. Choose another one.":
    "Ez az eszköz nem érhető el. Válassz másikat.",
  "Test stopped.": "A teszt leállt.",
  "Stop test": "Teszt leállítása",
  "That output was disconnected.": "Ez a kimenet lecsatlakozott.",
  "{0}Only you hear this test. Friends in voice can't hear you until it stops.":
    "{0}Ezt a tesztet csak te hallod. A hangszobában a barátaid nem hallanak, amíg le nem áll.",
  "This is a music channel, so cleanup and effects are off. ":
    "Ez zenei csatorna, ezért a tisztítás és az effektek ki vannak kapcsolva. ",
  "Only you hear this test.": "Ezt a tesztet csak te hallod.",
  "Check microphone access or choose another device.":
    "Ellenőrizd a mikrofon-hozzáférést, vagy válassz másik eszközt.",
  "Playing two notes on the selected output.":
    "Két hang szól a kiválasztott kimeneten.",
  "Voice playback volume is zero.": "A beszédhangerő nulla.",
  "That output is unavailable. Try a different device.":
    "Ez a kimenet nem érhető el. Próbálj másik eszközt.",
  "Settings saved. Sugar changes its language the next time it starts.":
    "A beállítások mentve. A Sugar a következő indításkor vált nyelvet.",
  "Settings saved": "A beállítások mentve",
  "Could not switch devices. Check access or select System default.":
    "Az eszközváltás nem sikerült. Ellenőrizd a hozzáférést, vagy válaszd a Rendszer alapértelmezését.",
  "Global shortcut unavailable. Use the mic button.":
    "A globális billentyűparancs nem érhető el. Használd a mikrofon gombját.",
  "Microphone changed": "A mikrofon megváltozott",
  "Switched to {0}": "Átváltva erre: {0}",
  "Back to your usual audio devices":
    "Újra a megszokott hangeszközeidet használod",
  "Your usual audio device is disconnected. Using another one for now.":
    "A megszokott hangeszközöd nincs csatlakoztatva. Egyelőre egy másik működik.",
  "Microphone disconnected. Using another one.":
    "A mikrofon lecsatlakozott. Egy másik működik tovább.",
  "Microphone disconnected. Check Settings.":
    "A mikrofon lecsatlakozott. Nézd meg a Beállításokat.",
  "Be kind. No harassment, threats, hate or bullying.":
    "Légy kedves. Tilos a zaklatás, a fenyegetés, a gyűlöletkeltés és a bántalmazás.",
  "Never share sexual content that involves minors. It is illegal and must be reported to the police.":
    "Soha ne ossz meg kiskorúakat érintő szexuális tartalmat. Ez törvénytelen, és jelenteni kell a rendőrségnek.",
  "Do not share private information or intimate pictures of someone without their consent.":
    "Ne ossz meg senkiről magánjellegű adatot vagy intim képet a beleegyezése nélkül.",
  "No violent extremism, no encouraging self-harm, nothing illegal.":
    "Tilos az erőszakos szélsőségesség, az önártalmazásra buzdítás és minden törvénytelen dolog.",
  "No malware, scams or spam.": "Tilos a kártevő, a csalás és a spam.",
  "Only share what you have the right to share.":
    "Csak olyasmit ossz meg, amihez jogod van.",
  "Content that harms children": "Gyermekeknek ártó tartalom",
  "Harassment or bullying": "Zaklatás vagy bántalmazás",
  "Hate or threats": "Gyűlöletkeltés vagy fenyegetés",
  "Sexual content": "Szexuális tartalom",
  "Violence or self-harm": "Erőszak vagy önártalmazás",
  "Spam, scam or malware": "Spam, csalás vagy kártevő",
  "Private information": "Magánjellegű adat",
  "Something else": "Valami más",
  "Rules and safety": "Szabályok és biztonság",
  "Messages, files, voice and streams in Sugar come from the people in each server, not from the makers of Sugar. These rules apply everywhere:":
    "A Sugarban az üzenetek, fájlok, a beszéd és a streamek az egyes szervereken lévő emberektől származnak, nem a Sugar készítőitől. Ezek a szabályok mindenhol érvényesek:",
  "The owner and moderators of a server can remove people, and the owner can delete messages. You can also mute someone from their profile, or leave the server.":
    "A szerver tulajdonosa és moderátorai eltávolíthatnak embereket, a tulajdonos pedig üzeneteket törölhet. Te is némíthatsz valakit a profiljában, vagy kiléphetsz a szerverről.",
  "If you come across content that harms children, tell the police or a hotline in your country. Never save, screenshot or forward it, not even as proof.":
    "Ha gyermekeknek ártó tartalommal találkozol, szólj a rendőrségnek vagy az országodban működő forródrótnak. Soha ne mentsd el, ne készíts róla képernyőképet, és ne továbbítsd, még bizonyítékként sem.",
  Report: "Jelentés",
  Hotlines: "Forródrótok",
  Online: "Online",
  Privacy: "Adatvédelem",
  "Reason: {0}": "Ok: {0}",
  "About: {0}{1}": "Erről: {0}{1}",
  "Message: {0}": "Üzenet: {0}",
  "(Please describe what happened)": "(Írd le, mi történt)",
  "Do not add, forward or ask for the pictures, videos or links, not even as proof. The police or a hotline needs to know about this: inhope.org":
    "Ne csatold, ne továbbítsd és ne kérd el a képeket, videókat vagy linkeket, még bizonyítékként sem. Erről a rendőrségnek vagy egy forródrótnak kell tudnia: inhope.org",
  "Report\n{0}": "Jelentés\n{0}",
  "Sugar runs on people's own computers. The maker of Sugar cannot see, change or delete anything in a server, or find out who someone is. If you think something is illegal, report it to the police.":
    "A Sugar az emberek saját számítógépein fut. A Sugar készítője egyetlen szerveren sem lát, módosít vagy töröl semmit, és azt sem tudja kideríteni, ki kicsoda. Ha szerinted valami törvénytelen, jelentsd a rendőrségnek.",
  "About: {0}": "Erről: {0}",
  "What happened?": "Mi történt?",
  Reason: "Ok",
  Details: "Részletek",
  "Tell the police or a hotline first":
    "Először a rendőrségnek vagy egy forródrótnak szólj",
  "If a child is in danger now, call your emergency number (112 in the EU, 911 in the US). A hotline takes reports about pictures and videos, in many countries without your name.":
    "Ha egy gyermek most van veszélyben, hívd a segélyhívót (az EU-ban 112, az USA-ban 911). A forródrótok fogadják a képekről és videókról szóló bejelentéseket, sok országban név nélkül is.",
  "Never save, screenshot, attach or forward the content, not even as proof. That can be a crime too. Only describe in words where and when you saw it, and who shared it.":
    "Soha ne mentsd el, ne készíts róla képernyőképet, ne csatold és ne továbbítsd a tartalmat, még bizonyítékként sem. Ez is bűncselekmény lehet. Csak szavakkal írd le, hol és mikor láttad, és ki osztotta meg.",
  "Text only: please do not attach files or screenshots. Sugar runs on people's own computers, so its maker cannot see or delete anything there. Report anything illegal to the police.\n\n{0}":
    "Csak szöveg: kérjük, ne csatolj fájlt vagy képernyőképet. A Sugar az emberek saját számítógépein fut, ezért a készítője ott semmit sem lát, és semmit sem tud törölni. Ami törvénytelen, azt jelentsd a rendőrségnek.\n\n{0}",
  "To: {0}\n\n{1}": "Címzett: {0}\n\n{1}",
  "Report copied. Send it to {0}": "A jelentés másolva. Ide küldd: {0}",
  "Tell owner": "Szólok a tulajdonosnak",
  "Report sent to {0}.": "A jelentés elküldve neki: {0}.",
  "Not sent. The owner may be offline. Try again later.":
    "Nem ment el. Lehet, hogy a tulajdonos nincs online. Próbáld meg később.",
  Sent: "Elküldve",
  "Email Sugar": "E-mail a Sugarnak",
  Copy: "Másolás",
  "{0} owns this server and can delete messages and remove people. The report goes as a private message that includes your name.":
    "A szerver tulajdonosa {0}, aki üzeneteket törölhet és embereket távolíthat el. A jelentés privát üzenetként megy el, és a neved is benne van.",
  "To act yourself, mute the person in their profile or leave the server. An owner can delete messages and ban people.":
    "Ha te magad lépnél, némítsd az illetőt a profiljában, vagy lépj ki a szerverről. A tulajdonos üzeneteket törölhet és embereket tilthat ki.",
  "An email to Sugar is text only, so please do not attach anything. We can only answer with what you can do yourself. Your mail app opens first, so nothing is sent without you.":
    "A Sugarnak küldött e-mail csak szöveg lehet, ezért kérjük, semmit ne csatolj. Csak abban tudunk segíteni, hogy te mit tehetsz. Előbb megnyílik a leveleződ, így nélküled semmi sem megy el.",
  "If someone is in danger, call your emergency number.":
    "Ha valaki veszélyben van, hívd a segélyhívót.",
  "Where and when did you see it? Only words, no links.":
    "Hol és mikor láttad? Csak szavakkal, linkek nélkül.",
  "The Microsoft Store keeps Sugar up to date.":
    "A Sugart a Microsoft Store tartja frissen.",
  "Installed · {0} · {1}": "Telepítve · {0} · {1}",
  "Open Microsoft Store": "Microsoft Store megnyitása",
  "Install downloaded updates when Sugar quits":
    "A letöltött frissítések telepítése a Sugar bezárásakor",
  "Install and restart automatically outside rooms":
    "Automatikus telepítés és újraindítás, ha nem vagy szobában",
  "Source · Lucydev95/Sugar on GitHub. Requires both checks and downloads. Linux asks for system approval and restarts after installation. Automatic restarts wait until you leave the room.":
    "Forrás · Lucydev95/Sugar a GitHubon. Az ellenőrzés és a letöltés is szükséges hozzá. Linuxon rendszerjóváhagyást kér, és telepítés után újraindul. Az automatikus újraindítás megvárja, amíg kilépsz a szobából.",
  "Unknown package format": "Ismeretlen csomagformátum",
  "Check for updates": "Frissítések keresése",
  Username: "Felhasználónév",
  Password: "Jelszó",
  "Enter a valid TURN URL, username and password.":
    "Adj meg érvényes TURN URL-t, felhasználónevet és jelszót.",
  "Install {0} · {1} & restart": "{0} · {1} telepítése és újraindítás",
  "Install the verified package and restart Sugar":
    "Az ellenőrzött csomag telepítése és a Sugar újraindítása",
  "Putting the previous version back · Approve the Linux prompt":
    "Az előző verzió visszaállítása · Hagyd jóvá a Linux kérését",
  "Previous version not restored · Retry":
    "Az előző verzió nem állt vissza · Újra",
  "Previous version restored.": "Az előző verzió visszaállt.",
  "Downloading and verifying {0}…": "{0} letöltése és ellenőrzése…",
  "Update unavailable · Check again":
    "A frissítés nem érhető el · Ellenőrzés újra",
  "Connecting · Retry update later":
    "Kapcsolódás · Később próbáld újra a frissítést",
  "Installing {0} · Approve the Linux prompt":
    "{0} telepítése · Hagyd jóvá a Linux kérését",
  "Restarting Sugar…": "A Sugar újraindul…",
  "{0} did not start in a test · Put the old version back":
    "A(z) {0} nem indult el a teszt során · Régi verzió visszaállítása",
  "Keep Sugar open until the old version is back.":
    "Hagyd nyitva a Sugart, amíg vissza nem áll a régi verzió.",
  "Approval cancelled": "A jóváhagyás megszakítva",
  "Approval denied or no Linux authentication agent":
    "A jóváhagyást elutasították, vagy nincs linuxos hitelesítő program",
  "Install pkexec and {0} or use Download only":
    "Telepítsd a pkexec és {0} programot, vagy válaszd a Csak letöltés lehetőséget",
  "New version not installed": "Az új verzió nem települt",
  "Package verification failed": "A csomag ellenőrzése nem sikerült",
  "Check the installed version and reopen Sugar":
    "Ellenőrizd a telepített verziót, és nyisd meg újra a Sugart",
  "Package installation failed": "A csomag telepítése nem sikerült",
  "{0} · Retry": "{0} · Újra",
  "Not enough disk space · Retry": "Nincs elég hely a lemezen · Újra",
  "Update failed · Retry or use Download only":
    "A frissítés nem sikerült · Próbáld újra, vagy válaszd a Csak letöltést",
  "Install and restart Sugar?": "Telepíted és újraindítod a Sugart?",
  "Restarting stops this hosted server and disconnects everyone.":
    "Az újraindítás leállítja ezt a szervert, és mindenki lecsatlakozik.",
  "Restarting disconnects you from the room and stops sharing.":
    "Az újraindítás lecsatlakoztat a szobáról, és leállítja a megosztást.",
  "Install and restart": "Telepítés és újraindítás",
  Later: "Később",
  "Download only": "Csak letöltés",
  "Verified package saved to Downloads.":
    "Az ellenőrzött csomag a Letöltések mappába került.",
  "Updater busy. Try again.": "A frissítő foglalt. Próbáld újra.",
  "Not enough disk space for the download.":
    "Nincs elég hely a lemezen a letöltéshez.",
  "Download failed. Check Downloads or retry.":
    "A letöltés nem sikerült. Nézd meg a Letöltések mappát, vagy próbáld újra.",
  "Download failed. Retry in Network & updates.":
    "A letöltés nem sikerült. Próbáld újra a Hálózat és frissítések alatt.",
  "Finishing the current check…": "A folyamatban lévő ellenőrzés befejezése…",
  "Update in progress. Please wait.": "Frissítés folyamatban. Kis türelmet.",
  "Checking GitHub…": "GitHub ellenőrzése…",
  "Unknown package format. Choose the correct installer on GitHub.":
    "Ismeretlen csomagformátum. Válaszd ki a megfelelő telepítőt a GitHubon.",
  "Update available · {0} · {1}": "Frissítés érhető el · {0} · {1}",
  "Up to date · {0} · {1}": "Naprakész · {0} · {1}",
  "Download {0} · {1}": "Letöltés: {0} · {1}",
  "Downloading and verifying…": "Letöltés és ellenőrzés…",
  "Verified. Open the installer from Downloads.":
    "Ellenőrizve. Nyisd meg a telepítőt a Letöltések mappából.",
  "Download failed. Check Downloads for an existing file or retry.":
    "A letöltés nem sikerült. Nézd meg, van-e már ilyen fájl a Letöltések mappában, vagy próbáld újra.",
  "Update {0} · {1} · on exit": "Frissítés: {0} · {1} · kilépéskor",
  "Update postponed. Change automatic updates in Settings.":
    "A frissítés elhalasztva. Az automatikus frissítést a Beállításokban módosíthatod.",
  "Click to postpone until the next check":
    "Kattints, ha a következő ellenőrzésig elhalasztanád",
  "Not enough disk space for the update.":
    "Nincs elég hely a lemezen a frissítéshez.",
  "Automatic update failed. Retry in Network & updates.":
    "Az automatikus frissítés nem sikerült. Próbáld újra a Hálózat és frissítések alatt.",
  "Download verified {0}": "Ellenőrzött letöltés: {0}",
  "Could not reach GitHub. Try again later.":
    "A GitHub nem érhető el. Próbáld meg később.",
  "Live performance": "Élő teljesítményadatok",
  "Measuring…": "Mérés…",
  "App CPU {0}   ·   GPU {1}   ·   Video encode {2}":
    "Alkalmazás CPU {0}   ·   GPU {1}   ·   Videókódolás {2}",
  "{0} · {1} Mbps target": "{0} · cél: {1} Mbps",
  Good: "Jó",
  Fair: "Közepes",
  Weak: "Gyenge",
  "{0} · {1} · RTT {2} · Loss, last 5 s {3}":
    "{0} · {1} · RTT {2} · Veszteség, utolsó 5 mp: {3}",
  "Via host": "A hoszton át",
  Direct: "Közvetlen",
  Connecting: "Kapcsolódás",
  Measuring: "Mérés",
  "↑ {0} Mbps   ↓ {1} Mbps": "↑ {0} Mbps   ↓ {1} Mbps",
  "Measuring encoder": "Kódoló mérése",
  "Viewer · {0}": "Néző · {0}",
  " · {0} frames dropped": " · {0} eldobott képkocka",
  Waiting: "Várakozás",
  "Decoder · {0} · {1} frames dropped": "Dekóder · {0} · {1} eldobott képkocka",
  "Waiting for a peer to join.": "Várakozás, hogy valaki csatlakozzon.",
  "over 4 seconds": "több mint 4 másodperc",
  "{0} connection to the host, {1}": "{0} kapcsolat a hoszttal, {1}",
  "{0} connection{1}, {2}{3}": "{0} kapcsolat{1}, {2}{3}",
  " through the host": " a hoszton keresztül",
  " through your TURN relay": " a TURN-közvetítődön keresztül",
  ", {0}% lost": ", {0}% veszteség",
  "No connection for voice or streams. Chat goes through the host":
    "Nincs beszéd- és streamkapcsolat. A csevegés a hoszton keresztül megy",
  "Measuring the connection": "A kapcsolat mérése",
  " hosted": " hosted",
  "No computer was found at the invite's address. Check the invite for typing mistakes, and that you are online.":
    "A meghívóban szereplő címen nem található számítógép. Nézd meg, nincs-e elírás a meghívóban, és hogy van-e interneted.",
  "The host's computer answered, but no server is open on that port. Ask the host if Sugar is still hosting.":
    "A hoszt számítógépe válaszolt, de azon a porton nincs nyitott szerver. Kérdezd meg a hosztot, hogy fut-e még a Sugar.",
  "The host did not answer. Its computer may be off, or a firewall or router may be blocking the port. An internet invite avoids most router problems.":
    "A hoszt nem válaszolt. Lehet, hogy ki van kapcsolva a gépe, vagy tűzfal vagy router blokkolja a portot. Az internetes meghívó a legtöbb routergondot elkerüli.",
  "This computer can't reach the host's network. Check that you are online, or on the same VPN or home network as the host.":
    "Ez a számítógép nem éri el a hoszt hálózatát. Nézd meg, hogy van-e interneted, vagy hogy ugyanazon a VPN-en vagy otthoni hálózaton vagy-e, mint a hoszt.",
  "The server at that address is not the one in this invite. Ask the host for a new invite.":
    "Azon a címen nem az a szerver van, amelyikhez a meghívó szól. Kérj új meghívót a hoszttól.",
  "Something other than Sugar answered at that address. Check the port in the invite.":
    "Azon a címen nem a Sugar válaszolt. Ellenőrizd a portot a meghívóban.",
  "The host did not accept this invite. It may have expired, been used up or been revoked. A very old version of Sugar can cause this too.":
    "A hoszt nem fogadta el ezt a meghívót. Lehet, hogy lejárt, elfogyott vagy visszavonták. Nagyon régi Sugar is okozhatja.",
  "The host answered but did not let you in within 12 seconds. It may be overloaded. Try again.":
    "A hoszt válaszolt, de 12 másodpercen belül nem engedett be. Lehet, hogy túlterhelt. Próbáld újra.",
  "The connection was closed before it was ready. Ask the host if Sugar is still hosting, then try again.":
    "A kapcsolat bezárult, mielőtt elkészült volna. Kérdezd meg a hosztot, hogy fut-e még a Sugar, aztán próbáld újra.",
  "The connection to the host was lost. The host may have stopped, or one of you lost the network.":
    "Megszakadt a kapcsolat a hoszttal. Lehet, hogy leállt, vagy valamelyikőtöknél elment a hálózat.",
  "Disconnected. {0}": "Lecsatlakozva. {0}",
  "Check the invite, host and firewall.":
    "Ellenőrizd a meghívót, a hosztot és a tűzfalat.",
  Internet: "Internet",
  "Direct traffic (UDP)": "Közvetlen forgalom (UDP)",
  "Your router": "A routered",
  "Your TURN relay": "A TURN-közvetítőd",
  "Internet invites": "Internetes meghívók",
  "Your server": "A szervered",
  "Connection to the host": "Kapcsolat a hoszttal",
  "Connections to people": "Kapcsolat a többiekkel",
  "Checking…": "Ellenőrzés…",
  "Could not tell. {0} needs a working internet connection.":
    "Nem lehet megmondani. Működő internetkapcsolat kell hozzá: {0}.",
  "You are online.": "Van internetkapcsolatod.",
  "You are online, but github.com did not answer.":
    "Van interneted, de a github.com nem válaszolt.",
  "Sugar's update checks may not work. Voice and chat don't need it.":
    "Lehet, hogy a Sugar frissítéskeresése nem működik. A beszédhez és a csevegéshez nem kell.",
  "This computer is not connected to a network.":
    "Ez a számítógép nem csatlakozik hálózathoz.",
  "Connect to Wi-Fi or plug in a network cable, then check again.":
    "Csatlakozz Wi-Fihez, vagy dugj be egy hálózati kábelt, aztán ellenőrizd újra.",
  "You seem to be offline. Internet addresses could not be looked up.":
    "Úgy tűnik, nincs interneted. Az internetcímeket nem sikerült lekérdezni.",
  "Open a website to compare. If that fails too, restart your router. People on your own network can still join you with a direct invite.":
    "Összehasonlításul nyiss meg egy weboldalt. Ha az sem megy, indítsd újra a routert. A saját hálózatodról közvetlen meghívóval továbbra is csatlakozhatnak hozzád.",
  "You seem to be offline. Nothing on the internet answered.":
    "Úgy tűnik, nincs interneted. Semmi sem válaszolt az interneten.",
  "Open a website to compare. If websites work, a firewall is stopping Sugar. Allow Sugar in it.":
    "Összehasonlításul nyiss meg egy weboldalt. Ha a weboldalak működnek, egy tűzfal állítja meg a Sugart. Engedélyezd benne a Sugart.",
  "Works. Voice and streams can travel directly.":
    "Működik. A beszéd és a streamek közvetlenül mehetnek.",
  "This check": "Ehhez az ellenőrzéshez",
  "Blocked on this computer. The system refused to send it.":
    "Ezen a számítógépen le van tiltva. A rendszer nem engedte elküldeni.",
  "Allow Sugar in this computer's firewall or security software.":
    "Engedélyezd a Sugart a számítógép tűzfalában vagy biztonsági programjában.",
  "Blocked. Other traffic works, but two separate servers got no answer this way.":
    "Le van tiltva. A többi forgalom működik, de két külön szerver így nem kapott választ.",
  "This is common on work, school and hotel networks. Sugar sends voice and streams through the host instead, which adds delay. A TURN relay over TLS or another network can help.":
    "Munkahelyi, iskolai és szállodai hálózatokon ez gyakori. A Sugar ilyenkor a hoszton keresztül küldi a beszédet és a streameket, ami késleltetést okoz. Segíthet egy TLS-t használó TURN-közvetítő vagy egy másik hálózat.",
  "Could not tell. A test server could not be found.":
    "Nem lehet megmondani. Nem található tesztszerver.",
  "Try again in a minute.": "Próbáld újra egy perc múlva.",
  "No router is changing your address. Direct connections should work, unless a firewall blocks them.":
    "Egyetlen router sem módosítja a címedet. A közvetlen kapcsolatoknak működniük kell, hacsak tűzfal nem tiltja őket.",
  "Friendly to direct connections. Most people can connect to you directly.":
    "Barátságos a közvetlen kapcsolatokkal. A legtöbben közvetlenül tudnak hozzád kapcsolódni.",
  "Strict. It uses a different port for every connection, so some people can't connect to you directly.":
    "Szigorú. Minden kapcsolathoz más portot használ, ezért néhányan nem tudnak közvetlenül hozzád kapcsolódni.",
  "Sugar goes through the host for them. If calls lag, try another network, turn off a VPN, or set up a TURN relay.":
    "Náluk a Sugar a hoszton keresztül megy. Ha akadoznak a hívások, próbálj másik hálózatot, kapcsold ki a VPN-t, vagy állíts be TURN-közvetítőt.",
  "Not set up. This is optional, and most people don't need it.":
    "Nincs beállítva. Nem kötelező, és a legtöbb embernek nem kell.",
  "Works. It accepted your login.": "Működik. Elfogadta a bejelentkezésedet.",
  "It answered but refused your login.":
    "Válaszolt, de elutasította a bejelentkezésedet.",
  "Check the username and password under Network & updates.":
    "Ellenőrizd a felhasználónevet és a jelszót a Hálózat és frissítések alatt.",
  "Sugar could not use these relay settings.":
    "A Sugar nem tudta használni ezeket a közvetítőbeállításokat.",
  "Check the TURN URL under Network & updates.":
    "Ellenőrizd a TURN URL-t a Hálózat és frissítések alatt.",
  "It did not answer, but you also seem to be offline.":
    "Nem válaszolt, de úgy tűnik, interneted sincs.",
  "It did not answer. The address may be wrong, the relay may be off, or a firewall may block it.":
    "Nem válaszolt. Lehet, hogy rossz a cím, ki van kapcsolva a közvetítő, vagy tűzfal tiltja.",
  "Check the TURN URL. If the relay supports TLS, a turns: address gets through more firewalls.":
    "Ellenőrizd a TURN URL-t. Ha a közvetítő tudja a TLS-t, egy turns: kezdetű cím több tűzfalon átjut.",
  "Works. All relays for internet invites answered.":
    "Működik. Az internetes meghívók összes közvetítője válaszolt.",
  "Works. {0} of {1} relays for internet invites answered.":
    "Működik. Az internetes meghívók {1} közvetítőjéből {0} válaszolt.",
  "Invites from hosts that use another relay may not connect.":
    "Lehet, hogy a másik közvetítőt használó hosztok meghívói nem működnek.",
  "Something on this network is opening encrypted traffic, so internet invites can't connect.":
    "Ezen a hálózaton valami kibontja a titkosított forgalmat, ezért az internetes meghívók nem tudnak kapcsolódni.",
  "Security software or a work or school network can do this. Try another network.":
    "Biztonsági program, munkahelyi vagy iskolai hálózat okozhat ilyet. Próbálj másik hálózatot.",
  "Reaching the relays": "A közvetítők eléréséhez",
  "Internet invites won't work right now. You are online, but no relay answered.":
    "Az internetes meghívók most nem működnek. Van interneted, de egy közvetítő sem válaszolt.",
  "A firewall is probably blocking them, or the service is down. Try another network, or use a direct invite.":
    "Valószínűleg tűzfal tiltja őket, vagy nem működik a szolgáltatás. Próbálj másik hálózatot, vagy használj közvetlen meghívót.",
  "Works. This can help direct connections.":
    "Működik. Ez segítheti a közvetlen kapcsolatokat.",
  "Your network doesn't offer it. That is common, and Sugar works without it.":
    "A hálózatod nem kínálja. Ez gyakori, a Sugar nélküle is működik.",
  "You have an IPv6 address, but it didn't get an answer. Sugar works without it.":
    "Van IPv6-címed, de nem kapott választ. A Sugar nélküle is működik.",
  "Your server is not answering on port {0}.":
    "A szervered nem válaszol a(z) {0} porton.",
  "Stop hosting and open the server again.":
    "Állítsd le a hosztolást, és nyisd meg újra a szervert.",
  "Your server is running, but this computer has no network address for others to join.":
    "A szervered fut, de ennek a gépnek nincs olyan hálózati címe, amelyen mások csatlakozhatnának.",
  "Connect to a network, or people can't reach you.":
    "Csatlakozz egy hálózathoz, különben senki sem ér el.",
  "Your server is running, but your own network address did not answer on port {0}.":
    "A szervered fut, de a saját hálózati címed nem válaszolt a(z) {0} porton.",
  "Allow Sugar in this computer's firewall. Internet invites can still work.":
    "Engedélyezd a Sugart a számítógép tűzfalában. Az internetes meghívók így is működhetnek.",
  "Your server is running on port {0}. Addresses on your own network or VPN: {1}.":
    "A szervered a(z) {0} porton fut. Címek a saját hálózatodon vagy VPN-eden: {1}.",
  "This can't show if your router lets people in from outside. Internet invites don't need that.":
    "Ez nem mutatja meg, hogy a routered beenged-e kívülről embereket. Az internetes meghívókhoz ez nem kell.",
  "Could not measure it. The host may use an older version of Sugar.":
    "Nem sikerült megmérni. Lehet, hogy a hoszt régebbi Sugart használ.",
  "Good, {0} ms.": "Jó, {0} ms.",
  "Fair, {0} ms. Chat may lag a little.":
    "Közepes, {0} ms. A csevegés kicsit késhet.",
  "Slow, {0} ms. Chat and joining may lag.":
    "Lassú, {0} ms. A csevegés és a csatlakozás késhet.",
  "Use a cable instead of Wi-Fi if you can, and pause large downloads.":
    "Ha tudsz, használj kábelt Wi-Fi helyett, és szüneteltesd a nagy letöltéseket.",
  "Not everyone has a working voice and stream connection to you.":
    "Nem mindenkinek van működő beszéd- és streamkapcsolata veled.",
  "Some connections are weak.": "Néhány kapcsolat gyenge.",
  "Working. Some people connect through the host, which adds delay.":
    "Működik. Néhányan a hoszton keresztül kapcsolódnak, ami késleltetést okoz.",
  "Some connections are still being set up.": "Néhány kapcsolat még épül.",
  "Everyone has a direct or relayed connection to you.":
    "Mindenkinek közvetlen vagy közvetítőn át menő kapcsolata van veled.",
  "Only some are weak, so the cause may be on their side.":
    "Csak néhány gyenge, ezért az ok az ő oldalukon is lehet.",
  "Checking your connection…": "A kapcsolatod ellenőrzése…",
  "You seem to be offline, so most checks could not finish.":
    "Úgy tűnik, nincs interneted, ezért a legtöbb ellenőrzés nem fejeződött be.",
  "Your server is not answering, so nobody can join it.":
    "A szervered nem válaszol, ezért senki sem tud csatlakozni hozzá.",
  "Direct traffic is blocked here. Your TURN relay can carry voice and streams instead.":
    "A közvetlen forgalom itt le van tiltva. A beszédet és a streameket a TURN-közvetítőd viheti helyette.",
  "You are online, but direct traffic is blocked. Voice and streams go through the host.":
    "Van interneted, de a közvetlen forgalom le van tiltva. A beszéd és a streamek a hoszton keresztül mennek.",
  "You are online, but internet invites won't work on this network.":
    "Van interneted, de az internetes meghívók ezen a hálózaton nem működnek.",
  "Your connection works, but your TURN relay doesn't.":
    "A kapcsolatod működik, de a TURN-közvetítőd nem.",
  "Your connection to the host is slow.": "Lassú a kapcsolatod a hoszttal.",
  "Your network looks fine, but some connections to people are weak.":
    "A hálózatod rendben van, de néhány emberrel gyenge a kapcsolatod.",
  "Your connection works. Your router is strict, so some calls go through the host.":
    "A kapcsolatod működik. A routered szigorú, ezért néhány hívás a hoszton keresztül megy.",
  "Something needs attention. See below.":
    "Valamire oda kell figyelni. Lásd lent.",
  "No problems found, but some checks could not finish.":
    "Nincs talált hiba, de néhány ellenőrzés nem fejeződött be.",
  "Your connection looks good.": "A kapcsolatod rendben van.",
  Checking: "Ellenőrzés",
  "Worth knowing": "Jó tudni",
  Problem: "Hiba",
  "Could not tell": "Nem lehet megmondani",
  "Not needed": "Nem kell",
  "Collecting details…": "Adatok összegyűjtése…",
  "The report could not be made. Try again.":
    "A jelentést nem sikerült elkészíteni. Próbáld újra.",
  "This is the whole report. Names, addresses, invites, messages and passwords are left out. Sugar does not send it anywhere.":
    "Ez a teljes jelentés. A nevek, címek, meghívók, üzenetek és jelszavak nincsenek benne. A Sugar sehová sem küldi el.",
  "Run Check my connection first to include its results.":
    "Ha az eredményeit is szeretnéd benne látni, előbb futtasd a Kapcsolatom ellenőrzését.",
  "Report text": "Jelentés szövege",
  "Connection help": "Segítség a kapcsolathoz",
  "The check contacts github.com, the STUN servers stun.l.google.com and stun.cloudflare.com, the four Iroh relays used for internet invites, and your TURN relay if you set one. They can see your IP address. It only runs when you press the button. The report stays on this computer.":
    "Az ellenőrzés a következőket éri el: github.com, a stun.l.google.com és a stun.cloudflare.com STUN-szerver, az internetes meghívókhoz használt négy Iroh-közvetítő, és a TURN-közvetítőd, ha beállítottál egyet. Ők láthatják az IP-címedet. Csak akkor fut, ha megnyomod a gombot. A jelentés ezen a számítógépen marad.",
  "Check my connection": "Kapcsolatom ellenőrzése",
  "The check could not finish. Try again.":
    "Az ellenőrzés nem fejeződött be. Próbáld újra.",
  "Share your screen": "Képernyő megosztása",
  Monitors: "Monitorok",
  "Games & windows": "Játékok és ablakok",
  "Filter by title": "Szűrés cím szerint",
  Refresh: "Frissítés",
  "Stream audio": "A stream hangja",
  "Off · video only": "Ki · csak videó",
  "All computer audio · includes calls and alerts":
    "A gép összes hangja · hívásokkal és jelzésekkel együtt",
  "Selected window process only · Windows 11":
    "Csak a kiválasztott ablak folyamata · Windows 11",
  "App · {0}": "Alkalmazás · {0}",
  "Select a source": "Válassz forrást",
  "All system sounds will be shared, including other apps and voice calls.":
    "Minden rendszerhang megosztásra kerül, a többi alkalmazás és a hanghívások is.",
  "Select a game window. Audio includes its entire process tree.":
    "Válassz egy játékablakot. A hang a teljes folyamatfáját tartalmazza.",
  "Only this playing application stream is shared.":
    "Csak ennek a lejátszó alkalmazásnak a hangja kerül megosztásra.",
  "This separate audio input stays live even when your voice mic is muted.":
    "Ez a külön hangbemenet akkor is élő marad, ha némítva van a mikrofonod.",
  "Everyone on this server can watch. Audio stays off unless selected.":
    "Ezen a szerveren mindenki nézheti. A hang ki van kapcsolva, hacsak ki nem választod.",
  " Members see a small preview before they join.":
    " A tagok egy kis előnézetet látnak, mielőtt csatlakoznak.",
  "Input · {0}": "Bemenet · {0}",
  "Device {0}": "{0}. eszköz",
  "Open the game in windowed or borderless mode. Keep it visible and refresh the list.":
    "Nyisd meg a játékot ablakos vagy keret nélküli módban. Hagyd látható helyen, és frissítsd a listát.",
  "A monitor shares everything visible on it, including notifications.":
    "A monitor megosztásakor minden látszik rajta, az értesítések is.",
  "Looking for sources…": "Források keresése…",
  "Share {0}": "Megosztás: {0}",
  "Detected game": "Felismert játék",
  "No matching windows.": "Nincs egyező ablak.",
  "No windows available. Try Refresh or share the monitor.":
    "Nincs elérhető ablak. Próbáld a Frissítést, vagy oszd meg a monitort.",
  "No monitors available. Check screen recording permissions.":
    "Nincs elérhető monitor. Ellenőrizd a képernyőfelvételi engedélyt.",
  "Choose a game window": "Válassz egy játékablakot",
  "No stream audio": "Nincs hangja a streamnek",
  "Capture ended": "A felvétel véget ért",
  "Stream audio disconnected. Video is still live.":
    "A stream hangja megszakadt. A videó továbbra is élő.",
  "Source below your target. Check viewer playback stats.":
    "A forrás a célérték alatt van. Nézd meg a nézők lejátszási adatait.",
  "Could not share with audio. Check the input or choose video only.":
    "Hanggal nem sikerült megosztani. Ellenőrizd a bemenetet, vagy válaszd a csak videót.",
  "Capture unavailable. Check the window and screen recording permissions.":
    "A felvétel nem érhető el. Ellenőrizd az ablakot és a képernyőfelvételi engedélyt.",
  "Gaming shortcuts unavailable": "A játékos billentyűparancsok nem érhetők el",
  "Global talk key unavailable": "A globális beszédgomb nem érhető el",
  "Sound library unavailable": "A hangtár nem érhető el",
  "Clip unavailable": "A klip nem érhető el",
  PiP: "PiP",
  "Picture-in-picture unavailable. Wait for video and try again.":
    "A kép a képben mód nem érhető el. Várd meg a videót, és próbáld újra.",
  "Picture-in-picture": "Kép a képben",
  "{0} · Camera": "{0} · Kamera",
  You: "Te",
  "Unable to open the camera. Check device permissions.":
    "A kamerát nem sikerült megnyitni. Ellenőrizd az eszközengedélyeket.",
  "Voice off": "Hang ki",
  "Application audio unavailable. No system audio substituted.":
    "Az alkalmazás hangja nem érhető el. A rendszerhang nem lép a helyébe.",
  Gaming: "Játék",
  "Overlay works best in windowed or borderless games. Global talk, soundboard keys and the noise gate are in Voice settings.":
    "Az átfedés ablakos vagy keret nélküli játékokban működik a legjobban. A globális beszédgomb, a hangpult gombjai és a zajkapu a Hang beállításainál vannak.",
  "Webcam · visible to everyone in this server":
    "Webkamera · ezen a szerveren mindenki látja",
  "Default camera": "Alapértelmezett kamera",
  "Camera {0}": "{0}. kamera",
  "Recording & instant replay": "Felvétel és azonnali visszajátszás",
  "Only your own shared screen and its stream audio. Everyone must agree before capture. Changes in membership discard unsaved video. Replay keeps only the length you choose, in memory. Recordings save at 512 MiB. Files go to Videos/Sugar.":
    "Csak a saját megosztott képernyőd és a stream hangja. A felvétel előtt mindenkinek bele kell egyeznie. Ha változnak a jelenlévők, a mentetlen videó elvész. A visszajátszás csak a beállított hosszt tartja meg, a memóriában. A felvételek 512 MiB-nál mentődnek. A fájlok a Videók/Sugar mappába kerülnek.",
  "Share a screen or window first.":
    "Előbb ossz meg egy képernyőt vagy ablakot.",
  "Use the consent bar above chat.":
    "Használd a csevegés fölötti hozzájárulási sávot.",
  "Waiting for consent · {0} remaining":
    "Várakozás a hozzájárulásra · {0} hátravan",
  "● Replay enabled": "● Visszajátszás bekapcsolva",
  "Last {0} seconds": "Utolsó {0} másodperc",
  "● Recording your share": "● A megosztásod felvétele folyik",
  "{0} · Replay shared screen and stream audio?":
    "{0} · Engeded a megosztott képernyő és a stream hangjának visszajátszását?",
  "{0} · Record shared screen and stream audio?":
    "{0} · Engeded a megosztott képernyő és a stream hangjának felvételét?",
  "Keeps the last {0} seconds.{1}": "Az utolsó {0} másodpercet tartja meg.{1}",
  " Clips may be posted to this server.":
    " Klipek kerülhetnek ki erre a szerverre.",
  "Consent active": "Hozzájárulás érvényben",
  "Consent declined or withdrawn. Unsaved capture discarded.":
    "A hozzájárulást megtagadták vagy visszavonták. A mentetlen felvétel törölve.",
  "Saving recording at the 512 MiB memory limit.":
    "A felvétel mentése, mert elérte az 512 MiB-os memóriakorlátot.",
  "Recording failed.": "A felvétel nem sikerült.",
  "Recorder unavailable.": "A felvevő nem érhető el.",
  "Saved to {0}": "Mentve ide: {0}",
  "Could not save recording. Check space and Videos folder permissions.":
    "A felvételt nem sikerült menteni. Ellenőrizd a szabad helyet és a Videók mappa engedélyeit.",
  "That is not a Sugar theme.": "Ez nem Sugar-téma.",
  "This theme has parts Sugar does not know. It was not added.":
    "Ebben a témában olyan részek vannak, amelyeket a Sugar nem ismer. Nem került be.",
  "This theme has no name.": "Ennek a témának nincs neve.",
  "This theme has a color Sugar cannot read.":
    "Ebben a témában olyan szín van, amelyet a Sugar nem tud beolvasni.",
  "This theme has a number Sugar cannot read.":
    "Ebben a témában olyan szám van, amelyet a Sugar nem tud beolvasni.",
  "This theme has a setting Sugar cannot read.":
    "Ebben a témában olyan beállítás van, amelyet a Sugar nem tud beolvasni.",
  "Paste a theme first.": "Előbb illessz be egy témát.",
  "That is too long to be a theme.": "Ez túl hosszú ahhoz, hogy téma legyen.",
  "Sugar has no space left on this device for your picture. Remove your picture from another server, or use a built-in wallpaper.":
    "A Sugarnak ezen az eszközön nem maradt helye a képednek. Távolítsd el a képedet egy másik szerverről, vagy használj beépített háttérképet.",
  Lagoon: "Lagúna",
  Glacier: "Gleccser",
  Reef: "Zátony",
  Evil: "Gonosz",
  Ember: "Parázs",
  Auto: "Automatikus",
  "Automatic {0}": "Automatikus: {0}",
  Campfire: "Tábortűz",
  "Quiet text": "Halvány szöveg",
  "This is how messages look.": "Így néznek ki az üzenetek.",
  "Write here": "Írj ide",
  Button: "Gomb",
  Theme: "Téma",
  Accent: "Kiemelőszín",
  "Panel tint": "Panelárnyalat",
  "Colors, corners and text size": "Színek, sarkok és szövegméret",
  Background: "Háttér",
  "Message area": "Üzenetterület",
  Text: "Szöveg",
  "Auto works a color out from the accent and panel tint.":
    "Az Automatikus a kiemelőszínből és a panelárnyalatból számol színt.",
  "Corner roundness": "Sarkok lekerekítése",
  "Text size": "Szövegméret",
  "Save and share themes": "Témák mentése és megosztása",
  "Theme name": "Téma neve",
  "Midnight tide": "Éjféli dagály",
  "Save theme": "Téma mentése",
  Rename: "Átnevezés",
  Delete: "Törlés",
  "Theme from a friend": "Egy baráttól kapott téma",
  "Paste theme text here": "Illeszd be ide a téma szövegét",
  "Open a file": "Fájl megnyitása",
  "My theme": "Saját témám",
  "Sugar has no space left on this device. Delete a theme first.":
    "A Sugarnak nem maradt helye ezen az eszközön. Előbb törölj egy témát.",
  "Give the theme a name first.": "Előbb adj nevet a témának.",
  "A built-in theme uses that name. Pick another.":
    "Ezt a nevet már egy beépített téma használja. Válassz másikat.",
  "You have {0} themes. Delete one first.":
    "Már {0} témád van. Előbb törölj egyet.",
  "{0}Save settings to keep using it.":
    "{0}Mentsd a beállításokat, ha meg szeretnéd tartani.",
  "Theme replaced. ": "A téma lecserélve. ",
  "Theme saved. ": "A téma mentve. ",
  "You already have a theme with that name.": "Már van ilyen nevű témád.",
  "Theme renamed.": "A téma átnevezve.",
  "Really delete?": "Tényleg törlöd?",
  "Theme deleted.": "A téma törölve.",
  "Added “{0}”. Save settings to keep using it.":
    "Hozzáadva: „{0}”. Mentsd a beállításokat, ha meg szeretnéd tartani.",
  "Replace theme": "Téma lecserélése",
  "Glass and layout": "Üveghatás és elrendezés",
  "Panel transparency": "Panelek átlátszósága",
  Spacing: "Térköz",
  Compact: "Tömör",
  Spacious: "Tágas",
  "Server wallpaper": "Szerver háttérképe",
  "Show wallpaper": "Háttérkép megjelenítése",
  "Behind the whole room": "Az egész szoba mögött",
  "Behind messages only": "Csak az üzenetek mögött",
  Hidden: "Rejtve",
  Dim: "Sötétítés",
  Blur: "Elmosás",
  "Wallpaper for this server": "Háttérkép ehhez a szerverhez",
  Server: "Szerver",
  "My picture": "Saját képem",
  "Join or host a server to pick a wallpaper for it.":
    "A háttérkép kiválasztásához csatlakozz egy szerverhez, vagy hosztolj egyet.",
  "Processing…": "Feldolgozás…",
  "Only you see this picture. It stays on this device.":
    "Ezt a képet csak te látod. Ezen az eszközön marad.",
  "Sugar cannot open that picture. Try another one.":
    "A Sugar nem tudja megnyitni ezt a képet. Próbálj másikat.",
  Accessibility: "Akadálymentesség",
  "Reduce motion": "Kevesebb mozgás",
  "Follow system": "A rendszer szerint",
  "On · no animations": "Be · nincs animáció",
  "Off · always animate": "Ki · mindig van animáció",
  "High contrast": "Nagy kontraszt",
  "Larger text": "Nagyobb szöveg",
  "Reduce transparency": "Kevesebb átlátszóság",
  "Always outline the focused control":
    "A kijelölt elem mindig legyen körvonalazva",
  "Mark states without color": "Állapotok jelölése szín nélkül is",
  "Marks add words, lines and underlines for who is talking, muted, unread and selected.":
    "A jelölések szavakkal, vonalakkal és aláhúzással mutatják, ki beszél, ki van némítva, mi olvasatlan és mi van kijelölve.",
  "Gaming and controller": "Játék és kontroller",
  "Your look is saved on this device. Gaming mode keeps the voice controls and streams visible.":
    "A megjelenésed ezen az eszközön mentődik. Játék módban a hangvezérlők és a streamek láthatók maradnak.",
  "Accent text": "Kiemelt szöveg",
  "the panels": "a panelek",
  "the message area": "az üzenetterület",
  "{0} is hard to read on {1}.": "{0}: nehezen olvasható itt: {1}.",
  "{0} Try a lighter or darker color.":
    "{0} Próbálj világosabb vagy sötétebb színt.",
  "OLED black": "OLED-fekete",
  "high contrast": "nagy kontraszt",
  "reduced transparency": "kevesebb átlátszóság",
  "gaming mode": "játék mód",
  "Wallpaper is off while {0} is on.":
    "A háttérkép ki van kapcsolva, amíg ez be van kapcsolva: {0}.",
  "Gaming mode on · click to exit or manage camera":
    "Játék mód be · kattints a kilépéshez vagy a kamerához",
  "Gaming tools": "Játékeszközök",
  Connected: "Kapcsolódva",
  "Join {0}": "Csatlakozás: {0}",
  " · Music quality (stereo)": " · Zenei minőség (sztereó)",
  "Local message storage full": "Megtelt a helyi üzenettár",
  "Friends{0}": "Barátok{0}",
  Offline: "Offline",
  "Waiting for peer connection": "Várakozás a kapcsolatra",
  "Private message from {0}": "Privát üzenet tőle: {0}",
  "Friends & messages": "Barátok és üzenetek",
  "Select someone in Members to add a friend or start a private conversation.":
    "Válassz valakit a Tagok közül, ha barátnak jelölnéd vagy privátban írnál neki.",
  Request: "Jelölés",
  Friend: "Barát",
  Chat: "Csevegés",
  "Cancel request": "Jelölés visszavonása",
  Decline: "Elutasítás",
  "Remove friend": "Barát törlése",
  "Mention in #{0}": "Megemlítés itt: #{0}",
  "On this device · this session": "Ezen az eszközön · ebben a munkamenetben",
  "Voice volume": "Beszéd hangereje",
  "Stream volume": "Stream hangereje",
  "Loud voice cutoff": "Hangos beszéd letiltása",
  "Only affects what you hear from this person. Lower to block quieter peaks. Set to 0 to disable.":
    "Csak azt befolyásolja, amit te hallasz tőle. Lejjebb véve a halkabb csúcsokat is letiltja. A 0 kikapcsolja.",
  "Copy member ID": "Tagazonosító másolása",
  "Accept friend": "Jelölés elfogadása",
  "Add friend": "Barátnak jelölés",
  "Server role": "Rang a szerveren",
  "Private messages": "Privát üzenetek",
  "{0} · Private": "{0} · Privát",
  "Only the two peers receive these messages. History stays on this device.":
    "Ezeket az üzeneteket csak ti ketten kapjátok meg. Az előzmények ezen az eszközön maradnak.",
  "Offline. Rejoin the same server to chat.":
    "Offline. A csevegéshez csatlakozzatok ugyanahhoz a szerverhez.",
  "Message {0}": "Üzenet neki: {0}",
  "Send privately": "Küldés privátban",
  "Private message not sent.": "A privát üzenet nem ment el.",
  "Enter your friend’s code from a separate call":
    "Add meg a barátod kódját, amit egy külön hívásban mondott el",
  "Trust verified change": "Ellenőrzött változás elfogadása",
  "Codes do not match.": "A kódok nem egyeznek.",
  "Verified. Rejoin to connect using this key.":
    "Ellenőrizve. Csatlakozz újra ezzel a kulccsal.",
  "Key changed. Sending blocked. Verify the new code with your friend by another method. {0}":
    "A kulcs megváltozott. A küldés le van tiltva. Más úton egyeztesd az új kódot a barátoddal. {0}",
  "End-to-end encrypted · Compare this code with your friend · {0}":
    "Végpontok közötti titkosítás · Hasonlítsd össze ezt a kódot a barátodéval · {0}",
  "Waiting for encrypted chat · both peers need 0.8":
    "Várakozás a titkosított csevegésre · mindkettőtöknek 0.8 vagy újabb kell",
  "Choose a picture": "Válassz egy képet",
  "Image is too detailed. Try another picture.":
    "A kép túl részletes. Próbálj másikat.",
  Ready: "Kész",
  "My profile": "Profilom",
  "What are you up to?": "Mit csinálsz éppen?",
  "Local server identity": "Helyi szerverazonosító",
  "Custom status": "Egyéni állapot",
  "Profile picture": "Profilkép",
  "Profile banner": "Profilborító",
  "Remove avatar": "Profilkép eltávolítása",
  "Remove banner": "Borító eltávolítása",
  "Save profile": "Profil mentése",
  "Create text channel": "Szöveges csatorna létrehozása",
  "Create voice channel": "Hangcsatorna létrehozása",
  "Server settings": "Szerverbeállítások",
  "Moderators can create channels and pin messages. Readers can listen, talk and read, but cannot post, react or upload shared artwork. The owner assigns roles from member profiles.":
    "A moderátorok csatornákat hozhatnak létre és üzeneteket tűzhetnek ki. Az olvasók hallgathatnak, beszélhetnek és olvashatnak, de nem írhatnak, nem reagálhatnak, és nem tölthetnek fel közös képeket. A rangokat a tulajdonos adja a tagok profiljában.",
  "Channel name": "Csatorna neve",
  "Use a new short name with letters, numbers or dashes.":
    "Használj új, rövid nevet betűkből, számokból vagy kötőjelekből.",
  "Replying to {0} · {1}": "Válasz neki: {0} · {1}",
  "Cancel reply": "Válasz elvetése",
  " · edited": " · szerkesztve",
  " · pinned": " · kitűzve",
  Reply: "Válasz",
  React: "Reakció",
  Edit: "Szerkesztés",
  "Edit message": "Üzenet szerkesztése",
  "Save edit": "Módosítás mentése",
  "Delete message": "Üzenet törlése",
  "Delete this message?": "Törlöd ezt az üzenetet?",
  "Remove this post from the channel and pinned messages for everyone?":
    "Mindenkinél eltávolítod ezt az üzenetet a csatornából és a kitűzött üzenetek közül?",
  Unpin: "Kitűzés megszüntetése",
  Pin: "Kitűzés",
  "Pinned in #{0}": "Kitűzve itt: #{0}",
  "Jump to message": "Ugrás az üzenethez",
  "No pinned messages in this channel.":
    "Ebben a csatornában nincs kitűzött üzenet.",
  "Cancel or dismiss": "Megszakítás vagy bezárás",
  "To {0} · {1}": "Neki: {0} · {1}",
  "Declined or interrupted": "Elutasítva vagy megszakadt",
  "Saved by recipient": "A címzett elmentette",
  "Transfer interrupted": "Az átvitel megszakadt",
  "Save file": "Fájl mentése",
  Saved: "Mentve",
  "Read-only role": "Csak olvasási rang",
  "Send files": "Fájlok küldése",
  "Only the chosen peer receives this transfer. Keep both apps connected until saved.":
    "Csak a kiválasztott tag kapja meg. A mentésig mindkét alkalmazás maradjon kapcsolódva.",
  "No connected recipients yet.": "Még nincs kapcsolódott címzett.",
  "Send to {0}": "Küldés neki: {0}",
  "Unlock {0}": "Feloldás: {0}",
  "History passphrase": "Előzmények jelmondata",
  "Unlock & host": "Feloldás és hosztolás",
  "Back up {0}": "Biztonsági mentés: {0}",
  "Restore server": "Szerver visszaállítása",
  "Includes the room keys, public history and roles. Anyone with the backup and its password can host this server. Keep both private.":
    "Tartalmazza a szoba kulcsait, a nyilvános előzményeket és a rangokat. Akinél megvan a mentés és a jelszava, hosztolhatja ezt a szervert. Mindkettőt tartsd titokban.",
  "Choose a trusted Sugar backup. A restore keeps the room identity and requires fresh invites. Stop the old host first. An existing room is never overwritten.":
    "Válassz megbízható Sugar-mentést. A visszaállítás megtartja a szoba azonosságát, de új meghívók kellenek. Előbb állítsd le a régi hosztot. Meglévő szobát soha nem ír felül.",
  "Backup password · 10+ characters": "A mentés jelszava · 10+ karakter",
  "Confirm backup password": "A mentés jelszava még egyszer",
  "Save encrypted backup": "Titkosított mentés készítése",
  "Choose backup": "Mentés kiválasztása",
  "Check password length and confirmation.":
    "Ellenőrizd a jelszó hosszát és a megerősítést.",
  "Working…": "Folyamatban…",
  "Encrypted backup saved": "A titkosított mentés elkészült",
  "Server restored. Choose it under Host again.":
    "A szerver visszaállt. A Hosztolás újra alatt találod.",
  "Cancelled.": "Megszakítva.",
  "Privacy & backups": "Adatvédelem és mentések",
  "New server": "Új szerver",
  "Both fields are optional. Send the guest password separately. Keep the history passphrase to yourself. It cannot be recovered.":
    "Egyik mező sem kötelező. A vendégjelszót külön küldd el. Az előzmények jelmondatát tartsd meg magadnak. Nem lehet helyreállítani.",
  "Guest password · 8+ characters": "Vendégjelszó · 8+ karakter",
  "Encrypt room history · 10+ characters":
    "A szoba előzményeinek titkosítása · 10+ karakter",
  "Confirm history passphrase": "Az előzmények jelmondata még egyszer",
  "Apply to new server": "Alkalmazás az új szerverre",
  "Use different passwords, check lengths and confirm the history passphrase.":
    "Használj eltérő jelszavakat, ellenőrizd a hosszukat, és erősítsd meg az előzmények jelmondatát.",
  "Encrypted history": "Titkosított előzmények",
  "Backups & host migration": "Mentések és költöztetés másik hosztra",
  "Restore a backup": "Mentés visszaállítása",
  "Private chat unavailable. Check both versions and local storage.":
    "A privát csevegés nem érhető el. Ellenőrizzétek mindkét verziót és a helyi tárhelyet.",
  "Unable to authenticate a private message.":
    "Egy privát üzenet hitelességét nem sikerült ellenőrizni.",
  "Message is too long": "Az üzenet túl hosszú",
  "Server inbox": "Szerver postaládája",
  "Search messages, names and #channels":
    "Keresés üzenetekben, nevekben és #csatornákban",
  "Show messages": "Üzenetek megjelenítése",
  "Mark all read": "Mind olvasottnak jelölése",
  "Private · {0} · {1}": "Privát · {0} · {1}",
  "Searched on this device only. Private chats never go to the host.":
    "Csak ezen az eszközön keres. A privát csevegések soha nem kerülnek a hoszthoz.",
  "From the recent messages loaded here.":
    "Az itt betöltött legutóbbi üzenetekből.",
  "You’re all caught up.": "Mindent elolvastál.",
  "No matching messages.": "Nincs egyező üzenet.",
  "All messages": "Minden üzenet",
  "@mentions, and a sound for other messages":
    "@említések, a többi üzenetről csak hang",
  "Only @mentions": "Csak @említések",
  Nothing: "Semmi",
  "Local storage full. Notification settings were not saved.":
    "Megtelt a helyi tárhely. Az értesítési beállítások nem mentődtek.",
  "{0} in #{1}": "{0} itt: #{1}",
  "You were mentioned": "Megemlítettek",
  "new notifications": "új értesítés",
  "new mentions": "új említés",
  "more notifications": "további értesítés",
  "new messages": "új üzenet",
  " in {0}": " itt: {0}",
  Dismiss: "Bezárás",
  "Muted until you turn it back on": "Némítva, amíg vissza nem kapcsolod",
  "Muted until {0}": "Némítva eddig: {0}",
  "Notifications · #{0} is muted": "Értesítések · #{0} némítva",
  "Do Not Disturb is on. Only event reminders show, inside Sugar and without a sound.":
    "A Ne zavarjanak be van kapcsolva. Csak eseményemlékeztetők jelennek meg, a Sugaron belül és hang nélkül.",
  "Notify me about": "Értesítést kérek erről",
  "Server setting · {0}": "A szerver beállítása · {0}",
  "Mute 1 hour": "Némítás 1 órára",
  "Until I turn it back on": "Amíg vissza nem kapcsolom",
  "A muted channel still counts unread messages, without alerts or sounds.":
    "A némított csatorna is számolja az olvasatlan üzeneteket, értesítés és hang nélkül.",
  "This server": "Ez a szerver",
  "Show message text in notifications":
    "Az üzenet szövege is látszódjon az értesítésekben",
  "Channels with their own setting": "Saját beállítású csatornák",
  "Right-click a channel to mute it or change its settings. Desktop notifications appear while Sugar is in the background or the tray. These settings stay on this device.":
    "A csatornára jobb gombbal kattintva némíthatod vagy módosíthatod a beállításait. Az asztali értesítések akkor jelennek meg, amikor a Sugar a háttérben vagy a tálcán van. Ezek a beállítások ezen az eszközön maradnak.",
  "People to mention": "Megemlíthető emberek",
  "Idle is shown after 10 minutes away from this computer.":
    "A Tétlen akkor jelenik meg, ha 10 percig nem használod ezt a gépet.",
  Idle: "Tétlen",
  "Shown as away until you change it.":
    "Távolinak látszol, amíg át nem állítod.",
  "Do Not Disturb": "Ne zavarjanak",
  "Messages still arrive, without alerts.":
    "Az üzenetek megérkeznek, értesítés nélkül.",
  Invisible: "Láthatatlan",
  "Others see you as offline.": "Mások offline-nak látnak.",
  "leave voice": "kilépsz a hangszobából",
  "stop sharing your screen": "leáll a képernyőmegosztásod",
  "turn your camera off": "kikapcsol a kamerád",
  "leave the party": "kilépsz a partyból",
  "Go invisible?": "Láthatatlan leszel?",
  "Others would notice you there, so you will {0}.":
    "Mások ott észrevennének, ezért ez történik: {0}.",
  "You are invisible": "Láthatatlan vagy",
  "To {0}, others have to see you. Your status changes to Online for everyone on this server.":
    "Ehhez a többieknek látniuk kell téged: {0}. Az állapotod Online lesz mindenkinek ezen a szerveren.",
  "Stay invisible": "Láthatatlan maradok",
  "Private messages, files and friend requests go directly between two computers, which would show that you are here. They are unavailable while you are invisible.":
    "A privát üzenetek, a fájlok és a barátjelölések közvetlenül két számítógép között mennek, így kiderülne, hogy itt vagy. Ezért láthatatlanul nem érhetők el.",
  "join voice": "csatlakozás a hangszobához",
  "share your screen": "képernyőmegosztás",
  "go live": "élő adás",
  "turn on your camera": "a kamera bekapcsolása",
  "send files": "fájlküldés",
  "Friend requests are unavailable while you are invisible.":
    "Láthatatlanul nem lehet barátnak jelölni.",
  "Appear online": "Legyek online",
  "start a party": "party indítása",
  "join the party": "csatlakozás a partyhoz",
  "Change your status · {0}": "Állapot módosítása · {0}",
  "{0}, {1}. Change your status": "{0}, {1}. Állapot módosítása",
  "Invisible · only you": "Láthatatlan · csak te",
  "Your status": "Az állapotod",
  Status: "Állapot",
  "How long to stay on Do Not Disturb": "Meddig tartson a Ne zavarjanak",
  "Until I change it": "Amíg át nem állítom",
  "For 30 minutes": "30 percig",
  "For 1 hour": "1 óráig",
  "For 8 hours": "8 óráig",
  "While you are invisible, other members see you as if you had left. Voice, screen sharing, parties, private messages and files need you to be visible. The owner and moderators still see you in Server settings, and your name stays on anything you post, edit or react to.{0}":
    "Amíg láthatatlan vagy, a többi tag úgy lát, mintha elmentél volna. A beszédhez, a képernyőmegosztáshoz, a partykhoz, a privát üzenetekhez és a fájlokhoz láthatónak kell lenned. A tulajdonos és a moderátorok a Szerverbeállításokban így is látnak, és a neved rajta marad mindenen, amit írsz, szerkesztesz vagy amire reagálsz.{0}",
  " You host this server, so people can still tell that it is running.":
    " Te hosztolod ezt a szervert, ezért így is látszik, hogy fut.",
  "The host of this server uses an older Sugar, so everyone sees you as online. Do Not Disturb still silences alerts on this device.":
    "A szerver hosztja régebbi Sugart használ, ezért mindenki online-nak lát. A Ne zavarjanak ezen az eszközön így is elnémítja az értesítéseket.",
  Save: "Mentés",
  "Status saved": "Az állapot mentve",
  "Status cleared": "Az állapot törölve",
  "Edit picture and banner": "Kép és borító szerkesztése",
  "Until {0}, then Online.": "Eddig: {0}, utána Online.",
  "This server's host uses an older Sugar and can't hide you. Everyone sees you as online.":
    "A szerver hosztja régebbi Sugart használ, és nem tud elrejteni. Mindenki online-nak lát.",
  "just started": "most kezdte",
  "{0} min": "{0} p",
  "{0} h {1} min": "{0} ó {1} p",
  Watch: "Megnézem",
  "Watch {0}'s stream": "{0} streamjének megnézése",
  "Playing {0}": "Játszik: {0}",
  "Playing {0}{1}": "Játszik: {0}{1}",
  ", the same game as you": ", ugyanazt a játékot, mint te",
  "Listening to {0}": "Ezt hallgatja: {0}",
  Playing: "Játszik",
  "Sharing a screen": "Képernyőt oszt meg",
  "Live now": "Most élőben",
  " · same game as you": " · ugyanaz a játék, mint a tiéd",
  "Listening to": "Ezt hallgatja",
  "Open in Spotify": "Megnyitás a Spotifyban",
  "Spotify could not be opened. Is it installed?":
    "A Spotify nem nyílt meg. Telepítve van?",
  "Your activity": "Tevékenységed",
  "Show the game I'm playing": "Látszódjon, mivel játszom",
  "Everyone on the server sees the name of a game Sugar recognizes and how long it has been open. Other window titles are never sent.":
    "A szerveren mindenki látja a Sugar által felismert játék nevét, és hogy mióta van nyitva. A többi ablak címét soha nem küldi el.",
  "Show the song I'm listening to": "Látszódjon, mit hallgatok",
  "Everyone on the server sees the artist and title while the Spotify app on this computer is playing. Sugar reads them on this device, without your Spotify account.":
    "A szerveren mindenki látja az előadót és a címet, amíg a Spotify alkalmazás ezen a gépen játszik. A Sugar ezen az eszközön olvassa ki, a Spotify-fiókod nélkül.",
  "The host of this server needs a newer Sugar to show these.":
    "Ezek megjelenítéséhez a szerver hosztjának újabb Sugar kell.",
  "Now: {0}": "Most: {0}",
  "Sugar can't recognize games on Wayland. Use an X11 session.":
    "A Sugar Waylanden nem ismeri fel a játékokat. Használj X11-munkamenetet.",
  "Never show": "Soha ne látszódjon",
  "Never show {0}": "Soha ne látszódjon: {0}",
  "Hidden: {0}": "Rejtve: {0}",
  Allow: "Engedélyezés",
  "Allow {0}": "Engedélyezés: {0}",
  "Hide another game": "Másik játék elrejtése",
  "Hide another game…": "Másik játék elrejtése…",
  "The host did not answer. Try again.": "A hoszt nem válaszolt. Próbáld újra.",
  "This voice message is damaged.": "Ez a hangüzenet sérült.",
  Disconnected: "Lecsatlakozva",
  Pause: "Szünet",
  Loading: "Betöltés",
  Play: "Lejátszás",
  "{0} of {1}": "{0} / {1}",
  "Playback speed {0}": "Lejátszási sebesség: {0}",
  "No longer available": "Már nem érhető el",
  "This voice message can't be played.":
    "Ezt a hangüzenetet nem lehet lejátszani.",
  "Voice message{0}, {1}": "Hangüzenet{0}, {1}",
  " from {0}": " tőle: {0}",
  Position: "Pozíció",
  "Playback speed": "Lejátszási sebesség",
  "Voice message": "Hangüzenet",
  "Discard (Esc)": "Elvetés (Esc)",
  "Discard recording": "Felvétel elvetése",
  "Opening your microphone…": "A mikrofon megnyitása…",
  Stop: "Leállítás",
  "Stop and listen before sending": "Leállítás és meghallgatás küldés előtt",
  "Recording for #{0}. Your call can still hear you.":
    "Felvétel ide: #{0}. A hívásban továbbra is hallanak.",
  "Recording for #{0}": "Felvétel ide: #{0}",
  " · {0} s left": " · még {0} mp",
  "That recording is too large. Try a shorter one.":
    "Ez a felvétel túl nagy. Próbálj rövidebbet.",
  "That was too short. Click the microphone, talk, then click Stop.":
    "Ez túl rövid volt. Kattints a mikrofonra, beszélj, aztán kattints a Leállításra.",
  Send: "Küldés",
  "This sounds silent. Check your microphone in Settings.":
    "Úgy tűnik, nincs rajta hang. Ellenőrizd a mikrofonodat a Beállításokban.",
  "Ready to send to #{0}": "Küldésre kész ide: #{0}",
  "Sending…": "Küldés…",
  "The host did not answer.": "A hoszt nem válaszolt.",
  "{0}Your recording is still here.": "{0}A felvételed megmaradt.",
  "Sending… {0}%": "Küldés… {0}%",
  "Not sent": "Nem ment el",
  Someone: "Valaki",
  "Poll: {0}": "Szavazás: {0}",
  "Choose one or more": "Válassz egyet vagy többet",
  "Choose one": "Válassz egyet",
  " · Anonymous": " · Névtelen",
  "Show votes": "Szavazatok megtekintése",
  "Close poll": "Szavazás lezárása",
  "Close this poll?": "Lezárod ezt a szavazást?",
  "Nobody can vote after that. The results stay visible.":
    "Utána senki sem szavazhat. Az eredmény látható marad.",
  "Keep it open": "Maradjon nyitva",
  "{0} vote|{0} votes": "{0} szavazat",
  "{0} voter|{0} voters": "{0} szavazó",
  Closed: "Lezárva",
  "Your role can't vote": "A te rangoddal nem lehet szavazni",
  "Closes {0}": "Zárás: {0}",
  "Click your choice again to withdraw it":
    "Kattints újra a választásodra, ha visszavonnád",
  Open: "Megnyitás",
  "Loading results…": "Eredmények betöltése…",
  "The results are no longer kept.": "Az eredmények már nincsenek meg.",
  Votes: "Szavazatok",
  "Nobody yet": "Még senki",
  "New poll in #{0}": "Új szavazás itt: #{0}",
  Question: "Kérdés",
  "What do we play tonight?": "Mivel játsszunk ma este?",
  Answers: "Válaszok",
  "Add an answer": "Válasz hozzáadása",
  "Answer {0}": "{0}. válasz",
  "Remove this answer": "Válasz eltávolítása",
  "Anonymous polls show only the numbers to everyone, you included. The hosting computer stores the votes so they can be changed.":
    "A névtelen szavazásnál mindenki csak a számokat látja, te is. A hosztoló gép tárolja a szavazatokat, hogy módosítani lehessen őket.",
  "Closes after": "Lezárás ennyi idő után",
  "No time limit": "Nincs időkorlát",
  "Post poll": "Szavazás közzététele",
  "Write a question first.": "Előbb írj be egy kérdést.",
  "Add at least two answers.": "Adj meg legalább két választ.",
  "Two answers are the same.": "Két válasz megegyezik.",
  "Add to the channel": "Hozzáadás a csatornához",
  "Create a poll": "Szavazás létrehozása",
  "Plan an event": "Esemény tervezése",
  Going: "Megyek",
  Maybe: "Talán",
  "Can't": "Nem tudok",
  Today: "Ma",
  Tomorrow: "Holnap",
  "{0} day|{0} days": "{0} nap",
  "{0} hour|{0} hours": "{0} óra",
  "{0} hours": "{0} óra",
  "in {0} minute|in {0} minutes": "{0} perc múlva",
  "in {0} hour|in {0} hours": "{0} óra múlva",
  "in {0} day|in {0} days": "{0} nap múlva",
  "New event: {0}": "Új esemény: {0}",
  "{0} has a new time": "Új időpont: {0}",
  "Event cancelled": "Az esemény elmarad",
  "{0} starts {1}": "{0} · kezdés {1}",
  "Meet in {0}": "Találkozó itt: {0}",
  "{0} is starting": "Most kezdődik: {0}",
  Now: "Most",
  "STARTING NOW": "MOST KEZDŐDIK",
  "From {0}": "Tőle: {0}",
  "Join voice": "Belépés a hangszobába",
  "{0} · Next: {1}, {2}": "{0} · Következő: {1}, {2}",
  "{0} event|{0} events": "{0} esemény",
  "No events planned": "Nincs tervezett esemény",
  Events: "Események",
  "Nothing planned yet.": "Még nincs semmi betervezve.",
  "Nothing planned yet. Pick a time and see who can make it.":
    "Még nincs semmi betervezve. Válassz időpontot, és nézd meg, ki ér rá.",
  "Every day": "Minden nap",
  "Every week": "Minden héten",
  " at {0} {1} time": " ekkor: {0} ({1} idő szerint)",
  "Happening now · until {0}": "Most zajlik · eddig: {0}",
  "Happening now": "Most zajlik",
  "By {0}": "Szervező: {0}",
  "Your answer for {0}": "A válaszod erre: {0}",
  "Cancel event": "Esemény lemondása",
  "Cancel this event?": "Lemondod ezt az eseményt?",
  "“{0}” disappears for everyone{1}": "„{0}” mindenkinél eltűnik{1}",
  ", with all its repeats.": ", az összes ismétlésével együtt.",
  "Keep it": "Megtartom",
  "Your role can't create events.":
    "A te rangoddal nem lehet eseményt létrehozni.",
  "Edit event": "Esemény szerkesztése",
  Name: "Név",
  "Raid night": "Raid este",
  "Starts · your local time": "Kezdés · a te helyi időd szerint",
  Length: "Hossz",
  "Not set": "Nincs megadva",
  Repeats: "Ismétlődés",
  Never: "Soha",
  "Meet in": "Találkozó helye",
  "No voice channel": "Nincs hangcsatorna",
  "Description · optional": "Leírás · nem kötelező",
  "Everyone sees the time in their own time zone. People who answer Going or Maybe get a reminder 10 minutes before and at the start.":
    "Mindenki a saját időzónájában látja az időpontot. Aki a Megyek vagy a Talán választ adja, 10 perccel előtte és a kezdéskor emlékeztetőt kap.",
  "Keeps the same local time when clocks change. Going and Maybe answers stay for the next date, Can't answers are cleared.":
    "Óraátállításkor is ugyanaz a helyi idő marad. A Megyek és a Talán válasz a következő alkalomra is megmarad, a Nem tudok törlődik.",
  "Save changes": "Módosítások mentése",
  "Create event": "Esemény létrehozása",
  "Back to events": "Vissza az eseményekhez",
  "Give the event a name.": "Adj nevet az eseménynek.",
  "Choose a date and time.": "Válassz dátumot és időpontot.",
  "Choose a time in the future.": "Jövőbeli időpontot válassz.",
  "An event has to end before it repeats.":
    "Az eseménynek véget kell érnie, mielőtt megismétlődik.",
  Channel: "Csatorna",
  "Any channel": "Bármelyik csatorna",
  Person: "Személy",
  Anyone: "Bárki",
  From: "Ettől",
  To: "Eddig",
  "Only the messages loaded here were searched. The host needs a newer Sugar to search the full history.":
    "Csak az itt betöltött üzenetekben keresett. A teljes előzmények kereséséhez a hosztnak újabb Sugar kell.",
  "Try again": "Próbáld újra",
  "The full history was searched.": "A teljes előzményekben keresett.",
  "Searching older messages…{0}": "Keresés a régebbi üzenetekben…{0}",
  " Back to {0}.": " Eddig jutott: {0}",
  "This message is older than the loaded history. The host needs a newer Sugar to open it.":
    "Ez az üzenet régebbi a betöltött előzményeknél. A megnyitásához a hosztnak újabb Sugar kell.",
  "Message history": "Üzenetelőzmények",
  "Show older": "Régebbiek",
  "Show newer": "Újabbak",
  "Opening…": "Megnyitás…",
  "Messages around the one you opened": "Üzenetek a megnyitott körül",
  "Back to results": "Vissza a találatokhoz",
  "Loading…": "Betöltés…",
  "Looking through older messages…": "Régebbi üzenetek átnézése…",
  "This message is no longer available. It was deleted, or its channel is closed to you.":
    "Ez az üzenet már nem érhető el. Törölték, vagy a csatornája nem nyitott számodra.",
  "Go to #{0}": "Ugrás ide: #{0}",
  "Filter this channel. Press Enter to search its full history.":
    "Szűrés ebben a csatornában. Az Enter a teljes előzményekben keres.",
  "Local storage full. Remove some bookmarks first.":
    "Megtelt a helyi tárhely. Előbb törölj néhány könyvjelzőt.",
  "Bookmark removed": "A könyvjelző eltávolítva",
  "You have {0} bookmarks. Remove some first.":
    "Már {0} könyvjelződ van. Előbb törölj néhányat.",
  "Bookmarked on this device": "Könyvjelző mentve ezen az eszközön",
  "Remove bookmark": "Könyvjelző eltávolítása",
  Bookmark: "Könyvjelző",
  Bookmarks: "Könyvjelzők",
  "Search bookmarks and notes": "Keresés könyvjelzőkben és jegyzetekben",
  "Only you can see these. They are saved as readable copies on this device, for this server.":
    "Ezeket csak te látod. Olvasható másolatként mentődnek ezen az eszközön, ehhez a szerverhez.",
  "Add a note": "Jegyzet hozzáadása",
  "Note for the message by {0}": "Jegyzet {0} üzenetéhez",
  "No matching bookmarks.": "Nincs egyező könyvjelző.",
  "Point at a message and choose the bookmark icon to keep it here.":
    "Mutass egy üzenetre, és válaszd a könyvjelző ikont, ha itt meg szeretnéd őrizni.",
  Sticker: "Matrica",
  "{0} other|{0} others": "{0} további",
  "{0} reacted with {1}": "{1} · {0}",
  Reactions: "Reakciók",
  "Add a reaction": "Reakció hozzáadása",
  "The host needs a newer Sugar version for other reactions.":
    "Más reakciókhoz a hosztnak újabb Sugar kell.",
  "Search emojis": "Emojik keresése",
  "Search emojis, stickers and GIFs": "Emojik, matricák és GIF-ek keresése",
  "Skin tone · {0}": "Bőrszín · {0}",
  default: "alapértelmezett",
  light: "világos",
  "medium light": "közepesen világos",
  medium: "közepes",
  "medium dark": "közepesen sötét",
  dark: "sötét",
  "Go to {0}": "Ugrás ide: {0}",
  "Nothing found.": "Nincs találat.",
  "Recently used": "Nemrég használt",
  Stickers: "Matricák",
  GIFs: "GIF-ek",
  "Pick one emoji.": "Válassz egy emojit.",
  "Shift+click adds several. Type : and two letters in a message to find emojis faster.":
    "Shift+kattintással többet is hozzáadhatsz. Gyorsabb kereséshez írj az üzenetbe : jelet és két betűt.",
  "Emojis, stickers & GIFs": "Emojik, matricák és GIF-ek",
  Emojis: "Emojik",
  "Choose a picture under 20 MB.": "20 MB-nál kisebb képet válassz.",
  "This picture could not be read. Try a GIF, WebP, PNG or JPEG.":
    "Ezt a képet nem sikerült beolvasni. Próbálj GIF, WebP, PNG vagy JPEG fájlt.",
  "This animation is too long. Try a shorter one.":
    "Ez az animáció túl hosszú. Próbálj rövidebbet.",
  "This picture is too large.": "Ez a kép túl nagy.",
  "This animation is too long or detailed. Try a shorter one.":
    "Ez az animáció túl hosszú vagy túl részletes. Próbálj rövidebbet.",
  "Added to this server": "Hozzáadva ehhez a szerverhez",
  "Shared storage used": "Felhasznált közös tárhely",
  "{0} of 6 MB shared storage used · {1}":
    "{0} / 6 MB közös tárhely felhasználva · {1}",
  "{0} item|{0} items": "{0} elem",
  "Short name": "Rövid név",
  Kind: "Típus",
  "Choose a picture to add": "Válassz egy képet, amit hozzáadnál",
  "Animated GIF, WebP and APNG files stay animated. Sugar shrinks them to fit.":
    "Az animált GIF, WebP és APNG fájlok mozogni fognak. A Sugar méretre kicsinyíti őket.",
  "Add a picture": "Kép hozzáadása",
  "Add to server": "Hozzáadás a szerverhez",
  "Preparing…": "Előkészítés…",
  "In a message ": "Üzenetben ",
  " · {0} frames, {1} per second": " · {0} képkocka, {1} másodpercenként",
  " · still picture": " · állókép",
  " · reduced to fit": " · lekicsinyítve",
  "Not enough shared storage. Delete something first.":
    "Nincs elég közös tárhely. Előbb törölj valamit.",
  "Sent :{0}: to the server.": "Elküldve a szerverre: :{0}:",
  "Use up to 28 letters a-z, numbers, dashes or underscores.":
    "Legfeljebb 28 karaktert használj: a-z betűk, számok, kötőjelek vagy alulvonások.",
  "This name is already used.": "Ez a név már foglalt.",
  "Nothing added yet.": "Még nincs itt semmi.",
  "Added by you": "Te adtad hozzá",
  "Added by {0}": "Hozzáadta: {0}",
  "Added before names were recorded":
    "Még azelőtt került be, hogy a nevek mentődtek volna",
  "New name for :{0}:": "Új név ehhez: :{0}:",
  "Older messages with :{0}: will show it as text.":
    "A régebbi üzenetekben ez szövegként jelenik meg: :{0}:",
  "Delete for everyone?": "Törlöd mindenkinél?",
  "The host needs a newer Sugar version to rename or delete these.":
    "Az átnevezéshez vagy törléshez a hosztnak újabb Sugar kell.",
  "Emoji suggestions": "Emojijavaslatok",
  "Asked {0} to share their screen.":
    "Megkérted, hogy ossza meg a képernyőjét: {0}.",
  "Still connecting to {0}.": "A kapcsolat még épül vele: {0}.",
  Watching: "Nézi",
  "Invited when you go live": "Megkapja a meghívót, amikor élőben leszel",
  Invited: "Meghívva",
  Joining: "Csatlakozik",
  "Not now": "Most nem",
  "No reply · may need a newer Sugar":
    "Nincs válasz · talán újabb Sugar kell neki",
  "{0} is choosing what to share.": "{0} épp kiválasztja, mit osszon meg.",
  "{0} can't share right now.": "{0} most nem tud megosztani.",
  "{0} is joining your stream.": "{0} csatlakozik a streamedhez.",
  "{0} can't watch right now.": "{0} most nem tud nézni.",
  "Invitations and events": "Meghívók és események",
  "{0} asks you to share your screen": "{0} kéri, hogy oszd meg a képernyődet",
  "{0} started sharing": "{0} megosztást indított",
  "{0} invites you to watch": "{0} meghív, hogy nézd",
  "Share…": "Megosztás…",
  Mute: "Némítás",
  "Invites from {0} are muted until you quit Sugar. Undo this in their profile.":
    "{0} meghívói némítva vannak, amíg ki nem lépsz a Sugarból. A profiljában visszavonhatod.",
  "Mute invites from {0} until you quit Sugar":
    "{0} meghívóinak némítása, amíg ki nem lépsz a Sugarból",
  "{0} is no longer sharing.": "{0} már nem oszt meg képernyőt.",
  "Invite to watch": "Meghívás nézőnek",
  "They get a card with a Watch button.":
    "Kapnak egy kártyát egy Megnézem gombbal.",
  "Invite everyone": "Mindenki meghívása",
  "You are not sharing anymore.": "Már nem osztasz meg semmit.",
  Invite: "Meghívás",
  "Invite {0}": "Meghívás: {0}",
  "Nobody else is here.": "Nincs itt senki más.",
  "Invite to watch · {0}": "Meghívás nézőnek · {0}",
  "Invite members to watch": "Tagok meghívása nézőnek",
  "Watching their stream": "Nézed a streamjét",
  "Watch their stream": "Streamjének megnézése",
  "Ask to share their screen": "Kérem, ossza meg a képernyőjét",
  "Asked a moment ago": "Az imént kérted meg",
  "Unavailable while you are invisible": "Láthatatlanul nem érhető el",
  "Invited {0} to your stream.": "Meghívtad a streamedre: {0}.",
  "Allow invites again": "Meghívók engedélyezése újra",
  "Shares the {0} window without sound.{1}":
    "A(z) {0} ablakát osztja meg, hang nélkül.{1}",
  "Shares the {0} window{1} No other apps are heard.{2}":
    "A(z) {0} ablakát osztja meg{1} Más alkalmazás nem hallatszik.{2}",
  " and its own sound.": " a saját hangjával.",
  " and its own sound when Sugar can match it.":
    " a saját hangjával, ha a Sugar azonosítani tudja.",
  "Go Live · {0}": "Élő adás · {0}",
  "Go Live · {0} games": "Élő adás · {0} játék",
  "Go Live": "Élő adás",
  "Choose which game to share.": "Válaszd ki, melyik játékot osztod meg.",
  "Choose a game or window to share.":
    "Válassz játékot vagy ablakot a megosztáshoz.",
  "Choose a game. Everyone on this server can watch.":
    "Válassz egy játékot. Ezen a szerveren mindenki nézheti.",
  "Includes the game's own sound when available. Change this in Settings, under Screen sharing.":
    "A játék saját hangja is megy vele, ha elérhető. Ezt a Beállításokban, a Képernyőmegosztás alatt módosíthatod.",
  "Shares video only. Change this in Settings, under Screen sharing.":
    "Csak videót oszt meg. Ezt a Beállításokban, a Képernyőmegosztás alatt módosíthatod.",
  "{0} is no longer open. Looking for games again.":
    "Ez a játék már nincs nyitva: {0}. Játékok keresése újra.",
  "Live with video only. Game sound is unavailable.":
    "Élő adás, csak videóval. A játék hangja nem érhető el.",
  "Live with video only. Could not match this game's sound.":
    "Élő adás, csak videóval. A játék hangját nem sikerült azonosítani.",
  "Watch {0}{1}": "Megnézem: {0}{1}",
  "Make this tile large": "Kép nagyítása",
  "Stream volume · {0}%": "Stream hangereje · {0}%",
  "Unmute stream": "Stream hangja be",
  "Mute stream": "Stream némítása",
  "Show all tiles equally": "Minden kép egyforma méretű",
  "Shared screen": "Megosztott képernyő",
  "Clip length": "Klip hossza",
  "{0} seconds": "{0} másodperc",
  "The shortcut works in game while replay runs. It saves to Videos/Sugar and plays a short sound.":
    "A billentyűparancs játék közben is működik, amíg a visszajátszás fut. A Videók/Sugar mappába ment, és egy rövid hangot ad.",
  "Ctrl+Alt+C is unavailable. Use Save clip above chat.":
    "A Ctrl+Alt+C nem érhető el. Használd a csevegés fölötti Klip mentése gombot.",
  "Instant replay failed.": "Az azonnali visszajátszás nem sikerült.",
  "Nothing buffered yet. Try again in a moment.":
    "Még nincs mit menteni. Próbáld újra egy kicsit később.",
  "Unsaved clip discarded.": "A mentetlen klip törölve.",
  "Clip · {0}": "Klip · {0}",
  "Replay keeps running. Posted clips can be watched by everyone in this server while you stay connected.":
    "A visszajátszás tovább fut. A közzétett klipeket ezen a szerveren mindenki megnézheti, amíg kapcsolódva maradsz.",
  "Replay keeps running. Your role is read-only, so you can only save this clip.":
    "A visszajátszás tovább fut. A rangod csak olvasásra jogosít, ezért ezt a klipet csak elmentheted.",
  "Replay keeps running. Someone here uses an older version that did not ask about posting, so you can only save this clip.":
    "A visszajátszás tovább fut. Valaki itt régebbi verziót használ, amely nem kérdezett rá a közzétételre, ezért ezt a klipet csak elmentheted.",
  "Post to server": "Közzététel a szerveren",
  "Save to computer": "Mentés a számítógépre",
  "This clip is too large to post.": "Ez a klip túl nagy a közzétételhez.",
  "You can post {0} clips at a time. Remove one first.":
    "Egyszerre {0} klipet tehetsz közzé. Előbb távolíts el egyet.",
  "Poster unavailable": "A közzétevő nem érhető el",
  "Clip removed": "A klip eltávolítva",
  Clips: "Klipek",
  "Remove for everyone": "Eltávolítás mindenkinél",
  "Could not load this clip. Its poster may be offline.":
    "A klipet nem sikerült betölteni. Lehet, hogy a közzétevője offline.",
  "WebGL unavailable": "A WebGL nem érhető el",
  "Correction shader unavailable": "A korrekciós árnyaló nem érhető el",
  "Graphics context lost": "A grafikus környezet elveszett",
  "Graphics timeout": "Grafikus időtúllépés",
  "HDR correction unavailable. Sharing without it.":
    "A HDR-korrekció nem érhető el. A megosztás nélküle folytatódik.",
  "HDR correction stopped. Sharing continues without it.":
    "A HDR-korrekció leállt. A megosztás nélküle folytatódik.",
  "Leaves more of the GPU for your game. Streams at up to 1080p, 30 fps and 15 Mbps, and drops as low as 20 fps while the GPU is full.":
    "Több GPU-t hagy a játékodnak. Legfeljebb 1080p, 30 fps és 15 Mbps minőségben streamel, és 20 fps-ig csökken, amíg a GPU teljesen ki van használva.",
  "HDR correction": "HDR-korrekció",
  "Auto · older Windows HDR capture":
    "Automatikus · régebbi windowsos HDR-felvétel",
  On: "Be",
  "Correction strength": "Korrekció erőssége",
  "Fixes washed-out colors when you share an HDR monitor. Newer Windows versions convert HDR themselves. Choose On if viewers still see gray colors.":
    "A fakó színeket javítja, amikor HDR-monitort osztasz meg. Az újabb Windowsok maguk alakítják át a HDR-t. Válaszd a Be lehetőséget, ha a nézők így is szürkés színeket látnak.",
  Before: "Előtte",
  After: "Utána",
  "Changes apply right away. The preview follows screen updates.":
    "A módosítások azonnal érvényesek. Az előnézet követi a képernyőt.",
  "Performance mode · {0} fps{1}{2}": "Teljesítmény mód · {0} fps{1}{2}",
  " · lowered from {0} for your game": " · {0} helyett, a játékod miatt",
  " · GPU load unavailable, frame rate stays fixed":
    " · a GPU terhelése nem ismert, a képkockasebesség állandó",
  " · GPU {0}%": " · GPU {0}%",
  "HDR correction · Adjust": "HDR-korrekció · Beállítás",
  "New message": "Új üzenet",
  Mention: "Említés",
  "Direct message": "Privát üzenet",
  "Someone joins voice": "Valaki belép a hangszobába",
  "Someone leaves voice": "Valaki kilép a hangszobából",
  "Party, invitation or event": "Party, meghívó vagy esemény",
  Drop: "Csepp",
  Bell: "Harang",
  Glass: "Üveg",
  Soft: "Lágy",
  Pulse: "Lüktetés",
  Arcade: "Játékterem",
  Rise: "Emelkedő",
  Fall: "Ereszkedő",
  "That file is over 1 MB. Choose a smaller one.":
    "Ez a fájl 1 MB-nál nagyobb. Válassz kisebbet.",
  "That sound is too long. Choose one of up to 5 seconds.":
    "Ez a hang túl hosszú. Legfeljebb 5 másodperceset válassz.",
  "Sugar can't play that file. Try a WAV, MP3 or OGG sound.":
    "A Sugar nem tudja lejátszani ezt a fájlt. Próbálj WAV, MP3 vagy OGG hangot.",
  "That file is silent. Choose another.":
    "Ebben a fájlban nincs hang. Válassz másikat.",
  Sounds: "Hangok",
  "Notification volume": "Értesítések hangereje",
  "Play the sound for: {0}": "Hang lejátszása ehhez: {0}",
  "Only you hear these. Several at once become one sound. While you are deafened, only mentions and direct messages play unless you turn that off.{0}":
    "Ezeket csak te hallod. Ha egyszerre több érkezik, egy hang szól. Süketítve csak az említések és a privát üzenetek szólnak, hacsak ki nem kapcsolod ezt.{0}",
  " They pause while you share all computer audio.":
    " Szünetelnek, amíg a gép összes hangját megosztod.",
  "Your sounds": "Saját hangjaid",
  "Add a sound": "Hang hozzáadása",
  "Up to 5 seconds and 1 MB. Kept on this device. Pick it in the list next to any event.":
    "Legfeljebb 5 másodperc és 1 MB. Ezen az eszközön marad. Bármelyik esemény melletti listából kiválaszthatod.",
  "Built in": "Beépített",
  "Your sound": "Saját hang",
  "Play {0}": "Lejátszás: {0}",
  "{0} removed. Save to apply.":
    "Eltávolítva: {0}. Mentsd el, hogy érvényes legyen.",
  "Delete {0}": "Törlés: {0}",
  "Delete a sound to add another": "Új hanghoz előbb törölj egyet",
  "Notification volume is zero.": "Az értesítések hangereje nulla.",
  "Checking the sound…": "A hang ellenőrzése…",
  Sound: "Hang",
  "{0} added. Pick it next to an event, then save.":
    "Hozzáadva: {0}. Válaszd ki egy esemény mellett, aztán mentsd el.",
  "Your own sounds can't be read right now.":
    "A saját hangjaidat most nem lehet beolvasni.",
  "Your sounds could not be saved. They work until Sugar closes.":
    "A hangjaidat nem sikerült menteni. A Sugar bezárásáig működnek.",
  Parties: "Partyk",
  "Start party": "Party indítása",
  "This server already has 8 parties": "Ezen a szerveren már 8 party van",
  "Empty, closing soon": "Üres, hamarosan bezárul",
  "You are here": "Itt vagy",
  "Join without mic": "Belépés mikrofon nélkül",
  "Join voice, mic muted": "Belépés hanggal, némítva",
  "Join with mic on": "Belépés bekapcsolt mikrofonnal",
  "{0} member|{0} members": "{0} tag",
  "{0} unread.": "{0} olvasatlan.",
  "Start a party": "Party indítása",
  "Party name": "Party neve",
  "Friday raid": "Pénteki raid",
  "A temporary space for this server with its own voice, chat, ready check, game vote and sounds. Everything in it is gone when it closes.":
    "Ideiglenes hely ezen a szerveren, saját hangszobával, csevegéssel, készenléti körrel, játékszavazással és hangokkal. Bezáráskor minden eltűnik belőle.",
  "You can join voice later from the party.":
    "A hangszobába később is beléphetsz a partyból.",
  "You join party voice with your mic muted.":
    "Némított mikrofonnal lépsz be a party hangszobájába.",
  "Your microphone turns on when the party starts.":
    "A mikrofonod a party indulásakor bekapcsol.",
  "You will leave {0} first.": "Előbb kilépsz innen: {0}.",
  "Enter a name for the party.": "Adj nevet a partynak.",
  "A party with that name is already running.": "Ilyen nevű party már fut.",
  "End {0}?": "Befejezed? {0}",
  "This closes the party for everyone. Its chat, votes and sounds are deleted.":
    "Ezzel mindenkinek bezárul a party. A csevegés, a szavazatok és a hangok törlődnek.",
  "Keep playing": "Játsszunk tovább",
  "Switch to {0}?": "Átváltasz ide: {0}?",
  "You will leave {0}.{1}": "Kilépsz innen: {0}.{1}",
  " It closes because nobody else is in it.": " Bezárul, mert nincs benne más.",
  "Party members": "A party tagjai",
  "Leave party": "Kilépés a partyból",
  "End party": "Party befejezése",
  "Close this party for everyone": "A party bezárása mindenkinek",
  "Party chat": "Party csevegés",
  "Say hello. This chat is only for the party and is gone when it closes.":
    "Köszönj be! Ez a csevegés csak a partyé, és bezáráskor eltűnik.",
  "Message the party": "Üzenet a partynak",
  "Send to party": "Küldés a partynak",
  "Ready check": "Készenléti kör",
  "Start ready check": "Készenléti kör indítása",
  "Not ready": "Nem kész",
  "Time is up. Not ready: {0}": "Letelt az idő. Nem kész: {0}",
  "Everyone is ready": "Mindenki kész",
  "{0} of {1} ready": "{0} / {1} kész",
  "Ask everyone if they are ready to play.":
    "Kérdezd meg, hogy mindenki kész-e a játékra.",
  "No answer": "Nincs válasz",
  "Game vote": "Játékszavazás",
  "Add a game": "Játék hozzáadása",
  "Game to add to the vote": "A szavazáshoz adandó játék",
  Add: "Hozzáadás",
  "Add game": "Játék hozzáadása",
  "The vote already has 20 games": "Már 20 játék van a szavazáson",
  "Pick winner": "Győztes kihirdetése",
  "Vote again": "Új szavazás",
  "Winner: {0}{1}": "Győztes: {0}{1}",
  ", picked at random from a tie": ", döntetlenből sorsolva",
  "No games to vote on yet.": "Még nincs mire szavazni.",
  "Add games, then vote for every one you would play.":
    "Adj hozzá játékokat, aztán szavazz mindegyikre, amivel játszanál.",
  "Vote for every game you would play.":
    "Szavazz minden játékra, amivel játszanál.",
  "Vote for every game you would play. The leader picks when everyone is done.":
    "Szavazz minden játékra, amivel játszanál. A végén a vezető hirdet győztest.",
  "No votes yet": "Még nincs szavazat",
  "Party sounds": "A party hangjai",
  "Add a file": "Fájl hozzáadása",
  "From my soundboard": "A hangpultomról",
  "Volume for me": "Hangerő nálam",
  "Add from my soundboard": "Hozzáadás a hangpultomról",
  "Party members get a copy until the party closes. Up to 500 KB and 30 seconds each.":
    "A party tagjai a bezárásig kapnak egy másolatot. Egyenként legfeljebb 500 KB és 30 másodperc.",
  "Sounds can be up to 30 seconds long.":
    "A hangok legfeljebb 30 másodpercesek lehetnek.",
  "That sound is over 500 KB. Choose a smaller one.":
    "Ez a hang 500 KB-nál nagyobb. Válassz kisebbet.",
  "Adding…": "Hozzáadás…",
  "The sound was not added. Try again.":
    "A hangot nem sikerült hozzáadni. Próbáld újra.",
  "Unable to open this audio file.": "Ezt a hangfájlt nem lehet megnyitni.",
  "{0} played {1}": "{0} lejátszotta: {1}",
  " · Added by {0}": " · Hozzáadta: {0}",
  " · Unable to play on this device": " · Ezen az eszközön nem játszható le",
  "The soundboard is full": "A hangpult megtelt",
  "Up to 500 KB and 30 seconds": "Legfeljebb 500 KB és 30 másodperc",
  Streams: "Streamek",
  "Nobody is streaming.": "Senki sem streamel.",
  "Share my screen": "Képernyőm megosztása",
  "You are sharing": "Megosztasz",
  Highlights: "Legjobb pillanatok",
  "Clips that members post during the party show up here.":
    "Itt jelennek meg a klipek, amelyeket a tagok a party alatt közzétesznek.",
  "Play all": "Mind lejátszása",
  "Remove from highlights": "Eltávolítás a legjobb pillanatokból",
  "Add my posted clip|Add my {0} posted clips":
    "{0} közzétett klipem hozzáadása",
  "{0} of {1} · {2} · Loading…": "{0} / {1} · {2} · Betöltés…",
  "{0} of {1} · {2}": "{0} / {1} · {2}",
  "Next clip": "Következő klip",
  "Joining voice…": "Belépés a hangszobába…",
  "Leave voice": "Kilépés a hangszobából",
  "Move voice here": "Hang áthozása ide",
  "Join voice, muted": "Belépés hanggal, némítva",
  "Join voice with mic": "Belépés mikrofonnal",
  "Turns off your microphone and stays in the party":
    "Kikapcsolja a mikrofonodat, de a partyban maradsz",
  "Moves you out of {0}": "Kilépsz innen: {0}",
  "Joins party voice with your mic muted":
    "Némított mikrofonnal lép be a party hangszobájába",
  "Turns on your microphone for this party":
    "Bekapcsolja a mikrofonodat ebben a partyban",
  " · Leader": " · Vezető",
  " · In voice": " · Hangszobában",
  "This role can read party chat.": "Ez a rang olvashatja a party csevegését.",
  "{0} has ended": "Véget ért: {0}",
  "{0} started a ready check in {1}": "{0} készenléti kört indított itt: {1}",
  "{0} started a party: {1}": "{0} partyt indított: {1}",
  Everyone: "Mindenki",
  "Members and up": "Tagok és feljebb",
  "Moderators and up": "Moderátorok és feljebb",
  "Only the owner": "Csak a tulajdonos",
  "{0} can join {1}.": "Ide csak ők léphetnek be ({1}): {0}.",
  "Who can post: {0}": "Ki írhat: {0}",
  "Who can read: {0}. Who can post: {1}": "Ki olvashat: {0}. Ki írhat: {1}",
  "Who can join: {0}": "Ki léphet be: {0}",
  "Locked. Who can join: {0}": "Zárolva. Ki léphet be: {0}",
  "Message #{0}": "Üzenet ide: #{0}",
  "No channel is open to you": "Egy csatorna sem nyitott számodra",
  "Your role can read here, but not post":
    "A te rangoddal itt olvasni lehet, írni nem",
  "Who can post here: {0}": "Ki írhat ide: {0}",
  "Not available": "Nem érhető el",
  Overview: "Áttekintés",
  Channels: "Csatornák",
  Members: "Tagok",
  Bans: "Kitiltások",
  Invites: "Meghívók",
  Activity: "Tevékenység",
  Look: "Kinézet",
  Handover: "Átadás",
  Backups: "Mentések",
  "People connected": "Kapcsolódott emberek",
  "Server running for": "A szerver ennyi ideje fut",
  "Saved on disk": "Lemezen foglalt hely",
  "Coming in now": "Most érkezik",
  "Going out now": "Most kimegy",
  "Memory and processor": "Memória és processzor",
  "From them": "Tőle",
  "To them": "Neki",
  "Traffic by member": "Forgalom tagonként",
  "History and settings": "Előzmények és beállítások",
  "{0} in total": "összesen {0}",
  "Processor use not available": "A processzorhasználat nem érhető el",
  "This server has the maximum number of channels.":
    "Ezen a szerveren már nem lehet több csatorna.",
  "New name for {0}": "Új név ehhez: {0}",
  "Save name": "Név mentése",
  "Delete #{0}? Its messages and pins are removed for everyone. This can't be undone.":
    "Törlöd ezt a csatornát: #{0}? Az üzenetei és kitűzései mindenkinél eltűnnek. Ezt nem lehet visszavonni.",
  "Delete {0}? Anyone in it moves to another voice room.{1}":
    "Törlöd ezt a hangszobát: {0}? Aki benne van, egy másik hangszobába kerül.{1}",
  " It is the AFK room, so inactive people are no longer moved.":
    " Ez az AFK-szoba, ezért a tétlen embereket többé nem helyezi át semmi.",
  "Rename {0}{1}": "Átnevezés: {0}{1}",
  "Delete channel": "Csatorna törlése",
  "Delete voice room": "Hangszoba törlése",
  "Delete {0}{1}": "Törlés: {0}{1}",
  "New channel name": "Új csatorna neve",
  Voice: "Hang",
  "Channel type": "Csatorna típusa",
  "Text channels": "Szöveges csatornák",
  "Voice rooms": "Hangszobák",
  "Only the owner can change who can use a channel.":
    "Csak a tulajdonos módosíthatja, ki használhat egy csatornát.",
  "Only the owner can delete channels or change who can use them.":
    "Csak a tulajdonos törölhet csatornákat, és csak ő módosíthatja, ki használhatja őket.",
  "Rename {0}": "Átnevezés: {0}",
  "Who can read": "Ki olvashat",
  "Who can post": "Ki írhat",
  "Who can join": "Ki léphet be",
  "{0} in {1}": "{0} itt: {1}",
  "Read: {0} · Post: {1}": "Olvasás: {0} · Írás: {1}",
  "Join: {0}": "Belépés: {0}",
  "AFK room": "AFK-szoba",
  "Move inactive people to": "Tétlen emberek áthelyezése ide",
  "After minutes": "Ennyi perc után",
  "People in other voice rooms who don't speak or use Sugar for this long are moved here with their mic muted. Nobody is moved while sharing a screen.":
    "Aki más hangszobákban ennyi ideig nem beszél és nem használja a Sugart, ide kerül, némított mikrofonnal. Képernyőmegosztás közben senkit sem helyez át.",
  "Nowhere · off": "Sehová · ki",
  "They are disconnected and can't join again until the ban ends.":
    "Lecsatlakozik, és a kitiltás végéig nem léphet be újra.",
  "They are disconnected now, but can come back with a working invite. Ban them to keep them out.":
    "Most lecsatlakozik, de működő meghívóval visszajöhet. Ha ezt nem szeretnéd, tiltsd ki.",
  "How long": "Mennyi időre",
  Permanent: "Végleges",
  "Reason · optional": "Ok · nem kötelező",
  "{0} will see this": "{0} látni fogja ezt",
  "Also reset invite links": "A meghívólinkeket is állítsa vissza",
  "A ban covers this person's current Sugar profile. Someone can make a new profile, so an old invite link would let them back in. {0}":
    "A kitiltás az illető mostani Sugar-profiljára vonatkozik. Bárki készíthet új profilt, így egy régi meghívólinkkel visszajöhetne. {0}",
  "Resetting stops every link shared so far. Current members stay.":
    "A visszaállítás után egyetlen eddig megosztott link sem működik. A mostani tagok maradnak.",
  "Ask the owner to reset the invite links if that is a concern.":
    "Ha ez gondot jelent, kérd meg a tulajdonost, hogy állítsa vissza a meghívólinkeket.",
  Moderation: "Moderálás",
  "Find a member": "Tag keresése",
  "No matching members.": "Nincs egyező tag.",
  "Role of {0}": "{0} rangja",
  Kick: "Kirúgás",
  Ban: "Kitiltás",
  "Invisible, only shown here": "Láthatatlan, csak itt látszik",
  "Last seen {0}": "Utoljára itt: {0}",
  " · Joined {0}": " · Csatlakozott: {0}",
  "Showing 100 of {0}. Search to find others.":
    "{0} tagból 100 látszik. A többit kereséssel találod meg.",
  "Nobody is banned.": "Senki sincs kitiltva.",
  Unban: "Kitiltás feloldása",
  Unknown: "Ismeretlen",
  "{0} · Banned by {1} on {2}": "{0} · Kitiltotta: {1}, ekkor: {2}",
  "Until {0}": "Eddig: {0}",
  "the host": "a hoszt",
  "No reason given": "Nincs megadva ok",
  "Create an invite": "Meghívó készítése",
  "People who already joined stay members when a link ends or is revoked.":
    "Aki már csatlakozott, tag marad, ha a link lejár vagy visszavonják.",
  "No active invite links.": "Nincs élő meghívólink.",
  "Reset all invite links": "Az összes meghívólink visszaállítása",
  "Every invite link shared so far stops working, including the server's main link. Current members stay and can still reconnect. Anyone new, and anyone you removed, needs a new link from you.":
    "Egyetlen eddig megosztott meghívólink sem működik többé, a szerver fő linkje sem. A mostani tagok maradnak, és újra tudnak kapcsolódni. Az újaknak és az eltávolítottaknak új link kell tőled.",
  "Reset all links": "Összes link visszaállítása",
  Revoke: "Visszavonás",
  "Revoke {0}": "Visszavonás: {0}",
  "unnamed link": "névtelen link",
  "Unnamed link": "Névtelen link",
  "Used {0} of {1}": "Felhasználva: {0} / {1}",
  "Used {0} time|Used {0} times": "{0} alkalommal használták",
  "Expires {0}": "Lejár: {0}",
  "The host": "A hoszt",
  someone: "valaki",
  "{0} kicked {1}.{2}": "Kirúgva: {1} ({0}).{2}",
  " Reason: {0}": " Ok: {0}",
  "{0} banned {1}{2}.{3}": "Kitiltva: {1}{2} ({0}).{3}",
  " for {0}": ", időtartam: {0}",
  " permanently": ", véglegesen",
  "{0} unbanned {1}.": "Kitiltás feloldva: {1} ({0}).",
  "{0} made {1} a {2}.": "Új rang: {1} – {2} ({0}).",
  "{0} created {1}.": "Létrehozva: {1} ({0}).",
  "{0} renamed {1} to {2}{3}.": "Átnevezve: {1} → {2}{3} ({0}).",
  "{0} deleted {1}.": "Törölve: {1} ({0}).",
  Read: "Olvasás",
  Post: "Írás",
  Join: "Belépés",
  "{0} changed who can use {1}.": "Módosult, ki használhatja: {1} ({0}).",
  "{0} turned off the AFK room.": "Az AFK-szoba kikapcsolva ({0}).",
  "{0} set {1} as the AFK room after {2}.":
    "Új AFK-szoba: {1}, ennyi idő után: {2} ({0}).",
  "Up to {0} use.|Up to {0} uses.": "Legfeljebb {0} alkalommal használható.",
  " Expires after {0}.": " Lejárat: {0}.",
  "{0} revoked the invite link{1}.": "Meghívólink visszavonva{1} ({0}).",
  " with no name": " (névtelen)",
  "{0} asked {1} to be a stand-in host.":
    "Felkérés helyettes hosztnak: {1} ({0}).",
  "{0} is now a stand-in host.": "{0} mostantól helyettes hoszt.",
  "{0} does not want to be a stand-in host.":
    "{0} nem szeretne helyettes hoszt lenni.",
  "{0} removed {1} as a stand-in host.": "Már nem helyettes hoszt: {1} ({0}).",
  "{0} made {1} the first stand-in host.":
    "Az első helyettes hoszt: {1} ({0}).",
  "{0} reset all invite links.": "Az összes meghívólink visszaállítva ({0}).",
  "{0} deleted a message from {1}{2}.": "Üzenet törölve, írta: {1}{2} ({0}).",
  " in #{0}": ", itt: #{0}",
  "{0} closed a poll from {1}{2}.":
    "Szavazás lezárva, indította: {1}{2} ({0}).",
  "{0} deleted :{1}:{2}.": "Törölve: :{1}:{2} ({0}).",
  " added by {0}": ", hozzáadta: {0}",
  "{0} renamed :{1}: to :{2}:.": "Átnevezve: :{1}: → :{2}: ({0}).",
  "{0} changed the server {1}.": "A szerveren módosult: {1} ({0}).",
  "{0} joined the server.{1}": "{0} csatlakozott a szerverhez.{1}",
  "{0} minute|{0} minutes": "{0} perc",
  "Used the main link.": "A fő linket használta.",
  "The latest 200 changes. Only moderators and the owner see this.":
    "A legutóbbi 200 változás. Csak a moderátorok és a tulajdonos látják.",
  "Nothing has happened yet.": "Még nem történt semmi.",
  "Server icon": "Szerver ikonja",
  "Server background": "Szerver háttere",
  "Choose server icon": "Válassz ikont a szervernek",
  "Choose server background": "Válassz hátteret a szervernek",
  "Clear icon": "Ikon törlése",
  "Clear background": "Háttér törlése",
  "Encrypted copies of this server: its keys, messages, roles and settings. Anyone with a copy and its password can host this server, so keep both private.":
    "Titkosított másolatok erről a szerverről: a kulcsai, üzenetei, rangjai és beállításai. Akinél megvan egy másolat és a jelszava, hosztolhatja ezt a szervert, ezért mindkettőt tartsd titokban.",
  "Hours between backups": "Mentések között eltelt órák",
  "Copies to keep": "Megtartott mentések száma",
  "No folder chosen": "Nincs mappa kiválasztva",
  Folder: "Mappa",
  "Choose folder": "Mappa kiválasztása",
  "Folder chosen.": "A mappa kiválasztva.",
  "Save backup settings": "Mentési beállítások mentése",
  "Back up now": "Mentés most",
  "Backing up…": "Mentés folyamatban…",
  "Backup saved.": "A mentés elkészült.",
  "Choose a backup folder first.": "Előbb válassz mappát a mentéseknek.",
  "Use at least 10 characters for the backup password.":
    "A mentés jelszava legalább 10 karakter legyen.",
  "Backup settings saved.": "A mentési beállítások elmentve.",
  "Saved · leave empty to keep it": "Mentve · hagyd üresen, ha nem módosítod",
  "If you lose this password, the backups can't be opened. {0}":
    "Ha elveszíted ezt a jelszót, a mentéseket nem lehet megnyitni. {0}",
  "It is stored in this computer's protected storage.":
    "A számítógép védett tárolójában van.",
  "This computer can't store it securely, so enter it again each time you open Sugar. Automatic backups pause until you do.":
    "Ez a számítógép nem tudja biztonságosan tárolni, ezért minden indításkor add meg újra. Addig az automatikus mentés szünetel.",
  "Last backup: {0}{1}": "Utolsó mentés: {0}{1}",
  "No backup yet.": "Még nincs mentés.",
  "Backups are not available. {0}": "A mentések nem érhetők el. {0}",
  Standard: "Alap",
  "Save as template": "Mentés sablonként",
  "Template name": "Sablon neve",
  "Saves the channels, permissions, music quality and AFK room on this device for new servers. Messages, members and keys are never included.":
    "A csatornákat, jogosultságokat, a zenei minőséget és az AFK-szobát menti ezen az eszközön, új szerverekhez. Üzeneteket, tagokat és kulcsokat soha nem tartalmaz.",
  "Could not save the template on this device.":
    "A sablont nem sikerült menteni ezen az eszközön.",
  "Template replaced.": "A sablon lecserélve.",
  "Template saved.": "A sablon mentve.",
  "Template deleted.": "A sablon törölve.",
  "Delete template {0}": "Sablon törlése: {0}",
  "{0} text · {1} voice": "{0} szöveges · {1} hang",
  "Link options": "Link beállításai",
  "Expires after": "Lejárat",
  Unlimited: "Korlátlan",
  "Maximum uses": "Használatok száma",
  "Name · optional": "Név · nem kötelező",
  "Only shown in server settings": "Csak a szerverbeállításokban látszik",
  "You are banned": "Ki vagy tiltva",
  "You were removed": "Eltávolítottak",
  "this server": "ez a szerver",
  "A moderator removed you from {0}. You can come back with a working invite.":
    "Egy moderátor eltávolított innen: {0}. Működő meghívóval visszajöhetsz.",
  "No reason was given.": "Nem adtak meg okot.",
  "The ban ends {0}.": "A kitiltás vége: {0}.",
  "The ban is permanent.": "A kitiltás végleges.",
  Close: "Bezárás",
  "#{0} was deleted.": "A csatornát törölték: #{0}.",
  "You left voice because that room is closed to your role.":
    "Kiléptél a hangszobából, mert a rangoddal már nem elérhető.",
  "You were moved to {0}.": "Áthelyeztek ide: {0}.",
  "#{0} is no longer open to you.": "Már nem nyitott számodra: #{0}.",
  "Your role changed.": "Megváltozott a rangod.",
  "You were inactive, so you moved to {0} and your mic is muted.":
    "Tétlen voltál, ezért átkerültél ide: {0}, és a mikrofonod némítva van.",
  "{0} stopped the server.": "{0} leállította a szervert.",
  "Your PC is taking over": "A géped átveszi a szervert",
  "Finding the server…": "A szerver keresése…",
  "The server opens here in a moment. Everyone else follows by themselves.":
    "A szerver mindjárt megnyílik itt. A többiek maguktól követik.",
  "The server is moving to {0}'s PC.": "A szerver átköltözik {0} gépére.",
  "The host is gone. Sugar is looking for the PC that takes over. This can take a minute.":
    "A hoszt eltűnt. A Sugar keresi azt a gépet, amelyik átveszi. Ez egy percig is eltarthat.",
  "Nobody is hosting this server right now. Try again later.":
    "Ezt a szervert most senki sem hosztolja. Próbáld meg később.",
  "Your PC hosts the server now.": "Mostantól a te géped hosztolja a szervert.",
  "{0} hosts the server now.": "Mostantól {0} hosztolja a szervert.",
  "Someone else": "Valaki más",
  "You are back in the server.": "Újra a szerveren vagy.",
  " You are back in {0}.": " Újra itt vagy: {0}.",
  "Can you stand in?": "Tudsz helyettesíteni?",
  "Take hosting back": "Hosztolás visszavétele",
  "You are hosting": "Te hosztolsz",
  "You are a stand-in": "Helyettes vagy",
  "a stand-in": "egy helyettes",
  "●  Hosting for {0}": "●  Hosztolás helyette: {0}",
  "the owner": "a tulajdonos",
  "●  Hosted by {0}": "●  Hosztolja: {0}",
  "The owner": "A tulajdonos",
  "Stand in for {0}?": "Helyettesíted? {0}",
  "{0} would like your PC to keep this server running when their PC is off.":
    "{0} szeretné, ha a te géped futtatná ezt a szervert, amikor az övé ki van kapcsolva.",
  "Your PC then keeps a copy of the whole server: messages, voice messages, members and the server's keys. It is stored on your disk without a password, and it stays up to date while you are connected.":
    "A géped ezután a teljes szerverről másolatot tart: üzenetek, hangüzenetek, tagok és a szerver kulcsai. Jelszó nélkül tárolódik a lemezeden, és naprakész marad, amíg kapcsolódva vagy.",
  "When you take over, the server uses your internet connection, and it stops when you close Sugar and nobody else can take over. Members of this server can see your PC's address in your home network.":
    "Amikor átveszed, a szerver a te internetkapcsolatodat használja, és leáll, ha bezárod a Sugart, és senki más nem tudja átvenni. A szerver tagjai láthatják a géped otthoni hálózati címét.",
  "You can stop at any time. The copy is deleted then.":
    "Bármikor abbahagyhatod. A másolat akkor törlődik.",
  "No thanks": "Köszi, nem",
  "Yes, stand in": "Igen, helyettesítek",
  "Thanks. Your PC is copying the server now.":
    "Köszi! A géped most másolja a szervert.",
  "Your PC keeps a copy of this server and takes over when {0}'s PC is gone. Keep Sugar open for that.":
    "A géped másolatot tart erről a szerverről, és átveszi, ha {0} gépe eltűnik. Ehhez hagyd nyitva a Sugart.",
  "Take hosting back?": "Visszaveszed a hosztolást?",
  "{0} is hosting right now. Everyone reconnects for a few seconds when the server moves to your PC. Calls continue after that, streams have to be started again.":
    "{0} hosztol most. Mindenki néhány másodpercre újrakapcsolódik, amikor a szerver a te gépedre költözik. A hívások utána folytatódnak, a streameket újra el kell indítani.",
  "A stand-in": "Egy helyettes",
  "Moving the server to your PC…": "A szerver átköltözik a te gépedre…",
  "Your PC is hosting": "A te géped hosztol",
  "You are standing in for {0}. They can take hosting back at any time. {1}":
    "{0} helyett hosztolsz. Bármikor visszaveheti a hosztolást. {1}",
  "When you leave, {0} takes over.": "Ha kilépsz, {0} veszi át.",
  "Nobody else can take over right now, so the server stops when you leave.":
    "Most senki más nem tudja átvenni, ezért a szerver leáll, ha kilépsz.",
  "Leave the server?": "Kilépsz a szerverről?",
  "{0} can keep the server running. Everyone reconnects for a few seconds.":
    "{0} tovább tudja futtatni a szervert. Mindenki néhány másodpercre újrakapcsolódik.",
  "Hand over to {0} and leave": "Átadás és kilépés: {0}",
  "Handing over…": "Átadás…",
  "Stop the server for everyone": "A szerver leállítása mindenkinek",
  "Choose up to three people whose PCs keep this server running when yours is off. They take over in this order, and you can take hosting back at any time.":
    "Válassz legfeljebb három embert, akiknek a gépe akkor is futtatja ezt a szervert, amikor a tiéd ki van kapcsolva. Ebben a sorrendben veszik át, és bármikor visszaveheted a hosztolást.",
  "Who can stand in": "Ki helyettesíthet",
  "Ask them": "Megkérdezem",
  "Before you choose someone": "Mielőtt kiválasztasz valakit",
  "A stand-in gets the server's keys and every message, also from channels that are closed to their role. Private messages are not included. Choose only people you would trust with your own PC.":
    "A helyettes megkapja a szerver kulcsait és minden üzenetet, azokból a csatornákból is, amelyek a rangja előtt zárva vannak. A privát üzenetek nincsenek benne. Csak olyat válassz, akire a saját gépedet is rábíznád.",
  "If you remove someone, their copy is deleted the next time they connect. Internet invites made before that stop working after a restart, so send new ones. Someone who changed their Sugar could still keep what they had.":
    "Ha eltávolítasz valakit, a másolata a következő kapcsolódásakor törlődik. Az előtte készült internetes meghívók újraindítás után nem működnek, ezért küldj újakat. Aki átírta a saját Sugarját, megtarthatja, amit addig megkapott.",
  "Nobody yet. The server stops when you leave.":
    "Még senki. Ha kilépsz, a szerver leáll.",
  "This server can't be handed over. That works for servers without an encrypted history that are hosted in the Sugar app.":
    "Ezt a szervert nem lehet átadni. Csak titkosított előzmények nélküli, a Sugar alkalmazásban hosztolt szervereknél működik.",
  "Move to top": "Áthelyezés az elejére",
  "Hand over now": "Átadás most",
  "Moving the server to {0}'s PC…": "A szerver átköltözik {0} gépére…",
  Remove: "Eltávolítás",
  "People show up here while they are online with the newest Sugar.":
    "Itt azok jelennek meg, akik online vannak a legújabb Sugarral.",
  "Hosting right now": "Most hosztol",
  "Waiting for their answer": "Várakozás a válaszára",
  "Ready, but offline": "Készen áll, de offline",
  "Ready · copy up to date": "Készen áll · a másolat naprakész",
  "Ready · copying the latest changes":
    "Készen áll · a legújabb változások másolása",
  "Copying the server…": "A szerver másolása…",
  "You stand in for": "Őt helyettesíted",
  "Looking for {0}…": "Keresés: {0}…",
  "Checking who is hosting it.": "Ellenőrzés, hogy ki hosztolja.",
  "Nobody is hosting it right now. Your PC can host it until {0} is back.":
    "Most senki sem hosztolja. A te géped hosztolhatja, amíg {0} vissza nem jön.",
  "Host it on this PC": "Hosztolás ezen a gépen",
  "Delete my copy": "A másolatom törlése",
  "Mark as read": "Olvasottnak jelölés",
  Unmute: "Némítás feloldása",
  "Notification settings": "Értesítési beállítások",
  Leave: "Kilépés",
  "Keep at least one channel": "Legalább egy csatorna maradjon",
  "Keep at least one voice room": "Legalább egy hangszoba maradjon",
  "That channel no longer exists.": "Ez a csatorna már nem létezik.",
  "Could not open another window. Close one and try again.":
    "Nem nyitható több ablak. Zárj be egyet, és próbáld újra.",
  "Keep on top": "Mindig felül",
  "Window controls": "Ablakvezérlők",
  Minimize: "Kis méret",
  "Stop keeping on top": "Ne legyen mindig felül",
  "Open in its own window": "Megnyitás külön ablakban",
  "{0}’s stream": "{0} streamje",
  "Full screen is unavailable.": "A teljes képernyő nem érhető el.",
  "Full screen": "Teljes képernyő",
  "{0}’s stream is in its own window": "{0} streamje külön ablakban van",
  "Show window": "Ablak megjelenítése",
  "Bring back": "Visszahozás",
  "No messages here yet.": "Itt még nincsenek üzenetek.",
  "GIFs, stickers and custom emoji": "GIF-ek, matricák és egyéni emojik",
  Emoji: "Emoji",
  "Original message is outside the loaded history":
    "Az eredeti üzenet a betöltött előzményeken kívül van",
  "New messages": "Új üzenetek",
  "Latest messages": "Legújabb üzenetek",
  "{0}  ({1} new)": "{0}  ({1} új)",
  "You can read here, but not post": "Itt olvasni lehet, írni nem",
  "On my way": "Úton vagyok",
  brb: "mindjárt jövök",
  "One minute": "Egy perc",
  "Quick replies": "Gyors válaszok",
  "Adds the text to your message. Press Send to post it.":
    "A szöveg az üzenetedbe kerül. A Küldéssel teheted közzé.",
  "Use left and right to change this.":
    "A balra és jobbra gombbal módosíthatod.",
  "Use a mouse to pick a color.": "Színt egérrel választhatsz.",
  "Use a keyboard to type here.": "Ide billentyűzettel írhatsz.",
  "Join a voice room first.": "Előbb lépj be egy hangszobába.",
  Controller: "Kontroller",
  "D-pad or left stick": "D-pad vagy bal kar",
  Move: "Mozgás",
  "Left and right": "Balra és jobbra",
  "Change a slider or list": "Csúszka vagy lista módosítása",
  "Select. On the message box: quick replies":
    "Kiválasztás. Az üzenetmezőn: gyors válaszok",
  "Close, cancel a reply or go to the sidebar":
    "Bezárás, válasz elvetése vagy ugrás az oldalsávra",
  "Mute or unmute your mic": "Mikrofon némítása vagy bekapcsolása",
  "Previous and next channel, or item in a window":
    "Előző és következő csatorna vagy elem egy ablakban",
  "Hold to talk, in push-to-talk mode":
    "Beszédhez tartsd nyomva, gombnyomásos módban",
  "Right stick": "Jobb kar",
  Scroll: "Görgetés",
  Start: "Start",
  "Select or View": "Select vagy View",
  "This list": "Ez a lista",
  "Sugar ignores the controller while another window is in use. Turn it off or swap A and B in Settings under Appearance.":
    "A Sugar nem figyeli a kontrollert, amíg másik ablakot használsz. A Beállítások Megjelenés részében kikapcsolhatod, vagy felcserélheted az A és a B gombot.",
  "Controller connected. Select shows the buttons.":
    "Kontroller csatlakoztatva. A Select mutatja a gombokat.",
  "Your room stopped working several times. Host it again to retry.":
    "A szobád többször leállt. Az újrapróbáláshoz hosztold újra.",
  "Sugar closed unexpectedly": "A Sugar váratlanul bezárult",
  "You were in {0}. Paste its invite to join again.":
    "Itt voltál: {0}. A visszatéréshez illeszd be a meghívóját.",
  "Join a server": "Csatlakozás szerverhez",
  "Reopen {0}?": "Újra megnyitod? {0}",
  "Sugar first checks whether someone else hosts it by now.":
    "A Sugar előbb megnézi, hogy azóta hosztolja-e valaki más.",
  "This hosts the room again with its saved history.":
    "Ezzel újra hosztolod a szobát a mentett előzményekkel.",
  "This joins the room again. Your microphone and camera start off.":
    "Ezzel újra csatlakozol a szobához. A mikrofonod és a kamerád kikapcsolva indul.",
  "“Require relay” was on, but Sugar forgets your relay when it closes. Others can see your IP address until you set it up again in Settings, under Network & updates.":
    "A „Közvetítő kötelező” be volt kapcsolva, de a Sugar bezáráskor elfelejti a közvetítődet. Mások láthatják az IP-címedet, amíg újra be nem állítod a Beállításokban, a Hálózat és frissítések alatt.",
  Reopen: "Megnyitás újra",
  "Sugar opens in the background and does not join a room. If your desktop has no tray, it starts minimized.":
    "A Sugar a háttérben nyílik meg, és nem lép be szobába. Ha az asztalodon nincs tálca, kis méretben indul.",
  "Sugar could not read the current startup setting.":
    "A Sugar nem tudta beolvasni a jelenlegi indítási beállítást.",
  "Windows blocks this. Allow Sugar in Windows Settings, under Apps and Startup, then try again.":
    "A Windows ezt letiltja. Engedélyezd a Sugart a Windows Gépház Alkalmazások, Indítás részében, aztán próbáld újra.",
  "This system does not support this setting.":
    "Ez a rendszer nem támogatja ezt a beállítást.",
  "Graphics acceleration is off because the graphics driver kept failing. Streams and animations use more processor time without it.":
    "A grafikus gyorsítás ki van kapcsolva, mert a grafikus illesztőprogram többször hibázott. Nélküle a streamek és az animációk több processzoridőt használnak.",
  Graphics: "Grafika",
  "Turn on at the next start": "Bekapcsolás a következő indításkor",
  "Graphics acceleration turns on the next time Sugar starts.":
    "A grafikus gyorsítás a Sugar következő indításakor bekapcsol.",
  "Sugar could not save this. Try again.":
    "A Sugar ezt nem tudta elmenteni. Próbáld újra.",
  "Windows did not save the startup setting. Try again.":
    "A Windows nem mentette el az indítási beállítást. Próbáld újra.",
  "Sugar could not save the startup setting. Check that you can write to the autostart folder in your home folder.":
    "A Sugar nem tudta menteni az indítási beállítást. Ellenőrizd, hogy írhatsz-e a saját mappád autostart mappájába.",
  "15 minutes": "15 perc",
  "1 hour": "1 óra",
  "24 hours": "24 óra",
  "7 days": "7 nap",
  "Hide {0}": "Elrejtés: {0}",
  "Show {0}": "Megjelenítés: {0}",
  "Music quality (stereo)": "Zenei minőség (sztereó)",
  "Test output": "Kimenet tesztelése",
  "Hear yourself": "Halljam magamat",
  "Switch when a headset connects": "Váltás, ha headset csatlakozik",
  "Join muted": "Belépés némítva",
  "Global mute · Ctrl+Shift+M": "Globális némítás · Ctrl+Shift+M",
  "Global soundboard · Ctrl+Alt+1–9": "Globális hangpult · Ctrl+Alt+1–9",
  "Spatial voice": "Térhatású hang",
  "Adaptive bitrate for direct WebCodecs video":
    "Alkalmazkodó bitráta közvetlen WebCodecs-videóhoz",
  "Include game sound when you Go Live": "A játék hangja is menjen élő adásban",
  "Show playback stats on videos": "Lejátszási adatok a videókon",
  "Show others a preview of my stream":
    "Mások lássanak előnézetet a streamemről",
  "Reset defaults": "Alapbeállítások",
  "Defaults restored. Save to apply.":
    "Az alapbeállítások visszaálltak. Mentsd el, hogy érvényesek legyenek.",
  "Rules and privacy": "Szabályok és adatvédelem",
  "Include the message": "Az üzenet is legyen benne",
  "Find a hotline": "Forródrót keresése",
  "Check GitHub at startup and every 6 hours":
    "GitHub ellenőrzése indításkor és 6 óránként",
  "Automatically download verified stable releases":
    "Ellenőrzött stabil kiadások automatikus letöltése",
  "Require relay for media and direct chat":
    "Közvetítő kötelező a médiához és a privát csevegéshez",
  "Could not tell. This compares answers from two servers, and only one arrived.":
    "Nem lehet megmondani. Ez két szerver válaszát hasonlítja össze, de csak egy érkezett meg.",
  "Could not tell. This compares answers from two servers, and none arrived.":
    "Nem lehet megmondani. Ez két szerver válaszát hasonlítja össze, de egy sem érkezett meg.",
  "Save report": "Jelentés mentése",
  "Report saved.": "A jelentés mentve.",
  "The report could not be saved. Try another folder.":
    "A jelentést nem sikerült menteni. Próbálj másik mappát.",
  "Copy report": "Jelentés másolása",
  "Report copied.": "A jelentés másolva.",
  "Diagnostic report": "Hibakeresési jelentés",
  "Exit gaming mode": "Kilépés a játék módból",
  "Enter gaming mode": "Játék mód bekapcsolása",
  "Hide speaker overlay": "Beszélők átfedésének elrejtése",
  "Show speaker overlay": "Beszélők átfedésének megjelenítése",
  "Stop camera": "Kamera kikapcsolása",
  "Start camera": "Kamera bekapcsolása",
  "Request recording": "Felvétel kérése",
  "Request instant replay": "Azonnali visszajátszás kérése",
  "Save clip": "Klip mentése",
  "Stop & save": "Leállítás és mentés",
  Discard: "Elvetés",
  Withdraw: "Visszavonás",
  "OLED black · pure black, no glass":
    "OLED-fekete · tiszta fekete, üveghatás nélkül",
  "Copy theme text": "Téma szövegének másolása",
  "Theme text copied. Send it to a friend.":
    "A téma szövege másolva. Küldd el egy barátodnak.",
  "Save as file": "Mentés fájlként",
  "Add theme": "Téma hozzáadása",
  "Gaming mode · hide member sidebar and minimize effects":
    "Játék mód · elrejti a tagok oldalsávját, és kevesebb effektet használ",
  "Navigate with a controller": "Vezérlés kontrollerrel",
  "Swap A and B · Nintendo layout": "A és B felcserélése · Nintendo-kiosztás",
  "Mute participant": "Résztvevő némítása",
  "Show more": "Több megjelenítése",
  "8 hours": "8 óra",
  "Send a test notification": "Próbaértesítés küldése",
  "Sugar notifications work": "A Sugar értesítései működnek",
  "This is how new messages will appear.":
    "Így fognak megjelenni az új üzenetek.",
  "Sent. Nothing visible? Check your system's notification settings.":
    "Elküldve. Nem látsz semmit? Nézd meg a rendszer értesítési beállításait.",
  "This computer does not support desktop notifications":
    "Ez a számítógép nem támogatja az asztali értesítéseket",
  "Everyone who can read this channel":
    "Mindenki, aki olvashatja ezt a csatornát",
  "Everyone who is active now": "Mindenki, aki most aktív",
  "Go invisible": "Láthatatlan leszek",
  "Appear online and {0}": "Online leszek, és: {0}",
  "Open: {0}": "Nyitva: {0}",
  "Allow several answers": "Több válasz is adható",
  Anonymous: "Névtelen",
  "5 minutes": "5 perc",
  "1 day": "1 nap",
  "3 days": "3 nap",
  "1 week": "1 hét",
  "Has a link": "Van benne link",
  "You to {0}": "Te neki: {0}",
  "Save clip · Ctrl+Alt+C": "Klip mentése · Ctrl+Alt+C",
  "GPU performance mode": "GPU teljesítmény mód",
  "Notification sounds": "Értesítési hangok",
  "Quiet while deafened": "Csend, amíg süketítve vagyok",
  "Join with my mic": "Belépés a mikrofonommal",
  "Join voice with my mic": "Belépés a hangszobába a mikrofonommal",
  "End party for everyone": "Party befejezése mindenkinek",
  "Switch party and voice": "Party és hangszoba váltása",
  "Switch party": "Party váltása",
  "Stop watching {0}": "Nézés befejezése: {0}",
  "Watch {0}": "Megnézem: {0}",
  "{0}% processor": "{0}% processzor",
  "Create channel": "Csatorna létrehozása",
  "Keep at least one text channel": "Legalább egy szöveges csatorna maradjon",
  "Keep at least one voice channel": "Legalább egy hangcsatorna maradjon",
  "Ban {0}?": "Kitiltod? {0}",
  "Kick {0}?": "Kirúgod? {0}",
  "30 days": "30 nap",
  "Kick {0}": "Kirúgás: {0}",
  "Ban {0}": "Kitiltás: {0}",
  "{0} turned music quality off in {1}.":
    "Zenei minőség kikapcsolva itt: {1} ({0}).",
  "{0} turned music quality on in {1}.":
    "Zenei minőség bekapcsolva itt: {1} ({0}).",
  "{0} created an internet invite link{1}.":
    "Internetes meghívólink létrehozva{1} ({0}).",
  "{0} created a direct invite link{1}.":
    "Közvetlen meghívólink létrehozva{1} ({0}).",
  "{0} changed the event “{1}” from {2}.":
    "Esemény módosítva: „{1}”, szervező: {2} ({0}).",
  "{0} cancelled the event “{1}” from {2}.":
    "Esemény lemondva: „{1}”, szervező: {2} ({0}).",
  "Used the link “{0}”.": "Ezt a linket használta: „{0}”.",
  "Used an unnamed link.": "Névtelen linket használt.",
  "Back up automatically while Sugar is open":
    "Automatikus mentés, amíg a Sugar nyitva van",
  "Save template": "Sablon mentése",
  "A moderator banned you from {0}.": "Egy moderátor kitiltott innen: {0}.",
  "You can't join {0} because you are banned.":
    "Nem csatlakozhatsz ide: {0}, mert ki vagy tiltva.",
  "Stop and delete the copy": "Abbahagyom, a másolat törlése",
  "You are no longer a stand-in. The copy is deleted.":
    "Már nem vagy helyettes. A másolat törölve.",
  "Hand over to {0} now": "Átadás most neki: {0}",
  "Start Sugar when I sign in": "A Sugar induljon, amikor bejelentkezem",
  "Start in the tray": "Indítás a tálcán",
  "How friends will see you": "Így látnak majd a barátaid",
  "The Hideout": "A Búvóhely",
  "Search all channels (Ctrl+K)": "Keresés minden csatornában (Ctrl+K)",
  "Server events": "A szerver eseményei",
  "Voice channel": "Hangcsatorna",
  "Leave server": "Kilépés a szerverről",
  "Open chat in its own window": "Csevegés megnyitása külön ablakban",
  "Search channel": "Keresés a csatornában",
  "Poll or event": "Szavazás vagy esemény",
  "Share a file": "Fájl megosztása",
  Message: "Üzenet",
  "Record a voice message": "Hangüzenet felvétele",
  "Friends and messages": "Barátok és üzenetek",
  "Pinned messages": "Kitűzött üzenetek",
  "Minimize to tray": "Kicsinyítés a tálcára",
  "Close to tray · Right-click for Quit":
    "Bezárás a tálcára · jobb kattintás: kilépés",
  "Close to tray": "Bezárás a tálcára",
  "Your crew, your server.": "A te csapatod, a te szervered.",
  "Peer-to-peer chat, voice & screen sharing":
    "Csevegés, beszéd és képernyőmegosztás közvetlenül egymás között",
  "Display name": "Megjelenő név",
  "Host a server": "Szerver hosztolása",
  "Server name": "Szerver neve",
  "TCP port": "TCP-port",
  Template: "Sablon",
  "Private invite": "Privát meghívó",
  "Server password · if required": "A szerver jelszava · ha kell",
  Inbox: "Postaláda",
  "Hold to talk": "Tartsd nyomva a beszédhez",
  Stats: "Adatok",
  "TEXT CHANNEL": "SZÖVEGES CSATORNA",
  Friends: "Barátok",
  "Choose a folder for automatic backups":
    "Válassz mappát az automatikus mentéseknek",
  "Show Sugar": "Sugar megjelenítése",
  "Quit Sugar": "Kilépés a Sugarból",
  "Sugar could not start": "A Sugar nem tudott elindulni",
  "Start Sugar again. If this keeps happening, install the latest version.":
    "Indítsd el újra a Sugart. Ha ez ismétlődik, telepítsd a legújabb verziót.",
  "The Sugar window keeps closing.": "A Sugar ablaka folyton bezárul.",
  "Your room is still open for your friends. Quitting closes it.":
    "A szobád továbbra is nyitva van a barátaidnak. Ha kilépsz, bezárul.",
  "Try again, or quit and start Sugar later.":
    "Próbáld újra, vagy lépj ki, és indítsd el később a Sugart.",
  "Sugar is not responding.": "A Sugar nem válaszol.",
  "You can wait, or restart the window. Sugar then returns to your room.":
    "Várhatsz, vagy újraindíthatod az ablakot. A Sugar ezután visszatér a szobádba.",
  Wait: "Várok",
  "Restart window": "Ablak újraindítása",
  "Sugar {0} could not be put back.": "A Sugar {0} nem állítható vissza.",
  "Sugar {0} did not start properly.": "A Sugar {0} nem indult el rendesen.",
  "{0} You can also download Sugar {1} from {2}.":
    "{0} A Sugar {1} innen is letölthető: {2}.",
  "You can go back to Sugar {0}. Your chats and settings stay on this computer.":
    "Visszatérhetsz a Sugar {0} verziójához. A csevegéseid és a beállításaid ezen a gépen maradnak.",
  "Your system will ask for approval.": "A rendszer jóváhagyást fog kérni.",
  "Go back to {0}": "Vissza erre: {0}",
  "Try {0} again": "Újra ezzel: {0}",
  Quit: "Kilépés",
  "Getting Sugar {0} ready. This can take a few minutes.":
    "A Sugar {0} előkészítése. Ez néhány percig tarthat.",
  "Save encrypted server backup": "Titkosított szervermentés készítése",
  "Sugar backup": "Sugar-mentés",
  "Save diagnostic report": "Hibakeresési jelentés mentése",
  Reader: "Olvasó",
  Member: "Tag",
  Moderator: "Moderátor",
  Owner: "Tulajdonos",
  Unread: "Olvasatlan",
  Mentions: "Említések",
  Pinned: "Kitűzött",
  Muted: "Némítva",
  Deafened: "Süketítve",
  Manage: "Kezelés",
  "GIFs & stickers": "GIF-ek és matricák",
  Study: "Tanulás",
  Community: "Közösség",
  Tide: "Dagály",
  Aurora: "Sarki fény",
  Dusk: "Alkony",
  Graphite: "Grafit",
  cpu: "processzor",
  bandwidth: "sávszélesség",
  other: "egyéb",
  new: "új",
  connecting: "kapcsolódik",
  connected: "kapcsolódva",
  disconnected: "megszakadt",
  failed: "sikertelen",
  closed: "bezárva",
  icon: "ikon",
  background: "háttér",
  look: "kinézet",
  "The Sugar window had to restart, so your microphone, camera and screen share are off.":
    "A Sugar ablaka újraindult, ezért a mikrofonod, a kamerád és a képernyőmegosztásod ki van kapcsolva.",
  "Your room had to restart, so your microphone, camera and screen share are off.":
    "A szobád újraindult, ezért a mikrofonod, a kamerád és a képernyőmegosztásod ki van kapcsolva.",
  Smileys: "Hangulatjelek",
  People: "Emberek",
  "Animals & nature": "Állatok és természet",
  "Food & drink": "Ételek és italok",
  Travel: "Utazás",
  Activities: "Tevékenységek",
  Objects: "Tárgyak",
  Symbols: "Szimbólumok",
  Flags: "Zászlók",
  "The system prompt was not approved.": "A rendszer kérését nem hagyták jóvá.",
  "The installer could not be downloaded. Check your internet connection and free disk space.":
    "A telepítőt nem sikerült letölteni. Ellenőrizd az internetkapcsolatot és a szabad helyet.",
  "The installation failed.": "A telepítés nem sikerült.",
  "There is no older version to go back to.":
    "Nincs régebbi verzió, amelyhez vissza lehetne térni.",
  "Check your invite and name": "Ellenőrizd a meghívót és a nevedet",
  "Backup failed ({0}).": "A mentés nem sikerült ({0}).",
  "Backup settings could not be saved. {0}":
    "A mentési beállításokat nem sikerült menteni. {0}",
  "There is not enough free space for the backup.":
    "Nincs elég szabad hely a mentéshez.",
  "Sugar cannot write to the backup folder.":
    "A Sugar nem tud írni a mentések mappájába.",
  "Enter the backup password again to resume backups.":
    "A mentések folytatásához add meg újra a jelszavukat.",
  "Enter a backup password of at least 10 characters.":
    "Legalább 10 karakteres jelszót adj meg a mentéshez.",
  "Choose between 1 and 720 hours between backups.":
    "A mentések között 1 és 720 óra telhet el.",
  "Keep between 1 and 100 backups.":
    "1 és 100 közötti számú mentést tarthatsz meg.",
  "The server was starting or stopping. Try again.":
    "A szerver épp indult vagy leállt. Próbáld újra.",
  "The backup folder is not available. Reconnect the drive or choose another folder.":
    "A mentések mappája nem érhető el. Csatlakoztasd újra a meghajtót, vagy válassz másik mappát.",
  "Sugar closed during the backup.": "A Sugar mentés közben bezárult.",
  "Backup saved, but older backups could not be removed.":
    "A mentés elkészült, de a régebbieket nem sikerült eltávolítani.",
  "Sugar is closing.": "A Sugar bezárul.",
  "Finish the other backup operation first.":
    "Előbb várd meg a másik mentési művelet végét.",
  "Finish the backup operation first": "Előbb várd meg a mentési művelet végét",
  "Stop hosting before managing backups":
    "A mentések kezeléséhez előbb állítsd le a hosztolást",
  "Room changed during backup": "A szoba megváltozott mentés közben",
  "Invalid backup": "Érvénytelen mentés",
  "Incomplete backup": "Hiányos mentés",
  "Wrong backup password or damaged backup":
    "Hibás jelszó, vagy sérült a mentés",
  "This server already exists. Restore into an empty profile to avoid overwriting it.":
    "Ez a szerver már létezik. A felülírás elkerüléséhez üres profilba állítsd vissza.",
  "Server stopped": "A szerver leállt",
  "Invalid invite": "Érvénytelen meghívó",
  "Invalid invite details": "Érvénytelen adatok a meghívóban",
  "Incomplete internet invite. Copy the full link.":
    "Hiányos internetes meghívó. A teljes linket másold ki.",
  "Internet invite unavailable. Check your connection and ask the host for a current link.":
    "Az internetes meghívó nem érhető el. Ellenőrizd a kapcsolatodat, és kérj friss linket a hoszttól.",
  "Use an IPv4 address or host name": "IPv4-címet vagy gépnevet adj meg",
  "Use at most 40 characters for the invite label":
    "A meghívó neve legfeljebb 40 karakter lehet",
  "Start hosting first": "Előbb indítsd el a hosztolást",
  "Nobody can take over": "Senki sem tudja átvenni",
  Cancelled: "Megszakítva",
  "Room storage full or unavailable":
    "A szoba tárhelye megtelt vagy nem érhető el",
  "Choose another status before joining voice":
    "A hangszobához előbb válts másik állapotra",
  "You cannot join that voice channel": "Ebbe a hangcsatornába nem léphetsz be",
  "Only moderators can manage this server":
    "Ezt a szervert csak moderátorok kezelhetik",
  "Only the owner can do that": "Ezt csak a tulajdonos teheti meg",
  "Reasons can have up to 200 characters":
    "Az indoklás legfeljebb 200 karakter lehet",
  "That member no longer exists": "Ez a tag már nem létezik",
  "You cannot remove yourself": "Magadat nem távolíthatod el",
  "Their computer is hosting this server right now":
    "Most az ő gépe hosztolja ezt a szervert",
  "You cannot remove a member with that role":
    "Ilyen rangú tagot nem távolíthatsz el",
  "Choose a ban between one minute and one year":
    "A kitiltás egy perc és egy év közötti lehet",
  "That ban no longer exists": "Ez a kitiltás már nem létezik",
  "That invite no longer exists": "Ez a meghívó már nem létezik",
  "That channel no longer exists": "Ez a csatorna már nem létezik",
  "Channel names use up to 26 letters, numbers, dashes or underscores":
    "A csatorna neve legfeljebb 26 betűből, számból, kötőjelből vagy alulvonásból állhat",
  "That channel name is not available": "Ez a csatornanév nem használható",
  "The last channel cannot be deleted": "Az utolsó csatorna nem törölhető",
  "Choose a valid role for this channel":
    "Válassz érvényes rangot ehhez a csatornához",
  "Choose between 1 and 120 minutes": "1 és 120 perc között válassz",
  "Invite labels can have up to 40 characters":
    "A meghívó neve legfeljebb 40 karakter lehet",
  "Too many invites. Revoke some first":
    "Túl sok a meghívó. Előbb vonj vissza néhányat",
  "Could not copy the server files": "A szerver fájljait nem sikerült másolni",
  "Your role cannot change shared emojis":
    "A te rangoddal nem módosíthatók a közös emojik",
  "Shared emojis are unavailable": "A közös emojik nem érhetők el",
  "That emoji name is not valid": "Ez az emojinév nem érvényes",
  "That picture cannot be shared": "Ezt a képet nem lehet megosztani",
  "That emoji name is already used": "Ez az emojinév már foglalt",
  "This server has the maximum number of emojis":
    "Ezen a szerveren már nem lehet több emoji",
  "That emoji no longer exists": "Ez az emoji már nem létezik",
  "You can only change emojis you added":
    "Csak a saját emojijaidat módosíthatod",
  "Your role can't create events":
    "A te rangoddal nem lehet eseményt létrehozni",
  "This server has the maximum number of events":
    "Ezen a szerveren már nem lehet több esemény",
  "You can plan up to 10 events at a time":
    "Egyszerre legfeljebb 10 eseményt tervezhetsz",
  "Choose a date and time": "Válassz dátumot és időpontot",
  "That event no longer exists": "Ez az esemény már nem létezik",
  "This event has too many answers": "Erre az eseményre már túl sok a válasz",
  "Only the creator and moderators can change this event":
    "Ezt az eseményt csak a létrehozója és a moderátorok módosíthatják",
  "Give the event a name of up to 80 characters":
    "Adj az eseménynek legfeljebb 80 karakteres nevet",
  "Descriptions can have up to 1000 characters":
    "A leírás legfeljebb 1000 karakter lehet",
  "Events can last up to 7 days": "Az esemény legfeljebb 7 napig tarthat",
  "An event has to end before it repeats":
    "Az eseménynek véget kell érnie, mielőtt megismétlődik",
  "That voice channel is not available": "Ez a hangcsatorna nem érhető el",
  "The time zone could not be read": "Az időzónát nem sikerült beolvasni",
  "Choose a time in the future": "Jövőbeli időpontot válassz",
  "Choose a date within two years": "Két éven belüli dátumot válassz",
  "That was a lot at once. Try again in a moment":
    "Ez egyszerre sok volt. Próbáld újra egy kicsit később",
  "Encrypted servers cannot be handed over":
    "Titkosított szervert nem lehet átadni",
  "Their Sugar disconnected before the server could move":
    "Lecsatlakozott a Sugarja, mielőtt a szerver átköltözött volna",
  "The server could not move in time, so it stays here":
    "A szerver nem tudott időben átköltözni, ezért itt marad",
  "The server is already moving": "A szerver már költözik",
  "This server cannot be handed over. Encrypted servers and server hosts stay where they are":
    "Ezt a szervert nem lehet átadni. A titkosított és a szervergépen futó szerverek a helyükön maradnak",
  "You can choose up to three stand-ins":
    "Legfeljebb három helyettest választhatsz",
  "Already chosen": "Már ki van választva",
  "They need to be online with the newest Sugar":
    "Online kell lennie a legújabb Sugarral",
  "Their computer is hosting right now. Take hosting back first":
    "Most az ő gépe hosztol. Előbb vedd vissza a hosztolást",
  "They are not a stand-in": "Nem helyettes",
  "The owner no longer needs a stand-in":
    "A tulajdonosnak már nem kell helyettes",
  "Your computer is hosting right now. Hand the server over first":
    "Most a te géped hosztol. Előbb add át a szervert",
  "You are not a stand-in": "Nem vagy helyettes",
  "The other computer could not start the server":
    "A másik gép nem tudta elindítani a szervert",
  "That computer is already hosting": "Az a gép már hosztol",
  "They are not online": "Nincs online",
  "The copy of the server is not complete yet. Try again in a moment":
    "A szerver másolata még nem teljes. Próbáld újra egy kicsit később",
  "The server is moving to another computer. Try again in a moment":
    "A szerver egy másik gépre költözik. Próbáld újra egy kicsit később",
  "Host could not save a message": "A hoszt nem tudott elmenteni egy üzenetet",
  "Room password needs 8 or more characters":
    "A szoba jelszava legalább 8 karakter legyen",
  "Invalid server name": "Érvénytelen szervernév",
  "Choose another status before joining a party":
    "A partyhoz előbb válts másik állapotra",
  "A party with that name is already running": "Ilyen nevű party már fut",
  "That party has ended": "Ez a party véget ért",
  "That game is already on the list": "Ez a játék már a listán van",
  "Nobody has voted yet": "Még senki sem szavazott",
  "That sound is too large": "Ez a hang túl nagy",
  "That sound could not be read": "Ezt a hangot nem sikerült beolvasni",
  "The highlight reel is full": "A legjobb pillanatok listája megtelt",
  "Write a question first": "Előbb írj be egy kérdést",
  "A poll needs 2 to 10 answers of up to 80 characters":
    "A szavazáshoz 2–10 válasz kell, egyenként legfeljebb 80 karakterrel",
  "Two answers are the same": "Két válasz megegyezik",
  "A poll can stay open for up to 30 days":
    "A szavazás legfeljebb 30 napig maradhat nyitva",
  "Your role can't post in this channel":
    "A te rangoddal nem lehet írni ebbe a csatornába",
  "Close one of your running polls first":
    "Előbb zárd le valamelyik futó szavazásodat",
  "This server has the maximum number of running polls":
    "Ezen a szerveren már nem futhat több szavazás",
  "The poll could not be posted": "A szavazást nem sikerült közzétenni",
  "That poll is closed": "Ez a szavazás le van zárva",
  "This poll has too many votes": "Ezen a szavazáson már túl sok a szavazat",
  "Only the author and moderators can close a poll":
    "Szavazást csak a szerzője és a moderátorok zárhatnak le",
  "Password required": "Jelszó szükséges",
  "Wrong password": "Hibás jelszó",
  "History passphrase needs at least 10 characters":
    "Az előzmények jelmondata legalább 10 karakter legyen",
  "Create a new server to enable encrypted history":
    "Titkosított előzményekhez hozz létre új szervert",
  "History passphrase required": "Az előzmények jelmondata szükséges",
  "Invalid passphrase": "Érvénytelen jelmondat",
  "Wrong history passphrase or damaged data":
    "Hibás jelmondat, vagy sérültek az adatok",
  "Use at most 8 search words": "Legfeljebb 8 keresőszót használj",
  "The search failed": "A keresés nem sikerült",
  "You cannot change that role": "Ezt a rangot nem módosíthatod",
  "This server has the maximum number of channels":
    "Ezen a szerveren már nem lehet több csatorna",
  "That message is too old to change": "Ez az üzenet túl régi a módosításhoz",
  "Voice messages can be up to 5 minutes long":
    "A hangüzenet legfeljebb 5 perces lehet",
  "That voice message is damaged": "Ez a hangüzenet sérült",
  "Too many voice messages are being sent. Try again in a moment":
    "Túl sok hangüzenet megy egyszerre. Próbáld újra egy kicsit később",
  "You sent a lot of voice messages. Wait a few minutes":
    "Sok hangüzenetet küldtél. Várj néhány percet",
  "The host could not save the voice message":
    "A hoszt nem tudta elmenteni a hangüzenetet",
  "The voice message could not be posted":
    "A hangüzenetet nem sikerült közzétenni",
  "Sending the voice message took too long":
    "A hangüzenet küldése túl sokáig tartott",
  "Hide Sugar": "A Sugar elrejtése",
  "Hide other apps": "Többi app elrejtése",
  "Undo": "Visszavonás",
  "Redo": "Újra",
  "Cut": "Kivágás",
  "Paste": "Beillesztés",
  "Select all": "Összes kijelölése",
  "Window": "Ablak",
  "Open System Settings": "Rendszerbeállítások megnyitása",
  "Restart Sugar": "A Sugar újraindítása",
  "Only the app of the selected window": "Csak a kiválasztott ablak appja",
  "macOS has to allow this first. Turn on SugarChat under Screen & System Audio Recording, then restart Sugar.": "Ezt előbb a macOS-nek engedélyeznie kell. Kapcsold be a SugarChatet a Képernyő- és rendszerhang-felvétel alatt, aztán indítsd újra a Sugart.",
  "Could not share with audio. Allow SugarChat in System Settings, under Privacy & Security and Screen & System Audio Recording, or choose video only.": "Hanggal nem sikerült megosztani. Engedélyezd a SugarChatet a Rendszerbeállításokban, az Adatvédelem és biztonság, azon belül a Képernyő- és rendszerhang-felvétel alatt, vagy válaszd a csak videó lehetőséget.",
  "macOS did not save this. Allow SugarChat in System Settings, under General and Login Items, then try again.": "A macOS nem mentette ezt el. Engedélyezd a SugarChatet a Rendszerbeállításokban, az Általános, azon belül a Bejelentkezési elemek alatt, aztán próbáld újra.",
  "Letter keys work inside Sugar. Global keys work in other apps while in voice. On a Mac keyboard, hold fn for F6 to F10.": "A betűgombok a Sugaron belül működnek. A globális gombok hanghívás közben más appokban is. Mac-billentyűzeten az F6–F10 gombokhoz tartsd nyomva az fn gombot.",
  "{0} and {1}": "{0} és {1}",
};
if (typeof module !== "undefined") module.exports = hungarian;
