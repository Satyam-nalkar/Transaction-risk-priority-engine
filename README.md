# Transaction Risk & Priority Engine (Node.js)

## 1) Understanding of the Problem
In a fintech system, many transactions happen continuously and not all require the same attention.  
The goal of this assignment is to design a **rule-based Transaction Risk & Priority Scoring system** that:
- evaluates multiple signals (amount, customer risk, timing, merchant history, failures, etc.),
- calculates a **priority score** per transaction, and
- outputs transactions in the order they should be **reviewed/processed**, along with clear reasoning. :contentReference[oaicite:1]{index=1}

This solution focuses on **clarity, explainability, and configurable scoring**, rather than UI or complex ML. :contentReference[oaicite:2]{index=2}

---

## 2) Scoring / Prioritization Logic Designed
Each transaction receives a **base score** computed from weighted factors.  
Then a small multiplier is applied for high-risk customers to ensure they get reviewed earlier when scores are close.

### Factors Used (with “why it matters”)
1. **Amount Slabs**
   - Higher amounts have higher potential impact (loss exposure), so they get higher points.

2. **Transaction Type (UPI / Wallet / Card / NetBanking)**
   - Different rails can have different risk characteristics and operational handling; points are configurable.

3. **Customer Risk (Low / Medium / High)**
   - Higher-risk customer profiles get more points to prioritize investigation.

4. **Time (Business vs Non-Business Hours)**
   - Non-business hours are treated as higher-risk due to increased anomaly likelihood and lower oversight.

5. **New Merchant (Yes/No)**
   - New merchants have less transaction history, so “Yes” gets more points.

6. **Failure Count**
   - Repeated failures can indicate abuse/testing patterns. Points are added per failure and **capped** to avoid runaway scores.

### Multiplier
- If `CustomerRisk = High`, apply a small multiplier (default **1.15**) to boost final priority:
  - This emphasizes urgent review for already high-risk profiles.

### Configurable Weights
All weights and slabs are defined in:
- `src/config/weights.json`

This keeps logic readable and allows easy tuning without changing code.

---

## 3) Assumptions and Trade-offs
### Assumptions
- A **rule-based** approach is acceptable/preferred because the case study values explainability and clarity.
- “New Merchant = Yes” is considered riskier due to limited historical signals.
- Non-business hours carry more operational risk.

### Trade-offs
- **Pros:** simple, transparent, explainable decisions; easy to tune.
- **Cons:** not statistically calibrated to real fraud labels; may need tuning with real data.

---

## 4) AI Tools Usage (Where and How)
AI tools were used only as an **assistant**, specifically for:
- suggesting clean project structure,
- helping draft/refine README wording,
- improving code readability and edge-case handling.

The **scoring logic, weights, and final decisions** were defined and reviewed manually to ensure the system is not AI-driven. :contentReference[oaicite:3]{index=3}

---

## 5) What I Would Improve with More Time
- Add automated tests (unit tests) for scoring and edge cases.
- Add CLI support (input file path, output format JSON/text).
- Add factor-wise breakdown totals (e.g., separate “risk score” and “impact score”).
- Calibrate weights using historical labeled data and evaluate precision/recall.

---

## 6) Edge Cases Handled
- Missing/invalid amount → fallback risk points added.
- Negative amount → treated as anomaly.
- Unknown enum values (type/time/risk/newMerchant) → mapped to `UNKNOWN`.
- Failure count → coerced to non-negative integer and capped.

---

## 7) How to Run
**Requirements:** Node.js (18+)

```bash
npm install
npm run start




=== Prioritized Transactions (Highest first) ===

1. TXN1002 | priorityScore=131 (base=114) | amount=75000 | type=Card
- CustomerRisk=High (+30)
- Very high amount (amount=75000) (+28)
- NewMerchant=Yes (+18)
- High-risk multiplier x1.15 (score 114 -> 131)
- FailureCount=2 (+14, capped at 28)
- Type=Card (+12)
- Time=Non-Business Hours (+12)

2. TXN1007 | priorityScore=121 (base=105) | amount=150000 | type=NetBanking
- Extreme amount (amount=150000) (+40)
- CustomerRisk=High (+30)
- NewMerchant=Yes (+18)
- High-risk multiplier x1.15 (score 105 -> 121)
- Type=NetBanking (+10)
- FailureCount=1 (+7, capped at 28)
- Time=Business Hours (+0)

3. TXN1004 | priorityScore=83 (base=83) | amount=54000 | type=NetBanking
- Very high amount (amount=54000) (+28)
- NewMerchant=Yes (+18)
- CustomerRisk=Medium (+15)
- Time=Non-Business Hours (+12)
- Type=NetBanking (+10)
- FailureCount=0 (+0)

4. TXN1005 | priorityScore=81 (base=70) | amount=300 | type=UPI
- CustomerRisk=High (+30)
- FailureCount=3 (+21, capped at 28)
- Time=Non-Business Hours (+12)
- High-risk multiplier x1.15 (score 70 -> 81)
- Type=UPI (+5)
- Small amount (amount=300) (+2)
- NewMerchant=No (+0)

5. TXN1003 | priorityScore=38 (base=38) | amount=1200 | type=Wallet
- CustomerRisk=Medium (+15)
- Moderate amount (amount=1200) (+8)
- Type=Wallet (+8)
- FailureCount=1 (+7, capped at 28)
- Time=Business Hours (+0)
- NewMerchant=No (+0)

6. TXN1006 | priorityScore=25 (base=25) | amount=9800 | type=Card
- Type=Card (+12)
- Moderate amount (amount=9800) (+8)
- CustomerRisk=Low (+5)
- Time=Business Hours (+0)
- NewMerchant=No (+0)
- FailureCount=0 (+0)

7. TXN1001 | priorityScore=12 (base=12) | amount=250 | type=UPI
- Type=UPI (+5)
- CustomerRisk=Low (+5)
- Small amount (amount=250) (+2)
- Time=Business Hours (+0)
- NewMerchant=No (+0)
- FailureCount=0 (+0)
