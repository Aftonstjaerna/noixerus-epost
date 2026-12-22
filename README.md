# Noixerus E-post 0.11.0

Ett e-postprogram för **Windows 11**, **macOS (Apple Silicon)** och **Android**. Det gör bara e-post: inga kalendrar och inga chattar.

- IMAP, POP3 och SMTP, med färdiga inställningar för Gmail, Outlook/Hotmail, Microsoft 365, Yahoo, iCloud, AOL, GMX, WEB.DE, Zoho, Yandex, Mail.ru, Fastmail, Proton (via Bridge), mailbox.org, Posteo, one.com, Loopia och Binero. För andra leverantörer hittar programmet serverinställningarna automatiskt.
- Flera konton i en enad inkorg, eller varje konto för sig. Du väljer själv vilka smarta mappar som visas (Alla inkorgar, Olästa, Flaggade, Alla utkast, Alla skickade, Alla brev) och vilka mappar och Gmail-etiketter som syns.
- 77 teman, varav 12 gjorda för mobilen: Samsung One UI (ljus/mörk), Material You (blå, grön, rosa, lila mörk), iOS Mail (ljus/mörk), OLED Svart, Glas Aurora, Glas Natt och Pastell.
- På mobilen: svep åt sidan i ett öppet brev för att läsa nästa/föregående, svep på brev i listan för att markera läst/oläst (höger) eller stjärnmärka (vänster) – valbart under Meddelandelistan – och håll fingret på ett brev för att markera flera. Android-appen kör i fullskärm utan statusrad (kan stängas av under Layout & fönster).
- Klassiska teman: Apple Mail (Sonoma, Yosemite, Tiger, Jaguar), Outlook (97, Express 5/6, 2003, 2007, 2010, 2016, nya Outlook), Hotmail (1998, 2003, Live 2008), Eudora (3, 5, 7), Pegasus Mail (2.5, 3.1, 4.4, 4.8), Thunderbird (2, 3, 78, 115), Claws Mail (3, 4), Netscape Messenger 4.7 och klassiska Windows-teman. Dessutom finns ett 25-tal moderna färgteman.
- Med **Överraska mig** får programmet ett slumpat tema vid varje start. Du kan välja att slumpa bland alla teman, bara dina favoriter, bara klassiska eller bara moderna.
- Sex layouter: tre kolumner, klassisk, bred, bara lista, fönster i fönster (som Eudora/Pegasus) och webbmejl (som Hotmail). Du kan ändra typsnitt och storlek separat för menyer, lista, läsning och skrivning. Panelbredder, kolumner, täthet, zoom, verktygsfält, menyrad och statusrad går också att ställa in.
- Blixtsnabb sökning i alla brev: programmet laddar ner rubriker och text för varje brev i alla mappar i bakgrunden och bygger ett sökindex (i en egen tråd, så att gränssnittet aldrig hackar). Träffarna visas medan du skriver, sökorden markeras och ett utdrag runt träffen visas. Tills allt är nedladdat söker programmet automatiskt även på servern.
- Mjuka animationer och rundade hörn i alla teman – även de klassiska behåller sin stil men får modern finish (kan stängas av under Teman). Dra nedåt i listan på mobilen för att hämta post.
- Kontosynk mellan enheter utan molntjänst, via QR-kod eller en skriven kod.

## Installera

### Windows 11
Kör `Noixerus-E-post-0.1-Windows-installation.exe`. Programmet installeras för din användare och behöver inga administratörsrättigheter. Det skapar genvägar på skrivbordet och i Start-menyn.
Programmet är inte kodsignerat. Om Windows visar *”Windows skyddade datorn”* klickar du **Mer information → Kör ändå**.

### Mac (M1–M4)
Packa upp `Noixerus-E-post-0.1-Mac-AppleSilicon.zip` och dra **Noixerus E-post** till Program.
Programmet är inte notariserat hos Apple. Första gången du öppnar det säger macOS att det inte kan kontrolleras. Gör så här:
1. Försök öppna programmet en gång och klicka **Klar**.
2. Öppna **Systeminställningar → Integritet och säkerhet**, scrolla ner och klicka **Öppna ändå**.

