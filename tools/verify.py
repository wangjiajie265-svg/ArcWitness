"""Check an exported report using angular intervals, without the images or JS."""
import json
import math
from pathlib import Path
import sys

def require(value,reason):
    if not value:
        raise ValueError(reason)

def feasible(points,d,eps):
    """Constrain the circle center to each possible boundary in turn."""
    low,high=d/2-eps,d/2+eps
    for i,(x,y) in enumerate(points):
        for radius in (low,high):
            arcs=[(0.,math.tau)]
            for j,(a,b) in enumerate(points):
                if i==j:
                    continue
                dx,dy=a-x,b-y
                dist=math.hypot(dx,dy)
                u=(radius**2+dist**2-high**2)/(2*radius*dist)
                v=(radius**2+dist**2-low**2)/(2*radius*dist)
                if u>1+1e-12 or v<-1-1e-12:
                    arcs=[]
                    break
                if u<=-1 and v>=1:
                    continue
                near=math.acos(max(-1,min(1,v)))
                far=math.acos(max(-1,min(1,u)))
                mid=math.atan2(dy,dx)
                next_arcs=[]
                for start,end in ((mid-far,mid-near),(mid+near,mid+far)):
                    for shift in (-math.tau,0,math.tau):
                        for l,r in arcs:
                            begin,finish=max(l,start+shift),min(r,end+shift)
                            if begin<=finish+1e-11:
                                next_arcs.append((begin,finish))
                arcs=next_arcs
                if not arcs:
                    break
            if arcs:
                return True
    return False

def pack(items):
    result=[]
    for n in sorted(items):
        if result and result[-1][1]+1==n:
            result[-1][1]=n
        else:
            result.append([n,n])
    return result

def verify(doc):
    require(doc["version"]==1 and doc["units"]=="mm" and doc["grid"]==[20,600,1],"Grid")
    traces=doc["traces"]
    eps=doc["tolerance"]
    require(.05<=eps<=5 and 1<=len(traces)<=2 and len(traces)==len(doc["data"]),"Inputs")
    groups=[]
    for trace,converted in zip(traces,doc["data"]):
        length=math.dist(*trace["ruler"])
        require(1<=trace["mm"]<=1000 and length>=5,"Ruler")
        scale=length/trace["mm"]
        points=[(x/scale,y/scale) for x,y in trace["points"]]
        require(3<=len(points)<=16 and len(converted["points"])==len(points),"Count")
        require(math.isclose(scale,converted["ppm"]) and all(math.dist(a,b)<1e-7
            for a,b in zip(points,converted["points"])),"Conversion")
        groups.append(points)
    unique=[{d for d in range(20,601) if feasible(g,d,eps)} for g in groups]
    require([pack(values) for values in unique]==doc["individual"],"Individual fits")
    overlap=set.intersection(*unique)
    require(pack(overlap)==doc["ranges"],"Joint ranges")
    require([q["d"] for q in doc["accepted"]]==sorted(overlap),"Diameter list")
    for q in doc["accepted"]:
        require(len(q["centers"])==len(groups),"Center count")
        for center,group in zip(q["centers"],groups):
            require(all(abs(math.dist(p,center)-q["d"]/2)<=eps+2e-7 for p in group),"Witness")
    expected=[]
    for i,group in enumerate(groups):
        if len(group)<4:
            continue
        todo=set(range(20,601))-unique[i]
        if len(groups)==2:
            todo&=unique[1-i]
        for j in range(len(group)):
            sub=group[:j]+group[j+1:]
            extras={d for d in todo if feasible(sub,d,eps)}
            if extras:
                expected.append({"trace":i,"point":j,"count":len(extras),"ranges":pack(extras)})
    expected.sort(key=lambda x:(-x["count"],x["trace"],x["point"]))
    require(expected==doc["review"],"Leave-one-out ranges")
    print("Verified",len(overlap),"joint diameters and",len(expected),"review entries")

if __name__=="__main__":
    verify(json.loads(Path(sys.argv[1]).read_bytes()))
