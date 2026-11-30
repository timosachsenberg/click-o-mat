import { Layer, type Facing, type HotspotDef, type Rect, type RoomDef, type Vec2 } from '../../engine/types';
import { makeWormhole } from '../items';
import type { ScriptContext } from '../../engine/ScriptContext';
import { musicFile } from '../music';
import type { GameState } from '../../engine/GameState';
import { FLOORS, MOUSE, MOUSE_HOLE, OTTO_ACTOR, TM, VOICE_ACTOR, blackHoleArt, film, filmOverlay, mouseArt, mouseHoleArt, rugArt, spiralGlow, turmBg, wallHoleArt, type Era } from '../art/turm';

// ---- layout ----------------------------------------------------------------------
// The Hölderlinturm as a doll's house, seen from the Neckar with its front
// wall cut away, all on one screen: upstairs the Turmstube (the door from
// the promenade opens onto it), downstairs the vaulted cellar at the
// river's level, joined by a flight of stairs – a side view, so no
// perspective scaling. In the Turmstube stands Otto R.'s Rössler
// attractor: turn it, and the whole picture jumps between three time
// layers (flag `turmEra`):
//
//   0  the house style, like everywhere else
//   1  a 1987 pixel adventure (sixteen colours) – where Otto R. is stuck
//   2  a 1930s cartoon reel, black and white – where holes are portable
//
// The riddle: Otto R. sits in the cellar on his own strange attractor in
// 1987 and needs a way out. Under the rug upstairs there's a black hole; only
// in the cartoon layer can it be picked up (cartoon physics). Put it on the
// cellar wall where his graffiti says PUT PUT – in 1987, where Otto is – and
// he walks out through it, leaving his pocket attractor behind.
//
// The first time the picture turns to the cartoon layer, a cartoon mouse
// rolls up its mouse hole and sticks it on the wall elsewhere: the riddle's
// rule, shown before it is needed. In that layer the furniture with pie eyes
// talks back (the sofa, the barrels as a singing trio, the attractor's
// pedestal) and drops hints of its own.
//
// State: `turmEra` (0|1|2), `rugMoved`, `holeTaken`, `ottoMet`, `wallHole`,
// `ottoFree`, `wallHoleTaken`, `mausUmzug` (+ the items `loch`, `taschenattraktor`, `wurmloch`). Everything visual
// is re-derived from those on repaint.

const P = (x: number, y: number): Vec2 => ({ x, y });
const R = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

export const era = (state: GameState): Era => (state.getFlag<number>('turmEra') ?? 0) as Era;
/** The third layer is an old film: its overlays go through the film filter too. */
const filmed = (e: Era, markup: string) => (e === 2 ? film(markup) : markup);

const ERA_TRACK = ['turm-toon', 'turm-pixel', 'turm-modern'] as const;
const ERA_NAME = [
  'Ebene: handgemalt, 256 Farben',
  'Ebene: 1987, 16 Farben',
  'Ebene: Zeichentrick, schwarz-weiß',
];

/** One line per time layer. */
const byEra = (ctx: ScriptContext, lines: [string, string, string]) => ctx.playerSay(lines[era(ctx.state)]);

const ellipsePts = (cx: number, cy: number, rx: number, ry: number, n = 14): Vec2[] =>
  Array.from({ length: n }, (_, i) => P(cx + Math.cos((i / n) * Math.PI * 2) * rx, cy + Math.sin((i / n) * Math.PI * 2) * ry));

const [STUBE, KELLER] = FLOORS;
/** Where to stand on a floor: just in front of its back edge. */
const on = (f: (typeof FLOORS)[number], x: number) => P(x, f.back + 10);
const ATTRACTOR_SPOT = on(STUBE, TM.pedestal.x);
const RUG_SPOT = on(STUBE, TM.rug.cx - TM.rug.rx - 12);
const WALL_SPOT = on(KELLER, 600);
const OTTO_HOME = on(KELLER, 760);

/** Hölderlin's portrait above the desk, in each time layer's look – and, in
 *  the present, the museum's rope and plaque in front of the desk. */
const PORTRAIT = { x: 286, y: 138, w: 34, h: 44 };
function portraitArt(e: Era): string {
  const { x, y, w, h } = PORTRAIT;
  if (e === 1) {
    const b = (bx: number, by: number, bw: number, bh: number, c: string) => `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="${c}"/>`;
    return b(x, y, 35, 45, '#aa5500') + b(x + 5, y + 5, 25, 35, '#0000aa') + b(x + 10, y + 10, 15, 15, '#ffff55') + b(x + 10, y + 25, 15, 15, '#aaaaaa') + b(x + 15, y + 15, 5, 5, '#000000');
  }
  const museum = e === 0;
  const frame = museum ? '#c8a040' : '#ffffff';
  const s =
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${frame}" stroke="#1e1424" stroke-width="${museum ? 2.2 : 3.4}"/>` +
    `<rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - (museum ? 14 : 8)}" fill="#4a3a5a"/>` +
    `<circle cx="${x + w / 2}" cy="${y + 17}" r="7" fill="#e8c8a8" stroke="#1e1424" stroke-width="1.2"/>` +
    `<path d="M${x + 9} ${y + 16}q8 -16 16 0" fill="#f4efe4" stroke="#1e1424" stroke-width="1"/>` +
    `<path d="M${x + 8} ${y + h - (museum ? 10 : 4)}q9 -12 18 0z" fill="#2a2a4a"/>`;
  if (!museum) return s;
  // Today: a museum. A rope on brass posts, a plaque, an audio guide's number.
  const fy = FLOORS[0].back + 2;
  const post = (px: number) => `<path d="M${px} ${fy}v-24" stroke="#1e1424" stroke-width="6" stroke-linecap="round"/><path d="M${px} ${fy}v-24" stroke="#e8c040" stroke-width="3" stroke-linecap="round"/><circle cx="${px}" cy="${fy - 26}" r="3.4" fill="#e8c040" stroke="#1e1424" stroke-width="1.2"/>`;
  return (
    s +
    `<text x="${x + w / 2}" y="${y + h - 3}" font-family="Arial, sans-serif" font-size="4.2" font-weight="700" text-anchor="middle" fill="#1e1424">F. H. 1770–1843</text>` +
    `<path d="M186 ${fy - 22}Q244 ${fy - 8} 302 ${fy - 22}" fill="none" stroke="#1e1424" stroke-width="5"/><path d="M186 ${fy - 22}Q244 ${fy - 8} 302 ${fy - 22}" fill="none" stroke="#c4243a" stroke-width="3"/>` +
    post(186) +
    post(302) +
    `<rect x="306" y="${fy - 20}" width="20" height="14" fill="#ffffff" stroke="#1e1424" stroke-width="1.4"/><text x="316" y="${fy - 10}" font-family="Arial, sans-serif" font-size="8" font-weight="900" text-anchor="middle" fill="#1e1424">17</text>`
  );
}

