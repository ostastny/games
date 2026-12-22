// Všechna data hry: prostředí, zvířata, stavby, ozdoby, úkoly a kvíz.
// Chceš něco přidat? Stačí nový řádek tady a obrázek v art/atlas.

const BIOMES = {
  sav: { name: 'Savana', cost: 5, level: 1, hint: 'suchá tráva', fence: 'wood' },
  jun: { name: 'Džungle', cost: 5, level: 1, hint: 'hustá zeleň', fence: 'bamboo' },
  ice: { name: 'Sníh', cost: 8, level: 2, hint: 'led a zima', fence: 'ice' },
  wat: { name: 'Jezírko', cost: 10, level: 3, hint: 'voda na koupání', fence: 'stone' },
};

// tiles = kolik políček potřebuje jedno zvíře, like = jak moc táhne návštěvníky
const ANIMALS = {
  zebra: { name: 'Zebra', acc: 'zebru', many: 'zebry', biome: 'sav', price: 80, tiles: 4, level: 1, like: 2, speed: 1.0,
    food: 'tráva a seno', facts: ['Každá zebra má jiné pruhy. Dvě stejné nenajdeš!', 'Zebry spí i ve stoje.'] },
  opice: { name: 'Opice', acc: 'opici', many: 'opice', biome: 'jun', price: 60, tiles: 3, level: 1, like: 2, speed: 1.3,
    food: 'ovoce a listy', facts: ['Opice si navzájem čistí srst. Tak se kamarádí.', 'Dlouhý ocas opicím pomáhá držet rovnováhu.'] },
  lev: { name: 'Lev', acc: 'lva', many: 'lvi', biome: 'sav', price: 260, tiles: 5, level: 2, like: 4, speed: 0.9,
    food: 'maso', facts: ['Lví řev je slyšet až 8 kilometrů daleko.', 'Velkou hřívu mají jen lví samci.'] },
  tucnak: { name: 'Tučňák', acc: 'tučňáka', many: 'tučňáci', biome: 'ice', price: 90, tiles: 2, level: 2, like: 2, speed: 0.7,
    food: 'ryby', facts: ['Tučňák je pták, ale neumí létat. Zato skvěle plave!', 'Tatínek tučňáka císařského hřeje vejce na nohou.'] },
  plamenak: { name: 'Plameňák', acc: 'plameňáka', many: 'plameňáci', biome: 'wat', price: 150, tiles: 2, level: 3, like: 2, speed: 0.7,
    food: 'řasy a drobní korýši', facts: ['Plameňák je růžový podle toho, co jí.', 'Plameňáci umí spát na jedné noze.'] },
  panda: { name: 'Panda', acc: 'pandu', many: 'pandy', biome: 'jun', price: 350, tiles: 4, level: 3, like: 4, speed: 0.6,
    food: 'bambus', facts: ['Panda žvýká bambus víc než 10 hodin denně.', 'Čerstvě narozená panda je menší než tvoje ruka.'] },
  zirafa: { name: 'Žirafa', acc: 'žirafu', many: 'žirafy', biome: 'sav', price: 450, tiles: 5, level: 4, like: 5, speed: 0.9,
    food: 'listy ze stromů', facts: ['Žirafa je nejvyšší zvíře na světě.', 'V krku má 7 obratlů. Stejně jako ty!'] },
  tygr: { name: 'Tygr', acc: 'tygra', many: 'tygři', biome: 'jun', price: 600, tiles: 5, level: 5, like: 5, speed: 1.0,
    food: 'maso', facts: ['Tygr je největší kočkovitá šelma.', 'Tygři na rozdíl od většiny koček rádi plavou.'] },
  hroch: { name: 'Hroch', acc: 'hrocha', many: 'hroši', biome: 'wat', price: 550, tiles: 4, level: 5, like: 4, speed: 0.5,
    food: 'tráva', facts: ['Hroch je ve vodě skoro celý den, aby se nespálil.', 'Hroch v hluboké vodě neplave, ale chodí po dně.'] },
  slon: { name: 'Slon', acc: 'slona', many: 'sloni', biome: 'sav', price: 900, tiles: 6, level: 6, like: 6, speed: 0.6,
    food: 'tráva, listy a ovoce', facts: ['Slon africký je největší zvíře na souši.', 'Slon chobotem dýchá, pije, sprchuje se i zdraví.'] },
  krokodyl: { name: 'Krokodýl', acc: 'krokodýla', many: 'krokodýli', biome: 'wat', price: 700, tiles: 4, level: 6, like: 4, speed: 0.5,
    food: 'ryby a maso', facts: ['Když krokodýlovi vypadne zub, naroste mu nový.', 'Pradávní krokodýli žili už v době dinosaurů.'] },
  medved: { name: 'Lední medvěd', acc: 'ledního medvěda', many: 'lední medvědi', biome: 'ice', price: 900, tiles: 5, level: 7, like: 6, speed: 0.7,
    food: 'ryby a maso', facts: ['Pod bílou srstí má lední medvěd černou kůži.', 'Lední medvěd a tučňák se v přírodě nikdy nepotkají. Každý žije na jiném konci světa.'] },
};

