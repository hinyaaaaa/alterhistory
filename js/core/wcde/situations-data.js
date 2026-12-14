// v7.6.1: 局面のテンプレート全体（sit-*.js を読み込み、引き出し口を 1 つにまとめる）。
export * from "./situations-lib.js";
import { TEMPLATES } from "./situations-lib.js";
import "./sit-religion.js";
import "./sit-state.js";
import "./sit-economy.js";
import "./sit-nature.js";
import "./sit-world.js";
import "./sit-legend.js";
import "./sit-odd.js";
export const TPL_BY_ID = Object.freeze(Object.fromEntries(TEMPLATES.map((t) => [t.id, t])));
