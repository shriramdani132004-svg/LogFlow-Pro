"""Train a small Isolation Forest on synthetic baseline telemetry and export tree paths.
The browser executes the same fitted model, without a Python server or network call.
"""
import json, math, random
from pathlib import Path
import numpy as np
from sklearn.ensemble import IsolationForest

def features(latency, status, level):
    return [math.log1p(latency), status//100, {"DEBUG":0,"INFO":1,"WARN":2,"ERROR":3}[level]]

def baseline(seed=42, count=1800):
    r=random.Random(seed)
    rows=[]
    for _ in range(count):
        service=r.randrange(6)
        rare=r.random()<.045
        if rare:
            ms=r.randint(800,4500); status=r.choice([200,429,500,502,503]); level=r.choice(["WARN","ERROR"])
        else:
            ms=round(max(12,r.lognormvariate(math.log(80+service*12),.42)))
            status=r.choices([200,201,400,404],[78,16,4,2])[0]
            level="WARN" if status>=400 else ("DEBUG" if r.random()<.12 else "INFO")
        rows.append(features(ms,status,level))
    return rows

def export_model(path):
    forest=IsolationForest(n_estimators=48,max_samples=128,contamination=.05,random_state=42)
    forest.fit(np.asarray(baseline(),dtype=np.float32))
    trees=[]
    for estimator in forest.estimators_:
        t=estimator.tree_
        trees.append([[int(t.children_left[i]),int(t.children_right[i]),int(t.feature[i]),float(t.threshold[i]),int(t.n_node_samples[i])] for i in range(t.node_count)])
    fixtures=[[65,200,"INFO"],[110,201,"DEBUG"],[4200,503,"ERROR"],[990,429,"WARN"],[280,200,"INFO"],[47,404,"WARN"]]
    scores=forest.decision_function(np.asarray([features(*x) for x in fixtures],dtype=np.float32))
    payload={"model":"Isolation Forest","training":"Synthetic baseline, seed 42","rows":1800,"trees":trees,"max_samples":int(forest.max_samples_),"offset":float(forest.offset_),"fixtures":[{"input":x,"decision":float(y)} for x,y in zip(fixtures,scores)]}
    Path(path).write_text(json.dumps(payload,separators=(",",":")))
    print(f"Exported {len(trees)} fitted trees, {payload['rows']} training records")
    return payload

if __name__=="__main__":
    import sys
    export_model(sys.argv[1] if len(sys.argv)>1 else "forest.json")