// w = velikost v políčkách, earn = kolik mincí nechá jeden návštěvník, care = údržba na den, junk = jaký odpadek po něm zbude
const SHOPS = {
  zmrzlina: { name: 'Zmrzlina', w: 2, price: 120, level: 1, earn: 3, care: 4, junk: 3, say: 'Mňam, zmrzlina!' },
  parek: { name: 'Párek v rohlíku', w: 2, price: 220, level: 2, earn: 4, care: 6, junk: 1, say: 'Ten párek voní!' },
  wc: { name: 'Záchody', w: 2, price: 150, level: 2, earn: 1, care: 3, say: 'Uf, konečně záchod!' },
  balonky: { name: 'Balónky', w: 1, price: 180, level: 3, earn: 3, care: 4, say: 'Chci ten červený balónek!' },
  veterina: { name: 'Veterina', w: 2, price: 400, level: 3, care: 10, vet: true, info: 'Léčí nemocná zvířata sama a zadarmo.' },
  suvenyry: { name: 'Plyšáci', w: 2, price: 450, level: 4, earn: 5, care: 8, say: 'Mami, koupíš mi plyšáka?' },
  kolotoc: { name: 'Kolotoč', w: 2, price: 900, level: 5, earn: 6, care: 14, say: 'Ještě jednou dokola!' },
  restaurace: { name: 'Restaurace', w: 2, price: 1300, level: 6, earn: 7, care: 18, junk: 2, say: 'Dáme si polévku!' },
  motyli: { name: 'Motýlí dům', w: 2, price: 1800, level: 7, earn: 7, care: 18, say: 'Sedl si mi motýl na nos!' },
  kolo: { name: 'Ruské kolo', w: 2, price: 2600, level: 8, earn: 9, care: 24, say: 'Vidím celou zoo!' },
};

// inside: true = může i do výběhu (zvířata mají radost)
const DECOR = {
  dub: { name: 'Dub', price: 15, level: 1, inside: true, plant: true },
  ker: { name: 'Keř', price: 8, level: 1, inside: true, plant: true },
  kytky: { name: 'Tulipány', price: 6, level: 1, inside: true, plant: true },
  kamen: { name: 'Kámen', price: 10, level: 1, inside: true, plant: true },
  akacie: { name: 'Akácie', price: 20, level: 1, inside: true, plant: true },
  palma: { name: 'Palma', price: 20, level: 1, inside: true, plant: true },
  kapradi: { name: 'Kapradí', price: 10, level: 1, inside: true, plant: true },
  bambus: { name: 'Bambus', price: 15, level: 2, inside: true, plant: true },
  borovice: { name: 'Zasněžený smrk', price: 20, level: 2, inside: true, plant: true },
  led: { name: 'Ledová kra', price: 15, level: 2, inside: true, plant: true },
  rakos: { name: 'Rákos', price: 12, level: 3, inside: true, plant: true },
  tresen: { name: 'Třešeň', price: 35, level: 3, inside: true, plant: true },
  krmelec: { name: 'Krmelec', price: 60, level: 2, inside: true, feeder: true },
  bouda: { name: 'Bouda', price: 50, level: 2, inside: true, plant: true },
  lavicka: { name: 'Lavička', price: 15, level: 1 },
  lampa: { name: 'Lampa', price: 20, level: 1, glow: true },
  kos: { name: 'Koš', price: 10, level: 1 },
  cedule: { name: 'Cedule', price: 15, level: 1 },
  stolek: { name: 'Stolek', price: 30, level: 2 },
  vlajky: { name: 'Vlaječky', price: 25, level: 2 },
  houpacka: { name: 'Houpačka', price: 90, level: 3 },
  slonkere: { name: 'Slon z keře', price: 120, level: 3 },
  skluzavka: { name: 'Skluzavka', price: 200, level: 4 },
  kasna: { name: 'Kašna', price: 300, level: 4 },
  socha: { name: 'Zlatý lev', price: 900, level: 6 },
};

