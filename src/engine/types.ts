import type { GameState } from './GameState';
import type { ScriptContext } from './ScriptContext';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Facing = 'up' | 'down' | 'left' | 'right';

/** The nine classic SCUMM verbs (walk-to is implicit on plain clicks). */
export type VerbId =
  | 'give'
  | 'pickup'
  | 'use'
  | 'open'
  | 'lookat'
  | 'push'
  | 'close'
  | 'talkto'
  | 'pull';

/**
 * A script is any async function driving the game through the ScriptContext
 * API (walk, talk, flags, room changes, ...). Where a script is accepted, a
 * plain string is shorthand for "the player says this line".
 */
export type Script = (ctx: ScriptContext) => Promise<void>;
export type ScriptOrLine = Script | string;

export interface HotspotDef {
  id: string;
  /** Display name used in the sentence line ("Look at *poster*"). */
  name: string;
  /** Clickable region — either an axis-aligned rect or a polygon (room coords). */
  rect?: Rect;
  polygon?: Vec2[];
  /** Or bind the hotspot to a live actor: the clickable area follows the
   *  actor's sprite bounds each frame, the approach point (unless walkTo is
   *  set) is computed beside the actor, and the actor stops walking and
   *  turns to face the player when interacted with. Inactive while the
   *  actor isn't in the current room. */
  actor?: string;
  /** Where the player walks before interacting. Omit for "interact from anywhere". */
  walkTo?: Vec2;
  /** Direction the player faces once arrived. */
  facing?: Facing;
  /** Verb triggered by right-click. Defaults to look-at. */
  defaultVerb?: VerbId;
  /** Hotspot only exists while this returns true (default: always). */
  visible?: (state: GameState) => boolean;
  /** Verb handlers. A string is a one-liner spoken by the player. */
  on?: Partial<Record<VerbId, ScriptOrLine>>;
  /** Handlers for "use <item> with me" / "give <item> to me", keyed by item id. */
  onItem?: Partial<Record<'use' | 'give', Record<string, ScriptOrLine>>>;
}

export interface ItemDef {
  id: string;
  name: string;
  /** Texture key for the inventory icon. */
  icon: string;
  lookAt?: ScriptOrLine;
  /** "Use <item>" on its own (drink it, read it, switch it on): runs when the
   *  item is clicked with the Use verb selected, or clicked again while it
   *  is in hand. Items without it are armed for "Use <item> with …". */
  use?: ScriptOrLine;
  /** With `GameContent.forgivingItems`, "Use" + an item takes it in hand
   *  first. Set this on an item whose `use` is its real purpose (a drink):
   *  "Use" + that item still runs `use` at once. */
  useNow?: boolean;
  /** Item-on-item combinations, keyed by the other item's id. */
  combine?: Record<string, ScriptOrLine>;
}

export interface ActorDef {
  id: string;
  name: string;
  /** CSS color for this actor's speech text. */
  talkColor: string;
  /** Prefix of the generated texture/animation set (e.g. 'guy', 'tent'). */
  textureSet: string;
  /** Texture key of this actor's picture in the party's portrait strip (e.g.
   *  a head, an `svgImages` entry of `GameContent.assets`); without one, or
   *  while its texture isn't loaded, the strip shows the whole figure (the
   *  front idle frame). */
  portrait?: string;
  /** State-driven badge: while this returns a texture key, that picture floats
   *  over the actor's head (e.g. who is really in this body), hidden while the
   *  actor's line shows there, and sits in the corner of the actor's portrait
   *  in the party's strip. Re-evaluated on ctx.repaint() (the strip: on the
   *  `party` event). */
  badge?: (state: GameState) => string | undefined;
  baseScale?: number;
  /** Walk speed in px/sec at scale 1. */
  speed?: number;
  /** Empty frame rows above the head (frame px): speech sits that much
   *  lower, right above the actual head. */
  headroom?: number;
  /** State-driven stance: while this returns a pose name, that pose's
   *  animation (`<textureSet>-<pose>-<variant>`, e.g. a custom 'sleep' pose
   *  of an SvgActorAsset) replaces idle — someone dozing off, sitting down,
   *  holding something. Re-evaluated on ctx.repaint(). */
  stance?: (state: GameState) => string | undefined;
}

export interface RoomActorPlacement {
  id: string;
  x: number;
  y: number;
  facing?: Facing;
}

