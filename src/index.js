import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scoreTransaction } from "./scoring.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadJson(relPath) {
  const p = path.join(__dirname, relPath);
  try {
    const raw = fs.readFileSync(p, "utf8");
    return JSON.parse(raw);
  } catch (err) {

    throw new Error(`Failed to load JSON at ${p}. ${err.message}`);
  }
}

function assertConfig(config) {
  if (!config || typeof config !== "object") throw new Error("Invalid config: not an object");

  if (!Array.isArray(config.amountSlabs) || config.amountSlabs.length === 0) {
    throw new Error("Invalid config: amountSlabs missing/empty");
  }

  const requiredMaps = ["typePoints", "customerRiskPoints", "timePoints", "newMerchantPoints", "failureCount"];
  for (const key of requiredMaps) {
    if (!config[key]) throw new Error(`Invalid config: ${key} missing`);
  }

  if (
    typeof config.failureCount.pointsPerFailure !== "number" ||
    typeof config.failureCount.maxPoints !== "number"
  ) {
    throw new Error("Invalid config: failureCount.pointsPerFailure/maxPoints must be numbers");
  }
}

function formatReasons(reasons) {
  return [...reasons]
    .sort((a, b) => (b.points ?? 0) - (a.points ?? 0))
    .map(r => `- ${r.text}`)
    .join("\n");
}

function compareTransactions(a, b) {
  // primary: higher score first
  const s = b.scoring.finalScore - a.scoring.finalScore;
  if (s !== 0) return s;

  // tiebreaker: higher amount first (only if valid numbers)
  const aAmt = Number(a.amount);
  const bAmt = Number(b.amount);
  const aOk = Number.isFinite(aAmt);
  const bOk = Number.isFinite(bAmt);

  if (aOk && bOk) {
    const d = bAmt - aAmt;
    if (d !== 0) return d;
  } else if (bOk && !aOk) {
    // prefer valid amount over invalid
    return 1;
  } else if (aOk && !bOk) {
    return -1;
  }

  // final: id ascending for deterministic output
  return String(a.scoring.id).localeCompare(String(b.scoring.id));
}

function printPrioritized(scored) {
  console.log("=== Prioritized Transactions (Highest first) ===\n");

  for (let i = 0; i < scored.length; i++) {
    const tx = scored[i];
    const { id, finalScore, baseScore, reasons } = tx.scoring;

    console.log(
      `${i + 1}. ${id} | priorityScore=${finalScore} (base=${baseScore}) | amount=${tx.amount} | type=${tx.type}`
    );
    console.log(formatReasons(reasons));
    console.log("");
  }
}

function main() {
  const config = loadJson("./config/weights.json");
  assertConfig(config);

  const transactions = loadJson("./data/transactions.json");
  if (!Array.isArray(transactions)) {
    throw new Error("Invalid transactions.json: expected an array of transactions");
  }

  const scored = transactions.map(tx => ({ ...tx, scoring: scoreTransaction(tx, config) }));
  scored.sort(compareTransactions);

  printPrioritized(scored);
}

main();
