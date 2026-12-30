# Hat Tiling — Fractal Boundary Explorer

![The whole level-6 supertile, its branches shaded three levels deep](screenshot.png)

*Level 6 with a 1682 × 1682 crop (the view the app opens with), colored by
lineage at depth 3.*

A standalone tool for finding and playing with a fractal-like artifact
that shows up in the main Game of Life app's aperiodic "hat" grid at
certain width/height values.

(Claude says:)
At certain width/height values, cropping reveals a large, jagged,
self-similar region with no tiles fit in — visually reminiscent of a
Julia or Mandelbrot set boundary. That's not a bug in the crop logic; it's
an inherent property of the supertile's shape, and this tool exists to
let you find, measure, and play with it directly rather than stumbling
onto it by trial and error on specific width/height numbers.

## Playing it

https://star-fs.github.io/Aperiodic-Hat-Tiling-Fractal-Explorer/

## Running it

No build step, no server required for local use — just open
`index.html` in a browser (or serve the folder with any static file
server, e.g. `python3 -m http.server`).

## Using the app

The app opens at level **L6** with a **1682 × 1682** crop. That is past L6's
edge of 1194, so the whole supertile fits inside the crop window and you can
see its complete notched outline. (The main app would use L7 for a grid this
size.) Set **Lineage depth** to 3 to get the picture above.

The sidebar is ordered top-to-bottom the way you'll actually use it:

1. **Controls** — how to move around the canvas: drag to pan, scroll to
   zoom at the cursor, and **Fit view** to snap the camera back to the
   current crop window. Do this any time you feel lost after
   zooming/panning. **Export image** saves the view as a PNG, at screen
   size or 2× or 4× larger. **Copy share link** copies a link that
   reopens the same level, crop, offset, colors, morph shape, picked
   twin, pan and zoom.
