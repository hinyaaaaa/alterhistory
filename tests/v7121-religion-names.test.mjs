import assert from "node:assert/strict";
import { sectName, religionRoot } from "../js/core/wcde/domains/naming.js";
for (const root of ["アカ教", "アカ信仰", "アカの道", "アカの教え"]) {
  assert.equal(religionRoot(root), root);
  assert.equal(sectName(root, "イロ"), `${root}イロ派`);
  assert.equal(sectName(sectName(root, "イロ"), "ウミ"), `${root}ウミ派`, "派は重ねない");
}
console.log("OK   分派の名は、元の名に派を 1 つだけ付ける");
