PHANTOM MAP UPDATE — Maple Lodge Campsite + Sunny Meadows

Replace these files in your existing GitHub project:
- maps.js  -> src/environment/maps.js
- house.js -> src/environment/house.js

New map choices in the existing map dropdown:
- Maple Lodge Campsite — Medium (4 hiding wardrobes)
- Sunny Meadows Mental Institution — Large (8 hiding wardrobes)

Existing map choices are retained. Pinewater Camp remains Medium and has 4 hiding wardrobes.
Old House and Hillcrest Home remain Small and retain their previous hiding spot counts.
Every wardrobe supports up to 2 occupants locally. This patch does not add multiplayer network synchronization for wardrobe occupancy.

The two files in map-previews/ are reference images only. They are not required by the game runtime.

Important: the uploaded references are floor-plan images. The new playable 3D spaces are reconstructed approximations using the existing game's room/wall/furniture system, not exact architectural reproductions of the reference plans.
