import assert from "node:assert/strict";
import { createNewWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { packSaveJsonl, packSaveGz, unpackSaveAny } from "../js/core/wcde/savefile.js";
const { w } = createNewWorld({ worldSeed: "jl", spec: { resolution: { targetCells: 3000 } } });
dispatch(w, { type: "founding.delegate", authority: A.ADMIN });
assert.ok(dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 2400 }).ok);
const p = await packSaveJsonl(w), bytes = new Uint8Array(await p.blob.arrayBuffer());
const r = await unpackSaveAny(bytes); assert.ok(r.ok, r.errors?.join());
const old = await unpackSaveAny((await packSaveGz(w)).bytes); assert.ok(old.ok, "旧 .ahw も読める");
{ const a = old.w.civ, b = r.w.civ, J = JSON.stringify; const diff = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => J(a[k]) !== J(b[k])); assert.deepEqual(diff, [], "旧形式で読み戻した状態と同じ"); }
const z = await packSaveJsonl(w, { plainMax: 1 }); assert.equal(z.ext, "jsonl.gz"); assert.ok((await unpackSaveAny(new Uint8Array(await z.blob.arrayBuffer()))).ok);
assert.equal((await unpackSaveAny(bytes.subarray(0, bytes.length - 200))).ok, false, "途中で切れたファイルは拒否");
console.log("OK", (p.blob.size / 1e6).toFixed(1), "MB", new TextDecoder().decode(bytes).split("\n").length, "行");
// ブラウザーと同じく、過去の記録を外部保存へ移した世界でも、全件が入る
const H = await import("../js/core/civ/history-store.js");
H.attachStore(w.civ, new H.HistoryStore(new H.MemoryBackend())); await H.flushAll(w.civ); assert.ok(H.hasExternal(w.civ), "外部保存になった");
const n = (await H.collectRecords(w.civ)).length, x = await packSaveJsonl(w), y = await unpackSaveAny(new Uint8Array(await x.blob.arrayBuffer()));
assert.ok(y.ok, y.errors?.join()); assert.equal((await H.collectRecords(y.w.civ)).length, n, "記録の件数が同じ"); console.log("OK external", n);
