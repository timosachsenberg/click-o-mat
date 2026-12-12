import type { DialogChoice, DialogDef } from '../engine/types';
import type { ScriptContext } from '../engine/ScriptContext';
import { SONGS, playSong, type SongId } from './jukebox';

/** Ordering at the bar: the free choice of drinks. Shared by talking to Ali
 *  and by handing him the coin. */
function drinkChoices(back: Partial<DialogChoice>): DialogChoice[] {
  return [
    {
      text: 'Eine Red Cow?',
      script: async (ctx) => {
        await ctx.say('ali', 'Aus.');
      },
    },
    {
      text: 'Ein Flying Pony?',
      script: async (ctx) => {
        await ctx.say('ali', 'Auch aus.');
      },
    },
    {
      text: 'Eine Magic Woman?',
      script: async (ctx) => {
        await ctx.say('ali', 'Die haben wir, mein Lieber.');
      },
    },
    {
      text: 'Dann eine Magic Woman.',
      end: true,
      script: async (ctx) => {
        await ctx.say('ali', 'Gute Wahl, mein Lieber.');
        await ctx.playerSay('Ich hatte eine Wahl?');
        await ctx.say('ali', 'Du durftest alle drei vorlesen.');
        if (!ctx.hasItem('euro')) {
          await ctx.say('ali', 'Zwei Euro.');
          await ctx.playerSay('Hab ich nicht mehr.');
          return;
        }
        ctx.removeItem('euro');
        ctx.face('ali', 'up');
        await ctx.wait(800);
        ctx.sfx('open');
        ctx.face('ali', 'down');
        ctx.setFlag('boughtDrink');
        ctx.addItem('magicwoman');
        await ctx.playerSay('Meine letzten zwei Euro. Gut angelegt. Hoffentlich.');
      },
    },
    { text: 'Doch nichts.', ...back },
  ];
}

/** What the guests make of each song. Only one of them has the refrain. */
const SONG_REACTIONS: Record<SongId, Array<['ali' | 'cop', string]>> = {
  pfand: [['cop', 'Pfandbetrug ist auch Betrug. Selbst im Schlager.']],
  baggersee: [['ali', 'Barfuß. Im Keller. Mutig.']],
  polonaise: [['cop', 'Polonaise ohne Anmeldung ist eine Versammlung.']],
  gemuetlichkeit: [['ali', 'Oh! Mein Lied.']],
};

function songChoice(id: SongId): DialogChoice {
  return {
    text: `„${SONGS[id].title}“`,
    say: false,
    end: true,
    script: async (ctx) => {
      await playSong(ctx, id);
      for (const [who, line] of SONG_REACTIONS[id]) {
        if (who === 'cop' && ctx.flag('copAsleep')) continue;
        await ctx.say(who, line);
      }
    },
  };
}

/** Ali won't talk about the Goa: the Partykiller sits right next to it. */
async function partykillerListens(ctx: ScriptContext): Promise<void> {
  await ctx.say('ali', 'Nicht so laut, mein Lieber. Neben dir sitzt der Partykiller.');
  await ctx.playerSay('Ist der nicht im Ruhestand?');
  await ctx.say('ali', 'Er schon. Seine Anzeigen nicht.');
  await ctx.say('cop', 'Ich kann euch übrigens hören.');
  ctx.setFlag('knowsPartykiller');
}

async function notWhileHeListens(ctx: ScriptContext): Promise<void> {
  await ctx.say('ali', 'Nicht, solange er zuhört, mein Lieber.');
  await ctx.say('cop', 'Ich höre immer zu. Vierzig Jahre Nachtschicht.');
}

/** The Partykiller sleeps: Ali has just said the Goa's password. */
async function tellPassword(ctx: ScriptContext): Promise<void> {
  await ctx.playerSay('Chakabunga.');
  await ctx.say('ali', 'Genau, mein Lieber. Und jetzt weißt du auch, wofür du die Energie brauchst.');
  ctx.setFlag('password', 'Chakabunga');
  ctx.sfx('win');
  ctx.toast('Passwort erhalten: Chakabunga');
}

