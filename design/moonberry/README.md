# Moonberry Night Market

[Concept](Concept.png) · [Gameplay camera render](Moonberry.png) · [Market scene](Moonberry.blend) · [Product render](Goods.png) · [Product scene](Goods.blend)

Phase 7.2 is a Blender art study. Open the scene in Blender 5.3 and press F12 at frame 99 to see the lighting and composed view. The six Applebell shoppers retain their original rigs and carts. The timeline previews the run cycle in place. Hide collection 14 to review the plaza without shoppers.

Each kiosk contains three pickup groups numbered 00 through 17. The parent empty carries a zero-based product ID. Move the group to reposition a collectible. The three bunny counters come from Applebell. The central flower bed, boost marking and pickup rings are visual guides for later gameplay work.

| ID | Product | Location |
| --- | --- | --- |
| 0 | Bubble tea | Left |
| 1 | Steamed bun | Back left |
| 2 | Glazed skewer | Back right |
| 3 | Cotton candy | Right |
| 4 | Mango sticky rice | Front left |
| 5 | Star waffle | Front right |

## Rebuild the art

Run from this directory on the design machine with Blender 5.3 and Arial Rounded Bold available. These commands regenerate the corresponding blend and PNG files. The saved lettering is mesh geometry.

```sh
blender -b --python-exit-code 1 -P build.py -- final
blender -b --python-exit-code 1 -P build.py -- goods
```

The builder reads the source scenes in the sibling applebell, friends and mochi-mint directories. Both saved scenes can be opened independently.
