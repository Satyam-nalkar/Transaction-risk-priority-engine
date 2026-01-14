function normalizeEnum(value, allowedMap, unknownKey = "UNKNOWN") {
  if (typeof value !== "string" || !value.trim()) return unknownKey;
  const v = value.trim();
  return Object.prototype.hasOwnProperty.call(allowedMap, v) ? v : unknownKey;
}

function safeNumber(n) {
  const x = Number(n);
  return Number.isFinite(x) ? x : null;
}

function clampNonNegativeInt(n, fallback = 0) {
  const x = Number(n);
  if (!Number.isFinite(x)) return fallback;
  return Math.max(0, Math.floor(x));
}

function findAmountSlab(amount, slabs) {
  for (const s of slabs) {
    const minOk = amount >= s.min;
    const maxOk = s.max == null ? true : amount <= s.max;
    if (minOk && maxOk) return s;
  }
  // Fallback: if config slabs are wrong
  return { points: 0, label: "Amount slab not found" };
}

export function scoreTransaction(tx, config) {
  const reasons = [];
  let score = 0;

  // Basic validation + edge cases
  const amount = safeNumber(tx.amount);
  if (amount == null) {
    reasons.push({ points: 10, text: "Amount missing/invalid (+10 fallback risk)" });
    score += 10;
  } else if (amount < 0) {
    reasons.push({ points: 25, text: "Negative amount detected (+25 anomaly)" });
    score += 25;
  } else {
    const slab = findAmountSlab(amount, config.amountSlabs);
    reasons.push({ points: slab.points, text: `${slab.label} (amount=${amount}) (+${slab.points})` });
    score += slab.points;
  }

  // Type
  const typeKey = normalizeEnum(tx.type, config.typePoints);
  const typePts = config.typePoints[typeKey];
  reasons.push({ points: typePts, text: `Type=${typeKey} (+${typePts})` });
  score += typePts;

  // Customer Risk
  const riskKey = normalizeEnum(tx.customerRisk, config.customerRiskPoints);
  const riskPts = config.customerRiskPoints[riskKey];
  reasons.push({ points: riskPts, text: `CustomerRisk=${riskKey} (+${riskPts})` });
  score += riskPts;

  // Time
  const timeKey = normalizeEnum(tx.time, config.timePoints);
  const timePts = config.timePoints[timeKey];
  reasons.push({ points: timePts, text: `Time=${timeKey} (+${timePts})` });
  score += timePts;

  // New Merchant
  const nmKey = normalizeEnum(tx.newMerchant, config.newMerchantPoints);
  const nmPts = config.newMerchantPoints[nmKey];
  reasons.push({ points: nmPts, text: `NewMerchant=${nmKey} (+${nmPts})` });
  score += nmPts;

  // Failure Count (capped)
  const failures = clampNonNegativeInt(tx.failureCount, 0);
  const rawFailurePts = failures * config.failureCount.pointsPerFailure;
  const failurePts = Math.min(rawFailurePts, config.failureCount.maxPoints);
  if (failures > 0) {
    reasons.push({
      points: failurePts,
      text: `FailureCount=${failures} (+${failurePts}, capped at ${config.failureCount.maxPoints})`
    });
    score += failurePts;
  } else {
    reasons.push({ points: 0, text: "FailureCount=0 (+0)" });
  }

  // Optional multiplier: High risk customers get slightly boosted priority
  let finalScore = score;
  if (riskKey === "High") {
    const m = config.multipliers?.highRiskCustomerExtraMultiplier ?? 1.0;
    finalScore = Math.round(score * m);
    reasons.push({
      points: finalScore - score,
      text: `High-risk multiplier x${m} (score ${score} -> ${finalScore})`
    });
  }

  return {
    id: tx.id ?? "UNKNOWN_ID",
    finalScore,
    baseScore: score,
    reasons
  };
}
