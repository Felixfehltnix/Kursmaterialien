# Gegner und Beute – Entwurf für die erste Welt

Stand: Das Dropsystem, die Glibber der ersten Welt (Glibber, Moosglibber, Bachglibber,
Urglibber) und die Raupen-Familie samt Borstenmutter sind im Spiel. Die übrigen Gegner sind noch Entwurf. Jeder Gegner und jeder neue
Gegenstand entsteht einzeln, mit Vorschau, wie beim Holzschild.

**Wo wer lebt** legt jede Karte selbst fest (`MapData.spawns`). Die Lichtung am Moosbach ist das
Anfängergebiet: 10 Glibber (Level 1), 9 Stachelraupen (Level 2), 3 Moosglibber und 3 Seidenkokons
(beide Level 5). Distelraupe, Rostraupe, Bachglibber, Urglibber und die Borstenmutter warten auf
eigene Karten; ihre Mechaniken sind fertig und getestet.

## Dropsystem

- **Jeder Gegner hat seine eigene, kleine Droptabelle** mit 4 bis 7 Einträgen. Kein Gegner kann
  „alles“ fallen lassen. Wer einen bestimmten Gegenstand will, muss wissen, wer ihn trägt, und
  gezielt danach jagen.
- **Chancen in Zehntausendsteln** (10 000 = sicher, 100 = 1 %, 1 = 0,01 %). So lassen sich auch
  sehr seltene Funde fein einstellen.
- **Jeder Eintrag wird einzeln ausgewürfelt.** Ein Gegner kann nichts, einen oder mehrere Dinge
  fallen lassen. Jeder Fund fliegt in seine eigene Richtung, 0 bis 1,5 m weit (wie beim
  Fallenlassen).
- **Aufbau einer Tabelle** – grobe Richtwerte, je Gegner angepasst:

  | Stufe | Was | Chance |
  | --- | --- | --- |
  | häufig | Material des Gegners (Schleim, Fell, Stroh …) | 30–70 % |
  | gelegentlich | Verbrauchsgut (Apfel, Möhre, Honig …) | 5–20 % |
  | selten | Ausrüstung, die zum Gegner passt | 0,5–5 % |
  | sehr selten | Fundstück für Sockel, einmalig je Gegnerart | 0,1 % |

- **Kein Vorrecht:** Beute gehört dem, der sie zuerst aufhebt.
- **Liegezeit:** Was fällt oder weggeworfen wird, liegt eine Stunde. Jeder auf der Karte sieht
  dasselbe, auch wer weggeht und wiederkommt. Als Sicherheitsgrenze trägt eine Karte bis zu
  20 000 Gegenstände; darüber verschwindet das Älteste zuerst (die festen Fundstellen nie).
- **Sammler:** Glibber heben auf, was in ihrer Nähe liegt (bis 5 Felder, nicht zu weit von
  zu Hause); die festen Fundstellen lassen sie in Ruhe. Sie schauen sich nur alle paar Sekunden
  um und hüpfen gemächlich (etwa 0,7 s pro Feld, eine Figur braucht 0,2 s) – wer aufpasst, ist
  vorher da. Später wird der Nebelglibber der flinke Sammler.
  Verschlucktes verdauen sie langsam (kleine Glibber in 20 Minuten, Bachglibber in 30, der
  Urglibber in 2 Stunden); was noch nicht verdaut ist, fällt beim Umfallen wieder heraus. Wie
  viel ein Glibber im Bauch hat, sieht man ihm nicht an.
- **Kein Ausgleich bei Pech** und keine Glücks-Bonusse fürs Erste: Die Chance ist bei jedem Kill
  gleich. Das fühlt sich ehrlich an und hält seltene Dinge selten.
- **Monsterbuch (später):** Nach einigen Siegen über eine Gegnerart zeigt ein Buch ihre
  Beutetabelle – erst die häufigen Einträge, nach mehr Siegen auch die seltenen.
- **Vorläufig:** Übungspuppen lassen Äpfel (40 %) und den Holzschild (5 %, absichtlich hoch zum
  Ausprobieren) fallen. Sobald der Strohwicht da ist, verschwindet der Schild aus der Puppentabelle.

## Gegner der ersten Welt

Die erste Welt ist ruhig: Lichtungen, Bachläufe, Wiesen und ein dunklerer Waldteil. Die Gegner
pendeln zwischen süß und gruselig – auf den Wiesen eher niedlich, im Dickicht unheimlicher.
Tags und nachts verhalten sie sich gleich.
Alles sind eigene Entwürfe; vom Vorbild übernehmen wir nur die Art der Mischung und die Rollen
(harmloser Einstieg, Fluchttier, Gruppentier, kleiner Brocken, seltener Zwischengegner).

Werte sind erste Schätzungen für eine Novice-Figur mit Holzknüppel (ATK etwa 20–30).

| Gegner | Lvl | HP | Verhalten | Wirkung |
| --- | --- | --- | --- | --- |
| **Glibber** | 1 | 45 | friedlich, hüpft herum | süß |
| **Puschel** | 2 | 60 | friedlich, flüchtet bei wenig HP | süß |
| **Raupen-Familie** | 2–9 | 60–260 | friedlich; Raupe → Kokon → Falter | süß |
| **Stäubling** | 5 | 130 | friedlich, stäubt bei Treffern Sporen | schräg |
| **Summbrumm** | 7 | 150 | hilft Artgenossen in der Nähe | frech |
| **Strohwicht** | 9 | 260 | greift von selbst an, nur im Dickicht | gruselig |
| **Wurzelgreis** | 14 | 1 800 | seltener Zwischengegner, einer pro Gebiet | gruselig |

### Glibber
Ein Tropfen aus minzgrünem Gelee mit breiter Unterseite, eingedrehter Spitze und einem Keimling
obendrauf; große glänzende Augen, ein winziges Lächeln. Hüpft gemütlich, kneift bei Treffern die
Augen zu und zerfließt beim Umfallen zur Pfütze. Der klassische erste Gegner: ungefährlich und
freundlich. Vorschau: `npm run build:vorschau:gegner`.

