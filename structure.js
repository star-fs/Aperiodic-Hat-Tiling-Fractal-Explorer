/**
 * Hidden-structure modes: mirrored hats, "find my twin" and tile morphing.
 *
 * Twins and morphing need to know how neighbouring hats fit together, so they
 * work on an explicit list (a "patch") of the hats around the view, pulled
 * out of the supertile tree. Loaded before app.js; everything here runs only
 * once app.js has set up.
 */

const PATCH_LIMIT = 60000; // most hats worth listing one by one
const HAT_ANGLE = 60;      // Tile(a, b) angle of the hat itself
const MIRROR_COLOR = '#facc15', PLAIN_COLOR = '#1e3a5f';

const hidden = {
    angle: HAT_ANGLE,
    twin: false,
    rings: 1,
    ref: null,     // the clicked hat
    pattern: null, // its neighbourhood, in its own coordinates
    patch: null,
    shown: null,   // what the last frame drew, for hit testing
    tooMany: false, // too many hats in view to list
    shaded: false,  // mirrored mode is shading patches, not drawing hats
    found: 0,       // copies of the pattern in the last search
    play: null,     // morph animation timer
    playStep: -1,
};

// ---- Tile(a, b) ----

// The hat's outline with its double-length edge split in two, so that every
// edge is either an "a" edge (length 1) or a "b" edge (length sqrt 3).
let outline14 = null;
function hatOutline14() {
    if (!outline14) {
        outline14 = [...HAT_OUTLINE];
        outline14.splice(3, 0, hatScl2(hatAdd2(HAT_OUTLINE[2], HAT_OUTLINE[3]), 0.5));
    }
    return outline14;
}

function polygonArea(pts) {
    let a = 0;
    pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length];
        a += p[0] * q[1] - q[0] * p[1];
    });
    return Math.abs(a / 2);
}

// Outline of Tile(a, b) with a = 2 cos(angle), b = 2 sin(angle), scaled to the
// hat's area. 60 degrees is the hat itself.
function tileOutline(angle) {
    const v = hatOutline14();
    if (angle === HAT_ANGLE) return v;
    const t = angle * Math.PI / 180, ka = 2 * Math.cos(t), kb = 2 * Math.sin(t) / SQRT3;
    const out = [[0, 0]];
    for (let i = 0; i + 1 < v.length; i++) {
        const e = hatSub2(v[i + 1], v[i]);
        out.push(hatAdd2(out[i], hatScl2(e, Math.hypot(...e) < 1.5 ? ka : kb)));
    }
    const k = Math.sqrt(polygonArea(v) / polygonArea(out));
    return out.map(p => hatScl2(p, k));
}

// ---- Hats as a list ----

// A hat maps its own coordinates to the tree's: (a u + b v + x, d u + e v + y).
function hatPoint(h, [u, v]) { return [h.a * u + h.b * v + h.x, h.d * u + h.e * v + h.y]; }

// Every hat whose bounding circle passes keep(x, y, r), or null past `limit`.
// colorLevel picks the lineage shading, as in the renderer.
function collectHats(level, keep, limit, colorLevel = level - 1) {
    const hats = [];
    const visit = (g, lv, color, T) => {
        if (hats.length > limit) return;
        if (!keep(T[0] * g.mx + T[1] * g.my + T[2], T[3] * g.mx + T[4] * g.my + T[5], g.r)) return;
        if (lv < 0) {
            hats.push({ a: T[0], b: T[1], x: T[2], d: T[3], e: T[4], y: T[5], mirrored: g === H1_HAT, color });
            return;
        }
        const n = g.children.length, recolor = lv > colorLevel;
        g.children.forEach(({ T: C, geom }, i) =>
            visit(geom, lv - 1, recolor ? childColor(color, i, n, level - lv + 1) : color, hatMul(T, C)));
    };
    LEVELS[level].root.children.forEach(({ T, geom }, tag) => visit(geom, level - 1, LINEAGE_HSL[tag], T));
    return hats.length > limit ? null : hats;
}

// Integer hex-grid coordinates of a tree point, seen from hat `ref`. Every
// hat corner in the tiling lands exactly on this grid.
function gridFrame(ref) {
    const det = ref.a * ref.e - ref.b * ref.d;
    return ([px, py]) => {
        const x = px - ref.x, y = py - ref.y;
        const u = (ref.e * x - ref.b * y) / det, v = (ref.a * y - ref.d * x) / det;
        const j = v / HAT_HR3;
        return `${Math.round(u - j / 2)},${Math.round(j)}`;
    };
}

// Which hats meet at each corner: key -> [hat index, corner index, ...].
function cornerMap(hats, grid) {
    const map = new Map();
    hats.forEach((h, i) => hatOutline14().forEach((p, k) => {
        const key = grid(hatPoint(h, p));
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(i, k);
    }));
    return map;
}

