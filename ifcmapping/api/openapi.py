"""Print the API's OpenAPI schema (JSON). The frontend generates its TypeScript types from it:
``npm run gen:api`` in web/."""
from __future__ import annotations

import json
import sys

from .app import create_app


def main() -> None:
    schema = create_app(dist=None).openapi()
    sys.stdout.write(json.dumps(schema, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