export interface RoomEntry {
  x: number;
  y: number;
  facing?: Facing;
}

/** Depth constants for LayerDef.depth. Actors live on the same axis at their
 *  feet-y (0..room height), so a layer's depth positions it among them. */
export const Layer = {
  /** Behind all actors — backdrops. */
  BEHIND: -1000,
  /** In front of all actors — foreground overlays (still below speech/UI). */
  FRONT: 5000,
} as const;

/**
 * One visual layer of a room. All layers, actors, and props share a single
 * depth axis: `Layer.BEHIND` < actor feet-y (0..room height) < `Layer.FRONT`.
 * A layer with depth in the actor band acts as an occluder with a horizontal
 * baseline: actors whose feet are above it (y < depth) render behind it.
 * For diagonal occluders (stair railings), slice the art into several layers,
 * each with its own baseline.
 */
export interface LayerDef {
  id: string;
  /** Layer.BEHIND, an occluder baseline in 0..room height, or Layer.FRONT.
   *  Equal depths stack in array order. */
  depth: number;
  /** Source (exactly one of image / paint / anim / svg): a preloaded
   *  texture key… */
  image?: string;
  /** …or a canvas painter, re-drawn on ctx.repaint() so art can react to
   *  game state… */
  paint?: (g: CanvasRenderingContext2D, state: GameState) => void;
  /** …or an animation key from the asset manifest, played on a sprite… */
  anim?: string;
  /** …or SVG vector art, rasterized once into a w×h texture. Either inner
   *  markup (wrapped in an `<svg>` whose user units are layer pixels) or a
   *  complete `<svg>` document (e.g. an Inkscape file imported with Vite's
   *  `?raw`, scaled to w×h). A function of state is re-evaluated on
   *  repaint(); each distinct result is rasterized once and cached, so
   *  toggling between known states swaps instantly. Rasterization is async:
   *  rooms prepare their SVG layers under the transition fade, and a repaint
   *  that yields new markup swaps the texture once it has decoded (await
   *  ctx.repaint() to wait for that). */
  svg?: string | ((state: GameState) => string);
  /** Top-left placement in room coords (default 0,0). */
  x?: number;
  y?: number;
  /** paint/svg: canvas size (default: full room). image/anim: display-size
   *  override (default: the texture's natural size). */
  w?: number;
  h?: number;
  /** Layer only shown while this returns true; re-evaluated on repaint(). */
  visible?: (state: GameState) => boolean;
  /** Camera scroll factor: 1 = fixed to the world (default), <1 = drifts
   *  slower than the camera for parallax depth. Don't put hotspots over
   *  parallax layers — their visuals shift against world coordinates. */
  parallax?: number;
  /** Opacity, 0..1 (default 1). */
  alpha?: number;
  /** Render an `image` as an infinitely-scrolling tiled texture (a
   *  TileSprite) covering w×h — for rain, water, drifting fog, scrolling
   *  skies. scrollX/scrollY are texture px per second; scale zooms the tile. */
  tile?: { scrollX?: number; scrollY?: number; scale?: number };
}

/** One party member of a developer scene (`DevScene.party`). */
export interface DevPartyMember {
  /** Actor id of the party member. */
  id: string;
  /** The room the member is in. */
  room: string;
  /** A named entry of `room`: the member stands at its point, facing its
   *  way… (neither `entry` nor `pos`: the room's first entry) */
  entry?: string;
  /** …or at these feet (room coordinates; wins over `entry`). */
  pos?: Vec2;
  /** Default: the entry's facing, else 'down'. */
  facing?: Facing;
  /** The member's whole inventory (default: empty). */
  items?: string[];
}

/** A jump target of the developer scene picker (`GameContent.devScenes`;
 *  the picker is there with `?dev` in the URL). A jump moves the player
 *  into the room and sets what the scene needs — everything else in the
 *  running game stays as it is (unless the scene names its `party`). */
