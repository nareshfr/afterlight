"""python3 tools/prepare-car.py <source.stl> <output.glb> (numpy, scipy, trimesh, fast-simplification).
Also writes the identical GLB in a local script for offline file:// play.
Work in source coordinates +Y aft, +Z up until the final rigid transform.
"""
import base64, json, struct, sys
from pathlib import Path
import numpy as np
import trimesh as tm
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

source = tm.load(sys.argv[1])
assert len(source.faces) == 332312 and source.is_volume
_, labels = connected_components(tm.graph.edges_to_coo(source.face_adjacency, count=len(source.faces)))
print('components', np.bincount(labels), 'bounds', source.bounds)
source.update_faces(labels == np.bincount(labels).argmax())
source.remove_unreferenced_vertices()
mesh = source.simplify_quadric_decimation(face_count=56000, aggression=5)
mesh.update_faces(mesh.nondegenerate_faces(height=1e-5))
print('reduced',mesh,mesh.bounds)
v,f = mesh.vertices,mesh.faces
# Measure local shelter before splitting the normals at hard edges.
ao = np.ones(len(v))
tree = cKDTree(v)
for radius, weight in [(2,.42),(8,.47)]:
    d,i = tree.query(v, k=36, distance_upper_bound=radius)
    delta = v[np.minimum(i,len(v)-1)]-v[:,None]
    concave = np.einsum('ijk,ik->ij',delta,mesh.vertex_normals)/np.maximum(.01,d)
    ao -= weight*np.maximum(0,concave).max(1)
# Join smooth corners only across shared edges, preserving real creases.
adj = mesh.face_adjacency[mesh.face_adjacency_angles<np.radians(40)]
links = []
for a,b in [adj.T,adj.T[::-1]]:
    for k in range(3):
        match = f[a,k,None]==f[b]
        valid = match.any(1)
        links.append(np.column_stack([a*3+k,b*3+match.argmax(1)])[valid])
_,group=connected_components(tm.graph.edges_to_coo(np.vstack(links),count=f.size))
n=np.zeros((group.max()+1,3))
np.add.at(n,group,(mesh.face_angles[:,:,None]*mesh.face_normals[:,None]).reshape(-1,3))
n=tm.unitize(n)
x,y,z=mesh.triangles_center.T
x=np.abs(x)
finish=np.zeros(len(f),int)
finish[(z < -54) | ((y<-94)&(z<-35)) | ((y>60)&(x<11)&(z<-40))]=1
finish[(y>54)&(y<94)&(x>27)&(x<49)&(z<-49)]=3
finish[(y>123)&(z<-2)&(z>-16)&(x<38)]=1
# Additional fitted hardware, in the same coordinates as the scan.
parts=[]
def panel(points,mat):
    for i in range(1,len(points)-1):
        parts.append(([points[0],points[i],points[i+1]],mat))

def bezel(path,layers,side,project):
    center=np.mean(path,axis=0)
    for scale,depth,mat in layers:
        rim=[project(side*x,h,depth) for x,h in center+(path-center)*scale]
        if side<0: rim.reverse()
        if mat is not None:
            for j in range(len(rim)):
                panel([prev[j-1],prev[j],rim[j],rim[j-1]],mat)
        prev=rim
    panel(rim,1)

def rib(center,size,mat,angle=0):
    box=tm.creation.box(size)
    box.apply_transform(tm.transformations.rotation_matrix(angle,[1,0,0]))
    parts.extend((t+center,mat) for t in box.triangles)

for s in [-1,1]:
    # Twin swept nacelles around the STL's recessed tail. Slats sit behind the lens.
    def aft(x,h,d): return [x,131+.0043*x*x+d,h]
    bezel(np.array([[4,-2],[30,-2],[34,-3],[39,-7],[35,-13],[31,-15],[4,-15]]),
          [(1.18,-6,None),(1.09,.5,0),(1.02,1.1,3),(.955,1,1),(.902,1.23,4),
           (.84,1.16,1),(.80,.55,1),(.78,-1.8,1)],s,aft)
    for j in range(14):
        x=8+j*1.94
        rib(aft(s*x,-8.4,-.98),[.77,1.35,8.8-max(0,x-30)*.77],3)
    for j in range(12):
        x=9+j*1.94
        rib(aft(s*x,-8.5,-1.26),[1.88,.75,2.2],8)
    # Wrap the shoulder markers around the ends of the lower brake light.
    bezel(np.array([[32,-26],[42,-20],[44,-21],[42,-26],[32,-32]]),
          [(1.22,-6,None),(1.10,.4,0),(.95,1,3),(.81,1,1),(.78,.4,1)],
          s,lambda x,h,d:[x,124+.30*(abs(x)-32)+d,h])
    for j in range(3):
        rib([s*(34.4+j*2.85),125.6+.88*j,-27.6+1.73*j],[2.25,1,2.48],4)
    # Roof cooling cassette and side running lights.
    rib([s*9.6,89,4.3],[16,39,2.7],1,-.099)
    for j in range(9):
        rib([s*9.6,73+j*4.16,7.5-j*.394],[15.1,2.19,.86],3,.32)
    for x in [1.4,18]:
        rib([s*x,89,5.5],[1.2,40,1.6],0,-.099)
    rib([s*61,37,-49],[4,18,4],1)
    rib([s*63,37,-49],[.64,15,1.5],6)
    # Wear strips and a recessed maintenance lamp just above the wheel.
    for j in range(6):
        rib([s*(13+j*2.5),109,-39],[1.05,7,5],3,.46)
    rib([s*12,111,-38.5],[2.6,3.6,2.4],1)
    rib([s*12,112.85,-38.5],[1.65,.2,1.15],4)
    # Concentric lift collars, built into the existing circular underside turbines.
    for radius,h,mat in [(8.5,-59,1),(7.75,-60,3),(6.9,-60.6,1),(5.7,-61,5),(3.4,-61.2,3)]:
        disk=tm.creation.cylinder(radius,3,sections=32)
        parts.extend((t+[s*38,80,h],mat) for t in disk.triangles)