| Beute | Chance |
| --- | --- |
| Glibberschleim (Material, bringt 3 Gambila) | 90 % |
| Apfel | 15 % |
| Grashalm (Kopf unten) | 1 % |
| Glibberkern (Fundstück) | 0,1 % |

### Die Glibber-Familie
Alle Glibber teilen Körper und Bewegungen; Farbe, Größe, Aufsatz, Haut und Augen unterscheiden
sie. Die Familie zieht sich durch mehrere Welten – die ersten drei leben in der ersten Welt.

| Glibber | Lvl | HP | Aussehen | Verhalten | Gebiet |
| --- | --- | --- | --- | --- | --- |
| Glibber | 1 | 45 | minzgrün, Keimling | friedlich | Wiesen, Lichtungen |
| Moosglibber | 5 | 140 | moosgrün mit Moosflecken, kleiner Fliegenpilz | friedlich, Gruppe hilft sich | Wald, Dickicht |
| Bachglibber | 10 | 320 | blau, Seerosenblatt mit Blüte | friedlich, weicht oft aus | Bäche, Weiher |
| Glutglibber | 18 | 700 | orange-rot, glimmt von innen, Flämmchen | greift an, Treffer brennen | Glutfelder (später) |
| Frostglibber | 24 | 1 100 | eisblau mit Reif, Eiskristalle | greift an, verlangsamt | Frostkamm (später) |
| Nebelglibber | 30 | 1 500 | blasslila, schwebt, Schwaden, leuchtende Augen, kein Lächeln | greift an, Geist, flink: schnappt Beute schneller weg als jeder andere Glibber | Nebelmoor (später) |
| **Urglibber** | 20 | 9 000 | etwa 1,5 m, große Blätterkrone mit Blüte | seltener Zwischengegner, ruft Glibber herbei, Bauchklatscher trifft alle in der Nähe | Lichtung am Moosbach, etwa alle 2 Stunden |

**Im Spiel** (Werte in `shared/src/monsters.ts`):

| Glibber | Anzahl | Wiederkehr | ATK | EXP (Base/Job) |
| --- | --- | --- | --- | --- |
| Glibber | 8 auf den Wiesen | 30 s | 7–10 | 6 / 4 |
| Moosglibber | 6 im Wald | 40 s | 16–22 | 24 / 16 |
| Bachglibber | 4 am Wasser | 60 s | 30–40 | 70 / 48 |
| Urglibber | 1 auf der Lichtung (12–24 Felder vom Start) | beim Serverstart, dann 2 Stunden nach dem Umfallen | 60–85 | 1 400 / 900 |

- Glibber hüpfen um ihren Heimatplatz. Friedliche schlagen erst zurück, wenn man sie angreift.
  Moosglibber in der Nähe helfen einander. Der Urglibber greift von selbst an (ab 5 Feldern),
  ruft bei 70 % und 35 % HP je 2–4 Glibber herbei und klatscht etwa alle 9 Sekunden auf alle
  Figuren im Umkreis von 2 Feldern (1,5-facher Schaden).
- Wer sich zu weit vom Heimatplatz entfernt, wird nicht weiter verfolgt.
- **Erscheinen:** Neue Gegner ploppen nicht auf, sondern fließen aus einer Pfütze zusammen
  (Zerfließen rückwärts, knapp 2 Sekunden). Erst danach hüpfen, sammeln und kämpfen sie. Das gilt
  für Wiederkehrer und für die Helfer des Urglibbers. Sie dürfen auch direkt neben Figuren auftauchen.
- Erfahrung wird nach Schadensanteil verteilt; die Beute darf jeder aufheben.
- Glibberschleim ist im Spiel und lässt sich bei Marla am Obststand verkaufen. Gegenstände, die
  es noch nicht gibt (Grashalm, Kerne, Kappe, Faustschild, Großer Apfel, Blütenkrone), stehen schon
  in den Tabellen, fallen aber erst, wenn sie fertig sind.
- **Umfallen:** Gegner können die Figur umhauen. Sie bleibt liegen, bis man „Am Startpunkt
  aufstehen“ wählt, und steht dort mit halben HP und SP wieder auf. Danach übersehen
  angriffslustige Gegner sie 5 Sekunden lang (bis zum ersten eigenen Angriff). Umfallen kostet
  1 % der Erfahrung, die zum nächsten Level fehlt (Base und Job); ein Level geht dabei nie verloren.

Beute der Familie (Entwurf): jede Art ihr eigener Schleim (häufig) und ein eigener Kern
(Fundstück, sehr selten); dazu je ein Verbrauchsgut und ein Ausrüstungsteil – Moosglibber: Kappe 1 %,
Bachglibber: Faustschild 0,8 %, Urglibber: Blütenkrone (Kopf oben) 3 %. Vorschau:
`npm run build:vorschau:gegner`.

### Puschel
Ein rundes Fellknäuel mit langen Ohren und einem Pusteblumenschwanz. Mümmelt im Gras, schlägt mit
den Hinterläufen zu und hoppelt davon, wenn es knapp wird.

| Beute | Chance |
| --- | --- |
| Puschelfell (Material) | 55 % |
| Möhre (heilt) | 20 % |
| Stirnband (Kopf oben) | 2 % |
| Puschelschwanz (Fundstück) | 0,01 % |

### Die Raupen-Familie (im Spiel)
Noch eine harmlose Familie vor den düstereren Gegnern: kleine stachelige Raupen in drei Farben,
ein Seidenkokon und – selten – der Dämmerfalter. Vorschau: `npm run build:vorschau:raupen`.

