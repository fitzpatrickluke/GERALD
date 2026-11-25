"""Step 0 - Data preparation.

Cleans and merges the pre- and post-test Qualtrics exports into one tidy table,
one row per participant (P1-P9).

What this script does
1. Reads both CSV exports, skipping Qualtrics' two extra header rows.
2. Fixes a duplicate participant ID: the second response labelled "5" (started
   8 Nov 2026, 16:xx) belongs to P8, matched on session date and interview notes.
3. Converts text labels to numbers. Qualtrics blocks used different wording for the
   same scale point ("somewhat" vs "slightly") and some labels had typos, so every
   variant is mapped to its position on the 1-7 scale. P1 and P2 answered one block
   on a numbered 1-7 scale; those numbers are used as entered. SUS keeps its 1-5 scale.
4. Reverse-scores negatively worded items (8 - x) and averages items into composites,
   using whichever items each participant answered.
5. Scores the System Usability Scale (SUS). Scores are prorated when a participant
   answered at least 8 of 10 items, and flagged.

Input : data/raw/pre.csv, data/raw/post.csv
Output: outputs/tables/survey_clean.csv
"""
import numpy as np
import pandas as pd
from common import RAW, TABLES

# --- 1. label -> number maps -------------------------------------------------------
L7 = {"strongly disagree": 1, "disagree": 2, "somewhat disagree": 3, "slightly disagree": 3,
      "slightly disgaree": 3, "neither agree nor disagree": 4, "somewhat agree": 5,
      "slightly agree": 5, "agree": 6, "strongly agree": 7, "stongly agree": 7}
L5 = {"strongly disagree": 1, "somewhat disagree": 2, "neither agree nor disagree": 3,
      "somewhat agree": 4, "strongly agree": 5}


def to7(v):
    if pd.isna(v):
        return np.nan
    s = str(v).strip()
    if s[0].isdigit():           # numbered answers, e.g. "6" or "1 - Not at all close"
        return float(s.split()[0])
    return float(L7[s.lower()])  # KeyError here = a label variant not yet in L7


def to5(v):
    return np.nan if pd.isna(v) else float(L5[str(v).strip().lower()])


pre = pd.read_csv(RAW / "pre.csv", skiprows=[1, 2])
post = pd.read_csv(RAW / "post.csv", skiprows=[1, 2])

# --- 2. participant IDs ----------------------------------------------------------------
for d in (pre, post):
    d["PID"] = d["Q1"].astype(int)
    d.loc[d["StartDate"].str.startswith("2026-11-08 16"), "PID"] = 8
    assert d["PID"].is_unique, f"duplicate IDs remain: {d['PID'].tolist()}"

# --- 3. item renaming and conversion ---------------------------------------------------
pre_items = {"Q10_1": "pre_trust", "Q10_2": "pre_share", "Q10_3": "pre_conf", "Q10_4": "pre_improve",
             "Q11_1": "anth_personality", "Q11_2": "anth_polite", "Q11_3": "anth_intent", "Q11_4": "anth_attach",
             "Q12_1": "att_uneasy_emotion", "Q12_2": "att_neg_influence", "Q12_3": "att_comfortable",
             "Q12_4": "att_embarrassed"}
P = pre[["PID"]].copy()
P["age"] = pre["Q2"]; P["occupation"] = pre["Q3"].str.strip(); P["write_freq"] = pre["Q4"]
P["ai_freq"] = pre["Q6"]; P["ai_uses"] = pre["Q7"]; P["prior_agents"] = pre["Q8"]
P["pet"] = pre["Q9"]; P["expect"] = pre["Q13"]
for k, v in pre_items.items():
    P[v] = pre[k].map(to7)

