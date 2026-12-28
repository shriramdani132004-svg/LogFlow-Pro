"""Local-only HTTP wrapper around the original LogFlow parser, ETL and model.
Uses in-memory batches; persists nothing and does not send logs to external services.
"""
from datetime import datetime, timedelta
import json
import random
from pathlib import Path
from typing import Annotated
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from app.log_generator import SERVICES, generate_log_line
from app.log_parser import parse_logs
from app.processor import validate_records, build_dataframe, detect_duplicates
from app.anomaly_detection import prepare_features, detect_anomalies, calculate_rule_signals, build_anomaly_reason

app=FastAPI(title="LogFlow Pro Workbench",version="1.0.0",
            description="Local-only original Python ETL and batch anomaly analysis.")
ROOT=Path(__file__).resolve().parent.parent
DIST=ROOT/"browser-demo"/"dist"

class Batch(BaseModel):
    lines: Annotated[list[Annotated[str, Field(max_length=4096)]], Field(min_length=1,max_length=2000)]
    contamination: Annotated[float,Field(ge=.01,le=.30)] = .05

@app.get("/api/health")
def health():
    return {"status":"up","mode":"local in-memory ETL"}

@app.get("/api/sample")
def sample():
    r=random.Random(42); start=datetime(2026,1,1,12)
    lines=[generate_log_line(start+timedelta(milliseconds=i*100),"INFO","API_REQUEST",r.choice(SERVICES),r) for i in range(80)]
    lines.extend([lines[0],"malformed sample line"])
    return {"lines":lines}

@app.post("/api/analyze")
def analyze(batch:Batch):
    if sum(len(x) for x in batch.lines)>1_000_000:
        raise HTTPException(413,"Batch text exceeds 1 MB")
    parsed,malformed=parse_logs(batch.lines)
    valid,invalid=validate_records(parsed)
    frame,duplicate_count=detect_duplicates(build_dataframe(valid))
    counts={"raw":len(batch.lines),"parsed":len(parsed),"malformed":len(malformed),"invalid":len(invalid),"duplicates":int(duplicate_count),"clean":len(frame)}
    if frame.empty:
        return {"counts":counts,"model_fitted":False,"anomalies":0,"rows":[],"rejections":[{"reason":r["rejection_reason"]} for r in malformed+invalid][:100]}
    work,preprocessor=prepare_features(frame)
    work=detect_anomalies(work,preprocessor,contamination=batch.contamination)
    work=calculate_rule_signals(work)
    work["anomaly_reason"]=work.apply(build_anomaly_reason,axis=1)
    columns=["timestamp","log_level","event_type","service","endpoint","status","response_time_ms","is_anomaly","anomaly_score","anomaly_reason"]
    rows=json.loads(work[columns].to_json(orient="records",date_format="iso"))
    return {"counts":counts,"model_fitted":bool(work["ml_prediction"].notna().any()),"anomalies":int(work["is_anomaly"].sum()),"rows":rows[:2000],"rejections":[{"reason":r["rejection_reason"]} for r in malformed+invalid][:100]}

@app.get("/workbench", include_in_schema=False)
def workbench():
    return FileResponse(ROOT/"dashboard_v2"/"workbench.html")

# Keep API routes before the static mount.
app.mount("/",StaticFiles(directory=DIST,html=True),name="demo")
