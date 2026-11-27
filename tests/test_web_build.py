"""The built web interface is part of the repository, so `python app.py` works without Node."""
from ifcmapping.api.app import DIST


def test_web_build_is_present():
    index = DIST / "index.html"
    assert index.exists(), "web/dist is missing: run `npm run build` in web/ and commit web/dist"
    assert any((DIST / "assets").glob("*.js")), "web/dist/assets has no JavaScript: rebuild with `npm run build`"
