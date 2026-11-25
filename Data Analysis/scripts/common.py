"""Shared paths and helpers for the GERALD analysis pipeline.

Every step script imports this module so that all scripts read from and write to the
same folders, no matter which directory you run them from.
"""
from pathlib import Path
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"                # Qualtrics exports (pre.csv, post.csv)  - not committed
DATA = ROOT / "data"                       # theme_membership.csv (from the manual analysis)
CONFIG = ROOT / "config"                   # research questions and theme links
TABLES = ROOT / "outputs" / "tables"
FIGURES = ROOT / "outputs" / "figures"
for p in (TABLES, FIGURES):
    p.mkdir(parents=True, exist_ok=True)

PARTICIPANTS = [f"P{i}" for i in range(1, 10)]


def pnum(p: str) -> int:
    """'P7' -> 7, for sorting participant labels numerically."""
    return int(str(p).lstrip("P"))


def who(series) -> str:
    """Comma-separated, numerically sorted participant list, e.g. 'P2, P3, P10'."""
    return ", ".join(sorted(set(series), key=pnum))


def holm(pvals):
    """Holm-Bonferroni step-down adjustment. Returns adjusted p-values in the input order."""
    p = pd.Series(pvals, dtype=float)
    order = p.sort_values().index
    m = len(p)
    adj, running = pd.Series(index=p.index, dtype=float), 0.0
    for rank, idx in enumerate(order):
        running = max(running, min(1.0, (m - rank) * p[idx]))
        adj[idx] = running
    return adj.tolist()
