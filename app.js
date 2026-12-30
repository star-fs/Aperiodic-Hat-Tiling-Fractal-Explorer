/**
 * Hat Tiling — Fractal Boundary Explorer
 *
 * The main Game-of-Life app builds its "hat" grid by growing one huge
 * recursively-substituted supertile to whatever level is big enough to
 * cover the requested width/height, then cropping it with a plain
 * axis-aligned box test. Substitution supertiles have self-similar,
 * non-convex outlines (a hallmark of substitution/rep-tile systems) — so
 * whenever the crop edge lands in one of those notches instead of the
 * solid interior, the result is a jagged, fractal-looking "missing tile"
 * region. This tool exposes level, crop size, and crop center directly as
 * playable controls so that mechanism can be explored and pushed on.
 */

// ---- Geometry (ported from the main app's hat construction) ----

const SQRT3 = Math.sqrt(3);
const HAT_HR3 = SQRT3 / 2;
const HAT_IDENT = [1, 0, 0, 0, 1, 0];

function hatHexPt(x, y) { return [x + 0.5 * y, HAT_HR3 * y]; }
function hatAdd2(a, b) { return [a[0] + b[0], a[1] + b[1]]; }
function hatSub2(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
function hatScl2(a, s) { return [a[0] * s, a[1] * s]; }
function hatIntersect(p1, q1, p2, q2) {
    const d = (q2[1] - p2[1]) * (q1[0] - p1[0]) - (q2[0] - p2[0]) * (q1[1] - p1[1]);
    const uA = ((q2[0] - p2[0]) * (p1[1] - p2[1]) - (q2[1] - p2[1]) * (p1[0] - p2[0])) / d;
    return [p1[0] + uA * (q1[0] - p1[0]), p1[1] + uA * (q1[1] - p1[1])];
}
function hatInv(T) {
    const det = T[0] * T[4] - T[1] * T[3];
    return [T[4] / det, -T[1] / det, (T[1] * T[5] - T[2] * T[4]) / det,
            -T[3] / det, T[0] / det, (T[2] * T[3] - T[0] * T[5]) / det];
}
function hatMul(A, B) {
    return [
        A[0] * B[0] + A[1] * B[3], A[0] * B[1] + A[1] * B[4], A[0] * B[2] + A[1] * B[5] + A[2],
        A[3] * B[0] + A[4] * B[3], A[3] * B[1] + A[4] * B[4], A[3] * B[2] + A[4] * B[5] + A[5]
    ];
}
function hatTrot(a) { return [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0]; }
function hatTtrans(p) { return [1, 0, p[0], 0, 1, p[1]]; }
function hatRotAbout(p, ang) { return hatMul(hatTtrans(p), hatMul(hatTrot(ang), hatTtrans([-p[0], -p[1]]))); }
function hatTransPt(M, P) { return [M[0] * P[0] + M[1] * P[1] + M[2], M[3] * P[0] + M[4] * P[1] + M[5]]; }
function hatMatchSeg(p, q) { return [q[0] - p[0], p[1] - q[1], p[0], q[1] - p[1], q[0] - p[0], p[1]]; }
function hatMatchTwo(p1, q1, p2, q2) { return hatMul(hatMatchSeg(p2, q2), hatInv(hatMatchSeg(p1, q1))); }

class HatGeom {
    constructor(shape) { this.shape = shape; this.width = 1; this.children = []; }
    addChild(T, geom) { this.children.push({ T, geom }); }
    evalChild(n, i) { return hatTransPt(this.children[n].T, this.children[n].geom.shape[i]); }
    recentre() {
        let tr = [0, 0];
        this.shape.forEach(p => { tr = hatAdd2(tr, p); });
        tr = hatScl2(tr, -1 / this.shape.length);
        this.shape = this.shape.map(p => hatAdd2(p, tr));
        const M = hatTtrans(tr);
        for (const ch of this.children) ch.T = hatMul(M, ch.T);
    }
}

const HAT_OUTLINE = [
    hatHexPt(0, 0), hatHexPt(-1, -1), hatHexPt(0, -2), hatHexPt(2, -2),
    hatHexPt(2, -1), hatHexPt(4, -2), hatHexPt(5, -1), hatHexPt(4, 0),
    hatHexPt(3, 0), hatHexPt(2, 2), hatHexPt(0, 3), hatHexPt(0, 2),
    hatHexPt(-1, 2)
];
const H1_HAT = new HatGeom(HAT_OUTLINE);
const H_HAT = new HatGeom(HAT_OUTLINE);
const T_HAT = new HatGeom(HAT_OUTLINE);
const P_HAT = new HatGeom(HAT_OUTLINE);
const F_HAT = new HatGeom(HAT_OUTLINE);

const HAT_H_INIT = (function () {
    const outline = [[0, 0], [4, 0], [4.5, HAT_HR3], [2.5, 5 * HAT_HR3], [1.5, 5 * HAT_HR3], [-0.5, HAT_HR3]];
    const meta = new HatGeom(outline); meta.width = 2;
    meta.addChild(hatMatchTwo(HAT_OUTLINE[5], HAT_OUTLINE[7], outline[5], outline[0]), H_HAT);
    meta.addChild(hatMatchTwo(HAT_OUTLINE[9], HAT_OUTLINE[11], outline[1], outline[2]), H_HAT);
    meta.addChild(hatMatchTwo(HAT_OUTLINE[5], HAT_OUTLINE[7], outline[3], outline[4]), H_HAT);
    meta.addChild(hatMul(hatTtrans([2.5, HAT_HR3]), hatMul([-0.5, -HAT_HR3, 0, HAT_HR3, -0.5, 0], [0.5, 0, 0, 0, -0.5, 0])), H1_HAT);
    return meta;
}());
const HAT_T_INIT = (function () {
    const outline = [[0, 0], [3, 0], [1.5, 3 * HAT_HR3]];
    const meta = new HatGeom(outline); meta.width = 2;
    meta.addChild([0.5, 0, 0.5, 0, 0.5, HAT_HR3], T_HAT);
    return meta;
}());
const HAT_P_INIT = (function () {
    const outline = [[0, 0], [4, 0], [3, 2 * HAT_HR3], [-1, 2 * HAT_HR3]];
    const meta = new HatGeom(outline); meta.width = 2;
    meta.addChild([0.5, 0, 1.5, 0, 0.5, HAT_HR3], P_HAT);
    meta.addChild(hatMul(hatTtrans([0, 2 * HAT_HR3]), hatMul([0.5, HAT_HR3, 0, -HAT_HR3, 0.5, 0], [0.5, 0, 0, 0, 0.5, 0])), P_HAT);
    return meta;
}());
const HAT_F_INIT = (function () {
    const outline = [[0, 0], [3, 0], [3.5, HAT_HR3], [3, 2 * HAT_HR3], [-1, 2 * HAT_HR3]];
    const meta = new HatGeom(outline); meta.width = 2;
    meta.addChild([0.5, 0, 1.5, 0, 0.5, HAT_HR3], F_HAT);
    meta.addChild(hatMul(hatTtrans([0, 2 * HAT_HR3]), hatMul([0.5, HAT_HR3, 0, -HAT_HR3, 0.5, 0], [0.5, 0, 0, 0, 0.5, 0])), F_HAT);
    return meta;
}());

function hatConstructPatch(H, T, P, F) {
    const rules = [
        ['H'],
        [0, 0, 'P', 2], [1, 0, 'H', 2], [2, 0, 'P', 2], [3, 0, 'H', 2], [4, 4, 'P', 2],
        [0, 4, 'F', 3], [2, 4, 'F', 3], [4, 1, 3, 2, 'F', 0], [8, 3, 'H', 0], [9, 2, 'P', 0],
        [10, 2, 'H', 0], [11, 4, 'P', 2], [12, 0, 'H', 2], [13, 0, 'F', 3], [14, 2, 'F', 1],
        [15, 3, 'H', 4], [8, 2, 'F', 1], [17, 3, 'H', 0], [18, 2, 'P', 0], [19, 2, 'H', 2],
        [20, 4, 'F', 3], [20, 0, 'P', 2], [22, 0, 'H', 2], [23, 4, 'F', 3], [23, 0, 'F', 3],
        [16, 0, 'P', 2], [9, 4, 0, 2, 'T', 2], [4, 0, 'F', 3]
    ];
    const ret = new HatGeom([]);
    ret.width = H.width;
    const shapes = { H, T, P, F };
    for (const r of rules) {
        if (r.length === 1) {
            ret.addChild(HAT_IDENT, shapes[r[0]]);
        } else if (r.length === 4) {
            const poly = ret.children[r[0]].geom.shape;
            const RT = ret.children[r[0]].T;
            const P0 = hatTransPt(RT, poly[(r[1] + 1) % poly.length]);
            const Q0 = hatTransPt(RT, poly[r[1]]);
            const nshp = shapes[r[2]], npoly = nshp.shape;
            ret.addChild(hatMatchTwo(npoly[r[3]], npoly[(r[3] + 1) % npoly.length], P0, Q0), nshp);
        } else {
            const chP = ret.children[r[0]], chQ = ret.children[r[2]];
            const P0 = hatTransPt(chQ.T, chQ.geom.shape[r[3]]);
            const Q0 = hatTransPt(chP.T, chP.geom.shape[r[1]]);
            const nshp = shapes[r[4]], npoly = nshp.shape;
            ret.addChild(hatMatchTwo(npoly[r[5]], npoly[(r[5] + 1) % npoly.length], P0, Q0), nshp);
        }
    }
    return ret;
}

function hatConstructMetatiles(patch) {
    const bps1 = patch.evalChild(8, 2);
    const bps2 = patch.evalChild(21, 2);
    const rbps = hatTransPt(hatRotAbout(bps1, -2.0 * Math.PI / 3.0), bps2);
    const p72 = patch.evalChild(7, 2);
    const p252 = patch.evalChild(25, 2);
    const llc = hatIntersect(bps1, rbps, patch.evalChild(6, 2), p72);
    let w = hatSub2(patch.evalChild(6, 2), llc);

    const newHOutline = [llc, bps1];
    w = hatTransPt(hatTrot(-Math.PI / 3), w);
    newHOutline.push(hatAdd2(newHOutline[1], w));
    newHOutline.push(patch.evalChild(14, 2));
    w = hatTransPt(hatTrot(-Math.PI / 3), w);
    newHOutline.push(hatSub2(newHOutline[3], w));
    newHOutline.push(patch.evalChild(6, 2));
    const newH = new HatGeom(newHOutline); newH.width = patch.width * 2;
    for (const ch of [0, 9, 16, 27, 26, 6, 1, 8, 10, 15]) newH.addChild(patch.children[ch].T, patch.children[ch].geom);

    const newPOutline = [p72, hatAdd2(p72, hatSub2(bps1, llc)), bps1, llc];
    const newP = new HatGeom(newPOutline); newP.width = patch.width * 2;
    for (const ch of [7, 2, 3, 4, 28]) newP.addChild(patch.children[ch].T, patch.children[ch].geom);

    const newFOutline = [bps2, patch.evalChild(24, 2), patch.evalChild(25, 0), p252, hatAdd2(p252, hatSub2(llc, bps1))];
    const newF = new HatGeom(newFOutline); newF.width = patch.width * 2;
    for (const ch of [21, 20, 22, 23, 24, 25]) newF.addChild(patch.children[ch].T, patch.children[ch].geom);

    const AAA = newHOutline[2];
    const BBB = hatAdd2(newHOutline[1], hatSub2(newHOutline[4], newHOutline[5]));
    const CCC = hatTransPt(hatRotAbout(BBB, -Math.PI / 3), AAA);
    const newT = new HatGeom([BBB, CCC, AAA]); newT.width = patch.width * 2;
    newT.addChild(patch.children[11].T, patch.children[11].geom);

    newH.recentre(); newP.recentre(); newF.recentre(); newT.recentre();
    return [newH, newT, newP, newF];
}

// ---- Supertile tree ----
//
// A supertile is stored as a small shared graph, not a list of hats: every
// level holds just four shapes (H, T, P, F) whose children point at the
// previous level's four. Each shape knows its hat count and a bounding
// circle, so whole branches can be drawn, skipped or counted at once.

const SCALE = 20;
const MAX_LEVEL = 12;
const LEAF_SCALE = 0.5; // hats are placed at half the size of HAT_OUTLINE

function convexHull(points) {
    const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = list => {
        const h = [];
        for (const p of list) {
            while (h.length > 1) {
                const a = h[h.length - 2], b = h[h.length - 1];
                if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
                h.pop();
            }
            h.push(p);
        }
        h.pop();
        return h;
    };
    return half(pts).concat(half(pts.reverse()));
}

function boxOf(points) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of points) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    return { minX, maxX, minY, maxY };
}

