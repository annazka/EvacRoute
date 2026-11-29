import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (name) => readFile(path.join(root, name), "utf8");
const json = async (name) => JSON.parse(await read(name));
const manifest = await json("source-manifest.json");
for (const entry of manifest.files) {
  const bytes = await readFile(path.join(root, entry.path));
  assert.equal(bytes.length, entry.bytes, entry.path);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), entry.sha256, entry.path);
}

const html = await read("EvacRoute_ML_Integrated.html");
const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
for (const [, attr, source] of scripts) {
  if (!attr.includes("application/json")) new vm.Script(source);
  assert.ok(!/\bsrc\s*=/.test(attr), "External script dependency");
}
assert.ok(!/<link[^>]*rel=["']stylesheet["'][^>]*>/i.test(html));
assert.ok(!/\bfetch\s*\(/.test(html), "Unexpected automatic network fetch");
const data = JSON.parse(scripts.find((s) => s[1].includes('id="map-data"'))[2]);
assert.equal(data.nodes.length, 30884);
assert.equal(data.edges.length, 70705);
const context = vm.createContext({ performance, module: { exports: {} } });
vm.runInContext(scripts.find((s) => s[1].includes('id="core"'))[2], context);
const api = context.module.exports;

const model = await json("models/evacroute_random_forest_model_retrained.json");
assert.equal(model.trees.length, 120);
let nodes = 0;
for (const t of model.trees) {
  const count = t.feature.length;
  nodes += count;
  for (const key of ["children_left", "children_right", "threshold", "values"])
    assert.equal(t[key].length, count);
  for (let i = 0; i < count; i++) {
    assert.equal(t.values[i].length, 4);
    assert.ok(t.values[i].every((v) => Number.isFinite(v) && v >= 0));
    assert.ok(t.values[i].reduce((a, b) => a + b, 0) > 0);
    if (t.children_left[i] === -1) assert.equal(t.children_right[i], -1);
    else {
      // sklearn stores descendants after parents, so these bounds also rule out cycles.
      assert.ok(t.children_left[i] > i && t.children_left[i] < count);
      assert.ok(t.children_right[i] > i && t.children_right[i] < count);
      assert.ok(t.feature[i] >= 0 && t.feature[i] < model.feature_names.length);
      assert.ok(Number.isFinite(t.threshold[i]));
    }
  }
}
const mlContext = vm.createContext({ modelInput: model });
const ml = html.slice(
  html.indexOf("let erFloodModel = null;"),
  html.indexOf("function erInstallMLPanel()"),
);
assert.ok(ml.length > 100);
vm.runInContext(ml + "\nerFloodModel = erValidateModel(modelInput);", mlContext);
const predict = vm.runInContext("erPredictForest", mlContext);
const vector = vm.runInContext("erFeatureVector", mlContext);
const changes = {},
  predictedCounts = [0, 0, 0, 0];
let vehicleEdges = 0;
for (const [id, edge] of data.edges.entries()) {
  if (edge[8] === false) continue;
  const p = predict(model, vector(edge, 2));
  assert.ok([0, 1, 2, 3].includes(p.classId));
  assert.ok(Math.abs(p.probabilities.reduce((a, b) => a + b, 0) - 1) < 1e-8);
  vehicleEdges++;
  predictedCounts[p.classId]++;
  if (p.classId > 0)
    changes[id] = {
      risk: p.classId,
      speed: 20 * model.speed_factors[p.classId],
      delaySec: model.delay_seconds[p.classId],
    };
}
assert.equal(vehicleEdges, 46560);

// A small known-cost case verifies seconds and delay independently of the large graph.
assert.equal(
  api.edgeState({ edges: [[0, 1, null, 1000]] }, 0, { 0: { speed: 20, delaySec: 60 } }).seconds,
  240,
);
assert.throws(() => api.edgeState({ edges: [[0, 1, null, 1000]] }, 0, { 0: { delaySec: -1 } }));
const results = await json("results/routing/EvacRoute_Route_Benchmark_Actual.json");
const targets = data.shelters.map((s, id) => ({ id, node: s.node }));
const report = [];
for (const [key, edits] of [
  ["baseline", {}],
  ["predicted", changes],
]) {
  const expected = results[key];
  const route = api.hybridSearch(data, edits, data.origin, targets, "emergency");
  assert.ok(route.found);
  assert.equal(data.shelters[route.shelter].name, expected.shelterName);
  assert.ok(Math.abs(route.seconds - expected.selectedRoute.travelSeconds) < 1e-6);
  const target = data.shelters[route.shelter].node;
  const dijkstra = api.standaloneDijkstra(data, edits, data.origin, target, "emergency");
  const astar = api.standaloneAstar(data, edits, data.origin, target, "emergency");
  for (const r of [route, dijkstra, astar]) {
    assert.ok(Math.abs(r.seconds - route.seconds) < 1e-6);
    const seconds = r.edges.reduce((sum, id) => sum + api.edgeState(data, id, edits).seconds, 0);
    assert.ok(Math.abs(seconds - r.seconds) < 1e-6);
    assert.ok(r.edges.every((id) => data.edges[id][8] !== false && (edits[id]?.risk ?? 0) <= 2));
  }
  const graph = api.buildGraph(data, edits, "emergency");
  const accepted = graph.adj.reduce((sum, list) => sum + list.length, 0);
  assert.equal(accepted, expected.acceptedEdges);
  report.push({ scenario: key, accepted, seconds: route.seconds, methodsAgree: true });
}
assert.equal(
  api.shelterEligible(
    { active: true, medical: false, capacity: 20, occupants: 10, overload: 2 },
    "critical",
    2,
  ),
  false,
);
assert.equal(
  api.shelterEligible(
    { active: true, medical: true, capacity: 20, occupants: 20, overload: 2 },
    "critical",
    2,
  ),
  true,
);
assert.equal(
  api.shelterEligible(
    { active: true, medical: true, capacity: 20, occupants: 20, overload: 2 },
    "normal",
    2,
  ),
  false,
);

const metrics = await json("results/ml/EvacRoute_ML_Evaluation_Results_Retrained.json");
const combined = await json("results/EvacRoute_Experiment_Results_ReRun.json");
assert.deepEqual(combined.ml_metrics, metrics);
assert.deepEqual(combined.route_benchmark, results);
const cm = metrics.cm;
const total = cm.flat().reduce((a, b) => a + b, 0);
const precision = [],
  recall = [],
  f1 = [],
  support = [];
for (let c = 0; c < 4; c++) {
  const actual = cm[c].reduce((a, b) => a + b, 0),
    predicted = cm.reduce((sum, row) => sum + row[c], 0);
  const p = cm[c][c] / predicted,
    r = cm[c][c] / actual;
  precision.push(p);
  recall.push(r);
  f1.push((2 * p * r) / (p + r));
  support.push(actual);
}
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
assert.ok(Math.abs(cm.reduce((sum, row, i) => sum + row[i], 0) / total - metrics.accuracy) < 1e-12);
assert.ok(Math.abs(mean(precision) - metrics.precision_macro) < 1e-12);
assert.ok(Math.abs(mean(recall) - metrics.recall_macro) < 1e-12);
assert.ok(Math.abs(mean(f1) - metrics.f1_macro) < 1e-12);
assert.ok(
  Math.abs(f1.reduce((sum, f, i) => sum + f * support[i], 0) / total - metrics.f1_weighted) < 1e-12,
);
assert.equal(total, vehicleEdges * 8);
assert.equal(
  Object.values(metrics.counts).reduce((a, b) => a + b, 0),
  vehicleEdges * 32,
);
const lines = (await read("results/routing/EvacRoute_Operation_Counts_ReRun.csv"))
  .trim()
  .split(/\r?\n/);
const headers = lines.shift().split(",");
assert.equal(lines.length, 6);
for (const line of lines) {
  const row = Object.fromEntries(line.split(",").map((v, i) => [headers[i], v]));
  const n = (key) => Number(row[key]);
  assert.equal(n("build_units"), n("V") + n("E0") + 2 * n("E"));
  assert.equal(n("search_event_units"), n("popped") + n("checked") + n("pushed"));
  assert.equal(n("total_proxy_N"), n("build_units") + n("search_event_units"));
}
const notebook = await json("notebooks/EvacRoute_Routing_Complexity_Rerun.ipynb");
assert.equal(notebook.nbformat, 4);
console.log(
  JSON.stringify(
    {
      sourceFilesVerified: manifest.files.length,
      inlineScriptSyntax: "valid",
      externalRuntimeDependencies: 0,
      modelTrees: model.trees.length,
      modelNodes: nodes,
      modelFeatureOrder: "compatible",
      scenario2PredictedCounts: predictedCounts,
      routing: report,
      confusionMatrixSamples: total,
      classificationMetrics: "consistent",
      operationProxyRows: lines.length,
      notebookCells: notebook.cells.length,
      knownLimitations: "See docs/KNOWN_ISSUES.md",
    },
    null,
    2,
  ),
);
