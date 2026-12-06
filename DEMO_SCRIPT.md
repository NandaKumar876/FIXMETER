# FixMeter in two minutes

## Before presenting

- Start the app and open /demo. Use the local provider for consistent offline pacing.
- For a Stripe test-mode presentation, configure the meter, price and subscription in advance. Use a fresh sample run before live submission. Stripe usage from an earlier run remains recorded when the local demo is reset.
- The walkthrough resumes from its saved stage after a refresh. Use **Reset local demo** to start the presentation from the first step.
- For a quick local rehearsal, choose **Run full demo**. A partial run offers **Finish demo**, and a completed run offers **Run again**. The expected local receipt is four units and ₹8.00 at the default price.
- Use the individual step buttons for the presentation below so the audience can inspect the findings and verification evidence before acceptance.

## 0:00–0:20 · The problem

“AI usually charges for the attempt. A retailer can pay for retries, failed corrections and duplicated work. FixMeter charges for independently verified catalogue repairs that the merchant actually accepts.”

Open **Load sample catalogue**, then select **Scan catalogue**. Show that 20 products produced 11 deterministic findings.

## 0:20–0:55 · Evidence before billing

Select **Generate proposals**, then **Verify independently**. The guided replay visibly labels the deterministic proposal engine.

- **P001** normalizes availability to in_stock.
- **P002** matches the canonical Home Living category in another source row.
- **P003** has a missing price. Open its Manual review evidence and show the abstention.
- **P004** creates two identical proposals. Open the rejected proposal’s duplicate evidence.
- **P005** removes presentation HTML and preserves the product description.

## 0:55–1:35 · Acceptance and the ledger

Select **Accept verified repairs**. Four unique outcomes enter the ledger. Show the before and after values and expand one receipt line to reveal the verification evidence, acceptance time and event ID.

“Six proposals produced four billable units. The unsupported price and repeated proposal each produced zero.”

## 1:35–2:00 · Stripe and the receipt

Select **Sync usage and show receipt**. With the local provider, the receipt shows four confirmed local events and an ₹8.00 estimate. With Stripe configured, show submitted test-mode event IDs and explain that invoice creation follows Stripe’s subscription and aggregation lifecycle.

“Every charge can be traced back to the correction that earned it.”