| Art | Lvl | HP | Aussehen | Verhalten | Gebiet |
| --- | --- | --- | --- | --- | --- |
| Stachelraupe | 2 | 60 | grün mit gelben Tupfen, kurze helle Stacheln | friedlich, kriecht gemächlich | Wiesen |
| Distelraupe | 4 | 110 | gedämpftes Violett, lila Stacheln | friedlich | Wiesen am Waldrand |
| Rostraupe | 7 | 230 | rostrot, lange dunkle Stacheln | friedlich, zäh | Waldrand, Dickicht |
| Seidenkokon | 5 | 200 | aufrechter Kokon aus heller Seide | steht nur da und pulsiert, wehrt sich nie; sehr hohe Verteidigung, viel Job-EXP | zwischen Büschen |
| Dämmerfalter | 9 | 260 | gedämpftes Altrosa-Grau, ockerfarbene Augenflecken | friedlich, flattert, weicht oft aus | nur aus geschlüpften Kokons |

**Im Spiel:** 7 Stachelraupen auf den Wiesen, 5 Distelraupen und 3 Seidenkokons am Waldrand,
4 Rostraupen im Wald; die Borstenmutter auf einer Lichtung am Waldrand weit weg vom Start. Raupen
kriechen gemächlich (0,9 s pro Feld). Gegenstände der Familie gibt es noch nicht – bis dahin fallen
nur Äpfel.

**Verwandlung:** Selten (etwa 1 % pro Minute und Raupe, nur in Ruhe) richtet sich eine Raupe auf und spinnt sich ein. Der neue Kokon pulsiert
fünf Minuten; dann reißt er oben auf und ein Dämmerfalter schlüpft, wenn ihn vorher niemand
erledigt. Kokons, die von Anfang an auf der Karte stehen, schlüpfen nicht. Höchstens zwei Falter
gleichzeitig. Beute (Entwurf): Borsten der jeweiligen Raupe, Seidenfaden, Kokonhülle,
Falterstaub und Flügelschuppen; dazu je ein seltenes Ausrüstungsteil und ein Kern.

**Familienboss: Borstenmutter** (Lvl 15, etwa alle zwei Stunden auf einer Lichtung am Waldrand).
Ein Kampf in drei Gestalten mit gemeinsamen 6 000 HP:

1. **Borstenmutter:** riesige Raupe, Glieder in den Farben der drei Raupen, Kranz aus langen hellen
   Stacheln. Kriecht träge, ruft Raupen herbei, **Seidenspucke** – ein klebriger Fleck am Boden,
   der kurz verlangsamt.
2. **Riesenkokon:** Bei halber HP spinnt sie sich ein. Etwa 20 Sekunden nimmt der Kokon nur ein
   Zehntel Schaden, während 3–5 Raupen zu Hilfe eilen.
3. **Dämmerkönigin:** schlüpft aus dem Kokon – großer Falter in dunklen, gedämpften Tönen mit
   großen Augenflecken. Schnell, weicht oft aus; **Flügelstaub** lässt Figuren in der Nähe kurz
   öfter danebenschlagen.

Beute (Entwurf): Seidenfaden sicher (5–10), Borstenkrone (Kopf oben) 3 %, Königinnenflügel
(Umhang) 2 %, Mutterkern 0,5 %. EXP 2 400 / 1 600.

### Stäubling
Ein wandernder Pilz mit Hut und kleinen Wurzelfüßen. Wenn man ihn trifft, puffen Sporenwolken;
später sollen sie manchmal schläfrig machen. Halb niedlich, halb unheimlich.

| Beute | Chance |
| --- | --- |
| Sporenstaub (Material) | 55 % |
| Pilzhut (Material) | 30 % |
| Kappe (Kopf oben) | 1,5 % |
| Stäublingssporen (Fundstück) | 0,02 % |

### Summbrumm
Eine dicke, flauschige Hummel mit zu kleinen Flügeln und frechem Blick. Greift nicht von selbst an,
aber wer eine schlägt, hat bald zwei oder drei am Hals.

| Beute | Chance |
| --- | --- |
| Stachel (Material) | 45 % |
| Honigwabe (heilt SP) | 12 % |
| Dolch (Waffe) | 1 % |
| Summbrummflügel (Fundstück) | 0,02 % |

### Strohwicht
Eine Vogelscheuche aus Stroh und alten Brettern, die sich von den Übungsplätzen davongemacht hat.
Steht still im Dickicht, bis man zu nahe kommt – dann dreht sich der leere Sackkopf mit zwei
glimmenden Punkten. Hier lebt der Holzschild.

| Beute | Chance |
| --- | --- |
| Strohbündel (Material) | 60 % |
| Altes Brett (Material) | 25 % |
| Holzknüppel (Waffe) | 4 % |
| **Holzschild** (linke Hand) | 2,5 % |
| Glimmender Knopf (Fundstück) | 0,03 % |

### Wurzelgreis
Ein gebückter Waldgeist aus knorrigem Wurzelholz, Moos im Bart, Augen wie zwei Glühwürmchen. Taucht
selten auf, bleibt lange und lässt sich nicht hetzen. Der erste Gegner, für den man sich vorbereiten
sollte.

| Beute | Chance |
| --- | --- |
| Wurzelholz (Material) | 100 %, 2–4 Stück |
| Waldmoos (heilt) | 50 % |
| Stab (Waffe) | 8 % |
| Wanderhut (Kopf oben) | 4 % |
| Herz des Waldes (Fundstück) | 0,5 % |

### Käfer: Kullerkäfer- und Kugelkäfer-Familie (Entwurf, Vorschau)
Zwei eigene Familien mit gleichem Körperbau – sechs kurze Beine unter einem echten Panzer
(glänzende Deckflügel mit Naht, dunkles Halsschild, Rand über den Beinen). Mehr DEF als Glibber und
Raupen, dafür kaum Ausweichen. Vorschau: `npm run build:vorschau:kaefer`.

**Graben wie Maulwürfe:** Käfer erscheinen, indem sie sich aus dem Boden graben (Erde wölbt sich,
Käfer krabbelt heraus, schüttelt Krumen ab). Auch sonst graben sie sich ab und zu ein, ziehen als
wandernder Erdhügel mit Krümelspur weiter und tauchen anderswo auf; unter der Erde kann man sie
nicht treffen. Auf der Flucht graben sie sich gern ein.

