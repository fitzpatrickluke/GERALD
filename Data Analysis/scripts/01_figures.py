"""Charts (analysis Step 6).

Draws the five paper figures straight from the cleaned survey data (Step 0) and the
theme membership table from the manual analysis (Steps 1-5), so every number in a figure is computed rather than typed in.
Each figure is saved as a vector PDF (for LaTeX) and a 300-dpi PNG (for Word / Google Docs),
sized for the ACM template: 7 in for full-width, 3.4 in for single-column figures.

Colors: a red-gray-blue diverging ramp for the 7-point agreement scale (disagree -> agree),
with each arm checked as an ordinal, color-blind-safe ramp; a single blue for counts.

Input : outputs/tables/survey_clean.csv   (made by 00_prepare_surveys.py)
        data/theme_membership.csv         (participant x theme: number of excerpt-code pairs; see data/README.md)
Output: outputs/figures/fig1_reactions_diverging, fig2_pre_post, fig3_theme_prevalence,
        fig4_anthro_vs_presence, fig5_joint_display   (.pdf and .png)
"""
import pandas as pd, numpy as np, matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from scipy import stats
from common import TABLES, FIGURES, DATA, holm

df = pd.read_csv(TABLES / "survey_clean.csv").set_index("PID")
mem = pd.read_csv(DATA / "theme_membership.csv").set_index("participant")
OUT = str(FIGURES) + "/"
INK, INK2, GRID, AXIS = "#191919", "#666666", "#e7e7e7", "#c2c2c2"
BLUE = "#257de0"
# diverging 7-point ramp: red arm (disagree) - neutral - blue arm (agree); arms validated as ordinal ramps
DIV = {1: "#a8201f", 2: "#ec4647", 3: "#f4a1a1", 4: "#d9d9d9", 5: "#84b9f3", 6: "#257de0", 7: "#0f4a96"}
LAB = {1: "Strongly disagree", 2: "Disagree", 3: "Slightly disagree", 4: "Neither", 5: "Slightly agree", 6: "Agree", 7: "Strongly agree"}
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 8, "axes.edgecolor": AXIS, "axes.labelcolor": INK2,
                     "xtick.color": INK2, "ytick.color": INK2, "text.color": INK, "axes.titlesize": 9,
                     "axes.titleweight": "bold", "pdf.fonttype": 42, "svg.fonttype": "none"})

def save(fig, name):
    fig.savefig(OUT + name + ".pdf", bbox_inches="tight"); fig.savefig(OUT + name + ".png", dpi=300, bbox_inches="tight")
    plt.close(fig)

def clean(ax, grid_axis="x"):
    for s in ["top", "right", "left"]: ax.spines[s].set_visible(False)
    ax.grid(axis=grid_axis, color=GRID, lw=0.6); ax.set_axisbelow(True); ax.tick_params(length=0)

# ---- Figure 1: diverging stacked bars of reactions to GERALD ----
items = [("av_liked", "I liked the avatar"), ("gs_friendly", "Seemed friendly"), ("av_relate", "Avatar made it easier to relate to"),
         ("av_appropriate", "Avatar appropriate for writing"), ("gs_intelligent", "Seemed intelligent"), ("at_miss", "Would miss it"),
         ("closeness", "Felt close to it (1 = not at all)"), ("gs_alive", "Seemed alive"), ("gs_humanlike", "Seemed human-like"),
         ("gs_conscious", "Seemed conscious"), ("av_distracting", "Avatar was distracting"), ("at_share_more", "Would share more than with a generic AI"),
         ("av_eerie", "Avatar felt eerie")]
rows = []
for k, lab in items:
    v = df[k].dropna().astype(int); cnt = v.value_counts().reindex(range(1, 8), fill_value=0)
    rows.append((lab, cnt, len(v), (v >= 5).sum()))
rows.sort(key=lambda r: (r[3], r[1][4]), reverse=False)
fig, ax = plt.subplots(figsize=(7.0, 4.3))
for i, (lab, cnt, n, agree) in enumerate(rows):
    left = -(cnt[1] + cnt[2] + cnt[3] + cnt[4] / 2)
    for s in range(1, 8):
        w = cnt[s]
        if w:
            ax.barh(i, w, left=left, color=DIV[s], height=0.66, edgecolor="white", linewidth=1.2)
            if w >= 1:
                ax.text(left + w / 2, i, str(int(w)), ha="center", va="center", fontsize=6.5,
                        color="white" if s in (1, 2, 6, 7) else INK)
        left += w
    ax.text(9.6, i, f"{agree}/{n}", ha="right", va="center", fontsize=7, color=INK)
