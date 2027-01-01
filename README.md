# Click-o-mat — Point-and-Click Adventure Engine (Phaser 4)

A SCUMM-style point-and-click adventure engine — everything you need to build
something in the spirit of *Day of the Tentacle*. Written in TypeScript on
[Phaser 4](https://phaser.io/), with a small data-driven content layer so you
describe rooms, items, and dialog as plain objects rather than wiring up scenes
by hand.

The repo ships with a short, fully playable demo ("Ned the Tentacle") that
exercises every feature. Its art is **SVG vector art written in code** — a
cartoon look with crooked, ink-outlined shapes, cel shading and a paper-grain
finish, in the spirit of *Day of the Tentacle* and *Return to Monkey Island* —
rasterized in the browser at runtime, and its sound is synthesized. Apart from
a few PNGs that exercise the image pipeline (themselves rendered from SVG
sources), the whole thing is code.

Next to the demo lives the start of an actual adventure, **„Folge dem Bass“**
(German, `src/goa/`): you wake up on the sofa of a **dorm kitchen** the afternoon
after a party, locked in (the door has lost its handle), and leave by the fire
brigade's ladder from the balcony; you get off the bus on the **Neckarbrücke** in Tübingen with
nothing but a two-euro coin, need the password for tonight's Goa party from Ali in
the **Picasso** basement bar (past the Epplehaus and a döner stand), find the way
into the forest closed for tree felling, and go up into the **Hölderlinturm** — a cut-open doll's house — where a
Rössler attractor throws the picture between three time layers (hand-painted,
1987 pixels, a black-and-white 1930s cartoon reel).

The third game, **„Just Add Water!“** (`src/english/`), is an adventure **in
English for beginners** — children in their first year of English (5th grade
in a German Gymnasium), written with the words they already know. A **DE**
button (or the G key) shows the German of every line, name, verb and choice
under the English. Kit Plum has to give a talk at school today, *"My favourite
animal. Bring a photo."* — and has no photo, but overnight Grandpa's
Grow-a-Pet capsule turned into a baby elephant the size of a hamster. Five
chapters in twelve rooms take the two from there to their goodbye.

The page opens on a **start page** (in German) with a card for each of the two
adventures and a small link to the demo; `?game=goa` / `?game=english` /
`?game=demo` open one directly, and every title screen has a link back.

### ▶ [Play in your browser](https://timosachsenberg.github.io/click-o-mat/)

[![Just Add Water!](public/vorschau/english.jpg)](https://timosachsenberg.github.io/click-o-mat/?game=english)

[![Folge dem Bass](public/vorschau/goa.jpg)](https://timosachsenberg.github.io/click-o-mat/?game=goa)

And the engine's demo:

[![the lab room](docs/screenshot.jpg)](https://timosachsenberg.github.io/click-o-mat/?game=demo)

---

## Getting started

### Requirements

- **Node.js 18 or newer** (developed on Node 24). Check with `node --version`.
- npm (bundled with Node). No global installs needed.

### 1. Install dependencies

```bash
npm install
```

This pulls in Phaser 4, Vite, and TypeScript into `node_modules/` (git-ignored).

### 2. Start the dev server

```bash
npm run dev
```

Vite prints a local URL — open it in your browser:

```
  ➜  Local:   http://localhost:5173/
```

The server hot-reloads: edit any file under `src/` and the game refreshes
automatically. Stop it with `Ctrl-C`.

> **On WSL / a VM?** If `localhost` doesn't resolve from your Windows browser,
> run `npm run dev -- --host` and use the printed **Network** URL
> (e.g. `http://172.22.x.x:5173/`) instead.

### 3. Build for production

```bash
npm run build     # type-checks with tsc, then bundles to dist/
npm run preview   # serve the built dist/ locally to sanity-check it
```

`dist/` is a static site — drop it on any static host (GitHub Pages, Netlify,
S3, itch.io, …). `vite.config.ts` sets `base: './'` so it works from any
subpath.

### Renderer choice (and the WebGL black-box bug)

Some GPU/driver combinations corrupt the alpha channel of canvas-generated
WebGL textures, so sprites render inside opaque black rectangles — and on
real hardware this can happen in the draw path, where no boot-time probe can
detect it. Since every texture in the demo is canvas-generated, the game
defaults to Phaser's **Canvas renderer**, which is immune and easily fast
enough at this resolution (`src/engine/renderCompat.ts`). Append
`?renderer=webgl` to the URL to opt into WebGL on hardware you trust
(canvas-texture uploads are hardened there too), or `?renderer=auto` for
Phaser's own WebGL-first detection.

### Controls

| Action | Input |
| --- | --- |
| Walk | **Left-click** the floor |
| Run | **Double-click** while walking (fast walk — triggers still fire) |
| Smart action | **Left-click a hotspot** with no verb selected: performs its default (open the door, pick the thing up, talk) |
| Perform a specific verb | **Left-click a verb** (or hotkeys **Q W E / A S D / Z X C**), then click the target |
| Default verb, explicitly | **Right-click** a hotspot |
| Reveal hotspots | Hold **Tab** — name labels over everything interactive on screen |
| Use / combine items | **Click an inventory item** to arm it, then click a hotspot ("Use X with…") or another item (combine); **right-click an item** to look at it; **mouse wheel** pages the inventory |
| Choose a dialog line | **Click** the line; long menus paginate (**"▾ More choices"** or mouse wheel) |
| Skip a speech line | **Click** anywhere in the room or on the verb/inventory band during a scene or dialog, or press **.** or **Space** (the keys also clear background chatter while you have control; a held key skips one line, and a click or key in a line's first 0.3 s doesn't skip it, so a double-click skips one line — and a click within 0.3 s of a line going, skipped or timed out, doesn't act, nor does one in dialog choices' first 0.3 s or right after a pick, so it can't pick a choice or walk off unseen) |
| Text waits for a click | Drag the **text speed** slider all the way left, onto its **▼** stop: a scene's lines stay up until skipped, a **▼** blinks beside them |
| Quick save / load | **F5** / **F9** (the QUICK slot) |
| Save slots | **⚙ options menu**: 4 slots showing room + time; Save/Load/✕ per slot, with inline confirmation before overwriting or deleting |
| Skip a cutscene | **Esc** (fast-forwards to the end; stops at dialog choices) |
| Options menu | **⚙ button** (top-right): volume and text speed sliders (the text speed's left stop: text waits for a click), mute, save slots — **Esc** closes |
| German help (language games) | **DE** button next to ⚙, or **G** (or its row in the options menu) |
| Mute / unmute audio | **M**, or the 🔊 button (top-right) |
| Debug overlay | **F1** (draws walk area, obstacles, hotspots) |
| Jump to a scene (developers) | add **`?dev`** to the URL: a **DEV** button (or **F4**) lists the scenes — see [Developer mode](#developer-mode-jump-to-any-scene) |

### Playing the adventure („Folge dem Bass“)

You wake up on the sofa of a dorm kitchen up on Waldhäuser Ost, the afternoon
after a kitchen party, with a hangover and a two-euro coin in your pocket.
Somewhere in the forest there's a Goa party tonight — and you don't know where.
Later you get off the bus on the **Neckarbrücke** in Tübingen, at sunset.

The options menu (⚙) has a **mode switch**: *Normal* (the default — few, subtle
hints) or *Einfach* (characters spell out much more).

<details><summary>Solution</summary>

**Out of the kitchen (the Wohnheimküche).** The room is wider than the screen
and scrolls: the kitchen, then the balcony door and the balcony, seven floors
up. The door to the corridor has lost its handle — there's no way out that way.

1. You need coffee. The coffee machine's pot is missing: it's on the kitchen
   table, used as last night's punch bowl. **Take the coffee pot**.
2. **Use it with the sink** — the punch goes, the pot is rinsed.
3. **Use the empty pot with the coffee machine**: the last load of coffee
   brews. (Drink it — *use* it in hand — and it's far too hot.)
4. The **freezer** is iced shut, a frozen pizza inside — nobody ever
   defrosts it. **Use the hot coffee with the freezer**: the ice melts,
   **open it** (or take) for the pizza.
5. **Use the pizza with the oven** — highest setting. While it bakes you sit
   down on the sofa — and fall asleep.
6. An hour later: smoke, a siren, blue light. The fire brigade's turntable
   ladder leans on the balcony. Walk out onto the balcony and **use the
   ladder** (talk to the fire fighter first if you like): down you go, and
   on by bus.

**The password (the Picasso).** From the bridge, the left end leads to the
**Epplehaus** (Flaschenfloh, the bottle collector; pigeons everywhere), its left
side to the **döner stand** (it smells good — and it takes stamp cards), and the stairs there
down into the **Picasso**, Ali's basement bar. Ali knows where the party is — but
the only other guest, a retired cop known as *der Partykiller*, is listening, and
Ali won't talk while he does. (Mind the Wilde Hilde, dancing in front of the DJ
booth: get too close and she grabs.)

1. Talk to **Ali** about the Goa — he points at the Partykiller.
2. Order a drink: Red Cow? *Aus.* Flying Pony? *Auch aus.* **Magic Woman**?
   *Die haben wir* — your last two euros, deposit included. (Hand it back
   full and Ali winks: *trink aus, die Energie brauchst du später noch*.)
3. **Use the Magic Woman** to drink it, then **give the empty can** to Ali:
   he pays the deposit with a 25-cent coin.
4. **Use the coin with the jukebox**. It gets stuck — the credit stays for
   good. Pick **„Noch einen auf die Gemütlichkeit“** (the other three songs
   are harmless).
5. During the refrain (the lyrics show across the top of the screen) Ali
   turns to the jukebox and sings, the Partykiller shuts his eyes and gropes
   for a glass: **pick up Ali's ouzo** and **use it with the counter in front
   of the Partykiller**. On the next *Trink!* he downs it and pushes the glass
   back; Ali refills it after the refrain. Outside the refrain you get caught
   (no harm done).
6. Three refrains, three ouzos: *Trink!* — *Trinkytrinky* — *Und jetzt
   tanzt!* He dances (traffic duty, then the disco finger) and falls asleep.
7. Ask Ali again: the password is **Chakabunga**.
8. **Sit on the Zocker-Hocker**, the rickety bar stool in front of the slot
   machines (any time): it collapses under you. **Take the worm-eaten leg**
   from the debris.

**The cap (the Neckarbrücke).** A Stocherkahn full of Burschenschaftler comes
down the river every few seconds and turns in front of the bridge. When one is
close enough, **use the chair leg with the punt**: the woodworms eat through it
in no time and the crew goes down with it (the Neckar is only waist-deep). Only
a **cap** floats away — to the jetty at the **Hölderlinturm**. Walk there along
the Neckarfront (round the corner house at the right end of the bridge, then
along the top of the quay wall) and take the cap.

**The forest is closed.** Past the corner house at the bridge's right end you reach the **edge of the
forest**: the Goa's lights pulse behind the trees and you can hear the bass — but
the path is closed for *Baumfällarbeiten*. Two things lying around look like a
way past the barrier, and neither is: the **pogo stick** in the Picasso (you
crash into the barrier) and the **heart balloon** at the Epplehaus (a pigeon
pecks it).

**The Hölderlinturm.** The way into the forest is closed for tree felling, so the only way to the Goa is through Otto R.'s wormhole in the
tower. The tower's door at the end of the promenade (its own close-up scene) is locked: Otto R. answers on the intercom — a piece of 1987 in the wall, the one thing that still reaches into his time layer — and wants the password.

- The bowl on Ali's counter is full of **pretzel crumbs**, but by hand they
  trickle through your fingers: **use the cap with the bowl** (the
  Burschenschaftler's cap from the punt) and you've got a crumb bag. The
  other caps around won't do, and each says why: your own beanie is knitted,
  Flaschenfloh's bobble hat is where he keeps his deposit slips (ask him to
  lend it), and the Partykiller's is a police cap.
- Flaschenfloh at the Epplehaus has two worries: his own stomach first, then
  his pigeons. On the bridge, by the street lamp, lies a **full stamp card**
  from the döner stand: **give it to the döner man** for a free **döner** and
  **give the döner to Flaschenfloh**. (Crumbs before that? *Erst ich, dann die
  Tauben.*)
- Then **give him the cap full of crumbs**. He feeds the pigeons —
  *„Put, put, put!“* — and one of them starts parroting **„Put put“**. He
  keeps the cap as a feed bag.
- Say „Put put?“ yourself at the intercom: *hört sich gut an, aber der Klang
  der Stimme passt irgendwie nicht.*
- While the parroting pigeon is busy with the crumbs, **pick it up**, and
  **use it with the tower**: it says the password in exactly the right voice,
  the door opens and the pigeon flies home.

The tower is shown as a doll's house, its front wall cut away:
upstairs the Turmstube with Hölderlin's desk, a sofa and his bed (the door
opens onto it), downstairs the vaulted cellar at the river's level, joined
by stairs. In the Turmstube stands Otto R.'s **Rössler attractor**. *Use* (or *push*) it
to throw the whole picture into the next time layer, *pull* it to go back:
hand-painted → **1987** (sixteen colours, chunky pixels) → a **1930s cartoon reel**
(black and white, film grain, furniture with pie eyes) → hand-painted.
The first time the picture turns to the cartoon reel, a cartoon mouse pops
out by the door with a squeak, rolls up its mouse hole, carries it across and
sticks it on the wall next to the attractor: cartoon physics, shown before
you need it. In that
layer the furniture with pie eyes talks back: the sofa, the barrels (a
singing trio whose verses hint at the next step) and the attractor's pedestal.

1. Turn the attractor once: in 1987 **Otto R.**, chaos researcher, is stuck in
   the cellar on his own strange attractor. Talk to him: the door is only
   painted in his layer, he needs a hole in the wall — where his graffiti on
   the cellar wall says **PUT PUT** (in the pixel layer it reads like a
   text-parser prompt, and an arrow points at a dashed arch). There's a black
   hole under the rug upstairs, he says.
2. **Pull the rug** in front of the sofa (any layer): it rolls up off a black hole.
3. In 1987 the hole is part of the floor; in the hand-painted layer it would
   take *you*. Turn on to the **cartoon reel**: cartoon physics — its edge curls up like a
   pancake. **Pick up the portable hole**.
4. Back to **1987** (pull the attractor) and **use the hole with PUT PUT**.
   Otto walks out through the wall and leaves you his **Taschen-Attraktor**
   (which hums along to the bass on the way to the forest). Putting the hole
   up in another layer doesn't help him — he's only in 1987.
5. Once Otto is out, the hole in the wall is just a hole again — and in the
   **cartoon** layer it peels off like a sticker. **Take it**, then **use the
   hole with the Taschen-Attraktor**: the spiral circles the black hole and
   you get a **Wurmloch-Paar** — two ends, one tunnel. Take it to the **edge
   of the forest** and **use it on the barrier**: one end flies over towards
   the lights, the other stands beside the barrier. **Step into the portal**
   and you fall out in the **middle of the Goa's dance floor** — a stage with
   a huge mandala, a canopy of blacklight threads, giant glowing mushrooms,
   lasers, and dancers everywhere. Whatever you no longer need is lost on the
   way. The **bouncer** — a Goazwerg in a felt sauna hat — comes over from the
   gate and wants the password anyway. He offers no help: you pick it from
   words that sound alike (Cowabunga, Chakalaka, Tschakabumm …), and
   **Chakabunga** is only among them once Ali has told you. Say it and you
   may stay. With a wrong word, or without the password — the portal lets you
   through either way — you're thrown out to the **Goa's entrance**, where Flaschenfloh is collecting
   empties: slide back down to the forest's edge, get the password from Ali
   (the wormhole leaves you the coin, or what has become of it, until you
   know it; Flaschenfloh, who commutes between the gate and his trolley, is
   back at the Epplehaus with a word on whom to ask), and jump again or say
   it at the gate. **Use the dance floor** — to be continued. The portal stays open
   both ways.

</details>

The music is old meets new — warm analog bass and drums under chiptune
melodies: the bridge, the Epplehaus, the Picasso, the tower and the Goa play
songs rendered from code (`node tools/gen-music.mjs` → `public/audio/`), the
forest's distant bass, the tower's other two time layers and the jukebox stay
generated live.

The scenes are alive beyond the riddles: the Plenum votes behind a lit window of
the Epplehaus, a swan patrols the Neckar under hunting swallows, the Picasso's
neon has a loose contact, an owl watches the forestry barrier, and Hölderlin's
portrait changes with the tower's time layers. Each outdoor room also carries a
`light` layer — a flat tint at `Layer.FRONT` — so the figures take on the colour
of the dusk or the night.

### Playing the English game („Just Add Water!“)

A short adventure in English for children in their first year of English.
Kit Plum, 11, lives in London and gives her English talk today: *"My favourite
animal. Talk in class. Bring a photo."* She hasn't got a photo — but last
night she dropped Grandpa's present, a magic capsule (**Grow-a-Pet**: *"Just
add water. Don't add MORE water!"*), into her glass of water, and this morning a
baby elephant as small as a hamster sits among the toy elephants on her
shelf. Chapter 1, *"A Very Small Problem"*, has five scenes: Kit's bedroom,
the kitchen, the market, the school canteen and the classroom.

Chapter 2, *"A Very Big Problem"*, follows straight on (a save from the end of
chapter 1 continues into it): one drop of water too much, and Peanut is as big
as a bus. He sits in the canal lock behind the Underground station, Mrs Twigg
on his head, and drinks the canal. Grandpa's **SMALL-AGAIN** capsule is "in
my old box, in your attic" — but Kit's bedroom *is* the attic; behind a hatch
in its ceiling lies the family's old attic. Kit and Wanda, the new girl (her
mouse **Number Seven** on her head), go back through the classroom, the
market, the kitchen and Kit's bedroom, up into **the old attic** and down to
**the canal**: seven rooms in all. **Talk to Wanda** and ask *"What now,
Wanda?"* to hear the next step; Kit's **phone** now calls Grandpa, Mum, Dad
and, once Kit has seen the canal, the school.

Chapter 3, *"A Very Loud Problem"*, starts at the hatch of the evening attic
after TO BE CONTINUED… (a save from the end of chapter 2 continues there):
five days later, on Saturday morning, one of Grandpa's capsules in the drip
bucket has grown into a giant singing flower that fills the attic and sings
*"La la la!"* all day, so loudly that all London hears it. Its card says that
only a whole song with an end puts it to sleep — Dad's old song, from his
band **The Singing Vikings**. Kit gets the band back together: Dad (in the
shower, as always), Mr Bellows (the band's singer, with no voice and no hair
today) and Mrs Twigg (who wrote the words, and jogs along the canal on
Saturdays), and at twelve o'clock they play on **the roof**. The rooms are the
attic, Kit's bedroom, the kitchen, the market and the canal again, and the new
roof: eight rooms in all. Until Wanda rings at the kitchen door, the attic's
talking **cuckoo clock** gives the hints ("What now?").

Chapter 4, *"A Very Small Grandpa"*, starts on the roof after TO BE
CONTINUED…: **open the round window** (a save from the end of chapter 3
continues there). Monday, four o'clock, rain, and a parcel from India with air
holes on Kit's desk. In it is Grandpa, back from India and **tiny**: his new
capsule, FLY-SMALL (small people fly for free). A moment after "SURPRISE!"
he bounces off Kit's bed into the dark under it, and Kit's phone goes with
him. To be big again he must hold the last big capsule of his attic
tin, **GROW-A-PET XXL**, while exactly ONE drop of water falls on it. But the
attic mice have the capsule: it is the ball of their football final in Mouse
Town. And there is only ONE good drop: on a leaf of the plant in the kitchen.
Grandma stands right under it, with her headphones on and a full watering can.
Kit is too big for under the bed and for Mouse Town, so this time the player
plays **three characters**: **Kit** (only she speaks English, reads and
phones), **Peanut** (he fits under the bed and can TOOT) and, from the middle
of the chapter, **Number Seven**, Wanda's mouse (he goes through mouse holes
and climbs). Their pictures are top left: **click a picture** or press **1**,
**2** or **3** to play that character; the others wait where they are (only
Kit steps aside if she stands in the animals' way). A click on **your own
picture** asks for a hint. The rooms are Kit's bedroom, the old attic and the
kitchen again, and two new ones, **under the bed** and **Mouse Town**: five
rooms (the roof is only the way in). Peanut toots and Seven squeaks, with what
they mean in brackets: *"Toot! (BEHIND the teddy!)"*.
Once Wanda has come, *"What now, Wanda?"* gives the next step; *"What now,
Grandpa?"* asks Grandpa on Peanut's back, and in the attic the cuckoo clock
calls who acts next (*"CUCKOO! … MOUSE!"*).

Chapter 5, *"A Very Mixed-Up Goodbye"*, is the last one. It starts in the
kitchen after the party: **use the stairs** (a save from the end of chapter 4
continues there). Tuesday, eight o'clock: the plant from the roof has grown all
over London, it is on TV with its biggest flower on **Big Ben**, and Mrs Twigg
rings at the door, for today is the class trip — to Big Ben. The flowers are
awake now, and they sneeze. **ACHOO!** — and two who stand near have **swapped
bodies**: Mrs Twigg sits in Peanut, and Peanut in Mrs Twigg. A tickle with
Grandma's **duster** makes a flower sneeze again and changes them back (or
round once more). The rule to play by: *what you can do depends on the
**body**, what you know on the **head** in it*. An elephant's trunk can write,
but only a teacher knows the numbers; whoever sits in an animal can only toot
or squeak (the brackets say what it means), and Peanut in a human body only
says what he has heard. A small **badge** over a swapped figure and on its
picture shows who is inside, and its name says so, too (*Mrs Twigg
(Peanut)*). The team changes on the way: Kit with Peanut and Mrs Twigg, then
with Dad and Number Seven, then with Peanut. The rooms are the kitchen, the
classroom, the canal and Kit's bedroom again, and two new ones, **Big Ben's
square** and **the clock room**: six rooms. *"What now, Wanda?"* gives the
next step; in the evening at the canal Grandpa does. At the end somebody very
big comes for Peanut.

- **German help:** the **DE** button next to the options gear (or the G key, or
  the options panel) shows the German under every English text — speech, the
  sentence line, verbs, dialog choices, toasts and title cards. It is off by
  default and remembered.
- **Easy mode** (options ⚙, the row *Hints · Tipps*): Kit says much more clearly
  what to do next.
- **More than one character** (chapters 4 and 5): a click on another picture
  top left, the keys (in chapter 4 **1** Kit, **2** Peanut and **3** Number
  Seven), or a click on a
  team member in the same room switches to them, into their room if they are
  somewhere else, also while the character is still walking. Each has their
  own things: **Give** an item to a team member in the same room. A click on
  your own picture asks for a hint: the character's own idea if it is their
  turn, else who can do it (*"Peanut can do it! Press 2."*) and a toast
  **"Next: …"** that says who and where (*Next: Seven, in Mouse Town*). A
  toast also comes with every switch into another room (*Next: YOU!* if it is
  that character's turn), and after 40 seconds without a click (25 in easy
  mode) the character says the hint by itself. In chapter 5 the team has two or
  three members, and the keys count the pictures from the top (**1** is always
  Kit's body). A swap changes who is in a body, not the pictures: look at the
  badge. **Use the duster with a flower** that is awake as often as you like,
  nothing gets lost by it. Whoever leaves the team gives their things to Kit.
- **Time to read:** lines stay up about three times as long as in the other
  games (about five letters a second at the default text speed, a bit over
  three and a half at the slowest; the German under a line gets less extra
  time, it is the children's own language). Once a character has said a line, a steady
  **▼** beside it shows that a click goes on (a timed title card shows a
  blinking one once its scripted time is over). With the *Text speed* slider
  all the way left (options ⚙, its **▼** stop, labelled *Text: click*) a
  scene's lines wait until the player clicks.
- The English stays close to a first school year: short sentences, mostly the
  simple present and the words and phrases of the class's vocabulary list
  (`src/english/vocabulary.md`). New words (many from primary school, or shown
  in the picture) all have German help. Every puzzle is also a little language
  exercise — asking questions, prepositions (*under the bed, behind the door,
  on your head*), numbers (*fifteen or fifty?*), *"Sorry, I'm late."*, *"Tell
  us about yourself."*

<details><summary>Solution</summary>

**Kit's bedroom.**
1. Look at the carpet and the shelf: wet footprints, and six elephants where
   there should be five. **Pick up the small grey elephant** (or talk to it) and
   ask him some questions — every answer is "Toot." He is **Peanut**.
2. **Look under the bed** and take the old chocolate. A mouse has dragged
   Kit's tie into its **mouse hole**: **give it the chocolate** for the tie.
   (Peanut's huge TOOT shows that he is afraid of mice.) **Use the tie** to put
   it on.
3. Grandma calls: "Your school bag is behind the door!" **Close the door** and
   pick up the school bag (Kit's pencil case is in it).

**The kitchen.**
1. Grandma's fifty pence rolled **behind the oven**: Kit's hand is too big —
   **use Peanut** on it, his trunk fetches the coin.
2. Ask Grandma for your scarf. She can't see — where are her glasses? Tell her
   **"They're on your head!"**, then put the scarf on.
3. **Push the toaster**: the toast shoots up to the ceiling. Take a **plate**
   from the cupboard and **put it on the table**, then **talk to Dad** (he sings
   in the shower upstairs) and ask for the high note: the toast lands on the
   plate. Breakfast!
4. At the **front door** Grandma checks: school bag, tie, scarf, breakfast,
   money. Off you go.

**The market.**
1. Peanut smells peanuts and dives into Mr Bellows' **"50" bag**. Ask Mr Bellows
   for peanuts: **"Fifty, please."** — "FIFTEEN?" — **"No! FIFTY! Five, zero!"**
2. A crowd around a living statue blocks the way to the bus stop: **use Peanut
   with the crowd** ("Peanut… look! A MOUSE!") — the TOOT clears the way.
3. Take **bus thirty** (Mum's bus to school), not bus thirteen (to the zoo).

**The school canteen.**
1. Mrs Dollop thinks Peanut is a mouse and stands on the bench in front of the
   classroom door. **Use Peanut with the pencil case**, then tell her: **"It's in
   my pencil case."**
2. Make friends with **Wanda** ("Hi! My name is Kit…", then "Are you OK?" —
   "Let's be friends!") and offer her **peanuts** for her **straw**.

**The classroom.**
1. Say **"Sorry, I'm late."** to Mrs Twigg, then **use your desk** to start the
   talk. Peanut is too small for anyone to see.
2. **Use the straw with the fish tank** (one drop of water!), then **use it on
   Peanut**: now he is as big as a cat.
3. The talk: answer the questions about yourself and about Peanut — his name,
   where he is from, how old he is, what he likes and doesn't like. Then watch
   what too much water does, and choose the best title for Grandpa's phone call.

**Chapter 2 — the classroom.** The class crowds in front of the door, and it
only listens to Mrs Twigg.
1. **Pick up Mrs Twigg's pointer** from under her desk.
2. **Use the pointer with the board** (TAP TAP!) and say her words: **"Open
   your books at page seven."** The class sits down; Grandma skates off with
   it ("You're my skating club now!"), and her plan: "Go to the canal and phone
   the school!" Wanda puts the
   fish back in their tank and comes along. Take the **door**: bus thirty to
   the market.

**The market** (before or after the house; the canal needs both).
1. People crowd the towpath steps down to the canal. **Ask Mr Bellows** —
   today very quiet — **"Can you help me, please?"** But who watches his
   stall?
2. Steve, the silver man, sits sadly on the pavement. **Talk to him**: "Are
   you OK?", then **"You're the best statue in London!"** He climbs back on his
   box.
3. Tell Mr Bellows **"Steve can watch your stall!"** — MAKE WAY! The steps are
   free.

**Home: the kitchen and Kit's bedroom.** The front door, the kitchen, the
stairs.
1. The hatch to the old attic is in the ceiling, its cord far too high. **Use
   the pointer with the cord**: the hatch opens a crack and sticks, the pointer
   stuck in its ring.
2. Dad's high note shakes the house: **talk to the door** ("DAD!") or **phone
   Dad** and ask **"Dad, can you sing the high note, please?"** The hatch drops
   open and the pointer falls out. **Use the ladder.**

**The old attic.**
1. The right half is dark. **Open the CHRISTMAS box**: fairy lights in one big
   knot. **Give them to Wanda** (four hands and a mouse untangle them), then
   **use the long fairy lights with the socket** by the hatch.
2. How old is Grandpa? **Open the PHOTOS box** and show Wanda the photos:
   Grandpa's birthday cake says 8 and 0. (Or phone Grandpa: "How old are you,
   Grandpa?" — "Sorry? Again, please!")
3. Mum's note in the OLD BOXES box: Grandpa's box is *between the Christmas
   tree and the rocking horse*. **Pull that sheet**, **open the box** —
   **"Eighty."** — and **open the capsule tin**: "the daughter of my son" is
   **K-I-T**. Up close, every slot has a name and a little picture: Grandpa
   makes the capsules himself, and each does one crazy thing. **Look at** the
   labels, SMALL-AGAIN last: its slot is empty, and tiny footprints lead to the
   corner, where the mice play football with the capsule.
4. The mice need a new ball. A small, round, gold one hangs at the top of the
   Christmas tree: **pick up the tree** (or ask Wanda "Can Number Seven get the
   ball, please?") and tell Number Seven exactly which thing: **"Can you bring
   the small, round, gold thing, please?"** **Give the gold ball to the mice**:
   the SMALL-AGAIN capsule.
5. Grandpa's card: put the capsule into your pet's favourite food. **Use the
   capsule with the peanuts** (anywhere).

**The canal.** Back down through the house, and at the market **down the
towpath steps**. The capsule must not get wet, so Peanut has to come out of the
water first — and then somebody must stop him from running away: that is what
Grandma's skating club (the class) is for. Steps 1 and 2 in either order.
1. Mrs Twigg won't come down. **Talk to her**: "Look at the clock, Mrs Twigg!"
   — **"It's twelve o'clock."** Her English lesson! But it's very high. **Pull
   the rope of BETTY**, the narrowboat: its cushion glides under Peanut's trunk,
   and Mrs Twigg slides down.
2. **Phone the school** for the club that can catch him: "Can I speak to Grandma Plum, please?" — where? **"At
   the canal, next to the Underground station."** — why? **"There's an
   elephant in the canal."** Grandma's skating club arrives, with the class.
3. **Ask Wanda "Can I have your mouse, please?"** (she offers once the club
   is here or Mrs Twigg is down) and **show Number Seven to Peanut**:
   TOOOOOT! He jumps out of the water onto a crate, and the club makes a ring
   round him.
4. **Use the capsule peanut on Peanut.** EAT THE PEANUT! … POP! POP! POP!
   HOORAY! — "Kit! Is that my pointer?"
5. **Give Mrs Twigg her pointer.** Then Mum's bus, the group photo, and that
   evening, in the attic, one of Grandpa's other capsules finds the drip
   bucket… The evening attic stays playable.

**Chapter 3 — the attic.** **Use the hatch** of the evening attic: Saturday
morning, the giant flower, and its leaf flops onto the hatch. Talk to the
cuckoo clock (it wakes by itself) and ask it *"What now?"*.
1. **Look at the capsule tin**: Grandpa's card — the plant sleeps after a whole
   song with an END, and *"La la la"* is Dad's song.
2. **Open the box "DAD"**: Dad's gold trousers and a folded photo. **Look at
   the photo** (in the inventory): it unfolds — Mr Bellows with long ginger
   hair sings, Mrs Twigg plays the drums, and the words are hers. **Pick up the
   capsule tin**: the TURBO HAIR capsule, for Mr Bellows.
3. The leaf on the hatch only giggles when Kit pushes it: it's ticklish.
   **Use Peanut with the leaf**, and it rolls up. Down the hatch (the attic
   can't be left without the trousers, the photo and the hair).

**The kitchen.** The plant looks in at the window, and Grandma wants to
water it — "NO, Grandma! DON'T add MORE water!" Kit takes her watering can.
Then Wanda rings at the door and comes in.
1. Dad is in the shower and won't stop. **Open the little door under the
   stairs** and **push the hot-water switch**: AAAAH! COLD! Dad comes down,
   and his soap slides to Kit.
2. **Give Dad the gold trousers**: his Viking jump — RRRIP. **Give the ripped
   trousers to Grandma**: she knits them woolly (and a beard), and after a
   moment THE VIKING comes down the stairs: "Twelve o'clock! On the roof!"
3. At the **front door** Grandma gives Kit a flask of tea with honey ("Singers
   LOVE honey!"); Kit stays in the kitchen until she uses the door again.

**The market** (before or after the canal; Kit walks, there is no bus on
Saturday).
1. **Talk to Mr Bellows** — he whispers: no voice. **Show him the band
   photo** ("Mr Bellows! Is this you?").
2. **Give him the TURBO HAIR** (only ONE drop!) and **use the watering can
   with him**: BOING — hair, and his flat cap lands on Steve.
3. **Give him the flask**: HELLO, LONDON!!! (Steps 2 and 3 in either order.)
4. For the canal: ask him **"Can I have the chalk, please?"** once Kit has
   seen Mrs Twigg.

**The canal** (down the towpath steps). Mrs Twigg jogs her laps and won't
stop: "No school rules on Saturdays!" But she always follows a rule.
1. **Use the chalk with the blackboard** under the sign and write **"DON'T
   RUN!"**: rule number seven. She stops.
2. **Talk to her** and show her the photo (**"Mrs Twigg, is this you?"**), then
   choose the right argument: **"The plant needs your words!"** But a drummer
   needs a drum.
3. **Push (knock on) the toy elephant**: BOOM, it's empty inside. With her
   words given, she drums on it and joins the band.

**The roof.** Once Dad, Mr Bellows (voice and hair) and Mrs Twigg are all in,
everybody goes up to the roof, wherever Kit is, after a moment.
1. Mr Bellows is stuck in the round window, his hair too big: **use the soap
   on him** (or Peanut: he tickles his nose) — SPLOOOP, into the tomatoes.
2. Dad can't sing with everybody looking: he only sings in the shower. **Give
   the watering can to Grandma** — "At LAST!"
3. The song: Dad forgets the last word of every line. Pick the word that
   rhymes: **SONG!**, **FUN!**, **MICE!**, **BED!** (a wrong word brings the
   falling score: three, two, ZERO out of ten). The high note ends in ACHOO.
4. A big, loud end: **use Peanut with the drum** — TOOOOOOT through the empty
   elephant, and the plant falls asleep. Then Mum, ten out of ten, Grandpa's
   call from India, the rain… TO BE CONTINUED… The roof stays playable.

**Chapter 4 — Kit's bedroom.** **Open the round window** on the roof:
Monday, four o'clock, and a parcel from India with holes on Kit's desk. Who
acts is named first: Kit, Peanut or Seven.
1. Kit: **open the parcel**. SURPRISE! Grandpa, tiny. After Kit's next click
   he jumps onto the bed — Wheee! — and lands in the dark at the back under
   it, with Kit's phone. Kit's arm is too short.
2. Kit: **use Peanut with the bed** and choose **"Peanut, go UNDER the bed!
   Please?"**. Peanut hops down and joins the team: his picture comes up top
   left. **Click on Peanut's picture** (or press 2).
3. Peanut: **use the "gap under the bed"**. It's dark: "Then we need
   LIGHT. Kit has got a lamp!" Kit (press 1): **pick up the lamp** on the
   desk and **use it with the bed**.

**Under the bed** (Peanut, in the light).
1. Grandpa is "BEHIND something BLUE and SOFT" (the red slipper is soft but
   not blue, the marble blue but hard…). **Use the blue teddy** and choose
   **"Toot! (BEHIND the teddy!)"**: Grandpa climbs onto Peanut's back.
2. **Pick up the phone** (in the dark: "something flat"): it rings, it's Mum.
   **Give the phone to Kit** — to her big face at the edge of the bed, or to
   Kit in her room.
3. Back **out** to Kit: with Kit and Peanut in one room Grandpa tells his
   plan — the **XXL capsule** in the attic, and ONE drop of water. ONE!

**The old attic** (Kit; Peanut doesn't climb ladders).
1. **Use the ladder** and **look at the capsule tin**: the XXL capsule is
   gone, and the card says *ONE drop: BIG. TWO drops: VERY BIG. THREE drops:
   OH NO.*
2. **Look at the sign** in the mouse corner: *Password: squeak squeak
   squeak.* Kit is too big for Mouse Town — "I need a mouse… NUMBER SEVEN!"
3. **Use the phone**: **Wanda**, **"Wanda, I need a mouse!"** (She has a RAT
   for Kit: German for a tip.) After Kit's next click, ten minutes later,
   Wanda comes in wherever Kit is, and Number Seven joins the team: press 3.

**Mouse Town** (Seven: in through **the mouse hole** in Kit's room, the one
under the bed or the mouse corner in the attic; the tunnel leads back to Kit's
room, the Attic Stairs up to the attic, the **Green Lift** down to the
kitchen).
1. Seven: the stadium is MICE ONLY. **Talk to the guard**: **"Squeak squeak
   squeak."**, then **"Squeak! (I'm Number Seven.)"** — THE Number Seven?!
2. Seven: **talk to the coach**. The players are one big ball of mice, and
   his whistle only goes "pfff": "A BIG, LOUD referee!" — "Big and loud…
   PEANUT!"
3. Peanut: **talk to the mouse hole** in Kit's room (or the one under the
   bed): TOOOOOOOOT! — "The REFEREE!"
4. Seven: **talk to the coach** again and answer **yes** or **no** (not the
   cheese question). Their purple ball "rolls funny. It's a SAUSAGE!" After a
   click they want a new ball: SMALL, ROUND and BLUE.
5. Peanut: under the bed, **pick up the marble** and **use it with the mouse
   hole** (under the bed or in Kit's room) — "A BLUE BALL!". If Peanut has
   given it to Kit, she can roll it into her room's mouse hole.
6. Seven: **talk to the coach**: the final, and a penalty. The goalkeeper
   says it himself: "I ALWAYS jump to YOUR left! … Oops." So kick
   **"Squeak! (I kick RIGHT!)"** — GOAL! — and ask for the prize:
   **"Squeak! (The purple sausage, please.)"**. It is Grandpa's XXL capsule.
7. Peanut is afraid of mice (if Seven gives him the capsule: TOOOOOOOOT!,
   and he runs). Seven: **give the capsule to Kit**. Kit: **give it to
   Peanut** — Grandpa takes it: "All part of my plan!" — "Grandpa. You
   haven't GOT a plan."

**The kitchen** (Peanut does the toot code once Grandpa rides on him; Kit and
Seven come for the party).
1. Peanut, with Grandpa: **use the door** of Kit's room and slide down the
   banister. Grandma dances right under the leaf with her headphones on and
   can't hear Kit. **Talk to Grandma** (any toot; she hears tea, a train, a
   dance), and Grandpa makes a code: "ONE toot: YES. TWO toots: NO." Answer
   her five questions **no, yes, no, yes, yes** (*Is it about Kit? … about
   Grandpa? … Is Grandpa in India? … Is he HERE? … Is he ON you?*):
   "GRANDPA?! You're TINY!" After a click she goes to the table: "But first:
   a party! Grandpa is HOME!"
2. Once the capsule is won, Grandma gives three jobs, each for one character
   in the kitchen, in any order: Kit **picks up the plates** (or uses the
   table), Peanut **uses Grandpa's chair** (A-a-a-TOOT! The dust!), Seven
   **picks up the party box** (the napkins — and ONE piece of cheese). After
   their job, a character won't leave the kitchen any more. When all three are
   done: "Everybody is here! Now: the drop!"
3. Peanut, with the capsule: **walk to the shiny spot** under the leaf. Seven:
   **use the pipe** (or the leaf) and climb ON the leaf: ONE drop on the
   capsule — POP! POP! POP! — Grandpa, normal size. Then, each after a
   click: his present, a book, *ENGLISH FOR ELEPHANTS* (page seven: TOOT), and
   Grandma's whole watering can for the poor, thirsty plant: NO MORE WATER! …
   OH NO. TO BE CONTINUED… The kitchen stays playable.

Other orders work too: Kit may bring the lamp before Peanut goes under the
bed, Peanut may pick up the phone any time after he has joined (even in the
dark), and the toot code in the kitchen may come any time after Grandpa rides
on Peanut. A climb before everything is ready costs nothing (a new drop
comes). And for fun:
- Peanut **talks to the mouse hole** before Seven has talked to the coach:
  the mice behind the wall — "GOAL! … No! … YES! … NO!"
- Seven by the mouse hole in Kit's room once the lamp is on the floor: a GIANT
  MOUSE on the wall — "… Oh. That's me."
- Seven **talks to the goalkeeper** in the stadium before the final: "I
  ALWAYS jump to YOUR left! … Oops. Don't tell anybody!"
- After the end: **talk to Grandpa** in his armchair, and Seven **looks at the
  singing plant** at the window: it has opened an eye, and it winks.

**Chapter 5 — The kitchen.** After the end of chapter 4 **use the stairs**:
Tuesday, eight o'clock. Who acts is named by the body, with the head in it in
brackets. "Tickle the flower" always means Kit's body: **use the duster with
the flower**.
1. After a click (or **talk to Mrs Twigg**) the flower sneezes: Peanut and Mrs
   Twigg have swapped and join the team (Kit 1, Peanut 2, Mrs Twigg 3).
2. Kit: **pick up the duster** and tickle the flower. They change back — and,
   oops, change again, and the flower sleeps.
3. After a click the school bus is there (or **use the front door**).

**The classroom.**
1. Peanut (Mrs Twigg): **use the chalk**. The trunk writes four sums on the
   board, 5+2, 10−3, 14:2 and 3+4.
2. Kit: **use the drawer** and choose **7-7-7-7** — the ticket for the trip.
   But an elephant's foot is no signature.
3. Kit: **use the board rubbers**. Chalk dust wakes the flower, ACHOO: Mrs
   Twigg is Mrs Twigg again and signs.
4. Kit: **pick up the pointer**, or she won't go. After a click the class
   leaves for Big Ben (or **use the door**).

**Big Ben's square.** The class may only go up with a teacher in front, and
Mrs Twigg is afraid of high places.
1. Kit: **talk to Mrs Twigg** ("Never again!"), then tickle the flower:
   Peanut isn't afraid.
2. Mrs Twigg (Peanut): **talk to the guard**. "What does a teacher say?" —
   Peanut only says what he heard last: a pigeon, the price of the peanuts,
   the cuckoo in the loudspeaker.
3. So he has to hear a teacher. Tickle the flower, and let the real Mrs Twigg
   say her three rules, in any order: Kit **talks to the classmates** ("Let's
   run!" — "DON'T RUN!"), **uses the bench** (Wanda climbs on it — "SIT
   DOWN!") and **talks to Mrs Twigg** ("What page, please?" — "OPEN YOUR BOOKS
   AT PAGE SEVEN!"). They only count from her own mouth.
4. Tickle the flower, and Mrs Twigg (Peanut) **talks to the guard** again: the
   door is open. The elephant has to wait in the square. Kit: **use the tower
   door**.

**The clock room.** The clock has stopped: the giant flower sits in it.
1. The flower by the door sneezes, and Mrs Twigg is herself, up here. After a
   click it gets Dad and Number Seven, too, and they join (Kit 1, Dad 2,
   Number Seven 3).
2. Number Seven (Dad): **use the mouse hole**. The clock mice know what is
   wrong: something is in the flower's nose, and at twelve it sneezes VERY
   big. They have cheese for him.
3. Kit: tickle the flower, so Dad can tell it in English. The lever that
   opens the clock is high up: Dad's body is tall enough but afraid, Number
   Seven isn't afraid of anything.
4. Number Seven: **give the cheese to Kit**. Kit: **use the cheese with the
   pointer**, tickle the flower, and **use the cheese on the pointer with the
   lever**: Dad (Number Seven) hangs on it, and the clock opens. Dad and
   Number Seven change back and leave the team; Peanut is in it again (Kit 1,
   Peanut 2).
5. Kit's arm is too short for the big nose. Peanut, down in the square: **use
   the little nose** — it sniffs him up. **Use the big nose**, choose **"Wait!"**
   until it is wide open, then **"Pull!"**: a capsule without a name. There is no hurry, no clock runs.
6. One last sneeze goes through the square, and it is evening.

**The canal.**
1. Grandpa knows the capsule: "They come in TWOS." Kit: **use the capsule
   with the towpath**, **pick up the watering can** and **use it with the
   capsule** — one drop: Peanut's mum.
2. She only understands elephants. After a click, Kit: tickle the last flower,
   and Kit sits in Peanut.
3. Peanut (Kit): **talk to Peanut's mum**. Tell her the three things about
   Peanut, in any order, then who you are — friend, family and teacher are all
   right.
4. After a click everybody is back in their own body. Kit: **give the scarf to
   Peanut** and say goodbye. "Toot."

Then it is Monday again, in the classroom, with a new rule on the wall; Kit
goes home after a few clicks (or **use the door**), and on her desk, next to the
glass, stands a postcard. THE END. The bedroom stays playable: **look at the
postcard**, or **use the bed** to say good night.

</details>

### Playing the demo

Bring Ned the Tentacle something *warm, fuzzy, and radioactive*:

1. Take the **battery** off the lab table.
2. Go through the right-hand **door** to the hallway; **push** the ficus aside
   to uncover a **key**.
3. Back in the lab, **use the key** on the cabinet to free a **hamster**.
4. **Use the battery** on the Zap-O-Matic to power it, then **use the hamster**
   on it to irradiate him into a *glowing hamster*.
5. **Give the glowing hamster** to Ned. Roll credits.

Also try just **talking to Ned** (right-click him) to see the dialog tree, and
step through the hallway's **GALLERY** door to visit a room built from PNG art
(a PNG background, the spritesheet critter Blobbo, animated sconces, and a
foreground pillar). Through the gallery's **archway** lies the Grand Staircase —
a two-story scrolling room; walk up the stairs and watch the camera follow and
the banister slide in front of you. Finally, the staircase's **front door
(marked OUT)** leads outside: climb the mountain's switchback trail and watch
yourself shrink into the distance, birds cross the sky, cloud shadows drift
over the meadow, and — from the summit — **look at the view** for a full
zoom-out. From the meadow's **edge of the woods** (far right), step into the
**Whispering Wood** — a stormy forest with falling rain, lightning, and thunder.

---

## Tutorial: build your first room

This walks through adding a brand-new room — a small **closet** — reachable
from the demo's lab. You'll touch a background, a walkable floor, a hotspot, an
item, and a room-to-room door. It assumes `npm run dev` is running so you can
watch each change live.

Everything you edit lives under `src/game/`. You never need to touch
`src/engine/`.

### Step 1 — Create the room file

Create `src/game/rooms/closet.ts`:

```ts
import { Layer, type RoomDef } from '../../engine/types';

export const closetRoom: RoomDef = {
  id: 'closet',
  name: 'Broom Closet',

  // A room is a stack of layers. This one only needs a backdrop: SVG
  // markup in room pixels (a 960×450 canvas), rasterized once on entry.
  layers: [
    {
      id: 'bg',
      depth: Layer.BEHIND,
      svg: `
        <rect width="960" height="300" fill="#2b2440"/>
        <rect y="300" width="960" height="150" fill="#4a3d2e"/>
        <rect x="360" y="150" width="240" height="14" fill="#6b5638"
              stroke="#1e1424" stroke-width="3"/>
      `,
    },
  ],

  // The walkable floor, as a polygon in room coordinates (0,0 = top-left).
  walkArea: [
    { x: 60, y: 312 },
    { x: 900, y: 312 },
    { x: 920, y: 445 },
    { x: 40, y: 445 },
  ],

  // Actors shrink toward the back wall for a fake-perspective look.
  scaling: { yTop: 312, scaleTop: 0.72, yBottom: 445, scaleBottom: 1.05 },

  // Named spawn points. goToRoom('closet', 'fromLab') drops the player here.
  entries: {
    fromLab: { x: 120, y: 400, facing: 'right' },
  },

  hotspots: [
    // We'll add hotspots in the next steps.
  ],
};
```

Back wall, floor, and a shelf. `svg` can also be a function of `state` for
art that changes during play, and if you'd rather draw with the canvas 2D API,
a `paint(g, state)` layer fills the same canvas imperatively. The demo's rooms
use a small helper toolkit (`src/game/art/toon.ts`) for the hand-inked look —
see [Vector art (SVG)](#vector-art-svg).

### Step 2 — Register the room

Open `src/game/index.ts` and add the room to the `rooms` map:

```ts
import { closetRoom } from './rooms/closet';

export const CONTENT: GameContent = {
  rooms: {
    lab: labRoom,
    hallway: hallwayRoom,
    closet: closetRoom,          // <-- add this
  },
  // ...unchanged
};
```

The room now exists, but nothing leads to it yet.

### Step 3 — Add a door out (and back)

A door is just a hotspot whose handler calls `ctx.goToRoom(...)`. Add this to
the closet's `hotspots` array so you can get back to the lab:

```ts
{
  id: 'closet-exit',
  name: 'door',
  rect: { x: 20, y: 130, w: 90, h: 180 },  // clickable region
  walkTo: { x: 120, y: 400 },              // player walks here first
  facing: 'left',
  defaultVerb: 'open',                     // used on right-click
  on: {
    lookat: 'The door back to the lab.',
    open: async (ctx) => {
      ctx.sfx('open');
      await ctx.goToRoom('lab', 'fromHallway');
    },
  },
},
```

Now wire a door **into** the closet from the lab. Open
`src/game/rooms/lab.ts` and add a hotspot to its `hotspots` array (put it
anywhere in the room art you like — here it reuses the poster's wall):

```ts
{
  id: 'closet-door',
  name: 'closet door',
  rect: { x: 210, y: 60, w: 60, h: 120 },
  walkTo: { x: 240, y: 330 },
  facing: 'up',
  defaultVerb: 'open',
  on: {
    lookat: 'A narrow door. Probably a closet.',
    open: async (ctx) => {
      ctx.sfx('open');
      await ctx.goToRoom('closet', 'fromLab');
    },
  },
},
```

Save, then in the lab **right-click** that spot — you should fade into the
closet, and the closet door takes you back. Press **F1** in either room to see
the walk area (green), obstacles (red), and hotspot boxes (yellow) — invaluable
while placing `rect` and `walkTo` coordinates.

### Step 4 — Add an item to pick up

Let's put a **flashlight** on the shelf. First define the item in
`src/game/items.ts`:

```ts
flashlight: {
  id: 'flashlight',
  name: 'flashlight',
  icon: 'icon-key',   // reuse an existing icon for now (see note below)
  lookAt: 'A heavy flashlight. The batteries feel dead.',
},
```

Then add a hotspot for it in the closet. Note the `visible` guard and the
`batteryTaken`-style flag so it disappears once taken:

```ts
{
  id: 'flashlight',
  name: 'flashlight',
  rect: { x: 430, y: 118, w: 80, h: 36 },
  walkTo: { x: 470, y: 330 },
  facing: 'up',
  defaultVerb: 'pickup',
  visible: (state) => !state.getFlag('flashlightTaken'),
  on: {
    lookat: 'A flashlight, sitting on the shelf.',
    pickup: async (ctx) => {
      ctx.setFlag('flashlightTaken');   // remember it's gone
      ctx.addItem('flashlight');        // add to inventory (plays a jingle + toast)
      ctx.repaint();                     // redraw so any state-based art updates
    },
  },
},
```

Right-click the flashlight — it jumps into your inventory and the hotspot
vanishes (because `visible` now returns false). Click it in the inventory to
arm it, and you'll see "Use flashlight with…" in the sentence line.

> **About the icon:** icons are texture keys. The demo's are SVG drawings in
> `src/game/art/icons.ts`, listed as `svgImages` in the global asset manifest
> and rasterized at boot. To give the flashlight its own icon, add
> `{ key: 'icon-flashlight', width: 64, height: 48, svg: '…' }` to that list
> (or load a PNG) and set `icon: 'icon-flashlight'`. Until then, reusing an
> existing key like `icon-key` is fine.

### Step 5 — React to using one item on another

Suppose the flashlight needs the demo's battery. Give the flashlight a
`combine` entry (also in `items.ts`):

```ts
flashlight: {
  id: 'flashlight',
  name: 'flashlight',
  icon: 'icon-key',
  lookAt: 'A heavy flashlight. The batteries feel dead.',
  combine: {
    // Triggered by "Use battery with flashlight" (or the reverse)
    battery: async (ctx) => {
      if (!ctx.hasItem('battery')) return;
      ctx.removeItem('battery');
      ctx.sfx('pickup');
      await ctx.playerSay('Click. Now it works. Science!');
      ctx.setFlag('flashlightOn');
    },
  },
},
```

In-game: pick up the battery in the lab, pick up the flashlight in the closet,
then click one item in the inventory and the other to combine them.

That's the whole loop — **draw a room, register it, connect it with doors, add
hotspots and items, and script reactions.** Everything else in the engine
(pathfinding, animation, dialog, save/load) is automatic.

### Where to go next

- **Talkable NPCs:** add an actor in `actors.ts`, place it via the room's
  `actors: [{ id, x, y }]`, and give a hotspot a `talkto` handler that calls
  `ctx.dialog('your-dialog-id')`. Define the tree in `dialogs.ts`.
- **Cutscenes:** a room's `onEnter` script (or any handler) can `await`
  `ctx.walkTo`, `ctx.say`, `ctx.wait`, `ctx.flash`, `ctx.shake`,
  `ctx.showTitle`, etc. — see the full API below.
- **Conditional art:** because `svg`/`paint`/`walkArea`/`holes` receive
  `state`, you can open doors, move furniture, or reveal items by flipping a
  flag and calling `ctx.repaint()`. See how the lab cabinet and hallway plant
  do it.

---

## Feature checklist

| Feature | Where |
| --- | --- |
| Nine-verb interface (Give, Pick up, Use, Open, Look at, Push, Close, Talk to, Pull) | `engine/verbs.ts`, `engine/UIScene.ts` |
| Sentence line ("Use battery with Zap-O-Matic") | `engine/UIScene.ts` |
| Left-click walk / right-click default verb | `engine/RoomScene.ts` |
| Walkable-area pathfinding around obstacles (visibility graph + Dijkstra) | `engine/Pathfinder.ts` |
| Directional walk / idle / talk character animations | `engine/Actor.ts`, `engine/assetLoader.ts` |
| **Custom poses** — extra actor animations (dancing, sleeping): state-driven `stance` or scripted `ctx.animate` | `engine/Actor.ts`, `engine/ScriptContext.ts` |
| **Translatable UI** — every engine string (verbs, sentence line, menus) overridable per game | `engine/strings.ts`, `goa/strings.ts` |
| **Glosses for language learners** — the player's language under every text (speech, sentence line, verbs, choices, toasts, title cards), switched with a DE button, `G` or the options menu | `engine/UIScene.ts`, `engine/Actor.ts`, `english/lang.ts` |
| **Several games per page** — start page with a card per game, a link back to it on the title screen, per-game save slots, start inventory | `index.html`, `start.css`, `main.ts`, `engine/TitleScene.ts` |
| **SVG vector art** — room layers from SVG markup (static or state-driven, cached per variant), procedural SVG characters and icons | `engine/svgTex.ts`, `engine/RoomScene.ts`, `game/art/` |
| **UI theme** — font, panel/slot art and verb colours for the built-in interface | `engine/types.ts`, `engine/UIScene.ts`, `game/art/ui.ts` |
| Perspective scaling (actors shrink toward the back wall) | `engine/Actor.ts` |
| **Layer system** — backdrops, occluders (walk-behinds), foreground overlays, animated layers, one shared depth axis | `engine/types.ts`, `engine/RoomScene.ts` |
| **Scrolling rooms** — rooms larger than the screen, camera follows the player (both axes), per-layer parallax | `engine/RoomScene.ts` |
| **Ambient events** — recurring non-blocking background activity (birds, shadows, weather: rain + lightning + thunder) | `engine/RoomScene.ts` |
| **Regions** — walk-on/walk-off triggers with once + conditions | `engine/RoomScene.ts` |
| **NPC hotspots** — clickable areas that follow moving actors | `engine/RoomScene.ts` |
| **Multiple playable characters** (optional) — switchable party, per-character inventory, item passing, parked companions, members leaving, badges on figure and portrait | `engine/GameState.ts`, `engine/Engine.ts` |
| **Cutscene skipping** — Esc fast-forwards say/wait/walk/tween/zoom/pan to the end | `engine/Engine.ts` |
| **Scale maps** — actor size as a function of position, for trails and non-linear perspective | `engine/Actor.ts` |
| **Camera zoom and pans** — scripted pull-backs for reveals and vistas (`ctx.zoomCamera`), and pans to something off screen (`ctx.panCamera`, `ctx.followPlayer`) | `engine/ScriptContext.ts` |
| Inventory with paging + item icons | `engine/UIScene.ts` |
| Use-item-on-hotspot and item-on-item combinations | `engine/RoomScene.ts`, `engine/UIScene.ts` |
| Branching dialog trees (conditions, one-shot choices, jumps) | `engine/DialogRunner.ts` |
| **ink dialogs** — author conversations in inkle's ink language, state save-persisted | `engine/InkDialogRunner.ts`, `game/blobbo.ink` |
| Async scripting API (walk, say, wait, flags, cutscenes) | `engine/ScriptContext.ts` |
| Flags / world state driving conditional art and hotspots | `engine/GameState.ts` |
| Room transitions with fade + named entry points | `engine/RoomScene.ts` |
| Save / load — 4 slots (quick + 3 manual) with room + timestamp, legacy-save migration | `engine/Engine.ts` |
| Camera flash / shake, title cards | `engine/ScriptContext.ts` |
| **Music & SFX** — per-room tracks with crossfade, volume/mute, procedural *or* loaded audio | `engine/Audio.ts` |
| **Options menu** — volume sliders, mute, save/load (⚙ top-right) | `engine/UIScene.ts` |
| **Director's commentary** (opt-in) — the player narrates each room's demonstrated engine features on first entry; toggle in options or press `F2` | `engine/RoomScene.ts`, `engine/UIScene.ts` |
| **Retro title screen** — pixel-upscaled lettering, New Game / Continue menu (Continue restores the save; with a save there, a new game asks first), link back to the start page; the start click doubles as the audio-unlock gesture | `engine/TitleScene.ts` |
| Debug overlay (walk area, holes, hotspots) — press `F1` | `engine/RoomScene.ts` |
| **Developer mode** (`?dev`) — a scene picker that jumps to any room, or to a room in a story state the game names; `?dev=<id>` starts there | `engine/Engine.ts`, `engine/UIScene.ts` |
| **QoL**: smart left-click, double-click run, Tab hotspot reveal, verb hotkeys, autosave (at every room change, and in between once a scene or an action that changed something is over), text-speed slider | `engine/RoomScene.ts`, `engine/UIScene.ts` |
| **PNG assets** — image backgrounds + spritesheet-animated actors | `engine/assetLoader.ts`, `game/assets.ts` |

Vector art and PNG art coexist: most rooms are SVG drawn in code, while the
**Gallery** (reachable through the GALLERY door in the hallway) uses a
PNG background, a PNG-spritesheet character ("Blobbo"), animated wall sconces,
and a foreground pillar you can walk behind. Beyond the gallery's archway, the
**Grand Staircase** shows off scrolling: a 1400×800 two-story room where the
camera follows you up the stairs, a parallax night sky drifts behind the
windows, and the banister occludes you on the way up. See
[Layers & depth](#layers--depth) and [Using PNG assets](#using-png-assets).

## Project layout

```
src/
  main.ts              Which page: a game (?game=<id>) or the start page in index.html
  play.ts              Phaser game bootstrap (registers scenes + content)
  start.css            The start page's look, and the page around the canvas
  engine/              The reusable engine — you rarely edit this
    Engine.ts          Singleton: content registries, state, cross-scene wiring
    BootScene.ts       Loads the global manifest (files + SVG art), then the title
    RoomScene.ts       Current room: art, actors, hotspots, interaction FSM
    UIScene.ts         Verb grid, sentence line, inventory, dialog choices
    Actor.ts           Character sprite: movement, animation, speech
    Pathfinder.ts      Walkable-area pathfinding (visibility graph + Dijkstra)
    ScriptContext.ts   The async API game scripts call (walk/say/flags/…)
    DialogRunner.ts    Drives branching dialog trees
    GameState.ts       Flags, inventory, location + save/load serialization
    Audio.ts           Music + SFX (procedural synth and/or loaded files)
    types.ts           All content-definition types (RoomDef, HotspotDef, …)
    strings.ts         The engine's own UI text (verbs, menus) — translatable
    svgTex.ts          SVG markup → canvas texture rasterizer
    ...                geometry, verbs, asset loader, canvas helpers, constants
  game/                The engine demo ("Ned the Tentacle")
    index.ts           Registers all rooms/items/actors/dialogs/assets
    assets.ts          Per-room PNG/spritesheet bundles (loaded lazily)
    art/               SVG art: toon.ts toolkit, characters, icons, UI panel,
                       pngSources.ts (source art of the PNGs in public/img)
    rooms/*.ts         One file per room (logic + its SVG art)
    items.ts  actors.ts  dialogs.ts
  goa/                 The adventure ("Folge dem Bass", German) — same layout:
    index.ts           its GameContent (German UI strings, start inventory)
    art/cast.ts        Player, Ali, the Partykiller (on the demo's puppet rig)
    art/props.ts       The bar's props (columns, slot machines, DJ booth, …)
    art/neckar.ts      The Neckar from the bridge, and the punt with its crew
    rooms/picasso.ts   The Picasso, Ali's basement bar
    art/epplehaus.ts   The Epplehaus forecourt, and the pigeons
    rooms/epplehaus.ts The Epplehaus (Flaschenfloh, a flock of pigeon actors)
    art/doener.ts      The döner stand (and the stairs down to the Picasso)
    rooms/doener.ts    The döner stand between the Picasso and the Epplehaus
    art/waldrand.ts    The edge of the forest at dusk, the barrier, the Goa's glow
    rooms/waldrand.ts  The edge of the forest (closed for tree felling; distant bass)
    art/turmtuer.ts    The Hölderlinturm's door close up, with the 1987 intercom
    rooms/turmtuer.ts  In front of the tower: door, intercom, the password
    art/goaeingang.ts  The Goa's entrance at night: gate, mandala, lasers; the portal art
    rooms/goaeingang.ts The Goa's entrance (the bouncer wants Chakabunga)
    art/goa.ts         The Goa: stage, UV string art, glowing mushrooms, dancer frames
    rooms/goa.ts       The dance floor (animated dancers as occluder layers; dance)
    art/kueche.ts      The dorm kitchen the afternoon after a party, its balcony,
                       the view over Tübingen; sleeper, fire fighter, ladder
    rooms/kueche.ts    The start: the dorm kitchen (scrolls; coffee, freezer,
                       pizza, the nap, the fire brigade's ladder)
    rooms/neckar.ts    The Neckarbrücke (a punt passes regularly; sink it)
    art/turm.ts        The Hölderlinturm as a cut-open doll's house, in three
                       time layers (toon, an EGA pixel grid, a black-and-white
                       cartoon reel), the Rössler attractor (integrated,
                       not drawn), Otto R.
    rooms/hoelderlinturm.ts  Turmstube and cellar joined by stairs (a side
                       view): switch time layers, free Otto R.
  english/             The English adventure for beginners ("Just Add Water!")
    index.ts           its GameContent (German help on the DE button, easy mode)
    lang.ts            t(english, german): every text with its German, for the help
    strings.ts         The engine's UI text for learners (verbs, menus, toasts)
    vocabulary.md      The words and phrases the players know (5th grade, year 1)
    module.ts          RoomModule: one module per room (room, items, dialogs, icons)
    actors.ts          Everybody (outfits that change with the story via getters)
    art/cast.ts        The cast loaded at boot (Kit, Peanut, Grandma, the mouse);
                       people of one room come with that room (art/cast/*.ts)
    art/cast/grandpa.ts  Grandpa (chapter 4): tiny in the parcel, small under
                       the bed and on Peanut's head, normal size after the drop
    art/cast/guard.ts, art/cast/mama.ts  Chapter 5's new faces: the guard at Big
                       Ben, Peanut's mum
    art/<room>.ts      Each room's art and its items' icons (art/underbed.ts,
                       art/mousetown.ts: chapter 4's new rooms; art/c4icons.ts:
                       its new items; art/square.ts, art/clockroom.ts:
                       chapter 5's; art/<room>5.ts: what it adds to older rooms)
    art/flower.ts      Chapter 5's flower in three sizes, asleep to ACHOO
    art/c5icons.ts, art/c5badges.ts  Its items; the five heads of the badges
    rooms/<room>.ts    bedroom, kitchen, market, canteen, classroom (chapter 1),
                       attic, canal (2), roof (3), underbed, mousetown (4),
                       square, clockroom (5)
    rooms/<room>5.ts   Chapter 5 in the older rooms (kitchen5, classroom5,
                       canal5, bedroom5); flower5.ts, play5.ts: its rooms'
                       shared flower and staging helpers
    moves.ts           The ways between rooms: ladders, hatches, doors, Wanda
                       coming in behind Kit
    c2.ts, c3.ts       What the rooms of chapters 2 and 3 share (Wanda, the
                       phone, the hints, the player's turns)
    c4.ts              Chapter 4's party of three: the rules every room keeps,
                       the hints, the toasts, the shared scenes and dialogs
    c5.ts              Chapter 5's: the swap, who is in the team when, answers
                       by head and body, the hints, the way from room to room
    swap.ts            Whose mind is in whose body (read by actors.ts, too)
    dev.ts             Dev scenes on a BASE of all story flags switched off
    music.ts           Procedural tracks (home, market, school, finale)
public/
  img/                 PNG assets (served verbatim, copied into dist/)
tools/
  gen-assets.mjs       Re-renders public/img/*.png from art/pngSources.ts
```

## Architecture

Three Phaser scenes run together:

- **`BootScene`** loads the global asset manifest — files, plus SVG art
  rasterized into textures — then starts the game.
- **`RoomScene`** owns the current room: the layer stack, actors, camera,
  hotspot hit-testing, and the verb-interaction state machine.
- **`UIScene`** is a persistent overlay: sentence line, verb grid, inventory,
  and dialog choices.

The **`Engine`** singleton (`engine`) ties them together and holds the live
`GameState` (flags, inventory, location). Game logic never touches Phaser
directly — it runs through **`ScriptContext`**, an `async`/`await` API:

```ts
async open(ctx) {
  if (ctx.flag('cabinetOpen')) return ctx.playerSay("It's already open.");
  await ctx.walkTo('norb', 665, 332);
  ctx.sfx('deny');
  await ctx.playerSay('Locked. Naturally.');
}
```

## Content reference

A game's content lives in its own folder and is registered as one
`GameContent` — the demo's in `src/game/index.ts`, the adventure's in
`src/goa/index.ts`. Nothing in `src/engine/` needs to change to build a new
game.

### Games, start inventory, UI language

```ts
export const CONTENT: GameContent = {
  id: 'goa',              // namespaces the save slots (pnc-save-goa-*)
  rooms, items, actors, dialogs, assets, theme,
  playerId: 'player', startRoom: 'kueche', startEntry: 'sofa',
  startItems: ['euro'],   // carried from the very beginning
  easyMode: true,         // offer an easy/normal switch in the options
  forgivingItems: true,   // "Use" + item takes it in hand first; use ≈ give
  strings: DE_STRINGS,    // the engine's UI text, translated (see below)
  music: GOA_MUSIC,       // extra procedural tracks, played by key
  devScenes: DEV_SCENES,  // jump targets of the developer scene picker (?dev)
};
```

- **Several games in one page.** `main.ts` lists the games; a page with
  `?game=<id>` loads that one and the engine (`play.ts`), a page without it is
  the start page: plain HTML in `index.html` with a card per game, whose link
  is `?game=<id>` (it loads neither Phaser nor a game). To add a game, add it
  to `GAMES` in `main.ts`, give it a card, and add a scene of it to
  `tools/gen-previews.mjs`, which takes the cards' pictures
  (`public/vorschau/`; run it again when that room's art changes). If
  `engine.toAllGames` is set, the title screen shows a link that calls it
  (`UIStrings.allGames`, "< ALL GAMES"). It leads to the start page, or, with
  `?from=<key>` in the address, to the page of that key in `CAME_FROM`
  (`play.ts`): the card on the Lernspiele page links to
  `?game=english&from=lernspiele`. Give each game an `id` so their saves
  don't collide.
- **Saving mid-scene is refused.** F5/F9 and the menu's save/load buttons only
  work between scenes (`engine.canSaveOrLoadNow`: not busy, no dialog) — a
  running script holds half-applied state and would keep writing into a
  freshly loaded game. The toast text is `UIStrings.notNow`. A load puts a
  new `GameState` in place at once, but the room on screen stays the old one
  until the saved room is built (its art can take frames to rasterize): the
  old room's ambients are stopped before the saved state goes in (until the
  saved room is built — its art may need frames to rasterize, its assets
  fetching — the old room's ambient timers would keep firing on the loaded
  state and could start a scene on it; so would the rest of the frame after a
  load called from within a frame, by a script or a hook), and input is held
  as in a scene until the loaded room is in (`engine.load`).
- **Easy mode.** With `easyMode: true` the options panel gets a switch between
  the normal mode (default) and an easy one, remembered per game. Scripts read
  it as `ctx.easyMode` and give more explicit hints when it's on — the adventure
  keeps its normal-mode lines subtle.
- **Reading pace.** `readingPace` (default 1) makes a game's texts stay up
  longer for players who read slowly: speech lines `readingPace` times as long
  per character, with the caps for long lines stretched alike; the time for
  the line's translation (glosses on: the player's own language, read faster)
  and the floor for very short lines only by its square root (a "Hi!" needs
  to be found more than read); the text speed slider still works on top
  (`engine.lineTime(text, gloss)` gives a line's time). The speaker's mouth
  keeps the engine's own timing (pace 1, without the translation), and once
  the line is said a steady **▼** beside it (in a duller shade of the
  speaker's colour) shows that a click goes on. A toast stays up `readingPace`
  times its 1.8 s, and above pace 1 as long as a line of its length, at most
  12 s (`engine.toastTime(text, gloss)`; `engine.toastMin` is the shortest);
  a timed title card
  (`ctx.showTitle(text, ms)`) at least as long as its text takes to read,
  with a blinking **▼** under it once its scripted `ms` is over. The
  English game sets 3 (about 5 letters a second at the default text speed,
  3.65 at the slowest timed one); the demo and the adventure keep 1.
- **Text waits for a click.** The text speed slider's left stop, in every
  game: a speed below 6% of its track snaps to 0, which means "text waits for
  a click" (`engine.holdLines`; global and remembered under a key of its own,
  `pnc-text-hold` — only a stop chosen with this slider means the stop: a text
  speed of 0 saved by an older version, its slider dragged all the way left,
  or one below 6% loads as the slowest timed speed). A **▼** marks the stop
  left of the track and blinks while it is set, the slider's label changes
  (`UIStrings.textSpeedHold`), and entering or leaving it shows a toast
  (`UIStrings.holdToast`). At the stop, a line said while the player can't act
  — during a scene or a dialog, the very times a click skips a line
  (`engine.canSkipLine`) — stays up until it is skipped: a click on the room
  (the party portraits in its corner too) or the UI band, **.** or Space, or
  Esc's fast-forward (in a scene; in a dialog, Esc doesn't skip, a click or
  **.** / Space does). A click or key within 0.3 s of a line appearing doesn't
  skip it, but is used up (`engine.canClickSkip`): the second click of a
  double-click would skip a line nobody has read. Nor does a click act — pick
  a choice, select a verb or an item, switch characters, walk, use a hotspot
  (`engine.clickMayAct`) — within 0.3 s of what it would act on coming up
  (`engine.guardClicks`): a scene's or a dialog's line going, skipped by a
  click or **.** / Space or timed out (a click meant for it, a moment late,
  would act on the next choices or the room a scene's end hands back), dialog
  choices appearing however they came (a choice without a line brings the next
  ones at once), or a choice being picked (the second click of a double-click
  would hit the verb under it once the dialog ends without a line). Such a
  click is used up too, and so is one on dialog choices within 0.2 s of a
  click refused there (`engine.clickHeldBack`), so a burst of clicks picks
  nothing until it pauses, while a deliberate click a moment after a refused
  one picks. Turning up another page of choices (▾ More choices, the mouse
  wheel) or switching the translations on or off while they show (which lays
  them out anew) guards the clicks like choices coming up. A line going while the
  choices are already showing (a song's lyric in a dialog) brings nothing new
  up and doesn't hold back the next click. Once the line is said the
  speaker stops talking and a small **▼** blinks beside it (or its
  translation). Lines said while the player has control (a line during the
  walk to a hotspot) and an ambient's lines keep their timer — that of the
  slowest timed speed, the one at 6% — and a waiting line whose scene ended
  without it goes at once. Moving the slider re-times the lines on screen at
  once, also while it is dragged: a line still running gets its time at the
  new speed, less what it has been up; a line waiting at the stop, when the
  slider leaves it, its full time at the new speed from then on.
- **Translations for language learners (glosses).** A game written in the
  language to learn can give the player a translation into their own:
  `gloss: { lookup, button: 'DE' }`. The player switches it on with a button
  beside the options gear (labelled `button`), a row in the options panel or
  the G key (off by default, remembered per game). While it is on, the engine
  asks `lookup(text)` for every text it shows and puts the answer, smaller and
  in a quieter colour, under speech lines (switching mid-line adds it at once
  and gives the line more time), beside the sentence line ("Schau an ·
  Schreibtisch"), under the verbs and the dialog choices, under toasts and
  title cards, and under the names on the Tab hotspot labels (which move apart
  so none covers another). `lookup` returns `undefined` for
  a text it doesn't know; such texts are collected in `engine.glossMisses`,
  which a test can check. The English game keeps its translations next to the
  English with a tiny helper, `t(english, german)` in `src/english/lang.ts`.

#### Developer mode: jump to any scene

Add **`?dev`** to the URL (it works on a deployed build too, e.g.
`…/?game=goa&dev`) and the UI gets a **DEV** button next to the options gear.
It — or **F4** — opens a list of scenes; a click jumps there, **Esc** closes
it. **`?dev=<scene id>`** starts the game right in a scene
(`…/?game=goa&dev=goa`), which makes a scene a link you can bookmark. Without
`?dev` none of this exists: players never see it.

A scene is a room plus the story state it should show:

```ts
// (the adventure's list: src/goa/devScenes.ts)
export const DEV_SCENES: DevScene[] = [
  { id: 'waldrand', label: 'Waldrand', room: 'waldrand', entry: 'neckar', flags: { portalOpen: false } },
  { id: 'waldrand-portal', label: 'Waldrand · Portal offen', room: 'waldrand', entry: 'neckar',
    flags: { portalOpen: true, wormholeUsed: true } },
];
```

- A jump sets the scene's `flags` (a `false` takes one back), gives its
  `items`, and enters `room` at `entry` (default: the room's first) — the
  rest of the running game stays as it is. So that a scene looks the same
  whatever was jumped to before, let every scene start from one shared set of
  switched-off flags (the adventure's `BASE`) and turn on what it shows.
- A game that defines no `devScenes` gets one row per room.
- **Dev scenes with a party.** A scene may name its whole party:
  `party: { active?, members }` (`DevPartyMember`). Each member names its
  `room`, an `entry` of that room (its point and facing) or a `pos` (feet;
  wins over `entry`), a `facing` (default: the entry's, else `'down'`) and its
  whole inventory `items`. The jump makes the party exactly that — the
  members in order (the portrait strip's order and the keys 1–n), nobody
  else, each in its room at its spot with its things — and enters the active
  member's room (default: the first member) at its spot; members in that room
  stand parked at theirs. The scene's `room` must be the active member's room;
  its `entry` and `items` are ignored. A party with an unknown room, entry,
  actor, item or active member, a member named twice or no members is
  refused with an error in the console naming the scene, before any of it is
  applied, also for `?dev=<id>` (which then starts the game as usual). Without `party` a jump
  sets flags and gives `items` to the active character, as before.

  ```ts
  { id: 'two-rooms', label: 'Pia in the lab, Norb on the mountain', room: 'lab',
    party: { active: 'pia', members: [
      { id: 'norb', room: 'mountain', entry: 'fromDoor', items: ['canteen'] },
      { id: 'pia', room: 'lab', pos: { x: 360, y: 410 }, facing: 'left' },
    ] } }
  ```

  The English game gives every scene a party: its chapter-1–3 scenes Kit
  alone (`devScene()` in `src/english/dev.ts`, with `party4(active, members)`),
  so a jump into an older scene never keeps another member. Its chapter-4 and
  chapter-5 scenes name their members exactly (`c4Scene()`); chapter 5's 26 are
  called `c5-…`, from `c5-kitchen` to `c5-end`.
- A jump is a room transition like any other: the leaving room's `onExit` and
  the new room's `onEnter` run (intros included — Esc skips them), and the
  AUTO slot is refreshed. Like loading a save, it is refused while a scene or
  a dialog runs. The leaving room's `onExit` already sees the scene's state
  (with a `party`, the new active character: don't read `ctx.player` or the
  current room there).
- The adventure's ids: `start`, `neckar`, `neckar-kahn`, `epplehaus`,
  `epplehaus-tauben`, `doener`, `picasso`, `picasso-schlaf`, `turmtuer`,
  `turmtuer-offen`, `turm`, `turm-1987`, `turm-film`, `waldrand`,
  `waldrand-portal`, `goaeingang`, `goa`, `goa-landung`.
- **Forgiving items.** With `forgivingItems: true`, "Use" + an inventory item
  always takes the item in hand ("Use X with …"), even if the item has a `use`
  of its own — a second click on the item in hand runs that. Mark an item
  `useNow: true` if its own `use` is its real purpose (a drink): then "Use" +
  that item still runs at once. And a hotspot that only answers to "give X"
  answers to "use X with" the same way (and vice versa). Without the option,
  "Use" + an item with its own `use` runs it immediately and use/give are
  strictly separate (the demo).
- **Quiet UI in scenes.** With `blankSentenceInScenes: true`, the sentence
  line is blank and no verb or item slot is lit while a scene runs that the
  player only watches (`engine.busy`, but not the interruptible walk to a
  hotspot): the command it showed ("Use pointer with Mrs Twigg") is being
  carried out, and a click now only skips a line. The English game sets it,
  so a child doesn't keep clicking through a long scene for a command that
  seems to wait; without it the line keeps showing the last command (the
  demo, the adventure).
- **UI strings.** Everything the engine itself writes — verb labels, the
  sentence line (`useWith`/`giveTo`/`walkTo`), the fallback responses for
  unhandled verbs, toasts, the title menu, the options panel and save slots —
  is a `UIStrings` field (`engine/strings.ts`, English defaults).
  `GameContent.strings` overrides any subset; `src/goa/strings.ts` is the
  complete German set (Gib · Nimm · Benutze · Öffne · Schau an · …).
  **Strings with getters:** a game's `strings` may define getters (e.g.
  default responses that depend on the active character); the engine keeps
  them as getters, read on every use, not evaluated once. (Hand the object
  over as it is: spreading it into another object would read them once.)

### A room (`src/game/rooms/*.ts`)

```ts
export const myRoom: RoomDef = {
  id: 'kitchen',
  size: { w: 1400, h: 800 },           // optional; omit for one screen (960×450)
  layers: [ /* the visual stack — see "Layers & depth" */ ],
  walkArea: [ {x,y}, ... ],            // floor polygon (can be a fn of state)
  holes: [ [ {x,y}, ... ] ],           // obstacles carved out of the floor
  scaling: { yTop, scaleTop, yBottom, scaleBottom },  // or (x, y) => number
  music: 'kitchen-theme',              // optional; omit to keep current music
  entries: { start: { x, y, facing } },// named spawn points
  hotspots: [ /* see below */ ],
  ambients: [ /* recurring background events — see below */ ],
  onEnter: async (ctx) => { /* optional cutscene */ },
};
```

**Scaling** is either a linear y-band or a full **scale map** — a function of
the actor's feet position, for switchback trails and other scenes where
apparent distance isn't linear in y (the mountain uses a smoothstep on height).
Omit it entirely for side-view rooms. Walk speed follows the scale
automatically, so a distant actor also moves believably slowly.

**Ambients** are recurring, *non-blocking* background events — the mechanism
for "something regularly happening" (SCUMM's local scripts):

```ts
ambients: [
  {
    every: [8000, 15000],   // random delay range between runs, ms
    run: async (ctx) => {   // runs WITHOUT locking input
      const bird = ctx.layerObj('bird');
      bird.setPosition(-60, 120 + Math.random() * 260);
      await ctx.tween(bird, { x: 2000 }, 6000);
    },
  },
],
```

Ambient scripts must be pure staging: tween layers, play sounds — but don't
set flags or talk to the player. They're cancelled automatically on room
change: none starts again from the moment a transition (a door, a developer
jump) or a load begins, while the room being left is still on screen
(`RoomScene.stopAmbients`; a run already under way plays on). Their timers run
on the game clock (`ctx.gameTime`). A line an ambient says is background chatter: it keeps its timer
even at the text speed's click stop, and the next line of a scene or dialog
clears it (inside the ambient's own `ctx.cutscene`, lines are a scene's).
**Weather** is just ambients: the demo's forest (through the
mountain's woodland path) runs lightning as `ctx.flash()` + a lagging
`ctx.sfx('thunder')`, two scrolling rain layers (see
[scrolling tiled layers](#scrolling-tiled-layers-rain-water-fog)), and wind
that nudges the trees — all non-blocking, so the storm never takes control:

```ts
ambients: [{
  every: [7000, 16000],
  run: async (ctx) => {
    ctx.flash(0xdfe8ff, 110);                    // the strike (spares the UI)
    await ctx.wait(500 + Math.random() * 1400);  // thunder lags the light
    ctx.sfx('thunder');
  },
}],
```

**Regions** are walk-on/walk-off triggers, checked against the player's feet
every frame — traps, proximity reactions, auto-cutscenes:

```ts
regions: [
  {
    id: 'trapdoor',
    rect: { x: 400, y: 700, w: 90, h: 40 },   // or polygon: [...]
    once: true,                                // fire each event only once ever
    active: (state) => !state.getFlag('trapDisarmed'),
    onEnter: async (ctx) => { /* stops the player's walk, runs as a cutscene */ },
    onExit: async (ctx) => { /* optional */ },
  },
],
```

Only *player-driven* movement fires regions: script-driven walks, spawning
inside one, and cutscene fast-forwards update containment silently. (A walk
goes on under the options menu: a border crossed there fires when the menu is
closed.) A load inside a region doesn't fire it either: what the story can't do
without must not hang on a region alone — check it where it is needed, too.
`RoomDef.onExit` complements `onEnter` for leaving a room (bookkeeping and
parting lines; gate exits in the door script instead — onExit isn't
cancellable).

**Cutscene skipping** needs nothing from your scripts. Esc fast-forwards
whatever is running: showing and future lines dismiss instantly, `ctx.wait`
returns, walks teleport to their destinations, tweens and camera zooms jump to
their end values. Plain walking isn't skippable, and a fast-forward always
stops at the next dialog choice. Because scripts run to completion (just
instantly), all flags and state end up exactly as if the scene had played out.
While the first room, a load, a switch or a developer jump is still bringing a
room in, Esc does nothing: it acts once that room's own scene has begun.

**`ctx.once(key, script?)`** is the sugar for first-time-only logic — it
persists as a flag, so it survives save/load:

```ts
async onEnter(ctx) {
  await ctx.once('cellar-intro', async () => { /* first visit cutscene */ });
}
```

Layer `svg`/`paint` sources, `walkArea`, and `holes` all receive the current
`GameState`, so a room redraws and re-computes its geometry from state whenever
you call `ctx.repaint()` — that's how the cabinet opens and the plant slides
aside. Rooms larger than one screen scroll: the camera follows the player
within the room's bounds, and all coordinates (walk areas, hotspots, entries)
are simply world coordinates.

### Layers & depth

A room's visuals are an array of `LayerDef`s sharing **one depth axis** with
the actors, whose depth is their feet-`y`:

```
Layer.BEHIND  <  0 … room height (occluder baselines)  <  Layer.FRONT
```

```ts
layers: [
  // Backdrop: an image, SVG markup, or a paint() canvas, behind everyone.
  { id: 'bg', depth: Layer.BEHIND, image: 'kitchen-bg' },
  // State-driven SVG overlay: one cached texture per distinct markup.
  { id: 'oven', depth: Layer.BEHIND, x: 600, y: 180, w: 120, h: 110,
    svg: (state) => (state.getFlag('ovenOpen') ? OVEN_OPEN : OVEN_SHUT) },
  // Parallax: drifts slower than the camera (scrolling rooms only).
  { id: 'sky', depth: Layer.BEHIND, parallax: 0.85, paint: paintSky },
  // Animated layer: an animation from the asset manifest, looping.
  { id: 'fire', depth: Layer.BEHIND, anim: 'fire-flicker', x: 500, y: 200 },
  // Occluder ("walk-behind"): actors with feet above y=340 render behind it.
  { id: 'table', depth: 340, x: 280, y: 220, w: 200, h: 130, paint: paintTable },
  // Foreground: always in front of actors (still under speech text and UI).
  { id: 'vine', depth: Layer.FRONT, image: 'hanging-vine', x: 700, y: 0 },
],
```

Rules and tips:

- Each layer has **exactly one** source: `image` (static texture), `svg`
  (vector markup, see [Vector art (SVG)](#vector-art-svg)), `paint` (canvas,
  re-drawn on `ctx.repaint()`), or `anim` (manifest animation). An `image`
  layer may add `tile` to scroll infinitely — see
  [scrolling tiled layers](#scrolling-tiled-layers-rain-water-fog).
- Every layer accepts `visible: (state) => boolean`, re-checked on
  `repaint()` — conditional set dressing without redrawing.
- Alpha PNGs composite correctly everywhere; transparency is visual only
  (clicks are resolved by hotspot geometry, never by pixels).
- Equal depths stack in array order.
- **Diagonal occluders** (stair banisters, sloped counters): slice the art
  into a few layers, each with its own baseline — see the three `rail-*`
  slices in `src/game/rooms/stairhall.ts`, the same approach AGS and SCUMM
  used.
- For cutscene flourishes, `ctx.layerObj(id)` returns the live Phaser object
  to tween (`await ctx.tween(ctx.layerObj('bookcase'), { x: '+=80' }, 900)`),
  but durable changes must go through flags + `ctx.repaint()` or they won't
  survive room changes and save/load.
- **Parallax + zoom caveat:** a parallax layer drifts against the world by
  `scroll × (1 − parallax)`, and `ctx.zoomCamera` raises the camera's minimum
  scroll — so in rooms that zoom out, oversize parallax layers beyond the room
  bounds or their edges show (the mountain's sky is 2320×1200 at −200,−150 for
  a 1920×900 room).

#### Scrolling tiled layers (rain, water, fog)

Give an `image` layer a `tile` and it renders as an infinitely-scrolling
`TileSprite` covering `w×h`, advanced every frame — smooth motion with no
seams and no frame-stepping. `scrollX`/`scrollY` are px per second, positive =
right / **down** (so positive `scrollY` falls); `scale` zooms the tile, and
`alpha` (on any layer) sets opacity. The forest's
rain stacks two of them for depth — a faint slow far layer and a brighter fast
near one, both slanted by a negative `scrollX` for wind:

```ts
{ id: 'rain-near', depth: Layer.FRONT, image: 'rain', alpha: 0.55,
  tile: { scrollY: 1080, scrollX: -150, scale: 1.5 } },
```

The texture must tile seamlessly (the generator draws each rain streak again
at every neighbouring tile offset so edge-crossing streaks wrap). Same
mechanism drives drifting fog, flowing water, or a scrolling starfield.

### Vector art (SVG)

Art can be written as SVG — by hand, generated by code, or drawn in
Inkscape/Illustrator — and the engine rasterizes it into ordinary textures, so
it behaves exactly like PNG or `paint` art (depth, occlusion, parallax,
tweens) while staying resolution-independent in the source.

**SVG layers.** A layer's `svg` is either inner markup, whose user units are
the layer's pixels (`w×h`, default the room size), or a complete `<svg>`
document, which is scaled to `w×h` — so a drawing file works via Vite's raw
import:

```ts
import cellarSvg from '../art/cellar.svg?raw';

layers: [
  { id: 'bg', depth: Layer.BEHIND, svg: cellarSvg },
  // A function of state: each distinct result is rasterized once and cached.
  { id: 'hatch', depth: Layer.BEHIND, x: 400, y: 260, w: 90, h: 50,
    svg: (state) => hatchArt(state.getFlag('hatchOpen')) },
],
```

- Layers are rasterized **once**, under the room-transition fade, and the
  textures for the current and previous room stay cached (walking back is
  instant). Drawing a live SVG every frame would re-run its filters each
  frame; this way a grain filter or a big gradient costs nothing at runtime.
- `ctx.repaint()` re-evaluates `svg` functions. A variant seen before swaps in
  synchronously; a new one swaps once decoded (a few ms) — `await
  ctx.repaint()` if a script must wait for it. Static art plus small
  state overlays (`visible`, or a small `svg` function layer) keeps repaints
  cheap; the demo's backdrops never change, only their overlays do.
- SVG drawn as an image is sandboxed by the browser: no scripts, no external
  files, and no web fonts — text uses system fonts (pick generic fallbacks).
  Undecodable markup is logged with the parser's message and leaves the layer
  blank instead of stalling the room.
- Big layers: prefer tiled `<pattern>`s for texture (the demo's grain is a
  256 px tile) over filters applied to huge shapes.

**SVG characters and icons.** The asset manifest takes procedural SVG art too
(`svgActors`, `svgImages`), rasterized at boot (global manifest) or on first
entry (a room's manifest):

```ts
assets: {
  svgImages: [{ key: 'icon-flashlight', width: 64, height: 48, svg: FLASHLIGHT }],
  svgActors: [{
    key: 'guy', width: 64, height: 120,
    poses: { idle: { frames: 8, frameRate: 4 }, walk: { frames: 8, frameRate: 12 },
             talk: { frames: 4, frameRate: 8 } },
    // One frame of one pose/direction; side views face right (mirrored for left).
    draw: (variant, pose, frame) => drawGuy(variant, pose, frame),
  }],
},
```

Each frame becomes a texture and the `<key>-<pose>-<variant>` animations are
registered, so an actor just uses `textureSet: 'guy'`. The demo's cast
(`src/game/art/characters.ts`) are puppets posed from joint angles — walk
cycles are a few lines of trigonometry, not hand-drawn frames. The rig is
reusable: `HumanLook`'s `head`/`torso` hooks dress it differently, and
`drawHumanFront(look, rig)` / `drawHumanSide(look, rig)` draw hand-built poses (the adventure's cast in
`src/goa/art/cast.ts`).

**Custom poses.** `poses` may hold more than idle/walk/talk — a dance, a
seated or sleeping pose — registered the same way. Two ways to use them:

```ts
// Durable, state-driven: replaces idle while it returns a pose name
// (re-evaluated on ctx.repaint(), so it survives save/load).
cop: { id: 'cop', name: 'Partykiller', textureSet: 'cop', talkColor: '#9be89b',
       stance: (state) => (state.getFlag('copAsleep') ? 'sleep' : undefined) },

// Transient staging in a cutscene: hold a pose for a while (Esc-skippable).
await ctx.animate('cop', 'traffic', 3200);
const disco = ctx.animate('cop', 'disco', 3600); // runs while others talk
await ctx.playerSay('Und ein überraschend ehrgeiziger Discofinger.');
await disco;

// A scripted pose with a talking variant: the engine shows 'phonetalk' while
// Kit says a line and 'phone' again once it is said (the English game).
await ctx.animate('player', 'phone', { talk: 'phonetalk' });
await ctx.playerSay('Hello?');
await ctx.animate('player', null); // back to normal posing
```

**The demo's toolkit.** `src/game/art/toon.ts` is a small, game-side helper
library for the house style: `wobble()` (hand-drawn, slightly bowed edges),
`crookedRect()` (DOTT architecture never stands plumb), `inked()` (fill + ink
outline), `glow()` light pools, `vignette()`, and `grainOverlay()` (paper
grain + painted mottle). Seeds are fixed, so markup — and the texture cache —
is stable across repaints.

**Author in SVG, ship PNG.** `tools/gen-assets.mjs` renders the gallery's
PNGs from `src/game/art/pngSources.ts` (loaded through Vite's SSR loader,
rasterized in Chromium) — a route for art that should ship as files.

### UI theme

The built-in interface (verb band, inventory, speech, menus) takes an optional
`theme` in `GameContent`; anything omitted keeps the engine's default look:

```ts
import '@fontsource/fredoka/500.css'; // bundle the web font (boot waits for it)

theme: {
  font: "'Fredoka', Verdana, sans-serif", // all engine text
  panel: 'ui-panel',   // 960×150 texture behind verbs + inventory
  slot: 'ui-slot',     // 104×58 texture behind each inventory slot
  verb: '#e2c98e', verbHover: '#fff27a', verbSelected: '#9cf07a',
  sentence: '#f4ead0',
},
```

The demo draws its panel and slots as `svgImages` in `src/game/art/ui.ts`.

### A hotspot

```ts
{
  id: 'cabinet',
  name: 'wall cabinet',                // shown in the sentence line
  rect: { x, y, w, h },                // or polygon: [{x,y}, ...]
                                       // or actor: 'npcId' — see below
  walkTo: { x, y }, facing: 'up',      // where the player stands to interact
  defaultVerb: 'open',                 // used on right-click
  visible: (state) => !state.getFlag('hidden'),
  on: {
    lookat: 'A sturdy little cabinet.',        // string = player one-liner
    open: async (ctx) => { /* full script */ },
  },
  onItem: {
    use: { key: async (ctx) => { ... } },      // "Use key with cabinet"
    give: { coin: 'It has no pockets.' },
  },
}
```

Any handler is either a **string** (spoken by the player) or an **async
function** receiving the `ScriptContext`. Missing verbs fall back to sensible
default responses (`UIStrings.defaultResponses` in `engine/strings.ts`,
translatable per game).

**NPC hotspots** bind to a live actor instead of fixed geometry — essential
for characters that move:

```ts
{ id: 'blobbo', name: 'Blobbo', actor: 'critter', defaultVerb: 'talkto',
  on: { talkto: async (ctx) => { ... } } }
```

The clickable area follows the actor's sprite every frame, the player's
approach point is computed beside wherever the actor currently stands
(`walkTo` overrides it), and on interaction the actor stops walking and turns
to face the player. Pair it with an ambient that strolls the NPC around — the
gallery's Blobbo does exactly this.

### Items, actors, dialogs

- **Items** (`items.ts`): id, name, icon texture, `lookAt`, `combine` map
  for item-on-item, and optional `use` for an item that works on its own
  (drink it, read it): it runs on *Use + item*, or on a second click on the
  item in hand; items without it are armed for "Use X with …".
- **Actors** (`actors.ts`): id, name, speech color, texture set, speed, an
  optional `stance` (see [custom poses](#vector-art-svg)), and `headroom` —
  empty frame rows above the head, so speech sits right above the head.

### Multiple playable characters (optional)

Games can have several switchable characters (à la *Day of the Tentacle*).
It's entirely **opt-in** — a game with one `playerId` and no party behaves
exactly as a single-character game, and the switcher UI never appears.

The model: **flags are global** (one shared world), while **location and
inventory are per character**. Turn it on by declaring a `party` in the
content, or grow it at runtime:

```ts
// Someone joins mid-game (the demo: Pia, a climber on the mountain):
ctx.addToParty('pia');            // captures her current position; shows the switcher
ctx.removeFromParty('pia');       // she leaves again (never the active character)
```

Who leaves loses their stored place **and inventory**: hand over what is worth
keeping first (`ctx.giveTo`). In the current room they stay on as an ordinary
actor until the room is left; after that, only where a room's `actors` place them.

Once there are 2+ characters:
- A **portrait strip** (top-left) switches control; **number keys 1–6** do too.
- Each character carries their **own inventory** (the panel shows the active
  one). `ctx.hasItem(id, char?)` / `ctx.addItem(id, {char})` are character-aware.
- Over a hotspot of the room a click reaches a party member only where their
  picture is drawn (on the bare floor their whole box counts), so a small
  hotspot beside one stays clickable. One they really stand in front of is
  the game's to clear: `stepAside` in `src/english/c4.ts`, `IN_THE_WAY5` in
  `c5.ts`.
- Clicking a **co-located party member** switches to them; **giving** them an
  item runs their hotspot's `onItem.give` handler if they have one (a scripted
  exchange), else just transfers it. `ctx.giveTo(char, item)` does it from a
  script. Where members overlap, the click (and the sentence line) goes to
  the one drawn on top, not the first in party order.
- Switching to someone in **another room** fades there, with the input held
  until that room is in (clicks and keys in the fade do nothing); characters
  you leave behind stay **parked** where you left them.
- A switch is refused while a scene or a dialog runs. While the active
  character is only walking, it happens at once: the walk ends where they are,
  and what they walked up to do is off, as with a click on the floor. (With a
  verb or an item chosen, a click on the member in the room uses that on them
  instead, as on any hotspot; their portrait and number key switch.)
- Save/load round-trips the whole party (old single-character saves migrate).
- **Portrait clicks.** `GameContent.onPortraitClick(ctx, id)` runs when the
  player clicks the portrait of the character they already control — a good
  place for "what now?". It runs like an item look (input locked until it is
  done; a walk under way ends first); without it such a click does nothing.
- **Portrait pictures.** The strip shows the texture `ActorDef.portrait` names
  — a head, say, as an `svgImages` entry of `GameContent.assets` (square, so it
  fills the 46 px box) —, else the whole figure (its front idle frame), scaled
  to fit by both sides, so a wide figure (a mouse) fits too.
- **Badges.** `ActorDef.badge(state)` may name a texture that floats over the
  actor's head (hidden while their line shows there) and sits in the corner of
  their portrait — who is really in this body, say. `ctx.repaint()` re-derives
  it; for the strip, emit `party` when it changes (see the next point).
- The strip follows the `party` event (`addToParty`, `removeFromParty`, a switch, a load, a
  developer jump). A game without portraits whose actors change their texture
  set while in the party (a getter on `textureSet`) emits
  `engine.events.emit('party')` itself, so the strip shows the new picture.
- With the strip up, **toasts** show beside it at the top of the picture, on a
  dark panel, instead of above the UI band. A line spoken from high up (a voice
  in the ceiling) keeps below the portraits and a toast that show over it.
- A developer scene can set up a whole party — see
  [Developer mode](#developer-mode-jump-to-any-scene).

In the demo: climb the mountain, talk to **Pia** at the summit to recruit her,
then switch with the portraits / number keys, and hand her the meadow
**canteen** for a reward.
- **Dialogs** (`dialogs.ts`): nodes of choices, each with optional `if`
  condition, `once` flag, `script`, and `next`/`end` to control flow. Choice
  menus lay out by each line's real height (no overlap when a choice wraps)
  and paginate automatically when they don't all fit the UI band.

### ink dialogs

Conversations can also be authored in
[ink](https://www.inklestudios.com/ink/), inkle's narrative scripting
language — better for writer-heavy dialog (weave syntax, automatic read
counts, an editor with live preview). Blobbo's conversation is the working
example: `src/game/blobbo.ink`, wired up in `src/game/blobboDialog.ts`:

```ts
story ??= new Compiler(blobboSource).Compile() as unknown as InkStory;
await ctx.inkDialog(story, {
  entry: 'chat',
  stateFlag: 'ink:blobbo',                       // persists read counts/choices in a save flag
  speakers: { BLOBBO: 'critter', NORB: 'norb' }, // "BLOBBO: line" -> that actor speaks
  vars: { has_hamster: ctx.hasItem('hamster') }, // game state in
  bindings: { sfx: (n) => ctx.sfx(n) },          // ink EXTERNAL functions
  onEnd: (get) => { if (get('friend')) ctx.setFlag('blobboFriend'); },  // state out
});
```

It runs through the same choice UI, speech, busy, and Esc-skip machinery as
native dialogs. Because the full ink state is serialized into a normal game
flag after each conversation, exhausted once-only choices and ink variables
survive save/load. The engine side (`engine/InkDialogRunner.ts`) is
structurally typed — games that don't use ink don't depend on it.

### The `ScriptContext` API

Every handler and cutscene receives a `ctx`. The essentials:

| Call | Does |
| --- | --- |
| `ctx.playerSay(text)` / `ctx.say(actorId, text)` | Show a speech line (await to block until dismissed); it stays up by its length × `readingPace`, adjusted by the text speed — or, in a scene at the text speed's click stop, until skipped |
| `ctx.walkTo(actorId, x, y)` | Walk an actor along the floor to a point |
| `ctx.face(actorId, dir)` | Turn an actor (`'up'`/`'down'`/`'left'`/`'right'`) |
| `ctx.animate(actorId, pose, ms?)` / `ctx.animate(actorId, pose, { ms?, talk? })` | Play a custom pose (a dance, …); with `ms`, hold it that long, then back to normal; `null` ends it. `talk`: the pose's talking variant — shown while the actor says a line, swapped back once the line is said (`ctx.animate('player', 'phone', { talk: 'phonetalk' })`, then plain `ctx.playerSay`) |
| `ctx.place(actorId, x, y, facing?)` | Put an actor somewhere instantly (cutscene staging) |
| `ctx.cutscene(script)` | Run a script with input locked — for timers/ambients that need a real cutscene |
| `ctx.wait(ms)` | Pause |
| `ctx.goToRoom(id, entry?, { ownScene? })` | Fade to another room at a named entry. `ownScene: true`: an Esc on the way out ends at the door — the next room's `onEnter` plays normally instead of being fast-forwarded too (for ordinary exits; leave it out where the scene goes on in the next room) |
| `ctx.roomShown()` | In an `onEnter`: wait until the new room's fade-in is over. `onEnter` starts while the picture is still black, so await this before a motion the player should see (coming down a ladder). Returns at once when the room is already shown or during a fast-forward |
| `ctx.dialog(id)` | Run a dialog tree |
| `ctx.flag(key)` / `ctx.setFlag(key, val?)` | Read / write world state |
| `ctx.once(key, script?)` | Run something only the first time (persisted); returns whether it ran |
| `ctx.hasItem(id)` / `ctx.addItem(id)` / `ctx.removeItem(id)` | Inventory |
| `ctx.repaint()` | Redraw paint/svg layers, re-check layer visibility, rebuild walk area (await it to wait for new SVG variants) |
| `ctx.layerObj(id)` | Live Phaser object of a layer (transient cutscene tweens only) |
| `ctx.tween(obj, props, ms?, { skippable? })` | Tween any game object and await completion; ambient motion passes `skippable: false` so a fast-forward elsewhere doesn't snap it. A tween stopped or killed (`ctx.scene.tweens.killTweensOf(obj)`) is over too: the await returns with its targets where they are, and a later Esc leaves them there |
| `ctx.sfx(name)` | Play a sound effect (loaded key, or a built-in bleep: `pickup`/`open`/`zap`/`deny`/`win`/`step`/`thunder`/`toot`) |
| `ctx.playMusic(key)` / `ctx.stopMusic()` | Start/switch or fade out background music |
| `ctx.flash(color?, ms?)` / `ctx.shake(ms?, intensity?)` | Camera effects (while it shakes the picture is a touch larger, so its edges never show the empty canvas) |
| `ctx.zoomCamera(zoom, ms?)` | Tween camera zoom (cutscene-scoped; rooms reset to 1) |
| `ctx.panCamera(x, y?, ms?)` / `ctx.followPlayer(ms?)` | Pan a scrolling room's camera to centre on a world point (bounds allowing; it stops following the player), and back to the player, following again. Cutscene-scoped: the end of the scene and every room entry hand the camera back to the player |
| `ctx.toast(text)` | Short notice that fades by itself (after 1.8 s; longer with a `readingPace`), above the UI band, or beside the portrait strip once there is a party. A new one replaces the one on screen |
| `ctx.easyMode` | The player picked the easy mode (games with `GameContent.easyMode`) — give more hints |
| `ctx.skipping` | The running cutscene is being fast-forwarded (Esc) — check it to hold back a scene the player should actually see |
| `ctx.gameTime` | The game clock in ms (`engine.gameTime`): the sum of the room scene's frame times — the clock its timers (ambients, `ctx.wait`), tweens and lines run on, Phaser's smoothed frame time, so a stalled frame stretches it less than the wall clock. Take differences of it to time something as the game's own timers do. Never reset, not saved |
| `ctx.playerActs` | How many actions the player has set going with a click or a key (`engine.playerActs`): a walk, a verb on a hotspot or an actor, an inventory item looked at, used or combined, an item passed to or a switch to another party member — not picking a verb or taking an item in hand, not skipping a line or picking a dialog choice. Note it and compare later: a different number means the player acted in between, even if that action is already over (polling `ctx.busy` misses a click whose script returns at once). Never reset, not saved |
| `ctx.showTitle(text, ms?)` | Big centered title card, cleared on room change; with `ms` it fades out after that long, or after the time its text takes to read if that is longer (await it to wait for that); a click ends it early, and past `ms` a blinking **▼** under it says so |

## Using PNG assets

The demo's art is mostly SVG drawn in code, but the engine fully supports real
**PNG** art — image backgrounds, inventory icons, and spritesheet-animated
characters. You mix and match freely; the Gallery room in the demo is entirely
PNG-driven while the other rooms are vector art.

### 1. Drop files in `public/img/`

Anything under `public/` is served verbatim in dev and copied into `dist/` on
build, so `public/img/hero.png` is reachable at `img/hero.png`.

### 2. Declare them in the asset manifest

`src/game/assets.ts` lists what to preload. `BootScene` loads it all before the
game starts. (Prefix URLs with `import.meta.env.BASE_URL` so they resolve both
locally and under the GitHub Pages subpath.)

```ts
export const ASSETS: AssetManifest = {
  images: [
    { key: 'gallery-bg', url: `${import.meta.env.BASE_URL}img/gallery-bg.png` },
  ],
  spritesheets: [
    { key: 'critter', url: `${import.meta.env.BASE_URL}img/critter.png`,
      frameWidth: 48, frameHeight: 48 },
  ],
  anims: [
    // Key convention: `<textureSet>-<pose>-<variant>`
    // pose = idle|walk|talk, variant = front|back|side
    { key: 'critter-idle-front', texture: 'critter', frames: [0, 1], frameRate: 2 },
    { key: 'critter-walk-side',  texture: 'critter', frames: [12,13,14,15], frameRate: 9 },
    // ...one per pose × direction the actor uses
  ],
};
```

An animation can also take whole textures as its frames — e.g. a few
`svgImages` drawn as states of a blinking sign — with `textures` instead of
`texture` + `frames`; an `anim` layer then plays it (the Picasso's slot
machines: `{ key: 'picasso-slots', textures: [...], frameRate: 4 }`).

A manifest can be **global** (registered in `src/game/index.ts` as
`assets: ASSETS`, loaded at boot — use for shared assets like a player
spritesheet) **or per-room**, which loads lazily. See
[Lazy per-room loading](#lazy-per-room-asset-loading).

### 3a. PNG backgrounds and props

Any layer can be a loaded image — a backdrop, an occluder, or a foreground
overlay (see [Layers & depth](#layers--depth)):

```ts
export const galleryRoom: RoomDef = {
  id: 'gallery',
  layers: [
    { id: 'bg', depth: Layer.BEHIND, image: 'gallery-bg' },      // backdrop PNG
    { id: 'pillar', depth: Layer.FRONT, image: 'pillar', x: 290, y: 90 }, // alpha PNG
  ],
  walkArea: [ ... ],
};
```

(If a layer's art needs to change with game state, use `paint(g, state)` +
`ctx.repaint()` instead, or a `visible: (state) => ...` condition.)

### 3b. PNG-spritesheet character

An actor's `textureSet` is the naming prefix the engine looks animations up by.
Point it at your spritesheet key and define animations named
`<textureSet>-<pose>-<variant>` — that's the **entire** contract. No engine
changes, and such an actor walks, talks, and path-finds like any other:

```ts
critter: {
  id: 'critter', name: 'Blobbo', talkColor: '#ffcf6a',
  textureSet: 'critter',      // matches the spritesheet + anim key prefix
  baseScale: 1.5, speed: 130,
},
```

Place it in a room (`actors: [{ id: 'critter', x, y }]`) and give a hotspot a
`talkto` handler, exactly as with procedural actors. The demo's `critter.png`
is an 8×3 grid of 48×48 frames covering all nine pose/direction combinations.

> The frames only need to exist for the poses/directions an actor actually
> uses. A stationary NPC that only ever faces front needs just
> `<set>-idle-front` and `<set>-talk-front`.

### Lazy per-room asset loading

The global manifest loads everything at boot — fine for a few rooms, a heavy
up-front download for dozens. Instead, give a **room** its own `assets`
bundle: it loads the first time that room is entered (under the transition
fade, with a brief "Loading…" overlay only if it's slow) and is cached for
the rest of the session.

```ts
// src/game/rooms/gallery.ts
export const galleryRoom: RoomDef = {
  id: 'gallery',
  assets: {                                  // loaded on first entry, then cached
    images: [{ key: 'gallery-bg', url: `${BASE}img/gallery-bg.png` }],
    spritesheets: [{ key: 'critter', url: `${BASE}img/critter.png`, frameWidth: 48, frameHeight: 48 }],
    anims: [{ key: 'critter-idle-front', texture: 'critter', frames: [0, 1], frameRate: 2 }],
  },
  layers: [ ... ],
};
```

The engine reads a room's `assets` on **every** entry and loads only what is
missing (anything already loaded, by this room or another, is skipped), so
re-entering a room costs a few texture lookups. `assets` may therefore be a
getter that depends on the state: a room that gains a character later in the
story lists that character's art only from then on, and the next entry loads
it, even if the room was loaded before in the same session.

```ts
// the English game's market (src/english/rooms/market.ts), in short: chapter 2 adds Wanda and Kit's phone poses
get assets() { return engine.state?.getFlag('c2Started') ? withC2Casts(BASE_ASSETS) : BASE_ASSETS; },
```

Anything a room references (a `background`/layer image, an actor's spritesheet,
a layer `anim`, room `music`) must be reachable either from the global manifest
or from that room's `assets`. The demo puts **every** PNG on the room that uses
it (the gallery's backdrop/pillar/critter/sconce, the mountain's bird), so the
game boots with zero image downloads and only fetches art as you explore. Start
big games this way; keep only genuinely shared assets in the global manifest.

## Music & sound

The audio system (`engine/Audio.ts`) mixes two sources through one graph so
volume and mute apply to everything uniformly:

- **Procedural** — chiptune music tracks and bleep SFX synthesized with
  WebAudio, so the demo has a soundtrack with **no audio files**.
- **Loaded** — real audio files declared in the manifest and played through
  Phaser. A loaded key always overrides a procedural one of the same name.

Players get a **🔊 mute button** (top-right) and the **M** key. Master / music /
SFX volumes and the mute state are exposed on the `audio` singleton and
persisted to `localStorage`.

### Per-room music

Give a room a `music` key; the engine crossfades to it on entry (and leaves it
playing if the next room omits `music`):

```ts
export const labRoom: RoomDef = {
  id: 'lab',
  music: 'lab-theme',   // a built-in procedural track, or a loaded audio key
  // ...
};
```

The engine has built-in procedural tracks (`lab-theme`, `hall-theme`,
`gallery-theme`, … in `engine/Audio.ts`). A game adds its own through
`GameContent.music` — a map of `MusicTrack`s (a bpm plus bass/lead note rows),
playable by key like the built-ins; see `src/goa/music.ts`.

A `MusicTrack` is a plain two-voice loop by default. Optional fields give it
more colour without leaving the generator (so anything timed to its beat stays
in step):

| Field | Effect |
|---|---|
| `warmBass: true` | an analog-style bass (detuned saws and a sub through a resonant low-pass) instead of a bare oscillator |
| `leadDuty: 0.125 \| 0.25` | the lead as a pulse wave of that duty instead of `leadType` |
| `arp: [...]` | a third, quiet voice in the same format as `lead` |
| `drums: { kick, snare, hat, clap }` | drum rows, one character per 8th note: `x` a hit, `o` a soft one, anything else a rest |
| `echo: 0.3` | a feedback echo on lead and arp |
| `leadLevel: 0.8` | lead volume relative to the default |

### Sound effects from scripts

```ts
ctx.sfx('zap');          // built-in bleep, or a loaded audio key
ctx.playMusic('boss');   // switch tracks mid-scene
ctx.stopMusic();         // fade out
```

### Using real audio files

Add them to the manifest (`game/assets.ts`); `BootScene` preloads them and they
become playable by key. Because a loaded key wins over a procedural one, you can
override the demo's synth sounds just by shipping files with the same names:

```ts
export const ASSETS: AssetManifest = {
  audio: [
    { key: 'lab-theme', url: `${import.meta.env.BASE_URL}audio/lab.ogg` },
    { key: 'zap',       url: `${import.meta.env.BASE_URL}audio/zap.wav` },
    // url may be an array of formats for cross-browser fallback:
    { key: 'win', url: ['audio/win.ogg', 'audio/win.mp3'].map(u => import.meta.env.BASE_URL + u) },
  ],
};
```

> Browsers only start audio after a user gesture. The engine handles this: music
> requested before the first click is deferred and starts on that click.

## The demo puzzle

Bring Ned the Tentacle something *warm, fuzzy, and radioactive*:

1. Take the **battery** off the lab table.
2. Go to the hallway; **push** the ficus aside to uncover a **key**.
3. Back in the lab, **use the key** on the cabinet to free a **hamster**.
4. **Use the battery** on the Zap-O-Matic to power it, then **use the hamster**
   on it to irradiate him into a *glowing hamster*.
5. **Give the glowing hamster** to Ned. Roll credits.

## Testing

The engine ships with an end-to-end Playwright harness (36 suites in
`tests/`): the start page (`verify-start`), the full demo puzzle, the adventure's opening in the dorm kitchen and its pub riddle,
the Hölderlinturm's time layers and riddle (`verify-hoelderlin`), layers/occlusion, SVG layers and their
texture cache, renderer transparency, scrolling +
world-coordinate input, ambients/scale-map/zoom, regions + cutscene skip,
NPC-bound hotspots, ink dialogs (including save/load persistence), audio
(verified through a WebAudio analyser — mute really silences output), the
options menu, save slots with overwrite/delete confirmation, the title
screen's New Game/Continue, the developer scene picker (`verify-dev`), and the
English game (`verify-english`: the German help, every dev scene and the whole
first chapter — the slowest suite, about 9 minutes) and its second chapter
(`verify-chapter2`: the handover from chapter 1, every chapter-2 dev scene, the
chapter played through with the German help on, the phone in every room, the
player's turns and how long the long scenes take, and that Kit and Wanda are
in the picture for every line of theirs; its parts side by side in eight tabs)
the ways between its rooms (`verify-moves`: in every frame of them, that Kit's
way in is seen and Wanda comes in after her)
and its third chapter (`verify-chapter3`: the seam from the evening attic, the
chapter played through twice — in the design's order with the German help on,
and with the canal before the market and Esc in every scene —, the wrong tries
and the song's falling score, "What now?" in every reachable state, every turn
given again after a save and a load, the time of every long scene (a warning
above 45 s or more than 15 % off the suite's own baseline, a failure above
60 s), every speaker in the picture, every chapter-3 dev scene and the phone
in every part of the chapter; fourteen tabs side by side, about 8 minutes)
and its fourth chapter (`verify-chapter4`: the seam from the roof, the chapter
played through with switches by picture and by key, in the design's order and
in the other orders it allows, the party after every join (who is in it,
where, with what) and the pictures in the strip, the time of every long scene
(a failure above 45 s, a warning above 110 % of the design's time), that
Peanut and Seven only toot and squeak, every speaker in the picture, every
hotspot with every character, the hint for every member in every dev scene,
the default answers, no dead ends, a save and a load at every turn, the German
help, the present tense, the parking spots and that nobody is left standing in
front of what another member needs, switches between every two rooms (also
faster than the fade), that a switch, a load or a jump stages no arrival, and
that the parcel's close-up and the finale's picture show what they should;
about 80 minutes on four CPUs, three tabs at a time, by far the slowest
suite) and its fifth (`verify-chapter5`: the seam from the kitchen party, a
save made there and nothing of chapter 5 in the older chapters' scenes; the
chapter played through with the German help on and the hint asked before
every step, and with Esc in every scene, a save and a load after every step
and two extra sneezes at every flower that is awake; every hotspot with every
body and every mind and every verb; badge, name and portrait after a sneeze, a
load and a jump; the guard's riddle with none to three lessons; the wrong
tries; the hint of every step, for every member; the time of every scene (a
warning above 45 s, a failure above 60 s); every speaker in the picture; the
end, without Peanut and without the scarf, and a tab closed in the middle of
a scene; about 45 minutes). `verify-deadends` hunts for dead ends in all five
chapters (about 12 minutes): a wild player starts in one of a chapter's
developer scenes and tries anything a player can (any verb and item on
anything, wrong answers, switches, Esc and clicks in the middle of a scene, the
options menu, F5 and F9, closing the tab and CONTINUE), then a solver has to
finish the chapter from wherever that led, by real clicks and from the live
state alone — in chapters 3 to 5 by doing what "What now?" says, so a hint
that leads nowhere or in a circle fails too. After every action it checks that
input comes back, that nobody is missing or there twice, that no item is lost
or doubled, the camera, the music, the German and that there was no page error.
The solver also plays each chapter alone, from a new game or the end of the
chapter before, with Esc in every scene, with F5 and F9 in every state, or with
the options menu opened in the middle of the walks. A failure prints its seed
and its last actions. For a longer hunt give it other seeds:
`DEADENDS_SEEDS=25` (1 to 25 for every chapter) or `DEADENDS_SEEDS=101-140`,
`DEADENDS_JOBS=ch3` for one chapter, `DEADENDS_PARALLEL=<n>` for the number of
tabs. The jobs of the
four chapter suites run side by side in as many tabs as the free memory holds
(`tabLimit` in `tests/helpers.mjs`); `C2_PARALLEL=<n>` to `C5_PARALLEL=<n>`
set the number, `C2_JOBS=<names>` to `C5_JOBS=<names>` run only some jobs, and
`C4_SHARD=<k>/<n>` and `C5_SHARD=<k>/<n>` run the `k`-th of `n` parts of
`verify-chapter4` and `verify-chapter5` (what the CI does).
The design asks for every stretch without a click to stay under 60 s at the
normal text speed, German help off. At the English game's reading pace
(`readingPace: 3`) the long scenes are cut to fit, and five are split by a turn
for the player: the rest of chapter 2's opening, Wanda joining Kit in the
classroom (a click on the door or on her in that turn plays her part first),
Mrs Twigg seen from Mum's bus at the market, the skating club's arrival at the
canal and the evening sting start only after the player's next click has
played out, or after six seconds of control without one (on the game clock,
`ctx.gameTime`, which the room's ambient that watches the turn runs on). Any
click that sets something going counts (the engine counts them, `ctx.playerActs`), also one that comes
before the game has looked again, or whose action is over at once. A sentence
half built (a verb or an item chosen) holds the rest back for up to 18 s, a
scene that is not the player's and the options menu stop the clock, a click
whose own scene kept the player watching for more than six seconds is
followed by a fresh turn (once: after the next action the rest comes, however
long that one was, so nobody can put the story off for ever), and a reload in the turn gives it again (a turn
belongs to the game state it was given in: one from before a load is none,
even if the load comes in the frame it runs out). A turn
given while another is open waits behind it: if the class leaves in the
opening's turn, Kit's plan for the attic still comes first, then a turn, then
Wanda (a click on the door or on her plays the plan first then).
`verify-chapter2` measures the long stretches (its `TIMING` table: the
handover, the arrivals at the market and the canal, every scene split by a turn
and the long puzzle scenes) on the game clock, from the click to the moment the
player has control again, and fails any at 60 s; its turn jobs check the rules
above. Whatever has to happen within a turn (a click, F5/F9, Esc, the options
menu) is done in the page, in the frame the game gets there, with input
dispatched as the browser does it (mouse events on the canvas, keys on the
window), and what it led to is read from notes the page keeps of every line,
flag and scene, with their game time — never across a round trip to the
browser, which takes seconds on a busy machine. With the German help on, lines stay up longer for the German under
them, and the long stretches take about one and a half times as long.

```bash
npm i                                  # playwright is a devDependency
npx playwright install chromium        # one-time browser download
npm test                               # all suites (~3 hours)
node tests/run-all.mjs ink title       # just the suites matching those names
node tests/run-all.mjs '!verify-chapter'  # all but the suites matching that name
```

The runner starts its own Vite dev server (suites need the dev-only
`window.__engine` debug hook) and writes failure screenshots to
`tests/screenshots/` (git-ignored). The same suites run in CI on every push to
main (`.github/workflows/test.yml`), in seven parts side by side (about half an
hour): the engine and the adventure, chapters 1 to 3 of the English game, its
chapter 4 in three parts and its chapter 5 in two, the second with the hunt for
dead ends. The suites drive the demo, so their URL
carries `?game=demo` (`verify-goa` and `verify-hoelderlin` switch to the adventure themselves,
`verify-english`, `verify-moves`, `verify-chapter2`, `verify-chapter3`, `verify-chapter4`, `verify-chapter5` and `verify-deadends` to the English game). To
smoke-test a deployed build: `BASE_URL='https://your-site/?game=demo' node tests/smoke.mjs`.

`tools/gen-previews.mjs` takes the start page's pictures of the games again.
`tools/gen-assets.mjs` regenerates the PNGs in `public/img` from their SVG
sources in `src/game/art/pngSources.ts` (`OUT=public/img node tools/gen-assets.mjs`).

## Notes on scaling this up

- **Real assets:** see [Using PNG assets](#using-png-assets). Declare them
  per-room (`RoomDef.assets`) so they [load lazily](#lazy-per-room-asset-loading)
  as the player explores instead of all at boot. To go fully file-based, swap
  the manifest's `svgActors`/`svgImages` for spritesheets and images.
- **More save slots:** bump `SAVE_SLOTS` in `engine/Engine.ts` (and the
  `slotLabels` in the UI strings) — storage, the options menu, and the title screen's
  Continue all follow it.
- **Diagonal occlusion without slicing:** if a scene ever truly needs it,
  extend `LayerDef.depth` to accept `(actorX) => number` — the slice approach
  has covered every case so far.
