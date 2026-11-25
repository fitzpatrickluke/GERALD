# Data

## `raw/` (not committed)

This folder holds the participant survey data. `.gitignore` keeps it out of the repository. To run the code, put the two files here:

- `raw/pre.csv`: the Qualtrics export of the pre-test survey (default CSV export, with labels).
- `raw/post.csv`: the Qualtrics export of the post-test survey.

## `theme_membership.csv`

This file is the hand-off from the manual analysis (Steps 1–5) to the charts. It has one row per participant. Each theme column gives the number of excerpt–code pairs that participant contributed to the theme, and 0 means the participant did not voice it.

| participant | Outlier | T1 | T2 | T3 | T4 | T5 | T6 |
|---|---|---|---|---|---|---|---|
| P1 | 0 | 0 | 0 | 0 | 1 | 0 | 0 |
| … | | | | | | | |

If the coding changes, update this file and re-run `python run_all.py`. Figures 3 and 5 and the theme map will then update.

The theme labels themselves are in `config/rq_map.json`.