ax.set_yticks(range(len(rows))); ax.set_yticklabels([r[0] + (f"  (n = {r[2]})" if r[2] < 9 else "") for r in rows])
ax.axvline(0, color=AXIS, lw=0.8); ax.set_xlim(-9.6, 9.8)
ax.set_xticks(range(-9, 10, 3)); ax.set_xticklabels([str(abs(t)) for t in range(-9, 10, 3)])
ax.set_xlabel("Participants  (← disagree   |   agree →)")
ax.text(9.6, len(rows) - 0.3, "Agreed", ha="right", va="bottom", fontsize=7, color=INK2, fontweight="bold")
clean(ax)
handles = [plt.Rectangle((0, 0), 1, 1, color=DIV[s]) for s in range(1, 8)]
ax.legend(handles, [LAB[s] for s in range(1, 8)], ncol=7, loc="upper center", bbox_to_anchor=(0.42, -0.13), frameon=False, fontsize=6.5, handlelength=1.2, columnspacing=0.9)
ax.set_title("Participants liked GERALD but did not see it as human, alive or close", loc="left")
save(fig, "fig1_reactions_diverging")

# ---- Figure 2: before vs after, four paired items ----
pairs = [("conf", "Confidence in own writing", "same wording"), ("trust", "Trust in suggestions", "AI in general → GERALD"),
         ("share", "Comfort sharing personal info", "AI in general → GERALD"), ("improve", "AI improves my writing", "AI in general → GERALD")]
fig, axes = plt.subplots(1, 4, figsize=(7.0, 2.7), sharey=True)
fig.subplots_adjust(wspace=0.35)
for ax, (k, title, note) in zip(axes, pairs):
    a, b = df[f"pre_{k}"], df[f"post_{k}"]
    d = b - a
    for p in df.index:
        y0, y1 = a[p], b[p]; jit = (p - 5) * 0.035
        col = BLUE if y1 > y0 else ("#ec4647" if y1 < y0 else "#b3b3b3")
        ax.plot([0, 1], [y0 + jit, y1 + jit], color=col, lw=1.2, alpha=0.9, marker="o", ms=3.2, mec="white", mew=0.6)
    ax.plot([0, 1], [a.median(), b.median()], color=INK, lw=2.4, marker="o", ms=5.5, mec="white", mew=1, zorder=5)
    w = stats.wilcoxon(b, a, zero_method="wilcox")
    ax.set_title({"conf": "Confidence in\nown writing", "trust": "Trust in\nsuggestions", "share": "Comfort sharing\npersonal info", "improve": "AI improves\nmy writing"}[k], fontsize=7.5, loc="left")
    ax.text(0.5, -0.17, f"{note}\n↑ {(d>0).sum()}   = {(d==0).sum()}   ↓ {(d<0).sum()}    p = {w.pvalue:.2f}", fontsize=6.3, color=INK2, ha="center", va="top", transform=ax.transAxes)
    ax.set_xticks([0, 1]); ax.set_xticklabels(["Before", "After"]); ax.set_xlim(-0.25, 1.25); ax.set_ylim(0.6, 7.4)
    ax.set_yticks(range(1, 8)); clean(ax, "y")
axes[0].set_ylabel("Rating (1 = strongly disagree,\n7 = strongly agree)", fontsize=6.5)
h = [plt.Line2D([], [], color=BLUE, lw=1.2), plt.Line2D([], [], color="#ec4647", lw=1.2), plt.Line2D([], [], color="#b3b3b3", lw=1.2), plt.Line2D([], [], color=INK, lw=2.4, marker="o")]
fig.legend(h, ["Rated higher after", "Rated lower after", "No change", "Median"], ncol=4, loc="lower center", bbox_to_anchor=(0.5, -0.24), frameon=False, fontsize=7)
fig.suptitle("Each participant's rating before and after using GERALD", x=0.06, ha="left", fontsize=9, fontweight="bold", y=1.08)
save(fig, "fig2_pre_post")

# ---- Figure 3: theme prevalence ----
themes = [("T4", "Usefulness decides whether\nthe novelty lasts"), ("T1", "A cute tool, not a companion"), ("T2", "Cuteness disarms AI, but trust\nrests on data and predictability"),
          ("T5", "Motion and sound bring it to life,\nthen fade or grate"), ("T3", "Users want control over\nwhen GERALD acts"), ("T6", "A creature, not a person")]
cnt = [(t, lab, int((mem[t] > 0).sum()), int(mem[t].sum())) for t, lab in themes]
fig, ax = plt.subplots(figsize=(3.4, 2.6))
for i, (t, lab, np_, ne) in enumerate(reversed(cnt)):
    ax.barh(i, np_, color=BLUE, height=0.55)
    ax.text(np_ + 0.15, i, f"{np_}  ({ne} excerpts)", va="center", fontsize=6.5, color=INK)
ax.set_yticks(range(len(cnt))); ax.set_yticklabels([f"{t}. {lab}" for t, lab, *_ in reversed(cnt)], fontsize=6.5)
ax.set_xlim(0, 12); ax.set_xticks([0, 3, 6, 9]); ax.set_xlabel("Participants who voiced the theme (of 9)")
ax.axvline(0, color=AXIS, lw=0.8); clean(ax)
ax.set_title("How widely each theme was voiced", loc="left", fontsize=8.5)
save(fig, "fig3_theme_prevalence")

