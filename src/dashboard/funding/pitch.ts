// The pitch: which spot every shirt gets, and how it all is drawn. Everything is measured in
// pixels, so shirts never overlap: with a lot of them they get smaller, and what still doesn't
// fit is counted ("+3").
import { STAGES, type Side } from "./numbers";

/** A shirt as it's drawn: one contact, or everyone from the own network together. */
export type Shirt = {
  id: string;
  name: string;
  /** The small line under the name: "5 donors", "€165", "as a sponsor". */
  small: string;
  side: Side;
  look: "plain" | "captain" | "locked";
  stage: 0 | 1 | 2 | 3 | 4;
  ball: boolean;
};

export const esc = (text: unknown) =>
  String(text ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// ---------- Drawings ----------

const SHIRT = "M15 4 L4.5 9.5 L8 20 L13 18.2 L13 44 L35 44 L35 18.2 L40 20 L43.5 9.5 L33 4 C31 9 17 9 15 4 Z";
const COLLAR = "M15 4 C17 9 31 9 33 4";
const BALL = `<circle cx="12" cy="12" r="10.4" fill="#fff" stroke="#141414" stroke-width="1.6"/><path d="M12 7.4 L16.3 10.5 L14.7 15.6 H9.3 L7.7 10.5 Z" fill="#141414"/><path d="M12 7.4 V2 M16.3 10.5 L21.6 8.6 M14.7 15.6 L18 20.2 M9.3 15.6 L6 20.2 M7.7 10.5 L2.4 8.6" stroke="#141414" stroke-width="1.5" fill="none"/>`;
export const ball = (className = "", style = "") =>
  `<svg class="${className}" style="${style}" viewBox="0 0 24 24" aria-hidden="true">${BALL}</svg>`;

function shirt(look: Shirt["look"] | "new", side: Side) {
  const free = look === "locked" || look === "new";
  const [fill, collar] = free
    ? ["none", "#b9b3a5"]
    : look === "captain" ? ["#f5c400", "#1d2f6f"] : side === "supporters" ? ["#004b3b", "#f5c400"] : ["#f5c400", "#004b3b"];
  return `<svg class="shirt" viewBox="0 0 48 48" aria-hidden="true">
    <path d="${SHIRT}" fill="${fill}" ${free ? `stroke="${look === "new" ? "#6b6a66" : "#b9b3a5"}" stroke-dasharray="3 3"` : ""}/>
    ${look === "new" ? '<path d="M24 22 V34 M18 28 H30" stroke="#141414" stroke-width="2"/>' : `<path d="${COLLAR}" fill="none" stroke="${collar}" stroke-width="2.4"/>`}
    ${look === "captain" ? '<path d="M6.2 14.6 L13.2 12.2" stroke="#141414" stroke-width="3.6"/><text x="24" y="32" fill="#1d2f6f">C</text>' : ""}
  </svg>`;
}

export function chip(s: Shirt, selected: boolean, style = "") {
  const label = `${s.name}${s.small ? `, ${s.small}` : ""}, ${STAGES[s.stage]}${s.ball ? ", your ball" : ""}`;
  return `<button type="button" class="chip${s.stage === 4 ? " goal" : ""}${selected ? " sel" : ""}" data-shirt="${s.id}" style="${style}" aria-label="${esc(label)}" title="${esc(s.name)}">
    ${shirt(s.look, s.side)}${s.ball ? ball("ball") : ""}
    <span><b>${esc(s.name)}</b>${s.small ? `<small>${esc(s.small)}</small>` : ""}</span>
  </button>`;
}
export const newChip = (selected: boolean) =>
  `<button type="button" class="chip new${selected ? " sel" : ""}" data-do="new">${shirt("new", "supporters")}<span><b>New signing</b></span></button>`;
/** "+3": the shirts that don't fit any more. Clicking it lists everyone there. */
export const moreChip = (count: number, zone: number, side: Side | null, style = "") =>
  `<button type="button" class="chip more" data-do="more" data-zone="${zone}" data-side="${side ?? ""}" style="${style}" aria-label="${count} more, ${STAGES[zone]}" title="Show everyone"><span><b>+${count}</b></span></button>`;

// ---------- Who stands where ----------

// The zones from left to right, as parts of the width. The index is the stage.
const ZONES = [null, [0, 0.24], [0.24, 0.4775], [0.4775, 0.735], [0.735, 0.955]] as const;
const FIELD = 0.955; // after this comes the goal

/** The stage at a point on the pitch. Below the pitch is the bench. */
export function stageAt(x: number, y: number, width: number, height: number): 0 | 1 | 2 | 3 | 4 {
  if (y > height) return 0;
  const at = x / width;
  return at < ZONES[1][1] ? 1 : at < ZONES[2][1] ? 2 : at < ZONES[3][1] ? 3 : 4;
}

// From large to small. `two` is the extra height when a name needs a second line.
const SIZES = [
  { name: "l", width: 104, height: 88, two: 17, font: 14 },
  { name: "m", width: 92, height: 74, two: 15, font: 13 },
  { name: "s", width: 78, height: 59, two: 0, font: 12 },
] as const;
type Size = (typeof SIZES)[number];
type Box = { x: number; y: number; width: number; height: number };
type Group = { zone: 1 | 2 | 3 | 4; side: Side; shirts: Shirt[]; box: (size: Size) => Box };

const canvas = document.createElement("canvas").getContext("2d")!;
function textWidth(text: string, font: number) {
  canvas.font = `500 ${font}px "Inter Tight", system-ui, sans-serif`;
  return canvas.measureText(text).width;
}
const heightOf = (shirts: Shirt[], size: Size) =>
  size.height + (shirts.some((s) => textWidth(s.name, size.font) > size.width - 10) ? size.two : 0);

function room(group: Group, size: Size) {
  const box = group.box(size);
  const height = heightOf(group.shirts, size);
  const rows = Math.max(1, Math.floor(box.height / height));
  const columns = Math.max(1, Math.floor(box.width / size.width));
  return { box, height, rows, columns, total: rows * columns };
}

/** `room` is how wide the name can be: it may use the free space beside the shirt. */
type Spot = { shirt: Shirt | null; more: number; zone: number; side: Side | null; x: number; y: number; room: number; front: boolean };

/** Spreads the shirts over their zone like a formation, whoever has the ball in front. */
function formation(group: Group, size: Size): Spot[] {
  const { box, height, rows, columns, total } = room(group, size);
  let list = [...group.shirts].sort((a, b) => Number(a.ball) - Number(b.ball));
  let more = 0;
  if (list.length > total) {
    // Keep the ones that need something from us, and count the others.
    more = list.length - (total - 1);
    list = list.slice(more);
  }
  const n = list.length + (more ? 1 : 0);
  const used = Math.min(columns, Math.max(n > 1 ? 2 : 1, Math.ceil(n / rows)));
  const counts = Array.from({ length: used }, (_, i) => Math.floor(n / used) + (i < n % used ? 1 : 0));
  const even = used > 1 && counts.every((c) => c === counts[0]);
  const spots: Spot[] = [];
  let next = 0;
  counts.forEach((count, column) => {
    const cell = box.height / count;
    // Columns with the same number of shirts shift up and down, so they don't stand in rows.
    const shift = even ? (column % 2 ? 1 : -1) * Math.max(0, Math.min((cell - height) / 2, cell * 0.24)) : 0;
    for (let i = 0; i < count; i++) {
      const isMore = more > 0 && next === 0;
      const shirt = isMore ? null : list[next - (more ? 1 : 0)];
      next++;
      spots.push({
        shirt, more: isMore ? more : 0, zone: group.zone, side: group.side, front: column === used - 1,
        x: box.x + ((column + 0.5) / used) * box.width,
        y: box.y + (i + 0.5) * cell + shift,
        room: box.width / used - 2,
      });
    }
  });
  return spots;
}

function lineUp(shirts: Shirt[], width: number, height: number) {
  const boss = shirts.find((s) => s.look === "captain" && s.stage > 0);
  const groups: Group[] = [];
  for (const zone of [1, 2, 3, 4] as const) {
    for (const side of ["supporters", "sponsors"] as const) {
      const own = shirts.filter((s) => s !== boss && s.stage === zone && s.side === side);
      if (!own.length) continue;
      const box = (size: Size): Box => {
        // The captain plays in the middle, and the first zone has the name of the wing in it.
        const middle = boss?.stage === zone ? size.height / 2 + 2 : 3;
        const edge = zone === 1 ? 34 : 6;
        const [from, to] = ZONES[zone];
        const x = from * width + 3;
        const y = side === "supporters" ? edge : height / 2 + middle;
        return { x, y, width: to * width - 3 - x, height: height / 2 - middle - edge };
      };
      groups.push({ zone, side, shirts: own, box });
    }
  }
  // One size for everyone: the largest that fits everywhere.
  const size = SIZES.find((s) => groups.every((g) => g.shirts.length <= room(g, s).total)) ?? SIZES[SIZES.length - 1];
  const spots = groups.flatMap((g) => formation(g, size));
  if (boss) {
    const [from, to] = ZONES[boss.stage as 1 | 2 | 3 | 4];
    spots.push({ shirt: boss, more: 0, zone: boss.stage, side: null, front: true, x: ((from + to) / 2) * width, y: height / 2, room: (to - from) * width - 8 });
  }
  return { size, spots };
}

// ---------- The pitch ----------

function field(width: number, height: number, spots: Spot[], arrows: boolean) {
  const end = FIELD * width;
  const part = (x: number, y: number) => [x * width, y * height] as const;
  const line = 'fill="none" stroke="#004b3b" stroke-opacity="0.42" stroke-width="1.5"';
  const rect = (x1: number, y1: number, x2: number, y2: number, style: string) => {
    const [a, b] = part(x1, y1);
    const [c, d] = part(x2, y2);
    return `<rect x="${a}" y="${b}" width="${c - a}" height="${d - b}" ${style}/>`;
  };
  const round = Math.min(height * 0.15, width * 0.085);
  const [boxX] = part(ZONES[4][0], 0);
  const net = { x: end, y: height * 0.384, width: width * 0.034, height: height * 0.232 };
  return `<svg class="lines" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true">
    ${ZONES.slice(1).map((zone, i) => rect(zone![0], 0, zone![1], 1, `fill="${i % 2 ? "#f7f5f0" : "#eeebe1"}"`)).join("")}
    <rect x="0.75" y="0.75" width="${end - 1.5}" height="${height - 1.5}" ${line}/>
    <path d="M${end / 2} 0 V${height}" ${line}/>
    <circle cx="${end / 2}" cy="${height / 2}" r="${round}" ${line}/>
    ${rect(0, 0.22, 0.12, 0.78, line)}${rect(0, 0.36, 0.046, 0.64, line)}
    ${rect(ZONES[4][0], 0.09, FIELD, 0.91, line)}${rect(0.889, 0.32, FIELD, 0.68, line)}
    <path d="M${boxX} ${height * 0.37} Q${boxX - 34} ${height / 2} ${boxX} ${height * 0.63}" ${line}/>
    <g stroke="#141414" fill="none">
      <g stroke-opacity="0.35">
        ${[0.25, 0.5, 0.75].map((i) => `<path d="M${net.x + net.width * i} ${net.y} v${net.height}"/>`).join("")}
        ${[1, 2, 3, 4, 5].map((i) => `<path d="M${net.x} ${net.y + (net.height * i) / 6} h${net.width}"/>`).join("")}
      </g>
      <rect x="${net.x}" y="${net.y}" width="${net.width}" height="${net.height}" stroke-width="2.5"/>
    </g>
    <defs><marker id="tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M1 1 L9 5 L1 9" fill="none" stroke="#141414" stroke-width="1.8"/></marker></defs>
    ${arrows ? spots
      .filter((s) => s.shirt?.ball && s.front && s.zone < 4)
      .map((s) => `<path d="M${s.x + 41} ${s.y - 12} q 30 -22 62 -8" fill="none" stroke="#141414" stroke-width="2" stroke-dasharray="6 5" marker-end="url(#tip)"/>`)
      .join("") : ""}
  </svg>`;
}

/** Everything inside the pitch, for a pitch of this many pixels. */
export function pitch(shirts: Shirt[], selected: string | null, width: number, height: number) {
  const { size, spots } = lineUp(shirts, width, height);
  const at = (s: Spot) => `left:${s.x}px;top:${s.y}px;--room:${Math.min(s.room, 170)}px;--zone:${s.zone % 2 ? "#eeebe1" : "#f7f5f0"}`;
  return {
    size: size.name,
    html: `${field(width, height, spots, size.name !== "s")}
      <span class="wing top"><i class="green"></i>Supporters</span>
      <span class="wing bottom"><i class="yellow"></i>Sponsors</span>
      ${spots.map((s) => s.shirt
        ? chip(s.shirt, s.shirt.id === selected, at(s))
        : moreChip(s.more, s.zone, s.side, at(s))).join("")}`,
  };
}

/** The names of the zones above the pitch. */
export const zoneNames = () =>
  ZONES.slice(1).map((zone, i) => `<span style="left:${((zone![0] + zone![1]) / 2) * 100}%">${STAGES[i + 1]}</span>`).join("");