// Adds: hull (exact, in the shape's own coordinates), count (hats inside),
// mx/my (circle centre) and r (circle radius, in tree-wide units).
function annotate(geom) {
    if (geom.count) return;
    if (!geom.children.length) {
        geom.hull = convexHull(geom.shape);
        geom.count = 1;
        geom.mirrored = geom === H1_HAT ? 1 : 0;
        // Hats are cropped by the mean of their vertices, so centre on that.
        geom.mx = geom.shape.reduce((s, p) => s + p[0], 0) / geom.shape.length;
        geom.my = geom.shape.reduce((s, p) => s + p[1], 0) / geom.shape.length;
    } else {
        const pts = [];
        geom.count = 0;
        geom.mirrored = 0;
        for (const ch of geom.children) {
            annotate(ch.geom);
            geom.count += ch.geom.count;
            geom.mirrored += ch.geom.mirrored;
            for (const p of ch.geom.hull) pts.push(hatTransPt(ch.T, p));
        }
        geom.hull = convexHull(pts);
        const b = boxOf(geom.hull);
        geom.mx = (b.minX + b.maxX) / 2;
        geom.my = (b.minY + b.maxY) / 2;
    }
    const reach = Math.max(...geom.hull.map(p => Math.hypot(p[0] - geom.mx, p[1] - geom.my)));
    geom.r = geom.children.length ? reach : reach * LEAF_SCALE;
}

// LEVELS[n] = { root, bbox..., nMax, count }.
const LEVELS = (function () {
    const out = [];
    let tiles = [HAT_H_INIT, HAT_T_INIT, HAT_P_INIT, HAT_F_INIT];
    for (let level = 0; level <= MAX_LEVEL; level++) {
        if (level > 0) tiles = hatConstructMetatiles(hatConstructPatch(...tiles));
        tiles.forEach(annotate);
        const b = boxOf(tiles[0].hull);
        const w = (b.maxX - b.minX) * SCALE, h = (b.maxY - b.minY) * SCALE;
        const minDim = Math.min(w, h);
        out.push({
            root: tiles[0], count: tiles[0].count, w, h, minDim,
            cx: (b.minX + b.maxX) / 2 * SCALE, cy: (b.minY + b.maxY) / 2 * SCALE,
            nMax: Math.floor(minDim / (1.35 * SCALE))
        });
    }
    return out;
}());

const HAT_AREA = (function () {
    let a = 0;
    HAT_OUTLINE.forEach((p, i) => {
        const q = HAT_OUTLINE[(i + 1) % HAT_OUTLINE.length];
        a += p[0] * q[1] - q[0] * p[1];
    });
    return Math.abs(a / 2) * (LEAF_SCALE * SCALE) ** 2;
}());

// Hats whose centre lies in a halfW x halfH box around (ox, oy), all in px.
// Branches smaller than `tol` px are counted whole by their centre; tol = 0
// gives the exact count.
function countInBox(root, ox, oy, halfW, halfH, tol) {
    const visit = (g, a, b, c, d, e, f) => {
        const x = Math.abs(a * g.mx + b * g.my + c), y = Math.abs(d * g.mx + e * g.my + f);
        const r = g.r * SCALE;
        if (g.count === 1 && !g.children.length || r < tol) return x < halfW && y < halfH ? g.count : 0;
        if (x - r >= halfW || y - r >= halfH) return 0;
        if (x + r < halfW && y + r < halfH) return g.count;
        let n = 0;
        for (const { T, geom } of g.children) {
            n += visit(geom, a * T[0] + b * T[3], a * T[1] + b * T[4], a * T[2] + b * T[5] + c,
                d * T[0] + e * T[3], d * T[1] + e * T[4], d * T[2] + e * T[5] + f);
        }
        return n;
    };
    return visit(root, SCALE, 0, -ox, 0, SCALE, -oy);
}

// ---- App state ----

// Number inputs can hold "1e999" (Infinity) or be left empty (0); keep
// everything finite and in range before it reaches the geometry. NaN (an
// unknown value) falls to the lower bound, Infinity clamps by direction.
function clampNum(v, lo, hi) { return Number.isNaN(v) ? lo : Math.min(hi, Math.max(lo, v)); }
const CROP_MAX = 2 * LEVELS[MAX_LEVEL].nMax; // past this the crop is empty margin

const LINEAGE_COLORS = [
    '#38bdf8', '#f472b6', '#facc15', '#4ade80', '#a78bfa',
    '#fb923c', '#2dd4bf', '#f87171', '#818cf8', '#c084fc'
];

const LINEAGE_HSL = LINEAGE_COLORS.map(hex => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
    const h = max === r ? (g - b) / d + 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60 % 360, d / (1 - Math.abs(2 * l - 1)) * 100, l * 100];
});

// Colour of a branch's idx-th child: a variation on the branch's own colour,
// smaller at each depth, so families stay recognisable however deep you go.
function childColor([h, s, l], idx, siblings, depth) {
    if (siblings === 1) return [h, s, l];
    const spread = 0.75 ** (depth - 2);
    const shade = (idx * 0.618) % 1 - 0.5, tint = (idx * 0.382 + 0.3) % 1 - 0.5;
    return [h + tint * 36 * spread, s, Math.min(88, Math.max(26, l + shade * 44 * spread))];
}

