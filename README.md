# Voxelia

A 3D block-building sandbox game that runs in the browser. Mine, build, craft and explore infinite worlds on a tablet or a computer.

**Play:** https://tomvanoost.github.io/voxelia/ (after GitHub Pages is turned on)

## Features

- Survival and Creative modes, Normal or Flat worlds, seeds, several saved worlds
- Infinite terrain with biomes, caves, ores, villages, towers, pyramids, igloos and underground trial chambers
- Trial spawners with skeletons, spiders and breezes that drop rewards when you beat them
- Crafting with a 2×2 grid in your inventory and a 3×3 grid at a Crafting Table
- Iron armor, tools, the mace (more damage the further you fall), buckets and flowing water
- Torches and lamps that light up the world, a day and night cycle, a Full Bright option
- Touch controls (joystick, look, tap to place, hold to break) and mouse and keyboard
- Online multiplayer with Firebase: host a world, share the invite code, see each other build, and chat

## Furnace

Craft a furnace from 8 cobblestone (3×3, at a Crafting Table) and place it. Right click it: the top slot takes what to smelt or cook (sand, cobblestone, raw meat, logs, ores…), the bottom slot takes fuel (coal, logs, planks, sticks…). One item takes 5 seconds.

## Server plugins

The owner of an online world can add plugins in **Server settings → Plugins**.

**SMP Pack** protects its spawn island and AFK room (only the owner and operators can build there, no PvP, no monsters) and adds a scoreboard (money, shards, kills, deaths), a hidden spawn island with crate chests and AFK / RTP NPCs, and these chat commands:

| Command | What it does |
| --- | --- |
| `/shop` | Buy items with money |
| `/sell` | Sell items for money |
| `/afk` | Go to the hidden AFK room: 1 shard every minute |
| `/shard shop` | Netherite armor and tools, diamonds, crate keys |
| `/crates` | Open common, rare, epic and legendary crate keys |
| `/rtp` | Random teleport 20,000–200,000 blocks from spawn |
| `/spawn` | Back to spawn |
| `/sethome name`, `/home name`, `/homes`, `/delhome name` | Up to 5 homes |
| `/bal` | Your money and shards |

## Install as an app

Open the game in Chrome or Edge and click **Install Voxelia as an app** on the title screen (on iPad: Share → Add to Home Screen). The app opens fullscreen and works offline. In fullscreen the game locks the keyboard, so Ctrl+W can't close it and the mouse stays on the game's screen; hold Esc to leave fullscreen.

## Controls

| Action | Touch | Mouse and keyboard |
| --- | --- | --- |
| Move | Left thumb joystick | W A S D |
| Look | Drag with right thumb | Move the mouse |
| Place / use | Tap | Right click |
| Break / attack | Hold | Left click (one click breaks in Creative, hold in Survival) |
| Jump (double-tap to fly in Creative) | Jump button | Space |
| Sneak / fly down | Sneak button | Shift |
| Inventory | ⋯ on the hotbar | E |
| Camera view | Camera button | V |
| Chat (online worlds) | Chat button | T or Enter |
| Pause | Pause button | Esc |

## Files

| File | What it does |
| --- | --- |
| `index.html` | The page: menus, HUD and touch controls |
| `style.css` | All styles |
| `js/three.min.js` | three.js r157, the 3D library |
| `js/core.js` | Noise, textures, blocks, items and recipes |
| `js/world.js` | Terrain and structure generation, chunk meshing, lighting |
| `js/entities.js` | Physics, creatures, projectiles, dropped items |
| `js/game.js` | Game loop, controls, inventory, saving |
| `js/firebase-config.js` | Firebase project settings (public, protected by the database rules) |
| `js/net.js` | Firebase connection: sign-in, world data, block changes, players, chat |
| `js/multiplayer.js` | Hosting and joining, other players, chat, invite codes, hits, shared drops |
| `js/plugin_smp.js` | SMP Pack server plugin |
| `js/app.js` | Install button, offline cache, fullscreen and keyboard lock, leave-page check |
| `sw.js`, `manifest.webmanifest`, `icons/` | Web app files: offline cache, app name and icons |
| `database.rules.json` | Firebase security rules |

Run it locally by opening `index.html` in a browser. Worlds are saved in the browser's local storage.

## Multiplayer

Open **Multiplayer** on the title screen. **Create Online World** hosts a new world; the invite code is shown in chat and in the pause menu. Friends enter the code, or the server's address (it looks like an IP, e.g. `77.231.50.167`), under **Join**. The owner can make a server public in **Server settings** (pause menu) so it shows up under **Public servers**, pick the game mode for players, and make players operators. Only the owner and operators can switch their own game mode. Block changes, player positions, chat, player-vs-player hits and dropped items are synced through Firebase Realtime Database. Creatures and the time of day are still simulated separately on each player's device. The security rules are in `database.rules.json`; paste them into Firebase → Realtime Database → Rules after every change.

Multiplayer needs the game to run from a website such as GitHub Pages; the claude.ai preview blocks online connections.
