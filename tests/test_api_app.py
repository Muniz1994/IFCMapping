"""API app: serving the built frontend, or a message when it is missing."""
from fastapi.testclient import TestClient

from ifcmapping.api.app import create_app


def test_without_build_shows_a_message(session, tmp_path):
    with TestClient(create_app(session, dist=tmp_path / "missing")) as client:
        page = client.get("/")
        assert page.status_code == 200 and "web/dist" in page.text and "npm run build" in page.text
        assert client.get("/api/state").status_code == 200


def test_serves_the_build(session, tmp_path):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<!doctype html><div id=root></div>", encoding="utf-8")
    (dist / "assets" / "app.js").write_text("console.log(1)", encoding="utf-8")
    with TestClient(create_app(session, dist=dist)) as client:
        assert "id=root" in client.get("/").text
        assert client.get("/assets/app.js").text == "console.log(1)"
        assert client.get("/api/state").json()["version"] == 0  # the API still wins over the static mount
