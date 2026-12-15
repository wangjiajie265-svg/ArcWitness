"""Compare a CUDA angular interval solver with the app's circle intersections."""
import argparse
import json
from pathlib import Path
import subprocess
import numpy as np
from accelerator import GPU

parser=argparse.ArgumentParser()
parser.add_argument("--count", type=int, default=1024)
args=parser.parse_args()
rng=np.random.default_rng(8502)
rows=[]
diameters=[]
for i in range(args.count):
    d=rng.integers(30,591)
    eps=rng.uniform(.08,1.8)
    phase=rng.uniform(0,np.pi*2)
    angles=phase+np.linspace(0,rng.uniform(.18,2.6),8)
    rad=d/2+rng.uniform(-eps,eps,8)*.9
    if i%3==0:
        rad[i%8]+=eps*rng.uniform(1.1,8)
    pts=np.column_stack((rad*np.cos(angles),rad*np.sin(angles)))+rng.uniform(-100,100,2)
    rows.append([*pts.ravel(),eps])
    diameters.append(int(d))
scenes=np.ascontiguousarray(rows,dtype=np.float64)
gpu=GPU()
try:
    print(gpu.device,flush=True)
    expected=gpu.evaluate(scenes).reshape(-1,581)
finally:
    gpu.close()
assert np.min(expected)>=0, "arc storage exceeded"
js="""
const R=require('./web/core.js')
const rows=JSON.parse(require('node:fs').readFileSync(0,'utf-8'))
const res=Buffer.alloc(rows.length*581)
let i=0
for(const row of rows){
 const pts=Array.from({length:8},(_,j)=>row.slice(2*j,2*j+2))
 for(let d=20;d<=600;d++)res[i++]=Number(!!R.probe(pts,d,row[16],false).center)
}
process.stdout.write(res)
"""
data=subprocess.check_output(["node","-e",js],cwd=Path(__file__).resolve().parents[1],
    input=json.dumps(rows).encode("utf8"))
observed=np.frombuffer(data,dtype=np.uint8).reshape(expected.shape)
mismatch=np.count_nonzero(observed!=expected)
print("Decisions:",observed.size,"accepted:",int(observed.sum()),"disagreements:",mismatch)
assert not mismatch
assert all(observed[i,d-20] for i,d in enumerate(diameters) if i%3)