post_items = {"Q2_1": "post_trust", "Q2_2": "post_share", "Q2_3": "post_conf", "Q2_4": "post_improve",
              "Q3_1": "tam_easier", "Q3_2": "tam_perf", "Q3_3": "tam_learn",
              "Q5_1": "sp_someone", "Q5_2": "sp_personal", "Q5_3": "sp_attention", "Q5_4": "sp_connection",
              "Q6_1": "gs_natural", "Q6_2": "gs_humanlike", "Q6_3": "gs_conscious", "Q6_4": "gs_alive",
              "Q6_5": "gs_friendly", "Q6_6": "gs_likeable", "Q6_7": "gs_intelligent", "Q6_8": "gs_sensible",
              "Q7": "closeness",
              "Q8_1": "av_liked", "Q8_2": "av_appropriate", "Q8_3": "av_distracting", "Q8_4": "av_eerie",
              "Q8_5": "av_natural", "Q8_6": "av_relate",
              "Q10_1": "tr_confident", "Q10_2": "tr_reliable", "Q10_3": "tr_dependable", "Q10_4": "tr_trust",
              "Q10_5": "tr_suspicious",
              "Q11_1": "at_share_more", "Q11_2": "at_miss", "Q11_3": "at_reuse", "Q11_4": "at_recommend"}
Q = post[["PID"]].copy()
for k, v in post_items.items():
    Q[v] = post[k].map(to7)
for i in range(1, 11):
    Q[f"sus{i}"] = post[f"Q4_{i}"].map(to5)
Q["avatar_effect"] = post["Q9"]

df = P.merge(Q, on="PID", validate="one_to_one").sort_values("PID").reset_index(drop=True)

# --- 4. composites (mean of available items; reverse-scored where noted) ---------------
r7 = lambda s: 8 - s
df["anthro_tendency"] = df[["anth_personality", "anth_polite", "anth_intent", "anth_attach"]].mean(axis=1)
df["ai_concern"] = pd.concat([df.att_uneasy_emotion, df.att_neg_influence, r7(df.att_comfortable),
                              df.att_embarrassed], axis=1).mean(axis=1)  # low alpha: items also analysed singly
df["social_presence"] = df[["sp_someone", "sp_personal", "sp_attention", "sp_connection"]].mean(axis=1)
df["anthropomorphism"] = df[["gs_natural", "gs_humanlike", "gs_conscious", "gs_alive"]].mean(axis=1)
df["likeability"] = df[["gs_friendly", "gs_likeable"]].mean(axis=1)
df["intelligence"] = df[["gs_intelligent", "gs_sensible"]].mean(axis=1)
df["trust_scale"] = pd.concat([df.tr_confident, df.tr_reliable, df.tr_dependable, df.tr_trust,
                               r7(df.tr_suspicious)], axis=1).mean(axis=1)
df["usefulness"] = df[["tam_easier", "tam_perf"]].mean(axis=1)
df["attachment"] = df[["at_share_more", "at_miss"]].mean(axis=1)
df["reuse_intent"] = df[["at_reuse", "at_recommend"]].mean(axis=1)
df["avatar_appeal"] = pd.concat([df.av_liked, df.av_appropriate, df.av_natural, df.av_relate,
                                 r7(df.av_distracting), r7(df.av_eerie)], axis=1).mean(axis=1)

# --- 5. SUS: odd items (x - 1), even items (5 - x); mean contribution x 10 x 2.5 --------
odd = [f"sus{i}" for i in (1, 3, 5, 7, 9)]
even = [f"sus{i}" for i in (2, 4, 6, 8, 10)]
contrib = pd.concat([df[odd] - 1, 5 - df[even]], axis=1)
n_ans = contrib.notna().sum(axis=1)
df["sus_items_answered"] = n_ans
df["sus"] = np.where(n_ans >= 8, contrib.mean(axis=1) * 10 * 2.5, np.nan)
df["sus_prorated"] = (n_ans >= 8) & (n_ans < 10)

df.insert(0, "participant", "P" + df.PID.astype(str))
df.to_csv(TABLES / "survey_clean.csv", index=False)

if __name__ == "__main__":
    print(df[["participant", "age", "ai_freq", "expect", "sus", "sus_items_answered", "sus_prorated"]].to_string(index=False))