/** Just in front of the hole in the cellar wall. */
const HOLE_DOOR = P(TM.arch.x + TM.arch.w / 2, KELLER.back + 3);
/** The cartoon mouse's hole in the Turmstube's skirting (bottom centres): by
 *  the door at first, between the chair and the attractor once the mouse has
 *  moved it. */
const MOUSE_OLD = P(174, STUBE.back + 1);
const MOUSE_NEW = P(341, STUBE.back + 1);
/** The mouse scurries along the front of the floor. While it rolls a hole
 *  up or unrolls one it stands this far beside it: right of the old hole,
 *  left of the new one. */
const MOUSE_RUN_Y = STUBE.back + 15;
const MOUSE_BESIDE = 38;
/** The floor a point on the back wall belongs to. */
const floorAt = (y: number) => (y < STUBE.back ? STUBE : KELLER);

/** Both floor bands and the stairs between them, as one outline. */
const [DN_T, DN_B] = [TM.stairDown.top, TM.stairDown.bottom];
const WALK: Vec2[] = [
  P(160, STUBE.back), P(840, STUBE.back), P(840, STUBE.front),
  P(DN_T[1], STUBE.front), P(DN_B[1], KELLER.back), P(840, KELLER.back), P(840, KELLER.front),
  P(170, KELLER.front), P(170, KELLER.back), P(DN_B[0], KELLER.back), P(DN_T[0], STUBE.front),
  P(160, STUBE.front),
];

// ---- scripts ---------------------------------------------------------------------

/** The first look at the cartoon layer: a cartoon mouse rolls up its hole by
 *  the door, carries it across and sticks it on the wall by the attractor —
 *  the riddle's rule (holes are portable here), shown before it is needed.
 *  If the scene is already being fast-forwarded (Esc on the lines before),
 *  the mouse waits for the next switch to the layer: nobody would see it. */
async function mouseMoves(ctx: ScriptContext): Promise<void> {
  if (ctx.skipping) return;
  type Obj = ReturnType<ScriptContext['layerObj']>;
  const footAt = (o: Obj, x: number, y: number, ox = 0.5) => o.setOrigin(ox, 1).setPosition(x, y);
  const maus = ctx.layerObj('maus');
  const trage = ctx.layerObj('mausTraegt');
  const alt = ctx.layerObj('mauslochAlt');
  const neu = ctx.layerObj('mausloch');
  const half = MOUSE_HOLE.w / 2;
  // Out of its hole by the door, a step aside, and a squeak, so the player
  // (and whoever plays) looks over.
  footAt(maus, MOUSE_OLD.x, MOUSE_OLD.y).setAlpha(0).setVisible(true);
  await ctx.tween(maus, { alpha: 1 }, 300);
  await ctx.tween(maus, { x: MOUSE_OLD.x + MOUSE_BESIDE }, 300);
  ctx.place('mausStimme', MOUSE_OLD.x + MOUSE_BESIDE, MOUSE_OLD.y - MOUSE.h);
  await ctx.say('mausStimme', 'Piep!');
  ctx.face('player', 'left');
  await ctx.playerSay('Huch! Da drüben an der Tür ... eine Maus?');
  await ctx.wait(300);
  // It rolls the hole up off the wall, towards itself, and shoulders it.
  ctx.sfx('pickup');
  footAt(alt, MOUSE_OLD.x + half, MOUSE_OLD.y, 1);
  await ctx.tween(alt, { scaleX: 0 }, 450);
  alt.setVisible(false).setScale(1);
  maus.setVisible(false);
  footAt(trage, MOUSE_OLD.x + MOUSE_BESIDE, MOUSE_OLD.y).setVisible(true);
  await ctx.wait(450);
  // Across the floor, and back to the wall beside the new spot.
  ctx.sfx('step');
  const left = MOUSE_NEW.x - MOUSE_BESIDE;
  await ctx.tween(trage, { y: MOUSE_RUN_Y }, 200);
  await ctx.tween(trage, { x: left }, (left - trage.x) * 9);
  await ctx.tween(trage, { y: MOUSE_NEW.y }, 200);
  // It unrolls the hole onto the wall and pops in.
  ctx.sfx('open');
  footAt(neu, MOUSE_NEW.x - half, MOUSE_NEW.y, 0).setScale(0, 1).setVisible(true);
  await ctx.tween(neu, { scaleX: 1 }, 450);
  trage.setVisible(false);
  footAt(maus, left, MOUSE_NEW.y).setVisible(true);
  ctx.place('mausStimme', left, MOUSE_NEW.y - MOUSE.h);
  await ctx.say('mausStimme', 'Piep!');
  await ctx.tween(maus, { x: MOUSE_NEW.x, alpha: 0, scaleX: 0.4, scaleY: 0.4 }, 300);
  maus.setVisible(false).setScale(1).setAlpha(1);
  ctx.setFlag('mausUmzug');
  await ctx.repaint();
  await ctx.playerSay('Hat die Maus gerade ihr Mauseloch eingerollt und mitgenommen?');
  await ctx.playerSay('Scheint, als hätte der Rössler-Attraktor den Weg in eine Welt geöffnet, in der die physikalischen Gesetze nicht gelten.');
  if (ctx.easyMode) await ctx.playerSay('Ob das mit anderen Löchern auch geht?');
}

