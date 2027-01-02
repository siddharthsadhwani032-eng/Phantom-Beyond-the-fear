# PHANTOM — BEYOND THE FEAR

## Run locally

```bash
npm install
npm start
```

Open `http://localhost:3000`.

## Multiplayer (guest rooms)

- No login, registration, username/password form, or account is required.
- Each browser receives a local guest name automatically.
- Select **Multiplayer** in the lobby, then create a room or enter a friend's room code.
- Rooms support up to four players. Share the room code with friends.
- Players in the same room use the room's selected map and the same room-seeded ghost.
- Player positions, character choice, held item, and in-game/lobby state are synchronized.
- Choose **Single player** or **Room … · Leave** to leave a room.

Multiplayer currently synchronizes room membership and player presence/positions. Some investigation state such as each player's inventory, journal marks, evidence discoveries, and wardrobe occupancy is still local to each browser and is not fully authoritative/shared yet.
