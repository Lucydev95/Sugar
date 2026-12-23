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
  "Chat, talk and share your screen with friends.$\r$\n$\r$\nSetup installs Sugar for your Windows account. Close Sugar before continuing. Your saved rooms and settings will stay in place." \
  "Csevegj, beszélgess, és oszd meg a képernyődet a barátaiddal.$\r$\n$\r$\nA telepítő a te Windows-fiókodhoz telepíti a Sugart. A folytatás előtt zárd be a Sugart. A mentett szobáid és beállításaid a helyükön maradnak." \
  "Czatuj, rozmawiaj i udostępniaj ekran znajomym.$\r$\n$\r$\nInstalator zainstaluje Sugar dla Twojego konta Windows. Zanim przejdziesz dalej, zamknij Sugar. Zapisane pokoje i ustawienia zostaną na miejscu."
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
