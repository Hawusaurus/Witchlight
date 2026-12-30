# Witchlight design

What is in the game. Project rules live in `AGENTS.md`.

A character is one race plus one class. The race gives a lasting bonus. The class
gives a spell. The character stands in the glade and casts where the player clicks.

Fox, bear, otter, Witch, Hunter and Druid are built. The bonuses and spells of all
others, and every effect on a merge, are proposals and can still change.

## First version

Decided: fox, bear and otter as races, and Witch, Hunter and Druid as classes. All
other races and classes come later.

Also decided: a square maze, building squares that can be seen, the elements Sun,
Nature and Moon with all merges of up to four, and upgrades for every part of a tower.
The other elements and the names of their merges are in `tower-proposal.md`.

### Built so far

- **Map:** the glade, with a folded path of about 140 squares and 16 corners. It has
  16 plots of four building squares.
- **Towers:** three to place, and 31 that grow out of two, three or four neighbours in
  a plot. Players see a plus between towers that can merge. A merged tower can take in
  more neighbours until it fills the plot.
- **Upgrades:** a click on a tower shows its parts, one for each element in it. Every
  part has levels 1 to 3, for 30 and then 50 motes. Merging keeps them. Gems at the
  foot of a tower show its levels, and its attacks get bigger.
- **Heroes:** before the night, the player picks an animal and a class. The spell is
  free, needs some seconds until it is ready again, and works only during a wave.
- **Witchlight:** it has 20 light. Every enemy that reaches it puts out 1. At 0 the
  night is lost.
- **Motes of light:** the currency. Fallen enemies and survived waves give motes, and
  placing, merging and upgrading towers costs them.
- **Nights:** five, each harder than the one before, with eight to ten waves. Players
  start each wave themselves and can build at any time. It gets darker from wave to
  wave, and the lamps begin to matter.
- **Levels:** every pair of an animal and a class is a hero with its own row of nights.
  For each night it wins for the first time, it reaches a new level and the player picks
  one of five skills. Nights that are won can be played again. All of it is saved on the
  PC.

| Tower | Elements | What it does |
|---|---|---|
| Lantern | Sun | Its comets set enemies on fire |
| Thorn | Nature | Slows and scratches everything nearby |
| Crescent | Moon | Gets stronger with every wave |
| Midsummer Lamp | Sun + Sun | Its big comets burn everything around them |
| Thorn Thicket | Nature + Nature | Hardly anything gets through its vines |
| Half Moon | Moon + Moon | Sees the furthest and grows the strongest |
| Burning Bramble | Sun + Nature | Everything it scratches keeps burning |
| Eclipse | Sun + Moon | A beam that switches between day and night |
| Nightbloom | Nature + Moon | Its pollen sends enemies to sleep |

| Tower of three | Elements | What it does |
|---|---|---|
| Bonfire King | 3 Sun | Throws three comets at once |
| Briar Beast | 3 Nature | Every third bite holds all enemies in range |
| Full Moon | 3 Moon | Its blade jumps from enemy to enemy |
| Twilight Garden | Sun + Nature + Moon | Comets, blades, burning thorns and pollen. Its hits hurt sleepers more |
| Blazing Burning Bramble | 2 Sun + Nature | Comets over burning thorns |
| Wild Burning Bramble | Sun + 2 Nature | Burning vines that hold enemies |
| Blazing Eclipse | 2 Sun + Moon | Two bursting beams of day for every beam of night |
| Silver Eclipse | Sun + 2 Moon | Two jumping beams of night for every beam of day |
| Wild Nightbloom | 2 Nature + Moon | Holds the first enemies and sends others to sleep |
| Silver Nightbloom | Nature + 2 Moon | More pollen, and silver blades |

| Tower of four | Elements | What it does |
|---|---|---|
| The Captured Sun | 4 Sun | Everything near it burns. Throws little suns that burst |
| The Old Forest | 4 Nature | The ground wakes up and holds enemies for long |
| The Moon Queen | 4 Moon | Her blade jumps through the whole crowd |
| Grand Blazing Burning Bramble | 3 Sun + Nature | Two comets at once over very hot thorns |
| Grand Wild Burning Bramble | Sun + 3 Nature | Burning vines that hold for long |
| Twin Burning Bramble | 2 Sun + 2 Nature | Holds enemies while comets rain on them |
| Grand Blazing Eclipse | 3 Sun + Moon | Three bursting beams of day for every beam of night |
| Grand Silver Eclipse | Sun + 3 Moon | Three jumping beams of night for every beam of day |
| Twin Eclipse | 2 Sun + 2 Moon | Two beams at once |
| Grand Wild Nightbloom | 3 Nature + Moon | Vines hold some enemies, the rest sleeps |
| Grand Silver Nightbloom | Nature + 3 Moon | Whole crowds sleep under jumping blades |
| Twin Nightbloom | 2 Nature + 2 Moon | Holds, sends to sleep and cuts |
| Blazing Twilight Garden | 2 Sun + Nature + Moon | A Twilight Garden with bursting comets |
| Wild Twilight Garden | Sun + 2 Nature + Moon | A Twilight Garden with vines that hold |
| Silver Twilight Garden | Sun + Nature + 2 Moon | A Twilight Garden with jumping blades |

