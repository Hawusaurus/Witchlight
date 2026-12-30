# Witchlight design

What is in the game. Project rules live in `AGENTS.md`.

A character is one race plus one class. The race gives a lasting bonus. The class
gives spells and changes the towers its player helps to bind.

All bonuses, spells and binding effects below are proposals and can still change.
Spells also depend on how the character appears in a match, which is still open.

## First version

Decided: fox, bear and otter as races, and Witch, Hunter and Druid as classes. All
other races and classes come later.

Also decided: the Thorn and the Lantern, and their binding.

Proposed for the rest of it:

- One map: the glade at night, with one enemy path.
- Playable alone and with a partner.
- Three towers, which give three bindings:

| Tower | What it does |
|---|---|
| Thorn | Slows and scratches enemies that come close |
| Lantern | Burns enemies with light and reveals hidden ones |
| Bell | Stuns enemies around it with each toll |

| Binding | Result |
|---|---|
| Thorn + Lantern | A wall of burning brambles between the two towers |
| Lantern + Bell | Each toll sends out a pulse of light that burns back the dark |
| Thorn + Bell | Each toll makes thorns burst out of the path |

### Built so far

- **Lantern:** throws burning light at the enemy that is closest to the Witchlight.
  It does not reveal anything yet, because no enemy hides.
- **Thorn:** drives thorns through the ground under every enemy in range, and slows
  them all. It is weak alone and strong next to a Lantern.
- **Burning brambles:** the binding of the two. The player pulls a thread of light
  from one tower to the other, across the path, and a burning hedge grows between
  them. Enemies push through it slowly and go on burning behind it. A tower can be
  bound once.
- **Witchlight:** it has 20 light. Every enemy that reaches it puts out 1. At 0 the
  night is lost.
- **Motes of light:** the currency. Fallen enemies and survived waves give motes,
  and towers and bindings cost them.
- **Night:** eight waves. Players start each one themselves and can build at any time.
- **Placement:** towers stand beside the path or in the glade, not deep in the
  forest. Holding Shift places several in a row.

| Enemy | What it is |
|---|---|
| Hollow | A fallen stag in a cloak of shadow. Slow and tough |
| Hound | A fallen wolf, little more than a skull and claws. Fast and frail |

The numbers are in `src/sim/data/`. Tests play whole nights with them. Lanterns
alone win only on the best spots, and not without a loss. On so-so spots they lose,
unless one of them is bound.

## Races

Requested: badger, fox, elk, bear, otter, mouse, sparrow, caterpillar.
Suggested: owl, hedgehog, toad, raven.

| Race | Bonus | Body |
|---|---|---|
| Badger | Can build on rough ground where others can't | Shared |
| Fox | Places a decoy that stalls enemies | Shared |
| Elk | The Witchlight reaches further, giving more building space | Shared |
| Bear | The glade survives more hits | Shared |
| Otter | Bound towers can stand further apart | Shared |
| Mouse | Finds extra building materials after every wave | Shared |
| Hedgehog | Enemies that reach the glade get hurt | Shared |
| Toad | Poison and curses last longer | Shared |
| Owl | Reveals hidden enemies early | Bird |
| Sparrow | Towers standing close together attack faster | Bird |
| Raven | Strong enemies drop something extra | Bird |
| Caterpillar | Starts weak, spins a cocoon, and turns into a powerful moth during the match | Own |

Body types:

- **Shared:** one skeleton with swappable heads, ears, tails and proportions.
- **Bird:** a variant of the shared skeleton with wings and a beak.
- **Own:** the caterpillar needs its own body, a cocoon and a moth form.

Sizes are exaggerated, not realistic. Small animals stand on something, such as a
stump or a mushroom, so a mouse stays readable next to a bear.

## Classes

Requested: witch, sorcerer, hunter, druid, fighter (called Warden here).
Suggested: bard, alchemist, necromancer, beekeeper.

| Class | Role | Example spell | Effect on a binding |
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
