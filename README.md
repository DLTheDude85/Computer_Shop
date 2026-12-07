# Computer Shop

> Run your own computer store: stock the shelves, set prices, serve customers and hit the money goal in 30 days.

![Computer Shop screenshot](screenshot.webp)

**Play it live:** <https://devinleetech.com/games/computer-shop/index.html>  
Part of my [browser games collection](https://devinleetech.com/games.html) · Category: Strategy and simulation · Build level: Advanced (capstone)

## How to play

- Each **morning** buy stock from the supplier and set your prices, then press **Open shop**.
- During the **day** customers walk in, look for something they want and buy it if it is in stock and the price is fair.
- Charge too much and they walk out. Run out of stock and they leave unhappy, which lowers your star rating and brings fewer customers.
- In the **evening** the rent is paid. Spend your profit on upgrades and fancier products.
- Reach the money goal within 30 days to win. Space opens the shop, pauses or starts the next day; P pauses.

| Difficulty | Start cash | Money goal |
|---|---|---|
| Easy | $700 | $9,000 |
| Normal | $500 | $11,000 |
| Hard | $450 | $13,000 |

## Features

- 8 products across 4 lines (mice and printers up to monitors, laptops and gaming PCs) that you unlock with cash
- Five kinds of customer, daily market price changes and random events
- Upgrades: bigger shelves, extra cashier, advertising, shop makeover and a supplier deal
- Star rating that affects how many customers come
- Game saves itself every day with a **Continue** option, and 1x / 2x / 3x speed
- Best score per difficulty

## What I built and what it shows

- Built the biggest game in the collection: an **economy simulation** with supply, prices, demand, reputation, rent and upgrades all affecting each other.
- Combined a canvas shop scene with a normal HTML stock-and-upgrade screen underneath.
- Simulated customers as small state machines (walk in, browse, queue, buy or leave) with patience and queue limits.
- Added daily autosave, a game clock that can speed up, and a balanced difficulty curve.
- On a laptop or desktop the menus and buttons move into one side column so the play area can use most of the screen; on a phone held upright everything stacks.

## Tech

The shop scene is drawn on an HTML5 `<canvas>` at a fixed size and scaled to the screen. The stock and upgrade screens are normal HTML. Sounds are generated with the Web Audio API, so there are no image or audio files. It is a static site: no server, no build step and no external libraries, so it runs from any static host (I use GitHub and Cloudflare Pages).

## Files

```text
index.html  Page layout
style.css   All styling (light "tech store" theme)
script.js   Products, customers, upgrades, day cycle, drawing, UI, saving
```

## Run it on your own computer

Open `index.html` in a browser. Nothing else is needed. (Optional: run `python3 -m http.server 8000` in this folder and open <http://localhost:8000/index.html>.)

## Customising

`DIFFS` (cash, rent, goal), `PRODUCTS`, `UPS` (upgrades), `DAY_SECONDS` and `COST_RATIO` near the top of `script.js`. Each file starts with comments explaining how it is organised.

## Saved data

Preferences, scoreboard and the shop in progress (daily autosave), in `localStorage`. If the browser blocks storage (for example in private mode) the game still works, it just won't remember anything.

## Notes

- The **Back to Games** link in `index.html` points to `../../games.html`, the Games page of my website. If you run this folder on its own, change or remove that link.
- Works with mouse, touch and keyboard where the game allows it, on both phones and desktops.
