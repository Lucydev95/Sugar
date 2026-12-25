"use strict";
// Polish. The key is the English text, see lang.js. A list holds the forms for 1, 2 to 4
// and 5 or more.
const polish = {
  "Only join hosts you trust. The host can see your IP address, other members can't.":
    "Dołączaj tylko do zaufanych hostów. Host może zobaczyć Twój adres IP, inni członkowie nie.",
  "Only join hosts you trust. Members can see your IP address. You can hide it in Settings, under Network & updates.":
    "Dołączaj tylko do zaufanych hostów. Członkowie mogą zobaczyć Twój adres IP. Możesz go ukryć w Ustawieniach, w sekcji Sieć i aktualizacje.",
  "Internet invitation · Join only if you trust the sender. The host can see your IP, other members can't. Your microphone and camera start off.":
    "Zaproszenie internetowe · Dołącz tylko, jeśli ufasz nadawcy. Host może zobaczyć Twoje IP, inni członkowie nie. Mikrofon i kamera będą na początku wyłączone.",
  "Internet invitation · Join only if you trust the sender. Members may see your IP. Your microphone and camera start off.":
    "Zaproszenie internetowe · Dołącz tylko, jeśli ufasz nadawcy. Członkowie mogą zobaczyć Twoje IP. Mikrofon i kamera będą na początku wyłączone.",
  "Settings saved. Leave and join again to change who can see your IP.":
    "Zapisano ustawienia. Wyjdź i dołącz ponownie, aby zmienić, kto widzi Twoje IP.",
  "Hide my IP from other members": "Ukryj moje IP przed innymi członkami",
  "Your calls, camera, streams, private messages and files then go through the host's PC. The host still sees your IP address. This adds some delay and uses the host's internet, so your streams are limited to 8 Mbps. It starts the next time you join a server. It can't hide you on servers you host, or while you host for someone else, because members connect to your PC then.":
    "Twoje rozmowy, kamera, transmisje, prywatne wiadomości i pliki przechodzą wtedy przez komputer hosta. Host nadal widzi Twój adres IP. Powoduje to niewielkie opóźnienie i zużywa internet hosta, dlatego Twoje transmisje są ograniczone do 8 Mb/s. Zacznie działać, gdy następnym razem dołączysz do serwera. Nie ukryje Cię na serwerach, które hostujesz, ani gdy hostujesz za kogoś innego, bo członkowie łączą się wtedy z Twoim komputerem.",
  "Optional. Use your own TURN service. Credentials stay in memory until you quit. Rejoin to apply. If you require the relay, it carries your traffic instead of the host. Without relay-only mode, Sugar can route media through the room if direct connections fail.":
    "Opcjonalne. Użyj własnej usługi TURN. Dane logowania pozostają w pamięci do zamknięcia. Dołącz ponownie, aby je zastosować. Jeśli wymusisz przekaźnik, to on przesyła Twój ruch zamiast hosta. Bez wymuszonego przekaźnika Sugar może przesyłać multimedia przez pokój, gdy połączenia bezpośrednie zawiodą.",
  "This counts only traffic passing through this server. Calls, streams and files usually go directly between people and are not included, except when a direct connection fails or a member hides their IP. Then the server passes them on.":
    "Liczony jest tylko ruch przechodzący przez ten serwer. Rozmowy, transmisje i pliki zwykle idą bezpośrednio między osobami i nie są wliczane, chyba że połączenie bezpośrednie zawiedzie albo członek ukrywa swoje IP. Wtedy przekazuje je serwer.",
  "Graphics acceleration is off because the graphics driver kept failing. You can turn it on again in Settings, under Startup & data.":
    "Akceleracja grafiki jest wyłączona, bo sterownik graficzny ciągle zawodził. Włączysz ją ponownie w Ustawieniach, w sekcji Uruchamianie i dane.",
  "Startup & data": "Uruchamianie i dane",
  "GIF search": "Wyszukiwanie GIF-ów",
  "Sent a GIF": "Wysłano GIF",
  "This GIF could not be loaded.": "Nie udało się wczytać tego GIF-a.",
  "GIF from KLIPY": "GIF z KLIPY",
  "Loading it shows KLIPY your IP address.":
    "Wczytanie go pokaże KLIPY Twój adres IP.",
  Show: "Pokaż",
  "Always show": "Zawsze pokazuj",
  "Search GIFs with KLIPY?": "Wyszukiwać GIF-y w KLIPY?",
  "KLIPY is an outside company with its own rules. It did not make or approve Sugar. It gets the words you search for and your IP address. GIFs that others send you load from KLIPY too. It never gets your name or your messages.":
    "KLIPY to zewnętrzna firma z własnymi zasadami. Nie stworzyła ani nie zatwierdziła Sugar. Otrzymuje wyszukiwane przez Ciebie słowa i Twój adres IP. GIF-y wysyłane przez innych też wczytują się z KLIPY. Nigdy nie otrzymuje Twojej nazwy ani wiadomości.",
  "KLIPY is for people aged 13 or older, and 16 or older in the EU. You can turn this off again in Settings, under Network & updates.":
    "KLIPY jest dla osób, które mają co najmniej 13 lat, a w UE co najmniej 16 lat. Możesz to później wyłączyć w Ustawieniach, w sekcji Sieć i aktualizacje.",
  "Turn on": "Włącz",
  "Keep off": "Pozostaw wyłączone",
  "Its privacy policy": "Polityka prywatności KLIPY",
  "Too many searches right now. Try again in a while.":
    "Zbyt wiele wyszukiwań. Spróbuj ponownie za jakiś czas.",
  "KLIPY could not be reached. Check your connection and try again.":
    "Nie udało się połączyć z KLIPY. Sprawdź połączenie i spróbuj ponownie.",
  "GIF search is not available in this version.":
    "Wyszukiwanie GIF-ów nie jest dostępne w tej wersji.",
  "GIF search and GIFs from KLIPY": "Wyszukiwanie GIF-ów i GIF-y z KLIPY",
  "KLIPY is an outside company. While this is on, it gets your GIF searches and your IP address.":
    "KLIPY to zewnętrzna firma. Gdy ta opcja jest włączona, otrzymuje Twoje wyszukiwania GIF-ów i Twój adres IP.",
  "Your data": "Twoje dane",
  "Open folder": "Otwórz folder",
  "The folder could not be opened.": "Nie udało się otworzyć folderu.",
  "That did not work. Nothing was deleted.":
    "To się nie udało. Nic nie zostało usunięte.",
  "Delete everything…": "Usuń wszystko…",
  "Uninstall Sugar…": "Odinstaluj Sugar…",
  "Your chats, servers and settings stay on this computer when you uninstall SugarChat, and come back when you install it again. Windows does not let Store apps ask about this. To leave nothing behind, choose Delete everything first, then uninstall.":
    "Twoje czaty, serwery i ustawienia zostają na tym komputerze, gdy odinstalujesz SugarChat, i wracają, gdy zainstalujesz go ponownie. Windows nie pozwala aplikacjom ze Sklepu o to pytać. Aby nic nie zostało, najpierw wybierz Usuń wszystko, a potem odinstaluj.",
  "Your chats, servers and settings are in a folder on this computer. When you uninstall Sugar, it asks if you want to keep them. Kept chats come back when you install Sugar again.":
    "Twoje czaty, serwery i ustawienia są w folderze na tym komputerze. Gdy odinstalujesz Sugar, zapyta, czy chcesz je zachować. Zachowane czaty wrócą, gdy zainstalujesz Sugar ponownie.",
  "Your chats, servers and settings are in a folder in your home. They stay there when you uninstall Sugar, and come back when you install it again.":
    "Twoje czaty, serwery i ustawienia są w folderze w Twoim katalogu domowym. Zostają tam, gdy odinstalujesz Sugar, i wracają, gdy zainstalujesz go ponownie.",
  "Delete all Sugar data on this computer?":
    "Usunąć wszystkie dane Sugar z tego komputera?",
  "This deletes your chats, private messages, settings and every server you host here, for all of its members. It cannot be undone.\n\nFiles, clips and backups you saved elsewhere stay.":
    "Spowoduje to usunięcie Twoich czatów, prywatnych wiadomości, ustawień i każdego serwera, który tu hostujesz, dla wszystkich jego członków. Nie można tego cofnąć.\n\nPliki, klipy i kopie zapasowe zapisane gdzie indziej zostaną.",
  "Delete everything": "Usuń wszystko",
  "Uninstall Sugar?": "Odinstalować Sugar?",
  "You can keep your chats, servers and settings on this computer. They come back when you install Sugar again.":
    "Możesz zachować czaty, serwery i ustawienia na tym komputerze. Wrócą, gdy zainstalujesz Sugar ponownie.",
  "Uninstall and keep my chats": "Odinstaluj i zachowaj moje czaty",
  "Sugar could not be uninstalled.": "Nie udało się odinstalować Sugar.",
  "Nothing was deleted. Try again, or use your software center.":
    "Nic nie zostało usunięte. Spróbuj ponownie lub użyj centrum oprogramowania.",
  OK: "OK",
  Restore: "Przywróć",
  Maximize: "Maksymalizuj",
  "Join server": "Dołącz do serwera",
  "Create & host": "Utwórz i hostuj",
  "History stays on this computer. Keep -Sugar- open to host.":
    "Historia zostaje na tym komputerze. Aby hostować, nie zamykaj -Sugar-.",
  "Some saved rooms could not be read. Their files were left in place.":
    "Nie udało się odczytać niektórych zapisanych pokoi. Ich pliki zostały na miejscu.",
  "Show which servers have people online":
    "Pokazuj, na których serwerach ktoś jest online",
  "While the start screen is open, Sugar asks the servers you joined every minute. Their hosts can see your IP address then.":
    "Gdy ekran startowy jest otwarty, Sugar co minutę pyta serwery, do których już dołączono. Ich hosty mogą wtedy zobaczyć Twój adres IP.",
  "Someone is online": "Ktoś jest online",
  "Your servers": "Twoje serwery",
  "Remove {0} from the list?": "Usunąć z listy: {0}?",
  "Remove from the list": "Usuń z listy",
  "Only this list changes. To come back later, you need an invite again.":
    "Zmieni się tylko ta lista. Aby później wrócić, potrzebne będzie nowe zaproszenie.",
  "Host again": "Hostuj ponownie",
  "Enter your display name": "Wpisz swoją nazwę wyświetlaną",
  "Paste an invite": "Wklej zaproszenie",
  "Connecting…": "Łączenie…",
  "Reconnecting…": "Ponowne łączenie…",
  "Retrying in {0} seconds. Microphone and screen sharing will stay off.":
    "Ponowna próba za {0} s. Mikrofon i udostępnianie ekranu pozostaną wyłączone.",
  Cancel: "Anuluj",
  "Stop hosting?": "Zatrzymać hostowanie?",
  "Everyone will disconnect. You can reopen this server with its saved history.":
    "Wszyscy zostaną rozłączeni. Możesz później otworzyć ten serwer z zapisaną historią.",
  "Stop server": "Zatrzymaj serwer",
  "Invite friends": "Zaproś znajomych",
  "Share a private internet link. No router setup needed. Keep this server open. Anyone who joins can read recent messages in the channels open to them.":
    "Udostępnij prywatny link internetowy. Nie trzeba konfigurować routera. Nie zamykaj tego serwera. Każdy, kto dołączy, może przeczytać ostatnie wiadomości na dostępnych dla niego kanałach.",
  "No expiry": "Bez wygaśnięcia",
  "Copy internet invite": "Skopiuj zaproszenie internetowe",
  "Connecting to relay…": "Łączenie z przekaźnikiem…",
  "Internet invite copied. Send it privately.":
    "Skopiowano zaproszenie internetowe. Wyślij je prywatnie.",
  "Could not reach the relay. Retry or use the local invite below.":
    "Nie udało się połączyć z przekaźnikiem. Spróbuj ponownie lub użyj zaproszenia lokalnego poniżej.",
  "Uses Iroh relays for encrypted connections. {0} People who already joined stay members when a link ends.":
    "Używa przekaźników Iroh do szyfrowanych połączeń. {0} Osoby, które już dołączyły, pozostają członkami, gdy link przestanie działać.",
  "Internet links keep working when a stand-in takes over.":
    "Linki internetowe działają nadal, gdy serwer przejmie zastępca.",
  "Internet links also stop working when you stop hosting.":
    "Linki internetowe przestają też działać, gdy zatrzymasz hostowanie.",
  "Direct connection · optional": "Połączenie bezpośrednie · opcjonalne",
  "For a direct LAN or VPN invite, use your address on that network. TCP port {0}.":
    "Do bezpośredniego zaproszenia przez LAN lub VPN użyj swojego adresu w tej sieci. Port TCP: {0}.",
  "The options above apply to this link too. You can see and revoke links in Server settings.":
    "Powyższe opcje dotyczą też tego linku. Linki możesz przeglądać i unieważniać w Ustawieniach serwera.",
  "Direct connection address": "Adres połączenia bezpośredniego",
  "Copy private invite": "Skopiuj prywatne zaproszenie",
  "Invite copied": "Skopiowano zaproszenie",
  "Could not create the invite. Try again.":
    "Nie udało się utworzyć zaproszenia. Spróbuj ponownie.",
  " (you)": " (Ty)",
  "Peer-to-peer connected": "Połączenie bezpośrednie między członkami",
  "Host chat fallback": "Czat przez hosta",
  Draft: "Szkic",
  "The gathering spot for everyone.": "Miejsce spotkań dla wszystkich.",
  "Find teammates and plan a session.":
    "Znajdź graczy do drużyny i zaplanujcie grę.",
  "Anything else on your mind?": "Chcesz pogadać o czymś innym?",
  "No channels": "Brak kanałów",
  "Welcome to #{0}": "Witaj na kanale #{0}",
  "Nothing to read yet": "Nie ma jeszcze nic do czytania",
  "A custom channel for this server.": "Własny kanał tego serwera.",
  "No text channels are open to your role.":
    "Twoja rola nie ma dostępu do żadnego kanału tekstowego.",
  "Your role can't post in this channel.":
    "Twoja rola nie pozwala pisać na tym kanale.",
  "Password required or incorrect. Try again.":
    "Wymagane hasło lub hasło jest nieprawidłowe. Spróbuj ponownie.",
  "You joined this server from another device.":
    "Dołączono do tego serwera z innego urządzenia.",
  "●  Connected": "●  Połączono",
  "●  Hosting locally": "●  Hostowanie lokalne",
  "Finish connecting first, then open the invite again.":
    "Poczekaj na zakończenie łączenia, a potem otwórz zaproszenie ponownie.",
  "Open another server?": "Otworzyć inny serwer?",
  "This will stop your server and disconnect everyone.":
    "To zatrzyma Twój serwer i rozłączy wszystkich.",
  "Leave this server and review the new invite?":
    "Opuścić ten serwer i sprawdzić nowe zaproszenie?",
  "Stay here": "Zostań tutaj",
  "Stop hosting and review": "Zatrzymaj hostowanie i sprawdź",
  "Leave and review": "Opuść i sprawdź",
  "Drag to resize. Double-click to reset.":
    "Przeciągnij, aby zmienić rozmiar. Kliknij dwukrotnie, aby zresetować.",
  "{0} pixels": "{0} pikseli",
  "Resize channels": "Zmień rozmiar panelu kanałów",
  "Resize members": "Zmień rozmiar panelu członków",
  "Resize streams": "Zmień rozmiar streamów",
  channels: "kanały",
  members: "członkowie",
  "There is no room beside the chat yet. Make the window wider or hide a panel.":
    "Obok czatu nie ma jeszcze miejsca. Poszerz okno lub ukryj panel.",
  "Move {0} to the left side": "Przenieś na lewą stronę: {0}",
  "Move {0} to the right side": "Przenieś na prawą stronę: {0}",
  "{0}. Drag or press Enter.": "{0}. Przeciągnij lub naciśnij Enter.",
  "Put streams beside the chat": "Umieść streamy obok czatu",
  "Put streams above the chat": "Umieść streamy nad czatem",
  Panels: "Panele",
  "Drag the line beside a panel to resize it, or the dots at its top to move it to the other side. Buttons above the chat hide and show panels.":
    "Przeciągnij linię obok panelu, aby zmienić jego rozmiar, albo kropki na górze, aby przenieść go na drugą stronę. Przyciski nad czatem ukrywają i pokazują panele.",
  "Reset layout": "Resetuj układ",
  "Undo reset": "Cofnij reset",
  "{0}×{1} · {2} fps": "{0}×{1} · {2} fps",
  "Waiting for video": "Oczekiwanie na wideo",
  "Full screen unavailable. Try maximizing the window.":
    "Pełny ekran jest niedostępny. Spróbuj zmaksymalizować okno.",
  "Stop watching": "Przestań oglądać",
  Video: "Wideo",
  "{0} fps encoded": "{0} kodowanych fps",
  "Limited by {0}": "Ograniczenie: {0}",
  "Sharing {0}{1}": "Udostępnianie: {0}{1}",
  " · Audio on": " · Dźwięk włączony",
  "Waiting for viewers": "Oczekiwanie na widzów",
  "Waiting for playback data": "Oczekiwanie na dane odtwarzania",
  "Measuring playback": "Pomiar odtwarzania",
  "WebCodecs · software preferred": "WebCodecs · preferowane programowe",
  "WebCodecs · GPU preferred": "WebCodecs · preferowane GPU",
  "Source resized · restarting":
    "Zmieniono rozmiar źródła · ponowne uruchamianie",
  "Encoder unavailable · WebRTC fallback":
    "Koder niedostępny · zastępczo WebRTC",
  "WebRTC automatic": "WebRTC automatycznie",
  "Requested combination unavailable · WebRTC fallback":
    "Wybrana kombinacja niedostępna · zastępczo WebRTC",
  "{0} · {1} · starting": "{0} · {1} · uruchamianie",
  "{0} · {1} · {2} fps encoded": "{0} · {1} · {2} kodowanych fps",
  "Source format changed": "Zmienił się format źródła",
  "Output unavailable. Choose a device in Settings.":
    "Wyjście niedostępne. Wybierz urządzenie w Ustawieniach.",
  "Could not configure media for {0}":
    "Nie udało się skonfigurować multimediów dla: {0}",
  "Unmute mic": "Włącz mikrofon",
  "Mute mic": "Wycisz mikrofon",
  "Stop sharing": "Zakończ udostępnianie",
  "Share screen": "Udostępnij ekran",
  "Check microphone permission and audio devices in Settings.":
    "Sprawdź uprawnienia mikrofonu i urządzenia audio w Ustawieniach.",
  "Click a voice room to play sounds.":
    "Kliknij pokój głosowy, aby odtwarzać dźwięki.",
  Soundboard: "Panel dźwięków",
  "Sounds play for everyone in your voice channel, even with your mic muted.":
    "Dźwięki słyszą wszyscy na Twoim kanale głosowym, nawet gdy mikrofon jest wyciszony.",
  "Add a meme clip from this computer": "Dodaj dźwięk z tego komputera",
  "Unable to open this audio file. Try WAV or MP3.":
    "Nie można otworzyć tego pliku audio. Spróbuj WAV lub MP3.",
  " Ctrl+Alt+{0}": " Ctrl+Alt+{0}",
  "Remove {0}": "Usuń: {0}",
  "📯  Air horn": "📯  Trąbka",
  "🎺  Sad trombone": "🎺  Smutny puzon",
  "🪙  Power up": "🪙  Wzmocnienie",
  "💥  Bass drop": "💥  Bass drop",
  "👾  Game over": "👾  Koniec gry",
  "🎉  Victory": "🎉  Zwycięstwo",
  "Noise removal stopped working. Your mic is still on.":
    "Usuwanie szumów przestało działać. Mikrofon jest nadal włączony.",
  "Voice effect stopped working. Your mic is still on.":
    "Efekt głosu przestał działać. Mikrofon jest nadal włączony.",
  Bass: "Basy",
  Mids: "Średnie",
  Treble: "Wysokie",
  Flat: "Neutralny",
  "Clearer voice": "Wyraźniejszy głos",
  Warmer: "Cieplejszy",
  "Less harsh": "Mniej ostry",
  "Local storage full. Equalizer changes last until you close Sugar.":
    "Pamięć lokalna jest pełna. Zmiany korektora będą działać do zamknięcia Sugar.",
  "Equalizer and spatial voice stopped working. You can still hear.":
    "Korektor i dźwięk przestrzenny przestały działać. Nadal wszystko słychać.",
  "Voice equalizer": "Korektor głosu",
  "Equalizer · saved for this person": "Korektor · zapisany dla tej osoby",
  Reset: "Resetuj",
  "Reset equalizer": "Resetuj korektor",
  "{0} decibels": "{0} decybeli",
  "Equalizer presets": "Ustawienia korektora",
  "Microphone unavailable. Check Settings and rejoin.":
    "Mikrofon niedostępny. Sprawdź Ustawienia i dołącz ponownie.",
  "Could not reopen the mic. Still using its previous settings.":
    "Nie udało się ponownie otworzyć mikrofonu. Działa z poprzednimi ustawieniami.",
  "Music quality was not changed. The host may need to update Sugar.":
    "Jakość muzyczna nie została zmieniona. Host może potrzebować nowszej wersji Sugar.",
  "Sends mics in stereo at a higher bitrate, without echo cancellation, noise removal, gate or effects. Use headphones.":
    "Wysyła dźwięk mikrofonów w stereo z wyższą przepływnością, bez usuwania echa i szumów, bramki i efektów. Używaj słuchawek.",
  "No donation page": "Brak strony darowizn",
  "Output switching unavailable": "Nie można przełączyć wyjścia",
  Undeafen: "Włącz dźwięk",
  Deafen: "Wyłącz dźwięk",
  Talking: "Mówisz",
  "Hold {0} to talk here": "Przytrzymaj {0}, aby tu mówić",
  "Video encoder": "Koder wideo",
  "Auto · best available": "Auto · najlepszy dostępny",
  "WebRTC · compatibility": "WebRTC · zgodność",
  "Preferred codec": "Preferowany kodek",
  "Auto · match viewer": "Auto · dopasuj do widza",
  "Checking video encoders…": "Sprawdzanie koderów wideo…",
  "Chromium negotiates the codec for each viewer.":
    "Chromium uzgadnia kodek z każdym widzem.",
  "Available · {0}": "Dostępne · {0}",
  "No matching driver detected. Auto can also use WebCodecs. WebRTC remains available.":
    "Nie wykryto pasującego sterownika. Tryb Auto może też użyć WebCodecs. WebRTC pozostaje dostępne.",
  Resolution: "Rozdzielczość",
  "HD · 720p": "HD · 720p",
  "Full HD · 1080p": "Full HD · 1080p",
  "QHD · 1440p": "QHD · 1440p",
  "Frame rate": "Liczba klatek",
  "Max bitrate per viewer": "Maks. przepływność na widza",
  "When bandwidth drops": "Gdy spada przepustowość",
  "Gaming · keep resolution": "Gry · zachowaj rozdzielczość",
  "Favor motion": "Preferuj płynność",
  "Favor resolution": "Preferuj rozdzielczość",
  "Support Sugar": "Wesprzyj Sugar",
  "Opened {0} in your browser. Donations are optional and unlock nothing.":
    "Otwarto w przeglądarce: {0}. Darowizny są dobrowolne i niczego nie odblokowują.",
  "Could not open your browser. The page is {0}":
    "Nie udało się otworzyć przeglądarki. Adres strony: {0}",
  "Optional donation. Opens {0} in your browser.":
    "Dobrowolna darowizna. Otwiera w przeglądarce: {0}.",
  Settings: "Ustawienia",
  "Voice & audio": "Głos i dźwięk",
  "Screen sharing": "Udostępnianie ekranu",
  "Network & updates": "Sieć i aktualizacje",
  Appearance: "Wygląd",
  Language: "Język",
  "Same as this computer": "Taki jak na komputerze",
  Notifications: "Powiadomienia",
  "Devices and test": "Urządzenia i test",
  "Microphone level after cleanup and effects":
    "Poziom mikrofonu po oczyszczeniu i efektach",
  "Test mic": "Testuj mikrofon",
  "Refresh devices": "Odśwież urządzenia",
  "Mic paused · too loud": "Mikrofon wstrzymany · za głośno",
  "The test plays your mic the way friends hear it, and only to you. Wear headphones to avoid feedback.":
    "Test odtwarza mikrofon tak, jak słyszą go znajomi, i tylko dla Ciebie. Załóż słuchawki, aby uniknąć sprzężenia.",
  "Microphone cleanup": "Oczyszczanie mikrofonu",
  "AI noise removal": "Usuwanie szumów AI",
  "Remove keyboard and mouse clicks": "Usuwaj kliknięcia klawiatury i myszy",
  "Noise suppression": "Tłumienie szumów",
  "Echo cancellation": "Usuwanie echa",
  "Automatic mic volume": "Automatyczna głośność mikrofonu",
  "Background noise gate": "Bramka szumów tła",
  "Loud mic cutoff": "Odcięcie głośnego mikrofonu",
  "A higher gate blocks louder background sounds. Mic peaks at or above the cutoff pause your voice until it stays below the limit for ¼ second. Lower is stricter, 0 is off. Right-click a member to adjust their incoming cutoff.":
    "Wyższa bramka blokuje głośniejsze dźwięki tła. Gdy szczyty mikrofonu osiągną próg odcięcia, Twój głos jest wstrzymywany, aż przez ¼ sekundy pozostanie poniżej limitu. Niższa wartość jest surowsza, 0 wyłącza. Kliknij członka prawym przyciskiem, aby ustawić odcięcie dla jego głosu.",
  "Voice effect": "Efekt głosu",
  "Voice changer": "Zmieniacz głosu",
  None: "Brak",
  Deep: "Niski",
  High: "Wysoki",
  Chipmunk: "Wiewiórka",
  Giant: "Olbrzym",
  Robot: "Robot",
  Radio: "Radio",
  Cave: "Jaskinia",
  Alien: "Kosmita",
  Levels: "Poziomy",
  "Microphone gain": "Wzmocnienie mikrofonu",
  "Voice playback": "Głośność rozmów",
  "Soundboard level": "Poziom panelu dźwięków",
  "Stream playback": "Głośność streamów",
  "Voice mode": "Tryb głosu",
  "Open mic": "Otwarty mikrofon",
  "Push to talk": "Naciśnij i mów",
  "Talk key in -Sugar-": "Klawisz mówienia w -Sugar-",
  "Global hold key · push-to-talk mode":
    "Globalny klawisz · tryb „naciśnij i mów”",
  Off: "Wył.",
  "Letter keys work inside Sugar. Global keys work in other apps on Windows and X11 while in voice.":
    "Klawisze literowe działają w Sugar. Globalne klawisze działają podczas rozmowy także w innych aplikacjach w Windows i X11.",
  Listening: "Słuchanie",
  "Spreads friends out around you. Works best with headphones.":
    "Rozmieszcza znajomych wokół Ciebie. Najlepiej działa ze słuchawkami.",
  "Noise suppression is off while AI noise removal does its job.":
    "Tłumienie szumów jest wyłączone, gdy działa usuwanie szumów AI.",
  "AI noise removal is unavailable. Noise suppression is used instead.":
    "Usuwanie szumów AI jest niedostępne. Zamiast niego działa tłumienie szumów.",
  "Turn on AI noise removal to filter clicks too.":
    "Włącz usuwanie szumów AI, aby filtrować też kliknięcia.",
  "Defaults for your next share. You can adjust them each time you choose a game, window or monitor.":
    "Domyślne ustawienia następnego udostępniania. Możesz je zmienić przy każdym wyborze gry, okna lub monitora.",
  "The capture source, encoder and connection determine the quality viewers receive. A higher bitrate uses more upload bandwidth for each viewer.":
    "Jakość u widzów zależy od źródła, kodera i połączenia. Wyższa przepływność zużywa więcej łącza wysyłania na każdego widza.",
  "Join a server to choose which of its messages you hear about.":
    "Dołącz do serwera, aby wybrać, o których wiadomościach chcesz wiedzieć.",
  "Save settings": "Zapisz ustawienia",
  "Device list refreshed.": "Odświeżono listę urządzeń.",
  Microphone: "Mikrofon",
  "Headphones or speakers": "Słuchawki lub głośniki",
  "Unavailable · choose another": "Niedostępne · wybierz inne",
  "System default": "Domyślne systemowe",
  "Could not read the device list.": "Nie udało się odczytać listy urządzeń.",
  "Using {0} while it is connected. Pick a device to change that.":
    "Używane, dopóki jest podłączone: {0}. Wybierz urządzenie, aby to zmienić.",
  "Your usual device is disconnected. Sugar returns to it when it is back.":
    "Twoje zwykłe urządzenie jest odłączone. Sugar wróci do niego, gdy znów się pojawi.",
  "That microphone was disconnected.": "Ten mikrofon został odłączony.",
  "That device is unavailable. Choose another one.":
    "To urządzenie jest niedostępne. Wybierz inne.",
  "Test stopped.": "Test zatrzymany.",
  "Stop test": "Zatrzymaj test",
  "That output was disconnected.": "To wyjście zostało odłączone.",
  "{0}Only you hear this test. Friends in voice can't hear you until it stops.":
    "{0}Tylko Ty słyszysz ten test. Znajomi w rozmowie nie słyszą Cię, dopóki się nie skończy.",
  "This is a music channel, so cleanup and effects are off. ":
    "To kanał muzyczny, więc oczyszczanie i efekty są wyłączone. ",
  "Only you hear this test.": "Tylko Ty słyszysz ten test.",
  "Check microphone access or choose another device.":
    "Sprawdź dostęp do mikrofonu lub wybierz inne urządzenie.",
  "Playing two notes on the selected output.":
    "Odtwarzanie dwóch dźwięków na wybranym wyjściu.",
  "Voice playback volume is zero.": "Głośność rozmów wynosi zero.",
  "That output is unavailable. Try a different device.":
    "To wyjście jest niedostępne. Spróbuj innego urządzenia.",
  "Settings saved. Sugar changes its language the next time it starts.":
    "Zapisano ustawienia. Sugar zmieni język przy następnym uruchomieniu.",
  "Settings saved": "Zapisano ustawienia",
  "Could not switch devices. Check access or select System default.":
    "Nie udało się przełączyć urządzeń. Sprawdź dostęp lub wybierz Domyślne systemowe.",
  "Global shortcut unavailable. Use the mic button.":
    "Skrót globalny niedostępny. Użyj przycisku mikrofonu.",
  "Microphone changed": "Zmieniono mikrofon",
  "Switched to {0}": "Przełączono na: {0}",
  "Back to your usual audio devices": "Przywrócono zwykłe urządzenia audio",
  "Your usual audio device is disconnected. Using another one for now.":
    "Twoje zwykłe urządzenie audio jest odłączone. Na razie używane jest inne.",
  "Microphone disconnected. Using another one.":
    "Mikrofon odłączony. Używany jest inny.",
  "Microphone disconnected. Check Settings.":
    "Mikrofon odłączony. Sprawdź Ustawienia.",
  "Be kind. No harassment, threats, hate or bullying.":
    "Traktuj innych życzliwie. Zakaz nękania, gróźb, nienawiści i znęcania się.",
  "Never share sexual content that involves minors. It is illegal and must be reported to the police.":
    "Nigdy nie udostępniaj treści seksualnych z udziałem nieletnich. Są nielegalne i trzeba je zgłosić policji.",
  "Do not share private information or intimate pictures of someone without their consent.":
    "Nie udostępniaj czyichś prywatnych informacji ani intymnych zdjęć bez zgody tej osoby.",
  "No violent extremism, no encouraging self-harm, nothing illegal.":
    "Zakaz brutalnego ekstremizmu, zachęcania do samookaleczania i wszystkiego, co nielegalne.",
  "No malware, scams or spam.":
    "Zakaz złośliwego oprogramowania, oszustw i spamu.",
  "Only share what you have the right to share.":
    "Udostępniaj tylko to, do czego masz prawo.",
  "Content that harms children": "Treści krzywdzące dzieci",
  "Harassment or bullying": "Nękanie lub znęcanie się",
  "Hate or threats": "Nienawiść lub groźby",
  "Sexual content": "Treści seksualne",
  "Violence or self-harm": "Przemoc lub samookaleczanie",
  "Spam, scam or malware": "Spam, oszustwo lub złośliwe oprogramowanie",
  "Private information": "Prywatne informacje",
  "Something else": "Coś innego",
  "Rules and safety": "Zasady i bezpieczeństwo",
  "Messages, files, voice and streams in Sugar come from the people in each server, not from the makers of Sugar. These rules apply everywhere:":
    "Wiadomości, pliki, rozmowy i streamy w Sugar pochodzą od osób na poszczególnych serwerach, a nie od twórców Sugar. Te zasady obowiązują wszędzie:",
  "The owner and moderators of a server can remove people, and the owner can delete messages. You can also mute someone from their profile, or leave the server.":
    "Właściciel i moderatorzy serwera mogą usuwać osoby, a właściciel może usuwać wiadomości. Możesz też wyciszyć kogoś w jego profilu albo opuścić serwer.",
  "If you come across content that harms children, tell the police or a hotline in your country. Never save, screenshot or forward it, not even as proof.":
    "Jeśli natrafisz na treści krzywdzące dzieci, powiadom policję lub infolinię w swoim kraju. Nigdy ich nie zapisuj, nie rób zrzutów ekranu i nie przesyłaj dalej, nawet jako dowodu.",
  Report: "Zgłoś",
  Hotlines: "Infolinie",
  Online: "Online",
  Privacy: "Prywatność",
  "Reason: {0}": "Powód: {0}",
  "About: {0}{1}": "Dotyczy: {0}{1}",
  "Message: {0}": "Wiadomość: {0}",
  "(Please describe what happened)": "(Opisz, co się stało)",
  "Do not add, forward or ask for the pictures, videos or links, not even as proof. The police or a hotline needs to know about this: inhope.org":
    "Nie dodawaj, nie przesyłaj dalej i nie proś o zdjęcia, filmy ani linki, nawet jako dowód. Musi się o tym dowiedzieć policja lub infolinia: inhope.org",
  "Report\n{0}": "Zgłoszenie\n{0}",
  "Sugar runs on people's own computers. The maker of Sugar cannot see, change or delete anything in a server, or find out who someone is. If you think something is illegal, report it to the police.":
    "Sugar działa na własnych komputerach użytkowników. Twórca Sugar nie może niczego zobaczyć, zmienić ani usunąć na żadnym serwerze ani ustalić, kim ktoś jest. Jeśli uważasz, że coś jest nielegalne, zgłoś to policji.",
  "About: {0}": "Dotyczy: {0}",
  "What happened?": "Co się stało?",
  Reason: "Powód",
  Details: "Szczegóły",
  "Tell the police or a hotline first":
    "Najpierw powiadom policję lub infolinię",
  "If a child is in danger now, call your emergency number (112 in the EU, 911 in the US). A hotline takes reports about pictures and videos, in many countries without your name.":
    "Jeśli dziecko jest teraz w niebezpieczeństwie, zadzwoń na numer alarmowy (112 w UE, 911 w USA). Infolinie przyjmują zgłoszenia dotyczące zdjęć i filmów, w wielu krajach anonimowo.",
  "Never save, screenshot, attach or forward the content, not even as proof. That can be a crime too. Only describe in words where and when you saw it, and who shared it.":
    "Nigdy nie zapisuj, nie rób zrzutów ekranu, nie załączaj ani nie przesyłaj dalej tych treści, nawet jako dowodu. To też może być przestępstwem. Opisz tylko słowami, gdzie i kiedy je widziano i kto je udostępnił.",
  "Text only: please do not attach files or screenshots. Sugar runs on people's own computers, so its maker cannot see or delete anything there. Report anything illegal to the police.\n\n{0}":
    "Tylko tekst: prosimy nie załączać plików ani zrzutów ekranu. Sugar działa na własnych komputerach użytkowników, więc jego twórca niczego tam nie widzi i nie może usunąć. Wszystko, co nielegalne, zgłoś policji.\n\n{0}",
  "To: {0}\n\n{1}": "Do: {0}\n\n{1}",
  "Report copied. Send it to {0}":
    "Skopiowano zgłoszenie. Wyślij je na adres {0}",
  "Tell owner": "Powiadom właściciela",
  "Report sent to {0}.": "Wysłano zgłoszenie do: {0}.",
  "Not sent. The owner may be offline. Try again later.":
    "Nie wysłano. Właściciel może być offline. Spróbuj ponownie później.",
  Sent: "Wysłano",
  "Email Sugar": "Napisz e-mail do Sugar",
  Copy: "Kopiuj",
  "{0} owns this server and can delete messages and remove people. The report goes as a private message that includes your name.":
    "Właścicielem tego serwera jest {0} i może usuwać wiadomości oraz osoby. Zgłoszenie trafia jako prywatna wiadomość z Twoją nazwą.",
  "To act yourself, mute the person in their profile or leave the server. An owner can delete messages and ban people.":
    "Aby zareagować samodzielnie, wycisz tę osobę w jej profilu lub opuść serwer. Właściciel może usuwać wiadomości i banować osoby.",
  "An email to Sugar is text only, so please do not attach anything. We can only answer with what you can do yourself. Your mail app opens first, so nothing is sent without you.":
    "E-mail do Sugar to tylko tekst, więc prosimy niczego nie załączać. Możemy jedynie odpowiedzieć, co możesz zrobić samodzielnie. Najpierw otworzy się program pocztowy, więc nic nie zostanie wysłane bez Twojej wiedzy.",
  "If someone is in danger, call your emergency number.":
    "Jeśli ktoś jest w niebezpieczeństwie, zadzwoń na numer alarmowy.",
  "Where and when did you see it? Only words, no links.":
    "Gdzie i kiedy to widziano? Tylko słowa, bez linków.",
  "The Microsoft Store keeps Sugar up to date.":
    "Microsoft Store dba o aktualność Sugar.",
  "Installed · {0} · {1}": "Zainstalowano · {0} · {1}",
  "Open Microsoft Store": "Otwórz Microsoft Store",
  "Install downloaded updates when Sugar quits":
    "Instaluj pobrane aktualizacje przy zamykaniu Sugar",
  "Install and restart automatically outside rooms":
    "Instaluj i uruchamiaj ponownie automatycznie poza pokojami",
  "Source · Lucydev95/Sugar on GitHub. Requires both checks and downloads. Linux asks for system approval and restarts after installation. Automatic restarts wait until you leave the room.":
    "Źródło · Lucydev95/Sugar na GitHubie. Wymaga włączonego sprawdzania i pobierania. Linux prosi o zgodę systemu i po instalacji uruchamia aplikację ponownie. Automatyczne ponowne uruchomienie czeka, aż opuścisz pokój.",
  "Unknown package format": "Nieznany format pakietu",
  "Check for updates": "Sprawdź aktualizacje",
  Username: "Nazwa użytkownika",
  Password: "Hasło",
  "Enter a valid TURN URL, username and password.":
    "Podaj prawidłowy adres URL TURN, nazwę użytkownika i hasło.",
  "Install {0} · {1} & restart": "Zainstaluj {0} · {1} i uruchom ponownie",
  "Install the verified package and restart Sugar":
    "Zainstaluj zweryfikowany pakiet i uruchom ponownie Sugar",
  "Putting the previous version back · Approve the Linux prompt":
    "Przywracanie poprzedniej wersji · Zatwierdź monit systemu Linux",
  "Previous version not restored · Retry":
    "Nie przywrócono poprzedniej wersji · Ponów",
  "Previous version restored.": "Przywrócono poprzednią wersję.",
  "Downloading and verifying {0}…": "Pobieranie i weryfikowanie: {0}…",
  "Update unavailable · Check again":
    "Aktualizacja niedostępna · Sprawdź ponownie",
  "Connecting · Retry update later": "Łączenie · Ponów aktualizację później",
  "Installing {0} · Approve the Linux prompt":
    "Instalowanie {0} · Zatwierdź monit systemu Linux",
  "Restarting Sugar…": "Ponowne uruchamianie Sugar…",
  "{0} did not start in a test · Put the old version back":
    "Wersja {0} nie uruchomiła się w teście · Przywróć starą wersję",
  "Keep Sugar open until the old version is back.":
    "Nie zamykaj Sugar, dopóki nie wróci stara wersja.",
  "Approval cancelled": "Anulowano zatwierdzenie",
  "Approval denied or no Linux authentication agent":
    "Odmowa zatwierdzenia lub brak agenta uwierzytelniania w systemie Linux",
  "Install pkexec and {0} or use Download only":
    "Zainstaluj pkexec i {0} albo użyj opcji Tylko pobierz",
  "New version not installed": "Nie zainstalowano nowej wersji",
  "Package verification failed": "Weryfikacja pakietu nie powiodła się",
  "Check the installed version and reopen Sugar":
    "Sprawdź zainstalowaną wersję i otwórz Sugar ponownie",
  "Package installation failed": "Instalacja pakietu nie powiodła się",
  "{0} · Retry": "{0} · Ponów",
  "Not enough disk space · Retry": "Za mało miejsca na dysku · Ponów",
  "Update failed · Retry or use Download only":
    "Aktualizacja nie powiodła się · Ponów lub użyj opcji Tylko pobierz",
  "Install and restart Sugar?": "Zainstalować i uruchomić ponownie Sugar?",
  "Restarting stops this hosted server and disconnects everyone.":
    "Ponowne uruchomienie zatrzyma ten serwer i rozłączy wszystkich.",
  "Restarting disconnects you from the room and stops sharing.":
    "Ponowne uruchomienie rozłączy Cię z pokojem i zakończy udostępnianie.",
  "Install and restart": "Zainstaluj i uruchom ponownie",
  Later: "Później",
  "Download only": "Tylko pobierz",
  "Verified package saved to Downloads.":
    "Zapisano zweryfikowany pakiet w folderze Pobrane.",
  "Updater busy. Try again.": "Aktualizator jest zajęty. Spróbuj ponownie.",
  "Not enough disk space for the download.":
    "Za mało miejsca na dysku, aby pobrać plik.",
  "Download failed. Check Downloads or retry.":
    "Pobieranie nie powiodło się. Sprawdź folder Pobrane lub spróbuj ponownie.",
  "Download failed. Retry in Network & updates.":
    "Pobieranie nie powiodło się. Ponów w sekcji Sieć i aktualizacje.",
  "Finishing the current check…": "Kończenie bieżącego sprawdzania…",
  "Update in progress. Please wait.": "Trwa aktualizacja. Poczekaj.",
  "Checking GitHub…": "Sprawdzanie GitHuba…",
  "Unknown package format. Choose the correct installer on GitHub.":
    "Nieznany format pakietu. Wybierz właściwy instalator na GitHubie.",
  "Update available · {0} · {1}": "Dostępna aktualizacja · {0} · {1}",
  "Up to date · {0} · {1}": "Aktualna wersja · {0} · {1}",
  "Download {0} · {1}": "Pobierz {0} · {1}",
  "Downloading and verifying…": "Pobieranie i weryfikowanie…",
  "Verified. Open the installer from Downloads.":
    "Zweryfikowano. Otwórz instalator z folderu Pobrane.",
  "Download failed. Check Downloads for an existing file or retry.":
    "Pobieranie nie powiodło się. Sprawdź, czy plik nie istnieje już w folderze Pobrane, lub spróbuj ponownie.",
  "Update {0} · {1} · on exit": "Aktualizacja {0} · {1} · przy zamykaniu",
  "Update postponed. Change automatic updates in Settings.":
    "Odłożono aktualizację. Automatyczne aktualizacje zmienisz w Ustawieniach.",
  "Click to postpone until the next check":
    "Kliknij, aby odłożyć do następnego sprawdzenia",
  "Not enough disk space for the update.":
    "Za mało miejsca na dysku na aktualizację.",
  "Automatic update failed. Retry in Network & updates.":
    "Automatyczna aktualizacja nie powiodła się. Ponów w sekcji Sieć i aktualizacje.",
  "Download verified {0}": "Pobierz zweryfikowany pakiet {0}",
  "Could not reach GitHub. Try again later.":
    "Nie udało się połączyć z GitHubem. Spróbuj ponownie później.",
  "Live performance": "Wydajność na żywo",
  "Measuring…": "Pomiar…",
  "App CPU {0}   ·   GPU {1}   ·   Video encode {2}":
    "CPU aplikacji {0}   ·   GPU {1}   ·   Kodowanie wideo {2}",
  "{0} · {1} Mbps target": "{0} · cel: {1} Mbps",
  Good: "Dobre",
  Fair: "Średnie",
  Weak: "Słabe",
  "{0} · {1} · RTT {2} · Loss, last 5 s {3}":
    "{0} · {1} · RTT {2} · Utrata, ostatnie 5 s: {3}",
  "Via host": "Przez hosta",
  Direct: "Bezpośrednio",
  Connecting: "Łączenie",
  Measuring: "Pomiar",
  "↑ {0} Mbps   ↓ {1} Mbps": "↑ {0} Mbps   ↓ {1} Mbps",
  "Measuring encoder": "Pomiar kodera",
  "Viewer · {0}": "Widz · {0}",
  " · {0} frames dropped": " · pominięte klatki: {0}",
  Waiting: "Oczekiwanie",
  "Decoder · {0} · {1} frames dropped": "Dekoder · {0} · pominięte klatki: {1}",
  "Waiting for a peer to join.": "Oczekiwanie, aż ktoś dołączy.",
  "over 4 seconds": "ponad 4 sekundy",
  "{0} connection to the host, {1}": "{0} połączenie z hostem, {1}",
  "{0} connection{1}, {2}{3}": "{0} połączenie{1}, {2}{3}",
  " through the host": " przez hosta",
  " through your TURN relay": " przez Twój przekaźnik TURN",
  ", {0}% lost": ", utrata {0}%",
  "No connection for voice or streams. Chat goes through the host":
    "Brak połączenia dla głosu i streamów. Czat działa przez hosta",
  "Measuring the connection": "Pomiar połączenia",
  " hosted": " hosted",
  "No computer was found at the invite's address. Check the invite for typing mistakes, and that you are online.":
    "Pod adresem z zaproszenia nie znaleziono komputera. Sprawdź, czy w zaproszeniu nie ma literówki i czy masz internet.",
  "The host's computer answered, but no server is open on that port. Ask the host if Sugar is still hosting.":
    "Komputer hosta odpowiedział, ale na tym porcie nie ma otwartego serwera. Zapytaj hosta, czy Sugar nadal hostuje.",
  "The host did not answer. Its computer may be off, or a firewall or router may be blocking the port. An internet invite avoids most router problems.":
    "Host nie odpowiedział. Jego komputer może być wyłączony albo zapora lub router blokuje port. Zaproszenie internetowe omija większość problemów z routerem.",
  "This computer can't reach the host's network. Check that you are online, or on the same VPN or home network as the host.":
    "Ten komputer nie może połączyć się z siecią hosta. Sprawdź, czy masz internet lub czy korzystasz z tego samego VPN albo sieci domowej co host.",
  "The server at that address is not the one in this invite. Ask the host for a new invite.":
    "Serwer pod tym adresem nie jest tym z zaproszenia. Poproś hosta o nowe zaproszenie.",
  "Something other than Sugar answered at that address. Check the port in the invite.":
    "Pod tym adresem odpowiedziało coś innego niż Sugar. Sprawdź port w zaproszeniu.",
  "The host did not accept this invite. It may have expired, been used up or been revoked. A very old version of Sugar can cause this too.":
    "Host nie przyjął tego zaproszenia. Mogło wygasnąć, zostać wykorzystane lub unieważnione. Przyczyną może być też bardzo stara wersja Sugar.",
  "The host answered but did not let you in within 12 seconds. It may be overloaded. Try again.":
    "Host odpowiedział, ale nie wpuścił Cię w ciągu 12 sekund. Może być przeciążony. Spróbuj ponownie.",
  "The connection was closed before it was ready. Ask the host if Sugar is still hosting, then try again.":
    "Połączenie zamknięto, zanim było gotowe. Zapytaj hosta, czy Sugar nadal hostuje, i spróbuj ponownie.",
  "The connection to the host was lost. The host may have stopped, or one of you lost the network.":
    "Utracono połączenie z hostem. Host mógł się zatrzymać albo jedno z Was straciło sieć.",
  "Disconnected. {0}": "Rozłączono. {0}",
  "Check the invite, host and firewall.":
    "Sprawdź zaproszenie, hosta i zaporę.",
  Internet: "Internet",
  "Direct traffic (UDP)": "Ruch bezpośredni (UDP)",
  "Your router": "Twój router",
  "Your TURN relay": "Twój przekaźnik TURN",
  "Internet invites": "Zaproszenia internetowe",
  "Your server": "Twój serwer",
  "Connection to the host": "Połączenie z hostem",
  "Connections to people": "Połączenia z innymi",
  "Checking…": "Sprawdzanie…",
  "Could not tell. {0} needs a working internet connection.":
    "Nie wiadomo. Potrzebne działające połączenie z internetem: {0}.",
  "You are online.": "Masz połączenie z internetem.",
  "You are online, but github.com did not answer.":
    "Masz internet, ale github.com nie odpowiada.",
  "Sugar's update checks may not work. Voice and chat don't need it.":
    "Sprawdzanie aktualizacji Sugar może nie działać. Rozmowy i czat tego nie potrzebują.",
  "This computer is not connected to a network.":
    "Ten komputer nie jest połączony z siecią.",
  "Connect to Wi-Fi or plug in a network cable, then check again.":
    "Połącz się z Wi-Fi lub podłącz kabel sieciowy i sprawdź ponownie.",
  "You seem to be offline. Internet addresses could not be looked up.":
    "Wygląda na to, że nie masz internetu. Nie udało się odnaleźć adresów internetowych.",
  "Open a website to compare. If that fails too, restart your router. People on your own network can still join you with a direct invite.":
    "Dla porównania otwórz stronę internetową. Jeśli też nie działa, uruchom ponownie router. Osoby w Twojej sieci nadal mogą dołączyć przez zaproszenie bezpośrednie.",
  "You seem to be offline. Nothing on the internet answered.":
    "Wygląda na to, że nie masz internetu. Nic w sieci nie odpowiedziało.",
  "Open a website to compare. If websites work, a firewall is stopping Sugar. Allow Sugar in it.":
    "Dla porównania otwórz stronę internetową. Jeśli strony działają, zapora blokuje Sugar. Zezwól w niej na Sugar.",
  "Works. Voice and streams can travel directly.":
    "Działa. Rozmowy i streamy mogą iść bezpośrednio.",
  "This check": "To sprawdzenie",
  "Blocked on this computer. The system refused to send it.":
    "Zablokowane na tym komputerze. System odmówił wysłania.",
  "Allow Sugar in this computer's firewall or security software.":
    "Zezwól na Sugar w zaporze lub programie zabezpieczającym tego komputera.",
  "Blocked. Other traffic works, but two separate servers got no answer this way.":
    "Zablokowane. Inny ruch działa, ale dwa osobne serwery nie dostały tą drogą odpowiedzi.",
  "This is common on work, school and hotel networks. Sugar sends voice and streams through the host instead, which adds delay. A TURN relay over TLS or another network can help.":
    "To częste w sieciach firmowych, szkolnych i hotelowych. Sugar wysyła wtedy rozmowy i streamy przez hosta, co zwiększa opóźnienie. Może pomóc przekaźnik TURN przez TLS lub inna sieć.",
  "Could not tell. A test server could not be found.":
    "Nie wiadomo. Nie znaleziono serwera testowego.",
  "Try again in a minute.": "Spróbuj ponownie za minutę.",
  "No router is changing your address. Direct connections should work, unless a firewall blocks them.":
    "Żaden router nie zmienia Twojego adresu. Połączenia bezpośrednie powinny działać, chyba że blokuje je zapora.",
  "Friendly to direct connections. Most people can connect to you directly.":
    "Sprzyja połączeniom bezpośrednim. Większość osób może połączyć się z Tobą bezpośrednio.",
  "Strict. It uses a different port for every connection, so some people can't connect to you directly.":
    "Restrykcyjny. Używa innego portu dla każdego połączenia, więc niektóre osoby nie mogą połączyć się z Tobą bezpośrednio.",
  "Sugar goes through the host for them. If calls lag, try another network, turn off a VPN, or set up a TURN relay.":
    "Sugar łączy się z nimi przez hosta. Jeśli rozmowy się zacinają, spróbuj innej sieci, wyłącz VPN lub ustaw przekaźnik TURN.",
  "Not set up. This is optional, and most people don't need it.":
    "Nieskonfigurowany. Jest opcjonalny i większość osób go nie potrzebuje.",
  "Works. It accepted your login.": "Działa. Przyjął Twoje dane logowania.",
  "It answered but refused your login.":
    "Odpowiedział, ale odrzucił Twoje dane logowania.",
  "Check the username and password under Network & updates.":
    "Sprawdź nazwę użytkownika i hasło w sekcji Sieć i aktualizacje.",
  "Sugar could not use these relay settings.":
    "Sugar nie może użyć tych ustawień przekaźnika.",
  "Check the TURN URL under Network & updates.":
    "Sprawdź adres URL TURN w sekcji Sieć i aktualizacje.",
  "It did not answer, but you also seem to be offline.":
    "Nie odpowiedział, ale wygląda na to, że nie masz też internetu.",
  "It did not answer. The address may be wrong, the relay may be off, or a firewall may block it.":
    "Nie odpowiedział. Adres może być błędny, przekaźnik wyłączony albo blokuje go zapora.",
  "Check the TURN URL. If the relay supports TLS, a turns: address gets through more firewalls.":
    "Sprawdź adres URL TURN. Jeśli przekaźnik obsługuje TLS, adres turns: przejdzie przez więcej zapór.",
  "Works. All relays for internet invites answered.":
    "Działa. Wszystkie przekaźniki zaproszeń internetowych odpowiedziały.",
  "Works. {0} of {1} relays for internet invites answered.":
    "Działa. Odpowiedziało {0} z {1} przekaźników zaproszeń internetowych.",
  "Invites from hosts that use another relay may not connect.":
    "Zaproszenia od hostów używających innego przekaźnika mogą nie działać.",
  "Something on this network is opening encrypted traffic, so internet invites can't connect.":
    "Coś w tej sieci otwiera zaszyfrowany ruch, więc zaproszenia internetowe nie mogą się połączyć.",
  "Security software or a work or school network can do this. Try another network.":
    "Może to robić program zabezpieczający albo sieć firmowa lub szkolna. Spróbuj innej sieci.",
  "Reaching the relays": "Połączenie z przekaźnikami",
  "Internet invites won't work right now. You are online, but no relay answered.":
    "Zaproszenia internetowe teraz nie zadziałają. Masz internet, ale żaden przekaźnik nie odpowiedział.",
  "A firewall is probably blocking them, or the service is down. Try another network, or use a direct invite.":
    "Prawdopodobnie blokuje je zapora albo usługa nie działa. Spróbuj innej sieci lub użyj zaproszenia bezpośredniego.",
  "Works. This can help direct connections.":
    "Działa. Może to ułatwić połączenia bezpośrednie.",
  "Your network doesn't offer it. That is common, and Sugar works without it.":
    "Twoja sieć go nie oferuje. To częste i Sugar działa bez niego.",
  "You have an IPv6 address, but it didn't get an answer. Sugar works without it.":
    "Masz adres IPv6, ale nie dostał odpowiedzi. Sugar działa bez niego.",
  "Your server is not answering on port {0}.":
    "Twój serwer nie odpowiada na porcie {0}.",
  "Stop hosting and open the server again.":
    "Zatrzymaj hostowanie i otwórz serwer ponownie.",
  "Your server is running, but this computer has no network address for others to join.":
    "Twój serwer działa, ale ten komputer nie ma adresu sieciowego, przez który inni mogliby dołączyć.",
  "Connect to a network, or people can't reach you.":
    "Połącz się z siecią, inaczej nikt się z Tobą nie połączy.",
  "Your server is running, but your own network address did not answer on port {0}.":
    "Twój serwer działa, ale Twój własny adres sieciowy nie odpowiedział na porcie {0}.",
  "Allow Sugar in this computer's firewall. Internet invites can still work.":
    "Zezwól na Sugar w zaporze tego komputera. Zaproszenia internetowe mogą nadal działać.",
  "Your server is running on port {0}. Addresses on your own network or VPN: {1}.":
    "Twój serwer działa na porcie {0}. Adresy w Twojej sieci lub VPN: {1}.",
  "This can't show if your router lets people in from outside. Internet invites don't need that.":
    "To nie pokaże, czy router wpuszcza osoby z zewnątrz. Zaproszenia internetowe tego nie wymagają.",
  "Could not measure it. The host may use an older version of Sugar.":
    "Nie udało się zmierzyć. Host może używać starszej wersji Sugar.",
  "Good, {0} ms.": "Dobrze, {0} ms.",
  "Fair, {0} ms. Chat may lag a little.":
    "Średnio, {0} ms. Czat może się lekko opóźniać.",
  "Slow, {0} ms. Chat and joining may lag.":
    "Wolno, {0} ms. Czat i dołączanie mogą się opóźniać.",
  "Use a cable instead of Wi-Fi if you can, and pause large downloads.":
    "Jeśli możesz, użyj kabla zamiast Wi-Fi i wstrzymaj duże pobierania.",
  "Not everyone has a working voice and stream connection to you.":
    "Nie wszyscy mają z Tobą działające połączenie dla rozmów i streamów.",
  "Some connections are weak.": "Niektóre połączenia są słabe.",
  "Working. Some people connect through the host, which adds delay.":
    "Działa. Niektórzy łączą się przez hosta, co zwiększa opóźnienie.",
  "Some connections are still being set up.":
    "Niektóre połączenia są jeszcze nawiązywane.",
  "Everyone has a direct or relayed connection to you.":
    "Wszyscy mają z Tobą połączenie bezpośrednie lub przez przekaźnik.",
  "Only some are weak, so the cause may be on their side.":
    "Tylko niektóre są słabe, więc przyczyna może być po ich stronie.",
  "Checking your connection…": "Sprawdzanie połączenia…",
  "You seem to be offline, so most checks could not finish.":
    "Wygląda na to, że nie masz internetu, więc większości sprawdzeń nie udało się ukończyć.",
  "Your server is not answering, so nobody can join it.":
    "Twój serwer nie odpowiada, więc nikt nie może do niego dołączyć.",
  "Direct traffic is blocked here. Your TURN relay can carry voice and streams instead.":
    "Ruch bezpośredni jest tu zablokowany. Rozmowy i streamy może przenosić Twój przekaźnik TURN.",
  "You are online, but direct traffic is blocked. Voice and streams go through the host.":
    "Masz internet, ale ruch bezpośredni jest zablokowany. Rozmowy i streamy idą przez hosta.",
  "You are online, but internet invites won't work on this network.":
    "Masz internet, ale zaproszenia internetowe nie działają w tej sieci.",
  "Your connection works, but your TURN relay doesn't.":
    "Twoje połączenie działa, ale przekaźnik TURN nie.",
  "Your connection to the host is slow.":
    "Twoje połączenie z hostem jest wolne.",
  "Your network looks fine, but some connections to people are weak.":
    "Twoja sieć wygląda dobrze, ale niektóre połączenia z innymi są słabe.",
  "Your connection works. Your router is strict, so some calls go through the host.":
    "Twoje połączenie działa. Router jest restrykcyjny, więc część rozmów idzie przez hosta.",
  "Something needs attention. See below.": "Coś wymaga uwagi. Zobacz poniżej.",
  "No problems found, but some checks could not finish.":
    "Nie znaleziono problemów, ale niektórych sprawdzeń nie udało się ukończyć.",
  "Your connection looks good.": "Twoje połączenie wygląda dobrze.",
  Checking: "Sprawdzanie",
  "Worth knowing": "Warto wiedzieć",
  Problem: "Problem",
  "Could not tell": "Nie wiadomo",
  "Not needed": "Niepotrzebne",
  "Collecting details…": "Zbieranie szczegółów…",
  "The report could not be made. Try again.":
    "Nie udało się utworzyć raportu. Spróbuj ponownie.",
  "This is the whole report. Names, addresses, invites, messages and passwords are left out. Sugar does not send it anywhere.":
    "To cały raport. Pominięto nazwy, adresy, zaproszenia, wiadomości i hasła. Sugar nigdzie go nie wysyła.",
  "Run Check my connection first to include its results.":
    "Aby dołączyć wyniki, najpierw uruchom Sprawdź moje połączenie.",
  "Report text": "Treść raportu",
  "Connection help": "Pomoc z połączeniem",
  "The check contacts github.com, the STUN servers stun.l.google.com and stun.cloudflare.com, the four Iroh relays used for internet invites, and your TURN relay if you set one. They can see your IP address. It only runs when you press the button. The report stays on this computer.":
    "Sprawdzenie łączy się z github.com, serwerami STUN stun.l.google.com i stun.cloudflare.com, czterema przekaźnikami Iroh używanymi do zaproszeń internetowych oraz z Twoim przekaźnikiem TURN, jeśli go ustawisz. Mogą one zobaczyć Twój adres IP. Działa tylko po naciśnięciu przycisku. Raport zostaje na tym komputerze.",
  "Check my connection": "Sprawdź moje połączenie",
  "The check could not finish. Try again.":
    "Nie udało się ukończyć sprawdzania. Spróbuj ponownie.",
  "Share your screen": "Udostępnij swój ekran",
  Monitors: "Monitory",
  "Games & windows": "Gry i okna",
  "Filter by title": "Filtruj według tytułu",
  Refresh: "Odśwież",
  "Stream audio": "Dźwięk streamu",
  "Off · video only": "Wył. · tylko wideo",
  "All computer audio · includes calls and alerts":
    "Cały dźwięk komputera · z rozmowami i alertami",
  "Selected window process only · Windows 11":
    "Tylko proces wybranego okna · Windows 11",
  "App · {0}": "Aplikacja · {0}",
  "Select a source": "Wybierz źródło",
  "All system sounds will be shared, including other apps and voice calls.":
    "Udostępnione zostaną wszystkie dźwięki systemu, także innych aplikacji i rozmów.",
  "Select a game window. Audio includes its entire process tree.":
    "Wybierz okno gry. Dźwięk obejmuje całe jej drzewo procesów.",
  "Only this playing application stream is shared.":
    "Udostępniany jest tylko dźwięk tej odtwarzającej aplikacji.",
  "This separate audio input stays live even when your voice mic is muted.":
    "To osobne wejście audio pozostaje włączone nawet przy wyciszonym mikrofonie.",
  "Everyone on this server can watch. Audio stays off unless selected.":
    "Może oglądać każdy na tym serwerze. Dźwięk jest wyłączony, dopóki go nie wybierzesz.",
  " Members see a small preview before they join.":
    " Członkowie widzą mały podgląd, zanim dołączą.",
  "Input · {0}": "Wejście · {0}",
  "Device {0}": "Urządzenie {0}",
  "Open the game in windowed or borderless mode. Keep it visible and refresh the list.":
    "Otwórz grę w trybie okna lub bez ramek. Pozostaw ją widoczną i odśwież listę.",
  "A monitor shares everything visible on it, including notifications.":
    "Udostępniony monitor pokazuje wszystko, co na nim widać, także powiadomienia.",
  "Looking for sources…": "Szukanie źródeł…",
  "Share {0}": "Udostępnij: {0}",
  "Detected game": "Wykryta gra",
  "No matching windows.": "Brak pasujących okien.",
  "No windows available. Try Refresh or share the monitor.":
    "Brak dostępnych okien. Użyj Odśwież lub udostępnij monitor.",
  "No monitors available. Check screen recording permissions.":
    "Brak dostępnych monitorów. Sprawdź uprawnienia do nagrywania ekranu.",
  "Choose a game window": "Wybierz okno gry",
  "No stream audio": "Stream bez dźwięku",
  "Capture ended": "Przechwytywanie zakończone",
  "Stream audio disconnected. Video is still live.":
    "Dźwięk streamu został rozłączony. Wideo nadal działa.",
  "Source below your target. Check viewer playback stats.":
    "Źródło poniżej wartości docelowej. Sprawdź statystyki odtwarzania widzów.",
  "Could not share with audio. Check the input or choose video only.":
    "Nie udało się udostępnić z dźwiękiem. Sprawdź wejście lub wybierz samo wideo.",
  "Capture unavailable. Check the window and screen recording permissions.":
    "Przechwytywanie niedostępne. Sprawdź okno i uprawnienia do nagrywania ekranu.",
  "Gaming shortcuts unavailable": "Skróty do gier są niedostępne",
  "Global talk key unavailable": "Globalny klawisz mówienia jest niedostępny",
  "Sound library unavailable": "Biblioteka dźwięków jest niedostępna",
  "Clip unavailable": "Klip niedostępny",
  PiP: "PiP",
  "Picture-in-picture unavailable. Wait for video and try again.":
    "Obraz w obrazie niedostępny. Poczekaj na wideo i spróbuj ponownie.",
  "Picture-in-picture": "Obraz w obrazie",
  "{0} · Camera": "{0} · Kamera",
  You: "Ty",
  "Unable to open the camera. Check device permissions.":
    "Nie można otworzyć kamery. Sprawdź uprawnienia urządzeń.",
  "Voice off": "Rozmowa wyłączona",
  "Application audio unavailable. No system audio substituted.":
    "Dźwięk aplikacji jest niedostępny. Nie zastąpiono go dźwiękiem systemu.",
  Gaming: "Gry",
  "Overlay works best in windowed or borderless games. Global talk, soundboard keys and the noise gate are in Voice settings.":
    "Nakładka działa najlepiej w grach w oknie lub bez ramek. Globalny klawisz mówienia, klawisze panelu dźwięków i bramka szumów są w ustawieniach głosu.",
  "Webcam · visible to everyone in this server":
    "Kamera · widoczna dla wszystkich na tym serwerze",
  "Default camera": "Domyślna kamera",
  "Camera {0}": "Kamera {0}",
  "Recording & instant replay": "Nagrywanie i natychmiastowa powtórka",
  "Only your own shared screen and its stream audio. Everyone must agree before capture. Changes in membership discard unsaved video. Replay keeps only the length you choose, in memory. Recordings save at 512 MiB. Files go to Videos/Sugar.":
    "Tylko Twój udostępniony ekran i dźwięk streamu. Przed nagraniem wszyscy muszą wyrazić zgodę. Zmiana składu osób usuwa niezapisane wideo. Powtórka przechowuje w pamięci tylko wybraną długość. Nagrania są zapisywane przy 512 MiB. Pliki trafiają do folderu Wideo/Sugar.",
  "Share a screen or window first.": "Najpierw udostępnij ekran lub okno.",
  "Use the consent bar above chat.": "Użyj paska zgody nad czatem.",
  "Waiting for consent · {0} remaining":
    "Oczekiwanie na zgodę · pozostało: {0}",
  "● Replay enabled": "● Powtórka włączona",
  "Last {0} seconds": "Ostatnie {0} s",
  "● Recording your share": "● Nagrywanie Twojego ekranu",
  "{0} · Replay shared screen and stream audio?":
    "{0} · Zgoda na powtórkę udostępnionego ekranu i dźwięku streamu?",
  "{0} · Record shared screen and stream audio?":
    "{0} · Zgoda na nagranie udostępnionego ekranu i dźwięku streamu?",
  "Keeps the last {0} seconds.{1}": "Przechowuje ostatnie {0} s.{1}",
  " Clips may be posted to this server.":
    " Klipy mogą być publikowane na tym serwerze.",
  "Consent active": "Zgoda aktywna",
  "Consent declined or withdrawn. Unsaved capture discarded.":
    "Odmówiono zgody lub ją wycofano. Usunięto niezapisane nagranie.",
  "Saving recording at the 512 MiB memory limit.":
    "Zapisywanie nagrania po osiągnięciu limitu pamięci 512 MiB.",
  "Recording failed.": "Nagrywanie nie powiodło się.",
  "Recorder unavailable.": "Nagrywanie jest niedostępne.",
  "Saved to {0}": "Zapisano w: {0}",
  "Could not save recording. Check space and Videos folder permissions.":
    "Nie udało się zapisać nagrania. Sprawdź wolne miejsce i uprawnienia folderu Wideo.",
  "That is not a Sugar theme.": "To nie jest motyw Sugar.",
  "This theme has parts Sugar does not know. It was not added.":
    "Ten motyw ma części nieznane Sugar. Nie dodano go.",
  "This theme has no name.": "Ten motyw nie ma nazwy.",
  "This theme has a color Sugar cannot read.":
    "Ten motyw ma kolor, którego Sugar nie może odczytać.",
  "This theme has a number Sugar cannot read.":
    "Ten motyw ma liczbę, której Sugar nie może odczytać.",
  "This theme has a setting Sugar cannot read.":
    "Ten motyw ma ustawienie, którego Sugar nie może odczytać.",
  "Paste a theme first.": "Najpierw wklej motyw.",
  "That is too long to be a theme.": "To jest za długie jak na motyw.",
  "Sugar has no space left on this device for your picture. Remove your picture from another server, or use a built-in wallpaper.":
    "Sugar nie ma już na tym urządzeniu miejsca na Twój obraz. Usuń swój obraz z innego serwera lub użyj wbudowanej tapety.",
  Lagoon: "Laguna",
  Glacier: "Lodowiec",
  Reef: "Rafa",
  Evil: "Zło",
  Ember: "Żar",
  Auto: "Auto",
  "Automatic {0}": "Automatycznie: {0}",
  Campfire: "Ognisko",
  "Quiet text": "Przygaszony tekst",
  "This is how messages look.": "Tak wyglądają wiadomości.",
  "Write here": "Pisz tutaj",
  Button: "Przycisk",
  Theme: "Motyw",
  Accent: "Kolor akcentu",
  "Panel tint": "Odcień paneli",
  "Colors, corners and text size": "Kolory, rogi i rozmiar tekstu",
  Background: "Tło",
  "Message area": "Obszar wiadomości",
  Text: "Tekst",
  "Auto works a color out from the accent and panel tint.":
    "Auto wylicza kolor z akcentu i odcienia paneli.",
  "Corner roundness": "Zaokrąglenie rogów",
  "Text size": "Rozmiar tekstu",
  "Save and share themes": "Zapisywanie i udostępnianie motywów",
  "Theme name": "Nazwa motywu",
  "Midnight tide": "Północny przypływ",
  "Save theme": "Zapisz motyw",
  Rename: "Zmień nazwę",
  Delete: "Usuń",
  "Theme from a friend": "Motyw od znajomego",
  "Paste theme text here": "Wklej tutaj tekst motywu",
  "Open a file": "Otwórz plik",
  "My theme": "Mój motyw",
  "Sugar has no space left on this device. Delete a theme first.":
    "Sugar nie ma już miejsca na tym urządzeniu. Najpierw usuń motyw.",
  "Give the theme a name first.": "Najpierw nadaj motywowi nazwę.",
  "A built-in theme uses that name. Pick another.":
    "Tej nazwy używa wbudowany motyw. Wybierz inną.",
  "You have {0} themes. Delete one first.":
    "Liczba Twoich motywów to {0}. Najpierw usuń któryś.",
  "{0}Save settings to keep using it.":
    "{0}Zapisz ustawienia, aby go zachować.",
  "Theme replaced. ": "Zastąpiono motyw. ",
  "Theme saved. ": "Zapisano motyw. ",
  "You already have a theme with that name.": "Masz już motyw o tej nazwie.",
  "Theme renamed.": "Zmieniono nazwę motywu.",
  "Really delete?": "Na pewno usunąć?",
  "Theme deleted.": "Usunięto motyw.",
  "Added “{0}”. Save settings to keep using it.":
    "Dodano „{0}”. Zapisz ustawienia, aby go zachować.",
  "Replace theme": "Zastąp motyw",
  "Glass and layout": "Szkło i układ",
  "Panel transparency": "Przezroczystość paneli",
  Spacing: "Odstępy",
  Compact: "Zwarte",
  Spacious: "Przestronne",
  "Server wallpaper": "Tapeta serwera",
  "Show wallpaper": "Pokaż tapetę",
  "Behind the whole room": "Za całym pokojem",
  "Behind messages only": "Tylko za wiadomościami",
  Hidden: "Ukryta",
  Dim: "Przyciemnienie",
  Blur: "Rozmycie",
  "Wallpaper for this server": "Tapeta tego serwera",
  Server: "Serwer",
  "My picture": "Mój obraz",
  "Join or host a server to pick a wallpaper for it.":
    "Dołącz do serwera lub hostuj go, aby wybrać dla niego tapetę.",
  "Processing…": "Przetwarzanie…",
  "Only you see this picture. It stays on this device.":
    "Tylko Ty widzisz ten obraz. Zostaje na tym urządzeniu.",
  "Sugar cannot open that picture. Try another one.":
    "Sugar nie może otworzyć tego obrazu. Spróbuj innego.",
  Accessibility: "Dostępność",
  "Reduce motion": "Ogranicz ruch",
  "Follow system": "Jak w systemie",
  "On · no animations": "Wł. · bez animacji",
  "Off · always animate": "Wył. · zawsze animuj",
  "High contrast": "Wysoki kontrast",
  "Larger text": "Większy tekst",
  "Reduce transparency": "Ogranicz przezroczystość",
  "Always outline the focused control": "Zawsze obrysuj aktywny element",
  "Mark states without color": "Oznaczaj stany bez koloru",
  "Marks add words, lines and underlines for who is talking, muted, unread and selected.":
    "Oznaczenia dodają słowa, linie i podkreślenia pokazujące, kto mówi, kto jest wyciszony oraz co jest nieprzeczytane i wybrane.",
  "Gaming and controller": "Gry i kontroler",
  "Your look is saved on this device. Gaming mode keeps the voice controls and streams visible.":
    "Twój wygląd jest zapisany na tym urządzeniu. W trybie gier widoczne pozostają sterowanie głosem i streamy.",
  "Accent text": "Tekst w kolorze akcentu",
  "the panels": "panele",
  "the message area": "obszar wiadomości",
  "{0} is hard to read on {1}.": "{0}: słabo czytelne tutaj: {1}.",
  "{0} Try a lighter or darker color.":
    "{0} Spróbuj jaśniejszego lub ciemniejszego koloru.",
  "OLED black": "Czerń OLED",
  "high contrast": "wysoki kontrast",
  "reduced transparency": "ograniczona przezroczystość",
  "gaming mode": "tryb gier",
  "Wallpaper is off while {0} is on.":
    "Tapeta jest wyłączona, gdy działa: {0}.",
  "Gaming mode on · click to exit or manage camera":
    "Tryb gier włączony · kliknij, aby wyjść lub zarządzać kamerą",
  "Gaming tools": "Narzędzia do gier",
  Connected: "Połączono",
  "Join {0}": "Dołącz: {0}",
  " · Music quality (stereo)": " · Jakość muzyczna (stereo)",
  "Local message storage full": "Lokalna pamięć wiadomości jest pełna",
  "Friends{0}": "Znajomi{0}",
  Offline: "Offline",
  "Waiting for peer connection": "Oczekiwanie na połączenie",
  "Private message from {0}": "Prywatna wiadomość od: {0}",
  "Friends & messages": "Znajomi i wiadomości",
  "Select someone in Members to add a friend or start a private conversation.":
    "Wybierz kogoś z listy Członkowie, aby dodać do znajomych lub zacząć prywatną rozmowę.",
  Request: "Zaproszenie",
  Friend: "Znajomy",
  Chat: "Czat",
  "Cancel request": "Anuluj zaproszenie",
  Decline: "Odrzuć",
  "Remove friend": "Usuń ze znajomych",
  "Mention in #{0}": "Wspomnij na #{0}",
  "On this device · this session": "Na tym urządzeniu · w tej sesji",
  "Voice volume": "Głośność rozmowy",
  "Stream volume": "Głośność streamu",
  "Loud voice cutoff": "Odcięcie głośnego głosu",
  "Only affects what you hear from this person. Lower to block quieter peaks. Set to 0 to disable.":
    "Dotyczy tylko tego, co słyszysz od tej osoby. Niższa wartość blokuje cichsze szczyty. 0 wyłącza.",
  "Copy member ID": "Kopiuj ID członka",
  "Accept friend": "Przyjmij zaproszenie",
  "Add friend": "Dodaj do znajomych",
  "Server role": "Rola na serwerze",
  "Private messages": "Prywatne wiadomości",
  "{0} · Private": "{0} · Prywatnie",
  "Only the two peers receive these messages. History stays on this device.":
    "Te wiadomości dostają tylko dwie osoby. Historia zostaje na tym urządzeniu.",
  "Offline. Rejoin the same server to chat.":
    "Offline. Aby czatować, dołączcie do tego samego serwera.",
  "Message {0}": "Wiadomość do: {0}",
  "Send privately": "Wyślij prywatnie",
  "Private message not sent.": "Nie wysłano prywatnej wiadomości.",
  "Enter your friend’s code from a separate call":
    "Wpisz kod znajomego podany w osobnej rozmowie",
  "Trust verified change": "Zaufaj zweryfikowanej zmianie",
  "Codes do not match.": "Kody się nie zgadzają.",
  "Verified. Rejoin to connect using this key.":
    "Zweryfikowano. Dołącz ponownie, aby połączyć się tym kluczem.",
  "Key changed. Sending blocked. Verify the new code with your friend by another method. {0}":
    "Klucz się zmienił. Wysyłanie zablokowane. Zweryfikuj nowy kod ze znajomym inną drogą. {0}",
  "End-to-end encrypted · Compare this code with your friend · {0}":
    "Szyfrowanie end-to-end · Porównaj ten kod ze znajomym · {0}",
  "Waiting for encrypted chat · both peers need 0.8":
    "Oczekiwanie na szyfrowany czat · obie osoby potrzebują wersji 0.8",
  "Choose a picture": "Wybierz obraz",
  "Image is too detailed. Try another picture.":
    "Obraz jest zbyt szczegółowy. Spróbuj innego.",
  Ready: "Gotowe",
  "My profile": "Mój profil",
  "What are you up to?": "Co porabiasz?",
  "Local server identity": "Lokalna tożsamość na serwerze",
  "Custom status": "Własny status",
  "Profile picture": "Zdjęcie profilowe",
  "Profile banner": "Baner profilu",
  "Remove avatar": "Usuń zdjęcie profilowe",
  "Remove banner": "Usuń baner",
  "Save profile": "Zapisz profil",
  "Create text channel": "Utwórz kanał tekstowy",
  "Create voice channel": "Utwórz kanał głosowy",
  "Server settings": "Ustawienia serwera",
  "Moderators can create channels and pin messages. Readers can listen, talk and read, but cannot post, react or upload shared artwork. The owner assigns roles from member profiles.":
    "Moderatorzy mogą tworzyć kanały i przypinać wiadomości. Czytelnicy mogą słuchać, rozmawiać i czytać, ale nie mogą pisać, reagować ani przesyłać wspólnych grafik. Role przydziela właściciel w profilach członków.",
  "Channel name": "Nazwa kanału",
  "Use a new short name with letters, numbers or dashes.":
    "Użyj nowej krótkiej nazwy z liter, cyfr lub myślników.",
  "Replying to {0} · {1}": "Odpowiedź do: {0} · {1}",
  "Cancel reply": "Anuluj odpowiedź",
  " · edited": " · edytowano",
  " · pinned": " · przypięto",
  Reply: "Odpowiedz",
  React: "Zareaguj",
  Edit: "Edytuj",
  "Edit message": "Edytuj wiadomość",
  "Save edit": "Zapisz zmianę",
  "Delete message": "Usuń wiadomość",
  "Delete this message?": "Usunąć tę wiadomość?",
  "Remove this post from the channel and pinned messages for everyone?":
    "Usunąć ten wpis z kanału i przypiętych wiadomości dla wszystkich?",
  Unpin: "Odepnij",
  Pin: "Przypnij",
  "Pinned in #{0}": "Przypięte na #{0}",
  "Jump to message": "Przejdź do wiadomości",
  "No pinned messages in this channel.":
    "Na tym kanale nie ma przypiętych wiadomości.",
  "Cancel or dismiss": "Anuluj lub zamknij",
  "To {0} · {1}": "Do: {0} · {1}",
  "Declined or interrupted": "Odrzucono lub przerwano",
  "Saved by recipient": "Zapisane przez odbiorcę",
  "Transfer interrupted": "Przerwano przesyłanie",
  "Save file": "Zapisz plik",
  Saved: "Zapisano",
  "Read-only role": "Rola tylko do odczytu",
  "Send files": "Wyślij pliki",
  "Only the chosen peer receives this transfer. Keep both apps connected until saved.":
    "Plik otrzyma tylko wybrana osoba. Obie aplikacje muszą być połączone do czasu zapisania.",
  "No connected recipients yet.": "Nie ma jeszcze połączonych odbiorców.",
  "Send to {0}": "Wyślij do: {0}",
  "Unlock {0}": "Odblokuj: {0}",
  "History passphrase": "Hasło historii",
  "Unlock & host": "Odblokuj i hostuj",
  "Back up {0}": "Kopia zapasowa: {0}",
  "Restore server": "Przywróć serwer",
  "Includes the room keys, public history and roles. Anyone with the backup and its password can host this server. Keep both private.":
    "Zawiera klucze pokoju, publiczną historię i role. Każdy, kto ma kopię i jej hasło, może hostować ten serwer. Zachowaj jedno i drugie dla siebie.",
  "Choose a trusted Sugar backup. A restore keeps the room identity and requires fresh invites. Stop the old host first. An existing room is never overwritten.":
    "Wybierz zaufaną kopię Sugar. Przywrócenie zachowuje tożsamość pokoju i wymaga nowych zaproszeń. Najpierw zatrzymaj starego hosta. Istniejący pokój nigdy nie jest nadpisywany.",
  "Backup password · 10+ characters": "Hasło kopii · min. 10 znaków",
  "Confirm backup password": "Potwierdź hasło kopii",
  "Save encrypted backup": "Zapisz szyfrowaną kopię",
  "Choose backup": "Wybierz kopię",
  "Check password length and confirmation.":
    "Sprawdź długość hasła i potwierdzenie.",
  "Working…": "Przetwarzanie…",
  "Encrypted backup saved": "Zapisano szyfrowaną kopię",
  "Server restored. Choose it under Host again.":
    "Przywrócono serwer. Wybierz go w sekcji Hostuj ponownie.",
  "Cancelled.": "Anulowano.",
  "Privacy & backups": "Prywatność i kopie zapasowe",
  "New server": "Nowy serwer",
  "Both fields are optional. Send the guest password separately. Keep the history passphrase to yourself. It cannot be recovered.":
    "Oba pola są opcjonalne. Hasło dla gości wyślij osobno. Hasło historii zachowaj dla siebie. Nie da się go odzyskać.",
  "Guest password · 8+ characters": "Hasło dla gości · min. 8 znaków",
  "Encrypt room history · 10+ characters":
    "Szyfruj historię pokoju · min. 10 znaków",
  "Confirm history passphrase": "Potwierdź hasło historii",
  "Apply to new server": "Zastosuj do nowego serwera",
  "Use different passwords, check lengths and confirm the history passphrase.":
    "Użyj różnych haseł, sprawdź długości i potwierdź hasło historii.",
  "Encrypted history": "Szyfrowana historia",
  "Backups & host migration": "Kopie zapasowe i zmiana hosta",
  "Restore a backup": "Przywróć kopię",
  "Private chat unavailable. Check both versions and local storage.":
    "Prywatny czat jest niedostępny. Sprawdź obie wersje i pamięć lokalną.",
  "Unable to authenticate a private message.":
    "Nie udało się uwierzytelnić prywatnej wiadomości.",
  "Message is too long": "Wiadomość jest za długa",
  "Server inbox": "Skrzynka serwera",
  "Search messages, names and #channels": "Szukaj wiadomości, nazw i #kanałów",
  "Show messages": "Pokaż wiadomości",
  "Mark all read": "Oznacz wszystko jako przeczytane",
  "Private · {0} · {1}": "Prywatne · {0} · {1}",
  "Searched on this device only. Private chats never go to the host.":
    "Przeszukano tylko to urządzenie. Prywatne rozmowy nigdy nie trafiają do hosta.",
  "From the recent messages loaded here.":
    "Z ostatnich wczytanych tu wiadomości.",
  "You’re all caught up.": "Wszystko przeczytane.",
  "No matching messages.": "Brak pasujących wiadomości.",
  "All messages": "Wszystkie wiadomości",
  "@mentions, and a sound for other messages":
    "@wzmianki oraz dźwięk przy innych wiadomościach",
  "Only @mentions": "Tylko @wzmianki",
  Nothing: "Nic",
  "Local storage full. Notification settings were not saved.":
    "Pamięć lokalna jest pełna. Nie zapisano ustawień powiadomień.",
  "{0} in #{1}": "{0} na #{1}",
  "You were mentioned": "Ktoś o Tobie wspomina",
  "new notifications": "nowe powiadomienia",
  "new mentions": "nowe wzmianki",
  "more notifications": "kolejne powiadomienia",
  "new messages": "nowe wiadomości",
  " in {0}": " na: {0}",
  Dismiss: "Zamknij",
  "Muted until you turn it back on": "Wyciszone, dopóki tego nie włączysz",
  "Muted until {0}": "Wyciszone do: {0}",
  "Notifications · #{0} is muted": "Powiadomienia · #{0} wyciszony",
  "Do Not Disturb is on. Only event reminders show, inside Sugar and without a sound.":
    "Tryb Nie przeszkadzać jest włączony. Pojawiają się tylko przypomnienia o wydarzeniach, w Sugar i bez dźwięku.",
  "Notify me about": "Powiadamiaj mnie o",
  "Server setting · {0}": "Ustawienie serwera · {0}",
  "Mute 1 hour": "Wycisz na 1 godzinę",
  "Until I turn it back on": "Dopóki nie włączę",
  "A muted channel still counts unread messages, without alerts or sounds.":
    "Wyciszony kanał nadal liczy nieprzeczytane wiadomości, bez alertów i dźwięków.",
  "This server": "Ten serwer",
  "Show message text in notifications":
    "Pokazuj treść wiadomości w powiadomieniach",
  "Channels with their own setting": "Kanały z własnym ustawieniem",
  "Right-click a channel to mute it or change its settings. Desktop notifications appear while Sugar is in the background or the tray. These settings stay on this device.":
    "Kliknij kanał prawym przyciskiem, aby go wyciszyć lub zmienić jego ustawienia. Powiadomienia na pulpicie pojawiają się, gdy Sugar działa w tle lub w zasobniku. Te ustawienia zostają na tym urządzeniu.",
  "People to mention": "Osoby do wspomnienia",
  "Idle is shown after 10 minutes away from this computer.":
    "Status Bezczynny pojawia się po 10 minutach bez używania tego komputera.",
  Idle: "Bezczynny",
  "Shown as away until you change it.":
    "Widać Cię jako nieobecną osobę, dopóki tego nie zmienisz.",
  "Do Not Disturb": "Nie przeszkadzać",
  "Messages still arrive, without alerts.":
    "Wiadomości nadal przychodzą, bez alertów.",
  Invisible: "Niewidoczny",
  "Others see you as offline.": "Inni widzą Cię jako offline.",
  "leave voice": "wyjście z rozmowy",
  "stop sharing your screen": "koniec udostępniania ekranu",
  "turn your camera off": "wyłączenie kamery",
  "leave the party": "wyjście z party",
  "Go invisible?": "Przejść w tryb niewidoczny?",
  "Others would notice you there, so you will {0}.":
    "Inni mogliby Cię tam zauważyć, więc nastąpi: {0}.",
  "You are invisible": "Jesteś w trybie niewidocznym",
  "To {0}, others have to see you. Your status changes to Online for everyone on this server.":
    "Do tego inni muszą Cię widzieć: {0}. Twój status zmieni się na Online dla wszystkich na tym serwerze.",
  "Stay invisible": "Pozostań w trybie niewidocznym",
  "Private messages, files and friend requests go directly between two computers, which would show that you are here. They are unavailable while you are invisible.":
    "Prywatne wiadomości, pliki i zaproszenia do znajomych idą bezpośrednio między dwoma komputerami, co pokazałoby, że tu jesteś. W trybie niewidocznym są niedostępne.",
  "join voice": "dołączenie do rozmowy",
  "share your screen": "udostępnienie ekranu",
  "go live": "rozpoczęcie transmisji",
  "turn on your camera": "włączenie kamery",
  "send files": "wysłanie plików",
  "Friend requests are unavailable while you are invisible.":
    "Zaproszenia do znajomych są niedostępne w trybie niewidocznym.",
  "Appear online": "Pokaż jako online",
  "start a party": "rozpoczęcie party",
  "join the party": "dołączenie do party",
  "Change your status · {0}": "Zmień status · {0}",
  "{0}, {1}. Change your status": "{0}, {1}. Zmień status",
  "Invisible · only you": "Niewidoczny · tylko Ty",
  "Your status": "Twój status",
  Status: "Status",
  "How long to stay on Do Not Disturb": "Jak długo ma trwać Nie przeszkadzać",
  "Until I change it": "Dopóki tego nie zmienię",
  "For 30 minutes": "Na 30 minut",
  "For 1 hour": "Na 1 godzinę",
  "For 8 hours": "Na 8 godzin",
  "While you are invisible, other members see you as if you had left. Voice, screen sharing, parties, private messages and files need you to be visible. The owner and moderators still see you in Server settings, and your name stays on anything you post, edit or react to.{0}":
    "W trybie niewidocznym inni członkowie widzą Cię tak, jakby Cię nie było. Rozmowy, udostępnianie ekranu, party, prywatne wiadomości i pliki wymagają, aby było Cię widać. Właściciel i moderatorzy nadal widzą Cię w Ustawieniach serwera, a Twoja nazwa zostaje przy wszystkim, co piszesz, edytujesz lub na co reagujesz.{0}",
  " You host this server, so people can still tell that it is running.":
    " Hostujesz ten serwer, więc inni nadal widzą, że działa.",
  "The host of this server uses an older Sugar, so everyone sees you as online. Do Not Disturb still silences alerts on this device.":
    "Host tego serwera używa starszej wersji Sugar, więc wszyscy widzą Cię jako online. Nie przeszkadzać nadal wycisza alerty na tym urządzeniu.",
  Save: "Zapisz",
  "Status saved": "Zapisano status",
  "Status cleared": "Wyczyszczono status",
  "Edit picture and banner": "Edytuj zdjęcie i baner",
  "Until {0}, then Online.": "Do {0}, potem Online.",
  "This server's host uses an older Sugar and can't hide you. Everyone sees you as online.":
    "Host tego serwera używa starszej wersji Sugar i nie może Cię ukryć. Wszyscy widzą Cię jako online.",
  "just started": "od niedawna",
  "{0} min": "{0} min",
  "{0} h {1} min": "{0} godz. {1} min",
  Watch: "Oglądaj",
  "Watch {0}'s stream": "Oglądaj stream: {0}",
  "Playing {0}": "Gra w: {0}",
  "Playing {0}{1}": "Gra w: {0}{1}",
  ", the same game as you": ", tę samą grę co Ty",
  "Listening to {0}": "Słucha: {0}",
  Playing: "Gra w",
  "Sharing a screen": "Udostępnia ekran",
  "Live now": "Teraz na żywo",
  " · same game as you": " · ta sama gra co u Ciebie",
  "Listening to": "Słucha",
  "Open in Spotify": "Otwórz w Spotify",
  "Spotify could not be opened. Is it installed?":
    "Nie udało się otworzyć Spotify. Czy jest zainstalowane?",
  "Your activity": "Twoja aktywność",
  "Show the game I'm playing": "Pokazuj, w co gram",
  "Everyone on the server sees the name of a game Sugar recognizes and how long it has been open. Other window titles are never sent.":
    "Wszyscy na serwerze widzą nazwę gry rozpoznanej przez Sugar i to, od jak dawna jest otwarta. Tytuły innych okien nigdy nie są wysyłane.",
  "Show the song I'm listening to": "Pokazuj, czego słucham",
  "Everyone on the server sees the artist and title while the Spotify app on this computer is playing. Sugar reads them on this device, without your Spotify account.":
    "Wszyscy na serwerze widzą wykonawcę i tytuł, gdy aplikacja Spotify gra na tym komputerze. Sugar odczytuje je na tym urządzeniu, bez Twojego konta Spotify.",
  "The host of this server needs a newer Sugar to show these.":
    "Aby to pokazywać, host tego serwera potrzebuje nowszej wersji Sugar.",
  "Now: {0}": "Teraz: {0}",
  "Sugar can't recognize games on Wayland. Use an X11 session.":
    "Sugar nie rozpoznaje gier w Wayland. Użyj sesji X11.",
  "Never show": "Nigdy nie pokazuj",
  "Never show {0}": "Nigdy nie pokazuj: {0}",
  "Hidden: {0}": "Ukryte: {0}",
  Allow: "Zezwól",
  "Allow {0}": "Zezwól: {0}",
  "Hide another game": "Ukryj inną grę",
  "Hide another game…": "Ukryj inną grę…",
  "The host did not answer. Try again.":
    "Host nie odpowiedział. Spróbuj ponownie.",
  "This voice message is damaged.": "Ta wiadomość głosowa jest uszkodzona.",
  Disconnected: "Rozłączono",
  Pause: "Wstrzymaj",
  Loading: "Wczytywanie",
  Play: "Odtwórz",
  "{0} of {1}": "{0} / {1}",
  "Playback speed {0}": "Prędkość odtwarzania: {0}",
  "No longer available": "Już niedostępne",
  "This voice message can't be played.":
    "Nie można odtworzyć tej wiadomości głosowej.",
  "Voice message{0}, {1}": "Wiadomość głosowa{0}, {1}",
  " from {0}": " od: {0}",
  Position: "Pozycja",
  "Playback speed": "Prędkość odtwarzania",
  "Voice message": "Wiadomość głosowa",
  "Discard (Esc)": "Odrzuć (Esc)",
  "Discard recording": "Odrzuć nagranie",
  "Opening your microphone…": "Otwieranie mikrofonu…",
  Stop: "Zatrzymaj",
  "Stop and listen before sending": "Zatrzymaj i odsłuchaj przed wysłaniem",
  "Recording for #{0}. Your call can still hear you.":
    "Nagrywanie na #{0}. W rozmowie nadal Cię słychać.",
  "Recording for #{0}": "Nagrywanie na #{0}",
  " · {0} s left": " · zostało {0} s",
  "That recording is too large. Try a shorter one.":
    "To nagranie jest za duże. Spróbuj krótszego.",
  "That was too short. Click the microphone, talk, then click Stop.":
    "To było za krótkie. Kliknij mikrofon, mów, a potem kliknij Zatrzymaj.",
  Send: "Wyślij",
  "This sounds silent. Check your microphone in Settings.":
    "Nic tu nie słychać. Sprawdź mikrofon w Ustawieniach.",
  "Ready to send to #{0}": "Gotowe do wysłania na #{0}",
  "Sending…": "Wysyłanie…",
  "The host did not answer.": "Host nie odpowiedział.",
  "{0}Your recording is still here.": "{0}Twoje nagranie nadal tu jest.",
  "Sending… {0}%": "Wysyłanie… {0}%",
  "Not sent": "Nie wysłano",
  Someone: "Ktoś",
  "Poll: {0}": "Ankieta: {0}",
  "Choose one or more": "Wybierz jedną lub więcej",
  "Choose one": "Wybierz jedną",
  " · Anonymous": " · Anonimowa",
  "Show votes": "Pokaż głosy",
  "Close poll": "Zamknij ankietę",
  "Close this poll?": "Zamknąć tę ankietę?",
  "Nobody can vote after that. The results stay visible.":
    "Potem nikt nie będzie mógł głosować. Wyniki pozostaną widoczne.",
  "Keep it open": "Pozostaw otwartą",
  "{0} vote|{0} votes": ["{0} głos", "{0} głosy", "{0} głosów"],
  "{0} voter|{0} voters": [
    "{0} głosująca osoba",
    "{0} głosujące osoby",
    "{0} głosujących osób",
  ],
  Closed: "Zamknięta",
  "Your role can't vote": "Twoja rola nie pozwala głosować",
  "Closes {0}": "Zamknięcie: {0}",
  "Click your choice again to withdraw it":
    "Kliknij swój wybór ponownie, aby go cofnąć",
  Open: "Otwórz",
  "Loading results…": "Wczytywanie wyników…",
  "The results are no longer kept.": "Wyniki nie są już przechowywane.",
  Votes: "Głosy",
  "Nobody yet": "Jeszcze nikt",
  "New poll in #{0}": "Nowa ankieta na #{0}",
  Question: "Pytanie",
  "What do we play tonight?": "W co dziś gramy?",
  Answers: "Odpowiedzi",
  "Add an answer": "Dodaj odpowiedź",
  "Answer {0}": "Odpowiedź {0}",
  "Remove this answer": "Usuń tę odpowiedź",
  "Anonymous polls show only the numbers to everyone, you included. The hosting computer stores the votes so they can be changed.":
    "Anonimowe ankiety pokazują wszystkim, także Tobie, tylko liczby. Komputer hosta przechowuje głosy, aby można było je zmienić.",
  "Closes after": "Zamknij po",
  "No time limit": "Bez limitu czasu",
  "Post poll": "Opublikuj ankietę",
  "Write a question first.": "Najpierw wpisz pytanie.",
  "Add at least two answers.": "Dodaj co najmniej dwie odpowiedzi.",
  "Two answers are the same.": "Dwie odpowiedzi są takie same.",
  "Add to the channel": "Dodaj do kanału",
  "Create a poll": "Utwórz ankietę",
  "Plan an event": "Zaplanuj wydarzenie",
  Going: "Będę",
  Maybe: "Może",
  "Can't": "Nie mogę",
  Today: "Dzisiaj",
  Tomorrow: "Jutro",
  "{0} day|{0} days": ["{0} dzień", "{0} dni", "{0} dni"],
  "{0} hour|{0} hours": ["{0} godzina", "{0} godziny", "{0} godzin"],
  "{0} hours": "{0} godz.",
  "in {0} minute|in {0} minutes": [
    "za {0} minutę",
    "za {0} minuty",
    "za {0} minut",
  ],
  "in {0} hour|in {0} hours": [
    "za {0} godzinę",
    "za {0} godziny",
    "za {0} godzin",
  ],
  "in {0} day|in {0} days": ["za {0} dzień", "za {0} dni", "za {0} dni"],
  "New event: {0}": "Nowe wydarzenie: {0}",
  "{0} has a new time": "Nowy termin: {0}",
  "Event cancelled": "Wydarzenie odwołane",
  "{0} starts {1}": "{0} · początek {1}",
  "Meet in {0}": "Spotkanie: {0}",
  "{0} is starting": "Zaczyna się: {0}",
  Now: "Teraz",
  "STARTING NOW": "ZACZYNA SIĘ",
  "From {0}": "Od: {0}",
  "Join voice": "Dołącz do rozmowy",
  "{0} · Next: {1}, {2}": "{0} · Następne: {1}, {2}",
  "{0} event|{0} events": ["{0} wydarzenie", "{0} wydarzenia", "{0} wydarzeń"],
  "No events planned": "Brak zaplanowanych wydarzeń",
  Events: "Wydarzenia",
  "Nothing planned yet.": "Nic jeszcze nie zaplanowano.",
  "Nothing planned yet. Pick a time and see who can make it.":
    "Nic jeszcze nie zaplanowano. Wybierz termin i sprawdź, kto może.",
  "Every day": "Codziennie",
  "Every week": "Co tydzień",
  " at {0} {1} time": " o {0} (czas: {1})",
  "Happening now · until {0}": "Trwa teraz · do {0}",
  "Happening now": "Trwa teraz",
  "By {0}": "Organizuje: {0}",
  "Your answer for {0}": "Twoja odpowiedź: {0}",
  "Cancel event": "Odwołaj wydarzenie",
  "Cancel this event?": "Odwołać to wydarzenie?",
  "“{0}” disappears for everyone{1}": "„{0}” zniknie u wszystkich{1}",
  ", with all its repeats.": ", razem ze wszystkimi powtórzeniami.",
  "Keep it": "Zostaw",
  "Your role can't create events.": "Twoja rola nie pozwala tworzyć wydarzeń.",
  "Edit event": "Edytuj wydarzenie",
  Name: "Nazwa",
  "Raid night": "Wieczór raidowy",
  "Starts · your local time": "Początek · Twój czas lokalny",
  Length: "Długość",
  "Not set": "Nie ustawiono",
  Repeats: "Powtarzanie",
  Never: "Nigdy",
  "Meet in": "Miejsce spotkania",
  "No voice channel": "Bez kanału głosowego",
  "Description · optional": "Opis · opcjonalny",
  "Everyone sees the time in their own time zone. People who answer Going or Maybe get a reminder 10 minutes before and at the start.":
    "Każdy widzi godzinę w swojej strefie czasowej. Osoby z odpowiedzią Będę lub Może dostają przypomnienie 10 minut przed początkiem i na początku.",
  "Keeps the same local time when clocks change. Going and Maybe answers stay for the next date, Can't answers are cleared.":
    "Po zmianie czasu zachowuje tę samą godzinę lokalną. Odpowiedzi Będę i Może przechodzą na następny termin, a Nie mogę są usuwane.",
  "Save changes": "Zapisz zmiany",
  "Create event": "Utwórz wydarzenie",
  "Back to events": "Wróć do wydarzeń",
  "Give the event a name.": "Nadaj wydarzeniu nazwę.",
  "Choose a date and time.": "Wybierz datę i godzinę.",
  "Choose a time in the future.": "Wybierz godzinę w przyszłości.",
  "An event has to end before it repeats.":
    "Wydarzenie musi się skończyć, zanim się powtórzy.",
  Channel: "Kanał",
  "Any channel": "Dowolny kanał",
  Person: "Osoba",
  Anyone: "Ktokolwiek",
  From: "Od",
  To: "Do",
  "Only the messages loaded here were searched. The host needs a newer Sugar to search the full history.":
    "Przeszukano tylko wczytane tu wiadomości. Aby przeszukać całą historię, host potrzebuje nowszej wersji Sugar.",
  "Try again": "Spróbuj ponownie",
  "The full history was searched.": "Przeszukano całą historię.",
  "Searching older messages…{0}": "Przeszukiwanie starszych wiadomości…{0}",
  " Back to {0}.": " Aż do {0}",
  "This message is older than the loaded history. The host needs a newer Sugar to open it.":
    "Ta wiadomość jest starsza niż wczytana historia. Aby ją otworzyć, host potrzebuje nowszej wersji Sugar.",
  "Message history": "Historia wiadomości",
  "Show older": "Pokaż starsze",
  "Show newer": "Pokaż nowsze",
  "Opening…": "Otwieranie…",
  "Messages around the one you opened": "Wiadomości wokół otwartej",
  "Back to results": "Wróć do wyników",
  "Loading…": "Wczytywanie…",
  "Looking through older messages…": "Przeglądanie starszych wiadomości…",
  "This message is no longer available. It was deleted, or its channel is closed to you.":
    "Ta wiadomość nie jest już dostępna. Usunięto ją albo nie masz dostępu do jej kanału.",
  "Go to #{0}": "Przejdź do #{0}",
  "Filter this channel. Press Enter to search its full history.":
    "Filtruj ten kanał. Naciśnij Enter, aby przeszukać całą jego historię.",
  "Local storage full. Remove some bookmarks first.":
    "Pamięć lokalna jest pełna. Najpierw usuń kilka zakładek.",
  "Bookmark removed": "Usunięto zakładkę",
  "You have {0} bookmarks. Remove some first.":
    "Liczba Twoich zakładek to {0}. Najpierw usuń kilka.",
  "Bookmarked on this device": "Dodano zakładkę na tym urządzeniu",
  "Remove bookmark": "Usuń zakładkę",
  Bookmark: "Zakładka",
  Bookmarks: "Zakładki",
  "Search bookmarks and notes": "Szukaj zakładek i notatek",
  "Only you can see these. They are saved as readable copies on this device, for this server.":
    "Widzisz je tylko Ty. Są zapisane jako czytelne kopie na tym urządzeniu, dla tego serwera.",
  "Add a note": "Dodaj notatkę",
  "Note for the message by {0}": "Notatka do wiadomości od: {0}",
  "No matching bookmarks.": "Brak pasujących zakładek.",
  "Point at a message and choose the bookmark icon to keep it here.":
    "Wskaż wiadomość i wybierz ikonę zakładki, aby ją tu zachować.",
  Sticker: "Naklejka",
  "{0} other|{0} others": [
    "{0} inna osoba",
    "{0} inne osoby",
    "{0} innych osób",
  ],
  "{0} reacted with {1}": "{1} · {0}",
  Reactions: "Reakcje",
  "Add a reaction": "Dodaj reakcję",
  "The host needs a newer Sugar version for other reactions.":
    "Do innych reakcji host potrzebuje nowszej wersji Sugar.",
  "Search emojis": "Szukaj emoji",
  "Search emojis, stickers and GIFs": "Szukaj emoji, naklejek i GIF-ów",
  "Skin tone · {0}": "Odcień skóry · {0}",
  default: "domyślny",
  light: "jasny",
  "medium light": "średnio jasny",
  medium: "średni",
  "medium dark": "średnio ciemny",
  dark: "ciemny",
  "Go to {0}": "Przejdź do: {0}",
  "Nothing found.": "Nic nie znaleziono.",
  "Recently used": "Ostatnio używane",
  Stickers: "Naklejki",
  GIFs: "GIF-y",
  "Pick one emoji.": "Wybierz jedno emoji.",
  "Shift+click adds several. Type : and two letters in a message to find emojis faster.":
    "Shift+kliknięcie dodaje kilka. Wpisz w wiadomości : i dwie litery, aby szybciej znaleźć emoji.",
  "Emojis, stickers & GIFs": "Emoji, naklejki i GIF-y",
  Emojis: "Emoji",
  "Choose a picture under 20 MB.": "Wybierz obraz mniejszy niż 20 MB.",
  "This picture could not be read. Try a GIF, WebP, PNG or JPEG.":
    "Nie udało się odczytać tego obrazu. Spróbuj GIF, WebP, PNG lub JPEG.",
  "This animation is too long. Try a shorter one.":
    "Ta animacja jest za długa. Spróbuj krótszej.",
  "This picture is too large.": "Ten obraz jest za duży.",
  "This animation is too long or detailed. Try a shorter one.":
    "Ta animacja jest za długa lub zbyt szczegółowa. Spróbuj krótszej.",
  "Added to this server": "Dodano do tego serwera",
  "Shared storage used": "Wykorzystana wspólna pamięć",
  "{0} of 6 MB shared storage used · {1}":
    "Wykorzystano {0} z 6 MB wspólnej pamięci · {1}",
  "{0} item|{0} items": ["{0} element", "{0} elementy", "{0} elementów"],
  "Short name": "Krótka nazwa",
  Kind: "Rodzaj",
  "Choose a picture to add": "Wybierz obraz do dodania",
  "Animated GIF, WebP and APNG files stay animated. Sugar shrinks them to fit.":
    "Animowane pliki GIF, WebP i APNG pozostają animowane. Sugar zmniejszy je do właściwego rozmiaru.",
  "Add a picture": "Dodaj obraz",
  "Add to server": "Dodaj do serwera",
  "Preparing…": "Przygotowywanie…",
  "In a message ": "W wiadomości ",
  " · {0} frames, {1} per second": " · klatki: {0}, {1} na sekundę",
  " · still picture": " · obraz nieruchomy",
  " · reduced to fit": " · zmniejszono",
  "Not enough shared storage. Delete something first.":
    "Za mało wspólnej pamięci. Najpierw coś usuń.",
  "Sent :{0}: to the server.": "Wysłano :{0}: na serwer.",
  "Use up to 28 letters a-z, numbers, dashes or underscores.":
    "Użyj do 28 znaków: liter a-z, cyfr, myślników lub podkreśleń.",
  "This name is already used.": "Ta nazwa jest już zajęta.",
  "Nothing added yet.": "Nic jeszcze nie dodano.",
  "Added by you": "Dodane przez Ciebie",
  "Added by {0}": "Dodane przez: {0}",
  "Added before names were recorded": "Dodane, zanim zaczęto zapisywać nazwy",
  "New name for :{0}:": "Nowa nazwa dla :{0}:",
  "Older messages with :{0}: will show it as text.":
    "Starsze wiadomości z :{0}: pokażą to jako tekst.",
  "Delete for everyone?": "Usunąć u wszystkich?",
  "The host needs a newer Sugar version to rename or delete these.":
    "Aby zmieniać nazwy lub usuwać, host potrzebuje nowszej wersji Sugar.",
  "Emoji suggestions": "Podpowiedzi emoji",
  "Asked {0} to share their screen.":
    "Wysłano prośbę o udostępnienie ekranu: {0}.",
  "Still connecting to {0}.": "Trwa jeszcze łączenie z: {0}.",
  Watching: "Ogląda",
  "Invited when you go live":
    "Zaproszenie zostanie wysłane, gdy zaczniesz transmisję",
  Invited: "Zaproszono",
  Joining: "Dołącza",
  "Not now": "Nie teraz",
  "No reply · may need a newer Sugar":
    "Brak odpowiedzi · może potrzebna nowsza wersja Sugar",
  "{0} is choosing what to share.": "{0} wybiera, co udostępnić.",
  "{0} can't share right now.": "{0} nie może teraz udostępniać.",
  "{0} is joining your stream.": "{0} dołącza do Twojego streamu.",
  "{0} can't watch right now.": "{0} nie może teraz oglądać.",
  "Invitations and events": "Zaproszenia i wydarzenia",
  "{0} asks you to share your screen": "{0} prosi o udostępnienie ekranu",
  "{0} started sharing": "{0} udostępnia ekran",
  "{0} invites you to watch": "{0} zaprasza Cię do oglądania",
  "Share…": "Udostępnij…",
  Mute: "Wycisz",
  "Invites from {0} are muted until you quit Sugar. Undo this in their profile.":
    "Zaproszenia od {0} są wyciszone do zamknięcia Sugar. Cofniesz to w profilu tej osoby.",
  "Mute invites from {0} until you quit Sugar":
    "Wycisz zaproszenia od {0} do zamknięcia Sugar",
  "{0} is no longer sharing.": "{0} już nie udostępnia ekranu.",
  "Invite to watch": "Zaproś do oglądania",
  "They get a card with a Watch button.":
    "Dostaną kartę z przyciskiem Oglądaj.",
  "Invite everyone": "Zaproś wszystkich",
  "You are not sharing anymore.": "Już niczego nie udostępniasz.",
  Invite: "Zaproś",
  "Invite {0}": "Zaproś: {0}",
  "Nobody else is here.": "Nie ma tu nikogo innego.",
  "Invite to watch · {0}": "Zaproś do oglądania · {0}",
  "Invite members to watch": "Zaproś członków do oglądania",
  "Watching their stream": "Oglądasz stream tej osoby",
  "Watch their stream": "Oglądaj stream tej osoby",
  "Ask to share their screen": "Poproś o udostępnienie ekranu",
  "Asked a moment ago": "Prośba wysłana przed chwilą",
  "Unavailable while you are invisible": "Niedostępne w trybie niewidocznym",
  "Invited {0} to your stream.": "Zaproszono do Twojego streamu: {0}.",
  "Allow invites again": "Zezwalaj ponownie na zaproszenia",
  "Shares the {0} window without sound.{1}":
    "Udostępnia okno {0} bez dźwięku.{1}",
  "Shares the {0} window{1} No other apps are heard.{2}":
    "Udostępnia okno {0}{1} Innych aplikacji nie słychać.{2}",
  " and its own sound.": " wraz z jego dźwiękiem.",
  " and its own sound when Sugar can match it.":
    " wraz z jego dźwiękiem, jeśli Sugar zdoła go dopasować.",
  "Go Live · {0}": "Na żywo · {0}",
  "Go Live · {0} games": "Na żywo · gry: {0}",
  "Go Live": "Na żywo",
  "Choose which game to share.": "Wybierz grę do udostępnienia.",
  "Choose a game or window to share.": "Wybierz grę lub okno do udostępnienia.",
  "Choose a game. Everyone on this server can watch.":
    "Wybierz grę. Może oglądać każdy na tym serwerze.",
  "Includes the game's own sound when available. Change this in Settings, under Screen sharing.":
    "Zawiera dźwięk gry, jeśli jest dostępny. Zmienisz to w Ustawieniach, w sekcji Udostępnianie ekranu.",
  "Shares video only. Change this in Settings, under Screen sharing.":
    "Udostępnia tylko wideo. Zmienisz to w Ustawieniach, w sekcji Udostępnianie ekranu.",
  "{0} is no longer open. Looking for games again.":
    "Ta gra nie jest już otwarta: {0}. Ponowne szukanie gier.",
  "Live with video only. Game sound is unavailable.":
    "Na żywo tylko z wideo. Dźwięk gry jest niedostępny.",
  "Live with video only. Could not match this game's sound.":
    "Na żywo tylko z wideo. Nie udało się dopasować dźwięku gry.",
  "Watch {0}{1}": "Oglądaj: {0}{1}",
  "Make this tile large": "Powiększ ten kafelek",
  "Stream volume · {0}%": "Głośność streamu · {0}%",
  "Unmute stream": "Włącz dźwięk streamu",
  "Mute stream": "Wycisz stream",
  "Show all tiles equally": "Pokaż wszystkie kafelki jednakowo",
  "Shared screen": "Udostępniony ekran",
  "Clip length": "Długość klipu",
  "{0} seconds": "{0} s",
  "The shortcut works in game while replay runs. It saves to Videos/Sugar and plays a short sound.":
    "Skrót działa w grze, gdy powtórka jest włączona. Zapisuje w folderze Wideo/Sugar i odtwarza krótki dźwięk.",
  "Ctrl+Alt+C is unavailable. Use Save clip above chat.":
    "Ctrl+Alt+C jest niedostępne. Użyj przycisku Zapisz klip nad czatem.",
  "Instant replay failed.": "Natychmiastowa powtórka nie powiodła się.",
  "Nothing buffered yet. Try again in a moment.":
    "Nic jeszcze nie zbuforowano. Spróbuj za chwilę.",
  "Unsaved clip discarded.": "Usunięto niezapisany klip.",
  "Clip · {0}": "Klip · {0}",
  "Replay keeps running. Posted clips can be watched by everyone in this server while you stay connected.":
    "Powtórka działa dalej. Opublikowane klipy może oglądać każdy na tym serwerze, dopóki masz połączenie.",
  "Replay keeps running. Your role is read-only, so you can only save this clip.":
    "Powtórka działa dalej. Twoja rola pozwala tylko czytać, więc możesz jedynie zapisać ten klip.",
  "Replay keeps running. Someone here uses an older version that did not ask about posting, so you can only save this clip.":
    "Powtórka działa dalej. Ktoś tutaj używa starszej wersji, która nie pytała o publikowanie, więc możesz tylko zapisać ten klip.",
  "Post to server": "Opublikuj na serwerze",
  "Save to computer": "Zapisz na komputerze",
  "This clip is too large to post.":
    "Ten klip jest za duży, aby go opublikować.",
  "You can post {0} clips at a time. Remove one first.":
    "Limit opublikowanych klipów naraz to {0}. Najpierw usuń jeden.",
  "Poster unavailable": "Autor niedostępny",
  "Clip removed": "Usunięto klip",
  Clips: "Klipy",
  "Remove for everyone": "Usuń u wszystkich",
  "Could not load this clip. Its poster may be offline.":
    "Nie udało się wczytać klipu. Jego autor może być offline.",
  "WebGL unavailable": "WebGL niedostępne",
  "Correction shader unavailable": "Moduł cieniujący korekcji niedostępny",
  "Graphics context lost": "Utracono kontekst graficzny",
  "Graphics timeout": "Przekroczono czas grafiki",
  "HDR correction unavailable. Sharing without it.":
    "Korekcja HDR niedostępna. Udostępnianie bez niej.",
  "HDR correction stopped. Sharing continues without it.":
    "Korekcja HDR zatrzymana. Udostępnianie trwa bez niej.",
  "Leaves more of the GPU for your game. Streams at up to 1080p, 30 fps and 15 Mbps, and drops as low as 20 fps while the GPU is full.":
    "Zostawia więcej GPU dla gry. Streamuje maksymalnie w 1080p, 30 fps i 15 Mbps, a przy pełnym obciążeniu GPU schodzi nawet do 20 fps.",
  "HDR correction": "Korekcja HDR",
  "Auto · older Windows HDR capture":
    "Auto · starsze przechwytywanie HDR w Windows",
  On: "Wł.",
  "Correction strength": "Siła korekcji",
  "Fixes washed-out colors when you share an HDR monitor. Newer Windows versions convert HDR themselves. Choose On if viewers still see gray colors.":
    "Poprawia wyblakłe kolory przy udostępnianiu monitora HDR. Nowsze wersje Windows same konwertują HDR. Wybierz Wł., jeśli widzowie nadal widzą szare kolory.",
  Before: "Przed",
  After: "Po",
  "Changes apply right away. The preview follows screen updates.":
    "Zmiany działają od razu. Podgląd nadąża za ekranem.",
  "Performance mode · {0} fps{1}{2}": "Tryb wydajności · {0} fps{1}{2}",
  " · lowered from {0} for your game": " · obniżono z {0} dla gry",
  " · GPU load unavailable, frame rate stays fixed":
    " · obciążenie GPU nieznane, liczba klatek stała",
  " · GPU {0}%": " · GPU {0}%",
  "HDR correction · Adjust": "Korekcja HDR · Dostosuj",
  "New message": "Nowa wiadomość",
  Mention: "Wzmianka",
  "Direct message": "Prywatna wiadomość",
  "Someone joins voice": "Ktoś dołącza do rozmowy",
  "Someone leaves voice": "Ktoś wychodzi z rozmowy",
  "Party, invitation or event": "Party, zaproszenie lub wydarzenie",
  Drop: "Kropla",
  Bell: "Dzwonek",
  Glass: "Szkło",
  Soft: "Miękki",
  Pulse: "Puls",
  Arcade: "Automaty",
  Rise: "Wznoszący",
  Fall: "Opadający",
  "That file is over 1 MB. Choose a smaller one.":
    "Ten plik ma ponad 1 MB. Wybierz mniejszy.",
  "That sound is too long. Choose one of up to 5 seconds.":
    "Ten dźwięk jest za długi. Wybierz taki do 5 sekund.",
  "Sugar can't play that file. Try a WAV, MP3 or OGG sound.":
    "Sugar nie może odtworzyć tego pliku. Spróbuj WAV, MP3 lub OGG.",
  "That file is silent. Choose another.": "Ten plik jest niemy. Wybierz inny.",
  Sounds: "Dźwięki",
  "Notification volume": "Głośność powiadomień",
  "Play the sound for: {0}": "Odtwórz dźwięk dla: {0}",
  "Only you hear these. Several at once become one sound. While you are deafened, only mentions and direct messages play unless you turn that off.{0}":
    "Słyszysz je tylko Ty. Kilka naraz staje się jednym dźwiękiem. Przy wyłączonym dźwięku słychać tylko wzmianki i prywatne wiadomości, chyba że to wyłączysz.{0}",
  " They pause while you share all computer audio.":
    " Są wstrzymane, gdy udostępniasz cały dźwięk komputera.",
  "Your sounds": "Twoje dźwięki",
  "Add a sound": "Dodaj dźwięk",
  "Up to 5 seconds and 1 MB. Kept on this device. Pick it in the list next to any event.":
    "Do 5 sekund i 1 MB. Zostaje na tym urządzeniu. Wybierz go z listy obok dowolnego zdarzenia.",
  "Built in": "Wbudowane",
  "Your sound": "Twój dźwięk",
  "Play {0}": "Odtwórz: {0}",
  "{0} removed. Save to apply.": "Usunięto: {0}. Zapisz, aby zastosować.",
  "Delete {0}": "Usuń: {0}",
  "Delete a sound to add another": "Usuń dźwięk, aby dodać następny",
  "Notification volume is zero.": "Głośność powiadomień wynosi zero.",
  "Checking the sound…": "Sprawdzanie dźwięku…",
  Sound: "Dźwięk",
  "{0} added. Pick it next to an event, then save.":
    "Dodano: {0}. Wybierz go obok zdarzenia, a potem zapisz.",
  "Your own sounds can't be read right now.":
    "Nie można teraz odczytać Twoich dźwięków.",
  "Your sounds could not be saved. They work until Sugar closes.":
    "Nie udało się zapisać Twoich dźwięków. Działają do zamknięcia Sugar.",
  Parties: "Party",
  "Start party": "Rozpocznij party",
  "This server already has 8 parties": "Na tym serwerze jest już 8 party",
  "Empty, closing soon": "Puste, wkrótce się zamknie",
  "You are here": "Jesteś tutaj",
  "Join without mic": "Dołącz bez mikrofonu",
  "Join voice, mic muted": "Dołącz do rozmowy, mikrofon wyciszony",
  "Join with mic on": "Dołącz z włączonym mikrofonem",
  "{0} member|{0} members": ["{0} członek", "{0} członków", "{0} członków"],
  "{0} unread.": "Nieprzeczytane: {0}.",
  "Start a party": "Rozpocznij party",
  "Party name": "Nazwa party",
  "Friday raid": "Piątkowy raid",
  "A temporary space for this server with its own voice, chat, ready check, game vote and sounds. Everything in it is gone when it closes.":
    "Tymczasowe miejsce na tym serwerze z własną rozmową, czatem, sprawdzaniem gotowości, głosowaniem na grę i dźwiękami. Po zamknięciu wszystko z niego znika.",
  "You can join voice later from the party.":
    "Do rozmowy możesz dołączyć później z poziomu party.",
  "You join party voice with your mic muted.":
    "Dołączysz do rozmowy party z wyciszonym mikrofonem.",
  "Your microphone turns on when the party starts.":
    "Mikrofon włączy się na początku party.",
  "You will leave {0} first.": "Najpierw nastąpi wyjście z: {0}.",
  "Enter a name for the party.": "Wpisz nazwę party.",
  "A party with that name is already running.": "Party o tej nazwie już trwa.",
  "End {0}?": "Zakończyć {0}?",
  "This closes the party for everyone. Its chat, votes and sounds are deleted.":
    "To zamknie party dla wszystkich. Czat, głosy i dźwięki zostaną usunięte.",
  "Keep playing": "Gramy dalej",
  "Switch to {0}?": "Przełączyć na {0}?",
  "You will leave {0}.{1}": "Nastąpi wyjście z: {0}.{1}",
  " It closes because nobody else is in it.":
    " Zamknie się, bo nie ma w nim nikogo innego.",
  "Party members": "Członkowie party",
  "Leave party": "Opuść party",
  "End party": "Zakończ party",
  "Close this party for everyone": "Zamknij to party dla wszystkich",
  "Party chat": "Czat party",
  "Say hello. This chat is only for the party and is gone when it closes.":
    "Przywitaj się. Ten czat jest tylko dla party i zniknie po jego zamknięciu.",
  "Message the party": "Napisz do party",
  "Send to party": "Wyślij do party",
  "Ready check": "Sprawdzanie gotowości",
  "Start ready check": "Sprawdź gotowość",
  "Not ready": "Nie gotowe",
  "Time is up. Not ready: {0}": "Czas minął. Brak gotowości: {0}",
  "Everyone is ready": "Wszyscy gotowi",
  "{0} of {1} ready": "Gotowi: {0} z {1}",
  "Ask everyone if they are ready to play.":
    "Zapytaj wszystkich, czy są gotowi do gry.",
  "No answer": "Brak odpowiedzi",
  "Game vote": "Głosowanie na grę",
  "Add a game": "Dodaj grę",
  "Game to add to the vote": "Gra do dodania do głosowania",
  Add: "Dodaj",
  "Add game": "Dodaj grę",
  "The vote already has 20 games": "W głosowaniu jest już 20 gier",
  "Pick winner": "Wybierz zwycięzcę",
  "Vote again": "Głosuj ponownie",
  "Winner: {0}{1}": "Wygrywa: {0}{1}",
  ", picked at random from a tie": ", wylosowane przy remisie",
  "No games to vote on yet.": "Nie ma jeszcze gier do głosowania.",
  "Add games, then vote for every one you would play.":
    "Dodaj gry, a potem zagłosuj na każdą, w którą chcesz zagrać.",
  "Vote for every game you would play.":
    "Zagłosuj na każdą grę, w którą chcesz zagrać.",
  "Vote for every game you would play. The leader picks when everyone is done.":
    "Zagłosuj na każdą grę, w którą chcesz zagrać. Na koniec wybiera lider.",
  "No votes yet": "Brak głosów",
  "Party sounds": "Dźwięki party",
  "Add a file": "Dodaj plik",
  "From my soundboard": "Z mojego panelu dźwięków",
  "Volume for me": "Głośność u mnie",
  "Add from my soundboard": "Dodaj z mojego panelu dźwięków",
  "Party members get a copy until the party closes. Up to 500 KB and 30 seconds each.":
    "Członkowie party dostają kopię do jego zamknięcia. Do 500 KB i 30 sekund każdy.",
  "Sounds can be up to 30 seconds long.": "Dźwięki mogą trwać do 30 sekund.",
  "That sound is over 500 KB. Choose a smaller one.":
    "Ten dźwięk ma ponad 500 KB. Wybierz mniejszy.",
  "Adding…": "Dodawanie…",
  "The sound was not added. Try again.":
    "Nie dodano dźwięku. Spróbuj ponownie.",
  "Unable to open this audio file.": "Nie można otworzyć tego pliku audio.",
  "{0} played {1}": "{0} odtwarza: {1}",
  " · Added by {0}": " · Dodane przez: {0}",
  " · Unable to play on this device":
    " · Nie można odtworzyć na tym urządzeniu",
  "The soundboard is full": "Panel dźwięków jest pełny",
  "Up to 500 KB and 30 seconds": "Do 500 KB i 30 sekund",
  Streams: "Streamy",
  "Nobody is streaming.": "Nikt nie streamuje.",
  "Share my screen": "Udostępnij mój ekran",
  "You are sharing": "Udostępniasz",
  Highlights: "Najlepsze momenty",
  "Clips that members post during the party show up here.":
    "Tutaj pojawią się klipy opublikowane przez członków podczas party.",
  "Play all": "Odtwórz wszystkie",
  "Remove from highlights": "Usuń z najlepszych momentów",
  "Add my posted clip|Add my {0} posted clips": [
    "Dodaj mój opublikowany klip",
    "Dodaj moje opublikowane klipy ({0})",
    "Dodaj moje opublikowane klipy ({0})",
  ],
  "{0} of {1} · {2} · Loading…": "{0} z {1} · {2} · Wczytywanie…",
  "{0} of {1} · {2}": "{0} z {1} · {2}",
  "Next clip": "Następny klip",
  "Joining voice…": "Dołączanie do rozmowy…",
  "Leave voice": "Opuść rozmowę",
  "Move voice here": "Przenieś rozmowę tutaj",
  "Join voice, muted": "Dołącz do rozmowy z wyciszonym mikrofonem",
  "Join voice with mic": "Dołącz do rozmowy z mikrofonem",
  "Turns off your microphone and stays in the party":
    "Wyłącza mikrofon, ale zostajesz w party",
  "Moves you out of {0}": "Powoduje wyjście z: {0}",
  "Joins party voice with your mic muted":
    "Dołącza do rozmowy party z wyciszonym mikrofonem",
  "Turns on your microphone for this party": "Włącza mikrofon w tym party",
  " · Leader": " · Lider",
  " · In voice": " · W rozmowie",
  "This role can read party chat.": "Ta rola może czytać czat party.",
  "{0} has ended": "Zakończono: {0}",
  "{0} started a ready check in {1}": "{0} sprawdza gotowość w: {1}",
  "{0} started a party: {1}": "{0} rozpoczyna party: {1}",
  Everyone: "Wszyscy",
  "Members and up": "Członkowie i wyżej",
  "Moderators and up": "Moderatorzy i wyżej",
  "Only the owner": "Tylko właściciel",
  "{0} can join {1}.": "Kto może dołączyć do {1}: {0}.",
  "Who can post: {0}": "Kto może pisać: {0}",
  "Who can read: {0}. Who can post: {1}":
    "Kto może czytać: {0}. Kto może pisać: {1}",
  "Who can join: {0}": "Kto może dołączyć: {0}",
  "Locked. Who can join: {0}": "Zablokowane. Kto może dołączyć: {0}",
  "Message #{0}": "Wiadomość na #{0}",
  "No channel is open to you": "Nie masz dostępu do żadnego kanału",
  "Your role can read here, but not post":
    "Twoja rola pozwala tu czytać, ale nie pisać",
  "Who can post here: {0}": "Kto może tu pisać: {0}",
  "Not available": "Niedostępne",
  Overview: "Przegląd",
  Channels: "Kanały",
  Members: "Członkowie",
  Bans: "Bany",
  Invites: "Zaproszenia",
  Activity: "Aktywność",
  Look: "Wygląd",
  Handover: "Przekazanie",
  Backups: "Kopie zapasowe",
  "People connected": "Połączone osoby",
  "Server running for": "Serwer działa od",
  "Saved on disk": "Zapisane na dysku",
  "Coming in now": "Przychodzi teraz",
  "Going out now": "Wychodzi teraz",
  "Memory and processor": "Pamięć i procesor",
  "From them": "Od tej osoby",
  "To them": "Do tej osoby",
  "Traffic by member": "Ruch według członków",
  "History and settings": "Historia i ustawienia",
  "{0} in total": "łącznie {0}",
  "Processor use not available": "Użycie procesora niedostępne",
  "This server has the maximum number of channels.":
    "Ten serwer ma już maksymalną liczbę kanałów.",
  "New name for {0}": "Nowa nazwa dla: {0}",
  "Save name": "Zapisz nazwę",
  "Delete #{0}? Its messages and pins are removed for everyone. This can't be undone.":
    "Usunąć #{0}? Wiadomości i przypięcia znikną u wszystkich. Tego nie można cofnąć.",
  "Delete {0}? Anyone in it moves to another voice room.{1}":
    "Usunąć {0}? Obecne tam osoby przejdą do innego pokoju głosowego.{1}",
  " It is the AFK room, so inactive people are no longer moved.":
    " To pokój AFK, więc nieaktywne osoby nie będą już przenoszone.",
  "Rename {0}{1}": "Zmień nazwę: {0}{1}",
  "Delete channel": "Usuń kanał",
  "Delete voice room": "Usuń pokój głosowy",
  "Delete {0}{1}": "Usuń: {0}{1}",
  "New channel name": "Nazwa nowego kanału",
  Voice: "Głos",
  "Channel type": "Typ kanału",
  "Text channels": "Kanały tekstowe",
  "Voice rooms": "Pokoje głosowe",
  "Only the owner can change who can use a channel.":
    "Tylko właściciel może zmieniać, kto używa kanału.",
  "Only the owner can delete channels or change who can use them.":
    "Tylko właściciel może usuwać kanały i zmieniać, kto ich używa.",
  "Rename {0}": "Zmień nazwę: {0}",
  "Who can read": "Kto może czytać",
  "Who can post": "Kto może pisać",
  "Who can join": "Kto może dołączyć",
  "{0} in {1}": "{0}: {1}",
  "Read: {0} · Post: {1}": "Czytanie: {0} · Pisanie: {1}",
  "Join: {0}": "Dołączanie: {0}",
  "AFK room": "Pokój AFK",
  "Move inactive people to": "Przenoś nieaktywne osoby do",
  "After minutes": "Po ilu minutach",
  "People in other voice rooms who don't speak or use Sugar for this long are moved here with their mic muted. Nobody is moved while sharing a screen.":
    "Osoby w innych pokojach głosowych, które przez ten czas nie mówią ani nie używają Sugar, są przenoszone tutaj z wyciszonym mikrofonem. Nikt nie jest przenoszony podczas udostępniania ekranu.",
  "Nowhere · off": "Nigdzie · wył.",
  "They are disconnected and can't join again until the ban ends.":
    "Ta osoba zostanie rozłączona i nie dołączy ponownie do końca bana.",
  "They are disconnected now, but can come back with a working invite. Ban them to keep them out.":
    "Ta osoba zostanie teraz rozłączona, ale może wrócić z działającym zaproszeniem. Zbanuj ją, aby nie wróciła.",
  "How long": "Na jak długo",
  Permanent: "Na stałe",
  "Reason · optional": "Powód · opcjonalny",
  "{0} will see this": "{0} to zobaczy",
  "Also reset invite links": "Zresetuj też linki zaproszeń",
  "A ban covers this person's current Sugar profile. Someone can make a new profile, so an old invite link would let them back in. {0}":
    "Ban dotyczy obecnego profilu Sugar tej osoby. Można utworzyć nowy profil, więc stary link zaproszenia pozwoliłby jej wrócić. {0}",
  "Resetting stops every link shared so far. Current members stay.":
    "Reset wyłącza wszystkie dotąd udostępnione linki. Obecni członkowie zostają.",
  "Ask the owner to reset the invite links if that is a concern.":
    "Jeśli to problem, poproś właściciela o zresetowanie linków zaproszeń.",
  Moderation: "Moderacja",
  "Find a member": "Znajdź członka",
  "No matching members.": "Brak pasujących członków.",
  "Role of {0}": "Rola: {0}",
  Kick: "Wyrzuć",
  Ban: "Zbanuj",
  "Invisible, only shown here": "W trybie niewidocznym, widać tylko tutaj",
  "Last seen {0}": "Ostatnio: {0}",
  " · Joined {0}": " · Od: {0}",
  "Showing 100 of {0}. Search to find others.":
    "Pokazano 100 z {0}. Użyj wyszukiwania, aby znaleźć innych.",
  "Nobody is banned.": "Nikt nie jest zbanowany.",
  Unban: "Odbanuj",
  Unknown: "Nieznane",
  "{0} · Banned by {1} on {2}": "{0} · Ban od: {1}, data: {2}",
  "Until {0}": "Do {0}",
  "the host": "host",
  "No reason given": "Nie podano powodu",
  "Create an invite": "Utwórz zaproszenie",
  "People who already joined stay members when a link ends or is revoked.":
    "Osoby, które już dołączyły, pozostają członkami, gdy link wygaśnie lub zostanie unieważniony.",
  "No active invite links.": "Brak aktywnych linków zaproszeń.",
  "Reset all invite links": "Zresetuj wszystkie linki zaproszeń",
  "Every invite link shared so far stops working, including the server's main link. Current members stay and can still reconnect. Anyone new, and anyone you removed, needs a new link from you.":
    "Wszystkie dotąd udostępnione linki zaproszeń przestaną działać, także główny link serwera. Obecni członkowie zostają i nadal mogą się łączyć. Nowe i usunięte osoby potrzebują od Ciebie nowego linku.",
  "Reset all links": "Zresetuj wszystkie linki",
  Revoke: "Unieważnij",
  "Revoke {0}": "Unieważnij: {0}",
  "unnamed link": "link bez nazwy",
  "Unnamed link": "Link bez nazwy",
  "Used {0} of {1}": "Użyto {0} z {1}",
  "Used {0} time|Used {0} times": [
    "Użyto {0} raz",
    "Użyto {0} razy",
    "Użyto {0} razy",
  ],
  "Expires {0}": "Wygasa: {0}",
  "The host": "Host",
  someone: "ktoś",
  "{0} kicked {1}.{2}": "Wyrzucono: {1} ({0}).{2}",
  " Reason: {0}": " Powód: {0}",
  "{0} banned {1}{2}.{3}": "Zbanowano: {1}{2} ({0}).{3}",
  " for {0}": ", czas: {0}",
  " permanently": ", na stałe",
  "{0} unbanned {1}.": "Odbanowano: {1} ({0}).",
  "{0} made {1} a {2}.": "Nowa rola: {1} – {2} ({0}).",
  "{0} created {1}.": "Utworzono: {1} ({0}).",
  "{0} renamed {1} to {2}{3}.": "Zmieniono nazwę: {1} → {2}{3} ({0}).",
  "{0} deleted {1}.": "Usunięto: {1} ({0}).",
  Read: "Czytanie",
  Post: "Pisanie",
  Join: "Dołączanie",
  "{0} changed who can use {1}.": "Zmieniono, kto może używać: {1} ({0}).",
  "{0} turned off the AFK room.": "Wyłączono pokój AFK ({0}).",
  "{0} set {1} as the AFK room after {2}.":
    "Nowy pokój AFK: {1}, po czasie: {2} ({0}).",
  "Up to {0} use.|Up to {0} uses.": [
    "Do {0} użycia.",
    "Do {0} użyć.",
    "Do {0} użyć.",
  ],
  " Expires after {0}.": " Ważność: {0}.",
  "{0} revoked the invite link{1}.": "Unieważniono link zaproszenia{1} ({0}).",
  " with no name": " (bez nazwy)",
  "{0} asked {1} to be a stand-in host.":
    "Prośba o zastępowanie hosta: {1} ({0}).",
  "{0} is now a stand-in host.": "{0} jest teraz zastępczym hostem.",
  "{0} does not want to be a stand-in host.":
    "{0} nie chce być zastępczym hostem.",
  "{0} removed {1} as a stand-in host.":
    "Nie jest już zastępczym hostem: {1} ({0}).",
  "{0} made {1} the first stand-in host.":
    "Pierwszy zastępczy host: {1} ({0}).",
  "{0} reset all invite links.": "Zresetowano wszystkie linki zaproszeń ({0}).",
  "{0} deleted a message from {1}{2}.":
    "Usunięto wiadomość, autor: {1}{2} ({0}).",
  " in #{0}": ", kanał: #{0}",
  "{0} closed a poll from {1}{2}.": "Zamknięto ankietę, autor: {1}{2} ({0}).",
  "{0} deleted :{1}:{2}.": "Usunięto :{1}:{2} ({0}).",
  " added by {0}": ", dodane przez: {0}",
  "{0} renamed :{1}: to :{2}:.": "Zmieniono nazwę: :{1}: → :{2}: ({0}).",
  "{0} changed the server {1}.": "Zmieniono na serwerze: {1} ({0}).",
  "{0} joined the server.{1}": "{0} dołącza do serwera.{1}",
  "{0} minute|{0} minutes": ["{0} minuta", "{0} minuty", "{0} minut"],
  "Used the main link.": "Użyto głównego linku.",
  "The latest 200 changes. Only moderators and the owner see this.":
    "Ostatnie 200 zmian. Widzą je tylko moderatorzy i właściciel.",
  "Nothing has happened yet.": "Nic się jeszcze nie wydarzyło.",
  "Server icon": "Ikona serwera",
  "Server background": "Tło serwera",
  "Choose server icon": "Wybierz ikonę serwera",
  "Choose server background": "Wybierz tło serwera",
  "Clear icon": "Usuń ikonę",
  "Clear background": "Usuń tło",
  "Encrypted copies of this server: its keys, messages, roles and settings. Anyone with a copy and its password can host this server, so keep both private.":
    "Szyfrowane kopie tego serwera: klucze, wiadomości, role i ustawienia. Każdy, kto ma kopię i jej hasło, może hostować ten serwer, więc zachowaj jedno i drugie dla siebie.",
  "Hours between backups": "Liczba godzin między kopiami",
  "Copies to keep": "Liczba przechowywanych kopii",
  "No folder chosen": "Nie wybrano folderu",
  Folder: "Folder",
  "Choose folder": "Wybierz folder",
  "Folder chosen.": "Wybrano folder.",
  "Save backup settings": "Zapisz ustawienia kopii",
  "Back up now": "Utwórz kopię teraz",
  "Backing up…": "Tworzenie kopii…",
  "Backup saved.": "Zapisano kopię.",
  "Choose a backup folder first.": "Najpierw wybierz folder kopii zapasowych.",
  "Use at least 10 characters for the backup password.":
    "Hasło kopii musi mieć co najmniej 10 znaków.",
  "Backup settings saved.": "Zapisano ustawienia kopii.",
  "Saved · leave empty to keep it": "Zapisano · zostaw puste, aby nie zmieniać",
  "If you lose this password, the backups can't be opened. {0}":
    "Jeśli zgubisz to hasło, kopii nie da się otworzyć. {0}",
  "It is stored in this computer's protected storage.":
    "Jest przechowywane w chronionej pamięci tego komputera.",
  "This computer can't store it securely, so enter it again each time you open Sugar. Automatic backups pause until you do.":
    "Ten komputer nie może go bezpiecznie przechować, więc wpisuj je po każdym otwarciu Sugar. Do tego czasu automatyczne kopie są wstrzymane.",
  "Last backup: {0}{1}": "Ostatnia kopia: {0}{1}",
  "No backup yet.": "Brak kopii.",
  "Backups are not available. {0}": "Kopie zapasowe są niedostępne. {0}",
  Standard: "Standardowy",
  "Save as template": "Zapisz jako szablon",
  "Template name": "Nazwa szablonu",
  "Saves the channels, permissions, music quality and AFK room on this device for new servers. Messages, members and keys are never included.":
    "Zapisuje kanały, uprawnienia, jakość muzyczną i pokój AFK na tym urządzeniu dla nowych serwerów. Nigdy nie zawiera wiadomości, członków ani kluczy.",
  "Could not save the template on this device.":
    "Nie udało się zapisać szablonu na tym urządzeniu.",
  "Template replaced.": "Zastąpiono szablon.",
  "Template saved.": "Zapisano szablon.",
  "Template deleted.": "Usunięto szablon.",
  "Delete template {0}": "Usuń szablon: {0}",
  "{0} text · {1} voice": "tekstowe: {0} · głosowe: {1}",
  "Link options": "Opcje linku",
  "Expires after": "Wygasa po",
  Unlimited: "Bez limitu",
  "Maximum uses": "Maks. liczba użyć",
  "Name · optional": "Nazwa · opcjonalna",
  "Only shown in server settings": "Widoczna tylko w ustawieniach serwera",
  "You are banned": "Masz bana",
  "You were removed": "Usunięto Cię",
  "this server": "ten serwer",
  "A moderator removed you from {0}. You can come back with a working invite.":
    "Moderator usunął Cię stąd: {0}. Możesz wrócić z działającym zaproszeniem.",
  "No reason was given.": "Nie podano powodu.",
  "The ban ends {0}.": "Ban kończy się: {0}.",
  "The ban is permanent.": "Ban jest na stałe.",
  Close: "Zamknij",
  "#{0} was deleted.": "Usunięto kanał #{0}.",
  "You left voice because that room is closed to your role.":
    "Nastąpiło wyjście z rozmowy, bo Twoja rola nie ma dostępu do tego pokoju.",
  "You were moved to {0}.": "Przeniesiono Cię do: {0}.",
  "#{0} is no longer open to you.": "Nie masz już dostępu do #{0}.",
  "Your role changed.": "Twoja rola się zmieniła.",
  "You were inactive, so you moved to {0} and your mic is muted.":
    "Z powodu braku aktywności przeniesiono Cię do: {0}, a mikrofon jest wyciszony.",
  "{0} stopped the server.": "Serwer zatrzymany przez: {0}.",
  "Your PC is taking over": "Twój komputer przejmuje serwer",
  "Finding the server…": "Szukanie serwera…",
  "The server opens here in a moment. Everyone else follows by themselves.":
    "Serwer za chwilę otworzy się tutaj. Inni dołączą automatycznie.",
  "The server is moving to {0}'s PC.": "Serwer przenosi się na komputer: {0}.",
  "The host is gone. Sugar is looking for the PC that takes over. This can take a minute.":
    "Host zniknął. Sugar szuka komputera, który przejmuje serwer. Może to potrwać minutę.",
  "Nobody is hosting this server right now. Try again later.":
    "Nikt teraz nie hostuje tego serwera. Spróbuj ponownie później.",
  "Your PC hosts the server now.": "Teraz Twój komputer hostuje serwer.",
  "{0} hosts the server now.": "Teraz serwer hostuje {0}.",
  "Someone else": "Ktoś inny",
  "You are back in the server.": "Jesteś z powrotem na serwerze.",
  " You are back in {0}.": " Jesteś z powrotem w: {0}.",
  "Can you stand in?": "Możesz zastąpić hosta?",
  "Take hosting back": "Odzyskaj hostowanie",
  "You are hosting": "Hostujesz",
  "You are a stand-in": "Zastępujesz hosta",
  "a stand-in": "zastępca",
  "●  Hosting for {0}": "●  Hostowanie w zastępstwie: {0}",
  "the owner": "właściciel",
  "●  Hosted by {0}": "●  Hostuje: {0}",
  "The owner": "Właściciel",
  "Stand in for {0}?": "Zastąpić hosta {0}?",
  "{0} would like your PC to keep this server running when their PC is off.":
    "{0} prosi, aby Twój komputer utrzymywał ten serwer, gdy komputer tej osoby jest wyłączony.",
  "Your PC then keeps a copy of the whole server: messages, voice messages, members and the server's keys. It is stored on your disk without a password, and it stays up to date while you are connected.":
    "Twój komputer przechowuje wtedy kopię całego serwera: wiadomości, wiadomości głosowe, członków i klucze serwera. Jest zapisana na dysku bez hasła i aktualizowana, dopóki masz połączenie.",
  "When you take over, the server uses your internet connection, and it stops when you close Sugar and nobody else can take over. Members of this server can see your PC's address in your home network.":
    "Po przejęciu serwer korzysta z Twojego internetu i zatrzymuje się, gdy zamkniesz Sugar, a nikt inny nie może go przejąć. Członkowie serwera mogą zobaczyć adres Twojego komputera w sieci domowej.",
  "You can stop at any time. The copy is deleted then.":
    "Możesz przestać w każdej chwili. Kopia zostanie wtedy usunięta.",
  "No thanks": "Nie, dziękuję",
  "Yes, stand in": "Tak, zastąpię",
  "Thanks. Your PC is copying the server now.":
    "Dzięki. Twój komputer kopiuje teraz serwer.",
  "Your PC keeps a copy of this server and takes over when {0}'s PC is gone. Keep Sugar open for that.":
    "Twój komputer przechowuje kopię tego serwera i przejmie go, gdy zniknie komputer: {0}. Nie zamykaj w tym celu Sugar.",
  "Take hosting back?": "Odzyskać hostowanie?",
  "{0} is hosting right now. Everyone reconnects for a few seconds when the server moves to your PC. Calls continue after that, streams have to be started again.":
    "Teraz hostuje {0}. Gdy serwer przeniesie się na Twój komputer, wszyscy przez kilka sekund będą łączyć się ponownie. Rozmowy potem trwają dalej, a streamy trzeba uruchomić od nowa.",
  "A stand-in": "Zastępca",
  "Moving the server to your PC…": "Przenoszenie serwera na Twój komputer…",
  "Your PC is hosting": "Twój komputer hostuje",
  "You are standing in for {0}. They can take hosting back at any time. {1}":
    "Hostujesz w zastępstwie: {0}. Ta osoba może odzyskać hostowanie w każdej chwili. {1}",
  "When you leave, {0} takes over.": "Gdy wyjdziesz, serwer przejmie {0}.",
  "Nobody else can take over right now, so the server stops when you leave.":
    "Nikt inny nie może go teraz przejąć, więc serwer zatrzyma się, gdy wyjdziesz.",
  "Leave the server?": "Opuścić serwer?",
  "{0} can keep the server running. Everyone reconnects for a few seconds.":
    "{0} może utrzymać serwer. Wszyscy przez kilka sekund będą łączyć się ponownie.",
  "Hand over to {0} and leave": "Przekaż i wyjdź: {0}",
  "Handing over…": "Przekazywanie…",
  "Stop the server for everyone": "Zatrzymaj serwer dla wszystkich",
  "Choose up to three people whose PCs keep this server running when yours is off. They take over in this order, and you can take hosting back at any time.":
    "Wybierz do trzech osób, których komputery utrzymają ten serwer, gdy Twój jest wyłączony. Przejmują go w tej kolejności, a hostowanie możesz odzyskać w każdej chwili.",
  "Who can stand in": "Kto może zastąpić",
  "Ask them": "Zapytaj",
  "Before you choose someone": "Zanim kogoś wybierzesz",
  "A stand-in gets the server's keys and every message, also from channels that are closed to their role. Private messages are not included. Choose only people you would trust with your own PC.":
    "Zastępca dostaje klucze serwera i każdą wiadomość, także z kanałów niedostępnych dla jego roli. Prywatne wiadomości nie są dołączone. Wybieraj tylko osoby, którym możesz powierzyć własny komputer.",
  "If you remove someone, their copy is deleted the next time they connect. Internet invites made before that stop working after a restart, so send new ones. Someone who changed their Sugar could still keep what they had.":
    "Jeśli kogoś usuniesz, jego kopia zostanie skasowana przy następnym połączeniu. Wcześniejsze zaproszenia internetowe przestaną działać po ponownym uruchomieniu, więc wyślij nowe. Osoba ze zmodyfikowanym Sugar mogłaby zachować to, co już ma.",
  "Nobody yet. The server stops when you leave.":
    "Jeszcze nikt. Serwer zatrzyma się, gdy wyjdziesz.",
  "This server can't be handed over. That works for servers without an encrypted history that are hosted in the Sugar app.":
    "Tego serwera nie można przekazać. Działa to dla serwerów bez szyfrowanej historii, hostowanych w aplikacji Sugar.",
  "Move to top": "Przenieś na górę",
  "Hand over now": "Przekaż teraz",
  "Moving the server to {0}'s PC…": "Przenoszenie serwera na komputer: {0}…",
  Remove: "Usuń",
  "People show up here while they are online with the newest Sugar.":
    "Osoby pojawiają się tutaj, gdy są online z najnowszą wersją Sugar.",
  "Hosting right now": "Teraz hostuje",
  "Waiting for their answer": "Oczekiwanie na odpowiedź",
  "Ready, but offline": "W gotowości, ale offline",
  "Ready · copy up to date": "W gotowości · kopia aktualna",
  "Ready · copying the latest changes":
    "W gotowości · kopiowanie ostatnich zmian",
  "Copying the server…": "Kopiowanie serwera…",
  "You stand in for": "Zastępujesz",
  "Looking for {0}…": "Szukanie: {0}…",
  "Checking who is hosting it.": "Sprawdzanie, kto go hostuje.",
  "Nobody is hosting it right now. Your PC can host it until {0} is back.":
    "Nikt go teraz nie hostuje. Twój komputer może go hostować, dopóki nie wróci {0}.",
  "Host it on this PC": "Hostuj na tym komputerze",
  "Delete my copy": "Usuń moją kopię",
  "Mark as read": "Oznacz jako przeczytane",
  Unmute: "Wyłącz wyciszenie",
  "Notification settings": "Ustawienia powiadomień",
  Leave: "Opuść",
  "Keep at least one channel": "Musi pozostać co najmniej jeden kanał",
  "Keep at least one voice room":
    "Musi pozostać co najmniej jeden pokój głosowy",
  "That channel no longer exists.": "Ten kanał już nie istnieje.",
  "Could not open another window. Close one and try again.":
    "Nie udało się otworzyć kolejnego okna. Zamknij jedno i spróbuj ponownie.",
  "Keep on top": "Zawsze na wierzchu",
  "Window controls": "Sterowanie oknem",
  Minimize: "Minimalizuj",
  "Stop keeping on top": "Nie trzymaj na wierzchu",
  "Open in its own window": "Otwórz w osobnym oknie",
  "{0}’s stream": "Stream: {0}",
  "Full screen is unavailable.": "Pełny ekran jest niedostępny.",
  "Full screen": "Pełny ekran",
  "{0}’s stream is in its own window": "Stream w osobnym oknie: {0}",
  "Show window": "Pokaż okno",
  "Bring back": "Przywróć tutaj",
  "No messages here yet.": "Nie ma tu jeszcze wiadomości.",
  "GIFs, stickers and custom emoji": "GIF-y, naklejki i własne emoji",
  Emoji: "Emoji",
  "Original message is outside the loaded history":
    "Oryginalna wiadomość jest poza wczytaną historią",
  "New messages": "Nowe wiadomości",
  "Latest messages": "Najnowsze wiadomości",
  "{0}  ({1} new)": "{0}  (nowe: {1})",
  "You can read here, but not post": "Możesz tu czytać, ale nie pisać",
  "On my way": "Już idę",
  brb: "zaraz wracam",
  "One minute": "Minutkę",
  "Quick replies": "Szybkie odpowiedzi",
  "Adds the text to your message. Press Send to post it.":
    "Dodaje tekst do wiadomości. Naciśnij Wyślij, aby ją opublikować.",
  "Use left and right to change this.":
    "Zmieniaj przyciskami w lewo i w prawo.",
  "Use a mouse to pick a color.": "Kolor wybierz myszą.",
  "Use a keyboard to type here.": "Pisz tutaj na klawiaturze.",
  "Join a voice room first.": "Najpierw dołącz do pokoju głosowego.",
  Controller: "Kontroler",
  "D-pad or left stick": "D-pad lub lewa gałka",
  Move: "Ruch",
  "Left and right": "Lewo i prawo",
  "Change a slider or list": "Zmień suwak lub listę",
  "Select. On the message box: quick replies":
    "Wybierz. W polu wiadomości: szybkie odpowiedzi",
  "Close, cancel a reply or go to the sidebar":
    "Zamknij, anuluj odpowiedź lub przejdź do paska bocznego",
  "Mute or unmute your mic": "Wycisz lub włącz mikrofon",
  "Previous and next channel, or item in a window":
    "Poprzedni i następny kanał lub element w oknie",
  "Hold to talk, in push-to-talk mode":
    "Przytrzymaj, aby mówić, w trybie „naciśnij i mów”",
  "Right stick": "Prawa gałka",
  Scroll: "Przewijanie",
  Start: "Start",
  "Select or View": "Select lub View",
  "This list": "Ta lista",
  "Sugar ignores the controller while another window is in use. Turn it off or swap A and B in Settings under Appearance.":
    "Sugar ignoruje kontroler, gdy używasz innego okna. Wyłącz go lub zamień A i B w Ustawieniach, w sekcji Wygląd.",
  "Controller connected. Select shows the buttons.":
    "Podłączono kontroler. Select pokazuje przyciski.",
  "Your room stopped working several times. Host it again to retry.":
    "Twój pokój kilka razy przestał działać. Hostuj go ponownie, aby spróbować.",
  "Sugar closed unexpectedly": "Sugar nieoczekiwanie się zamknął",
  "You were in {0}. Paste its invite to join again.":
    "Ostatnio otwarty serwer: {0}. Wklej jego zaproszenie, aby dołączyć ponownie.",
  "Join a server": "Dołącz do serwera",
  "Reopen {0}?": "Otworzyć ponownie {0}?",
  "Sugar first checks whether someone else hosts it by now.":
    "Sugar najpierw sprawdzi, czy ktoś inny już go nie hostuje.",
  "This hosts the room again with its saved history.":
    "To ponownie uruchomi pokój z zapisaną historią.",
  "This joins the room again. Your microphone and camera start off.":
    "To ponownie dołączy Cię do pokoju. Mikrofon i kamera będą na początku wyłączone.",
  "“Require relay” was on, but Sugar forgets your relay when it closes. Others can see your IP address until you set it up again in Settings, under Network & updates.":
    "Opcja „Wymagaj przekaźnika” była włączona, ale Sugar zapomina przekaźnik po zamknięciu. Inni mogą widzieć Twój adres IP, dopóki nie ustawisz go ponownie w Ustawieniach, w sekcji Sieć i aktualizacje.",
  Reopen: "Otwórz ponownie",
  "Sugar opens in the background and does not join a room. If your desktop has no tray, it starts minimized.":
    "Sugar otwiera się w tle i nie dołącza do pokoju. Jeśli pulpit nie ma zasobnika, uruchamia się zminimalizowany.",
  "Sugar could not read the current startup setting.":
    "Sugar nie może odczytać bieżącego ustawienia uruchamiania.",
  "Windows blocks this. Allow Sugar in Windows Settings, under Apps and Startup, then try again.":
    "Windows to blokuje. Zezwól na Sugar w Ustawieniach Windows, w sekcji Aplikacje i Autostart, a potem spróbuj ponownie.",
  "This system does not support this setting.":
    "Ten system nie obsługuje tego ustawienia.",
  "Graphics acceleration is off because the graphics driver kept failing. Streams and animations use more processor time without it.":
    "Akceleracja grafiki jest wyłączona, bo sterownik graficzny ciągle zawodził. Bez niej streamy i animacje zużywają więcej procesora.",
  Graphics: "Grafika",
  "Turn on at the next start": "Włącz przy następnym uruchomieniu",
  "Graphics acceleration turns on the next time Sugar starts.":
    "Akceleracja grafiki włączy się przy następnym uruchomieniu Sugar.",
  "Sugar could not save this. Try again.":
    "Sugar nie może tego zapisać. Spróbuj ponownie.",
  "Windows did not save the startup setting. Try again.":
    "Windows nie zapisał ustawienia uruchamiania. Spróbuj ponownie.",
  "Sugar could not save the startup setting. Check that you can write to the autostart folder in your home folder.":
    "Sugar nie może zapisać ustawienia uruchamiania. Sprawdź, czy możesz zapisywać w folderze autostart w swoim katalogu domowym.",
  "15 minutes": "15 minut",
  "1 hour": "1 godzina",
  "24 hours": "24 godziny",
  "7 days": "7 dni",
  "Hide {0}": "Ukryj: {0}",
  "Show {0}": "Pokaż: {0}",
  "Music quality (stereo)": "Jakość muzyczna (stereo)",
  "Test output": "Testuj wyjście",
  "Hear yourself": "Słysz siebie",
  "Switch when a headset connects":
    "Przełącz po podłączeniu zestawu słuchawkowego",
  "Join muted": "Dołączaj z wyciszonym mikrofonem",
  "Global mute · Ctrl+Shift+M": "Globalne wyciszenie · Ctrl+Shift+M",
  "Global soundboard · Ctrl+Alt+1–9": "Globalny panel dźwięków · Ctrl+Alt+1–9",
  "Spatial voice": "Dźwięk przestrzenny",
  "Adaptive bitrate for direct WebCodecs video":
    "Adaptacyjna przepływność dla bezpośredniego wideo WebCodecs",
  "Include game sound when you Go Live":
    "Dołączaj dźwięk gry podczas transmisji",
  "Show playback stats on videos": "Pokazuj statystyki odtwarzania na filmach",
  "Show others a preview of my stream": "Pokazuj innym podgląd mojego streamu",
  "Reset defaults": "Przywróć domyślne",
  "Defaults restored. Save to apply.":
    "Przywrócono ustawienia domyślne. Zapisz, aby zastosować.",
  "Rules and privacy": "Zasady i prywatność",
  "Include the message": "Dołącz wiadomość",
  "Find a hotline": "Znajdź infolinię",
  "Check GitHub at startup and every 6 hours":
    "Sprawdzaj GitHub przy uruchomieniu i co 6 godzin",
  "Automatically download verified stable releases":
    "Automatycznie pobieraj zweryfikowane stabilne wersje",
  "Require relay for media and direct chat":
    "Wymagaj przekaźnika dla multimediów i prywatnego czatu",
  "Could not tell. This compares answers from two servers, and only one arrived.":
    "Nie wiadomo. Porównywane są odpowiedzi dwóch serwerów, a dotarła tylko jedna.",
  "Could not tell. This compares answers from two servers, and none arrived.":
    "Nie wiadomo. Porównywane są odpowiedzi dwóch serwerów, a nie dotarła żadna.",
  "Save report": "Zapisz raport",
  "Report saved.": "Zapisano raport.",
  "The report could not be saved. Try another folder.":
    "Nie udało się zapisać raportu. Spróbuj innego folderu.",
  "Copy report": "Kopiuj raport",
  "Report copied.": "Skopiowano raport.",
  "Diagnostic report": "Raport diagnostyczny",
  "Exit gaming mode": "Wyłącz tryb gier",
  "Enter gaming mode": "Włącz tryb gier",
  "Hide speaker overlay": "Ukryj nakładkę mówiących",
  "Show speaker overlay": "Pokaż nakładkę mówiących",
  "Stop camera": "Wyłącz kamerę",
  "Start camera": "Włącz kamerę",
  "Request recording": "Poproś o nagrywanie",
  "Request instant replay": "Poproś o natychmiastową powtórkę",
  "Save clip": "Zapisz klip",
  "Stop & save": "Zatrzymaj i zapisz",
  Discard: "Odrzuć",
  Withdraw: "Wycofaj",
  "OLED black · pure black, no glass": "Czerń OLED · czysta czerń, bez szkła",
  "Copy theme text": "Kopiuj tekst motywu",
  "Theme text copied. Send it to a friend.":
    "Skopiowano tekst motywu. Wyślij go znajomemu.",
  "Save as file": "Zapisz jako plik",
  "Add theme": "Dodaj motyw",
  "Gaming mode · hide member sidebar and minimize effects":
    "Tryb gier · ukrywa pasek członków i ogranicza efekty",
  "Navigate with a controller": "Steruj kontrolerem",
  "Swap A and B · Nintendo layout": "Zamień A i B · układ Nintendo",
  "Mute participant": "Wycisz uczestnika",
  "Show more": "Pokaż więcej",
  "8 hours": "8 godzin",
  "Send a test notification": "Wyślij testowe powiadomienie",
  "Sugar notifications work": "Powiadomienia Sugar działają",
  "This is how new messages will appear.": "Tak będą wyglądać nowe wiadomości.",
  "Sent. Nothing visible? Check your system's notification settings.":
    "Wysłano. Nic nie widać? Sprawdź ustawienia powiadomień systemu.",
  "This computer does not support desktop notifications":
    "Ten komputer nie obsługuje powiadomień na pulpicie",
  "Everyone who can read this channel": "Wszyscy, którzy mogą czytać ten kanał",
  "Everyone who is active now": "Wszyscy, którzy są teraz aktywni",
  "Go invisible": "Włącz tryb niewidoczny",
  "Appear online and {0}": "Pokaż jako online i: {0}",
  "Open: {0}": "Otwarte: {0}",
  "Allow several answers": "Zezwól na kilka odpowiedzi",
  Anonymous: "Anonimowa",
  "5 minutes": "5 minut",
  "1 day": "1 dzień",
  "3 days": "3 dni",
  "1 week": "1 tydzień",
  "Has a link": "Zawiera link",
  "You to {0}": "Ty do: {0}",
  "Save clip · Ctrl+Alt+C": "Zapisz klip · Ctrl+Alt+C",
  "GPU performance mode": "Tryb wydajności GPU",
  "Notification sounds": "Dźwięki powiadomień",
  "Quiet while deafened": "Cisza przy wyłączonym dźwięku",
  "Join with my mic": "Dołącz z mikrofonem",
  "Join voice with my mic": "Dołącz do rozmowy z mikrofonem",
  "End party for everyone": "Zakończ party dla wszystkich",
  "Switch party and voice": "Zmień party i rozmowę",
  "Switch party": "Zmień party",
  "Stop watching {0}": "Przestań oglądać: {0}",
  "Watch {0}": "Oglądaj: {0}",
  "{0}% processor": "procesor {0}%",
  "Create channel": "Utwórz kanał",
  "Keep at least one text channel":
    "Musi pozostać co najmniej jeden kanał tekstowy",
  "Keep at least one voice channel":
    "Musi pozostać co najmniej jeden kanał głosowy",
  "Ban {0}?": "Zbanować {0}?",
  "Kick {0}?": "Wyrzucić {0}?",
  "30 days": "30 dni",
  "Kick {0}": "Wyrzuć: {0}",
  "Ban {0}": "Zbanuj: {0}",
  "{0} turned music quality off in {1}.":
    "Wyłączono jakość muzyczną: {1} ({0}).",
  "{0} turned music quality on in {1}.": "Włączono jakość muzyczną: {1} ({0}).",
  "{0} created an internet invite link{1}.":
    "Utworzono internetowy link zaproszenia{1} ({0}).",
  "{0} created a direct invite link{1}.":
    "Utworzono bezpośredni link zaproszenia{1} ({0}).",
  "{0} changed the event “{1}” from {2}.":
    "Zmieniono wydarzenie „{1}”, organizuje: {2} ({0}).",
  "{0} cancelled the event “{1}” from {2}.":
    "Odwołano wydarzenie „{1}”, organizuje: {2} ({0}).",
  "Used the link “{0}”.": "Użyto linku „{0}”.",
  "Used an unnamed link.": "Użyto linku bez nazwy.",
  "Back up automatically while Sugar is open":
    "Twórz kopie automatycznie, gdy Sugar jest otwarty",
  "Save template": "Zapisz szablon",
  "A moderator banned you from {0}.": "Moderator zbanował Cię tutaj: {0}.",
  "You can't join {0} because you are banned.":
    "Nie możesz dołączyć: {0}, bo masz bana.",
  "Stop and delete the copy": "Przestań i usuń kopię",
  "You are no longer a stand-in. The copy is deleted.":
    "Nie jesteś już zastępcą. Kopię usunięto.",
  "Hand over to {0} now": "Przekaż teraz: {0}",
  "Start Sugar when I sign in": "Uruchamiaj Sugar po zalogowaniu",
  "Start in the tray": "Uruchamiaj w zasobniku",
  "How friends will see you": "Tak zobaczą Cię znajomi",
  "The Hideout": "Kryjówka",
  "Search all channels (Ctrl+K)": "Szukaj na wszystkich kanałach (Ctrl+K)",
  "Server events": "Wydarzenia serwera",
  "Voice channel": "Kanał głosowy",
  "Leave server": "Opuść serwer",
  "Open chat in its own window": "Otwórz czat w osobnym oknie",
  "Search channel": "Szukaj na kanale",
  "Poll or event": "Ankieta lub wydarzenie",
  "Share a file": "Udostępnij plik",
  Message: "Wiadomość",
  "Record a voice message": "Nagraj wiadomość głosową",
  "Friends and messages": "Znajomi i wiadomości",
  "Pinned messages": "Przypięte wiadomości",
  "Minimize to tray": "Zminimalizuj do zasobnika",
  "Close to tray · Right-click for Quit":
    "Zamknij do zasobnika · prawy przycisk: zakończ",
  "Close to tray": "Zamknij do zasobnika",
  "Your crew, your server.": "Twoja ekipa, Twój serwer.",
  "Peer-to-peer chat, voice & screen sharing":
    "Czat, rozmowy i udostępnianie ekranu bezpośrednio między Wami",
  "Display name": "Nazwa wyświetlana",
  "Host a server": "Hostuj serwer",
  "Server name": "Nazwa serwera",
  "TCP port": "Port TCP",
  Template: "Szablon",
  "Private invite": "Prywatne zaproszenie",
  "Server password · if required": "Hasło serwera · jeśli wymagane",
  Inbox: "Skrzynka",
  "Hold to talk": "Przytrzymaj, aby mówić",
  Stats: "Statystyki",
  "TEXT CHANNEL": "KANAŁ TEKSTOWY",
  Friends: "Znajomi",
  "Choose a folder for automatic backups":
    "Wybierz folder dla automatycznych kopii",
  "Show Sugar": "Pokaż Sugar",
  "Quit Sugar": "Zakończ Sugar",
  "Sugar could not start": "Nie udało się uruchomić Sugar",
  "Start Sugar again. If this keeps happening, install the latest version.":
    "Uruchom Sugar ponownie. Jeśli to się powtarza, zainstaluj najnowszą wersję.",
  "The Sugar window keeps closing.": "Okno Sugar ciągle się zamyka.",
  "Your room is still open for your friends. Quitting closes it.":
    "Twój pokój jest nadal otwarty dla znajomych. Zakończenie go zamknie.",
  "Try again, or quit and start Sugar later.":
    "Spróbuj ponownie albo zakończ i uruchom Sugar później.",
  "Sugar is not responding.": "Sugar nie odpowiada.",
  "You can wait, or restart the window. Sugar then returns to your room.":
    "Możesz poczekać lub uruchomić okno ponownie. Sugar wróci wtedy do Twojego pokoju.",
  Wait: "Poczekaj",
  "Restart window": "Uruchom okno ponownie",
  "Sugar {0} could not be put back.": "Nie udało się przywrócić Sugar {0}.",
  "Sugar {0} did not start properly.": "Sugar {0} nie uruchomił się poprawnie.",
  "{0} You can also download Sugar {1} from {2}.":
    "{0} Możesz też pobrać Sugar {1} stąd: {2}.",
  "You can go back to Sugar {0}. Your chats and settings stay on this computer.":
    "Możesz wrócić do Sugar {0}. Twoje rozmowy i ustawienia zostają na tym komputerze.",
  "Your system will ask for approval.": "System poprosi o zgodę.",
  "Go back to {0}": "Wróć do {0}",
  "Try {0} again": "Spróbuj ponownie {0}",
  Quit: "Zakończ",
  "Getting Sugar {0} ready. This can take a few minutes.":
    "Przygotowywanie Sugar {0}. Może to potrwać kilka minut.",
  "Save encrypted server backup": "Zapisz szyfrowaną kopię serwera",
  "Sugar backup": "Kopia Sugar",
  "Save diagnostic report": "Zapisz raport diagnostyczny",
  Reader: "Czytelnik",
  Member: "Członek",
  Moderator: "Moderator",
  Owner: "Właściciel",
  Unread: "Nieprzeczytane",
  Mentions: "Wzmianki",
  Pinned: "Przypięte",
  Muted: "Mikrofon wyciszony",
  Deafened: "Dźwięk wyłączony",
  Manage: "Zarządzaj",
  "GIFs & stickers": "GIF-y i naklejki",
  Study: "Nauka",
  Community: "Społeczność",
  Tide: "Przypływ",
  Aurora: "Zorza",
  Dusk: "Zmierzch",
  Graphite: "Grafit",
  cpu: "procesor",
  bandwidth: "przepustowość",
  other: "inne",
  new: "nowe",
  connecting: "łączenie",
  connected: "połączono",
  disconnected: "rozłączono",
  failed: "niepowodzenie",
  closed: "zamknięto",
  icon: "ikona",
  background: "tło",
  look: "wygląd",
  "The Sugar window had to restart, so your microphone, camera and screen share are off.":
    "Okno Sugar uruchomiło się ponownie, więc mikrofon, kamera i udostępnianie ekranu są wyłączone.",
  "Your room had to restart, so your microphone, camera and screen share are off.":
    "Twój pokój uruchomił się ponownie, więc mikrofon, kamera i udostępnianie ekranu są wyłączone.",
  Smileys: "Buźki",
  People: "Ludzie",
  "Animals & nature": "Zwierzęta i natura",
  "Food & drink": "Jedzenie i napoje",
  Travel: "Podróże",
  Activities: "Aktywności",
  Objects: "Przedmioty",
  Symbols: "Symbole",
  Flags: "Flagi",
  "The system prompt was not approved.": "Nie zatwierdzono monitu systemu.",
  "The installer could not be downloaded. Check your internet connection and free disk space.":
    "Nie udało się pobrać instalatora. Sprawdź połączenie z internetem i wolne miejsce na dysku.",
  "The installation failed.": "Instalacja nie powiodła się.",
  "There is no older version to go back to.":
    "Nie ma starszej wersji, do której można wrócić.",
  "Check your invite and name": "Sprawdź zaproszenie i nazwę",
  "Backup failed ({0}).": "Kopia zapasowa nie powiodła się ({0}).",
  "Backup settings could not be saved. {0}":
    "Nie udało się zapisać ustawień kopii. {0}",
  "There is not enough free space for the backup.":
    "Za mało wolnego miejsca na kopię.",
  "Sugar cannot write to the backup folder.":
    "Sugar nie może zapisywać w folderze kopii.",
  "Enter the backup password again to resume backups.":
    "Wpisz ponownie hasło kopii, aby wznowić ich tworzenie.",
  "Enter a backup password of at least 10 characters.":
    "Wpisz hasło kopii o długości co najmniej 10 znaków.",
  "Choose between 1 and 720 hours between backups.":
    "Wybierz od 1 do 720 godzin między kopiami.",
  "Keep between 1 and 100 backups.": "Przechowuj od 1 do 100 kopii.",
  "The server was starting or stopping. Try again.":
    "Serwer właśnie się uruchamiał lub zatrzymywał. Spróbuj ponownie.",
  "The backup folder is not available. Reconnect the drive or choose another folder.":
    "Folder kopii jest niedostępny. Podłącz dysk ponownie lub wybierz inny folder.",
  "Sugar closed during the backup.":
    "Sugar zamknął się podczas tworzenia kopii.",
  "Backup saved, but older backups could not be removed.":
    "Zapisano kopię, ale nie udało się usunąć starszych.",
  "Sugar is closing.": "Sugar się zamyka.",
  "Finish the other backup operation first.":
    "Najpierw dokończ drugą operację kopii.",
  "Finish the backup operation first":
    "Najpierw dokończ operację kopii zapasowej",
  "Stop hosting before managing backups":
    "Zatrzymaj hostowanie, zanim zaczniesz zarządzać kopiami",
  "Room changed during backup": "Pokój zmienił się podczas tworzenia kopii",
  "Invalid backup": "Nieprawidłowa kopia",
  "Incomplete backup": "Niekompletna kopia",
  "Wrong backup password or damaged backup":
    "Błędne hasło kopii lub uszkodzona kopia",
  "This server already exists. Restore into an empty profile to avoid overwriting it.":
    "Ten serwer już istnieje. Przywróć go w pustym profilu, aby go nie nadpisać.",
  "Server stopped": "Serwer zatrzymany",
  "Invalid invite": "Nieprawidłowe zaproszenie",
  "Invalid invite details": "Nieprawidłowe dane zaproszenia",
  "Incomplete internet invite. Copy the full link.":
    "Niekompletne zaproszenie internetowe. Skopiuj cały link.",
  "Internet invite unavailable. Check your connection and ask the host for a current link.":
    "Zaproszenie internetowe jest niedostępne. Sprawdź połączenie i poproś hosta o aktualny link.",
  "Use an IPv4 address or host name": "Użyj adresu IPv4 lub nazwy hosta",
  "Use at most 40 characters for the invite label":
    "Nazwa zaproszenia może mieć do 40 znaków",
  "Start hosting first": "Najpierw zacznij hostować",
  "Nobody can take over": "Nikt nie może przejąć serwera",
  Cancelled: "Anulowano",
  "Room storage full or unavailable":
    "Pamięć pokoju jest pełna lub niedostępna",
  "Choose another status before joining voice":
    "Wybierz inny status, zanim dołączysz do rozmowy",
  "You cannot join that voice channel":
    "Nie możesz dołączyć do tego kanału głosowego",
  "Only moderators can manage this server":
    "Tym serwerem mogą zarządzać tylko moderatorzy",
  "Only the owner can do that": "Może to zrobić tylko właściciel",
  "Reasons can have up to 200 characters": "Powód może mieć do 200 znaków",
  "That member no longer exists": "Ten członek już nie istnieje",
  "You cannot remove yourself": "Nie możesz usunąć siebie",
  "Their computer is hosting this server right now":
    "Komputer tej osoby teraz hostuje ten serwer",
  "You cannot remove a member with that role":
    "Nie możesz usunąć członka z tą rolą",
  "Choose a ban between one minute and one year":
    "Wybierz ban od jednej minuty do jednego roku",
  "That ban no longer exists": "Ten ban już nie istnieje",
  "That invite no longer exists": "To zaproszenie już nie istnieje",
  "That channel no longer exists": "Ten kanał już nie istnieje",
  "Channel names use up to 26 letters, numbers, dashes or underscores":
    "Nazwy kanałów mogą mieć do 26 liter, cyfr, myślników lub podkreśleń",
  "That channel name is not available": "Ta nazwa kanału jest niedostępna",
  "The last channel cannot be deleted": "Nie można usunąć ostatniego kanału",
  "Choose a valid role for this channel":
    "Wybierz prawidłową rolę dla tego kanału",
  "Choose between 1 and 120 minutes": "Wybierz od 1 do 120 minut",
  "Invite labels can have up to 40 characters":
    "Nazwy zaproszeń mogą mieć do 40 znaków",
  "Too many invites. Revoke some first":
    "Za dużo zaproszeń. Najpierw unieważnij kilka",
  "Could not copy the server files": "Nie udało się skopiować plików serwera",
  "Your role cannot change shared emojis":
    "Twoja rola nie pozwala zmieniać wspólnych emoji",
  "Shared emojis are unavailable": "Wspólne emoji są niedostępne",
  "That emoji name is not valid": "Ta nazwa emoji jest nieprawidłowa",
  "That picture cannot be shared": "Tego obrazu nie można udostępnić",
  "That emoji name is already used": "Ta nazwa emoji jest już zajęta",
  "This server has the maximum number of emojis":
    "Ten serwer ma już maksymalną liczbę emoji",
  "That emoji no longer exists": "To emoji już nie istnieje",
  "You can only change emojis you added":
    "Możesz zmieniać tylko dodane przez siebie emoji",
  "Your role can't create events": "Twoja rola nie pozwala tworzyć wydarzeń",
  "This server has the maximum number of events":
    "Ten serwer ma już maksymalną liczbę wydarzeń",
  "You can plan up to 10 events at a time":
    "Możesz zaplanować do 10 wydarzeń naraz",
  "Choose a date and time": "Wybierz datę i godzinę",
  "That event no longer exists": "To wydarzenie już nie istnieje",
  "This event has too many answers": "To wydarzenie ma za dużo odpowiedzi",
  "Only the creator and moderators can change this event":
    "To wydarzenie mogą zmieniać tylko autor i moderatorzy",
  "Give the event a name of up to 80 characters":
    "Nadaj wydarzeniu nazwę do 80 znaków",
  "Descriptions can have up to 1000 characters":
    "Opis może mieć do 1000 znaków",
  "Events can last up to 7 days": "Wydarzenia mogą trwać do 7 dni",
  "An event has to end before it repeats":
    "Wydarzenie musi się skończyć, zanim się powtórzy",
  "That voice channel is not available": "Ten kanał głosowy jest niedostępny",
  "The time zone could not be read": "Nie udało się odczytać strefy czasowej",
  "Choose a time in the future": "Wybierz godzinę w przyszłości",
  "Choose a date within two years": "Wybierz datę w ciągu dwóch lat",
  "That was a lot at once. Try again in a moment":
    "To było za dużo naraz. Spróbuj za chwilę",
  "Encrypted servers cannot be handed over":
    "Szyfrowanych serwerów nie można przekazać",
  "Their Sugar disconnected before the server could move":
    "Sugar tej osoby rozłączył się, zanim serwer się przeniósł",
  "The server could not move in time, so it stays here":
    "Serwer nie zdążył się przenieść, więc zostaje tutaj",
  "The server is already moving": "Serwer już się przenosi",
  "This server cannot be handed over. Encrypted servers and server hosts stay where they are":
    "Tego serwera nie można przekazać. Szyfrowane serwery i te na osobnych maszynach zostają na miejscu",
  "You can choose up to three stand-ins": "Możesz wybrać do trzech zastępców",
  "Already chosen": "Już wybrano",
  "They need to be online with the newest Sugar":
    "Ta osoba musi być online z najnowszą wersją Sugar",
  "Their computer is hosting right now. Take hosting back first":
    "Komputer tej osoby teraz hostuje. Najpierw odzyskaj hostowanie",
  "They are not a stand-in": "Ta osoba nie jest zastępcą",
  "The owner no longer needs a stand-in":
    "Właściciel nie potrzebuje już zastępcy",
  "Your computer is hosting right now. Hand the server over first":
    "Twój komputer teraz hostuje. Najpierw przekaż serwer",
  "You are not a stand-in": "Nie jesteś zastępcą",
  "The other computer could not start the server":
    "Drugi komputer nie mógł uruchomić serwera",
  "That computer is already hosting": "Ten komputer już hostuje",
  "They are not online": "Ta osoba nie jest online",
  "The copy of the server is not complete yet. Try again in a moment":
    "Kopia serwera nie jest jeszcze kompletna. Spróbuj za chwilę",
  "The server is moving to another computer. Try again in a moment":
    "Serwer przenosi się na inny komputer. Spróbuj za chwilę",
  "Host could not save a message": "Host nie mógł zapisać wiadomości",
  "Room password needs 8 or more characters":
    "Hasło pokoju musi mieć co najmniej 8 znaków",
  "Invalid server name": "Nieprawidłowa nazwa serwera",
  "Choose another status before joining a party":
    "Wybierz inny status, zanim dołączysz do party",
  "A party with that name is already running": "Party o tej nazwie już trwa",
  "That party has ended": "To party się skończyło",
  "That game is already on the list": "Ta gra jest już na liście",
  "Nobody has voted yet": "Nikt jeszcze nie głosował",
  "That sound is too large": "Ten dźwięk jest za duży",
  "That sound could not be read": "Nie udało się odczytać tego dźwięku",
  "The highlight reel is full": "Lista najlepszych momentów jest pełna",
  "Write a question first": "Najpierw wpisz pytanie",
  "A poll needs 2 to 10 answers of up to 80 characters":
    "Ankieta wymaga od 2 do 10 odpowiedzi, każda do 80 znaków",
  "Two answers are the same": "Dwie odpowiedzi są takie same",
  "A poll can stay open for up to 30 days":
    "Ankieta może być otwarta do 30 dni",
  "Your role can't post in this channel":
    "Twoja rola nie pozwala pisać na tym kanale",
  "Close one of your running polls first":
    "Najpierw zamknij jedną ze swoich trwających ankiet",
  "This server has the maximum number of running polls":
    "Ten serwer ma już maksymalną liczbę trwających ankiet",
  "The poll could not be posted": "Nie udało się opublikować ankiety",
  "That poll is closed": "Ta ankieta jest zamknięta",
  "This poll has too many votes": "Ta ankieta ma za dużo głosów",
  "Only the author and moderators can close a poll":
    "Ankietę mogą zamknąć tylko autor i moderatorzy",
  "Password required": "Wymagane hasło",
  "Wrong password": "Błędne hasło",
  "History passphrase needs at least 10 characters":
    "Hasło historii musi mieć co najmniej 10 znaków",
  "Create a new server to enable encrypted history":
    "Utwórz nowy serwer, aby włączyć szyfrowaną historię",
  "History passphrase required": "Wymagane hasło historii",
  "Invalid passphrase": "Nieprawidłowe hasło",
  "Wrong history passphrase or damaged data":
    "Błędne hasło historii lub uszkodzone dane",
  "Use at most 8 search words": "Użyj najwyżej 8 słów wyszukiwania",
  "The search failed": "Wyszukiwanie nie powiodło się",
  "You cannot change that role": "Nie możesz zmienić tej roli",
  "This server has the maximum number of channels":
    "Ten serwer ma już maksymalną liczbę kanałów",
  "That message is too old to change":
    "Ta wiadomość jest za stara, aby ją zmienić",
  "Voice messages can be up to 5 minutes long":
    "Wiadomości głosowe mogą trwać do 5 minut",
  "That voice message is damaged": "Ta wiadomość głosowa jest uszkodzona",
  "Too many voice messages are being sent. Try again in a moment":
    "Wysyłanych jest za dużo wiadomości głosowych. Spróbuj za chwilę",
  "You sent a lot of voice messages. Wait a few minutes":
    "Wysłano dużo wiadomości głosowych. Poczekaj kilka minut",
  "The host could not save the voice message":
    "Host nie mógł zapisać wiadomości głosowej",
  "The voice message could not be posted":
    "Nie udało się opublikować wiadomości głosowej",
  "Sending the voice message took too long":
    "Wysyłanie wiadomości głosowej trwało zbyt długo",
  "Hide Sugar": "Ukryj Sugar",
  "Hide other apps": "Ukryj inne aplikacje",
  "Undo": "Cofnij",
  "Redo": "Ponów",
  "Cut": "Wytnij",
  "Paste": "Wklej",
  "Select all": "Zaznacz wszystko",
  "Window": "Okno",
  "Open System Settings": "Otwórz Ustawienia systemowe",
  "Restart Sugar": "Uruchom Sugar ponownie",
  "Only the app of the selected window": "Tylko aplikacja wybranego okna",
  "macOS has to allow this first. Turn on SugarChat under Screen & System Audio Recording, then restart Sugar.": "macOS musi najpierw na to pozwolić. Włącz SugarChat w sekcji Nagrywanie ekranu i dźwięku systemowego, a potem uruchom Sugar ponownie.",
  "Could not share with audio. Allow SugarChat in System Settings, under Privacy & Security and Screen & System Audio Recording, or choose video only.": "Nie udało się udostępnić z dźwiękiem. Zezwól aplikacji SugarChat w Ustawieniach systemowych, w sekcji Prywatność i ochrona, Nagrywanie ekranu i dźwięku systemowego, albo wybierz sam obraz.",
  "macOS did not save this. Allow SugarChat in System Settings, under General and Login Items, then try again.": "macOS tego nie zapisał. Zezwól aplikacji SugarChat w Ustawieniach systemowych, w sekcji Ogólne, Rzeczy otwierane podczas logowania, i spróbuj ponownie.",
  "Letter keys work inside Sugar. Global keys work in other apps while in voice. On a Mac keyboard, hold fn for F6 to F10.": "Klawisze liter działają w Sugar. Klawisze globalne działają też w innych aplikacjach podczas rozmowy. Na klawiaturze Maca przytrzymaj fn, aby użyć F6–F10.",
  "{0} and {1}": "{0} i {1}",
};
if (typeof module !== "undefined") module.exports = polish;