Det går också att köra `xattr -dr com.apple.quarantine "/Applications/Noixerus E-post.app"` i Terminal.

### Android
APK-filen byggs automatiskt av GitHub Actions vid varje ändring i repot och läggs upp under **Releases → senaste** (samma upplägg som Filter). Ladda ner `Noixerus-E-post-Android.apk` på telefonen, öppna den och tillåt installation från okända källor. APK:n är signerad med en egen nyckel som följer med projektet, så nya versioner installeras ovanpå den gamla och konton och inställningar finns kvar.

## Lägga till konton

| Tjänst | Inloggning |
|---|---|
| Gmail | **Applösenord**: Google-konto → Säkerhet → Tvåstegsverifiering → Applösenord. Det går också att logga in med Google (OAuth, se nedan). |
| Outlook.com / Hotmail / Live | Microsoft tillåter bara OAuth. Du behöver ett eget klient-ID, se nedan. |
| iCloud, Yahoo, AOL, Fastmail, Yandex, Mail.ru | Applösenord från tjänstens säkerhetsinställningar. |
| Övriga | Vanligt lösenord. |

### OAuth-klient-ID (för knapparna ”Logga in med Microsoft/Google”)
Klient-ID:t är gratis. Lägg in det under **Inställningar → Avancerat**.

**Microsoft:** Gå till portal.azure.com → *App registrations* → *New registration*.
1. Välj kontotypen ”Accounts in any organizational directory and personal Microsoft accounts”.
2. Lägg till plattformen **Mobile and desktop applications** med omdirigerings-URI:erna `http://localhost` och `http://127.0.0.1`.
3. Under *API permissions* lägger du till `IMAP.AccessAsUser.All`, `POP.AccessAsUser.All`, `SMTP.Send` och `offline_access` (Office 365 Exchange Online / Microsoft Graph).
4. Kopiera *Application (client) ID*.

**Google:** Gå till console.cloud.google.com.
1. Skapa ett projekt och aktivera Gmail API.
2. Under *OAuth-samtyckesskärm* lägger du till din egen adress som testanvändare.
3. Under *Inloggningsuppgifter* skapar du ett *OAuth-klient-ID* av typen **Datorapp**.
4. Kopiera klient-ID och klienthemlighet.

## Synka konton mellan enheter
1. På enheten som har kontona: **Verktyg → Synka konton mellan enheter → Visa kod på den här enheten**.
2. På den andra enheten: **Anslut till en annan enhet**. Skanna QR-koden eller skriv in koden, och välj *åt båda hållen*, *hämta* eller *skicka*.
3. Stäng servern. Ingenting synkas förrän du gör om stegen.

Båda enheterna måste vara på samma nätverk. Allt som skickas krypteras med AES-256-GCM, med en nyckel som tas fram ur den hemliga delen av koden. Servern stänger sig själv efter 15 minuter eller efter fem felaktiga försök. Om du vill kan även inställningar och teman synkas, men den mottagande enheten måste tillåta det.

## Sökning
Skriv i sökfältet. Du kan kombinera fritt:

`från:anna` · `till:pelle` · `ämne:"möte imorgon"` · `har:bilaga` · `bilaga:pdf` · `är:oläst` / `är:läst` / `är:flaggad` · `efter:2026-01-01` · `före:2026-06-30` · `datum:idag` / `igår` / `vecka` / `månad` · `i:skickat` · `konto:jobbet` · `etikett:kvitton` · `större:5M` · `mindre:100k` · `-ord` (uteslut)

Klicka **Sök i alla mappar** för att söka i hela brevlådan och **Sök på servern** för att även söka i äldre brev som inte har hämtats.

