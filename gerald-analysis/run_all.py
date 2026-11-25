"""Run the coded parts of the GERALD analysis in order.

Steps 1-5 (coding, code review, affinity mapping, theme selection, survey support) were done
manually by the team; their result enters as data/theme_membership.csv.
"""
import runpy, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent / "scripts"
sys.path.insert(0, str(HERE))
for s in ["00_prepare_surveys", "01_figures", "02_theme_rq_map"]:
    print(f"\n===== {s} =====")
    runpy.run_path(str(HERE / f"{s}.py"), run_name="__main__")
print("\nDone. Tables in outputs/tables, figures in outputs/figures.")