/** Turn the attractor: the room jumps to the next time layer. */
async function shiftEra(ctx: ScriptContext, dir: 1 | -1): Promise<void> {
  const next = (((era(ctx.state) + dir) % 3) + 3) % 3;
  ctx.sfx('zap');
  ctx.flash(next === 1 ? 0x55ffff : next === 2 ? 0xff55ff : 0xfff0a0, 420);
  ctx.shake(320, 0.006);
  ctx.setFlag('turmEra', next);
  await ctx.repaint();
  ctx.playMusic(ERA_TRACK[next]);
  ctx.toast(ERA_NAME[next]);
  if (next === 1) {
    await ctx.once('turmPixelSeen', async () => {
      await ctx.playerSay('Whoa. Alles pixelig. Sechzehn Farben, und die Hälfte davon ist Braun.');
      await ctx.playerSay('Nur ich nicht. Ich bin wohl zu hochauflösend für 1987.');
    });
    if (!ctx.flag('ottoFree') && !ctx.flag('ottoMet')) {
      ctx.setFlag('ottoMet');
      ctx.face('otto', 'left');
      await ctx.say('otto', 'Besuch! Endlich! Du bist der mit dem Sänger, oder? Die Taube hatte Timbre.');
      await ctx.say('otto', 'Und du bist so ... hochauflösend!');
      await ctx.say('otto', 'Otto R., sehr erfreut. Ich würde dir die Hand geben, aber die besteht aus vier Pixeln.');
    }
  } else if (next === 2) {
    await ctx.once('turmModernSeen', async () => {
      await ctx.playerSay('Schwarz-weiß! Alles wackelt, alles flimmert, und das Sofa hat ... Augen?');
      await ctx.playerSay('Ich bin in einem alten Zeichentrickfilm gelandet.');
      await ctx.playerSay('Ich hab Angst, dass gleich ein Amboss runterfällt. Nur ich bin noch in Farbe. Typisch.');
    });
    if (!ctx.flag('mausUmzug')) await mouseMoves(ctx);
  } else {
    await ctx.once('turmToonBack', async () => {
      await ctx.playerSay('Und wieder handgemalt. Ah, das fühlt sich nach Zuhause an.');
    });
  }
}

/** Roll the rug back: underneath, the black hole. */
async function moveRug(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('rugMoved')) {
    await ctx.playerSay('Ich lass ihn lieber zusammengerollt. Wer weiß, was sonst noch reinfällt.');
    return;
  }
  ctx.sfx('step');
  ctx.setFlag('rugMoved');
  await ctx.repaint();
  await ctx.playerSay('Ein schwarzes Loch! Unterm Teppich!');
  await byEra(ctx, [
    'Das erklärt, warum hier nie Staub liegt. Der wird einfach eingesaugt.',
    'Ein schwarzes Pixel-Oval. Unendlich tief, aber nur ein Bit.',
    'Und es sieht aus, als könnte man es einfach so aufheben. Wie im Zeichentrick.',
  ]);
}

async function takeHole(ctx: ScriptContext): Promise<void> {
  const e = era(ctx.state);
  if (e === 0) {
    await ctx.playerSay('Ein schwarzes Loch kann man nicht nehmen. Es nimmt dich.');
    await ctx.playerSay('Es zieht schon an meinen Schnürsenkeln.');
    if (ctx.easyMode) await ctx.playerSay('In einem Zeichentrick wär das was anderes. Da rollt man Löcher einfach ein.');
    else await ctx.playerSay(ctx.flag('mausUmzug') ? 'Die Naturgesetze in diesem Universum verbieten das. Bei der Maus sah das vorhin anders aus.' : 'Die Naturgesetze in diesem Universum verbieten das.');
    return;
  }
  if (e === 1) {
    await ctx.playerSay('> NIMM LOCH');
    await ctx.playerSay('„Das kannst du nicht nehmen.“ Typisch 1987.');
    await ctx.playerSay(ctx.easyMode ? 'Im Zeichentrick sähe das bestimmt anders aus.' : 'Die Naturgesetze in diesem Universum verbieten das. Und hier sind die Naturgesetze ein Parser von 1987.');
    return;
  }
  ctx.sfx('pickup');
  ctx.setFlag('holeTaken');
  ctx.addItem('loch');
  await ctx.repaint();
  await ctx.playerSay('Ich heb die Kante an ... und rolle es auf. Ein tragbares Loch.');
  await ctx.playerSay('Zeichentrick-Physik. Ich frag nicht. Ich steck’s ein.');
}