## Kortkommandon
Ctrl+N nytt brev · Ctrl+R svara · Ctrl+Shift+R svara alla · Ctrl+L vidarebefordra · Ctrl+F sök · Delete ta bort · A arkivera · J skräppost · S/Insert flagga · Ctrl+Q/Ctrl+U läst/oläst · F5 hämta post · Ctrl+P skriv ut · Ctrl+, inställningar · Ctrl+Enter skicka. På Mac används ⌘ i stället för Ctrl.

## Säkerhet
- Lösenorden krypteras med operativsystemets säkra lagring: Windows DPAPI, macOS Nyckelring och Android Keystore.
- HTML-brev visas i en sandlåda där inga skript kan köras. Bilder från internet blockeras tills du väljer att visa dem.

## Bygga själv
Kräver Node.js 22.

```
npm install
npm test              # testar IMAP, POP3, SMTP, MIME, sökning och synk mot testservrar
npm start             # startar programmet
npm run dist:win      # Windows-installation (på Windows)
npm run dist:mac      # Mac-dmg/zip (på Mac)
npm run android       # APK (kräver Android SDK och Java 17)
```

Det enklaste sättet att få alla tre plattformarna är att lägga projektet i ett GitHub-repo. Arbetsflödet `.github/workflows/bygg.yml` bygger då Windows-installation, Mac-dmg och Android-APK vid varje push.

### Projektets delar
- `src/core/`: postmotorn i ren JavaScript (IMAP, POP3, SMTP, MIME, sökning, lagring, synk, OAuth). Samma kod används på alla plattformar.
- `src/ui/`: gränssnittet (Preact), teman (`themes.js`), ramarna för de klassiska utseendena (`chrome.css`) och inställningarna.
- `src/platform/`: kopplingarna till Electron (Windows/Mac) och Android.
- `electron/`: Windows/Mac-programmet (nätverk, säker lagring, fönster, filer).
- `android/`: Android-projektet (Capacitor) med en egen Java-plugin för nätverk, Keystore, filer och aviseringar.

## Begränsningar i 0.1
- Ny post hämtas med jämna mellanrum (1–60 minuter, ställs in per konto) i stället för direkt push (IMAP IDLE).
- På Android kollas posten bara när appen är öppen.
- OAuth-inloggning kräver ett eget klient-ID (se ovan). Applösenord fungerar utan det.
- Windows- och Mac-versionerna är inte kodsignerade.

## Versioner
- **0.3** (2026-12-05): nytt sökindex för alla brev (även de som bara fanns på servern), sökning medan du skriver med markerade träffar, automatisk serversökning, animationer och modern finish även på klassiska teman, dra-för-att-uppdatera, snabbare listor.
- **0.4** (2026-12-05): riktig typsnittsväljare med förhandsvisning (22 inbyggda typsnitt + systemets), storleksreglage, större standardtext i alla teman, luftigare inställningar på mobilen, 16 nya toppmoderna teman och 10 smakfulla neonteman med diskret glöd.
- **0.5** (2026-12-05): blixtsnabb öppning av brev – egen snabb serveranslutning som aldrig väntar på synk/indexering, förhämtning av brevet man pekar på och grannbreven, brev hålls tolkade i minnet, inget omladdning när brevet markeras som läst.
- **0.6** (2026-12-05): ny enkel skrivvy på mobilen (ikoner för bifoga/skicka, Kopia/Dold bakom en pil, formateringsrad bara när man skriver), inget hamnar längre bakom kamerahålet, statusraden kan döljas automatiskt när man skrollar (standard), alltid döljas eller alltid synas, valbart att använda ytan bakom kameran.
- **0.7** (2026-12-05): Windows – rätt ikon i aktivitetsfältet och dockor (varje fönster bär sin ikon, sitt namn och startkommando), även för den portabla versionen.
- **0.11.0** (2026-12-22): Stor omgörning.
  - Nytt utseende på alla plattformar: samlad topprad med sök, lista och brev som egna ytor, datumrubriker, snabbfilter (Olästa, Flaggade, Bilagor), snabbknappar på raderna och Ångra när brev tas bort eller flyttas.
  - Mobil: rad med flikar längst ner, svarsknappar inom räckhåll, menyer som ark nerifrån, och listan behåller sin plats när man läst ett brev.
  - Nya brev kommer in direkt (IMAP IDLE) i stället för bara vid nästa kontroll.
  - Rättat: brev som blev "(okänd) / (inget ämne)" efter läsning. Redan förstörda brev lagas automatiskt.
  - Rättat: listan kunde stanna vid gamla brev tills programmet startades om.
  - Rättat: POP3-brev och lokala utkast syntes inte i listan. Bakåtknappen fungerar när man skriver brev på Android.
  - Snabbare: öppnade brev går före bakgrundshämtning, synken läser inte längre hela brevlådan, och fönstret visas innan databasen är uppgraderad.
