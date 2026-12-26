# Organizér svatby

Statická webová aplikace pro organizaci svatby: checklist, kategorie, rozpočet a kontakty u jednotlivých položek. Běží na GitHub Pages na adrese https://svozilmat-creator.github.io/svatba/ a nepotřebuje žádný vlastní server ani instalaci.

## Co umí

- Přehled rozpočtu nahoře: celkový rozpočet, naplánováno, už zaplaceno, zbývá z rozpočtu, zbývá doplatit a progress bar. Přečerpání se zvýrazní červeně. Zbývá = celkový rozpočet − naplánované položky; u položky se počítá skutečná cena, a když není vyplněná, odhad.
- Volitelné datum svatby s odpočtem dní.
- 15 přednastavených kategorií (Místo, Catering, DJ / hudba, Fotograf, Kameraman, Květiny, Šaty a oblek, Prsteny, Dort, Výzdoba, Doprava, Ubytování, Pozvánky, Obřad, Ostatní) s prázdným checklistem klasických položek. Vlastní kategorie jdou přidat, přejmenovat i smazat; položky ze smazané kategorie se přesunou jinam, neztratí se.
- Položky s odhadem, skutečnou cenou, zaplacenou částkou, stavem (k řešení / domluveno / zaplaceno / hotovo), termínem, poznámkou a kontaktem (jméno/firma, telefon, e-mail, web – vše klikací).
- Odškrtávání checklistu, součty po kategoriích, hledání a filtry podle stavu i hotovo/nehotovo.
- Sdílená data se Soňou přes vlastní úložiště JSONBin.io (viz níže), export/import JSON jako záloha.

## Sdílená data se Soňou přes JSONBin

Aby Matěj i Soňa viděli stejná data, aplikace umí ukládat celý stav do soukromého úložiště (binu) na [JSONBin.io](https://jsonbin.io). V kódu ani v tomto repozitáři žádný klíč není; klíč si každý zadá sám a uloží se jen do prohlížeče jeho zařízení.

Nastavení (jednou, asi dvě minuty):

1. Zaregistrujte se zdarma na jsonbin.io.
2. V JSONBin otevřete **API Keys** a zkopírujte svůj **Master Key**.
3. V aplikaci v sekci **Sdílená data se Soňou** klíč vložte a klikněte na **Vytvořit sdílené úložiště**. Aktuální data z vašeho zařízení se nahrají do nového soukromého binu.
4. Klikněte na **Zkopírovat sdílený odkaz** a pošlete ho Soně. Když ho otevře, aplikace se připojí ke stejným datům a přístup si uloží do jejího prohlížeče; klíč se z adresního řádku hned odstraní.

Jak synchronizace funguje:

- Každá změna se uloží do prohlížeče a vzápětí (s krátkým zpožděním) do JSONBin. Stav je vidět vpravo nahoře v sekci sdílení: ukládám / uloženo / chyba.
- Při otevření aplikace se vždy načtou čerstvá data z úložiště. Ručně to jde tlačítkem **Načíst čerstvá data**.
- Když budete upravovat oba najednou, platí poslední uložená verze. Před větší úpravou si proto načtěte čerstvá data.
- **Odpojit** synchronizaci na daném zařízení vypne; data v zařízení i v úložišti zůstanou.
- Bez připojení aplikace dál funguje lokálně jako dřív.

Bezpečnost a limity:

- **Sdílený odkaz je jako klíč.** Obsahuje přístup k úložišti, kdo ho má, může data číst i měnit. Posílejte ho jen Soně, ne veřejně ani do skupinových chatů. Totéž platí pro Master Key samotný.
- Data v JSONBin jsou u třetí strany; přístup k nim řídí váš klíč. Když odkaz nebo klíč unikne, změňte si v JSONBin Master Key a vytvořte nové úložiště.
- Bezplatný tarif JSONBin má limity na počet požadavků a velikost dat; pro svatební checklist je to zpravidla dost, ale při častém ukládání může služba požadavky dočasně odmítat. Aplikace to ukáže jako chybu uložení a data mezitím drží v zařízení.
- Export JSON si občas stáhněte jako zálohu nezávislou na JSONBin.

## Kde jsou data bez sdílení

Bez připojení JSONBin se data ukládají **jen do prohlížeče (localStorage) zařízení**. V tomto veřejném repozitáři žádná svatební data nejsou – repozitář obsahuje jen kód aplikace.

- Na jiném mobilu či počítači uvidíte prázdný organizér, dokud se nepřipojíte ke sdílenému úložišti, nebo si data nepřeneste exportem a importem.
- Přenos ručně: **Exportovat data**, soubor `organizator-svatby-zaloha.json` si pošlete a na druhém zařízení ho nahrajte přes **Importovat data** (přepsat, nebo sloučit).
- Smazání dat prohlížeče (vymazání historie/cookies pro tento web) smaže lokální data i uložený přístup k úložišti – proto záloha exportem a sdílený odkaz po ruce.
- **Resetovat** vrátí organizér do výchozího stavu s prázdným checklistem, po dvojím potvrzení. Když jste připojeni ke sdílenému úložišti, prázdný checklist se uloží i tam.

## Soubory

- `index.html` – stránka
- `style.css` – vzhled
- `app.js` – logika, ukládání do localStorage a synchronizace s JSONBin
- `.nojekyll` – aby GitHub Pages servíroval soubory tak, jak jsou

Žádné externí závislosti ani CDN. Bez připojení ke sdílenému úložišti aplikace funguje i offline po prvním načtení, dokud prohlížeč drží soubory v cache.
