from fastapi.testclient import TestClient
from app.workbench import app
client=TestClient(app)
def test_health_and_sample():
    assert client.get("/api/health").json()["status"]=="up"
    lines=client.get("/api/sample").json()["lines"]
    assert len(lines)==82
    r=client.post("/api/analyze",json={"lines":lines})
    assert r.status_code==200
    data=r.json()
    assert data["counts"]=={"raw":82,"parsed":81,"malformed":1,"invalid":0,"duplicates":1,"clean":80}
    assert data["model_fitted"] and len(data["rows"])==80
    assert data["anomalies"]>0

def test_small_or_invalid_batch_is_not_model_fitted():
    r=client.post("/api/analyze",json={"lines":["garbage"]})
    assert r.status_code==200
    assert r.json()["model_fitted"] is False
    assert r.json()["counts"]["malformed"]==1

def test_bounds_and_routes():
    assert client.post("/api/analyze",json={"lines":[]}).status_code==422
    assert client.post("/api/analyze",json={"lines":["a"*4097]}).status_code==422
    assert client.get("/workbench").status_code==200
    assert client.get("/").status_code==200