2. **Level** — pick how many rounds of substitution to grow the
   underlying supertile through (see [The math](#the-math) below), from
   L1 (25 tiles) to L12 (about 38.6 billion). Every level opens
   immediately, because tiles are only worked out as they're drawn (see
   [How it stays fast](#how-it-stays-fast)). The readout under the
   buttons shows the current level's *edge* — the largest crop size
   (`Nmax`) the main app would use this level for.
3. **Crop Window** — sets the width/height (in tile units) of the
   axis-aligned box used to crop the supertile down to a finite grid.
   Check **Lock width = height** to move both together. **Jump to this
   level's edge** snaps the crop straight to that level's `Nmax` — the
   single most reliable way to land on the fractal artifact.
4. **Crop Center Offset** — pans the crop window's *center* within the
   raw supertile (independent of the pan/zoom camera). The interesting
   notch structure isn't only at the origin — offsetting the center lets
   you find other bites out of the boundary. **Center = origin** resets it.
5. **Animate** — press **Play sweep** to continuously resize the crop
   window between **Sweep min/max**, so you can watch the notches
   appear and disappear in real time instead of hunting for them one
   value at a time. The limits start at half of the level's `Nmax` and
   `Nmax` itself, and reset when you change level. The sweep sets the
   crop's longer side and keeps its proportions. **Step / tick** sets
   each jump as a percentage of the sweep range (at least one tile);
   **Tick (ms)** controls how fast.
6. **Rendering** — four ways to look at the same data:
   - *Lineage*: colors each tile by which of the top-level supertile's
     10 branches it descended from. This is the most explanatory view —
     it makes the recursive substitution structure directly visible.
     **Lineage depth** goes further down the tree: at depth 2 each of
     those branches is split into its own children, at depth 3 their
     children, and so on down to single hats. Each branch is a shade of its
     parent's color, so the 10 families stay recognizable. Branches too
     small to see keep their parent's color until you zoom in.
   - *Radial gradient*: colors by distance from the crop center.
   - *Solid*: no coloring, useful when you just want to see the raw
     silhouette.
   - *Mirrored hats*: picks out the flipped copies the hat can't do
     without. Zoomed so far out that there are over 100,000 to draw, or
     while the view is moving, patches are shaded by their share of them.

   **Fast mode** always draws the coarser patches normally used only
   while the view is moving.
7. **Hidden structure** — start with the **Show me** buttons, which set up
   a view for each feature. A line over the canvas says what to do next.
   With **Zoom in automatically** ticked, turning on twins while hats are
   too small to see zooms in for you. Morphing zooms in only if the view
   takes more than 60,000 hats, and then just enough to get down to that.
   - **Find my twin**: tick it and click a hat. Every copy of that hat
     with the same neighbors, out to the chosen number of rings, stays lit;
     a white dot marks the matching hat in each. Add rings and watch the
     copies thin out. It searches the hats around the view, up to 60,000.
   - **Morph the tile**: the hat is Tile(1, √3) in a family Tile(a, b) set
     by two edge lengths. The slider changes them while the tiles stay
     joined the same way, turning about the middle of the view. Up to
     60,000 hats are morphed: the whole crop if it is no bigger than that,
     otherwise the part around the view, which follows as you pan. The
     crop's box turns with the tiles. A preview shows
     one tile with its two edge lengths colored, and **Play** runs through
     the family. The ends (comet, chevron) can also tile periodically, and
     Tile(1, 1) is the basis of the "spectre".
8. **Diagnostics** — live numbers backing everything above: the raw
   supertile's bounding box and `Nmax`, the current crop's tile count,
   and its *coverage* — how much of the crop is covered by tiles.

### Fastest path to the artifact

The opening view already shows the whole outline. To see it cropped as the
main app would, click **Jump to this level's edge**, then **Fit view**. Try
the same on L3 (coarse) and L6 (fine detail, the case that motivated the
tool) to see the same structure at two different scales.

## Purpose

The main app's hat-tiling grid (`setupHatGrid` in its `app.js`) is not built
cell-by-cell like a square or hex grid. Instead it:

1. Grows one enormous recursively-substituted "supertile" through a
   chosen number of substitution rounds (the **level**).
2. Crops that supertile down to the requested width/height with a plain
   axis-aligned box test (`Math.abs(x) < width/2 && Math.abs(y) < height/2`).

At certain width/height values, this crop reveals a large, jagged,
self-similar region with no tiles in it — visually reminiscent of a
Julia or Mandelbrot set boundary. That's not a bug in the crop logic; it's
an inherent property of the supertile's shape, and this tool exists to
let you find, measure, and play with it directly rather than stumbling
onto it by trial and error on specific width/height numbers.

## The math

### Why the boundary looks fractal

The hat tiling is a **substitution tiling**: start from four small seed
shapes (`H`, `T`, `P`, `F`), and repeatedly replace each one with a
larger cluster built out of smaller copies of the same four shapes
(`hatConstructPatch` + `hatConstructMetatiles` in `app.js`). After
`level` rounds, the single top-level `H` "supertile" is a huge polygon —
the aggregate outline of everything nested inside it.

Supertiles built this way are the same kind of object as the classic
[rep-tile](https://en.wikipedia.org/wiki/Rep-tile) and
[substitution tiling](https://en.wikipedia.org/wiki/Substitution_tiling)
constructions: their boundary is **self-similar and non-convex by
construction**, because it's assembled from smaller copies of the same
irregular boundary shape at every recursive step. It's the same
mechanism that gives fractal curves like the Gosper island or twindragon
boundary their jagged look — just applied to an aperiodic monotile
instead of a single repeating shape.

Cropping that supertile with a plain rectangle doesn't respect this
outline at all. Wherever the rectangle's edge happens to fall inside one
of the outline's concave "bays" instead of its solid interior, an entire
branch of the recursive structure gets excluded — and because the
boundary is self-similar, those missing branches look like smaller
copies of the same jagged shape, at every scale. That's the "Julia/
Mandelbrot" resemblance: not a coincidence, but the generic look of a
substitution boundary intersected with an unrelated straight edge.

### Why specific sizes trigger it

`setupHatGrid` doesn't rebuild the supertile for every width/height —
that would be far too slow. Instead it picks the **smallest level**
whose raw (uncropped) bounding box is big enough to cover the request:

```
targetSpan = 1.35 * max(width, height) * scale
```

grow `level` until `min(rawWidth, rawHeight) >= targetSpan`, then stop.

Because the supertile grows about ×2.62 in linear size with each level, this "smallest sufficient level" check
creates **sharp size brackets**: a wide range of width/height values all
reuse the exact same raw supertile (just cropped differently), until the
requested size exceeds what that level can cover, at which point the
level jumps up to one with an enormously larger raw patch — and the
crop suddenly has so much headroom that it sits entirely inside the
solid interior, hiding the notches again.

For a given level, the crop is "safe" (fully inside the solid interior)
for small width/height, and only starts grazing the notched edge as it
approaches that level's own limit:

```
Nmax(level) = floor(rawMinDim(level) / (1.35 * scale))
```

This reproduces the numbers from the original report: at `scale = 20`,
level 6's raw patch has `minDim = 32250.8px`, giving
`Nmax = floor(32250.8 / 27) = 1194`. The holes don't appear suddenly
there: at level 6, coverage slides from 100% at about size 600 to 96%
at 835 and 77.5% at 1194. Only the disappearance is sudden, at 1195,
where the main app switches to the much larger level 7 patch.

### Reading the diagnostics panel

- **raw bbox / raw minDim** — the uncropped supertile's bounding box at
  the current level. `minDim` is what the level-selection loop in the
  main app actually checks against.
- **level Nmax** — this level's own edge, computed with the formula
  above. Feeds the "Jump to this level's edge" button.
- **coverage** — hat area ÷ crop area, using the number of tiles whose
  center is inside the crop. Well under 100% means the crop reaches past
  the supertile's boundary. Very small crops wobble around 100%, because
  tiles are kept or dropped whole at the crop's edge. The tile count is
  exact for crops up to 8,000 wide; for larger ones on deep levels it is
  a close estimate, marked `~`.

## How it stays fast

A level is never expanded into a list of tiles. Each level is just four
shapes whose children point at the previous level's four, and every
shape stores its tile count and a bounding circle.

- **Drawing** walks down from the top, skips branches that are off-screen
  or outside the crop, and stops once shapes are a few pixels across.
  Zoomed out, you're seeing small `H`/`T`/`P`/`F` patches; zoom in and
  they become individual hats. The status bar says which. A coarser
  version is drawn while the view is moving.
- **Counting** adds a whole branch at once when it's entirely inside the
  crop, so only branches along the crop's edge are opened up.