/** Put the portable hole on the wall, where PUT PUT says. */
async function putHole(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('wallHole')) {
    await ctx.playerSay('Noch mal an die Wand? Otto ist längst durch. Das Loch hat hier ausgedient.');
    return;
  }
  const e = era(ctx.state);
  if (e !== 1) {
    if (ctx.flag('ottoMet')) {
      await ctx.playerSay('Moment. Otto steckt in der Pixel-Ebene fest. In dieser Ebene hilft ihm ein Loch in der Wand gar nichts.');
    } else {
      await ctx.playerSay('PUT PUT, und ein Pfeil auf die Wand ... Aber einfach so ein Loch in Hölderlins Wand?');
      await ctx.playerSay('Da bräuchte ich schon einen guten Grund. Oder jemanden, der raus will.');
    }
    return;
  }
  ctx.removeItem('loch');
  ctx.sfx('open');
  ctx.setFlag('wallHole');
  await ctx.repaint();
  await ctx.playerSay('PUT. PUT.');
  await ctx.say('otto', 'PUT PUT! Der Parser hat verstanden!');
  await ctx.say('otto', 'Ein Loch in der Wand, in 1987! Weißt du, wie viel Speicher das kostet?');
  await ctx.walkTo('otto', HOLE_DOOR.x - 30, HOLE_DOOR.y + 4);
  ctx.face('otto', 'left');
  await ctx.say('otto', 'Danke, Hochauflösender. Hier, nimm meinen Taschen-Attraktor.');
  ctx.addItem('taschenattraktor');
  await ctx.say('otto', 'Der zeigt dir, wo das Chaos am schönsten ist. Immer dem Wummern nach.');
  await ctx.say('otto', 'Aber denk dran: Ein Attraktor braucht was, um das er kreisen kann. Was Schweres. Was Schwarzes.');
  await ctx.playerSay('Und wohin gehst du?');
  await ctx.say('otto', 'Ich nehme die Abkürzung durch die Wand. Irgendwo da draußen gibt’s eine Ebene mit mehr als sechzehn Farben.');
  await ctx.walkTo('otto', HOLE_DOOR.x, HOLE_DOOR.y);
  ctx.face('otto', 'up');
  await ctx.wait(400);
  ctx.sfx('zap');
  ctx.setFlag('ottoFree');
  await ctx.repaint();
  await ctx.playerSay('Weg ist er. Durch ein Loch, das ich oben unter einem Teppich gefunden hab.');
  await ctx.playerSay('Ich schreib das nicht in meinen Lebenslauf.');
}

/** After Otto has gone: in the cartoon layer the hole comes off the wall
 *  again, as portable as it was on the floor. */
async function takeWallHole(ctx: ScriptContext): Promise<void> {
  const e = era(ctx.state);
  if (e === 0) {
    await ctx.playerSay('Ein Loch in Hölderlins Wand nimmt man nicht einfach mit. Hier ist es ein ganz normales Loch.');
    return;
  }
  if (e === 1) {
    await ctx.playerSay('> NIMM LOCH');
    await ctx.playerSay('„Das Loch ist fest in der Wand.“ 1987 verzeiht nichts.');
    return;
  }
  ctx.sfx('pickup');
  ctx.setFlag('wallHoleTaken');
  ctx.addItem('loch');
  await ctx.repaint();
  await ctx.playerSay('Ich zupf an der Kante ... und es löst sich von der Wand wie ein Aufkleber.');
  await ctx.playerSay('Otto ist ja schon durch. Das Loch hat jetzt Feierabend.');
}

/** In the cartoon layer the sofa has eyes, a mouth and opinions. */
async function talkSofa(ctx: ScriptContext): Promise<void> {
  const e = era(ctx.state);
  if (e === 0) {
    await ctx.playerSay('Hallo, Sofa? Nichts. Ohne Augen ist es kein guter Gesprächspartner.');
    return;
  }
  if (e === 1) {
    await ctx.playerSay('> REDE MIT SOFA');
    await ctx.playerSay('„Sofas reden nicht.“ 1987 halt.');
    return;
  }
  await ctx.once('sofaTalked', async () => {
    await ctx.say('sofa', 'Was glotzt du so? Noch nie ein Sofa mit Augen gesehen?');
    await ctx.playerSay('Ehrlich gesagt: nein.');
    await ctx.say('sofa', 'Im Trickfilm kriegt alles Augen, was lang genug rumsteht.');
  });
  if (!ctx.flag('rugMoved')) {
    await ctx.say('sofa', 'Und guck bloß nicht unter meinen Teppich! Da liegt nix! Gar nix!');
    if (ctx.easyMode) await ctx.say('sofa', 'Schon gar nix Schwarzes, Rundes, Tiefes!');
    return;
  }
  if (!ctx.flag('holeTaken')) {
    await ctx.say('sofa', 'Jetzt liegt das Ding offen rum und zieht mir die Fransen lang.');
    await ctx.say('sofa', ctx.flag('mausUmzug') ? 'Bei uns im Trickfilm bleibt nix lange da, wo es hingemalt wurde. Frag die Maus.' : 'Bei uns im Trickfilm bleibt nix lange da, wo es hingemalt wurde.');
    if (ctx.easyMode) await ctx.say('sofa', 'Roll’s ein und nimm’s mit, Kleiner! Wie einen Teppich, nur tiefer.');
    return;
  }
  await ctx.say('sofa', 'Das Loch ist weg! Zum ersten Mal seit Jahrzehnten sitz ich wieder gerade.');
}

/** In the cartoon layer the three barrels are a singing trio. */
async function talkBarrels(ctx: ScriptContext): Promise<void> {
  const e = era(ctx.state);
  if (e === 0) {
    await ctx.playerSay('Ich klopf an und frag, ob jemand zu Hause ist. Hohl. Keine Antwort.');
    return;
  }
  if (e === 1) {
    await ctx.playerSay('> REDE MIT FÄSSERN');
    await ctx.playerSay('„Fässer reden nicht.“ In 1987 haben sie ja nicht mal Gesichter.');
    return;
  }
  await ctx.once('faesserTalked', async () => {
    await ctx.say('faesser', 'Wir sind die drei vom Fass!');
    await ctx.say('faesser', 'Und wir sind lee-eer! Lee-eer! Lee-eer!');
    await ctx.playerSay('Ihr singt?');
    await ctx.say('faesser', 'Im Trickfilm singt alles, was ein Gesicht hat. Hör zu!');
  });
  if (ctx.flag('wallHole') && !ctx.flag('wallHoleTaken')) {
    await ctx.say('faesser', 'Das Loch dort an der Mauer, das wellt sich schon am Rand,');
    await ctx.say('faesser', 'im Trickfilm hält kein Kleber lang, kein Nagel und kein Band!');
    if (ctx.easyMode) await ctx.say('faesser', 'Zupf dran, Kleiner! Zupf dran!');
    return;
  }
  if (ctx.flag('holeTaken') && !ctx.flag('wallHole')) {
    await ctx.say('faesser', 'Ein Loch in der Tasche, ein Loch in der Tasche, das hält es da nicht aus:');
    await ctx.say('faesser', 'Ein Loch gehört an eine Wand, sonst kommt da keiner raus!');
    return;
  }
  await ctx.say('faesser', 'Im Trickfilm, im Trickfilm, da ist die Welt verdreht:');
  await ctx.say('faesser', ctx.flag('mausUmzug') ? 'Die Maus nimmt ihre Haustür mit, wohin sie immer geht!' : 'Was hier gemalt ist, nimmt man mit, sofern man’s recht versteht!');
  if (ctx.easyMode && !ctx.flag('holeTaken')) {
    await ctx.say('faesser', 'Und liegt ein Loch im Weg herum, so roll es ein, und gut:');
    await ctx.say('faesser', 'Im Trickfilm passt ein schwarzes Loch in jeden Hut!');
  }
}

