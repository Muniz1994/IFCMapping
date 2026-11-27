"""IFCMapping: fill forms from IFC models with IFCQuery queries.

Run with:  python app.py      (then open http://localhost:8080)

Options: --port N, --reload (restart on Python changes), --host. Same as `python -m ifcmapping.api`.
"""
from ifcmapping.api.__main__ import main

if __name__ == "__main__":
    main()