// Kolik srdíček je potřeba na úroveň 2, 3, 4 ...
const LEVELS = [0, 15, 45, 100, 200, 360, 600, 950, 1500, 2300];

const NAMES = ['Bobík', 'Míša', 'Žofka', 'Matylda', 'Ferda', 'Bertík', 'Lentilka', 'Kulička', 'Pepino', 'Rozárka', 'Fík', 'Ťapka', 'Čenda', 'Bublina', 'Kiki', 'Max', 'Luna', 'Amálka', 'Tonda', 'Šmudla', 'Puntík', 'Karamela', 'Hugo', 'Bára', 'Oříšek', 'Vločka', 'Ronja', 'Šiška', 'Knedlík', 'Papája', 'Zuzu', 'Mango'];

// Úkoly od ošetřovatelky Emy. id se ukládá, neměnit. n = cíl, get(S) = kolik už je hotovo.
const QUESTS = [
  { id: 'cesta', t: 'Ahoj, já jsem Ema! Prodluž cestu od brány.', s: 'Polož 6 dlaždic cesty', n: 6, tab: 'cesta', coins: 20, get: s => s.stats.path },
  { id: 'vybeh', t: 'Paráda! Zvířata potřebují domov. Táhni prstem nebo myší.', s: 'Postav výběh', n: 1, tab: 'vybeh', coins: 40, get: s => s.encl.length },
  { id: 'zvire', t: 'Výběh je prázdný. Koho tam pustíme?', s: 'Pusť do výběhu zvíře', n: 1, tab: 'zvirata', coins: 40, get: s => s.animals.length },
  { id: 'par', t: 'Samotnému je smutno. Přidej mu kamaráda!', s: 'Měj 2 stejná zvířata spolu', n: 2, tab: 'zvirata', coins: 50, get: s => bestPair(s) },
  { id: 'krmeni', t: 'Vidíš bublinu s miskou? Někdo má hlad!', s: 'Nakrm zvíře klepnutím', n: 1, coins: 30, get: s => s.stats.fed },
  { id: 'zelen', t: 'Zvířata mají ráda zeleň. Zasaď jim něco do výběhu.', s: 'Dej do výběhů 3 rostliny nebo kameny', n: 3, tab: 'ozdoby', coins: 40, get: s => s.objs.filter(o => o.e && DECOR[o.k]?.plant).length },
  { id: 'zmrzlina', t: 'Lidé dostali chuť na zmrzlinu.', s: 'Postav zmrzlinu vedle cesty', n: 1, tab: 'obchody', coins: 60, get: s => s.objs.filter(o => o.k === 'zmrzlina' && touchesPath(o)).length },
  { id: 'hovinka', t: 'Fuj, hovínko! Klepni na něj a je uklizeno.', s: 'Ukliď 3 hovínka', n: 3, coins: 40, get: s => s.stats.poop },
  { id: 'kose', t: 'Lidé odhazují odpadky! Koš u cesty pomůže všem okolo.', s: 'Postav 2 koše', n: 2, tab: 'ozdoby', coins: 40, get: s => s.objs.filter(o => o.k === 'kos').length },
  { id: 'odpadky', t: 'Co už leží na zemi, musíme sebrat. Klepni na to nebo přejeď.', s: 'Seber 5 odpadků', n: 5, coins: 50, get: s => s.stats.litter },
  { id: 'druhy2', t: 'V zoo má být víc druhů zvířat.', s: 'Měj 2 druhy zvířat', n: 2, tab: 'zvirata', coins: 60, get: s => kindsOf(s) },
  { id: 'lavicka', t: 'Návštěvníci chtějí sedět a vidět na cestu.', s: 'Postav lavičku a lampu', n: 2, tab: 'ozdoby', coins: 40, get: s => ['lavicka', 'lampa'].filter(k => s.objs.some(o => o.k === k)).length },
  { id: 'kviz', t: 'Děti se pořád na něco ptají. Klepni na otazník!', s: 'Odpověz správně na 2 otázky', n: 2, coins: 50, get: s => s.stats.quiz },
  { id: 'rust', t: 'Výběh je malý? Postav další kousek hned vedle a spoj je.', s: 'Zvětši nějaký výběh', n: 1, tab: 'vybeh', coins: 60, get: s => s.stats.merge },
  { id: 'lek', t: 'Zvířata můžou onemocnět. Nemocné pozelená a má teploměr.', s: 'Vyleč nemocné zvíře', n: 1, coins: 60, get: s => s.stats.healed },
  { id: 'tucnaci', t: 'Zima je bezva! Postav sníh a pusť tam tučňáky.', s: 'Měj 3 tučňáky', n: 3, tab: 'zvirata', coins: 80, get: s => s.animals.filter(a => a.k === 'tucnak').length },
  { id: 'stehovani', t: 'Klepni na zvíře a dej Přestěhovat. Potřebuješ druhý výběh se stejnou krajinou.', s: 'Přestěhuj zvíře jinam', n: 1, coins: 60, get: s => s.stats.moved },
  { id: 'spokojene', t: 'Zkus, ať je některé zvíře úplně spokojené. Klepni na něj a uvidíš, co mu chybí.', s: 'Měj 1 zvíře s 5 srdíčky', n: 1, coins: 80, get: s => s.animals.filter(a => a.h >= 5).length },
  { id: 'les', t: 'Potřebujeme víc místa. Klepni na ceduli v lese.', s: 'Kup kus lesa', n: 1, coins: 100, get: s => s.land.filter(Boolean).length > 3 ? 1 : 0 },
  { id: 'chyt', t: 'Někdy zvíře uteče! Klepej na něj, dokud ho nechytíš do sítě.', s: 'Chyť uprchlíka', n: 1, coins: 80, get: s => s.stats.caught },
  { id: 'lide', t: 'Už se o nás mluví! Přilákej víc lidí.', s: 'Měj v zoo 12 návštěvníků', n: 12, coins: 80, get: s => s.visitors.length },
  { id: 'mlade', t: 'Když jsou dvě zvířata šťastná, může se narodit mládě.', s: 'Dočkej se mláděte', n: 1, coins: 120, get: s => s.stats.babies },
  { id: 'veterina', t: 'S veterinou se zvířata uzdraví sama a míň stůňou.', s: 'Postav veterinu', n: 1, tab: 'obchody', coins: 150, get: s => s.objs.filter(o => o.k === 'veterina').length },
  { id: 'druhy6', t: 'Jsi skvělý stavitel! Sbíráme dál.', s: 'Měj 6 druhů zvířat', n: 6, tab: 'zvirata', coins: 200, get: s => kindsOf(s) },
  { id: 'kolotoc', t: 'Kolotoč! Kolotoč! Kolotoč!', s: 'Postav kolotoč', n: 1, tab: 'obchody', coins: 200, get: s => s.objs.filter(o => o.k === 'kolotoc').length },
  { id: 'druhy9', t: 'Zvládneme velkou zoo?', s: 'Měj 9 druhů zvířat', n: 9, tab: 'zvirata', coins: 400, get: s => kindsOf(s) },
  { id: 'kolo', t: 'Z ruského kola bude vidět celá zoo!', s: 'Postav ruské kolo', n: 1, tab: 'obchody', coins: 400, get: s => s.objs.filter(o => o.k === 'kolo').length },
  { id: 'druhy12', t: 'Poslední velký úkol. Všechna zvířata!', s: 'Měj všech 12 druhů zvířat', n: 12, tab: 'zvirata', coins: 1000, get: s => kindsOf(s) },
];
const curQ = () => QUESTS.find(q => !S.done.includes(q.id));