// Two corners and the handedness fix a hat's placement exactly.
function placeKey(grid, p0, p1, mirrored) { return `${grid(p0)};${grid(p1)};${mirrored ? 1 : 0}`; }

// ---- Find my twin ----

// The clicked hat plus `rings` layers of hats touching it, written in the
// clicked hat's own coordinates so it can be looked for anywhere.
function patternFor(level, ref, rings) {
    const [cx, cy] = hatPoint(ref, [1, 0]);
    const reach = (rings + 1) * 4;
    const near = collectHats(level, (x, y, r) => Math.hypot(x - cx, y - cy) < r + reach, PATCH_LIMIT);
    const grid = gridFrame(ref), corners = cornerMap(near, grid);
    const [o, p] = hatOutline14();
    const want = placeKey(grid, hatPoint(ref, o), hatPoint(ref, p), ref.mirrored);
    const start = near.findIndex(h => placeKey(grid, hatPoint(h, o), hatPoint(h, p), h.mirrored) === want);
    const found = new Set([start]);
    let front = [start];
    for (let ring = 0; ring < rings; ring++) {
        const next = [];
        for (const i of front) {
            for (const q of hatOutline14()) {
                const at = corners.get(grid(hatPoint(near[i], q)));
                for (let n = 0; n < at.length; n += 2) {
                    if (!found.has(at[n])) { found.add(at[n]); next.push(at[n]); }
                }
            }
        }
        front = next;
    }
    const det = ref.a * ref.e - ref.b * ref.d;
    const local = ([px, py]) => {
        const x = px - ref.x, y = py - ref.y;
        return [(ref.e * x - ref.b * y) / det, (ref.a * y - ref.d * x) / det];
    };
    const parts = [...found].map(i => ({
        p0: local(hatPoint(near[i], o)), p1: local(hatPoint(near[i], p)), mirrored: near[i].mirrored
    }));
    const span = Math.max(...parts.map(q => Math.hypot(q.p0[0], q.p0[1]))) / 2 + 4;
    return { parts, span, handed: ref.mirrored };
}

// Indices of the hats that head a copy of the pattern, and of all hats in them.
function findTwins(hats, pattern, inCrop) {
    const empty = { heads: [], members: new Set() };
    if (!hats.length) return empty;
    const grid = gridFrame(hats[0]), [o, p] = hatOutline14();
    const at = new Map();
    hats.forEach((h, i) => at.set(placeKey(grid, hatPoint(h, o), hatPoint(h, p), h.mirrored), i));
    const { heads, members } = empty;
    hats.forEach((h, i) => {
        if (h.mirrored !== pattern.handed || !inCrop(h)) return;
        const copy = [];
        for (const q of pattern.parts) {
            const j = at.get(placeKey(grid, hatPoint(h, q.p0), hatPoint(h, q.p1), q.mirrored));
            if (j === undefined) return;
            copy.push(j);
        }
        heads.push(i);
        copy.forEach(j => members.add(j));
    });
    return empty;
}

// ---- Morphing ----

// How to rebuild the patch for another Tile(a, b): a walk from hat to touching
// hat, noting which corner of one sits on which corner of the other. Those
// pairings are the same for every member of the family.
function linkPatch(hats, start) {
    const grid = gridFrame(hats[start]), corners = cornerMap(hats, grid);
    const seen = new Uint8Array(hats.length), order = [];
    const seeds = [start, ...hats.keys()];
    for (const seed of seeds) {
        if (seen[seed]) continue;
        seen[seed] = 1;
        let head = order.length;
        order.push([seed, -1, 0, 0]);
        for (; head < order.length; head++) {
            const i = order[head][0];
            hatOutline14().forEach((q, k) => {
                const at = corners.get(grid(hatPoint(hats[i], q)));
                for (let n = 0; n < at.length; n += 2) {
                    const j = at[n];
                    if (!seen[j]) { seen[j] = 1; order.push([j, i, k, at[n + 1]]); }
                }
            });
        }
    }
    return order;
}

// Where each hat's origin goes when every hat takes the given outline.
function morphOrigins(hats, order, outline) {
    const out = new Array(hats.length), v = hatOutline14();
    const turn = (h, [u, w]) => [h.a * u + h.b * w, h.d * u + h.e * w];
    for (const [i, from, k, m] of order) {
        const h = hats[i];
        if (from < 0) { // hold the middle of a seed hat still
            const mean = list => list.reduce((s, p) => hatAdd2(s, hatScl2(p, 1 / list.length)), [0, 0]);
            out[i] = hatAdd2([h.x, h.y], turn(h, hatSub2(mean(v), mean(outline))));
        } else {
            out[i] = hatSub2(hatAdd2(out[from], turn(hats[from], outline[k])), turn(h, outline[m]));
        }
    }
    return out;
}