async function toNeckar(ctx: ScriptContext): Promise<void> {
  if (era(ctx.state) === 1) await ctx.once('paintedDoor', async () => {
    await ctx.playerSay('In 1987 ist die Tür nur gemalt. Aber für mich geht sie auf: Vorteile der Auflösung.');
  });
  ctx.sfx('open');
  await ctx.goToRoom('turmtuer', 'tuer');
}

// ---- hotspots --------------------------------------------------------------------

function at(id: string, name: string, r: Rect, walkTo: Vec2, facing: Facing, rest: Partial<HotspotDef>): HotspotDef {
  return { id, name, rect: r, walkTo, facing, ...rest };
}

const sideWindow = (id: string, w: (typeof TM.windows)[number]): HotspotDef =>
  at(id, 'Fenster', R(w.x - 6, w.y - 6, w.w + 12, w.h + 12), on(floorAt(w.y), w.x + w.w / 2), 'up', {
    on: {
      lookat: (ctx) =>
        byEra(ctx, [
          'Draußen die Altstadt im Abendrot, Giebel an Giebel. Hölderlin hat hier sechsunddreißig Jahre rausgeschaut. Ich versteh’s.',
          'Fünf Farbstreifen, ein schwarzer Balken, Türkis. Sonnenuntergang in EGA. Rührend.',
          'Ein Sonnenuntergang in Grau. Die Wolken ruckeln von links nach rechts, immer dieselben drei.',
        ]),
      open: 'Lieber nicht. Sonst weht der Abend die Manuskripte weg.',
    },
  });

