"""One entry point.
  python run.py             fetch yesterday's tenders, analyse them, open the dashboard
  python run.py --no-fetch  just open the dashboard on existing data
  python run.py eval        compare the agent with data/labels.csv
"""
import subprocess
import sys
from datetime import date, timedelta

if len(sys.argv) > 1 and sys.argv[1] == "eval":
    from eval.evaluate import main
    sys.argv = [sys.argv[0]] + sys.argv[2:]
    main()
    sys.exit()

if "--no-fetch" not in sys.argv:
    from tenderwatch import pipeline
    days = 1
    if "--days" in sys.argv:
        days = int(sys.argv[sys.argv.index("--days") + 1])
    pipeline.run(since=date.today() - timedelta(days=days))

subprocess.run([sys.executable, "-m", "streamlit", "run", "dashboard.py"])