**Zusammenhalt:** Greift man einen Käfer an, kommen alle Käfer im Umkreis von 8 Feldern zu Hilfe,
auch die der anderen Familie (die Bosse ausgenommen). Sie verfolgen bis zu 10 Felder weit.

**Kullerkäfer-Familie** – rollen Ballen:

| Käfer | Lvl | HP | Verhalten | Gebiet |
| --- | --- | --- | --- | --- |
| Kullerkäfer | 4 | 120 | friedlich; schiebt ein Moosbällchen und rollt es im Kampf auf den Angreifer | Moderbruch |
| Mooswälzer | 10 | 360 | greift an; rollt seinen großen Ballen auf dich zu, verlangsamt | Käferwald |
| Dornwälzer | 16 | 700 | Ballen voller Dornen und Kletten; Treffer lassen kurz bluten | später |
| **Der Alte Wälzer** | 24 | 12 000 | Boss: Riesenballen, bei halber HP zerplatzt er, Kullerkäfer krabbeln heraus | Käferwald |

**Kugelkäfer-Familie** – rollen sich ein:

| Käfer | Lvl | HP | Verhalten | Gebiet |
| --- | --- | --- | --- | --- |
| Kugelkäfer | 5 | 160 | friedlich; rollt sich bei wenig HP ein (kurz sehr hohe DEF), rollt weg, entrollt sich | Moderbruch |
| Panzerkugler | 11 | 400 | rollt sich schon bei Treffern ein; rollt als Angriff auf dich zu | Käferwald |
| Steinkugler | 17 | 780 | Panzer wie Stein, sehr hohe DEF, langsam | später |
| **Der Kugelkönig** | 25 | 13 000 | Boss: rollt als riesige Kugel durch die Lichtung, ruft Kugelkäfer, die sich zu Mauern einrollen | Käferwald |

Alle acht Arten samt Bossen sind als Figuren fertig (`client/src/figure/beetles.ts`), mit Ballen-
und Rollangriffen, zerplatzendem Ballen und Kugelmauer in der Vorschau. Wo sie leben, wird später
festgelegt.

Beute (im Spiel, Vorschau `npm run build:vorschau:schalen`): Materialien Moosbällchen, Chitinsplitter,
Panzerschale, Wälzerballen, Panzerplatte, Klette, Steinplatte. Ausrüstung direkt aus den Schalen:
Fühlerreif (Kullerkäfer 0,5 %), Chitinschild (Kugelkäfer 0,5 %), Moospanzer (Mooswälzer 0,4 %),
Asselhelm (Panzerkugler 0,6 %), Dornenschild (Dornwälzer 0,5 %), Steinpanzer (Steinkugler 0,4 %),
Wälzerhelm (Alter Wälzer 3 %), Königspanzer (Kugelkönig 3 %); alle auch für Novices. Kerne folgen
mit den Sockeln.

### Grundregeln für später: Waffenarten und Elemente
Wie in Ragnarok soll nicht jede Waffe gegen jeden Gegner gleich gut sein:

- **Waffenart gegen Gegnerart:** Wuchtwaffen (Keule, Streitkolben) knacken Panzer besser,
  Stichwaffen (Dolch) tun sich schwer; gegen weiche Gegner (Glibber, Raupen) ist es umgekehrt.
  Jede Familie bekommt dafür eine Art bzw. Größe, jede Waffenart eine Tabelle mit Faktoren.
- **Elemente:** Jeder Gegner hat ein Element (z. B. Erde, Wasser, Feuer, Wind, Gift, Geist) mit
  Stärken und Schwächen. Zauber und später Waffen-Verzauberungen tragen ein Element; der Schaden
  richtet sich nach einer Elementtabelle. Beispiele: Glutglibber (Feuer) schwach gegen Wasser,
  Käfer eher Erde, Pilze Erde/Gift, Nebelglibber Geist.
- Noch nicht gebaut – beim Entwerfen neuer Gegner aber schon Art und Element mitdenken.

## Was noch zu klären ist

- ~~Welche Gegner zuerst?~~ Glibber sind im Spiel; als Nächstes der Strohwicht (macht den
  Holzschild zur echten Jagdbeute).
- ~~Erfahrungsverlust beim Umfallen?~~ Entschieden: 1 % der Erfahrung zum nächsten Level.
- Wie gruselig darf der Wurzelgreis werden?
- ~~Sollen Gegner nachts anders sein?~~ Entschieden: Nein, Gegner verhalten sich tags und nachts gleich.

## Pilzfamilie

Pilze wachsen beim Erscheinen aus dem Boden. Greift man einen Pilz an, kommen die Pilze im Umkreis
von 8 Feldern zu Hilfe. Jede Heilung (auch die des Leuchtlings) zeigt einen kurzen hellgrünen
Lichtschein um die Figur.

| Pilz | Lvl | Wo | Besonderheit |
|---|---|---|---|
| Sporling | 4 | Moderbruch (Pilzgrund, Pilzkreis) | friedlich; wer ihn trifft, bekommt Sporen ab und trifft 3,5 s schlechter |
| Hutling | 6 | Moderbruch (Pilzgrund) | getarnt wie ein gewöhnlicher Pilz, springt erst auf 2 Felder auf; tarnt sich nach 8 s Ruhe wieder |
| Giftling | 10 | Pilzwelt | Treffer vergiften (5 s, 7 HP/s) |
| Leuchtling | 12 | Pilzwelt | heilt alle 6 s Pilze im Umkreis von 4 Feldern um 10 % |
| Morchling | 15 | Pilzwelt | Wurzeln halten die Figur 2 s fest |
| Der Myzelkönig | 24 | Pilzwelt (Boss) | Sporensturm, Wurzeln rundum, ruft Sporlinge |

