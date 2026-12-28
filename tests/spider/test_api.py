from fastapi.testclient import TestClient
from spider.api.app import app

client = TestClient(app)

def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"

def test_index_and_groups():
    response = client.get("/v1/index")
    assert response.status_code == 200
    data = response.json()
    assert len(data["sources"]) >= 1
    assert data["qq_groups"] == ["571111598", "956979768"]

def test_source_lookup():
    response = client.get("/v1/sources/xiyun-aggregate")
    assert response.status_code == 200
    assert response.json()["repository"] == "xiyunCREEKCLOUD/xiyun"