const state = {
    level: 6,
    width: 1682, height: 1682,
    aspectX: 1, aspectY: 1, // crop proportions, largest side = 1
    lockAspect: true,
    centerX: 0, centerY: 0,
    colorMode: 'lineage',
    lineageDepth: 1, // 1 = the root's 10 branches, level + 1 = single hats
    fastMode: false,
    zoom: 1, pan: { x: 0, y: 0 },
    sweep: { playing: false, timer: null, direction: 1 },
    crop: { count: 0, exact: true, coverage: 0 },
};

// Crop centre for a level, in that supertile's px coordinates.
function originFor(level) {
    return [LEVELS[level].cx + state.centerX * SCALE, LEVELS[level].cy + state.centerY * SCALE];
}

function recomputeCrop() {
    const halfW = state.width * SCALE / 2, halfH = state.height * SCALE / 2;
    const [ox, oy] = originFor(state.level);
    // Exact until the crop's edge is so long that visiting it hat by hat drags.
    const longest = Math.max(state.width, state.height);
    const tol = longest > 8000 && LEVELS[state.level].nMax > 8000 ? longest * SCALE / 8000 : 0;
    const count = countInBox(LEVELS[state.level].root, ox, oy, halfW, halfH, tol);
    state.crop = { count, exact: tol === 0, coverage: count * HAT_AREA / (4 * halfW * halfH) };
}

// ---- DOM ----

const canvas = document.getElementById('viewport');
const ctx = canvas.getContext('2d', { alpha: false });
const viewportContainer = document.getElementById('viewport-container');
const statusBar = document.getElementById('status-bar');
const diagnosticsEl = document.getElementById('diagnostics');
const levelButtonsEl = document.getElementById('level-buttons');
const levelReadoutEl = document.getElementById('level-readout');

const inputWidth = document.getElementById('input-width'), inputWidthNum = document.getElementById('input-width-num');
const inputHeight = document.getElementById('input-height'), inputHeightNum = document.getElementById('input-height-num');
const inputLockAspect = document.getElementById('input-lock-aspect');
const inputCx = document.getElementById('input-cx'), inputCxNum = document.getElementById('input-cx-num');
const inputCy = document.getElementById('input-cy'), inputCyNum = document.getElementById('input-cy-num');
const btnJumpEdge = document.getElementById('btn-jump-edge');
const btnCenterReset = document.getElementById('btn-center-reset');
const btnPlay = document.getElementById('btn-play'), btnPause = document.getElementById('btn-pause');
const inputSweepMin = document.getElementById('input-sweep-min'), inputSweepMax = document.getElementById('input-sweep-max');
const inputSweepStep = document.getElementById('input-sweep-step'), sweepStepValue = document.getElementById('sweep-step-value');
const inputSweepSpeed = document.getElementById('input-sweep-speed'), sweepSpeedValue = document.getElementById('sweep-speed-value');
const selectColorMode = document.getElementById('select-color-mode');
const inputLineageDepth = document.getElementById('input-lineage-depth');
const lineageDepthValue = document.getElementById('lineage-depth-value');
const lineageReadout = document.getElementById('lineage-readout');
const inputFastMode = document.getElementById('input-fast-mode');
const btnFit = document.getElementById('btn-fit');
const btnExport = document.getElementById('btn-export');
const btnShare = document.getElementById('btn-share'), shareReadout = document.getElementById('share-readout');
const selectExportScale = document.getElementById('select-export-scale');
const inputTwin = document.getElementById('input-twin');
const inputRings = document.getElementById('input-rings'), ringsValue = document.getElementById('rings-value');
const twinReadout = document.getElementById('twin-readout');
const inputMorph = document.getElementById('input-morph'), morphReadout = document.getElementById('morph-readout');
const btnMorphPlay = document.getElementById('btn-morph-play'), previewCanvas = document.getElementById('tile-preview');
const canvasHint = document.getElementById('canvas-hint');
const inputAutoZoom = document.getElementById('input-auto-zoom');

// ---- Viewport ----

// Everything is drawn in CSS pixels; the backing store is larger by the
// device pixel ratio on screen, and by outScale (1, 2 or 4) when exporting.
let outScale = 1;
function pixelRatio() { return window.devicePixelRatio || 1; }
function viewWidth() { return canvas.width / (pixelRatio() * outScale); }
function viewHeight() { return canvas.height / (pixelRatio() * outScale); }

function resizeCanvas() {
    const d = pixelRatio();
    canvas.width = Math.round(viewportContainer.clientWidth * d);
    canvas.height = Math.round(viewportContainer.clientHeight * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    scheduleRender();
}

function fitZoom() {
    return Math.min(viewWidth(), viewHeight()) * 0.92 / (Math.max(state.width, state.height) * SCALE);
}

function fitView() {
    state.zoom = fitZoom();
    state.pan = { x: 0, y: 0 };
    scheduleRender();
}

// Zooms while keeping the world point under (px, py) where it is.
function zoomAt(px, py, factor) {
    const maxZoom = 8, minZoom = Math.min(maxZoom, fitZoom() * 0.2);
    const next = Math.min(maxZoom, Math.max(minZoom, state.zoom * factor));
    const k = next / state.zoom;
    const x = px - viewWidth() / 2, y = py - viewHeight() / 2;
    state.pan.x = x - (x - state.pan.x) * k;
    state.pan.y = y - (y - state.pan.y) * k;
    state.zoom = next;
}

// `moving` draws a coarser frame now and the full-detail one once input stops.
const SETTLE_MS = 140;
let renderScheduled = false, coarseFrame = false, settleTimer = null;
function scheduleRender(moving = false) {
    coarseFrame = moving;
    clearTimeout(settleTimer);
    queueHash(); // the camera may have moved
    if (moving) settleTimer = setTimeout(() => scheduleRender(false), SETTLE_MS);
    if (renderScheduled) return;
    renderScheduled = true;
    requestAnimationFrame(() => { renderScheduled = false; render(); });
}

const COARSE = 2.5; // how much bigger the smallest shapes are while moving

// Shapes are drawn all from one level, since H/T/P/F of the same level fit
// together without gaps. Returns -1 for individual hats.
function pickDetailLevel(quality) {
    const hatsAt = 8 * quality, patchAt = 2.5 * quality; // H radius in screen px
    const px = level => LEVELS[level].root.r * SCALE * state.zoom;
    if (px(0) >= hatsAt) return -1;
    let level = 0;
    while (level < state.level - 1 && px(level) < patchAt) level++;
    return level;
}

function radialFill(x, y, radius) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    for (let i = 0; i <= 12; i++) {
        const t = i / 12; // cyan (center) -> red (edge)
        g.addColorStop(t, `hsl(${200 - t * 200}, 85%, ${55 - t * 15}%)`);
    }
    return g;
}

// Tree level whose branches get their own colour. Branches too small to draw
// while the view is moving keep their parent's, so colours never flicker.
function pickColorLevel() {
    return Math.max(state.level - state.lineageDepth, pickDetailLevel(COARSE));
}

function showLineageDepth(colorLevel) {
    const on = state.colorMode === 'lineage', shown = state.level - colorLevel;
    inputLineageDepth.disabled = !on;
    inputLineageDepth.max = state.level + 1;
    inputLineageDepth.value = state.lineageDepth;
    lineageDepthValue.textContent = state.lineageDepth;
    lineageReadout.textContent = !on ? 'only used by the lineage color mode'
        : shown < state.lineageDepth ? `showing depth ${shown} — zoom in for depth ${state.lineageDepth}`
        : colorLevel < 0 ? 'each hat has its own shade' : `each level-${colorLevel} branch has its own shade`;
}

// The crop's coverage, for the status bar: `~` when it is an estimate.
function coverageText() {
    return ` — coverage ${state.crop.exact ? '' : '~'}${(100 * state.crop.coverage).toFixed(1)}%`;
}

const POLYS_PER_PATH = 20; // much faster than one big path, or one path each

