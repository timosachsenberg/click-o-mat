import type { GameContent } from './engine/Engine';

// Three games ship in one page: the adventure ("Folge dem Bass"), the
// English adventure for beginners ("Just Add Water!") and the engine demo.
// ?game=<id> plays one; without it (or with an id that is none) the page is
// the start page in index.html, whose cards link there. Each game is its own
// chunk, and so is the engine with Phaser (play.ts): the start page loads
// neither, a game's page only the game it plays.
interface Game {
  title: string;
  lang: string;
  load: () => Promise<{ CONTENT: GameContent }>;
}
const GAMES: Record<string, Game> = {
  goa: { title: 'Folge dem Bass', lang: 'de', load: () => import('./goa') },
  english: { title: 'Just Add Water!', lang: 'en', load: () => import('./english') },
  demo: { title: 'Ned the Tentacle', lang: 'en', load: () => import('./game') },
};

const params = new URLSearchParams(location.search);
const id = params.get('game');
const root = document.documentElement;

if (id && Object.hasOwn(GAMES, id)) {
  const game = GAMES[id];
  document.title = game.title;
  root.lang = game.lang;
  root.classList.add('playing'); // (index.html has done it already, before the first paint)
  void Promise.all([import('./play'), game.load()]).then(([{ play }, { CONTENT }]) => play(CONTENT));
} else {
  root.classList.remove('playing');
  // The page's other parameters (?dev, ?renderer=…) go along into the game.
  params.delete('game');
  if (params.size) {
    for (const a of document.querySelectorAll<HTMLAnchorElement>('a[href^="?game="]')) {
      a.search += `&${params}`;
    }
  }
}
