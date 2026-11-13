import io
import json
import sqlite3
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image, PngImagePlugin

from backend.ai.schemas import RawImageQuoteExtraction
from backend.database.db_manager import DBManager, db
from backend.main import app, gateway
from tests.api_client import TEST_ADMIN_TOKEN


def test_workspace_opens_without_credentials_and_admin_routes_stay_protected():
    client = TestClient(app)
    for method, path in [
        ("POST", "/api/ai/configure-key"),
        ("GET", "/api/audit/events"),
        ("GET", "/api/telemetry/extraction"),
        ("POST", "/api/telemetry/extraction"),
    ]:
        assert client.request(method, path).status_code == 401
    assert client.get("/api/session").status_code == 404
    assert client.get("/api/morphos/benchmarks").status_code == 200
    with patch.object(gateway, "check_health", return_value={}) as check_health:
        assert client.get("/api/ai/health?verify=true").status_code == 200
        check_health.assert_called_once_with(verify_live=True)


def test_document_upload_and_query_use_default_workspace():
    client = TestClient(app)
    terms = "DefaultSentinel DistinctiveMarker"
    files = {"file": ("private.txt", terms.encode(), "text/plain")}

    assert client.post("/api/rag/upload", files=files).status_code == 200
    assert client.post("/api/rag/upload", data={"workspace_id": "global", "data_label": "actual"}, files=files).status_code == 403
    assert client.post("/api/rag/query", json={"query": terms, "workspace_id": "workspace_alpha_test"}).status_code == 403
    assert client.post("/api/rag/query", json={"query": terms}).json()["chunks"]


def test_workspace_cannot_overwrite_or_read_other_quote():
    client = TestClient(app)
    quote = {
        "quote_id": "AUTH-QUOTE-1", "sku": "AUTH-SKU", "product_name": "Private Alpha",
        "quantity": 1, "moq": 1, "base_unit_price_vnd": 10, "quote_valid_until_day": 7,
        "payment_schedule": [{"day": 0, "amount_vnd": 10, "label": "Coc"}],
    }
    assert db.save_confirmed_quote(quote["quote_id"], "private-hash", json.dumps(quote), "workspace_alpha_test")
    assert client.post("/api/quotes/confirm", json={**quote, "quantity": 2}).status_code == 409
    assert client.post("/api/morphos/evaluate", json={**quote, "initial_cash_vnd": 100}).json()["status"] == "DATA_INCOMPLETE"
    assert client.post("/api/morphos/evaluate", json={**quote, "initial_cash_vnd": 100, "workspace_id": "workspace_alpha_test"}).status_code == 403
    chat = {"messages": [{"role": "user", "content": "Hello"}], "context": {"quote_id": quote["quote_id"]}}
    with patch.object(gateway, "api_key", "test"), patch.object(gateway, "_client", object()), patch.object(gateway, "generate_chat_text", return_value="OK") as generate:
        client.post("/api/chat", json=chat).raise_for_status()
        assert "Private Alpha" not in generate.call_args.kwargs["messages"][-1]["content"]


def test_existing_quote_migrates_to_default_workspace(tmp_path):
    path = tmp_path / "legacy.db"
    with sqlite3.connect(path) as connection:
        connection.execute("CREATE TABLE confirmed_quotes (quote_id TEXT PRIMARY KEY, content_hash TEXT, confirmed_payload_json TEXT, confirmed_at TEXT)")
        connection.execute("INSERT INTO confirmed_quotes VALUES ('old', 'hash', '{}', NULL)")
    manager = DBManager(str(path))
    assert manager.get_confirmed_quote("old", "default")["content_hash"] == "hash"
    assert manager.get_confirmed_quote("old", "workspace_alpha_test") is None


def test_missing_admin_key_fails_closed(monkeypatch):
    client = TestClient(app)
    assert client.get("/api/audit/events", headers={"X-Admin-Token": TEST_ADMIN_TOKEN}).status_code == 200
    monkeypatch.delenv("ADMIN_TOKEN")
    assert client.post("/api/ai/configure-key", headers={"X-Admin-Token": "vietbiz-admin-secret-2026"}, json={"api_key": "example"}).status_code == 401
    assert client.get("/api/telemetry/extraction", headers={"X-Admin-Token": TEST_ADMIN_TOKEN}).status_code == 401


def test_only_seed_records_are_shared():
    from backend.rag.document_ingestor import ingest_document
    from backend.rag.hybrid_retriever import hybrid_search

    query = "GlobalPoison HistoricalMarker"
    ingest_document(db, "global", "old-user-upload.txt", query.encode(), data_label="actual")
    assert hybrid_search("workspace_beta_test", query) == []


def test_image_is_reencoded_without_metadata_and_oriented():
    client = TestClient(app)
    with patch.object(gateway, "api_key", "test"), patch.object(gateway, "_client", object()), patch.object(gateway, "generate_structured_multimodal", return_value=RawImageQuoteExtraction()) as generate:
        for fmt, mime in (("JPEG", "image/jpeg"), ("PNG", "image/png"), ("WEBP", "image/webp")):
            source = io.BytesIO()
            exif = Image.Exif()
            exif[274] = 6
            exif[270] = "private-metadata"
            options = {"exif": exif}
            if fmt == "PNG":
                pnginfo = PngImagePlugin.PngInfo()
                pnginfo.add_text("Comment", "private-metadata")
                options["pnginfo"] = pnginfo
            Image.new("RGB", (20, 40), "white").save(source, format=fmt, **options)
            response = client.post("/api/quotes/extract-image", files={"file": ("quote", source.getvalue() + b"private-trailing-data", mime)})
            assert response.status_code == 200, response.text
            sent = generate.call_args.kwargs
            assert sent["mime_type"] == mime
            assert b"private-metadata" not in sent["image_bytes"]
            assert b"private-trailing-data" not in sent["image_bytes"]
            with Image.open(io.BytesIO(sent["image_bytes"])) as image:
                assert image.size == (40, 20)
                assert not image.getexif()
