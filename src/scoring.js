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
  if (!Array.isArray(slabs)) return { points: 0, label: "Amount slabs invalid" };

  for (const s of slabs) {
    if (typeof s?.min !== "number") continue;
    const minOk = amount >= s.min;
    const maxOk = s.max == null ? true : amount <= s.max;
    if (minOk && maxOk) return s;
  }
  return { points: 0, label: "Amount slab not found" };
}

export function scoreTransaction(tx, config) {
  const reasons = [];
  const breakdown = {
    Amount: 0,
    Type: 0,
    CustomerRisk: 0,
    Time: 0,
    NewMerchant: 0,
    Failures: 0,
    Multiplier: 0
  };

  const addReason = (category, points, text) => {
    reasons.push({ category, points, text });
    breakdown[category] = (breakdown[category] ?? 0) + points;
  };

  // ---- Config guards (so missing keys don't crash) ----
  const typePoints = config?.typePoints ?? { UNKNOWN: 0 };
  const customerRiskPoints = config?.customerRiskPoints ?? { UNKNOWN: 0 };
  const timePoints = config?.timePoints ?? { UNKNOWN: 0 };
  const newMerchantPoints = config?.newMerchantPoints ?? { UNKNOWN: 0 };

  const failureCfg = config?.failureCount ?? { pointsPerFailure: 0, maxPoints: 0 };
  const pointsPerFailure = Number.isFinite(Number(failureCfg.pointsPerFailure)) ? Number(failureCfg.pointsPerFailure) : 0;
  const maxFailurePoints = Number.isFinite(Number(failureCfg.maxPoints)) ? Number(failureCfg.maxPoints) : 0;

  const missingAmtPts = config?.anomalyPoints?.missingAmount ?? 10;
  const negativeAmtPts = config?.anomalyPoints?.negativeAmount ?? 25;

  let score = 0;

  // Amount
  const amount = safeNumber(tx.amount);
  if (amount == null) {
    addReason("Amount", missingAmtPts, `Amount missing/invalid (+${missingAmtPts} fallback risk)`);
    score += missingAmtPts;
  } else if (amount < 0) {
    addReason("Amount", negativeAmtPts, `Negative amount detected (+${negativeAmtPts} anomaly)`);
    score += negativeAmtPts;
  } else {
    const slab = findAmountSlab(amount, config?.amountSlabs);
    addReason("Amount", slab.points, `${slab.label} (amount=${amount}) (+${slab.points})`);
    score += slab.points;
  }

  // Type
  const typeKey = normalizeEnum(tx.type, typePoints);
  const typePts = typePoints[typeKey] ?? typePoints.UNKNOWN ?? 0;
  addReason("Type", typePts, `Type=${typeKey} (+${typePts})`);
  score += typePts;

  // Customer risk
  const riskKey = normalizeEnum(tx.customerRisk, customerRiskPoints);
  const riskPts = customerRiskPoints[riskKey] ?? customerRiskPoints.UNKNOWN ?? 0;
  addReason("CustomerRisk", riskPts, `CustomerRisk=${riskKey} (+${riskPts})`);
  score += riskPts;

  // Time
  const timeKey = normalizeEnum(tx.time, timePoints);
  const timePts = timePoints[timeKey] ?? timePoints.UNKNOWN ?? 0;
  addReason("Time", timePts, `Time=${timeKey} (+${timePts})`);
  score += timePts;

  // New merchant
  const nmKey = normalizeEnum(tx.newMerchant, newMerchantPoints);
  const nmPts = newMerchantPoints[nmKey] ?? newMerchantPoints.UNKNOWN ?? 0;
  addReason("NewMerchant", nmPts, `NewMerchant=${nmKey} (+${nmPts})`);
  score += nmPts;

  // Failures (capped)
  const failures = clampNonNegativeInt(tx.failureCount, 0);
  const rawFailurePts = failures * pointsPerFailure;
  const failurePts = Math.min(rawFailurePts, maxFailurePoints);

  if (failures > 0) {
    addReason(
      "Failures",
      failurePts,
      `FailureCount=${failures} (+${failurePts}, capped at ${maxFailurePoints})`
    );
    score += failurePts;
  } else {
    addReason("Failures", 0, "FailureCount=0 (+0)");
  }

  // Multiplier for high-risk customers
  let finalScore = score;
  if (riskKey === "High") {
    const m = config?.multipliers?.highRiskCustomerExtraMultiplier ?? 1.0;
    finalScore = Math.round(score * m);
    const delta = finalScore - score;
    addReason("Multiplier", delta, `High-risk multiplier x${m} (score ${score} -> ${finalScore})`);
  }

  return {
    id: tx.id ?? "UNKNOWN_ID",
    finalScore,
    baseScore: score,
    breakdown,
    reasons
  };
}