function render() {
    if (renderPatch()) { hidden.shaded = false; updateHint(); return; }
    hidden.shown = null;
    const t0 = performance.now();
    const W = viewWidth(), H = viewHeight();
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, W, H);

    // Positions are worked out here in doubles and drawn in screen px: canvas
    // transforms are single precision, which jitters on deep levels.
    const scale = SCALE * state.zoom;
    const midX = W / 2 + state.pan.x, midY = H / 2 + state.pan.y;
    const halfW = state.width * scale / 2, halfH = state.height * scale / 2;
    const [ox, oy] = originFor(state.level);
    const detail = pickDetailLevel((coarseFrame || state.fastMode) ? COARSE : 1);
    const outlineHats = detail < 0 && H1_HAT.r * scale > 7;

    const byLineage = state.colorMode === 'lineage', colorLevel = pickColorLevel();
    showLineageDepth(colorLevel);
    const byMirror = state.colorMode === 'mirrored';
    // Zoomed out, the mirrored hats go on top of dim patches one by one, unless
    // there are too many; then each patch is shaded by its share of them.
    const inView = Math.min(1, W / (2 * halfW)) * Math.min(1, H / (2 * halfH));
    const overlay = byMirror && detail >= 0 && !coarseFrame &&
        state.crop.count * inView * LEVELS[state.level].root.mirrored / LEVELS[state.level].count <= MIRROR_LIMIT;
    let fill = '#38bdf8';
    if (state.colorMode === 'radial') fill = radialFill(midX, midY, Math.hypot(halfW, halfH));
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.6)';
    ctx.lineWidth = Math.min(1.5, H1_HAT.r * scale * 0.06);

    let drawn = 0, inPath = 0;
    const flush = () => {
        if (!inPath) return;
        ctx.fillStyle = fill;
        ctx.fill();
        if (outlineHats) ctx.stroke();
        inPath = 0;
    };
    const visit = (g, level, color, a, b, c, d, e, f) => {
        const x = a * g.mx + b * g.my + c, y = d * g.mx + e * g.my + f, r = g.r * scale;
        if (x + r < 0 || x - r > W || y + r < 0 || y - r > H) return;
        const dx = Math.abs(x - midX), dy = Math.abs(y - midY);
        if (dx - r >= halfW || dy - r >= halfH) return;
        if (byLineage && level === colorLevel) {
            flush();
            fill = `hsl(${color[0].toFixed(1)}, ${color[1].toFixed(1)}%, ${color[2].toFixed(1)}%)`;
        }
        if (level > detail) {
            const recolor = byLineage && level > colorLevel, n = g.children.length;
            for (let i = 0; i < n; i++) {
                const { T, geom } = g.children[i];
                visit(geom, level - 1, recolor ? childColor(color, i, n, state.level - level + 1) : color, a * T[0] + b * T[3], a * T[1] + b * T[4], a * T[2] + b * T[5] + c,
                    d * T[0] + e * T[3], d * T[1] + e * T[4], d * T[2] + e * T[5] + f);
            }
            return;
        }
        if (dx >= halfW || dy >= halfH) return;
        if (byMirror) {
            // A patch is shaded by the share of its hats that are mirrored.
            const next = detail < 0 ? (g.mirrored ? MIRROR_COLOR : PLAIN_COLOR) : overlay ? PLAIN_COLOR : mirrorShade(g);
            if (next !== fill) { flush(); fill = next; }
        }
        if (!inPath) ctx.beginPath();
        const s = g.shape;
        // Patches grow by about half a pixel, or antialiasing leaves hairline
        // seams between them that look like real structure.
        const k = detail < 0 ? 1 : 1 + 0.6 / r, kx = x * (1 - k), ky = y * (1 - k);
        for (let i = 0; i < s.length; i++) {
            const px = (a * s[i][0] + b * s[i][1] + c) * k + kx, py = (d * s[i][0] + e * s[i][1] + f) * k + ky;
            if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
        }
        ctx.closePath();
        drawn++;
        if (++inPath >= POLYS_PER_PATH) flush();
    };

    // The root always has 10 children; each starts one colour family.
    const left = midX - ox * state.zoom, top = midY - oy * state.zoom;
    LEVELS[state.level].root.children.forEach(({ T, geom }, tag) => {
        visit(geom, state.level - 1, LINEAGE_HSL[tag], scale * T[0], scale * T[1], scale * T[2] + left,
            scale * T[3], scale * T[4], scale * T[5] + top);
        flush();
    });
    hidden.shaded = byMirror && detail >= 0 && !overlay && !coarseFrame;
    if (overlay) drawMirrored(left, top, scale, midX, midY, halfW, halfH);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(midX - halfW, midY - halfH, 2 * halfW, 2 * halfH);

    const zoomText = state.zoom < 0.01 ? state.zoom.toExponential(1) : state.zoom.toFixed(2);
    statusBar.textContent = `level ${state.level} — ${drawn.toLocaleString()} ` +
        `${detail < 0 ? 'hats' : `level-${detail} patches`} drawn in ${(performance.now() - t0).toFixed(0)} ms — zoom ${zoomText}x` +
        coverageText();
    updateHint();
}

const MIRROR_LIMIT = 100000;

// Every mirrored hat in the crop, skipping branches that are out of sight.
function drawMirrored(left, top, scale, midX, midY, halfW, halfH) {
    const W = viewWidth(), H = viewHeight();
    let inPath = 0;
    ctx.fillStyle = MIRROR_COLOR;
    const visit = (g, a, b, c, d, e, f) => {
        if (!g.mirrored) return;
        const x = a * g.mx + b * g.my + c, y = d * g.mx + e * g.my + f, r = g.r * scale;
        if (x + r < 0 || x - r > W || y + r < 0 || y - r > H) return;
        const dx = Math.abs(x - midX), dy = Math.abs(y - midY);
        if (dx - r >= halfW || dy - r >= halfH) return;
        if (g.children.length) {
            for (const { T, geom } of g.children) {
                visit(geom, a * T[0] + b * T[3], a * T[1] + b * T[4], a * T[2] + b * T[5] + c,
                    d * T[0] + e * T[3], d * T[1] + e * T[4], d * T[2] + e * T[5] + f);
            }
            return;
        }
        if (dx >= halfW || dy >= halfH) return;
        if (!inPath) ctx.beginPath();
        const k = Math.max(1, 1.5 / r); // never so small that it vanishes
        g.shape.forEach(([u, v], i) => ctx[i ? 'lineTo' : 'moveTo'](
            (a * u + b * v + c - x) * k + x, (d * u + e * v + f - y) * k + y));
        ctx.closePath();
        if (++inPath >= POLYS_PER_PATH) { ctx.fill(); inPath = 0; }
    };
    visit(LEVELS[state.level].root, scale, 0, left, 0, scale, top);
    if (inPath) ctx.fill();
}