# ---- Figure 4: anthropomorphic tendency vs social presence ----
x, y = df["anthro_tendency"], df["social_presence"]
rho, p = stats.spearmanr(x, y)
# Holm-Bonferroni adjustment across all 12 exploratory Spearman correlations computed in the study
CORS = [("anthro_tendency", "social_presence"), ("anthro_tendency", "closeness"), ("anthro_tendency", "attachment"),
        ("ai_concern", "trust_scale"), ("pre_trust", "trust_scale"), ("likeability", "trust_scale"),
        ("avatar_appeal", "trust_scale"), ("usefulness", "reuse_intent"), ("avatar_appeal", "reuse_intent"),
        ("likeability", "attachment"), ("usefulness", "trust_scale"), ("social_presence", "attachment")]
p_holm = holm([stats.spearmanr(df[a], df[b], nan_policy="omit").pvalue for a, b in CORS])[0]
ptxt = "p < .001" if p_holm < .001 else f"p = {p_holm:.3f}".replace("0.", ".")
fig, ax = plt.subplots(figsize=(3.4, 2.8))
ax.scatter(x, y, s=42, color=BLUE, edgecolor="white", linewidth=1, zorder=3)
off = {1: (6, -2), 2: (6, 2), 3: (6, 3), 4: (6, -9), 5: (-4, -13), 6: (6, -6), 7: (-20, 4), 8: (6, -4), 9: (6, 2)}
for pid in df.index: ax.annotate(f"P{pid}", (x[pid], y[pid]), xytext=off[pid], textcoords="offset points", fontsize=6.5, color=INK)
ax.set_xlim(1, 7.4); ax.set_ylim(0.5, 7.2); ax.set_xticks(range(1, 8)); ax.set_yticks(range(1, 8))
ax.set_xlabel("Tendency to treat software as social (before)"); ax.set_ylabel("Social presence of GERALD (after)")
ax.text(1.2, 6.7, f"Spearman ρ = {rho:.2f}\nHolm-adjusted {ptxt}", fontsize=6.8, color=INK, va="top")
clean(ax, "both"); ax.spines["left"].set_visible(True)
ax.set_title("GERALD felt more present to people\nalready inclined to see software as social", loc="left", fontsize=8.5)
save(fig, "fig4_anthro_vs_presence")

# ---- Figure 5: joint display (who voiced which theme) with key scores ----
tcols = ["T1", "T2", "T3", "T4", "T5", "T6"]
fig, ax = plt.subplots(figsize=(7.0, 2.9))
parts = [f"P{i}" for i in range(1, 10)]
for j, pp in enumerate(parts):
    for i, t in enumerate(tcols):
        v = mem.loc[pp, t]
        if v: ax.scatter(i, j, s=22 + v * 26, color=BLUE, edgecolor="white", linewidth=0.8, zorder=3)
score = [("av_liked", "Liked\navatar"), ("closeness", "Close-\nness"), ("trust_scale", "Trust"), ("reuse_intent", "Reuse"), ("social_presence", "Social\npres."), ("anthro_tendency", "Social\ntend.*")]
for k, (c, lab) in enumerate(score):
    xx = 7.3 + k * 1.1
    for j, pp in enumerate(parts):
        v = df.loc[int(pp[1:]), c]
        ax.text(xx, j, f"{v:.1f}", ha="center", va="center", fontsize=6.5, color="white" if v >= 5.5 or v <= 2.5 else INK,
                bbox=dict(boxstyle="round,pad=0.25", fc=DIV[int(np.clip(round(v), 1, 7))], ec="none"))
    ax.text(xx, -0.9, lab, ha="center", va="bottom", fontsize=6.3, color=INK2)
ax.set_yticks(range(9)); ax.set_yticklabels(parts); ax.invert_yaxis()
ax.set_xticks(range(6)); ax.set_xticklabels(["T1\nCute tool", "T2\nTrust", "T3\nControl", "T4\nUseful", "T5\nMotion", "T6\nCreature"], fontsize=6.2)
ax.xaxis.tick_top(); ax.set_xlim(-0.6, 13.0); ax.set_ylim(8.6, -1.4)
ax.axvline(6.5, color=AXIS, lw=0.8)
for s in ax.spines.values(): s.set_visible(False)
ax.tick_params(length=0); ax.grid(axis="y", color=GRID, lw=0.5); ax.set_axisbelow(True)
ax.text(-0.6, 9.35, "Dot size = number of coded remarks on the theme (blank = not voiced).  Scores 1\u20137, colored as in Figure 1.  *Tendency to treat software as social (before).", fontsize=6.3, color=INK2)
ax.set_title("Joint display: themes each participant voiced, beside their survey scores", loc="left", fontsize=9, pad=26)
save(fig, "fig5_joint_display")
print("done")
