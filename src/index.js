import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scoreTransaction } from "./scoring.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadJson(relPath) {
  const p = path.join(__dirname, relPath);
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

function formatReasons(reasons) {
  // show most important reasons first
  const sorted = [...reasons].sort((a, b) => (b.points ?? 0) - (a.points ?? 0));
  return sorted.map(r => `- ${r.text}`).join("\n");
}

function main() {
  const config = loadJson("./config/weights.json");
  const transactions = loadJson("./data/transactions.json");

  const scored = transactions.map(tx => {
    const s = scoreTransaction(tx, config);
    return { ...tx, scoring: s };
  });

  scored.sort((a, b) => {
    // primary: higher score first
    if (b.scoring.finalScore !== a.scoring.finalScore) return b.scoring.finalScore - a.scoring.finalScore;
    // tiebreaker: higher amount first (if valid)
    const aAmt = Number(a.amount);
    const bAmt = Number(b.amount);
    const aOk = Number.isFinite(aAmt);
    const bOk = Number.isFinite(bAmt);
    if (aOk && bOk && bAmt !== aAmt) return bAmt - aAmt;
    // final: id asc
    return String(a.scoring.id).localeCompare(String(b.scoring.id));
  });

  console.log("=== Prioritized Transactions (Highest first) ===\n");
  scored.forEach((tx, idx) => {
    const { id, finalScore, baseScore, reasons } = tx.scoring;
    console.log(
      `${idx + 1}. ${id} | priorityScore=${finalScore} (base=${baseScore}) | amount=${tx.amount} | type=${tx.type}`
    );
    console.log(formatReasons(reasons));
    console.log("");
  });
}

main();
