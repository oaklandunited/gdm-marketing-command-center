# Diagnosis checklist

Work top to bottom; stop and report once the cause is found. Every finding states the dollars at stake for the period.

1. **Tracking first.** Is conversion tracking live (`conversions_get_events_overview`)? Did conversion counts drop to zero on a date (tag broken, form changed)? If tracking is broken, nothing else can be judged: fix that first.
2. **Delivery.** Campaigns limited by budget, disapproved ads (`reviewStatus`, `issuesInfo`), learning limited, payment issues.
3. **Spend with no results.** Ads/ad sets with spend ≥ 2× target CPR and zero results → pause candidates.
4. **Search terms (Google, Microsoft).** `ad_insights_get_ads_search_terms`: terms with spend and no conversions, irrelevant intent (jobs, free, DIY, competitors' brand if unwanted) → negative keyword list (campaign level for universal junk).
5. **Geo and placement leakage.** Location option "presence or interest", Display/Audience Network placements on search or lead campaigns, apps.
6. **Audience fatigue.** Frequency > 3 on prospecting, CTR down 30%+ from week one → creative refresh.
7. **Funnel mismatch.** High CTR, low conversion rate → landing page (speed, message match, form length). Run OpenSEO `get_audit_lighthouse` on the landing URL.
8. **Bidding.** Smart bidding with too few conversions (< 15 a month) → switch to clicks with a CPC cap or consolidate campaigns.
9. **Overlap.** Several campaigns or ad sets targeting the same audience bidding against each other → consolidate.
10. **Pacing.** Projected month spend vs cap; front-loaded or underspending campaigns.

Output format for each finding:

| # | Brand | Network | Finding | $ at stake | Proposed change | Confidence |
|---|---|---|---|---|---|---|