Die Beute der Pilze (Materialien, Steinpilz, Morchel, Pilzhut, Hutschild, Giftlingskappe,
Leuchtpilz-Anhänger, Wurzelstiefel, Myzelkrone) ist im Katalog, die Pilzkerne auch (siehe „Sockel und Kerne“).

## Holzwesen (Knorrhain)

Holzwesen richten sich beim Erscheinen aus einem Laubhaufen auf. Sie leben im Knorrhain östlich von
Perseia; der Altknorr wartet an der Uralten Knorreiche.

| Holzwesen | Lvl | HP | Wo | Besonderheit |
|---|---|---|---|---|
| Zweigling | 7 | 190 | ganzer Wald | friedlich; greift man einen an, helfen alle Zweiglinge im Umkreis von 6 Feldern |
| Eichling | 9 | 250 | ganzer Wald | friedlich; wirft Eicheln aus bis zu 5 Feldern, weicht zurück, wer näher als 2 Felder kommt |
| Rindenwicht | 12 | 560 | Dickicht | greift an, wer ihm auf 3 Felder nahe kommt; sehr hohe DEF, langsam |
| Moosknorz | 14 | 760 | am Laubtümpel | friedlich; nach 4 s ohne Treffer heilt er 3 % HP pro Sekunde |
| Der Altknorr | 22 | 11 000 | Uralte Knorreiche (Boss, alle 2 h) | Wurzelschlag in einer Linie (hält 2 s fest), Laubsturm (4 Felder, trifft 5 s schlechter), ruft Zweiglinge |

| Beute | Zweigling | Eichling | Rindenwicht | Moosknorz | Altknorr |
|---|---|---|---|---|---|
| Material | Trockenzweig 55 % | Eichel 60 % | Rindenstück 50 %, Harzklumpen 15 % | Moospolster 55 % | Knorrholz 100 % (5–8), Herzholz 0,5 % |
| Essen | Apfel 10 % | Eichelbrot (60 HP) 8 % | – | Waldhonig (120 HP) 10 % | – |
| Ausrüstung | Zweigkranz 0,8 % | Eichelhut 0,6 % | Rindenschild 0,5 % | Moosmantel 0,4 % | Knorrkrone 3 %, Altknorrstab 2 % |

| Ausrüstung | Platz | Werte |
|---|---|---|
| Zweigkranz | Kopf oben | DEF 1, AGI +1 |
| Eichelhut | Kopf oben | DEF 2, DEX +1 |
| Knorrkrone | Kopf oben | DEF 4, VIT +2, STR +1, Max. HP +100 |
| Rindenschild | Linke Hand | DEF 6 (schwer: 110) |
| Moosmantel | Umhang | DEF 2, VIT +1, Max. HP +80 |
| Altknorrstab | Rechte Hand | ATK 48, INT +3, ab der ersten Klasse |

Die Kerne sind im Katalog (siehe „Sockel und Kerne“); der Moosknorz lässt den Knorzkern fallen, nicht den Mooskern des Moosglibbers.

## Adler (im Spiel)

Adler fliegen. Ab dem Felsadler stürzen sie aus der Ferne auf ihr Ziel herab (Sturzflug) und
treffen dabei härter. Eigene Beute: Adlerei (140 HP) bei allen, Sturmfeder (Accessoire, 4 %) beim
Sturmkönig; Kerne beim Felsadler und beim Sturmkönig.

| Adler | Lvl | HP | Wo | Verhalten |
|---|---|---|---|---|
| Jungadler | 9 | 250 | Adlerstieg, Windkamm | friedlich, kein Sturzflug |
| Felsadler | 13 | 480 | Adlerstieg, Windkamm, Möwenkap | friedlich, Sturzflug alle 7 s |
| Seeadler | 17 | 760 | Möwenkap, Windkamm | angriffslustig, Sturzflug alle 6,5 s |
| Der Sturmkönig | 27 | 17 000 | Möwenkap (Boss, beim Horst) | Sturzflug, Sturmböe, ruft Seeadler |

## Wüste und Ameisenhölle (im Spiel, ab Level 20)

Weg: Südausgang der Lichtung → Glutsaum → Dünenmeer → Loch im großen Ameisenhügel → Ameisenhölle
(3 Ebenen). Wölfe und Ameisen rufen ihresgleichen zu Hilfe. Eigene Beute:

- Wölfe: Kaktusfeige (90 HP und 8 SP); Fahlmähne zusätzlich Fahlzahn (Schwert, ATK 62, 3 %).
- Ameisen: Honigtau (25 SP), Königinnengelee (300 HP und 60 SP; Königin sicher, sonst sehr selten);
  die Königin zusätzlich Bernsteinzepter (Stab, INT +5, Max. SP +80, 3 %).
- Kerne mit Fähigkeiten bei Wüstenwolf, Soldatenameise und beiden Bossen (siehe Kerne).

| Gegner | Lvl | HP | Wo | Verhalten |
|---|---|---|---|---|
| Dünenschakal | 20 | 860 | Glutsaum, Dünenmeer | friedlich, flink |
| Wüstenwolf | 22 | 1 120 | Glutsaum (Süden), Dünenmeer | angriffslustig, springt an (alle 7 s) |
| Glutwolf | 25 | 1 520 | Dünenmeer, Wolfsfelsen | angriffslustig, springt an, verbrennt (14 HP/s, 4 s) |
| Fahlmähne | 30 | 21 000 | Wolfsfelsen (Boss) | Geheul senkt Treffsicherheit, Hieb im Umkreis, ruft Wüstenwölfe |
| Sandameise | 20 | 940 | Glutsaum, Dünenmeer, Ebene 1 | friedlich, sammelt liegende Beute |
| Feuerameise | 22 | 1 080 | Glutsaum, Dünenmeer, Ebene 1–2 | angriffslustig, verbrennt (11 HP/s, 4 s) |
| Brutpflegerin | 23 | 1 450 | Ebene 2 | friedlich, heilt Ameisen ringsum |
| Säureameise | 24 | 1 180 | Ebene 1–3 | angriffslustig, spritzt Säure (6 Felder) |
| Soldatenameise | 26 | 2 100 | Ebene 2–3 | angriffslustig, schwer gepanzert |
| Schwarmameise | 27 | 1 620 | Ebene 3 | angriffslustig, Sturzflug, schwer zu treffen |
| Die Ameisenkönigin | 34 | 32 000 | Ebene 3 (Boss) | halb Frau, halb Ameise: Lockduft senkt Treffsicherheit, Hieb im Umkreis, ruft Soldatenameisen |

