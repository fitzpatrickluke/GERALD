"""Theme map (analysis Step 7): linking themes to the research questions.

Each theme (and the cross-cutting survey finding) is linked to the research question it
answers; anything that answers neither is routed to the Discussion. The links are the
team's judgment, recorded in config/rq_map.json. This script:
  * checks that every theme in data/theme_membership.csv has a label and at least one RQ link;
  * adds how many participants voiced each theme and how many excerpt-code pairs it holds;
  * writes the map as a table (CSV), as Markdown, and as a diagram (PDF + PNG).

Input : config/rq_map.json, data/theme_membership.csv
Output: outputs/tables/theme_rq_map.csv, outputs/tables/theme_rq_map.md,
        outputs/figures/fig_theme_map (.pdf, .png)
"""
import json
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd
from common import CONFIG, DATA, TABLES, FIGURES

cfg = json.load(open(CONFIG / "rq_map.json", encoding="utf-8"))
mem = pd.read_csv(DATA / "theme_membership.csv").set_index("participant")
rqs, labels = list(cfg["research_questions"]), cfg["themes"]

theme_cols = [c for c in mem.columns if c.startswith("T")]
assert set(theme_cols) == set(labels), f"theme labels and membership columns differ: {set(theme_cols) ^ set(labels)}"
linked = {l["item"] for l in cfg["links"] if l["rq"]}
assert set(labels) <= linked, f"themes with no research question: {set(labels) - linked}"

rows = []
for l in cfg["links"]:
    t = l["item"]
    is_theme = t in labels
    rows.append({"item": f"{t}. {labels[t]}" if is_theme else t,
                 "participants": int((mem[t] > 0).sum()) if is_theme else None,
                 "excerpt_code_pairs": int(mem[t].sum()) if is_theme else None,
                 **{rq: ("Yes" if rq in l["rq"] else "") for rq in rqs}, "contributes": l["contributes"]})
M = pd.DataFrame(rows).astype({"participants": "Int64", "excerpt_code_pairs": "Int64"})
M.to_csv(TABLES / "theme_rq_map.csv", index=False)

md = ["# Theme map", ""] + [f"**{k}.** {v}" for k, v in cfg["research_questions"].items()] + \
     ["", f"_{cfg['rq_note']}_", "", "| Theme | Participants | " + " | ".join(rqs) + " | Contributes |",
      "|---|---|" + "---|" * len(rqs) + "---|"] + \
     [f"| {r['item']} | {'' if pd.isna(r['participants']) else int(r['participants'])} | "
      + " | ".join(r[q] or "–" for q in rqs) + f" | {r['contributes']} |" for r in rows] + \
     ["", "**What the data cannot answer**", ""] + [f"- {c}" for c in cfg["cannot_answer"]]
(TABLES / "theme_rq_map.md").write_text("\n".join(md), encoding="utf-8")

# ---- diagram: items on the left, RQs on the right, a line for each link ----------------
INK, INK2, BLUE, GRAY = "#191919", "#666666", "#257de0", "#b3b3b3"
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 7.5, "pdf.fonttype": 42})
items = [l for l in cfg["links"]]
fig, ax = plt.subplots(figsize=(7.0, 0.42 * len(items) + 0.6))
ny = len(items)
ys = {rq: ny - 1 - (ny - 1) * (k + 1) / (len(rqs) + 1) for k, rq in enumerate(rqs)}
for i, l in enumerate(items):
    y = ny - 1 - i
    txt = rows[i]["item"] + (f"  ({rows[i]['participants']} participants)" if rows[i]["participants"] else "")
    color = INK if l["rq"] else INK2
    ax.text(0, y, txt, ha="left", va="center", color=color, fontstyle="normal" if l["rq"] else "italic")
    for rq in l["rq"]:
        ax.plot([5.95, 6.7], [y, ys[rq]], color=BLUE, lw=1.1, alpha=0.8)
    if not l["rq"]:
        ax.text(5.95, y, "→ Discussion", va="center", color=INK2, fontsize=7)
for rq, y in ys.items():
    ax.text(6.75, y, rq, va="center", fontweight="bold", color=INK, fontsize=9)
ax.set_xlim(0, 7.3); ax.set_ylim(-0.7, ny - 0.3); ax.axis("off")
ax.set_title("Which theme answers which research question", loc="left", fontsize=9, fontweight="bold")
fig.savefig(FIGURES / "fig_theme_map.pdf", bbox_inches="tight")
fig.savefig(FIGURES / "fig_theme_map.png", dpi=300, bbox_inches="tight")
plt.close(fig)

if __name__ == "__main__":
    print(M.to_string(index=False))