function mirrorShade(g) {
    const t = Math.min(1, g.mirrored / g.count / 0.25);
    const [a, b] = [PLAIN_COLOR, MIRROR_COLOR].map(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
    return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join()})`;
}

// ---- Patch drawing (find my twin, morphing) ----

// The tree point (tree units) in the middle of the view, morphing aside.
function viewCentre() {
    const [ox, oy] = originFor(state.level);
    return [ox / SCALE - state.pan.x / (SCALE * state.zoom), oy / SCALE - state.pan.y / (SCALE * state.zoom)];
}

function patchSpan() { return hidden.pattern ? hidden.pattern.span : 4; }

// What a patch was made for: it is stale once this changes.
function patchContent() {
    const colorLevel = Math.max(state.level - state.lineageDepth, -1);
    return [hidden.angle !== HAT_ANGLE, state.level, state.width, state.height, state.centerX, state.centerY, colorLevel].join();
}

// The crop's hats that also pass near(x, y, r), or null past PATCH_LIMIT.
function listCrop(near) {
    const [ox, oy] = originFor(state.level), span = patchSpan();
    const halfW = state.width / 2 + span, halfH = state.height / 2 + span; // tree units
    return collectHats(state.level, (x, y, r) =>
        Math.abs(x - ox / SCALE) < halfW + r && Math.abs(y - oy / SCALE) < halfH + r && near(x, y, r),
        PATCH_LIMIT, Math.max(state.level - state.lineageDepth, -1));
}

function listDisc([cx, cy], reach) { return listCrop((x, y, r) => Math.hypot(x - cx, y - cy) < reach + r); }

// Radius around the view's middle that a morph has to list. Morphing turns
// the tiling, so this covers the view at every angle.
function morphReach(zoom) {
    return Math.hypot(viewWidth(), viewHeight()) / 2 / (SCALE * zoom) + patchSpan();
}

// The hats the patch renderer works on. While morphed that is the whole crop
// or, when it is over PATCH_LIMIT, a disc around the view that is listed
// again once the view leaves it.
function currentPatch() {
    const morphed = hidden.angle !== HAT_ANGLE, content = patchContent(), old = hidden.patch;
    const same = old && old.content === content;
    if (morphed && same && coarseFrame) return old; // too slow to list while moving
    if (morphed) settleMorph();
    const centre = viewCentre();
    const view = [state.zoom, state.pan.x, state.pan.y, viewWidth(), viewHeight(), patchSpan()].join();
    // An empty one (too many hats) is retried as soon as the view changes.
    if (same && old.view === view) return old;

    let hats, reach = Infinity;
    if (morphed) {
        const need = morphReach(state.zoom);
        if (same && old.hats && Math.hypot(centre[0] - old.centre[0], centre[1] - old.centre[1]) + need <= old.reach) return old;
        hats = listCrop(() => true);
        // Some room to pan if the limit allows it.
        if (!hats) hats = listDisc(centre, reach = Math.max(need * 1.25, 60));
        if (!hats) hats = listDisc(centre, reach = need);
    } else {
        // Around the view, with room for twins that reach past the edge.
        const vw = viewWidth() / 2 / (SCALE * state.zoom) + patchSpan();
        const vh = viewHeight() / 2 / (SCALE * state.zoom) + patchSpan();
        hats = listCrop((x, y, r) => Math.abs(x - centre[0]) < vw + r && Math.abs(y - centre[1]) < vh + r);
    }
    hidden.patch = { content, view, hats, centre, reach, morphed, anchor: centre };
    return hidden.patch;
}

// Shape of the patch at the current angle. Morphing turns the tiling as a
// whole and moves each hat by under 3 units besides. Splitting the turn off
// lets it be about any point, so patches listed at different places agree.
function patchShape(patch) {
    if (patch.shape && patch.shape.angle === hidden.angle) return patch.shape;
    const hats = patch.hats;
    if (!patch.order) {
        let start = 0, best = Infinity;
        hats.forEach((h, i) => {
            const d = Math.hypot(h.x - patch.anchor[0], h.y - patch.anchor[1]);
            if (d < best) { best = d; start = i; }
        });
        patch.order = linkPatch(hats, start);
    }
    const outline = tileOutline(hidden.angle), raw = morphOrigins(hats, patch.order, outline);
    // Pieces that do not touch each other are placed one by one.
    const pieces = [];
    for (const [i, from] of patch.order) {
        if (from < 0) pieces.push([]);
        pieces[pieces.length - 1].push(i);
    }
    const middle = (piece, at) => piece.reduce((s, i) => hatAdd2(s, hatScl2(at(i), 1 / piece.length)), [0, 0]);
    const placed = pieces.map(piece => ({
        piece, from: middle(piece, i => [hats[i].x, hats[i].y]), to: middle(piece, i => raw[i])
    }));
    const main = placed.reduce((a, b) => b.piece.length > a.piece.length ? b : a);
    let dot = 0, cross = 0;
    for (const i of main.piece) {
        const x = hats[i].x - main.from[0], y = hats[i].y - main.from[1];
        const u = raw[i][0] - main.to[0], v = raw[i][1] - main.to[1];
        dot += x * u + y * v;
        cross += x * v - y * u;
    }
    const size = Math.hypot(dot, cross) || 1, cos = size === 1 && !dot ? 1 : dot / size, sin = cross / size;
    // Origins with the turn about (0, 0); drawing shifts it to the anchor.
    const origins = new Array(hats.length);
    for (const { piece, from, to } of placed) {
        const dx = cos * from[0] - sin * from[1] - to[0], dy = sin * from[0] + cos * from[1] - to[1];
        for (const i of piece) origins[i] = [raw[i][0] + dx, raw[i][1] + dy];
    }
    patch.shape = { angle: hidden.angle, outline, origins, cos, sin };
    return patch.shape;
}

// Makes the middle of the view the point the morph turns about, without
// moving anything on screen. The camera then says which tree point is shown.
function settleMorph() {
    const patch = hidden.patch;
    if (!patch || !patch.morphed || !patch.hats || !patch.hats.length || patch.content !== patchContent()) return;
    const { cos, sin } = patchShape(patch), [ax, ay] = patch.anchor, [vx, vy] = viewCentre();
    const x = ax + cos * (vx - ax) + sin * (vy - ay), y = ay - sin * (vx - ax) + cos * (vy - ay);
    const [ox, oy] = originFor(state.level);
    patch.anchor = [x, y];
    state.pan = { x: (ox - x * SCALE) * state.zoom, y: (oy - y * SCALE) * state.zoom };
}

// Draws from the hat list. Returns false to leave the frame to the tree
// renderer: nothing needs the list, or there are too many hats to list.
function renderPatch() {
    const morphed = hidden.angle !== HAT_ANGLE;
    if (!morphed && !(hidden.twin && hidden.pattern)) return false;
    // Listing hats is too slow to do on every frame of a drag.
    if (!morphed && coarseFrame) return false;
    const t0 = performance.now();
    const patch = currentPatch(), hats = patch.hats;
    hidden.tooMany = !hats;
    if (!hats || !hats.length) {
        setTwinReadout(hidden.pattern ? 'zoom in to search: too many hats in view' : null);
        setMorphReadout(morphed ? `zoom in to morph: over ${PATCH_LIMIT.toLocaleString()} hats in view` : null);
        return false;
    }

    const W = viewWidth(), H = viewHeight(), scale = SCALE * state.zoom;
    const midX = W / 2 + state.pan.x, midY = H / 2 + state.pan.y;
    const [ox, oy] = originFor(state.level);
    // Crop membership goes by the hat's real place, so morphing keeps the set.
    const mean = HAT_OUTLINE.reduce((s, p) => hatAdd2(s, hatScl2(p, 1 / HAT_OUTLINE.length)), [0, 0]);
    const inCrop = h => {
        const [x, y] = hatPoint(h, mean);
        return Math.abs(x * SCALE - ox) < state.width * SCALE / 2 && Math.abs(y * SCALE - oy) < state.height * SCALE / 2;
    };

    let outline = hatOutline14(), origins = null;
    let cos = 1, sin = 0, shiftX = 0, shiftY = 0; // the morph's turn about the anchor
    if (morphed) {
        ({ outline, origins, cos, sin } = patchShape(patch));
        const [ax, ay] = patch.anchor;
        shiftX = ax - cos * ax + sin * ay;
        shiftY = ay - sin * ax - cos * ay;
    }
    const cropPoint = (x, y) => { // tree units to screen, turned with the tiling
        x += ox / SCALE; y += oy / SCALE;
        return [midX + (cos * x - sin * y + shiftX) * scale - ox * state.zoom,
            midY + (sin * x + cos * y + shiftY) * scale - oy * state.zoom];
    };

    // findTwins is the expensive part of this path. It depends only on the
    // patch, the pattern and the crop — not on the view — so cache it on the
    // (already cached) patch and recompute only when those change.
    let twins = null;
    if (hidden.pattern && hidden.twin) {
        const cropKey = [state.level, state.width, state.height, state.centerX, state.centerY].join();
        if (!patch.twins || patch.twins.pattern !== hidden.pattern || patch.twins.cropKey !== cropKey) {
            patch.twins = { pattern: hidden.pattern, cropKey, result: findTwins(hats, hidden.pattern, inCrop) };
        }
        twins = patch.twins.result;
    }
    const radial = state.colorMode === 'radial'
        ? radialFill(...cropPoint(0, 0), Math.hypot(state.width, state.height) * scale / 2) : null;

    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.6)';
    ctx.lineWidth = Math.min(1.5, H1_HAT.r * scale * 0.06);

    const shown = [], heads = new Set(twins ? twins.heads : []);
    hats.forEach((h, i) => {
        if (!inCrop(h)) return;
        const [x, y] = origins ? [origins[i][0] + shiftX, origins[i][1] + shiftY] : [h.x, h.y];
        const pts = outline.map(([u, v]) => [
            midX + (h.a * u + h.b * v + x) * scale - ox * state.zoom,
            midY + (h.d * u + h.e * v + y) * scale - oy * state.zoom
        ]);
        if (pts.every(p => p[0] < 0) || pts.every(p => p[0] > W) || pts.every(p => p[1] < 0) || pts.every(p => p[1] > H)) return;
        shown.push({ hat: h, pts });
        ctx.beginPath();
        pts.forEach((p, k) => ctx[k ? 'lineTo' : 'moveTo'](p[0], p[1]));
        ctx.closePath();
        const c = h.color;
        ctx.fillStyle = state.colorMode === 'mirrored' ? (h.mirrored ? MIRROR_COLOR : PLAIN_COLOR)
            : radial || (state.colorMode === 'solid' ? '#38bdf8' : `hsl(${c[0]}, ${c[1]}%, ${c[2]}%)`);
        if (twins) ctx.globalAlpha = twins.members.has(i) ? 1 : 0.18;
        ctx.fill();
        if (H1_HAT.r * scale > 7) ctx.stroke();
        ctx.globalAlpha = 1;
        if (heads.has(i)) {
            ctx.save();
            ctx.fillStyle = '#ffffff';
            const m = pts.reduce((s, p) => hatAdd2(s, hatScl2(p, 1 / pts.length)), [0, 0]);
            ctx.beginPath();
            ctx.arc(m[0], m[1], Math.max(1.5, H1_HAT.r * scale * 0.18), 0, 2 * Math.PI);
            ctx.fill();
            ctx.restore();
        }
    });
    hidden.shown = shown;

    // The crop's box frames the patch in both modes: while morphed it is the
    // edge of the pattern, and turns with it.
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
    ctx.lineWidth = 1.5;
    const hw = state.width / 2, hh = state.height / 2;
    ctx.beginPath();
    [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].forEach((p, k) => ctx[k ? 'lineTo' : 'moveTo'](...cropPoint(...p)));
    ctx.closePath();
    ctx.stroke();
    showLineageDepth(Math.max(state.level - state.lineageDepth, -1));
    if (twins) {
        const n = hidden.found = twins.heads.length, size = hidden.pattern.parts.length;
        setTwinReadout(`${size} hat${size > 1 ? 's' : ''} in the pattern, ${n.toLocaleString()} cop${n === 1 ? 'y' : 'ies'} found ${morphed && patch.reach === Infinity ? 'in the crop' : 'near this view'}`);
    }
    setMorphReadout(morphed ? `morphing ${patch.reach === Infinity ? 'the whole crop' : 'the crop around the view'}: ${hats.length.toLocaleString()} hats` : null);
    statusBar.textContent = `level ${state.level} — ${shown.length.toLocaleString()} hats drawn in ${(performance.now() - t0).toFixed(0)} ms` + coverageText();
    return true;
}

// ---- Hidden structure controls ----

function setTwinReadout(text) {
    twinReadout.textContent = !hidden.twin ? '' : text || 'click a hat';
}

function setMorphReadout(text) {
    const a = hidden.angle;
    const name = { 0: 'Tile(1, 0), the comet', 30: 'the turtle', 45: 'Tile(1, 1), the spectre\'s base', 60: 'the hat', 90: 'Tile(0, 1), the chevron' }[a];
    morphReadout.textContent = `${name || `${a}°`}${text ? ` — ${text}` : ''}`;
}

// One line over the canvas saying what to do, or what is being shown.
function updateHint() {
    let text = '';
    if (hidden.angle !== HAT_ANGLE) {
        text = hidden.tooMany ? `Zoom in to morph: over ${PATCH_LIMIT.toLocaleString()} hats in view`
            : 'The tiles change shape but stay joined the same way. Press Hat to go back';
    } else if (hidden.twin) {
        text = !hidden.pattern ? 'Click any hat to find its twins'
            : hidden.tooMany ? 'Zoom in to search for twins'
            : 'Lit groups are identical. Add rings to make them rarer, or click another hat';
    } else if (state.colorMode === 'mirrored') {
        text = hidden.shaded ? 'Shaded by share of flipped hats. Zoom in to see each one'
            : 'Yellow hats are flipped copies. Notice how evenly they are spread';
    }
    canvasHint.textContent = text;
    canvasHint.hidden = !text;
}

// ---- Tile preview and animation ----

// One tile on its own, with its two edge lengths in two colors.
function drawPreview() {
    const c = previewCanvas.getContext('2d'), dpr = window.devicePixelRatio || 1;
    const w = previewCanvas.clientWidth, h = previewCanvas.clientHeight;
    previewCanvas.width = Math.round(w * dpr);
    previewCanvas.height = Math.round(h * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pts = tileOutline(hidden.angle), box = boxOf(pts), k = h / 7;
    const at = ([x, y]) => [w / 2 + (x - (box.minX + box.maxX) / 2) * k, h / 2 + (y - (box.minY + box.maxY) / 2) * k];
    c.beginPath();
    pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](...at(p)));
    c.closePath();
    c.fillStyle = '#1e3a5f';
    c.fill();
    c.lineWidth = 3;
    c.lineCap = 'round';
    const hat = hatOutline14();
    pts.forEach((p, i) => {
        const j = (i + 1) % pts.length;
        c.strokeStyle = Math.hypot(...hatSub2(hat[j], hat[i])) < 1.5 ? '#facc15' : '#f472b6';
        c.beginPath();
        c.moveTo(...at(p));
        c.lineTo(...at(pts[j]));
        c.stroke();
    });
}

function stopMorph() {
    clearTimeout(hidden.play);
    hidden.play = null;
    btnMorphPlay.textContent = 'Play';
}

// Runs from comet to chevron and back, resting on each named shape.
function playMorph() {
    btnMorphPlay.textContent = 'Pause';
    const tick = () => {
        if (hidden.angle >= 90) hidden.playStep = -1;
        if (hidden.angle <= 0) hidden.playStep = 1;
        setMorph(hidden.angle + hidden.playStep);
        hidden.play = setTimeout(tick, [0, 30, 45, 60, 90].includes(hidden.angle) ? 900 : 50);
    };
    tick();
}

const HAT_SEEN_PX = 12; // hat radius on screen that is easy to make out

// Brings hats up to a visible size, if allowed. Called when a feature is
// switched on, never per frame, so it doesn't fight the user's own zooming.
function autoZoom() {
    const want = HAT_SEEN_PX / (H1_HAT.r * SCALE);
    if (!inputAutoZoom.checked || state.zoom >= want) return;
    zoomAt(viewWidth() / 2, viewHeight() / 2, want / state.zoom);
    scheduleRender();
}

// Called when a morph starts. Leaves the zoom alone unless the view takes more
// than PATCH_LIMIT hats, and then zooms in only until it takes that many.
function morphZoom() {
    const centre = viewCentre(), fits = zoom => listDisc(centre, morphReach(zoom));
    if (!inputAutoZoom.checked || fits(state.zoom)) return;
    let low = state.zoom, high = low * 2;
    while (!fits(high)) { low = high; high *= 2; }
    for (let i = 0; i < 10; i++) {
        const mid = Math.sqrt(low * high);
        if (fits(mid)) high = mid; else low = mid;
    }
    zoomAt(viewWidth() / 2, viewHeight() / 2, high / state.zoom);
    scheduleRender();
}

// ---- "Show me" ----

// Sets up a view where the feature can be seen straight away.
function showMe(what) {
    stopSweep();
    stopMorph();
    setMorph(HAT_ANGLE);
    inputTwin.checked = hidden.twin = what === 'twin';
    clearTwin();
    selectColorMode.value = state.colorMode = what === 'mirrored' ? 'mirrored' : 'lineage';
    state.centerX = state.centerY = 0;
    inputCxNum.value = inputCyNum.value = 0;
    setLevel(3, { jumpToEdge: true });
    if (what === 'twin') {
        if (inputAutoZoom.checked) state.zoom *= 2;
        inputRings.value = 3;
        inputRings.oninput();
        hidden.shown = null; // the last frame was of another view
        pickHat(viewWidth() / 2, viewHeight() / 2);
    } else if (what === 'morph') {
        playMorph();
    }
    scheduleRender();
}

function clearTwin() {
    hidden.ref = hidden.pattern = null;
    setTwinReadout(null);
    scheduleRender();
}

function setMorph(angle) {
    settleMorph(); // turn about the middle of the view
    if (hidden.angle === HAT_ANGLE && angle !== HAT_ANGLE) morphZoom();
    hidden.angle = angle;
    inputMorph.value = angle;
    if (angle === HAT_ANGLE && !hidden.play) hidden.patch = null;
    setMorphReadout(null);
    drawPreview();
    scheduleRender();
    queueHash();
}

function insideOutline(pts, px, py) {
    let hit = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[j];
        if ((ay > py) !== (by > py) && px < (bx - ax) * (py - ay) / (by - ay) + ax) hit = !hit;
    }
    return hit;
}

// The hat at a tree point (tree units), if any.
function hatAt(wx, wy) {
    const near = collectHats(state.level, (x, y, r) => Math.hypot(x - wx, y - wy) < r, PATCH_LIMIT,
        Math.max(state.level - state.lineageDepth, -1)) || [];
    return near.find(hat => insideOutline(HAT_OUTLINE.map(p => hatPoint(hat, p)), wx, wy));
}

function setTwinRef(hat) {
    hidden.ref = hat;
    hidden.pattern = patternFor(state.level, hat, hidden.rings);
    scheduleRender();
}

// A point well inside a hat, in its own coordinates: names it in the hash.
const HAT_INSIDE = [1, 0];

// Picks the hat under a canvas point as the one to find twins of.
function pickHat(px, py) {
    let hat;
    if (hidden.shown) {
        const found = hidden.shown.find(s => insideOutline(s.pts, px, py));
        hat = found && found.hat;
    } else { // the tree renderer drew this frame: look the hat up
        const scale = SCALE * state.zoom, [ox, oy] = originFor(state.level);
        const wx = (px - viewWidth() / 2 - state.pan.x) / scale + ox / SCALE;
        const wy = (py - viewHeight() / 2 - state.pan.y) / scale + oy / SCALE;
        if (Math.abs(wx - ox / SCALE) >= state.width / 2 || Math.abs(wy - oy / SCALE) >= state.height / 2) return;
        hat = hatAt(wx, wy);
    }
    if (hat) setTwinRef(hat);
}

function setupHiddenControls() {
    inputTwin.onchange = () => {
        hidden.twin = inputTwin.checked;
        if (!hidden.twin) clearTwin(); else { autoZoom(); setTwinReadout(null); scheduleRender(); }
    };
    inputRings.oninput = () => {
        const rings = Number(inputRings.value);
        ringsValue.textContent = rings;
        if (rings !== hidden.rings) { // same value: keep the pattern (and its cache)
            hidden.rings = rings;
            if (hidden.ref) hidden.pattern = patternFor(state.level, hidden.ref, hidden.rings);
        }
        scheduleRender();
    };
    inputMorph.oninput = () => { stopMorph(); setMorph(Number(inputMorph.value)); };
    document.querySelectorAll('[data-angle]').forEach(b => {
        b.onclick = () => { stopMorph(); setMorph(Number(b.dataset.angle)); };
    });
    btnMorphPlay.onclick = () => hidden.play ? stopMorph() : playMorph();
    document.querySelectorAll('[data-show]').forEach(b => { b.onclick = () => showMe(b.dataset.show); });

    let down = null;
    canvas.addEventListener('mousedown', e => { down = [e.clientX, e.clientY]; });
    canvas.addEventListener('mouseup', e => {
        // A click, not the end of a drag.
        if (!hidden.twin || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
        const box = canvas.getBoundingClientRect();
        pickHat(e.clientX - box.left, e.clientY - box.top);
    });
    setMorphReadout(null);
    drawPreview();
}

// ---- Export ----

function exportName() {
    const mode = hidden.angle !== HAT_ANGLE ? `-tile${hidden.angle}` : hidden.twin && hidden.pattern ? '-twins' : '';
    return `hat-L${state.level}-${state.width}x${state.height}-${state.colorMode}${mode}.png`;
}

// Saves the view as a PNG, `factor` times its size on screen. The same shapes
// and colors are drawn, only sharper.
function exportImage(factor) {
    const d = pixelRatio();
    const w = canvas.width, h = canvas.height, name = exportName();
    outScale = factor;
    canvas.width = w * factor;
    canvas.height = h * factor;
    ctx.setTransform(d * factor, 0, 0, d * factor, 0, 0);
    coarseFrame = false;
    render();
    canvas.toBlob(blob => { // takes its copy of the canvas right away
        if (!blob) { statusBar.textContent = 'export failed: try a smaller size'; return; }
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }, 'image/png');
    outScale = 1;
    canvas.width = w;
    canvas.height = h;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    render();
}

// ---- Controls ----

function updateDiagnostics() {
    const L = LEVELS[state.level], { count, exact, coverage } = state.crop;
    diagnosticsEl.textContent =
`level:            ${state.level}
raw hat count:    ${L.count.toLocaleString()}
mirrored hats:    ${(100 * L.root.mirrored / L.count).toFixed(1)}% of them
raw bbox (w x h): ${Math.floor(L.w)} x ${Math.floor(L.h)} px
raw minDim:       ${L.minDim.toFixed(1)} px
level Nmax:       ${L.nMax}  (edge of this level's usable range)

crop width/height: ${state.width} x ${state.height} tiles
center offset:     (${state.centerX}, ${state.centerY}) tiles

tiles in crop:     ${exact ? '' : '~'}${count.toLocaleString()}
coverage:          ${(coverage * 100).toFixed(1)}%

Coverage is hat area / crop area. Well under 100% means the crop
reaches past the supertile's notched boundary. Small crops wobble
around 100%, because hats are kept or dropped whole at the edge.`;
}

// Call after anything that changes the level, crop size or crop centre.
function cropChanged(moving) {
    recomputeCrop();
    scheduleRender(moving);
    updateDiagnostics();
}

// The level the sweep limits were last set for, so typed limits survive until
// the level actually changes.
let sweepLevel = null;

function setLevel(level, opts = {}) {
    if (level !== state.level) stopMorph();
    if (level !== state.level) hidden.ref = hidden.pattern = hidden.patch = null;
    setTwinReadout(null);
    state.level = level;
    state.lineageDepth = Math.min(state.lineageDepth, level + 1);
    const n = LEVELS[level].nMax;
    inputCx.max = inputCy.max = Math.max(2000, n);
    inputCx.min = inputCy.min = -inputCx.max;
    if (sweepLevel !== level) {
        sweepLevel = level;
        inputSweepMin.value = Math.round(n / 2);
        inputSweepMax.value = n;
    }
    if (opts.jumpToEdge) {
        state.width = state.height = n;
        state.aspectX = state.aspectY = 1;
    }
    inputWidth.max = inputHeight.max = Math.max(4000, n * 2, state.width, state.height);
    showCropSize();
    inputCx.value = state.centerX; inputCy.value = state.centerY;
    inputCxNum.value = state.centerX; inputCyNum.value = state.centerY;
    cropChanged(false);
    fitView();
    refreshLevelButtons();
    queueHash();
}

function refreshLevelButtons() {
    [...levelButtonsEl.children].forEach(btn => {
        btn.classList.toggle('active', Number(btn.dataset.level) === state.level);
    });
    const L = LEVELS[state.level];
    levelReadoutEl.textContent = `this level's edge (Nmax) = ${L.nMax.toLocaleString()} tile-units — ${L.count.toLocaleString()} hats`;
}

