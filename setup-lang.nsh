; The texts of setup in every language. Windows' own language decides, and
; English is used for all others. setup.nsi reads this file as UTF-8.
!macro Say name english hungarian polish
  LangString ${name} ${LANG_ENGLISH} "${english}"
  LangString ${name} ${LANG_HUNGARIAN} "${hungarian}"
  LangString ${name} ${LANG_POLISH} "${polish}"
!macroend

!insertmacro Say welcomeTitle \
  "Welcome to -Sugar-" \
  "Üdvözöl a -Sugar-" \
  "Witaj w -Sugar-"
!insertmacro Say welcomeText \
  "Chat, talk and share your screen with friends.$\r$\n$\r$\nSetup installs Sugar for your Windows account. Close Sugar before continuing. If you used Sugar here before, your saved rooms, chats and settings are kept." \
  "Csevegj, beszélgess, és oszd meg a képernyődet a barátaiddal.$\r$\n$\r$\nA telepítő a te Windows-fiókodhoz telepíti a Sugart. A folytatás előtt zárd be a Sugart. Ha korábban már használtad itt a Sugart, a mentett szobáid, csevegéseid és beállításaid megmaradnak." \
  "Czatuj, rozmawiaj i udostępniaj ekran znajomym.$\r$\n$\r$\nInstalator zainstaluje Sugar dla Twojego konta Windows. Zanim przejdziesz dalej, zamknij Sugar. Jeśli Sugar był tu już używany, zapisane pokoje, czaty i ustawienia zostaną zachowane."
!insertmacro Say componentsText \
  "Sugar includes a Start menu entry and support for invitation links. Choose whether to keep a shortcut on your desktop." \
  "A Sugar bekerül a Start menübe, és megnyitja a meghívólinkeket. Válaszd ki, hogy legyen-e parancsikonja az asztalon." \
  "Sugar dodaje pozycję w menu Start i obsługę linków zaproszeń. Wybierz, czy na pulpicie ma być skrót."
!insertmacro Say finishTitle \
  "Sugar is ready" \
  "A Sugar készen áll" \
  "Sugar jest gotowy"
!insertmacro Say finishRun \
  "Launch -Sugar-" \
  "A -Sugar- indítása" \
  "Uruchom -Sugar-"
!insertmacro Say coreName \
  "Sugar desktop app" \
  "Sugar asztali alkalmazás" \
  "Aplikacja Sugar"
!insertmacro Say coreText \
  "Install voice, screen sharing, chat and local hosting for your Windows account." \
  "Beszéd, képernyőmegosztás, csevegés és helyi hosztolás telepítése a Windows-fiókodhoz." \
  "Zainstaluj rozmowy, udostępnianie ekranu, czat i lokalne hostowanie dla swojego konta Windows."
!insertmacro Say desktopName \
  "Desktop shortcut" \
  "Asztali parancsikon" \
  "Skrót na pulpicie"
!insertmacro Say desktopText \
  "Place a Sugar shortcut on your desktop. Clear this option to remove an existing shortcut." \
  "Sugar-parancsikon az asztalon. Ha kikapcsolod, a meglévő parancsikon törlődik." \
  "Umieść skrót Sugar na pulpicie. Odznacz tę opcję, aby usunąć istniejący skrót."
!insertmacro Say testing \
  "Testing the new version" \
  "Az új verzió kipróbálása" \
  "Testowanie nowej wersji"
!insertmacro Say replacing \
  "Replacing the files" \
  "A fájlok cseréje" \
  "Zastępowanie plików"
!insertmacro Say testFailed \
  "Sugar ${VERSION} did not start in a test on this computer. Your installed version was kept." \
  "A Sugar ${VERSION} próbaindítása ezen a számítógépen nem sikerült. A telepített verziód megmaradt." \
  "Sugar ${VERSION} nie uruchomił się w teście na tym komputerze. Zachowano zainstalowaną wersję."
!insertmacro Say notReplaced \
  "The files could not be replaced. Your installed version was kept. Quit Sugar and try again." \
  "A fájlokat nem sikerült lecserélni. A telepített verziód megmaradt. Lépj ki a Sugarból, és próbáld újra." \
  "Nie udało się zastąpić plików. Zachowano zainstalowaną wersję. Zakończ Sugar i spróbuj ponownie."
!insertmacro Say alreadyRunning \
  "Sugar setup is already running." \
  "A Sugar telepítője már fut." \
  "Instalator Sugar jest już uruchomiony."
!insertmacro Say stillOpen \
  "Sugar is still open. Quit it from its tray icon, then choose Retry." \
  "A Sugar még nyitva van. Lépj ki belőle a tálcaikonjánál, aztán válaszd az Ismét gombot." \
  "Sugar jest nadal otwarty. Zakończ go z poziomu ikony w zasobniku, a potem wybierz Ponów próbę."
; The questions of the uninstaller. "Yes" keeps everything, then "No" does.
!insertmacro Say keepData \
  "Do you want to keep your chats, servers and settings on this computer?$\r$\n$\r$\nYes: they come back when you install Sugar again.$\r$\nNo: they are deleted together with Sugar." \
  "Megtartod a csevegéseidet, szervereidet és beállításaidat ezen a számítógépen?$\r$\n$\r$\nIgen: visszajönnek, ha újra telepíted a Sugart.$\r$\nNem: a Sugarral együtt törlődnek." \
  "Czy chcesz zachować czaty, serwery i ustawienia na tym komputerze?$\r$\n$\r$\nTak: wrócą, gdy zainstalujesz Sugar ponownie.$\r$\nNie: zostaną usunięte razem z Sugar."
!insertmacro Say eraseData \
  "Delete everything for good?$\r$\n$\r$\nThis deletes your chats, private messages, settings and every server you host on this computer, for all of its members. It cannot be undone. Files, clips and backups you saved elsewhere stay." \
  "Végleg törölsz mindent?$\r$\n$\r$\nEz törli a csevegéseidet, a privát üzeneteidet, a beállításaidat és minden szervert, amelyet ezen a számítógépen hosztolsz, az összes tagja számára. Nem lehet visszavonni. A máshová mentett fájlok, klipek és biztonsági mentések megmaradnak." \
  "Usunąć wszystko na zawsze?$\r$\n$\r$\nSpowoduje to usunięcie Twoich czatów, prywatnych wiadomości, ustawień i każdego serwera, który hostujesz na tym komputerze, dla wszystkich jego członków. Nie można tego cofnąć. Pliki, klipy i kopie zapasowe zapisane gdzie indziej zostaną."
!insertmacro Say erasing \
  "Deleting your chats, servers and settings" \
  "A csevegéseid, szervereid és beállításaid törlése" \
  "Usuwanie czatów, serwerów i ustawień"
!insertmacro Say notErased \
  "Some of your data could not be deleted. You can delete this folder yourself:$\r$\n${DATA}" \
  "Néhány adatodat nem sikerült törölni. Ezt a mappát te is törölheted:$\r$\n${DATA}" \
  "Nie udało się usunąć części danych. Możesz samodzielnie usunąć ten folder:$\r$\n${DATA}"
