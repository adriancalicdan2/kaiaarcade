# POSIBLE? — Island Adventure (v3 Expansion)

A vanilla-JavaScript, single-player Canvas RPG for the KAIA Arcade. It uses the cleaned island artwork, the five named POSIBLE? character sprite sheets, and the five transparent member icons in this repository. No game framework, external dependency, or paid service is required.

## Run locally

From the project root, run `python3 arcade/server.py` and open the local URL it prints, then choose **Island Adventure** on the homepage. A static host also works; `npm run build` copies `island-adventure/`, the required `public/` art, and `member-icons/` into `dist/`.

The game stores its version 3 save under `kaia-island-adventure-save` in LocalStorage (automatically migrating v1 and v2 saves). Use the in-game menu to export or import a validated JSON save, or reset progress.

## Key Features (v3)

- **Living Island & Biomes:** Explore 7 themed grass meadows with habitat-boosted icon spawns, Day / Sunset / Night atmosphere cycles (fireflies & rare odds at night, bonus coins at sunset), **Fast Travel** via the Island Map, and fellow KAIA explorers hanging out around the island with daily Friendship Cheers.
- **Tactical Guardian Battles:** Time your strike with `Space` in the gold sweet spot for a **1.35× Critical Star**, build your Star Gauge, and unleash each explorer's unique **Signature Skill** (`Starlight Aegis`, `Citrus Nova`, `Mirage Dash`, `Dragon Meteor`, `Encore Harmony`). Lotte Mode halves incoming monster damage.
- **Star Market:** Spend Star Coins on **Star Berry Smoothies**, **Shiny Star Charms**, **Mystery Icon Capsules**, **Starlight Sprint Boots**, and the **Guardian Star Amulet**.
- **Companion Pets:** Equip any discovered Normal, Shiny, or Legendary member icon to float alongside you on the island and grant passive speed, regen, attack, healing, or coin bonuses.
- **Starlight Icon Fusion:** Visit the **Mystery Monument** to fuse surplus duplicate copies (`5 Normal → 1 Shiny`, `3 Shiny → 1 Legendary`) of your chosen member icon.
- **Boss Tower Gauntlet:** Enter the **Challenge Portal** to battle 5 escalating Island Bosses (`Bramble Titan` through `Starlight Leviathan`) for Star Coin bounties and a guaranteed Shiny/Legendary prize.
- **1 MILLION Dance Studio:** Choose from 3 synthesized beat vibes (`POSIBLE? Pop`, `Sunset Groove`, `Electro Encore`) and 4 difficulties (`Easy`, `Normal`, `Hard`, `Encore`). Reach **8+ Combo** to summon the other 4 KAIA members as backup dancers, and **12+ Combo** for **FEVER TIME**!
- **HOME Lounge & KAIA Arcade Crossover:** Decorate your headquarters, unlock extra Jukebox melodies, and automatically earn crossover Trophies + Star Coins by playing any of the 11 KAIA Arcade mini-games.

## Development

`?debug=1` on `localhost` shows collision polygons, encounter zones, interaction radii, and coordinates. Run `npm test` for unit tests and `npm run build` to generate `dist/`.
