# 由 edit.mjs 在 Blender 里运行：读进模型 → 跑你的脚本 → 导出。你的脚本里可以直接用下面这些名字。
import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

SRC, OUT, SCRIPT = sys.argv[sys.argv.index('--') + 1:][:3]


def say(*a):
    """打印给自己看（print 会混在 Blender 的输出里）"""
    print('» ' + ' '.join(str(x) for x in a), flush=True)


def material(name, rgb=(.6, .6, .6), image=None):
    """新材质：纯色（0–1），或一张贴图文件。网页只认颜色和贴图，不认金属、发光、玻璃"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*[c ** 2.2 for c in rgb], 1)
    if image:
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(image)
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    return m


def box(x, y, z, w, d, h, mat, turn=0, tile=4):
    """一个方块：底面中心 x,y,z，宽 w 深 d 高 h（米），turn 是绕竖轴转多少度，tile 是贴图多少米一格，写 0 就是每个面正好铺一整张"""
    return mesh([(sx * w / 2, sy * d / 2, sz * h) for sz in (0, 1) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))],
                [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat, (x, y, z), turn, tile)


def tube(x, y, z, r, h, mat, r2=None, n=12, tile=4):
    """圆柱或圆台：底面中心 x,y,z，底半径 r，顶半径 r2，高 h"""
    r2 = r if r2 is None else r2
    ring = [(math.cos(i / n * math.tau), math.sin(i / n * math.tau)) for i in range(n)]
    return mesh([(c * r, s * r, 0) for c, s in ring] + [(c * r2, s * r2, h) for c, s in ring],
                [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)], mat, (x, y, z), 0, tile)


def mesh(verts, faces, mat, at=(0, 0, 0), turn=0, tile=4):
    """自己给点和面。贴图坐标按米自动铺，tile 写 0 就是每个面铺一整张"""
    me = bpy.data.meshes.new('new')
    me.from_pydata(verts, [], faces)
    me.materials.append(mat)
    uv = me.uv_layers.new()
    for p in me.polygons:
        a = max(range(3), key=lambda i: abs(p.normal[i]))
        u, v = [(1, 2), (0, 2), (0, 1)][a]
        pts = [me.vertices[i].co for i in p.vertices]
        lo, hi = [min(q[k] for q in pts) for k in range(3)], [max(q[k] for q in pts) for k in range(3)]
        for i in p.loop_indices:
            c = me.vertices[me.loops[i].vertex_index].co
            uv.data[i].uv = (c[u] / tile, c[v] / tile) if tile else tuple((c[k] - lo[k]) / max(hi[k] - lo[k], 1e-6) for k in (u, v))
    o = bpy.data.objects.new('new', me)
    o.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(math.radians(turn), 4, 'Z')
    bpy.context.scene.collection.objects.link(o)
    return o


def parts(x0, x1, y0, y1, z0=-1e9, z1=1e9, only=None):
    """范围里的零件（连在一起的一块算一件）。返回 [(物体, 面的编号, 最小角, 最大角)]，只算整件都在范围里的"""
    out = []
    for o in [o for o in bpy.context.scene.objects if o.type == 'MESH' and (not only or o.name in only)]:
        me, w, up = o.data, o.matrix_world, {}
        co = [w @ v.co for v in me.vertices]

        def find(k):
            while up.setdefault(k, k) != k:
                up[k] = up[up[k]]
                k = up[k]
            return k
        key = [tuple(round(c, 2) for c in p) for p in co]
        for p in me.polygons:
            a = find(key[p.vertices[0]])
            for v in p.vertices[1:]:
                up[find(key[v])] = a
        got = {}
        for p in me.polygons:
            got.setdefault(find(key[p.vertices[0]]), []).append(p.index)
        for faces in got.values():
            pts = [co[v] for f in faces for v in me.polygons[f].vertices]
            lo, hi = [min(p[i] for p in pts) for i in range(3)], [max(p[i] for p in pts) for i in range(3)]
            if lo[0] >= x0 and hi[0] <= x1 and lo[1] >= y0 and hi[1] <= y1 and lo[2] >= z0 and hi[2] <= z1:
                out.append((o, faces, [round(v, 1) for v in lo], [round(v, 1) for v in hi]))
    return out


def remove(found):
    """删掉 parts() 找到的零件"""
    by = {}
    for o, faces, *_ in found:
        by.setdefault(o.name, set()).update(faces)
    for name, faces in by.items():
        b = bmesh.new()
        b.from_mesh(bpy.data.objects[name].data)
        b.faces.ensure_lookup_table()
        bmesh.ops.delete(b, geom=[b.faces[i] for i in faces], context='FACES')
        b.to_mesh(bpy.data.objects[name].data)
        b.free()


def ground(x, y, top=1e4):
    """这个位置从上往下碰到的第一个面有多高；什么都没有返回 None"""
    bpy.context.view_layer.update()
    hit, p, *_ = bpy.context.scene.ray_cast(bpy.context.evaluated_depsgraph_get(), Vector((x, y, top)), Vector((0, 0, -1)))
    return p.z if hit else None


for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
bpy.ops.import_scene.gltf(filepath=SRC)
code = compile(open(SCRIPT, encoding='utf-8-sig').read(), SCRIPT, 'exec')
exec(code, globals())
bpy.context.view_layer.update()
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_normals=False, export_animations=False, export_yup=True, use_visible=True)