export interface DevScene {
  /** Stable id: `?dev=<id>` starts the game right in this scene. */
  id: string;
  /** Row label in the picker. */
  label: string;
  /** The room entered (with `party`: the active member's room). */
  room: string;
  /** Named entry (default: the room's first). Ignored with `party`. */
  entry?: string;
  /** Flags set before entering: the story state the scene shows (`false`
   *  takes one back). */
  flags?: Record<string, unknown>;
  /** Items the active character gets, unless already carried. Ignored with
   *  `party`. */
  items?: string[];
  /** The exact party: its members in order (the portrait strip's order and
   *  the keys 1–n) and the active one (default: the first). The jump makes
   *  the party exactly this — every member's room, spot, facing and whole
   *  inventory — and enters the active member's room at its spot; the
   *  others stand parked at theirs. With it, `entry` and `items` are
   *  ignored, and `room` must be the active member's. */
  party?: { active?: string; members: DevPartyMember[] };
}

export interface RoomDef {
  id: string;
  name?: string;
  /** Short phrases naming the engine features this room shows off. When the
   *  "Director's commentary" option is on, the player narrates these on first
   *  entry. Purely informational — omit for a normal room. */
  features?: string[];
  /** World size of the room. Defaults to one screen (960×450). Larger rooms
   *  scroll: the camera follows the player within these bounds. */
  size?: { w: number; h: number };
  /** The room's visual stack: backdrops, occluders, foreground overlays. */
  layers: LayerDef[];
  /** Boundary polygon of the walkable floor (room coords). May depend on state. */
  walkArea: Vec2[] | ((state: GameState) => Vec2[]);
  /** Non-walkable obstacle polygons fully inside the walk area. */
  holes?: Vec2[][] | ((state: GameState) => Vec2[][]);
  /** Perspective scaling: either a linear band (actors lerp between scaleTop
   *  at yTop and scaleBottom at yBottom) or a full scale map — a function of
   *  the actor's feet position, for trails/switchbacks where apparent
   *  distance isn't linear in y. Omit for uniform size (side-view rooms). */
  scaling?:
    | { yTop: number; scaleTop: number; yBottom: number; scaleBottom: number }
    | ((x: number, y: number) => number);
  hotspots: HotspotDef[];
  actors?: RoomActorPlacement[];
  /** Ambient background activity: each entry runs its script on a randomized
   *  interval (min..max ms) WITHOUT locking input — birds flying past,
   *  passing shadows, machinery. Scripts here must be pure staging: read
   *  state if needed, but don't set flags or block on player interaction.
   *  Cancelled automatically when the room changes. */
  ambients?: AmbientDef[];
  /** Assets this room needs, loaded lazily on entry (under the transition
   *  fade) and cached for re-entry. Read on every entry: it may be a getter
   *  that depends on the state, and whatever it lists that is not loaded yet
   *  loads then. Anything not declared here must be in the global manifest.
   *  Omit to rely entirely on the global manifest. */
  assets?: AssetManifest;
  /** Walk-on/walk-off triggers, checked against the player's position. */
  regions?: RegionDef[];
  /** Named spawn points for the player, referenced by goToRoom(). */
  entries: Record<string, RoomEntry>;
  /** Background music key (a loaded audio file or a built-in procedural track)
   *  to crossfade to on entering. Omit to leave the current music playing. */
  music?: string;
  onEnter?: Script;
  /** Runs (and is awaited) just before leaving via goToRoom — bookkeeping,
   *  parting lines. Not cancellable; gate exits in the door script instead. */
  onExit?: Script;
}

/** A recurring, non-blocking background event in a room. */
export interface AmbientDef {
  /** Random delay range [min, max] in ms between runs. */
  every: [number, number];
  run: Script;
}

/**
 * A walk-on trigger: fires when the PLAYER's feet cross into/out of the
 * area. Only fires from player-driven movement — script-driven walks update
 * containment silently, and spawning inside a region does not fire it.
 */
export interface RegionDef {
  id: string;
  rect?: Rect;
  polygon?: Vec2[];
  /** Fire each event (enter/exit) only once ever; persisted as flags
   *  `region:<room>:<id>:enter|exit`. */
  once?: boolean;
  /** Region only exists while this returns true (default: always). */
  active?: (state: GameState) => boolean;
  onEnter?: Script;
  onExit?: Script;
}

export interface DialogChoice {
  text: string;
  /** Remove this choice permanently after it has been picked once. */
  once?: boolean;
  /** Choice only offered while this returns true. */
  if?: (state: GameState) => boolean;
  /** Echo the choice text as a spoken player line (default true). */
  say?: boolean;
  script?: Script;
  /** Node to jump to next; omit to stay on the current node. */
  next?: string;
  /** End the conversation after this choice. */
  end?: boolean;
}