function buildLevelButtons() {
    for (let l = 1; l <= MAX_LEVEL; l++) {
        const btn = document.createElement('button');
        btn.textContent = 'L' + l;
        btn.dataset.level = l;
        btn.title = `${LEVELS[l].count.toLocaleString()} hats`;
        btn.onclick = () => setLevel(l);
        levelButtonsEl.appendChild(btn);
    }
}

function showCropSize() {
    // Both sliders share a range, raised to fit, so neither is left clamped.
    inputWidth.max = inputHeight.max = Math.max(inputWidth.max, state.width, state.height);
    inputWidth.value = state.width; inputWidthNum.value = state.width;
    inputHeight.value = state.height; inputHeightNum.value = state.height;
}

function syncWidthHeight(newWidth, newHeight, fromWidth) {
    if (state.lockAspect) {
        const v = fromWidth ? newWidth : newHeight;
        newWidth = v; newHeight = v;
    }
    state.width = clampNum(newWidth, 1, CROP_MAX);
    state.height = clampNum(newHeight, 1, CROP_MAX);
    const longest = Math.max(state.width, state.height);
    state.aspectX = state.width / longest;
    state.aspectY = state.height / longest;
    showCropSize();
    cropChanged(true);
    queueHash();
}

// Resizes the crop, keeping its proportions.
function setCropSize(size) {
    const n = Math.max(1, Math.round(size));
    state.width = Math.max(1, Math.round(n * state.aspectX));
    state.height = Math.max(1, Math.round(n * state.aspectY));
    showCropSize();
    cropChanged(true);
    queueHash();
}

