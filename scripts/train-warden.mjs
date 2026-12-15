import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { examples, terms, score } from "../lib/warden-model.mjs";

function train(pairs) {
  const rows = pairs.flatMap(([good,bad])=>[[terms(good),1],[terms(bad),0]]);
  const model = {bias:0,weights:Object.create(null)};
  for (let epoch=0;epoch<100;epoch++) {
    for (const [features,label] of rows) {
      let logit = model.bias;
      for (const term of features) logit += model.weights[term] ?? 0;
      const residual = label-1/(1+Math.exp(-logit));
      model.bias += 0.02*residual;
      for (const term of features) {
        const weight = model.weights[term] ?? 0;
        model.weights[term] = weight+0.02*(residual-0.02*weight);
      }
    }
  }
  return model;
}

let correct = 0;
const models = {};
for (const [criterion,pairs] of Object.entries(examples)) {
  const heldOut = train(pairs.slice(0,-1));
  const [good,bad] = pairs.at(-1);
  correct += Number(score(good,heldOut).score > score(bad,heldOut).score);
  models[criterion] = train(pairs);
}
assert.ok(correct >= 4, "Held-out synthetic examples must separate better and worse answers");
console.log(`Held-out comparison: ${correct}/5 synthetic pairs ranked as expected.`);
writeFileSync(new URL("../lib/warden-weights.json",import.meta.url),JSON.stringify({version:"synthetic-v1",models})+"\n");