export interface DialogNode {
  choices: DialogChoice[];
}

export interface DialogDef {
  id: string;
  start: string;
  nodes: Record<string, DialogNode>;
}

// ---- asset manifest --------------------------------------------------------

/** A single image (background, inventory icon, prop) loaded from a URL. */
export interface ImageAsset {
  key: string;
  url: string;
}

/** A grid spritesheet: all frames the same size, addressed by index. */
export interface SpritesheetAsset {
  key: string;
  url: string;
  frameWidth: number;
  frameHeight: number;
}

/**
 * An animation built from spritesheet frames. Use the actor key convention
 * `<textureSet>-<pose>-<variant>` (pose: idle|walk|talk, variant:
 * front|back|side) so actors pick it up automatically.
 */
export type AnimAsset = {
  key: string;
  frameRate: number;
  /** -1 = loop forever (the default). */
  repeat?: number;
} & (
  | {
      /** Texture key of the spritesheet the frames come from… */
      texture: string;
      /** …and its frame indices, in play order. */
      frames: number[];
    }
  | {
      /** …or whole textures, one per frame (e.g. `svgImages` drawn as an
       *  animation's frames — a blinking sign, a flickering screen). */
      textures: string[];
    }
);

/** An audio file (SFX or music). `url` may be an array of formats (e.g. an
 *  .ogg and an .mp3) for cross-browser fallback, as Phaser's loader accepts. */
export interface AudioAsset {
  key: string;
  url: string | string[];
}

/** The look of the engine's built-in UI (verb band, inventory, speech,
 *  menus). Omitted fields keep the engine's default look. */
export interface UITheme {
  /** CSS font-family for all engine text. Web fonts must be declared by the
   *  page (e.g. a bundled @font-face); boot waits for them to load. */
  font: string;
  /** Texture key drawn as the 960×150 verb/inventory band (else a flat panel). */
  panel?: string;
  /** Texture key drawn behind each 104×58 inventory slot (else a flat box). */
  slot?: string;
  /** Verb colours: idle, hovered, selected (selected also marks the item in hand). */
  verb: string;
  verbHover: string;
  verbSelected: string;
  /** The sentence line ("Use battery with Zap-O-Matic"). */
  sentence: string;
}

/** Inline vector art rasterized into a width×height texture (an inventory
 *  icon, a prop). `svg` is inner markup in pixel units or a full document. */
export interface SvgImageAsset {
  key: string;
  width: number;
  height: number;
  svg: string;
}

export type ActorVariant = 'front' | 'back' | 'side';
export type ActorPose = 'idle' | 'walk' | 'talk';

/**
 * A procedurally drawn character: `draw` returns SVG markup for one frame of
 * one pose/variant (side views face right; the engine mirrors them for
 * left). Every frame is rasterized once into its own width×height texture
 * (`<key>-<variant>-<pose>-<frame>`), and the looping actor animations
 * `<key>-<pose>-<variant>` are registered — so an ActorDef just names `key`
 * as its textureSet. Feet belong at the bottom-centre of the frame. Custom
 * poses beyond idle/walk/talk work the same way (see ActorDef.stance and
 * ctx.animate()).
 */
export interface SvgActorAsset {
  key: string;
  width: number;
  height: number;
  /** idle/walk/talk, plus any custom poses (a dance, sleeping, sitting)
   *  for ActorDef.stance and ctx.animate(). */
  poses: Record<ActorPose, { frames: number; frameRate: number }> &
    Record<string, { frames: number; frameRate: number }>;
  draw(variant: ActorVariant, pose: ActorPose | string, frame: number): string;
}

/** Everything the engine should preload before the game starts. All fields
 *  are optional — omit the whole manifest to run fully procedurally. */
export interface AssetManifest {
  images?: ImageAsset[];
  spritesheets?: SpritesheetAsset[];
  anims?: AnimAsset[];
  /** Audio files, played by key via ctx.sfx()/ctx.playMusic(). A loaded key
   *  overrides a built-in procedural sound/track of the same name. */
  audio?: AudioAsset[];
  /** Inline SVG images, rasterized when the manifest loads. */
  svgImages?: SvgImageAsset[];
  /** Procedural SVG characters, rasterized frame by frame when the manifest
   *  loads, with their actor animations registered. */
  svgActors?: SvgActorAsset[];
}