function setupEvents() {
    window.addEventListener('resize', resizeCanvas);

    inputWidth.oninput = () => syncWidthHeight(Number(inputWidth.value), Number(inputHeightNum.value), true);
    inputWidthNum.onchange = () => { syncWidthHeight(Number(inputWidthNum.value), Number(inputHeightNum.value), true); };
    inputHeight.oninput = () => syncWidthHeight(Number(inputWidthNum.value), Number(inputHeight.value), false);
    inputHeightNum.onchange = () => { syncWidthHeight(Number(inputWidthNum.value), Number(inputHeightNum.value), false); };
    inputLockAspect.onchange = () => { state.lockAspect = inputLockAspect.checked; queueHash(); };

    const syncCenter = () => {
        state.centerX = clampNum(Number(inputCxNum.value), -CROP_MAX, CROP_MAX);
        state.centerY = clampNum(Number(inputCyNum.value), -CROP_MAX, CROP_MAX);
        inputCx.value = state.centerX; inputCy.value = state.centerY;
        cropChanged(true);
        queueHash();
    };
    inputCx.oninput = () => { inputCxNum.value = inputCx.value; syncCenter(); };
    inputCxNum.onchange = syncCenter;
    inputCy.oninput = () => { inputCyNum.value = inputCy.value; syncCenter(); };
    inputCyNum.onchange = syncCenter;

    btnJumpEdge.onclick = () => setLevel(state.level, { jumpToEdge: true });
    btnCenterReset.onclick = () => { inputCxNum.value = 0; inputCyNum.value = 0; syncCenter(); };

    selectColorMode.onchange = () => { state.colorMode = selectColorMode.value; scheduleRender(); queueHash(); };
    inputLineageDepth.oninput = () => { state.lineageDepth = Number(inputLineageDepth.value); scheduleRender(); queueHash(); };
    inputFastMode.onchange = () => { state.fastMode = inputFastMode.checked; scheduleRender(); queueHash(); };
    btnFit.onclick = fitView;
    btnExport.onclick = () => exportImage(Number(selectExportScale.value));
    btnShare.onclick = shareLink;
    // A share link opened in this tab changes only the hash: load it afresh.
    window.addEventListener('hashchange', () => location.reload());

    inputSweepStep.oninput = () => sweepStepValue.textContent = inputSweepStep.value + '%';
    inputSweepSpeed.oninput = () => sweepSpeedValue.textContent = inputSweepSpeed.value + 'ms';
    btnPlay.onclick = startSweep;
    btnPause.onclick = stopSweep;

    let dragging = false, lastPos = { x: 0, y: 0 };
    canvas.addEventListener('mousedown', e => { dragging = true; lastPos = { x: e.clientX, y: e.clientY }; });
    window.addEventListener('mousemove', e => {
        if (!dragging) return;
        state.pan.x += e.clientX - lastPos.x;
        state.pan.y += e.clientY - lastPos.y;
        lastPos = { x: e.clientX, y: e.clientY };
        scheduleRender(true);
    });
    window.addEventListener('mouseup', () => { dragging = false; });
    canvas.addEventListener('wheel', e => {
        e.preventDefault();
        const box = canvas.getBoundingClientRect();
        zoomAt(e.clientX - box.left, e.clientY - box.top, e.deltaY > 0 ? 1 / 1.15 : 1.15);
        scheduleRender(true);
    }, { passive: false });

    // Touch: one finger pans (a quick tap picks a hat in twin mode), two
    // fingers pinch-zoom about their midpoint. touchstart is cancelled, so
    // no duplicate mouse events follow a touch.
    let touch = null;
    canvas.addEventListener('touchstart', e => {
        e.preventDefault();
        if (e.touches.length === 1) {
            const t = e.touches[0];
            touch = { mode: 'pan', x: t.clientX, y: t.clientY, sx: t.clientX, sy: t.clientY, t: performance.now() };
        } else if (e.touches.length === 2) {
            const [a, b] = e.touches;
            touch = { mode: 'pinch', dist: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY),
                      x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
        }
    }, { passive: false });
    canvas.addEventListener('touchmove', e => {
        e.preventDefault();
        if (!touch) return;
        if (touch.mode === 'pan' && e.touches.length === 1) {
            const t = e.touches[0];
            state.pan.x += t.clientX - touch.x; state.pan.y += t.clientY - touch.y;
            touch.x = t.clientX; touch.y = t.clientY;
        } else if (touch.mode === 'pinch' && e.touches.length === 2) {
            const [a, b] = e.touches;
            const dist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
            const x = (a.clientX + b.clientX) / 2, y = (a.clientY + b.clientY) / 2;
            state.pan.x += x - touch.x; state.pan.y += y - touch.y;
            const box = canvas.getBoundingClientRect();
            if (dist > 0) zoomAt(x - box.left, y - box.top, dist / touch.dist);
            touch.dist = dist; touch.x = x; touch.y = y;
        }
        scheduleRender(true);
    }, { passive: false });
    canvas.addEventListener('touchend', e => {
        const t = e.changedTouches[0];
        if (touch && touch.mode === 'pan' && hidden.twin && e.touches.length === 0 &&
            performance.now() - touch.t < 500 &&
            Math.hypot(t.clientX - touch.sx, t.clientY - touch.sy) <= 6) {
            const box = canvas.getBoundingClientRect();
            pickHat(t.clientX - box.left, t.clientY - box.top);
        }
        if (e.touches.length === 1) { // a finger lifted: keep panning with the rest
            const r = e.touches[0];
            touch = { mode: 'pan', x: r.clientX, y: r.clientY, sx: r.clientX, sy: r.clientY, t: performance.now() };
        } else if (e.touches.length === 0) touch = null;
    });
}