## Irrlichtmoor (im Spiel)

Weg: Westrand des Käferwalds. Am Hauptweg sitzen nur friedliche Moorkröten; Lockstege, Turm und
Krötenteich sind gefährlich. Auf morschen Bohlen sinkt ein, wer stehen bleibt: nach 4 s spült es ihn
ans Ufer (−12 % Max. HP, nie tödlich). Im Westen geht es weiter in die
Klapperschlucht.

- Wiebke an der Hütte verkauft Tränke und stellt aus Beute Seerosentrank, gelben Trank und Kopflaterne her.
- Beute: Seerosentrank (110 HP, 15 SP), Irrlichtfunke (22 SP), Schilfstab (nur Magier und Heiler, 4 % beim
  Boss), Kopflaterne (0,4 %), Mooskrone (5 % beim Boss), Dolch mit 2 Sockeln (Feuerunke, 0,4 %).

| Gegner | Lvl | HP | Wo | Verhalten |
|---|---|---|---|---|
| Moorkröte | 11 | 420 | am Hauptweg | friedlich; Zunge aus 3 Feldern zieht heran |
| Irrlicht | 13 | 340 | Lockstege, Turm | weicht lockend zurück; erlischt bei halber HP und leuchtet 3–5 Felder weiter auf |
| Feuerunke | 15 | 560 | Krötenteich | angriffslustig, flink, verbrennt (9 HP/s, 4 s) |
| Moorlaterne | 17 | 780 | Turm, Lockstege | angriffslustig, blendet im Umkreis von 3 Feldern, Irrlichter helfen ihr |
| Der Alte Schlammschlucker | 27 | 17 000 | Schlammloch (Boss, 2 h) | Zunge, Schlammwurf; bläht 1,5 s den Kehlsack auf, dann Bauchklatscher (wer wegläuft, bleibt heil); ruft Moorkröten |

## Klapperschlucht (im Spiel)

Weg: Westrand des Irrlichtmoors. Am Hauptweg oben sitzen nur friedliche Geröllechsen; der Norden, die
Klamm unten und der Horst sind gefährlich. Ganz im Westen versperren Stämme den Weg zu den Schwebenden
Weiden (folgen).

- **Böen** (`shared/src/canyonclock.ts`): Erst klappern 1,9 s lang die Knochenspiele, dann weht es 2,7 s
  durch eine der beiden Schluchten. Wer auf der Brücke steht, hält sich fest; wer läuft, landet unten in
  der Klamm (−15 % Max. HP, nie tödlich, 5 s lang unbemerkt).
- **Seilkorb:** Kord (Osten) und Hilke (Westen) heben einen hinein, die Fahrt dauert 13 s. Zwei Körbe
  fahren gegenläufig. Unterwegs kann man nicht handeln und nicht angegriffen werden.
- Tilda verkauft Tränke und fertigt aus Beute Räuberzwieback, Räuberband und Schlapphut.
- Beute: Räuberzwieback (150 HP), Räuberband und Schlapphut (0,4 %), Zackenklinge mit 2 Sockeln
  (Kluftwaran, 0,4 %); beim Boss Federkrone (5 %), Windstab (Magier und Heiler), Sturmklinge
  (Schwertkämpfer) und Sturmfeder (je 4 %).

| Gegner | Lvl | HP | Wo | Verhalten |
|---|---|---|---|---|
| Geröllechse | 17 | 820 | am Hauptweg | friedlich; duckt sich bei Treffern (22 %) 2,6 s lang, Schläge machen dann nur 35 % Schaden, Zauber vollen |
| Klapperbein | 18 | 740 | Klamm, Horst | angriffslustig; zerfällt (35 %) und setzt sich nach 2,4 s mit 40 % HP einmal wieder zusammen |
| Knochenschütze | 20 | 690 | Klamm | wirft Knochen aus 6 Feldern, hält Abstand |
| Kluftwaran | 21 | 1 350 | Norden | angriffslustig; Schwanzfeger im Umkreis von 1 Feld alle 8 s, stößt 2 Felder weg |
| Die Schluchtharpyie | 30 | 21 000 | Horst (Boss, 2 h) | Sturzflug auf den Entferntesten, Kreischen senkt Treffsicherheit; steigt 1,7 s auf, dann Flügelschlag: weht jeden weg, der gerade läuft; ruft bei halben HP Klapperbeine |

**Untote:** Klapperbein und Knochenschütze sind untot. Heilen verletzt sie (halbe Heilkraft als Schaden).

## Abwasserkanäle (im Spiel)

Eingang: der Kanaleingang im Moderbruch (das Gitter steht offen). Ebene 1 führt über eine Treppe
in Ebene 2, dort leben die beiden Bosse.