rib([0,111,-38.5],[17,4,4],1)
for j in range(12):
    rib([j*1.17-6.43,113.1,-38.5],[.84,.27,1.1],7)
for width,y0,h,mat in [(65,117,7,1),(63,120,5.1,3),(62,121,4.1,1),(60,122,2.64,4),(59,122.8,.52,9)]:
    rib([0,y0,-29],[width,3,h],mat)

# Export one indexed stream with disjoint material ranges. Hardware faces
# are flat shaded. Orient bezel triangles outwards for the front-face pass.
tri=np.array([t for t,m in parts])
fn=tm.triangles.normals(tri)[0]
assert len(fn)==len(tri)
P=np.vstack([v[f.ravel()],tri.reshape(-1,3)])
N=np.vstack([n[group],np.repeat(fn,3,axis=0)])
A=np.r_[ao[f.ravel()],np.ones(len(tri)*3)]
M=np.repeat(np.r_[finish,[m for t,m in parts]],3)
P=(P-[0,19,-29])[:,[0,2,1]]*[-.032,.032,.032]
N=N[:,[0,2,1]]*[-1,1,1]
assert np.allclose(np.linalg.norm(N,axis=1),1)
# Deduplicate shared corners. The finish ID sorts the vertices by material.
data,indices=np.unique(np.column_stack([M,P,N,A]).astype('<f4'),axis=0,return_inverse=True)
assert len(data)<65536 and np.isfinite(data).all()
print(len(data),'vertices',len(indices)//3,'triangles',np.bincount(M)//3)
buf=bytearray()
doc=dict(asset=dict(version='2.0',generator='Afterlight vehicle preparation'),scene=0,
         scenes=[dict(nodes=[0])],nodes=[dict(name='Airframe',mesh=0)],
         meshes=[dict(primitives=[])],materials=[],bufferViews=[],accessors=[])
def append(arr,target):
    raw=arr.tobytes()
    doc['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=len(raw),target=target))
    if target==34962:
        doc["bufferViews"][-1]["byteStride"]=int(arr.itemsize*(arr.shape[1] if arr.ndim==2 else 1))
    buf.extend(raw+b'\0'*(-len(raw)%4))
    return len(doc['bufferViews'])-1
pos=append(data[:,1:4],34962)
norm=append(data[:,4:7],34962)
ambient=append(data[:,7],34962)
def accessor(view,offset,count,ct=5126,kind='VEC3',**kw):
    doc['accessors'].append(dict(bufferView=view,byteOffset=int(offset),componentType=ct,count=int(count),type=kind,**kw))
    return len(doc['accessors'])-1
palette={0:('Graphite',.095,.65,.38),1:('Recess',.018,.26,.68),3:('Titanium',.16,.84,.29),
         4:('Tail',[1,.025,.008],0,.21),5:('Lift',[.25,.8,1],0,.25),6:('Amber',[1,.31,.02],0,.3),
         7:('Service',[.8,.89,1],0,.25),8:('Drive',[.12,.38,.55],.6,.4),9:('Filament',[1,.28,.12],0,.22)}
for k,(name,col,metal,rough) in palette.items():
    start,end=np.searchsorted(data[:,0],[k,k+1])
    size=end-start
    if not size: continue
    rgb=col if isinstance(col,list) else [col*.81,col*.92,col]
    mat=dict(name=name,extras=dict(finish=k),pbrMetallicRoughness=dict(baseColorFactor=rgb+[1],metallicFactor=metal,roughnessFactor=rough))
    if k>=4:mat.update(emissiveFactor=rgb)
    doc['materials'].append(mat)
    xyz=data[start:end,1:4]
    attrs=dict(POSITION=accessor(pos,start*12,size,min=xyz.min(0).tolist(),max=xyz.max(0).tolist()),
               NORMAL=accessor(norm,start*12,size),_AO=accessor(ambient,start*4,size,5126,'SCALAR'))
    idx=(indices.reshape(-1)[M==k]-start).astype('<u2')
    doc['meshes'][0]['primitives'].append(dict(attributes=attrs,indices=accessor(append(idx,34963),0,len(idx),5123,'SCALAR'),material=len(doc['materials'])-1))
doc['buffers']=[dict(byteLength=len(buf))]
meta=json.dumps(doc,separators=(',',':')).encode()
meta+=b' '*(-len(meta)%4)
glb=struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(buf),len(meta),b'JSON')+meta+struct.pack('<I4s',len(buf),b'BIN')+buf
Path(sys.argv[2]).write_bytes(glb)
Path('assets/afterlight-car.js').write_text("// Generated by tools/prepare-car.py for file:// playback.\nconst afterlightCarGLB='"+base64.b64encode(glb).decode()+"';\n")