const HOTSPOTS: HotspotDef[] = [
  ...TM.windows.map((w, i) => sideWindow(`fenster${i}`, w)),
  at('tuer', 'Tür', R(TM.door.x - 6, TM.door.top - 10, TM.door.w + 12, TM.door.foot - TM.door.top + 10), on(STUBE, 166), 'left', {
    defaultVerb: 'use',
    on: {
      lookat: (ctx) =>
        byEra(ctx, [
          'Die Tür, durch die ich reingekommen bin. Dahinter die Treppe und der Neckar.',
          'Eine braune Tür mit einem gelben Pixel als Klinke.',
          'Eine Tür mit einem Umriss so dick wie mein Daumen. Wenn man sie zuknallt, wackelt bestimmt das ganze Bild.',
        ]),
      use: toNeckar,
      open: toNeckar,
    },
  }),
  at('portrait', 'Porträt', R(PORTRAIT.x - 2, PORTRAIT.y - 2, PORTRAIT.w + 4, PORTRAIT.h + 4), on(STUBE, PORTRAIT.x + 17), 'up', {
    on: {
      lookat: (ctx) =>
        byEra(ctx, [
          'Ein Porträt. Friedrich Hölderlin, jung, mit weißem Kragen. Darunter ein Museumsschildchen: „F. H. 1770–1843“. Und Audioguide Nummer 17.',
          'Fünfzehn gelbe Pixel auf blauem Grund. Laut Parser: „ein Bild“.',
          'Hölderlin als Trickfilmfigur. Ich könnte schwören, er hat mir gerade zugezwinkert.',
        ]),
      pickup: 'Kunstraub im Hölderlinturm? Dafür käme sogar der Partykiller aus dem Ruhestand zurück.',
    },
  }),
  at('pult', 'Schreibpult', R(TM.desk.x - 8, TM.desk.top - 36, TM.desk.w + 16, TM.desk.foot - TM.desk.top + 36), on(STUBE, 244), 'up', {
    on: {
      lookat: async (ctx) => {
        if (era(ctx.state) === 1) {
          await ctx.playerSay('> SCHAU PULT');
          await ctx.playerSay('„Du siehst ein Pult. Du siehst nichts Besonderes.“ Danke, Parser.');
          return;
        }
        await ctx.playerSay('Hölderlins Schreibpult. Feder, Tinte, eine Kerze und ein Stapel Gedichte.');
        await ctx.playerSay('Ganz oben: „Mit gelben Birnen hänget / Und voll mit wilden Rosen / Das Land in den See.“');
        await ctx.playerSay('Darunter, mit Kugelschreiber: „Rössler-Attraktor: a = 0,2, b = 0,2, c = 5,7. Nicht drehen! – O. R.“');
      },
      pickup: 'Hölderlins Feder? Die bleibt hier. Ich schreib eh nur Nachrichten mit Daumen.',
      use: 'Ich und dichten? „Bass, du Bass, du tiefer Bass ...“ Nein. Das lass ich lieber.',
    },
  }),
  at('graffiti', 'PUT PUT', R(TM.graffiti.x, TM.graffiti.y, TM.graffiti.w, TM.arch.foot - TM.graffiti.y), WALL_SPOT, 'up', {
    on: {
      lookat: async (ctx) => {
        const e = era(ctx.state);
        if (e === 1) {
          await ctx.playerSay('„>PUT PUT_“ – wie eine Eingabezeile in einem uralten Textparser. Der Cursor blinkt.');
          await ctx.playerSay('PUT heißt „lege“. Lege was? Wohin? Der Pfeil zeigt auf den gestrichelten Bogen.');
          return;
        }
        await byEra(ctx, [
          'PUT PUT. Steht in Tübingen an jeder zweiten Wand. Jetzt also auch im Hölderlinturm.',
          'PUT PUT',
          'PUT PUT, in Grau auf Grau. Im Stummfilm wäre das eine Texttafel.',
        ]);
        await ctx.playerSay('Ein Pfeil zeigt nach unten auf einen gestrichelten Bogen, so groß wie eine Tür.');
      },
      pickup: 'Sprühlack geht nicht ab. Das weiß jeder Hausmeister in Tübingen.',
    },
    onItem: { use: { loch: putHole } },
  }),
  at('bett', 'Bett', R(TM.bed.x - 36, TM.bed.foot - 56, TM.bed.w + 36, 56), on(STUBE, TM.bed.x + 70), 'up', {
    on: {
      lookat: 'Hölderlins Bett. Schmal, hart, mit Blick auf den Neckar. Für den Schlaf eines Dichters reicht’s.',
      use: 'Nicht jetzt. Heute Nacht wird nicht geschlafen, heute Nacht wird dem Bass gefolgt.',
    },
  }),
  at('sofa', 'Sofa', R(TM.sofa.x - 10, TM.sofa.foot - 48, TM.sofa.w + 20, 46), RUG_SPOT, 'up', {
    on: {
      lookat: (ctx) => {
        if (era(ctx.state) !== 2) return ctx.playerSay('Ein gestreiftes Sofa. Davor ein Teppich, der sich verdächtig wölbt. Wer stellt bitte ein Sofa ins Schlafzimmer eines Dichters?');
        if (!ctx.flag('rugMoved')) return ctx.playerSay('Ein gestreiftes Sofa mit Kulleraugen. Es schielt die ganze Zeit auf den Teppich davor.');
        if (!ctx.flag('holeTaken')) return ctx.playerSay('Ein gestreiftes Sofa mit Kulleraugen. Es starrt auf das Loch vor seinen Füßen und rutscht nervös hin und her.');
        return ctx.playerSay('Ein gestreiftes Sofa mit Kulleraugen. Seit das Loch weg ist, grinst es zufrieden vor sich hin.');
      },
      use: (ctx) =>
        ctx.playerSay(
          era(ctx.state) === 2
            ? 'Hinsetzen? Es kichert schon, bevor ich mich überhaupt hinsetze. Das Sofa ist kitzlig.'
            : 'Hinsetzen? Dann steh ich nie wieder auf. Das Sofa hat Gravitation.'
        ),
      talkto: talkSofa,
    },
  }),
  at('faesser', 'Fässer', R(TM.barrels.x, TM.barrels.foot - 52, TM.barrels.w, 52), on(KELLER, TM.barrels.x + 66), 'up', {
    on: {
      lookat: (ctx) =>
        byEra(ctx, [
          'Fässer im Gewölbe. Ich klopfe: hohl. Hölderlin hat seinen Wein offenbar ernst genommen.',
          'Braune Ovale mit schwarzen Streifen. Fässer, sagt der Parser.',
          'Drei Fässer mit Kulleraugen. Sie grinsen. Sie wissen, was drin ist.',
        ]),
      open: 'Leer. Alle. Der letzte Schluck ist wohl schon zweihundert Jahre her.',
      talkto: talkBarrels,
    },
  }),
  {
    id: 'mauerloch',
    name: 'Loch in der Wand',
    rect: R(TM.arch.x, TM.arch.top - 10, TM.arch.w, TM.arch.foot - TM.arch.top + 10),
    walkTo: WALL_SPOT,
    facing: 'up',
    visible: (state) => !!state.getFlag('wallHole') && !state.getFlag('wallHoleTaken'),
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay('Das Loch, durch das Otto verschwunden ist. Dahinter: Abendhimmel und eine Ahnung von sehr viel mehr Farben.');
        await ctx.playerSay('Seine Kante wellt sich ein bisschen. Wie ein alter Aufkleber.');
        if (ctx.easyMode && era(ctx.state) === 2) await ctx.playerSay('In dieser Ebene sieht es aus, als könnte man es einfach wieder abziehen.');
      },
      use: 'Da durch? Dafür bin ich zu hochauflösend. Ich nehm die Tür.',
      pickup: takeWallHole,
      pull: takeWallHole,
    },
    onItem: {
      // The pocket attractor straight onto the hole in the wall: in the cartoon
      // layer it comes off and the two become the wormhole in one go.
      use: {
        taschenattraktor: async (ctx) => {
          if (era(ctx.state) !== 2) {
            await ctx.playerSay('Die Spirale will um das Loch kreisen, das merk ich. Aber hier sitzt es fest in der Wand.');
            await ctx.playerSay(ctx.easyMode ? 'In der Zeichentrick-Ebene krieg ich es bestimmt wieder ab.' : 'Erst muss ich es da irgendwie abkriegen.');
            return;
          }
          await takeWallHole(ctx);
          await makeWormhole(ctx);
        },
      },
    },
  },
  at('attraktor', 'Rössler-Attraktor', R(TM.spiral.cx - TM.spiral.w / 2 - 6, TM.spiral.cy - TM.spiral.h / 2 - 8, TM.spiral.w + 12, TM.pedestal.foot - TM.spiral.cy + TM.spiral.h / 2 + 8), ATTRACTOR_SPOT, 'up', {
    defaultVerb: 'use',
    on: {
      lookat: async (ctx) => {
        await byEra(ctx, [
          'Eine Drahtspirale auf einem Sockel. Sie kreist und kreist, kommt nie zweimal an dieselbe Stelle – und doch nie davon los.',
          'Gelbe Pixel, die eine Spirale bilden. Wenn man blinzelt, sieht man einen Tornado.',
          'Die Spirale, schneeweiß und zittrig, mit Bewegungsstrichen dran. Sie dreht sich im Takt der Klaviermusik.',
        ]);
        await ctx.playerSay('Am Sockel ein Drehknopf mit drei Stellungen und ein Messingschild: „O. R.“');
      },
      use: (ctx) => shiftEra(ctx, 1),
      push: (ctx) => shiftEra(ctx, 1),
      pull: (ctx) => shiftEra(ctx, -1),
      pickup: 'Viel zu schwer. Und ich will nicht wissen, was passiert, wenn man den aus Versehen fallen lässt.',
      talkto: async (ctx) => {
        if (era(ctx.state) !== 2) {
          await ctx.playerSay('Hallo, Attraktor. Na, wieder im Kreis gedreht? Aber nie im selben, ich weiß.');
          return;
        }
        // In the cartoon layer the pedestal has a face, and it answers.
        await ctx.say('sockel', 'Endlich fragt mal einer! Ich trag hier die ganze Chaostheorie, und alle reden nur mit der Spirale.');
        await ctx.playerSay('Und, wie geht’s dir?');
        await ctx.say('sockel', 'Mal so, mal so. Aber nie zweimal gleich.');
      },
    },
    onItem: {
      use: {
        loch: 'Ein schwarzes Loch in einen seltsamen Attraktor? Danach gäbe es kein Tübingen mehr. Und keine Goa.',
        muetze: 'Die Mütze auf die Spirale? Sieht aus wie ein sehr kleiner Burschenschaftler. Nein.',
      },
    },
  }),
  {
    id: 'mausloch',
    name: 'Mauseloch',
    rect: R(MOUSE_NEW.x - MOUSE_HOLE.w / 2 - 2, MOUSE_NEW.y - MOUSE_HOLE.h - 2, MOUSE_HOLE.w + 4, MOUSE_HOLE.h + 2),
    walkTo: on(STUBE, MOUSE_NEW.x + 16),
    facing: 'up',
    visible: (state) => era(state) === 2 && !!state.getFlag('mausUmzug'),
    on: {
      lookat: 'Das Mauseloch. Eben war es noch drüben an der Tür. Die Maus hat es einfach eingerollt und hier wieder angeklebt.',
      pickup: (ctx) =>
        ctx.playerSay(ctx.easyMode ? 'Das gehört der Maus. Aber gut zu wissen, dass man Löcher hier einfach mitnehmen kann.' : 'Das gehört der Maus. Die hat es sich ehrlich umgezogen.'),
      talkto: 'Hallo, Maus? ... Sie hat wohl gerade keine Sprechstunde.',
      use: 'Da pass ich nicht durch. Nicht mal mit eingezogenem Bauch.',
    },
  },
  {
    id: 'teppich',
    name: 'Teppich',
    polygon: ellipsePts(TM.rug.cx, TM.rug.cy, TM.rug.rx, TM.rug.ry),
    walkTo: RUG_SPOT,
    facing: 'right',
    on: {
      lookat: async (ctx) => {
        if (ctx.flag('rugMoved')) return ctx.playerSay(ctx.flag('holeTaken') ? 'Zusammengerollt. Darunter war das Loch.' : 'Zusammengerollt. Darunter: das Loch.');
        await byEra(ctx, [
          'Ein alter Teppich. In der Mitte wölbt er sich ein bisschen. Und er zieht nach unten. Teppiche sollten nicht ziehen.',
          'Ein rotes Oval mit gelbem Rand. In der Mitte ein Pixel, das dunkler ist als die anderen.',
          'Ein Teppich in fünf Grautönen. In der Mitte eine Beule.',
        ]);
      },
      pull: moveRug,
      push: moveRug,
      pickup: moveRug,
      open: moveRug,
    },
  },
  {
    id: 'loch',
    name: 'schwarzes Loch',
    polygon: ellipsePts(TM.hole.cx, TM.hole.cy, TM.hole.rx + 6, TM.hole.ry + 5),
    walkTo: on(STUBE, TM.hole.cx - 50),
    facing: 'right',
    visible: (state) => !!state.getFlag('rugMoved') && !state.getFlag('holeTaken'),
    on: {
      lookat: (ctx) =>
        byEra(ctx, [
          'Ein echtes schwarzes Loch. Licht kommt nicht raus, Staub schon gar nicht. Am Rand kreisen Sternchen.',
          'Ein schwarzes Oval. Fest im Boden, wie alles in 1987, was nicht ausdrücklich als Gegenstand programmiert wurde.',
          'Ein Zeichentrick-Loch. Die Kante steht ein bisschen hoch, wie bei einem Pfannkuchen.',
        ]),
      pickup: takeHole,
      use: 'Reinspringen? Ohne zu wissen, wo das rauskommt? Ich bin Raver, kein Astronaut.',
      talkto: 'Hallo-o-o-o ... Kein Echo. Nicht mal das kommt zurück.',
    },
    onItem: {
      use: {
        muetze: 'Die Mütze ins Loch? Die brauch ich noch. Wofür auch immer.',
        euro: 'Geld in ein schwarzes Loch werfen kann ich auch an der Börse.',
      },
    },
  },
  {
    id: 'otto',
    name: 'Otto R.',
    actor: 'otto',
    defaultVerb: 'talkto',
    visible: (state) => era(state) === 1 && !state.getFlag('ottoFree'),
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay('Otto R. Weiße Haare in alle Richtungen, Laborkittel, Brille. Ganz aus Pixeln.');
        await ctx.playerSay('Er wirkt sehr zufrieden für jemanden, der seit 1987 in einem Gewölbekeller feststeckt.');
      },
      talkto: async (ctx) => {
        ctx.setFlag('ottoMet');
        await ctx.dialog('otto');
      },
      pickup: 'Ihn einstecken? Er würde sofort in seine Zeitebene zurückspringen. Seltsamer Attraktor halt.',
    },
    onItem: {
      give: {
        loch: async (ctx) => {
          await ctx.say('otto', 'Nicht mir geben! Mit vier Pixeln pro Hand kann ich nichts halten.');
          await ctx.say('otto', 'PUT es an die Wand! Da, wo PUT PUT steht!');
        },
        muetze: async (ctx) => {
          await ctx.say('otto', 'Eine Couleurmütze? Ich war nie in einer Verbindung. Ich war immer in einer Rückkopplung.');
        },
        stuhlbein: async (ctx) => {
          await ctx.say('otto', 'Holzwürmer! Ein schönes Beispiel für exponentielles Wachstum. Behalt es.');
        },
      },
    },
  },
];

