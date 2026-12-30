# AI Marketing Office • LilKangooMedia

## Uruchomienie po zatwierdzeniu zmian

1. Zweryfikuj projekt LilKangooMedia oraz konto administratora w admin_users. Zastosuj raz migrację supabase/migrations/20261230_marketing.sql. Tworzy tabelę z RLS oraz osobny prywatny bucket. Nie uruchamiaj na bazach innych marek. Panel i webhook korzystają z tej samej kolejki. Przy wycofaniu wyłącz MO_WORKER, odłącz webhook i przywróć poprzedni deploy, pozostawiając dane.
2. Ustaw zmienne tylko dla Netlify Functions w odpowiednim środowisku. Nie wstawiaj kluczy do repozytorium ani lkm-config.js. Nie udostępniaj sekretów produkcyjnych niezaufanym podglądom. Wymagane są SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY lub SUPABASE_ANON_KEY oraz SUPABASE_SERVICE_ROLE_KEY. Netlify musi budować z katalogu głównego z obecnym netlify.toml. Użyj Node 22 lub nowszego.
3. Po akceptacji wdrożenia otwórz /admin.html#marketing przez istniejące logowanie. Sprawdź najpierw własny szkic przy STOP. Dla każdej marki uzupełnij ofertę, języki, kanały, linki, ceny i limity. Dla LKM w zakładce Marka dodaj publiczne galerie i zapisz po sprawdzeniu. Adres logo to metadane. Do nakładania logo w Studio załaduj PNG do biblioteki.
4. Dodaj tylko potrzebne integracje. Domyślna blokada serwera wymaga MO_PUBLISH=on do wysyłki, niezależnie od zatwierdzeń. Przy wyłączonej publikacji można uruchomić generowanie i pozostawić wszystkie wyniki w panelu. Po zmianie zmiennych wykonaj nowy deploy. Ekran Integracje pokazuje obecność ustawień, nie weryfikuje praw ani ważności tokenów. Przed włączeniem wysyłki zweryfikuj docelowe konta w panelach dostawców. Przy zmianie przypisanego konta najpierw wstrzymaj system i wycofaj zatwierdzenia.
5. Ustaw MO_WORKER=on. Sprawdź harmonogram marketing-clock w Netlify na opublikowanym wdrożeniu. Włącz Wznów w biurze, następnie wykonaj jeden wewnętrzny Brief. Włączenie automatycznego uzupełniania kalendarza jest osobne dla każdej marki. Zwróć uwagę na liczbę kanałów, każdy tworzy oddzielne zadanie. Plan rozpoczyna się jutro, częstotliwość liczona jest względem stałego początku kalendarza. Nieistniejące lub podwójne godziny zmiany czasu są pomijane z wpisem w historii.
6. Ręczny i Planowanie blokują wysyłkę. Dwa wyższe tryby wymagają akceptacji każdego postu lub tygodnia. Autonomiczny zachowuje te same granice. Zapis edycji cofa akceptację. Planowanie i ręczne generowanie po wznowieniu mogą kosztować. Przy zmianie trybu przejrzyj wcześniejszą kolejkę. STOP wstrzymuje nowe operacje, nie cofnie żądania wysłanego do dostawcy. Wiadomości przychodzące WhatsApp pozostają obsługiwane.

## Integracje

- Oficjalny SDK OpenAI wykorzystuje OPENAI_API_KEY oraz opcjonalnie OPENAI_BASE_URL dostarczone przez Netlify AI Gateway. Sprawdź najpierw wynik w panelu. Nie dodawaj własnego klucza, gdy brama działa. Wymagane są MO_MODEL (np. gpt-4.1-mini), MO_INPUT_EUR_M i MO_OUTPUT_EUR_M. Podaj stawki EUR za milion tokenów z marginesem kursowym. Ustaw też limity w projekcie dostawcy. Koszty są oszacowaniem na podstawie usage. Rezerwacja obejmuje długość UTF-8 z zapasem i maksymalną odpowiedź. Brak usage i niepewne błędy pozostawiają rezerwację. Nie jest to rozliczenie faktury. Limit dnia lub miesiąca 0 blokuje generację AI. Po korekcie użyj Generuj ponownie. Własne szkice, kadrowanie i montaż nie wywołują AI.
- Prefiks w zakładce Integracje, np. MO_LKM_, MO_CYPRUSEYE_ lub MO_KANGOO_, należy dopisać przed nazwami zmiennych marki. Dla nowej marki prefiks zawiera identyfikator z podkreśleniami.
- Facebook wymaga PAGE_ID, PAGE_TOKEN z prawem publikacji strony. Instagram wymaga IG_ID, PAGE_TOKEN i połączonego konta profesjonalnego z dostępem do publikacji. Globalnie ustaw obsługiwaną META_VERSION z literą v. Wersja początkowa obejmuje tekst Facebook, pojedynczy JPEG Facebook/Instagram i tekst LinkedIn. Instagram pobiera czasowo podpisany obraz. Sprawdź publiczną dostępność podpisanego URL dla platformy. LinkedIn wymaga LI_AUTHOR w formacie URN, LI_TOKEN oraz globalnego LI_VERSION w formacie YYYYMM. LKM Blog zapisuje artykuł w blog_posts jako tekst z bezpiecznymi akapitami i automatycznym opisem. Sprawdź /articles/ plus slug. Blogi zewnętrzne pozostają szkicami.
- WhatsApp Business Cloud API wymaga META_VERSION, META_APP_SECRET, WA_VERIFY (losowy sekret weryfikacji), WA_PHONE_ID, WA_OWNER (cyfry z kodem kraju, zgodne z polem from), WA_TOKEN. Zarejestruj HTTPS /.netlify/functions/marketing-wa i subskrypcję messages. Dla raportu wymagany zatwierdzony WA_TEMPLATE z jednym parametrem tekstowym w treści oraz WA_LANG zgodny z szablonem. Włącz dopiero po akceptacji stawek. Ponownie zapisz godzinę raportu po zmianie konfiguracji. Raport ma najwyżej jedną próbę dziennie. Przyjęcie przez API nie potwierdza dostarczenia.
- Polecenia tekstowe obejmują STOP, Pokaż posty do zatwierdzenia, Przygotuj 5 postów dla CyprusEye na przyszły tydzień, Przygotuj artykuł dla LilKangooMedia. Odpowiedź o zatwierdzeniu kieruje do panelu. Zmiany strony są briefem, bez zapisu kodu. Przy zdjęciu lub filmie wpisz dokładną nazwę marki w podpisie. Obsługiwany import do 16 MiB z dozwolonego hosta Meta. Brak rozpoznawania mowy. Zdjęcia i filmy do 50 MiB przez panel. Studio eksportuje lokalnie w otwartej karcie, wykorzystuje centralny kadr, jeden napis, logo i opcjonalną własną muzykę. Klipy wejściowe są wyciszone. Format wideo zależy od przeglądarki. Reels publikuj ręcznie po kontroli.
- Odczyt wydatków na żądanie wymaga per marka META_AD_ACCOUNT (cyfry bez act_), META_AD_TOKEN z ads_read lub GOOGLE_CUSTOMER, GOOGLE_REFRESH i opcjonalnie GOOGLE_MANAGER (identyfikatory cyframi). Globalne GOOGLE_ADS_VERSION z v, GOOGLE_DEVELOPER_TOKEN, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET. Zapytania tylko do odczytu. Raport w walucie konta. Ustaw limity w serwisach reklamowych. Budżet panelu jest planem, nie kontroluje istniejących kampanii. STOP nie zatrzymuje kampanii uruchomionych poza systemem.
- CRM LKM zwraca jedynie liczebności utworzonych w miesiącu aktywnych zapytań i potwierdzonych rezerwacji. Ręczne pomiary EUR są niezależne. Wpisuj wyłącznie powiązane wyniki po ID kampanii, bez podwójnego liczenia. Lead Research otrzymuje do 20 firm wprowadzonych z publicznym źródłem. Bez samodzielnego przeszukiwania sieci i wysyłki.