| Gegner | Lvl | HP | Verhalten | Beute (Auswahl) | Kern |
|---|---|---|---|---|---|
| Kanalratte | 11 | 380 | friedlich, Rudel hilft (5 Felder) | Rattenschwanz 55 %, Käserinde 12 %, Rattenzahnkette 0,2 %, Dolch [2] 0,5 % | Rattenkern |
| Rattenläufer | 13 | 430 | flink, hebt liegende Beute auf | Rattenschwanz, Läuferschuhe 0,3 %, Kurzschwert [2] 0,4 % | Läuferkern |
| Pestratte | 17 | 820 | angriffslustig, vergiftet | Pestfell 45 %, Pestmaske 0,3 %, Streitkolben [2] 0,3 % | Pestkern |
| Der Rattenkönig | 26 | 16 000 | Boss: ruft Kanalratten, Stampfer, Gift | Königsknoten, Rattenzahndolch 3 %, Streitkolben/Kurzschwert [3] je 5 % | Königsherz |
| Flederling | 10 | 240 | friedlich, schwer zu treffen | Fledermausflügel 55 %, Fledermauszahn 20 %, Flederhaube 0,3 %, Dolch [2] 0,4 % | Flederkern |
| Kreischer | 15 | 520 | angriffslustig, Kreischen senkt Treffsicherheit | Fledermausflügel, Lauscherohren 0,4 % | Kreischkern |
| Saugflatterer | 19 | 760 | angriffslustig, heilt sich am Schaden | Blutzahn 45 %, Kurzschwert [2] 0,3 % | Saugkern |
| Die Alte Nachtschwinge | 28 | 18 000 | Boss: ruft Flederlinge, Kreischen, saugt | Schwingenhaut, Lauscherohren 3 %, Nachtumhang 3 %, Beil/Dolch [3] je 5 % | Nachtherz |
| Schlammwälzer | 13 | 520 | friedlich, wirft bremsende Schlammkugeln | Schlammklumpen 55 %, Schlammstiefel 0,3 %, Beil [2] 0,3 % | Schlammkern |
| Rohrkugler | 15 | 600 | friedlich, rollt sich ein | Grünspanplatte 50 %, Kupferdraht 20 %, Rohrschild 0,4 %, Holzschild [1] 1 % | Rohrkern |

Neue Familien für Kerne: Ratten und Fledermäuse; die beiden Kanalkäfer zählen zu den Käfern.
Neue Kernwirkungen: Pestkern vergiftet (8 % je Treffer), Schlammkern verlangsamt (8 % je Treffer).
Die Pestmaske halbiert Gift- und Blutungsschaden.

Weitere Kanal-Ausrüstung:

| Teil | Platz | Werte |
|---|---|---|
| Flederhaube | Kopf oben (an der Figur sichtbar), 1 Sockel | DEF 2, AGI +1, FLEE +3 |
| Rattenzahnkette | Accessoire | ATK +4, STR +1 |
| Läuferschuhe | Schuhe | DEF 1, AGI +2, FLEE +2 |
| Schlammstiefel | Schuhe | DEF 3, VIT +1, Max. HP +120, nichts kann einen verlangsamen |
| Nachtumhang | Umhang, 1 Sockel | DEF 2, AGI +2, FLEE +6, Max. SP +30 |

## Verteilung, Umherziehen, Weglaufen

- Gegner erscheinen überall auf der Karte, gewichtet nach ihrem Lieblingsgelände (Wald und Moos,
  Wiese, Wasser) und möglichst weit weg von Artgenossen – keine Klumpen.
- In Ruhe hüpfen sie um ihren Platz und ziehen ab und zu bis etwa 10 Felder weiter, wieder bevorzugt
  dorthin, wo sie sich wohlfühlen. So wandern sie mit der Zeit über die ganze Karte.
- Weglaufen klappt: Ist die Figur mehr als 12 Felder weg (etwa aus dem Bild), hört der Gegner auf
  zu verfolgen und bleibt, wo er ist. Nach 30 Feldern Jagd gibt er ebenfalls auf.
- Auch Bosse erscheinen irgendwo auf der Karte (mindestens 15 Felder vom Startpunkt) und ziehen
  umher – man muss sie suchen, statt am immer gleichen Ort zu warten.
- Festsitzende Gegner (Kokons) erscheinen ebenfalls irgendwo, bleiben dann aber an ihrem Platz.

## Zurückzucken

Wie im klassischen Vorbild (heutige offizielle Fassung): Jeder Treffer mit Schaden hält eine laufende Figur
oder einen laufenden Gegner am nächsten Feld an. Gift- und Blutungsschaden zählen nicht.

- **Figuren** können sofort wieder loslaufen; wer aber unter Dauerbeschuss steht, kommt kaum vorwärts.
- **Gegner** warten ihre Trefferzeit ab (`dMotion`, Standard 480 ms), bevor sie weiterlaufen. Schnelle Angriffe bremsen also Verfolger.
- **Trefferzeit einer Figur:** 800 − 4 × AGI ms, mindestens 400 ms.
- **Schutz:** Nach einem Anhalten hält für die doppelte Trefferzeit kein weiterer Treffer an, damit niemand festklebt.
- **Ausnahmen:** Bosse und Festsitzende (Kokons) zucken nicht.
- **Im Bild:** Figuren zeigen 260 ms lang eine Zuck-Pose (in die Knie, Arme bzw. Waffe zur Deckung hoch).
- **Standhaft** (Schwertkämpfer, geplant) hebt das Anhalten für bis zu 7 Treffer auf.

## Sockel und Kerne

Wie die Karten im klassischen Vorbild. Jede Gegnerart hat einen Kern als seltenste Beute
(0,1 %, Bosse 0,5 %). Daten: `shared/src/cores.ts`, Namen und Sockel: `shared/src/items.ts`.

- **Sockel:** Ausrüstung aus Läden und Beute hat einen, Holzknüppel und Holzschild keinen, der
  Altknorrstab zwei. Ein Drop-Eintrag kann mehr vorgeben (`sockets` in `DropEntry`, höchstens 3);
  so sollen die Kanäle bekannte Waffen mit zwei oder drei Sockeln fallen lassen.
- **Einsetzen:** Doppelklick auf den Kern im Inventar, dann ein passendes Stück in den Taschen mit
  freiem Sockel anklicken, Rückfrage bestätigen. Für immer; der Server prüft alles (`socket`).
- **Name:** Der häufigste Kern gibt den Beinamen („Dolch des Dorns [2]“, zweimal: „Dolch des
  zweifachen Dorns [2]“), jeder weitere wird ein Eigenschaftswort davor („Stachliger Dolch des Dorns [3]“).
