"""One entry point.
  python run.py                          fetch yesterday's tenders, analyse them, open the dashboard
  python run.py --no-fetch               just open the dashboard on existing data
  python run.py --days 3 --profile nuageo --limit 3     test run: 3 tenders, printed, no dashboard
  python run.py check                    verify the Mistral key with one cheap call
  python run.py eval [--limit N]         compare the agent with data/labels.csv
  python run.py export-demo              save current decisions for the public demo
"""
import argparse
import subprocess
import sys
from datetime import date, timedelta

sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # accents on Windows consoles

if sys.argv[1:2] == ["check"]:
    from tenderwatch import llm
    sys.exit(0 if llm.check() else 1)

if sys.argv[1:2] == ["export-demo"]:
    from tenderwatch import pipeline
    pipeline.export_demo()
    sys.exit()

if sys.argv[1:2] == ["eval"]:
    from eval.evaluate import main
    sys.argv = [sys.argv[0]] + sys.argv[2:]
    main()
    sys.exit()

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("--days", type=int, default=1)
ap.add_argument("--profile")
ap.add_argument("--limit", type=int)
ap.add_argument("--rerun", nargs="+", metavar="IDWEB", help="re-analyse stored tenders (needs --profile)")
ap.add_argument("--no-fetch", action="store_true")
ap.add_argument("--no-dashboard", action="store_true")
a = ap.parse_args()

if a.rerun:
    if not a.profile:
        ap.error("--rerun needs --profile")
    from tenderwatch import pipeline
    pipeline.refilter()
    pipeline.rerun(a.rerun, a.profile)
    sys.exit()

if not a.no_fetch:
    from tenderwatch import pipeline
    pipeline.run(since=date.today() - timedelta(days=a.days), profile_id=a.profile, limit=a.limit)

if not (a.no_dashboard or a.limit):
    subprocess.run([sys.executable, "-m", "streamlit", "run", "dashboard.py"])