## Eksploatacja i testy

Jedno zadanie na minutę, publikacje mają pierwszeństwo. Rozsuń terminy kanałów, jeśli ważna jest dokładna minuta. Przy opóźnieniu ponad godzinę lub braku konfiguracji wymagana ponowna akceptacja z nową datą. Po błędzie wysyłki sprawdź platformę i historię ręcznie. Stan niepewny jest zablokowany przed ponowieniem. AI ponawia błędy 429 i 5xx do trzech prób z rezerwacją kosztu. W razie konfliktu wersji skopiuj niezapisany tekst przed odświeżeniem.

Stan jednej firmy administrującej markami jest zapisany jako wersjonowany dokument JSON. Historia i szkice rosną wraz z użyciem. Monitoruj rozmiar, przed przekroczeniem 3 MB przenieś archiwum do osobnej tabeli i wprowadź paginację. Rozpatrz retencję danych kontaktowych, wiadomości i kopii. Panel nie jest systemem izolowanych kont klientów.

Testy lokalne bez kluczy i publikacji

    npm ci
    node --test tests/backend.test.mjs tests/marketing.test.mjs
    npm run check
    npm run build

Build npm jest informacyjny. Pełny proces produkcyjny uruchamia skrypty Python z netlify.toml. Testy API wykorzystują atrapę HTTP. Przed pierwszą publikacją sprawdź autoryzację, prawa do materiałów i odbiorcę, a następnie użyj kontrolowanego konta testowego.

## Marketing Manager bez kosztów modelu

Wybierz LilKangooMedia → Marketing Manager → Plan z portfolio. Funkcja korzysta z publicznych kategorii galerii oraz redakcyjnych propozycji po angielsku. Tworzy maksymalnie jeden wewnętrzny brief dziennie. Działa na wyraźne polecenie również przy STOP. Nie analizuje obrazu, nie włącza harmonogramu i nie publikuje. Nawet zatwierdzony Brief jest materiałem wewnętrznym.

Zegar Netlify kontroluje next_due. Przy wyłączonym MO_WORKER może wykonać tylko jednorazową kontrolę zamówioną w bazie przez administratora serwera przy STOP. W tym celu zapisuje w prywatnym stanie wynik połączenia, dostępność konfiguracji i plan portfolio. Nie zapisuje sekretów. Zadania modeli i publikacje nadal wymagają osobnego włączenia MO_WORKER oraz wznowienia w panelu.


## Koszty i blokada wysyłki

Dla wszystkich marek łącznie mechanizm rezerwacji odmawia nowego zadania, jeżeli suma kosztów szacunkowych i rezerwacji przekroczyłaby 5 EUR w miesiącu cypryjskim. Osobne limity marki obowiązują równocześnie. GPT-4.1 mini ma ustawione 1,20 i 4,80 EUR za milion tokenów na potrzeby konserwatywnego budżetowania kosztów bramy. Licznik zawiera zapas, nie jest fakturą. Netlify rozlicza bramę w kredytach zespołu. Limit aplikacji nie obejmuje deployów, hostingu, pozostałych usług ani zewnętrznych reklam. Weryfikuj saldo w Netlify. MO_PUBLISH=off utrzymuje blokadę wysyłki nawet po zatwierdzeniu materiału. Przed zmianą tej zmiennej sprawdź wcześniejsze akceptacje i uzyskaj zgodę właściciela.
