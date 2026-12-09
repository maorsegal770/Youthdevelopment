---
name: product-idea-validation
description: Use BEFORE proposing, recommending or naming any product, startup or business idea — in any domain, not only the topic under discussion. Triggers include "what product can I build", "what problem has no solution", "רעיון למוצר", "איזו בעיה אין לה פתרון", "מה אפשר לפתח", "הזדמנות עסקית", "סטארטאפ", "מתחרים", and any moment Claude is about to suggest an idea to build or claim that a gap is unsolved or has no competitors. Requires a deep web check that the product does not already exist (globally and in the user's market) before the idea is presented.
---

# Product idea validation

The user wants product ideas that are genuinely open. An idea presented without
checking whether it already exists wastes their time. Past mistake this skill
prevents: Claude suggested an "AI agent for AML alert triage, tailored to Israel"
and claimed no local competitor existed. A search then found three Israeli
companies (NICE Actimize, ThetaRay, Tangos AI) selling exactly that.

## Rule

Never present a product idea, or claim "no solution" / "no competitors" / "not
tailored to market X", until the checks below are done for that specific idea.
This applies even when the idea comes up in passing or outside the main topic.
If you cannot run the checks (no web access), say so explicitly and label every
idea as **unverified**.

## Checks for each candidate idea

Run searches in parallel. Use `mode: "extended"` for competitor searches; current
year in queries.

1. **Direct global competitors**: "<problem> startup", "<solution> AI agent",
   "<solution> platform", "best <category> tools <year>", comparison/listicle
   pages (G2, "top 10 ... platforms").
2. **Incumbents' add-ons**: big vendors in the domain often ship the feature
   inside their existing product (e.g. a core-system vendor adding an AI agent).
   Search "<incumbent> <feature> <year>".
3. **Local market** (the user is in Israel unless stated otherwise): search
   "Israeli startup <solution>", Israeli press (Calcalist/CTech, Globes, Geektime,
   ynet, Times of Israel), and Hebrew queries (e.g. "סטארטאפ ישראלי <פתרון>").
   Many global leaders in fintech, cyber and fraud are Israeli — assume they may be
   local competitors.
4. **Recent funding / launches**: "<category> raises seed/Series A <year>" —
   fresh, well-funded entrants are the biggest threat and the easiest to miss.
5. **Open source / free alternatives**: GitHub projects that already do it.
6. **Why the gap exists**: if nothing is found, find the reason (new regulation,
   data that does not exist yet, coordination problem, tiny market). A gap with no
   reason is usually a gap you have not searched well enough.

Drop or reframe any idea where the checks find a product that solves the same
problem for the same buyer. Keep looking for openings created by new
regulation, new data sources, underserved buyer segments, or markets the big
players ignore.

## Naming checks (when suggesting a product name)

Search the exact name plus the domain ("<name> fintech", "<name> AI"), and note
existing companies or open-source projects using it. Domain availability cannot
be checked if the network blocks WHOIS/RDAP; say so and tell the user to check a
registrar and the trademark registry (Israel + USPTO).

## How to report

For each idea that survives, give:
- **The problem** and evidence it is real (numbers, regulator statements).
- **Competitors found** — globally and locally, with links. If none, say
  "none found in N searches" and the reason the gap exists. Never write "there
  are no competitors" as a certainty.
- **Who pays** and how hard the sale is.
- **Risks**, including who is likely to enter next.
- **What was not checked** (e.g. Hebrew-only sources, paywalled reports,
  conversations with practitioners).

Also list ideas that were eliminated and the competitor that eliminated them,
so the user sees what was checked. Finish with one recommendation and the next
validation step (customer interviews with named roles). Include a Sources list.
