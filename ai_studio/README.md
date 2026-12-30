# AI Studio integration for Blender

This folder is an additive companion layer. It does not modify Blender's core source, UI, build system, or default behavior.

## What is included

- `web/`: browser-based 3D scene workspace using Three.js.
- `web/functions/api/scene.js`: Cloudflare Pages Function. It uses the Cloudflare Workers AI binding when available and falls back to a deterministic procedural scene plan.
- `blender_addon/`: optional Blender add-on panel that requests a scene plan and creates editable Blender mesh primitives.

## Browser workspace

The web workspace is a lightweight 3D companion, not a full browser port of Blender. Full Blender-in-browser requires a separate Emscripten/WebAssembly build of Blender and its dependencies, which is a much larger engineering project.

The browser app supports:
- Prompt-to-scene planning.
- Interactive 3D viewport with orbit controls.
- Primitive object list and basic scene generation.
- GLB export for import into desktop Blender.
- Responsive layout for mobile and desktop.

## Deploy on Cloudflare Pages

Create a Pages project connected to this GitHub repository:
- Production branch: `ai-studio-integration`
- Root directory: `/ai_studio/web`
- Build command: leave empty (static HTML, no build step)
- Build output directory: `/`

Enable a Workers AI binding named `AI` in both Preview and Production environments. The function uses `@cf/meta/llama-3.1-8b-instruct`. Without the binding, the workspace still works in procedural fallback mode.

## Install the Blender add-on

1. In Blender, open Preferences > Get Extensions / Add-ons.
2. Choose Install from Disk and select `blender_addon/__init__.py` (or package the folder as a ZIP).
3. Enable **AI Studio Bridge**.
4. Open the 3D View sidebar with `N`, then select the **AI Studio** tab.
5. Set the AI Studio API URL if your Pages project uses a different hostname.
6. Enter a prompt and click **Generate Scene**.

Generated objects are editable Blender mesh primitives with materials. The add-on makes an HTTPS request to the Pages Function. It does not upload the current .blend file or send scene contents.

## Security and limitations

- No API keys are stored in the browser or repository.
- The scene endpoint accepts prompt text only and caps object count and transform ranges.
- The endpoint does not execute generated Python or arbitrary code.
- AI model availability and quotas depend on the Cloudflare account and Workers AI plan.
- The fallback is procedural, not a generative AI model.
- This is an initial integration layer; high-fidelity text-to-mesh, image-to-3D, rigging, sculpting and animation generation require dedicated 3D models and additional backend services.
