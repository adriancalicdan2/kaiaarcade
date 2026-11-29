# POSIBLE? · 2D game art

The five character sheets come from the supplied video's opening frames. The filenames describe each outfit in the opening lineup. The cloud placement and jump timing are editable in the Remotion composition.

## Game assets

The asset folder is `public/game-art/posible`. In Kaiaversity, its URL is `/game-art/posible/`.

- `characters/` contains one transparent PNG strip per outfit. Each strip has four 160 × 176 px cells. From left to right they show the front, left profile, left action, and right cheer poses.
- `stage.png` is the clean 1080 × 608 backdrop. Use `scene/` for separate sky, high cloud, cloud bank, and stepped platform layers. Position the cloud bank behind the platform so its lower edge stays covered.
- `ui/` contains the title, KAIA mark, Start button, hearts, and spark. Each has its own transparent background.
- `manifest.json` lists the image paths, cell order, foot pivot, layer placement, and ledge coordinates. Each ledge includes its left edge and ends just before its right edge.

For Canvas 2D, load a character sheet into `sheetImage`. Set `footX` and `footY` to the desired foot position. All four poses share the same pivot.

```js
const { width, height, pivotX, pivotY } = manifest.cell;
const column = manifest.poses.indexOf("profile-left");
ctx.imageSmoothingEnabled = false;
ctx.drawImage(
  sheetImage, column * width, 0, width, height,
  footX - pivotX, footY - pivotY, width, height
);
```

## Motion graphics

Open `preview.mp4` to watch the seven-second loop. To edit or render it, run the following from the project root.

```sh
cd motion/posible
npm ci
npm run studio
```

`npm run render` writes `preview.mp4` at 24 fps. `npm run poster` writes `preview.png`. The composition props `showTitle` and `showStart` toggle the opening graphics independently. The art paths in the manifest are relative to the asset folder, which both scripts use as the Remotion public directory.