// Kvíz: první odpověď je správná, hra je zamíchá.
const QUIZ = [
  ['zebra', 'Mají dvě zebry stejné pruhy?', 'Ne, každá má jiné', 'Ano, všechny stejné', 'Jen sourozenci'],
  ['', 'Které zvíře je nejvyšší na světě?', 'Žirafa', 'Slon', 'Lední medvěd'],
  ['tucnak', 'Co tučňák neumí?', 'Létat', 'Plavat', 'Chodit'],
  ['panda', 'Co má panda nejradši?', 'Bambus', 'Ryby', 'Zmrzlinu'],
  ['lev', 'Kdo má velkou hřívu?', 'Lev samec', 'Lvice', 'Lvíče'],
  ['slon', 'K čemu slon používá chobot?', 'Dýchá s ním i pije', 'Jen na ozdobu', 'Slyší s ním'],
  ['medved', 'Jakou barvu má kůže ledního medvěda?', 'Černou', 'Bílou', 'Růžovou'],
  ['plamenak', 'Proč je plameňák růžový?', 'Podle toho, co jí', 'Protože se stydí', 'Od sluníčka'],
  ['krokodyl', 'Co se stane, když krokodýlovi vypadne zub?', 'Naroste nový', 'Zůstane díra', 'Přestane jíst'],
  ['tygr', 'Umí tygr plavat?', 'Ano, a baví ho to', 'Ne, bojí se vody', 'Jen mládě'],
  ['hroch', 'Proč je hroch pořád ve vodě?', 'Aby se nespálil', 'Hledá poklad', 'Schovává se před rybami'],
  ['zirafa', 'Kolik krčních obratlů má žirafa?', '7 jako člověk', '50', '100'],
  ['tucnak', 'Potká v přírodě lední medvěd tučňáka?', 'Ne, žijí každý jinde', 'Ano, každý den', 'Jen v létě'],
  ['lev', 'Jak daleko je slyšet lví řev?', 'Až 8 kilometrů', '10 metrů', 'Až na Měsíc'],
  ['opice', 'Proč si opice čistí srst navzájem?', 'Tak se kamarádí', 'Hledají bonbony', 'Je jim zima'],
  ['tucnak', 'Je tučňák pták?', 'Ano', 'Ne, je to ryba', 'Ne, je to savec'],
  ['', 'Které zvíře je největší na souši?', 'Slon africký', 'Hroch', 'Tygr'],
  ['zebra', 'Máš 3 zebry a přijdou další 4. Kolik jich je?', '7', '6', '8'],
  ['tucnak', 'Pět tučňáků dostane po 2 rybách. Kolik ryb potřebuješ?', '10', '7', '12'],
  ['slon', 'Kolik nohou mají 3 sloni dohromady?', '12', '9', '16'],
  ['opice', 'Opice měla 15 banánů a 6 snědla. Kolik jí zbylo?', '9', '8', '11'],
  ['plamenak', 'Čtyři plameňáci stojí každý na jedné noze. Kolik nohou je na zemi?', '4', '8', '2'],
  ['panda', 'Kde žijí pandy v přírodě?', 'V Číně', 'V Africe', 'Na severním pólu'],
  ['krokodyl', 'Krokodýl je…', 'plaz', 'ryba', 'obojživelník'],
];

const SAY = {
  hi: ['Ahoj!', 'Tady je krásně!', 'Mám rád zoo!', 'Co je tam vzadu?', 'Půjdeme se podívat dál?'],
  dirty: ['Je tu nepořádek!', 'Kam mám hodit papírek?', 'Fuj, samé odpadky.'],
  empty: ['A kde jsou zvířata?', 'Těším se na zvířátka!'],
  hungry: ['Dal bych si něco dobrého.', 'Nemají tu zmrzlinu?'],
};