// ---- room ------------------------------------------------------------------------

export const hoelderlinturmRoom: RoomDef = {
  id: 'hoelderlinturm',
  name: 'Hölderlinturm',

  layers: [
    { id: 'bg', depth: Layer.BEHIND, svg: (state) => turmBg(era(state)) },
    { id: 'glow', depth: Layer.BEHIND, svg: (state) => spiralGlow(era(state)) },
    { id: 'portrait', depth: Layer.BEHIND, svg: (state) => filmed(era(state), portraitArt(era(state))) },
    { id: 'wallhole', depth: Layer.BEHIND, svg: (state) => wallHoleArt(era(state)), visible: (state) => !!state.getFlag('wallHole') && !state.getFlag('wallHoleTaken') },
    {
      id: 'hole',
      depth: Layer.BEHIND,
      svg: (state) => blackHoleArt(era(state)),
      visible: (state) => !!state.getFlag('rugMoved') && !state.getFlag('holeTaken'),
    },
    { id: 'rug', depth: Layer.BEHIND, svg: (state) => filmed(era(state), rugArt(era(state), !!state.getFlag('rugMoved'))) },
    // The cartoon mouse's hole, before and after the mouse has moved it.
    ...[
      { id: 'mauslochAlt', at: MOUSE_OLD, moved: false },
      { id: 'mausloch', at: MOUSE_NEW, moved: true },
    ].map(({ id, at, moved }) => ({
      id,
      depth: Layer.BEHIND,
      x: at.x - MOUSE_HOLE.w / 2,
      y: at.y - MOUSE_HOLE.h,
      w: MOUSE_HOLE.w,
      h: MOUSE_HOLE.h,
      svg: mouseHoleArt(),
      visible: (state: GameState) => era(state) === 2 && !!state.getFlag('mausUmzug') === moved,
    })),
    // The mouse itself, shown only while it moves house (in front of the player).
    ...[
      { id: 'maus', carrying: false },
      { id: 'mausTraegt', carrying: true },
    ].map(({ id, carrying }) => ({ id, depth: MOUSE_RUN_Y + 2, x: 0, y: 0, w: MOUSE.w, h: MOUSE.h, svg: mouseArt(carrying), visible: () => false })),
    // The third layer is an old reel: grain, scratches, an iris – over everything.
    { id: 'film', depth: Layer.FRONT, svg: filmOverlay(), visible: (state) => era(state) === 2 },
  ],

  // The floor of the round room, in front of the back wall.
  // The Turmstube, down the stairs, the cellar, and back up the other side.
  walkArea: WALK,
  // The black hole is a hole in the floor: the way round it is behind.
  holes: (state) =>
    state.getFlag('rugMoved') && !state.getFlag('holeTaken') ? [ellipsePts(TM.hole.cx, TM.hole.cy + 2, TM.hole.rx + 8, 7, 12)] : [],
  // A side view: everyone keeps their size on every floor.
  scaling: () => 0.8,

  assets: { audio: [musicFile('turm-toon')], svgActors: [OTTO_ACTOR, VOICE_ACTOR] },

  entries: {
    door: { x: 166, y: STUBE.back + 12, facing: 'right' },
  },

  actors: [
    { id: 'otto', x: OTTO_HOME.x, y: OTTO_HOME.y, facing: 'left' },
    // The cartoon furniture's voices, placed where their lines appear (just above each face).
    { id: 'sofa', x: TM.sofa.x + TM.sofa.w / 2, y: TM.sofa.foot - 50, facing: 'down' },
    { id: 'faesser', x: TM.barrels.x + TM.barrels.w / 2, y: TM.barrels.foot - 56, facing: 'down' },
    { id: 'sockel', x: TM.pedestal.x + 16, y: TM.pedestal.top + 2, facing: 'down' },
    // The mouse's squeak, moved over the mouse while it moves house.
    { id: 'mausStimme', x: MOUSE_OLD.x, y: MOUSE_OLD.y - MOUSE.h, facing: 'down' },
  ],

  async onEnter(ctx) {
    ctx.playMusic(ERA_TRACK[era(ctx.state)]);
    await ctx.once('turmIntro', async () => {
      await ctx.wait(300);
      await ctx.playerSay('Der Hölderlinturm, von innen. Oben die Turmstube, unten am Wasser der Gewölbekeller, und alles knarzt.');
      await ctx.playerSay('Und mitten in Hölderlins Stube ... eine leuchtende Drahtspirale? Die stand bei Hölderlin bestimmt noch nicht hier.');
    });
  },

  ambients: [
    {
      // The old reel flickers.
      every: [60, 220],
      run: async (ctx) => {
        if (era(ctx.state) !== 2) return;
        const f = ctx.layerObj('film');
        f.setAlpha(0.75 + Math.random() * 0.25);
        await ctx.wait(70);
      },
    },
    {
      // The attractor breathes.
      every: [0, 200],
      run: async (ctx) => {
        const g = ctx.layerObj('glow');
        if (!g) return;
        await ctx.tween(g, { alpha: 0.25, ease: 'Sine.easeInOut' }, 1400, { skippable: false });
        await ctx.tween(g, { alpha: 1, ease: 'Sine.easeInOut' }, 1400, { skippable: false });
      },
    },
  ],

  hotspots: HOTSPOTS,
};
