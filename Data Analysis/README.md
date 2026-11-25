# GERALD — Data Analysis

Code for the coded parts of the GERALD user study analysis. **GERALD** (Generative Emotional Relationship AI Leveraging Device) is an AI writing assistant with an animated, pet-like avatar. Nine adults (P1–P9) took part. Each completed a usability session, pre- and post-test surveys (Qualtrics) and a semi-structured interview, which was recorded as researcher notes.

## What is coded and what was done by hand

| Step | How it was done |
|---|---|
| 1. Coding the interviews | Manually, by the research team |
| 2. Reviewing and revising the codes | Manually, by the research team |
| 3. Affinity mapping | Manually, in FigJam |
| 4. Selecting the main themes | Manually, compared against the planned topics in Figma |
| 5. Supporting claims with survey data | Manually, in the Step 5 spreadsheet |
| **6. Charts** | **`scripts/01_figures.py`** |
| **7. Theme map** | **`scripts/02_theme_rq_map.py`** |

`scripts/00_prepare_surveys.py` turns the raw survey exports into the numbers the charts need.

The manual steps hand over one small file, `data/theme_membership.csv`. It gives, for each participant, the number of coded remarks on each theme.

## Repository layout

```
gerald-analysis/
├── run_all.py                    # runs the three scripts in order
├── notebooks/
│   └── GERALD_analysis.ipynb     # the same steps, explained, with outputs
├── scripts/
│   ├── common.py                 # shared paths and the Holm correction
│   ├── 00_prepare_surveys.py     # clean and score the survey data
│   ├── 01_figures.py             # Figures 1–5 (PDF + PNG)
│   └── 02_theme_rq_map.py        # theme → research-question map (table + figure)
├── config/
│   └── rq_map.json               # research questions, theme labels, theme–RQ links
├── data/
│   ├── README.md                 # what goes here
│   ├── theme_membership.csv      # result of the manual Steps 1–5
│   └── raw/                      # Qualtrics exports (NOT committed)
└── outputs/
    ├── figures/
    └── tables/                   # NOT committed (participant-level data)
```

## How to run

```bash
pip install -r requirements.txt
# put pre.csv and post.csv in data/raw/ (see data/README.md), then:
python run_all.py
# or open notebooks/GERALD_analysis.ipynb and run all cells
```

## What each script does

**`00_prepare_surveys.py`** merges the pre- and post-test exports into one row per participant. It:
- fixes a duplicate participant ID;
- maps every label variant ("somewhat" vs. "slightly" agree, typos) onto the 1–7 scale;
- reverse-scores negatively worded items (8 − x);
- averages items into composites, using whichever items each participant answered;
- scores SUS, prorating it when at least 8 of 10 items were answered.

Output: `outputs/tables/survey_clean.csv`.

**`01_figures.py`** draws the five paper figures directly from the data, so no value is typed in by hand. Each is saved as a vector PDF and a 300-dpi PNG at ACM widths (7 in for full-width, 3.4 in for single-column).

| Figure | Shows |
|---|---|
| 1 | Reactions to GERALD: diverging stacked bars for 13 post-test items, centered on "neither" |
| 2 | Each participant's rating before and after on the 4 paired items, with the median and an exact Wilcoxon signed-rank p |
| 3 | How many participants voiced each theme |
| 4 | Anthropomorphic tendency vs. social presence (Spearman ρ, Holm-adjusted across the 12 correlations computed) |
| 5 | Joint display: which themes each participant voiced, beside their key survey scores |

**`02_theme_rq_map.py`** links each theme to the research question it answers, using the links set by the team in `config/rq_map.json`. It checks that every theme is linked to at least one question and adds participant counts. It writes the map as a table, as Markdown and as a figure.

## Key numbers this code reproduces

- SUS median 84.4 (n = 7).
- All 9 participants liked the avatar; median closeness was 2 out of 7.
- Anthropomorphic tendency vs. social presence: ρ = .93, Holm-adjusted p = .004.
- Pre–post Wilcoxon p values:

  | Item | p |
  |---|---|
  | Trust | .133 |
  | Sharing | .375 |
  | Confidence | .500 |
  | Improvement | .438 |

## Environment

Built with Python 3.13, pandas 3.0, NumPy 2.5, SciPy 1.18 and matplotlib 3.11. The Wilcoxon p-values need SciPy 1.13 or later. From that version, small samples with tied differences are tested by exhaustive sign permutation, which keeps the p-values exact. Older versions fall back to the normal approximation and give different values.

## Data and privacy

The raw survey exports are participant data and are excluded by `.gitignore`. `data/theme_membership.csv` holds only counts per anonymous participant ID. Only make any of it public if your consent forms and ethics approval allow it.
