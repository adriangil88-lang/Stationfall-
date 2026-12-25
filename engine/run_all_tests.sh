#!/bin/sh
# Regression suite: rule tests + rule-audit (self-play) + replay audit. Exit code != 0 on any failure.
cd "$(dirname "$0")" || exit 1
set -e
for t in test_basic test_sys test_sec test_turn test_projx test_clones test_doctor test_drones test_shred test_variants test_telepathy test_grey test_powers test_ratitem test_revive test_sec2 test_clausulas test_clausulas2 test_clausulas3 test_clausulas4 test_clausulas5 test_clausulas6 test_clausulas7 test_clausulas8 test_clausulas9 test_clausulas10 test_clausulas11 test_clausulas12; do echo "== $t"; node $t.js >/dev/null; done
echo "== audit"; node audit.js 40 | tail -2
echo "== audit_replay"; node audit_replay.js 20 | tail -2
echo "ALL OK"