export const DIALOGS: Record<string, DialogDef> = {
  ali: {
    id: 'ali',
    start: 'root',
    nodes: {
      root: {
        choices: [
          // The way to the password, asked two ways: by somebody still looking
          // for the Goa — and by somebody who has already fallen out of the
          // wormhole onto its dance floor and been thrown out (`wormholeUsed`).
          {
            text: 'Ich suche die Goa im Wald.',
            if: (s) => !s.getFlag('knowsPartykiller') && !s.getFlag('copAsleep') && !s.getFlag('wormholeUsed'),
            script: partykillerListens,
          },
          {
            text: 'Ali, ich brauch das Passwort für die Goa im Wald.',
            if: (s) => !s.getFlag('knowsPartykiller') && !s.getFlag('copAsleep') && !!s.getFlag('wormholeUsed'),
            script: partykillerListens,
          },
          {
            text: 'Und die Goa? Nur ganz leise?',
            if: (s) => !!s.getFlag('knowsPartykiller') && !s.getFlag('copAsleep') && !s.getFlag('wormholeUsed'),
            script: notWhileHeListens,
          },
          {
            text: 'Und das Passwort? Nur ganz leise?',
            if: (s) => !!s.getFlag('knowsPartykiller') && !s.getFlag('copAsleep') && !!s.getFlag('wormholeUsed'),
            script: notWhileHeListens,
          },
          {
            text: 'Also. Die Party im Wald?',
            if: (s) => !!s.getFlag('copAsleep') && !s.getFlag('password') && !s.getFlag('wormholeUsed'),
            script: async (ctx) => {
              await ctx.say('ali', 'Folge dem Bass, mein Lieber. Am Eingang sagst du Chakabunga.');
              await tellPassword(ctx);
            },
          },
          {
            text: 'Also. Das Passwort für die Goa?',
            if: (s) => !!s.getFlag('copAsleep') && !s.getFlag('password') && !!s.getFlag('wormholeUsed'),
            script: async (ctx) => {
              await ctx.say('ali', 'Ich hab’s schon gehört, mein Lieber: Einer fällt aus einem Loch, mitten auf die Tanzfläche. Das warst also du.');
              await ctx.say('ali', 'Dem Zwerg am Tor sagst du Chakabunga.');
              await tellPassword(ctx);
            },
          },
          {
            text: 'Wie war das Passwort nochmal?',
            if: (s) => !!s.getFlag('password'),
            script: async (ctx) => {
              await ctx.say('ali', 'Chakabunga. Und jetzt ab in den Wald, mein Lieber.');
            },
          },
          {
            text: 'Was ist das für ein Glas neben dir?',
            script: async (ctx) => {
              await ctx.say('ali', 'Mein Feierabend-Ouzo. Finger weg, mein Lieber.');
              if (!ctx.flag('copAsleep')) await ctx.say('cop', 'Ich hab ein Auge drauf.');
              if (ctx.easyMode) await ctx.say('ali', 'Außer bei meinem Lied. Da singen wir alle mit. Mit geschlossenen Augen.');
            },
          },
          {
            text: 'Was gibt’s zu trinken?',
            if: (s) => !s.getFlag('boughtDrink'),
            next: 'drinks',
            script: async (ctx) => {
              await ctx.say('ali', 'Steht alles auf der Karte, mein Lieber.');
            },
          },
          {
            text: 'Tschüss, Ali.',
            end: true,
            script: async (ctx) => {
              await ctx.say('ali', 'Mach’s gut, mein Lieber.');
            },
          },
        ],
      },
      drinks: { choices: drinkChoices({ next: 'root' }) },
    },
  },

  // The jukebox, once the coin is stuck in it: the credit never runs out.
  jukebox: {
    id: 'jukebox',
    start: 'songs',
    nodes: {
      songs: {
        choices: [
          songChoice('pfand'),
          songChoice('baggersee'),
          songChoice('polonaise'),
          songChoice('gemuetlichkeit'),
          { text: 'Lieber nichts.', say: false, end: true },
        ],
      },
    },
  },

  // Handing Ali the coin goes straight to ordering.
  'ali-order': {
    id: 'ali-order',
    start: 'drinks',
    nodes: {
      drinks: { choices: drinkChoices({ end: true }) },
    },
  },

  // The fire fighter on the turntable ladder at the kitchen's balcony.
  feuerwehr: {
    id: 'feuerwehr',
    start: 'root',
    nodes: {
      root: {
        choices: [
          {
            text: 'Danke! Sie haben mir das Leben gerettet.',
            once: true,
            script: async (ctx) => {
              await ctx.say('feuerwehr', 'Dir? Nee. Der Küche. Du hast nur geschnarcht. Das hat man bis runter auf die Straße gehört.');
            },
          },
          {
            text: 'Wie haben Sie mich überhaupt gefunden?',
            once: true,
            script: async (ctx) => {
              await ctx.say('feuerwehr', 'Die Nachbarin von gegenüber. Sie hat Rauch gesehen und uns angerufen.');
              await ctx.say('feuerwehr', 'Euer Rauchmelder hat ja keinen Pieps gemacht.');
              await ctx.playerSay('Die Batterie war ... in der Musikbox. Für die Party.');
              await ctx.say('feuerwehr', 'Natürlich war sie das.');
            },
          },
          {
            text: 'Muss ich das jetzt bezahlen?',
            once: true,
            script: async (ctx) => {
              await ctx.say('feuerwehr', 'Für eine verkohlte Pizza rücken wir normalerweise nicht aus. Ich schreib „Kleinbrand, Küche, Student“.');
              await ctx.say('feuerwehr', 'Das schreib ich in Waldhäuser Ost jedes Wochenende.');
            },
          },
          {
            text: 'Wissen Sie, wo heute Nacht die Goa steigt?',
            script: async (ctx) => {
              await ctx.say('feuerwehr', 'Eine Goa? So mit Bass im Wald? Davon weiß ich offiziell gar nichts.');
              if (ctx.easyMode) await ctx.say('feuerwehr', 'Inoffiziell: Frag mal unten in der Altstadt. Im Picasso weiß der Ali so was immer.');
              else await ctx.say('feuerwehr', 'Inoffiziell: Unten in der Stadt wissen die Leute so was. In den Kneipen.');
            },
          },
          {
            text: 'Können Sie mich in die Stadt mitnehmen?',
            once: true,
            script: async (ctx) => {
              await ctx.say('feuerwehr', 'Wir sind die Feuerwehr, kein Taxi.');
              await ctx.say('feuerwehr', 'Unten an der Haltestelle fährt der Fünfer. Der bringt dich runter an den Neckar.');
            },
          },
          {
            text: 'Ich komme.',
            end: true,
            script: async (ctx) => {
              await ctx.say('feuerwehr', 'Dann komm. Einfach auf die Leiter, ich halt sie fest.');
            },
          },
        ],
      },
    },
  },

  cop: {
    id: 'cop',
    start: 'root',
    nodes: {
      root: {
        choices: [
          {
            text: 'Guten Abend.',
            once: true,
            script: async (ctx) => {
              await ctx.say('cop', 'Ob der gut ist, entscheide ich.');
            },
          },
          {
            text: 'Sie sind also der Partykiller?',
            once: true,
            if: (s) => !!s.getFlag('knowsPartykiller'),
            script: async (ctx) => {
              await ctx.say('cop', 'Polizeihauptmeister außer Dienst.');
              await ctx.say('cop', 'Ich hab mehr Partys aufgelöst, als du je besuchen wirst.');
              await ctx.playerSay('Und jetzt?');
              await ctx.say('cop', 'Jetzt sitz ich hier. Und höre zu.');
            },
          },
          {
            text: 'Sie sehen müde aus.',
            script: async (ctx) => {
              await ctx.say('cop', 'Müde? Ich? Ich schlafe nicht. Ich lauere.');
              await ctx.playerSay('Und mal einen trinken?');
              await ctx.say('cop', 'Nie. Außer die Musik verlangt es. Dann muss man. Das ist quasi Vorschrift.');
              if (ctx.easyMode) {
                await ctx.say('cop', 'Drei Stück, und ich tanz auf dem Tresen. Hat man mir erzählt.');
                await ctx.playerSay('...Interessant.');
              }
            },
          },
          {
            text: 'Schönen Abend noch.',
            end: true,
            script: async (ctx) => {
              await ctx.say('cop', 'Ich hab dich im Auge.');
            },
          },
        ],
      },
    },
  },

  // The Goazwerg, bouncer at the Goa, wants the Goa's password — and he wants it said. The words
  // on offer sound alike; the right one is only among them once Ali has told
  // it (`password`). A wrong word ends the conversation: on the dance floor
  // that means out (rooms/goa.ts), at the gate it means try again.
  tuersteher: {
    id: 'tuersteher',
    start: 'root',
    nodes: {
      root: {
        choices: [
          {
            text: 'Das Passwort lautet …',
            next: 'wort',
            script: async (ctx) => {
              await ctx.say('tuersteher', 'Ich höre.');
            },
          },
          {
            text: 'Put put?',
            if: (s) => !!s.getFlag('putHeard'),
            script: async (ctx) => {
              await ctx.say('tuersteher', 'Das ist die Parole vom Hölderlinturm, Kollege. Hier ist Wald.');
            },
          },
          {
            text: 'Ali schickt mich.',
            if: (s) => !!s.getFlag('password'),
            script: async (ctx) => {
              await ctx.say('tuersteher', 'Ali schickt jeden. Passwort?');
            },
          },
          {
            text: 'Was ist das für eine Mütze?',
            once: true,
            script: async (ctx) => {
              await ctx.say('tuersteher', 'Saunamütze. Reiner Filz. Schützt vor Hitze, Kälte, Regen und schlechtem Techno.');
              await ctx.say('tuersteher', 'Jeder Goazwerg hat eine. Ohne Mütze kein Zwerg. Ohne Passwort kein Einlass.');
            },
          },
          {
            text: 'Ich steh auf der Gästeliste.',
            once: true,
            script: async (ctx) => {
              await ctx.say('tuersteher', 'Hier gibt’s keine Liste. Hier gibt’s nur das Passwort.');
            },
          },
          {
            text: 'Ich komm gleich wieder.',
            end: true,
            script: async (ctx) => {
              await ctx.say('tuersteher', 'Ich steh hier die ganze Nacht.');
            },
          },
        ],
      },
      wort: {
        choices: [
          {
            text: 'Cowabunga!',
            end: true,
            script: async (ctx) => {
              await ctx.say('tuersteher', 'Cowabunga? Das rufen Schildkröten mit Pizza. Falscher Film, Kollege.');
            },
          },
          {
            text: 'Chakabunga!',
            if: (s) => !!s.getFlag('password'),
            end: true,
            script: async (ctx) => {
              await ctx.say('tuersteher', 'Chakabunga. Korrekt.');
              await ctx.say('tuersteher', 'Eine Frage noch: Hast du Energie? Die Nacht ist lang. Wer hier schlappmacht, liegt um drei im Moos.');
              await ctx.playerSay('Ich hatte eine Magic Woman. Ali meinte, die Energie brauch ich später noch.');
              await ctx.say('tuersteher', 'Ali weiß Bescheid. Passt. Folge dem Bass.');
              ctx.setFlag('goaEntered');
              ctx.sfx('open');
            },
          },
          {
            text: 'Chakalaka!',
            end: true,
            script: async (ctx) => {
              await ctx.say('tuersteher', 'Chakalaka ist eine Soße. Scharf, aber falsch.');
            },
          },
          {
            text: 'Tschakabumm!',
            end: true,
            script: async (ctx) => {
              await ctx.say('tuersteher', 'Knapp daneben ist auch vorbei, Kollege.');
            },
          },
          {
            text: 'Äh … Moment.',
            next: 'root',
            script: async (ctx) => {
              await ctx.say('tuersteher', 'Lass dir Zeit. Ich steh hier die ganze Nacht.');
            },
          },
        ],
      },
    },
  },

  // Otto R. on the Hölderlinturm's intercom: he wants the password.
  turmtuer: {
    id: 'turmtuer',
    start: 'root',
    nodes: {
      root: {
        choices: [
          {
            text: 'Wer ist da überhaupt?',
            script: async (ctx) => {
              await ctx.say('ottoTuer', 'Otto R. Chaosforscher. Ich hüte den Turm. Und den Attraktor.');
              await ctx.say('ottoTuer', 'Ich steck in einer anderen Zeitebene fest. In 1987, um genau zu sein.');
              await ctx.playerSay('Und wieso kann ich dann mit dir reden?');
              await ctx.say('ottoTuer', 'Die Sprechanlage. Hab ich 1987 eingebaut, und sie ist mit mir hängen geblieben. Sie ist das Einzige, was noch in beide Zeiten reicht.');
              await ctx.say('ottoTuer', 'Reden geht, der Türsummer geht. Rauskommen geht nicht. Für mich ist eure Tür nur gemalt.');
              await ctx.playerSay('Wie komm ich rein?');
              await ctx.say('ottoTuer', 'Mit der Parole. Und die verrat ich nicht.');
              await ctx.say('ottoTuer', 'Ich lass nur rein, wer die Sprache von 1987 spricht. Sicherheitsprotokoll. Sonst latscht mir jeder durch die Zeitebenen.');
              if (ctx.easyMode) await ctx.say('ottoTuer', 'Steht aber eh an jeder zweiten Wand in Tübingen.');
            },
          },
          {
            text: 'Chakabunga?',
            if: (s) => !!s.getFlag('password'),
            script: async (ctx) => {
              await ctx.say('ottoTuer', 'Nie gehört. Klingt nach einem Passwort aus einer anderen Zeit. Hier gilt meine Parole.');
            },
          },
          {
            text: 'Hölderlin?',
            once: true,
            script: async (ctx) => {
              await ctx.say('ottoTuer', 'Wohnt hier nicht mehr. Schon länger nicht. Seit 1843, um genau zu sein.');
            },
          },
          {
            text: 'Put put?',
            if: (s) => !!s.getFlag('putHeard') || !!s.getFlag('putSeen'),
            script: async (ctx) => {
              await ctx.say('ottoTuer', 'Put put ... Hört sich gut an.');
              await ctx.say('ottoTuer', 'Aber der Klang der Stimme passt irgendwie nicht.');
              await ctx.playerSay('Was stimmt nicht mit meiner Stimme?');
              if (ctx.easyMode) await ctx.say('ottoTuer', 'Zu menschlich. Zu wenig Gurr. Die Parole muss klingen wie das Original.');
              else await ctx.say('ottoTuer', 'Zu hochauflösend. Meine Anlage ist von 1987, die mag es körnig. Fast schon ... gurrend.');
              ctx.setFlag('putTried');
            },
          },
          {
            text: 'Put put. Gurr.',
            if: (s) => !!s.getFlag('putTried'),
            once: true,
            script: async (ctx) => {
              await ctx.say('ottoTuer', 'Nett versucht. Aber das Gurr war geschauspielert. Ich hör das.');
            },
          },
          {
            text: 'Komm doch einfach runter und mach auf.',
            once: true,
            script: async (ctx) => {
              await ctx.say('ottoTuer', 'Würd ich ja. Aber ich hänge in 1987 fest, und da ist die Tür bloß eine Textur.');
              await ctx.say('ottoTuer', 'Nur die Anlage hier reicht bis zu dir durch. Und der Summer. Also: Parole!');
            },
          },
          {
            text: 'Schon gut, ich komm wieder.',
            end: true,
            script: async (ctx) => {
              await ctx.say('ottoTuer', 'Mit der richtigen Parole. In der richtigen Stimme.');
            },
          },
        ],
      },
    },
  },

  // Flaschenfloh, the bottle collector in front of the Epplehaus.
  floh: {
    id: 'floh',
    start: 'root',
    nodes: {
      root: {
        choices: [
          {
            text: 'Wer bist du denn?',
            once: true,
            script: async (ctx) => {
              await ctx.say('floh', 'Flaschenfloh. Ich hüpf von Flasche zu Flasche.');
              await ctx.say('floh', 'Acht Cent Bier, fünfzehn Mehrweg, fünfundzwanzig Einweg. Ich kenn jeden Kurs.');
              await ctx.playerSay('Wie an der Börse.');
              await ctx.say('floh', 'Nur ehrlicher.');
            },
          },
          {
            text: 'Läuft das Geschäft?',
            script: async (ctx) => {
              await ctx.say('floh', 'Vorm Epplehaus? Goldgrube. Nach jedem Konzert dreißig Euro.');
              await ctx.say('floh', 'Nur die Tauben machen mir Konkurrenz. Die picken die Etiketten ab.');
              await ctx.say('floh', 'Ohne Etikett kein Pfand. Die wissen das. Die machen das mit Absicht.');
            },
          },
          {
            text: 'Du und die Tauben, ihr seid Freunde?',
            script: async (ctx) => {
              await ctx.say('floh', 'Freunde? Kollegen. Ich füttere sie, sie lassen meine Flaschen in Ruhe. Meistens.');
              if (ctx.flag('putTaube')) {
                await ctx.say('floh', 'Heute sind sie satt. Dank dir und der Mütze.');
                return;
              }
              await ctx.say('floh', 'Aber heute hab ich nix für sie.');
              if (ctx.easyMode) {
                await ctx.say('floh', 'Brezelkrümel wären schön. Ali hat immer welche auf dem Tresen.');
                await ctx.say('floh', 'Nur: Krümel trägt man nicht in der Hand. Da brauchst du was zum Reinfüllen.');
              }
            },
          },
          {
            // After the crumbs trickled through the player's fingers: why
            // his bobble hat won't do — and what would.
            text: 'Leihst du mir deine Mütze?',
            once: true,
            if: (s) => !!s.getFlag('kruemelVersucht') && !s.getFlag('brezelTaken') && !s.hasItem('muetze'),
            script: async (ctx) => {
              await ctx.say('floh', 'Meine Bommelmütze? Wofür?');
              await ctx.playerSay('Für Alis Brezelkrümel. Mit der Hand krieg ich die nicht mit.');
              await ctx.say('floh', 'Die Bommelmütze ist mein Tresor, Junge. Da drin sind vierzehn Pfandbons.');
              await ctx.say('floh', 'Krümel dazwischen, und kein Automat der Welt nimmt die mehr.');
              await ctx.say('floh', 'Nimm doch ’ne Burschenmütze. Die sind steif, halten dicht und taugen eh zu nix anderem als zum Dreck-Aufsammeln.');
              if (ctx.easyMode) await ctx.say('floh', 'Die Burschis verlieren dauernd welche im Neckar.');
            },
          },
          {
            text: 'Wie geht’s dir so?',
            if: (s) => !s.getFlag('flohSatt'),
            script: async (ctx) => {
              await ctx.say('floh', 'Hungrig. Pfand macht nicht satt. Man kann es nur gegen Essen tauschen. Wenn genug zusammenkommt.');
              if (ctx.easyMode) await ctx.say('floh', 'Ein Döner vom Neckar-Kebap, das wär’s. Aber der kostet fast hundert Bierflaschen. Und heute ist Plenum, kein Konzert.');
            },
          },
          {
            text: 'Kennst du die Goa im Wald?',
            if: (s) => !s.getFlag('flohFollows') && !s.getFlag('wormholeUsed'),
            script: async (ctx) => {
              await ctx.say('floh', 'Die Goa! Nach so einer Nacht liegt da Pfand für drei Monatsmieten.');
              await ctx.say('floh', 'Aber wo die steigt, sagt mir keiner. Die wollen ihre Flaschen angeblich selber wegbringen.');
              if (ctx.flag('password')) {
                await ctx.playerSay('Ich weiß, wo sie ist. Aber ich darf’s nicht sagen. Passwort und so.');
                await ctx.say('floh', 'Musst du auch nicht. Ich lauf dir einfach nach. Ganz unauffällig.');
                await ctx.say('floh', 'Klirr.');
                ctx.setFlag('flohFollows');
              } else {
                await ctx.playerSay('Mir sagt’s auch keiner. Noch nicht.');
                await ctx.say('floh', 'Frag Ali im Picasso. Der weiß alles.');
                if (ctx.easyMode) await ctx.say('floh', 'Der sagt nur nichts, solange der Partykiller zuhört.');
              }
            },
          },
          {
            // Thrown out of the Goa without the password, and back in town.
            text: 'Der Goazwerg will ein Passwort von mir.',
            if: (s) => !!s.getFlag('wormholeUsed') && !s.getFlag('password'),
            script: async (ctx) => {
              await ctx.say('floh', 'Der mit der Saunamütze? An dem kommt keiner vorbei. Nicht mal ich, und ich komm überall hin.');
              await ctx.say('floh', 'Frag Ali im Picasso. Der weiß alles.');
              if (ctx.easyMode) await ctx.say('floh', 'Der sagt nur nichts, solange der Partykiller zuhört.');
            },
          },
          {
            text: 'Und du läufst mir wirklich nach?',
            if: (s) => !!s.getFlag('flohFollows') && !s.getFlag('wormholeUsed'),
            script: async (ctx) => {
              await ctx.say('floh', 'Mit zwanzig Metern Abstand. Du wirst mich gar nicht bemerken.');
              await ctx.say('floh', 'Klirr, klirr.');
            },
          },
          {
            text: 'Was ist mit den Burschen auf dem Stocherkahn?',
            if: (s) => !!s.getFlag('once:neckarIntro') && !s.getFlag('puntSunk'),
            once: true,
            script: async (ctx) => {
              await ctx.say('floh', 'Die? Ein ganzer Kasten an Bord, und abgeben tun sie nichts. Kulturlos.');
              if (ctx.easyMode) {
                await ctx.say('floh', 'Und der Kahn ist so morsch, den halten nur noch die Holzwürmer zusammen. Händchen haltend.');
                await ctx.playerSay('Holzwürmer, sagst du.');
              }
            },
          },
          {
            text: 'Mach’s gut, Flaschenfloh.',
            end: true,
            script: async (ctx) => {
              await ctx.say('floh', 'Und denk dran: Pfand gehört daneben!');
            },
          },
        ],
      },
    },
  },
  // Otto R., chaos researcher, stuck in the pixel layer of the Hölderlinturm.
  otto: {
    id: 'otto',
    start: 'root',
    nodes: {
      root: {
        choices: [
          {
            text: 'Wer bist du?',
            once: true,
            script: async (ctx) => {
              await ctx.say('otto', 'Otto R., Chaosforscher. Der Attraktor da ist von mir. Rössler-System, drei Gleichungen, unendlich viel Ärger.');
              await ctx.say('otto', 'Hölderlin hatte nichts dagegen. Der wohnt ja nicht mehr hier.');
              await ctx.playerSay('Und warum bist du so ... pixelig?');
              await ctx.say('otto', 'Das bin nicht ich, das ist die Epoche. 1987: sechzehn Farben, 320 mal 200 Bildpunkte.');
              await ctx.say('otto', 'Du dagegen bist unverschämt hochauflösend. Das ist in dieser Ebene fast schon unhöflich.');
            },
          },
          {
            text: 'Warum gehst du nicht einfach raus?',
            script: async (ctx) => {
              ctx.setFlag('ottoExplained');
              await ctx.say('otto', 'Weil ich auf einem seltsamen Attraktor sitze! Egal, wie oft ich drehe: Mein Orbit kommt immer wieder in 1987 vorbei.');
              await ctx.say('otto', 'Und die Tür ist in meiner Ebene nur gemalt. Begehbare Türen waren damals Speicherluxus.');
              await ctx.say('otto', 'Ich bräuchte ein Loch. Ein richtiges. In der Wand, da wo ich PUT PUT hingeschrieben hab.');
            },
          },
          {
            text: 'Was heißt PUT PUT?',
            once: true,
            script: async (ctx) => {
              // The slogan is real: sprayed on the university's walls in Tübingen.
              // The game only hints at that quarrel and deliberately doesn't
              // spell the letters out. (That PUT reads like a parser command
              // is the player's own idea, in front of the 1987 wall.)
              await ctx.say('otto', 'Ursprünglich? Ein alter Streit mit der Universität. Ich hab ihn an ihre Wände gesprüht. Die fanden das weniger gelungen als ich.');
              await ctx.say('otto', 'Heute ist es mein Merkzettel. Irgendwas muss an diese Wand. Ich wusste nur jahrelang nicht, was.');
              await ctx.say('otto', 'Inzwischen weiß ich’s: ein Loch. Hab bloß keins zur Hand.');
            },
          },
          {
            text: 'Wo krieg ich ein Loch her?',
            if: (s) => !!s.getFlag('ottoExplained') && !s.getFlag('holeTaken'),
            script: async (ctx) => {
              if (!ctx.easyMode) {
                await ctx.say('otto', 'Irgendwo hier im Haus liegt eins. Ein kleines schwarzes Loch. Hab ich beim CERN mitgehen lassen, als es noch ganz klein war.');
                await ctx.say('otto', 'Die haben’s nie vermisst. Passte in die Brotdose. Inzwischen ist es ein bisschen gewachsen.');
                await ctx.say('otto', 'Wo genau? Hab ich vergessen. Genies haben Wichtigeres im Kopf.');
                return;
              }
              await ctx.say('otto', 'Oben in der Turmstube, unterm Teppich, liegt eins. Ein kleines schwarzes Loch. Hab ich beim CERN mitgehen lassen, als es noch ganz klein war.');
              await ctx.say('otto', 'Die haben’s nie vermisst. Passte in die Brotdose. Inzwischen ist es ein bisschen gewachsen.');
              await ctx.say('otto', 'Hier in 1987 kriegst du es nicht hoch. Das verbieten die Naturgesetze in diesem Universum.');
              await ctx.say('otto', 'Aber in der Zeichentrick-Ebene, der schwarz-weißen ... da gelten Trickfilm-Gesetze. Da sind Löcher tragbar.');
            },
          },
          {
            text: 'Ich hab das Loch!',
            if: (s) => !!s.getFlag('holeTaken') && !s.getFlag('wallHole'),
            script: async (ctx) => {
              await ctx.say('otto', 'Wunderbar! Dann PUT es an die Wand. PUT PUT! Da, wo der Pfeil hinzeigt!');
            },
          },
          {
            text: 'Kennst du die Goa im Wald?',
            once: true,
            script: async (ctx) => {
              await ctx.say('otto', 'Goa? Kenn ich nur als Wummern in der Sprechanlage. Aber was ich da höre, ist ein sehr ordentlich getaktetes Chaos.');
              await ctx.say('otto', 'Ich hab mitgezählt: hundertvierzig Schläge pro Minute, und kein Takt klingt zweimal gleich. Ein Attraktor mit Bass.');
            },
          },
          {
            text: 'Bis später, Otto.',
            end: true,
            script: async (ctx) => {
              await ctx.say('otto', 'Ich lauf nicht weg. Kann ich ja nicht.');
            },
          },
        ],
      },
    },
  },
};