| Part | What a higher level does |
|---|---|
| Sun | More damage, and a much hotter fire |
| Nature | More damage, slower enemies, longer holds and longer sleep |
| Moon | More damage, and it grows faster from wave to wave |

| Hero | What it does |
|---|---|
| Fox | Leaves a toy where its spell lands. Every enemy stops once to play with it |
| Bear | The Witchlight has 26 light instead of 20 |
| Otter | Merging costs 30 % less |
| Witch | Hex: a circle on the path. Enemies in it take much more damage |
| Hunter | Mark: all towers aim at one enemy and hurt it more. The mark jumps on when it falls |
| Druid | Roots: hold everything in a circle on the path |

| Night | What comes |
|---|---|
| The first night | Eight waves, a bit of everything |
| Hound night | Eight waves, mostly fast hounds |
| The long march | Nine waves, mostly slow and tough hollows |
| The wild hunt | Nine waves, both kinds close together |
| The longest night | Ten waves, the strongest of all |

| Skill, up to rank 3 | What every rank does |
|---|---|
| Darker hex, Sharp eyes, Deep roots | The spell of the class hurts more or holds for longer |
| Quick paws | The spell is ready again 15 % sooner |
| Better toy, Big heart, Firm grip | The bonus of the animal gets bigger |
| Full pockets | The night starts with 40 more motes |
| Good tools | Upgrades cost 15 % less |

| Enemy | What it is |
|---|---|
| Hollow | A small lost deer under a big skull mask. Slow and tough |
| Hound | A ghost puppy with a bone mask. Fast and frail |

The numbers are in `src/sim/data/`. Tests play whole nights with them. Even fully
upgraded and with a hero, single towers alone lose from the middle of the night on, and
pairs alone lose close to its end. Towers of three mostly win with upgrades and hardly
without them. Towers of four can win with every hero, also without upgrades. That is
the first night. The later ones need towers of four, and the last ones also good squares
and what the hero has learned.

## Races

Requested: badger, fox, elk, bear, otter, mouse, sparrow, caterpillar.
Suggested: owl, hedgehog, toad, raven.

| Race | Bonus | Body |
|---|---|---|
| Badger | Can build on rough ground where others can't | Shared |
| Fox | Leaves a toy that stalls enemies where its spell lands | Shared |
| Elk | The Witchlight reaches further, giving more building space | Shared |
| Bear | The Witchlight has more light | Shared |
| Otter | Merging costs less, because otters hold hands | Shared |
| Mouse | Finds extra building materials after every wave | Shared |
| Hedgehog | Enemies that reach the glade get hurt | Shared |
| Toad | Poison and curses last longer | Shared |
| Owl | Reveals hidden enemies early | Bird |
| Sparrow | Towers standing close together attack faster | Bird |
| Raven | Strong enemies drop something extra | Bird |
| Caterpillar | Starts weak, spins a cocoon, and turns into a powerful moth during the match | Own |

Body types:

- **Shared:** one way of standing and moving, with other heads, ears, tails and sizes.
- **Bird:** a variant of it with wings and a beak.
- **Own:** the caterpillar needs its own body, a cocoon and a moth form.

Sizes are exaggerated, not realistic. Small animals stand on something, such as a
stump or a mushroom, so a mouse stays readable next to a bear.

## Classes

Requested: witch, sorcerer, hunter, druid, fighter (called Warden here).
Suggested: bard, alchemist, necromancer, beekeeper.

| Class | Role | Example spell | Effect on a merge |
|---|---|---|---|
| Witch | Weakens enemies | Hexes an area so enemies there take more damage | Adds a curse |
| Sorcerer | Raw power | Overcharges one tower for a few seconds | Its hits jump to nearby enemies |
| Hunter | Kills single targets | Marks one enemy for all towers to focus | Hits the strongest enemy hardest |
| Druid | Controls the path | Grows roots that hold enemies in place | Repairs nearby towers |
| Warden | Holds the line | Raises a shield wall that stops a wave briefly | Can't be silenced |
| Bard | Strengthens towers | Plays a song that speeds up towers in an area | Speeds up nearby towers |
| Alchemist | Changes the ground | Throws a flask that burns or freezes the path | Leaves burning or freezing puddles |
| Necromancer | Turns the dark on itself | Raises fallen enemies to fight for you, but dims the Witchlight a little | Enemies it kills briefly fight for you |
| Beekeeper | Chases what slips through | Releases a swarm that follows enemies | Sends bees after enemies that get past |

Classes are outfits, tools and effects on top of the race's body, so any race can
be any class.
