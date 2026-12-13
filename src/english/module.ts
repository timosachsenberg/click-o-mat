import type { ActorDef, DevScene, DialogDef, ItemDef, RoomDef, SvgActorAsset, SvgImageAsset } from '../engine/types';

/**
 * One room of the English game, with everything that belongs to it. Each
 * room file exports one of these and `index.ts` merges them, so rooms can be
 * written (and changed) independently of each other.
 */
export interface RoomModule {
  room: RoomDef;
  /** Items first found in this room (ids are global: they travel). */
  items?: Record<string, ItemDef>;
  /** Actors first met in this room. */
  actors?: Record<string, ActorDef>;
  dialogs?: Record<string, DialogDef>;
  /** Inventory icons of this room's items (loaded globally: items travel). */
  icons?: SvgImageAsset[];
  /** Actor art needed in more than one room (room-only actors belong in
   *  `room.assets.svgActors`, loaded with the room). */
  cast?: SvgActorAsset[];
  /** Developer scene picker rows for this room (`?dev`). */
  devScenes?: DevScene[];
}

/** Merge maps, refusing an id that two rooms both define. */
function mergeUnique<T>(what: string, parts: Array<Record<string, T> | undefined>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const part of parts) {
    for (const [id, v] of Object.entries(part ?? {})) {
      if (id in out) throw new Error(`english: ${what} "${id}" is defined twice`);
      out[id] = v;
    }
  }
  return out;
}

export function mergeModules(mods: RoomModule[]) {
  return {
    rooms: mergeUnique('room', mods.map((m) => ({ [m.room.id]: m.room }))),
    items: mergeUnique('item', mods.map((m) => m.items)),
    actors: mergeUnique('actor', mods.map((m) => m.actors)),
    dialogs: mergeUnique('dialog', mods.map((m) => m.dialogs)),
    icons: mods.flatMap((m) => m.icons ?? []),
    cast: mods.flatMap((m) => m.cast ?? []),
    devScenes: mods.flatMap((m) => m.devScenes ?? []),
  };
}