function startSweep() {
    if (state.sweep.playing) return;
    state.sweep.playing = true;
    btnPlay.disabled = true; btnPause.disabled = false;
    const tick = () => {
        const lim = 2 * LEVELS[state.level].nMax;
        const min = clampNum(Number(inputSweepMin.value), 1, lim), max = clampNum(Number(inputSweepMax.value), 1, lim);
        // A share of the range, so a pass takes as long on every level.
        const size = Math.max(1, Math.round(Math.abs(max - min) * Number(inputSweepStep.value) / 100));
        const step = size * state.sweep.direction;
        let next = Math.max(state.width, state.height) + step;
        if (next >= max) { next = max; state.sweep.direction = -1; }
        else if (next <= min) { next = min; state.sweep.direction = 1; }
        setCropSize(next);
        state.sweep.timer = setTimeout(tick, Number(inputSweepSpeed.value));
    };
    tick();
}

function stopSweep() {
    state.sweep.playing = false;
    btnPlay.disabled = false; btnPause.disabled = true;
    if (state.sweep.timer) clearTimeout(state.sweep.timer);
}

// ---- Shareable state ----
//
// The level, crop, offset, rendering and camera in the URL hash, so a found
// view can be shared or revisited. Defaults are left out; the hash is read once
// on load and rewritten (debounced) as the state changes. The camera is kept as
// the zoom relative to a fitted view (z) and the tile units from the crop's
// centre to the view's (x, y), so it shows the same place in any window size.
// Find my twin is its number of rings (twin) and, once a hat is picked, a point
// inside that hat (tx, ty), again from the crop's centre.

function writeHash() {
    const p = new URLSearchParams();
    if (state.level !== 6) p.set('l', state.level);
    if (state.width !== 1682 || state.height !== 1682) { p.set('w', state.width); p.set('h', state.height); }
    if (state.centerX !== 0) p.set('cx', state.centerX);
    if (state.centerY !== 0) p.set('cy', state.centerY);
    if (state.colorMode !== 'lineage') p.set('mode', state.colorMode);
    if (state.lineageDepth !== 1) p.set('depth', state.lineageDepth);
    if (state.fastMode) p.set('fast', '1');
    if (!state.lockAspect) p.set('lock', '0');
    if (hidden.angle !== HAT_ANGLE) p.set('morph', hidden.angle);
    if (hidden.twin) {
        p.set('twin', hidden.rings);
        if (hidden.ref) {
            const [ox, oy] = originFor(state.level), [tx, ty] = hatPoint(hidden.ref, HAT_INSIDE);
            p.set('tx', Number((tx - ox / SCALE).toFixed(3)));
            p.set('ty', Number((ty - oy / SCALE).toFixed(3)));
        }
    }
    const z = Number((state.zoom / fitZoom()).toPrecision(7));
    const [x, y] = [state.pan.x, state.pan.y].map(v => Number((-v / (SCALE * state.zoom)).toFixed(3)));
    if (z !== 1) p.set('z', z);
    if (x !== 0) p.set('x', x);
    if (y !== 0) p.set('y', y);
    const s = p.toString();
    const want = s ? '#' + s : '';
    if (location.hash !== want) history.replaceState(null, '', location.pathname + location.search + want);
}

let hashTimer = null;
function queueHash() {
    clearTimeout(hashTimer);
    hashTimer = setTimeout(writeHash, 150);
}

async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch { // blocked, or missing on a plain http:// page
        const box = document.createElement('textarea');
        box.value = text;
        document.body.append(box);
        box.select();
        const ok = document.execCommand('copy');
        box.remove();
        return ok;
    }
}

let shareTimer = null;
async function shareLink() {
    clearTimeout(hashTimer);
    settleMorph(); // the camera is only exact once settled
    writeHash(); // it may be a moment behind
    const url = location.href;
    const ok = await copyText(url);
    clearTimeout(shareTimer);
    shareReadout.textContent = ok ? 'link copied' : 'could not copy: use the address bar';
    shareTimer = setTimeout(() => { shareReadout.textContent = ''; }, 3000);
}

// Reads the state, and returns the camera and twin to apply once the level is
// set up.
function readHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    const num = (k, d, lo, hi) => { const s = p.get(k); return s === null || s === '' ? d : clampNum(Number(s), lo, hi); };
    const real = (k, d) => p.get(k) && Number.isFinite(Number(p.get(k))) ? Number(p.get(k)) : d;
    state.level = num('l', state.level, 1, MAX_LEVEL);
    state.width = num('w', state.width, 1, CROP_MAX);
    state.height = num('h', state.height, 1, CROP_MAX);
    state.centerX = num('cx', state.centerX, -CROP_MAX, CROP_MAX);
    state.centerY = num('cy', state.centerY, -CROP_MAX, CROP_MAX);
    const mode = p.get('mode');
    if (mode && ['lineage', 'radial', 'solid', 'mirrored'].includes(mode)) state.colorMode = mode;
    state.lineageDepth = num('depth', state.lineageDepth, 1, state.level + 1);
    if (p.get('fast') === '1') state.fastMode = true;
    if (p.get('lock') === '0') state.lockAspect = false;
    hidden.angle = num('morph', hidden.angle, 0, 90);
    return {
        camera: { z: real('z', 1), x: real('x', 0), y: real('y', 0) },
        twin: p.get('twin') ? { rings: Math.round(num('twin', 1, 0, 5)), x: real('tx', null), y: real('ty', null) } : null,
    };
}

function setCamera({ z, x, y }) {
    const fit = fitZoom();
    state.zoom = Math.min(8, Math.max(Math.min(8, fit * 0.2), fit * z)); // as in zoomAt
    state.pan = { x: -x * SCALE * state.zoom, y: -y * SCALE * state.zoom };
    scheduleRender();
}

function restoreTwin({ rings, x, y }) {
    inputTwin.checked = hidden.twin = true;
    inputRings.value = ringsValue.textContent = hidden.rings = rings;
    setTwinReadout(null);
    const [ox, oy] = originFor(state.level);
    const hat = x === null || y === null ? null : hatAt(ox / SCALE + x, oy / SCALE + y);
    if (hat) setTwinRef(hat);
}

function init() {
    const { camera, twin } = readHash();
    buildLevelButtons();
    setupEvents();
    setupHiddenControls();
    resizeCanvas();
    selectColorMode.value = state.colorMode;
    inputFastMode.checked = state.fastMode;
    inputLockAspect.checked = state.lockAspect;
    inputMorph.value = hidden.angle;
    setLevel(state.level);
    setCamera(camera);
    if (twin) restoreTwin(twin);
    if (hidden.angle !== HAT_ANGLE) morphZoom();
}

init();