- **0.10.7** (2026-12-18): Brev öppnas snabbare. Innehållet får rätt höjd direkt i stället för att vänta på att alla bilder laddats.
- **0.10.6** (2026-12-16): Linux-version som AppImage (testad för CachyOS). Den uppdaterar sig själv. Synken loggar nu vad den hittar, försöker igen efter fel (1, 2, 3 och 5 minuter) och en vakthund synkar konton som inte synkats på länge (t.ex. efter sömn).
- **0.10.51** (2026-12-08): Cmd-Q avslutar nu programmet på Mac. Genvägen "Markera som läst" använder inte längre Cmd-Q på Mac.
- **0.10.5** (2026-12-08): 120 nya högtidsteman i fem varianter vardera (jul, påsk, Halloween, Valborg, Alla hjärtans dag, skolstart, sommarlov m.fl.), tillagda i en egen grupp "Högtider och säsonger".
- **0.10.4** (2026-12-08): Automatisk uppdatering. Vid start kontrolleras om en nyare version finns. Windows och Android kan uppdatera med ett klick. På Mac öppnas nedladdningen.
- **0.10.3** (2026-12-07): På Mac används macOS egna trafikljus (stäng, minimera, zooma) i stället för temats egna knappar.
- **0.10.2** (2026-12-06): 500 nya teman (väder, vatten, gamla och nya OS, Amiga, Commodore, Mario, Nintendo, Zelda, Sega, demoscenen, Benefactor, retro, kodeditorer och svenska årstider), i varianterna Ljus, Mörk, Neon, Pastell och Kontrast.
- **0.10.1** (2026-12-06): Microsoft-konton (msn.com, Outlook.com) loggar in med ett inbyggt klient-ID, så inget behöver fyllas i under Avancerat. Listan laddas sidvis (senaste 300 brev per mapp, mer vid scroll) och går snabbare med många brev. Sökfältet i mobilappen har en x-knapp för att rensa sökningen.
- **0.10** (2026-12-06): Windows laddar om fönstret om det blir tomt efter att datorn sovit. Felsökningsloggen skrivs till felsokning.log i programmets datamapp. Android: databasen byggs om om uppgraderingen misslyckas, och QR-skanningen väntar på kamerabehörigheten. Läst och stjärnmärkt går snabbare.
- **0.9** (2026-12-06): Windows hämtar post när fönstret visas igen och Hämta post (F5) visar fel i stället för att vara tyst. Gmail-konton synkas snällare (automatisk koll högst var 15:e minut, färre flaggkontroller och brödtexter). Felsökningsloggen är oförändrad.
- **0.8** (2026-12-05): jämn skrollning även med hundratusentals brev (listan ritas bara om i block, rader återanvänds), mappfältet på datorn kan visas helt, som ikonlist eller döljas (Ctrl+Shift+B), valbart dolt i Alla inkorgar.
- **0.2** (2026-12-03): mobiltema i Samsungs stil och 11 andra mobilteman, svep mellan brev och i listan, flerval med långt tryck, fullskärm på Android.
- **0.1** (2026-12-03): första versionen.
