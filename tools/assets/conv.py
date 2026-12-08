# usage: python conv.py -- src out.glb maxTris [excludeRegex] [rotZdeg]
import bpy, sys, re, math, bmesh, mathutils
args = sys.argv[sys.argv.index('--')+1:]
src, out, maxt = args[0], args[1], int(args[2])
excl = re.compile(args[3]) if len(args) > 3 and args[3] else None
rotz = float(args[4]) if len(args) > 4 else 0
bpy.ops.wm.read_factory_settings(use_empty=True)
ext = src.lower().rsplit('.',1)[1]
if ext == 'blend':
    with bpy.data.libraries.load(src) as (a, b): b.objects = a.objects
    for o in b.objects:
        if o and o.type == 'MESH': bpy.context.scene.collection.objects.link(o)
elif ext == 'fbx': bpy.ops.import_scene.fbx(filepath=src)
elif ext == 'obj': bpy.ops.wm.obj_import(filepath=src)
elif ext in ('glb','gltf'): bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
for o in list(sc.objects):
    if o.type != 'MESH' or (excl and excl.search(o.name)) or o.hide_render:
        print('drop', o.name); bpy.data.objects.remove(o)
ms = [o for o in sc.objects if o.type == 'MESH']
import statistics
cs = {o: o.matrix_world @ (sum((mathutils.Vector(v) for v in o.bound_box), mathutils.Vector())/8) for o in ms}
med = mathutils.Vector([statistics.median(c[i] for c in cs.values()) for i in range(3)])
ds = sorted((c-med).length for c in cs.values()); lim = max(ds[int(len(ds)*0.8)] * 2.2, 1e-6)
for o in list(ms):
    if (cs[o]-med).length > lim: print('outlier', o.name); ms.remove(o); bpy.data.objects.remove(o)
for m in bpy.data.materials:
    if not m.use_nodes:
        col = tuple(m.diffuse_color); m.use_nodes = True
        b = m.node_tree.nodes.get('Principled BSDF')
        if b: b.inputs['Base Color'].default_value = col; b.inputs['Roughness'].default_value = 0.6
for o in ms: print('keep', o.name, len(o.data.polygons))
bpy.ops.object.select_all(action='DESELECT')
for o in ms:
    o.select_set(True)
    for m in o.modifiers:
        if m.type != 'ARMATURE':
            bpy.context.view_layer.objects.active = o
            try: bpy.ops.object.modifier_apply(modifier=m.name)
            except Exception as e: print('mod', e)
bpy.context.view_layer.objects.active = ms[0]
for o in ms: o.parent = None if o.parent and o.parent.type!='MESH' else o.parent
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.join()
o = bpy.context.view_layer.objects.active
if len(args) > 5:
    t = [int(args[5][i:i+2],16)/255 for i in (0,2,4)]
    mat = bpy.data.materials.new('paint'); mat.use_nodes = True
    b = mat.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (t[0]**2.2, t[1]**2.2, t[2]**2.2, 1); b.inputs['Roughness'].default_value = 0.55; b.inputs['Metallic'].default_value = 0.3
    o.data.materials.clear(); o.data.materials.append(mat)
bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.triangulate(bm, faces=bm.faces); tris = len(bm.faces); bm.free()
if tris > maxt:
    d = o.modifiers.new('dec', 'DECIMATE'); d.ratio = maxt / tris
    bpy.ops.object.modifier_apply(modifier='dec')
o.rotation_euler = (0, 0, math.radians(rotz)); bpy.ops.object.transform_apply(rotation=True)
bb = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
mn = mathutils.Vector([min(p[i] for p in bb) for i in range(3)]); mx = mathutils.Vector([max(p[i] for p in bb) for i in range(3)])
o.location -= mathutils.Vector(((mn.x+mx.x)/2, (mn.y+mx.y)/2, mn.z)); bpy.ops.object.transform_apply(location=True)
print('OUT tris', tris, '->', len(o.data.polygons), 'size', tuple(round(v,2) for v in (mx-mn)))
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_image_format='JPEG', export_apply=True)
