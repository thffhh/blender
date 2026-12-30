bl_info = {
    "name": "AI Studio Bridge",
    "author": "AI Studio",
    "version": (0, 1, 0),
    "blender": (4, 2, 0),
    "location": "View3D > Sidebar > AI Studio",
    "description": "Generate procedural Blender scenes from natural-language prompts using the AI Studio endpoint.",
    "category": "3D View",
}

import json
import urllib.request
import urllib.error

import bpy
from bpy.props import StringProperty, FloatProperty
from bpy.types import Operator, Panel, PropertyGroup


class AIStudioSettings(PropertyGroup):
    prompt: StringProperty(
        name="Prompt",
        description="Describe the 3D scene to create",
        default="A small futuristic anime-inspired room with a desk, monitor, chair and glowing blue lights",
    )
    endpoint: StringProperty(
        name="AI Studio API",
        description="The AI Studio scene endpoint",
        default="https://blender-ai-studio-api.tpblendercloudstudio.workers.dev/scene",
    )
    spacing: FloatProperty(
        name="Spacing",
        description="Spacing between generated objects",
        default=2.0,
        min=0.25,
        max=20.0,
    )


def _request_scene(endpoint, prompt):
    payload = json.dumps({"prompt": prompt}).encode("utf-8")
    request = urllib.request.Request(
        endpoint,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            data = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"AI Studio returned HTTP {exc.code}: {detail[:400]}")
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Could not reach AI Studio: {exc.reason}")
    if not isinstance(data, dict) or not isinstance(data.get("objects"), list):
        raise RuntimeError("AI Studio returned an invalid scene plan.")
    return data


def _make_material(name, color):
    material = bpy.data.materials.new(name=name)
    material.diffuse_color = (*color, 1.0)
    material.use_nodes = True
    principled = material.node_tree.nodes.get("Principled BSDF")
    if principled:
        principled.inputs["Base Color"].default_value = (*color, 1.0)
        principled.inputs["Metallic"].default_value = 0.15
        principled.inputs["Roughness"].default_value = 0.38
    return material


def _create_object(item, collection, index):
    kind = item.get("type", "cube")
    name = str(item.get("name", f"AI Object {index + 1}"))[:80]
    location = item.get("position", [0.0, 0.0, 0.5])
    rotation = item.get("rotation", [0.0, 0.0, 0.0])
    scale = item.get("scale", [1.0, 1.0, 1.0])
    if not all(isinstance(v, (int, float)) for v in location + rotation + scale):
        raise ValueError(f"Invalid transform for {name}")

    if kind == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16)
    elif kind == "cylinder":
        bpy.ops.mesh.primitive_cylinder_add(vertices=32)
    elif kind == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=32)
    elif kind == "torus":
        bpy.ops.mesh.primitive_torus_add(major_segments=48, minor_segments=12)
    else:
        bpy.ops.mesh.primitive_cube_add()

    obj = bpy.context.object
    obj.name = name
    obj.location = location
    obj.rotation_euler = rotation
    obj.scale = scale
    for old_collection in list(obj.users_collection):
        old_collection.objects.unlink(obj)
    collection.objects.link(obj)

    color_value = item.get("color", "#8B7CFF")
    try:
        color = tuple(int(color_value[i:i + 2], 16) / 255.0 for i in (1, 3, 5))
        if len(color) != 3:
            raise ValueError
    except (ValueError, TypeError, IndexError):
        color = (0.45, 0.38, 0.95)
    obj.data.materials.append(_make_material(f"{name} Material", color))
    return obj


class OBJECT_OT_ai_studio_generate(Operator):
    bl_idname = "object.ai_studio_generate"
    bl_label = "Generate Scene"
    bl_description = "Ask AI Studio for a scene plan and create it in Blender"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        settings = context.scene.ai_studio_settings
        if not settings.prompt.strip():
            self.report({"WARNING"}, "Enter a scene description first.")
            return {"CANCELLED"}
        try:
            result = _request_scene(settings.endpoint, settings.prompt.strip())
            objects = result["objects"][:50]
            if not objects:
                raise RuntimeError("The scene plan contains no objects.")
            collection = bpy.data.collections.new("AI Studio Scene")
            context.scene.collection.children.link(collection)
            created = []
            for index, item in enumerate(objects):
                if not isinstance(item, dict):
                    continue
                created.append(_create_object(item, collection, index))
            if not created:
                raise RuntimeError("No valid objects were generated.")
            bpy.ops.object.select_all(action="DESELECT")
            for obj in created:
                obj.select_set(True)
            context.view_layer.objects.active = created[0]
            self.report({"INFO"}, f"Created {len(created)} objects with AI Studio.")
            return {"FINISHED"}
        except Exception as exc:
            self.report({"ERROR"}, str(exc)[:240])
            return {"CANCELLED"}


class VIEW3D_PT_ai_studio(Panel):
    bl_label = "AI Studio"
    bl_idname = "VIEW3D_PT_ai_studio"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "AI Studio"

    def draw(self, context):
        layout = self.layout
        settings = context.scene.ai_studio_settings
        layout.label(text="Prompt to 3D scene", icon="LIGHT")
        layout.prop(settings, "prompt", text="")
        layout.prop(settings, "endpoint")
        layout.operator("object.ai_studio_generate", icon="OUTLINER_OB_MESH")
        layout.separator()
        layout.label(text="Creates editable Blender mesh primitives.")
        layout.label(text="Requires an internet connection.")


CLASSES = (
    AIStudioSettings,
    OBJECT_OT_ai_studio_generate,
    VIEW3D_PT_ai_studio,
)


def register():
    for cls in CLASSES:
        bpy.utils.register_class(cls)
    bpy.types.Scene.ai_studio_settings = bpy.props.PointerProperty(type=AIStudioSettings)


def unregister():
    del bpy.types.Scene.ai_studio_settings
    for cls in reversed(CLASSES):
        bpy.utils.unregister_class(cls)


if __name__ == "__main__":
    register()
