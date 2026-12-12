"""Compare the published feature inventory with the MyGo delivery plan."""

from collections import Counter
from pathlib import Path
import re


PLANNING = Path(__file__).resolve().parents[1] / "planning"
# Stable baseline. Both tables may grow, but deleting an ID in both is still a regression.
BASELINE = {
    "ACCOUNT": 4, "CATALOG": 3, "LOCAL": 5, "SHELL": 4, "CANVAS": 8,
    "GEN": 5, "TASK": 3, "IMAGE": 4, "AUDIO": 3, "MEDIA": 7,
    "TIMELINE": 5, "ASSET": 4, "WORKFLOW": 3, "AGENT": 7, "SKILL": 3,
    "PLUGIN": 3, "SERVICE": 3, "DIAG": 2, "RELEASE": 3, "WEB": 1,
}


def inventory(path):
    rows = {}
    for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        cells = [s.strip() for s in line.strip().strip("|").split("|")]
        key = cells[0]
        if not key.startswith("QTV-"):
            continue
        if not re.fullmatch(r"QTV-[A-Z]+-\d{3}(?:-[A-Z0-9]+)*", key):
            raise ValueError(f"{path.name}:{number}: malformed ID {key}")
        if key in rows:
            raise ValueError(f"{path.name}:{number}: duplicate {key}")
        if len(cells) != 5 or not all(cells):
            raise ValueError(f"{path.name}:{number}: incomplete row {key}")
        rows[key] = cells
    return rows


def main():
    matrix = inventory(PLANNING / "FEATURE_MATRIX.md")
    plan = inventory(PLANNING / "MYGO_MIGRATION_PLAN.md")
    required = {f"QTV-{module}-{i:03d}" for module, count in BASELINE.items()
                for i in range(1, count + 1)}
    missing = required - matrix.keys()
    if missing:
        raise SystemExit(f"Missing baseline IDs: {sorted(missing)}")
    if matrix.keys() != plan.keys():
        raise SystemExit(f"Plan missing {sorted(matrix.keys() - plan.keys())}, "
                         f"matrix missing {sorted(plan.keys() - matrix.keys())}")
    for key, row in matrix.items():
        if row[1] != plan[key][1]:
            raise SystemExit(f"{key}: different feature names {row[1]!r} and {plan[key][1]!r}")
    modules = {key.split("-")[1] for key in matrix}
    print(f"Matched {len(matrix)} IDs across {len(modules)} modules")
    print("Evidence labels:", dict(Counter(row[-1].split()[0] for row in plan.values())))


if __name__ == "__main__":
    main()
