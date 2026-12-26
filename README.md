# Organizér svatby

Přehledná webová aplikace pro organizaci svatby: checklist, rozpočet, graf výdajů a seznam hostů. Běží na GitHub Pages na adrese https://svozilmat-creator.github.io/Svatba/ a nepotřebuje žádný vlastní server ani instalaci. Matěj i Soňa vidí stejná data, nic se nikam nezadává.

## Co umí

- **Rozpočet přehledně nahoře:** lidskou větou, kolik je rozpočet, kolik už je rozděleno, kolik zbývá volných, kolik je zaplaceno a kolik zbývá doplatit.
- **Interaktivní graf výdajů:** donut graf a sloupce podle kategorií s částkami a procenty. Klepnutí na kategorii ji zvýrazní a přesune do checklistu, tmavší část sloupce ukazuje už zaplacenou část. Když nejsou vyplněné žádné ceny, graf ukáže návod, jak začít.
- **Jednoduchý checklist:** 15 přednastavených kategorií (Místo, Catering, DJ / hudba, Fotograf, Kameraman, Květiny, Šaty a oblek, Prsteny, Dort, Výzdoba, Doprava, Ubytování, Pozvánky, Obřad, Ostatní) s klasickými položkami. Vlastní kategorie jdou přidat, přejmenovat i smazat; položky ze smazané kategorie se přesunou jinam, nic se neztratí.
- **Jednoduchá položka:** název, kategorie, stav (k řešení / domluveno / zaplaceno / hotovo), jedna cena, kolik z ní už je zaplaceno, nepovinný termín a **jedna poznámka** na kontakt, telefon, web i tipy. Žádná další pole.
- **Varianty a tipy:** ke každé položce (hlavně místo, catering, DJ, fotograf) jde napsat libovolný počet variant – název místa nebo firmy, cena a krátká poznámka či odkaz. Varianty se přidávají, upravují a mažou v rozbalovací části „Varianty“ přímo u položky. Dokud žádná není vybraná, varianty se do rozpočtu **nepočítají**; v checklistu je vidět jejich počet a rozmezí cen a do rozpočtu se počítá jen případná ručně zadaná orientační cena. Jednu variantu označíte **„Tuhle bereme“** a její cena se hned propíše do položky, souhrnu, grafu i rozpočtu. Výběr jde kdykoliv změnit nebo zrušit, ostatní varianty zůstanou pro srovnání.
- **Seznam hostů:** samostatná přehledná sekce s velkým počtem hostů a počtem potvrzených. Hosty jde přidávat po jednom i víc najednou (jména oddělená čárkou), označit potvrzenou účast a mazat.
- **Cena za osobu:** u položky jde zapnout přepínač „Cena za osobu“ (typicky catering). Zadá se cena za jednoho hosta a celková cena se sama počítá podle počtu hostů. Funguje i s variantami: ceny variant jsou pak za osobu a aplikace to u nich jasně píše, vybraná varianta se násobí počtem hostů. Počítá se z potvrzených hostů, pokud už někdo potvrdil; dokud nepotvrdil nikdo, počítá se ze všech pozvaných. V aplikaci je to vždy napsané, ať je jasné, z čeho cena vychází. Změna seznamu hostů okamžitě přepočítá položky, souhrn i graf.
- Odškrtávání, součty po kategoriích, hledání a filtry podle stavu i hotovo/nehotovo.
- Volitelné datum svatby s odpočtem dní.
- Záloha exportem a importem JSON, reset do výchozího stavu po dvojím potvrzení.

## Sdílená data

Data se ukládají do společného úložiště JSONBin.io a aplikace je při otevření sama načte; každá změna se tam automaticky uloží. Stav je vidět nahoře pod nadpisem a čerstvá data jdou kdykoliv načíst ručně. Když Matěj a Soňa upravují oba najednou, platí poslední uložená verze.

- **Odkaz na aplikaci je jako klíč.** Kdo ho má, může data číst i měnit. Posílejte ho jen mezi sebou, ne veřejně ani do skupinových chatů.
- Data v JSONBin jsou u třetí strany. Bezplatný tarif má limity na počet požadavků a velikost dat; pro svatební checklist je to zpravidla dost, ale při častém ukládání může služba požadavky dočasně odmítat. Aplikace to ukáže a data mezitím drží v zařízení.
- Zálohu si občas stáhněte v sekci **Další možnosti**, nezávisle na JSONBin.

## Kompatibilita dat

Datový formát zůstává zpětně kompatibilní se starší verzí aplikace. Jedna cena z formuláře se ukládá do obou původních cenových polí, takže starší verze počítá stejně; u ceny za osobu se do původních polí ukládá spočítaná celková částka. Seznam hostů i varianty položek (`options`, `chosenOptionId`) jsou nová pole, starší data bez nich fungují s prázdnými seznamy. Celková cena vybrané varianty se ukládá do původních polí, takže ji starší verze vidí stejně; export a import varianty přenášejí. Kontaktní údaje ze starších dat se při načtení přesunou do poznámky položky, nic se neztrácí.

## Soubory

- `index.html` – stránka
- `style.css` – vzhled
- `app.js` – logika, graf, ukládání a synchronizace
- `.nojekyll` – aby GitHub Pages servíroval soubory tak, jak jsou

Žádné externí závislosti ani CDN, graf je vlastní SVG.
