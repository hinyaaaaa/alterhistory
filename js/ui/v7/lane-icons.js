// v7.12: 技術の分野の図柄。文字（◐ ❀ ⚙ など）をやめ、線画の図にそろえた（24×24。色は currentColor）。
const D = {
  food: "M4 11h16a8 8 0 0 1-16 0z M8 7c0-1.5 1-2 1-3 M12 7c0-1.5 1-2 1-3 M16 7c0-1.5 1-2 1-3",
  agri: "M12 21v-8 M12 13c-4 0-6-3-6-6 4 0 6 2 6 6 M12 13c0-3 2-5 6-5 0 3-2 5-6 5",
  water: "M3 7c3-3 6 3 9 0s6 3 9 0 M3 13c3-3 6 3 9 0s6 3 9 0 M3 19c3-3 6 3 9 0s6 3 9 0",
  mat: "M12 3l8 6-8 12L4 9z M4 9h16 M9 9l3 12 3-12 M12 3L9 9 M12 3l3 6",
  bld: "M4 21V9l8-5 8 5v12 M9 21v-6h6v6 M4 21h16",
  mech: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2",
  energy: "M13 2L5 14h6l-1 8 8-12h-6z",
  trans: "M3 12h15 M13 6l6 6-6 6 M3 6v12",
  comm: "M12 12v9 M8 21h8 M7 8a7 7 0 0 1 10 0 M4.5 5.5a10.5 10.5 0 0 1 15 0 M9.5 10.5a3.5 3.5 0 0 1 5 0",
  sci: "M17 4H6l6 8-6 8h11",
  med: "M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z",
  bio: "M8 3c0 5 8 5 8 9s-8 4-8 9 M16 3c0 5-8 5-8 9s8 4 8 9 M9 7h6 M9 17h6",
  chem: "M9 3h6 M10 3v6l-5 10a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-10V3 M8 15h8",
  digi: "M7 7h10v10H7z M10 10h4v4h-4z M9 3v4 M15 3v4 M9 17v4 M15 17v4 M3 9h4 M3 15h4 M17 9h4 M17 15h4",
  ai: "M12 5m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M5 18m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M19 18m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M12 7v4 M12 11l-6 6 M12 11l6 6",
  econ: "M12 3a9 9 0 1 0 .01 0 M8 10h8 M8 14h8 M12 7v10",
  gov: "M12 3v18 M5 7h14 M5 7l-3 7a3 3 0 0 0 6 0z M19 7l-3 7a3 3 0 0 0 6 0z M8 21h8",
  ideo: "M9 18h6 M10 21h4 M12 3a6 6 0 0 0-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 0 0-4-10z",
  edu: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z M4 19V5 M9 7h6",
  future: "M12 3l2 6 6 3-6 3-2 6-2-6-6-3 6-3z",
  mil: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M12 8v8 M8 12h8",
  base: "M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0",
};
const NS = "http://www.w3.org/2000/svg";
export function laneIcon(id, size = 22) {
  const s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", size); s.setAttribute("height", size); s.setAttribute("class", "lane-ic");
  s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "1.7"); s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round");
  const p = document.createElementNS(NS, "path"); p.setAttribute("d", D[id] ?? D.base); s.appendChild(p); return s;
}