- **Händler:** jeder Sockel über den üblichen verdoppelt den Preis, Kerne zahlen sie dazu.
- **Wirkungen:** Werte, ATK, DEF, Max-HP/SP, FLEE, Krit; dazu mehr Schaden gegen eine Familie,
  weniger Schaden von einer Familie, Lebensraub und Schutz vor Gift und Bluten.
- **Rassen:** Jede Familie gehört zu einer Rasse (`shared/src/families.ts`): Insekten (Käfer, Raupen
  und Falter, Ameisen), Tiere (Ratten, Fledermäuse, Adler, Wölfe, Kröten,
  Echsen, Harpyien), Untote (Gerippe), Pflanzen und Pilze (Holzwesen,
  Pilzwesen), Formlose (Glibber, Irrlichter). Kerne wirken gegen eine Familie (`vsFamily`) oder Rasse (`vsRace`).
- **Zwei Sorten:** Die meisten Kerne geben Werte, manche stattdessen eine Fähigkeit (Adler, Wölfe,
  Ameisen). Der Server wertet sie in `coreStruck`, `coreFear`, `allyTick` und `playerAttack` aus.

| Familie | Kern | Passt in | Wirkung |
|---|---|---|---|
| Glibber | Glibberkern | Rüstung | VIT +1, Max. HP +40 |
| | Mooskern | Schild | DEF +1, Max. HP +60 |
| | Bachkern | Schuhe | AGI +1, FLEE +5 |
| | Urkern (Boss) | Rüstung | VIT +3, Max. HP +300 |
| Raupen | Raupenkern | Waffe | STR +1, ATK +3 |
| | Distelkern | Waffe | +15 % gegen Glibber |
| | Rostkern | Rüstung | DEF +2 |
| | Kokonkern | Umhang | DEF +1, −10 % von Raupen und Faltern |
| | Falterkern | Kopf | AGI +1, FLEE +3 |
| | Mutterkern (Boss) | Waffe | STR +2, ATK +10, +10 % gegen Raupen |
| Käfer | Kullerkern | Schuhe | AGI +1, Max. HP +40 |
| | Wälzerkern | Schild | DEF +1, VIT +1 |
| | Dornkern | Waffe | +15 % gegen Käfer |
| | Uralter Kern (Boss) | Rüstung | DEF +3, VIT +2, Max. HP +200 |
| | Kugelkern | Schild | −10 % von Käfern |
| | Panzerkern | Rüstung | DEF +1, VIT +2 |
| | Steinkern | Schild | DEF +3, AGI −1 |
| | Königskern (Boss) | Schild | DEF +3, Max. HP +250, −15 % von Käfern |
| Pilze | Sporlingskern | Kopf | INT +1, Max. SP +20 |
| | Hutlingskern | Kopf | DEF +1, VIT +1 |
| | Giftkern | Umhang | Gift und Bluten −50 % |
| | Leuchtkern | Accessoire | INT +1, DEX +1, Max. SP +30 |
| | Morchelkern | Waffe | 3 % Lebensraub |
| | Myzelkern (Boss) | Accessoire | INT +2, Max. SP +60, Gift −30 % |
| Holzwesen | Zweigkern | Schuhe | AGI +2 |
| | Eichelkern | Accessoire | LUK +2, Krit. +2 % |
| | Rindenkern | Schild | DEF +2, −10 % von Holzwesen |
| | Knorzkern | Umhang | VIT +1, FLEE +3 |
| | Herzholz (Boss) | Waffe | STR +2, ATK +10, +15 % gegen Holzwesen |
| Adler | Adlerkern (Felsadler) | Kopf | erster Schlag auf Unverletzte trifft immer, +50 % Schaden |
| | Sturmherz (Boss) | Schuhe | getroffen, 10 %: Böe stößt Gegner 2 Felder weg, 4 s lang 30 % schneller laufen, 8 s Pause |
| Wölfe | Wolfskern (Wüstenwolf) | Waffe | nach einem Sieg 6 s lang 20 % schneller zuschlagen, verlängerbar bis 18 s |
| | Mähnenherz (Boss) | Waffe | beim Treffen, 6 %: Gegner im Umkreis von 3 Feldern erstarren 2 s (Bosse nicht) |
| Ameisen | Ameisenkern (Soldatenameise) | Rüstung | 15 % des Nahkampfschadens gehen zurück |
| | Glutkern (Feuerameise) | Waffe | +10 % gegen alle Insekten |
| | Königinnenherz (Boss) | Accessoire | getroffen, 5 %: eine Soldatenameise kämpft 15 s mit |
| Kröten | Krötenkern | Rüstung | VIT +2, Max. HP +60 |
| | Unkenkern (Feuerunke) | Waffe | beim Treffen, 8 %: Gegner brennt 4 s, 24 HP/s |
| | Schlundherz (Boss) | Umhang | Angriff aus bis zu 4 Feldern zieht den Gegner heran, alle 8 s (Bosse nicht) |
| Irrlichter | Irrlichtkern | Accessoire | SP-Erholung +40 % |
| | Laternenkern (Moorlaterne) | Kopf | INT +1; Staub, Sporen und grelles Licht blenden nicht |
| Echsen | Geröllkern | Rüstung | DEF +2, VIT +1 |
| | Warankern (Kluftwaran) | Waffe | beim Treffen, 10 %: 60 % des Schadens an alle Gegner daneben |
| Gerippe | Klapperkern | Schild | ein tödlicher Treffer lässt einen mit 20 % HP stehen, alle 5 min |
| | Schützenkern (Knochenschütze) | Umhang | −20 % Schaden durch Würfe und Geschosse |
| Harpyien | Harpyienherz (Boss) | Schuhe | unter 30 % HP: Aufwind trägt 4 Felder weg, 5 s lang 40 % schneller laufen, 45 s Pause |
