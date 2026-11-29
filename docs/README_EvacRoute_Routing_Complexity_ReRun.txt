EVACROUTE — ROUTING COMPLEXITY RE-RUN PACKAGE

Main source:
- EvacRoute_ML_Integrated.html (last integrated website)
- Embedded map-data JSON and <script id="core"> are the source for graph and route functions.

Actual routing execution:
- Functions extracted and executed from the HTML core with Node.js:
  buildGraph, standaloneDijkstra, standaloneAstar, reverseDijkstra,
  forwardAstar, hybridSearch.
- Graph: V=30,884, E0=70,705 directed edges.
- Default origin node 20,207.
- Chosen shelter: GOR Sunter, node 13,692.
- Emergency mode for both baseline and ML scenario comparison.
- One warm-up plus 10 measurements per method.

Synthetic ML:
- Features from EvacRoute edges: length_m, highway, scenario_level.
- Label score: 0.65*scenario_level + 0.75*road_susceptibility(highway)
  + 0.30*normalized_length + Gaussian noise (seed 42).
- Class thresholds: 0.75, 1.50, 2.25.
- RF: 120 trees, max_depth=12, min_samples_leaf=3,
  class_weight=balanced_subsample, random_state=42.
- Train runs R0-R5 and test runs R6-R7 for each scenario.
- Macro F1=0.8922976; weighted F1=0.9219157.

Complexity accounting:
- Build graph structural units: V + E0 + 2E.
- Search counters are taken from code stats: popped, checked, relaxed, pushed, peak heap.
- Operation proxy N = V + E0 + 2E + popped + checked + pushed.
- Relaxed is a subset of checked and is not added again to avoid double counting.
- N is a high-level event count, not CPU instruction count.
- Runtime values are Node.js measurements in this execution environment; browser/laptop values may differ.

Important:
- Travel time in seconds/minutes is not algorithm runtime in milliseconds.
- ML labels and edge speed/delay are simulated assumptions.
- ML F1 measures agreement with the synthetic scenario labels, not real flood accuracy.
