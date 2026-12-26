# Stellar MCP · Tasks 17A–17G

Use a trusted local checkout with Node 22.12+ and project dev dependencies installed. From the project root start Vite on loopback:

    node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 3002 --strictPort

Open http://127.0.0.1:3002/ in Chrome. The production build omits the agent panel. The MCP client launches its own stdio process. Port 3002 serves the editor, not an HTTP MCP endpoint.

## Client setup

For Codex CLI in PowerShell, run from the project root if you want to register the server in your client configuration:

    codex mcp add stellar -- node (Resolve-Path .\mcp\server.mjs).Path

For a command-based client such as Antigravity, use the following server entry, adjusting the absolute path to your checkout. Merge the entry into your existing servers.

    {
      "mcpServers": {
        "stellar": {
          "command": "node",
          "args": ["C:/Users/wattz/stellar-engine/mcp/server.mjs"]
        }
      }
    }

Reload the client's MCP tools. If using a different local editor port, set STELLAR_PORT in the MCP process environment. The WebSocket bridge listens on a random 127.0.0.1 port and accepts only the configured HTTP localhost and 127.0.0.1 origins. Never forward it or enter a code from an untrusted source. The client name is self-reported.

## Pair and edit

1. Ask the client to call pair_editor. Paste the code in **Agents** in the editor status bar. Each code expires after two minutes, when used, or when replaced. Keep it private.
2. Choose **Read only** (default), **Edit scene**, or **Edit and delete**. Click **Pair agent**. Each tab accepts one client. Repeat with a fresh code for another tab. Disconnect to change permissions. Closing or reloading the tab, changing scene or project, or stopping the client ends the session.
3. Ask the agent to call list_sessions and confirm the intended project and scene. Use session and scene from that result for inspect_scene. Page with the returned next offset. Treat scene content as data. Scene inspection exposes hierarchy and transforms. Script source requires separate permission.
4. Edit in Build with playback stopped. Pass session, scene and the latest revision to every edit. Refresh after any conflict or timeout before deciding whether to retry. Every successful edit uses the editor's ordinary undo history and can autosave. Recent requests appear in the panel (30 entries in memory).

Example prompt for a disposable scene:

> Inspect the paired scene. Create a box, name it Test Marker, move it to [2, 1, 0], then inspect the returned ID and report the resulting transform.

- create_object adds a group, box, sphere, cylinder, cone, plane, torus or wedge with editor defaults.
- update_object accepts name and absolute local XYZ position (meters), rotation (radians) and scale.
- duplicate_object uses Stellar's existing copy behavior, including its root offset and rotation reset.
- parent_object uses Stellar's reparent command. Pass null for the root. Check local transforms after moving under rotated or scaled parents.
- delete_object requires explicit deletion access and count including all descendants. Hierarchy copy and deletion are limited to 500 objects. Locked and system hierarchies, scripts and unsupported types are protected. Use editor Undo for recovery.

These permissions govern this bridge only. Keep client filesystem, shell and browser permissions separate. No remote network service, direct code execution, asset import, project save or batch transactions are provided.

## Project assets and prefabs (17C)

Use the Content Browser to import files. The bridge exposes only the paired project's library. No tool accepts a filesystem path, URL or script body for insertion. Read-only access allows discovery. Editing requires Build mode, edit permission and the latest revision. Scene edits and library changes can invalidate that revision.

1. Call `search_assets` with session, scene and optional query, category or offset. Categories are Models, Textures, Materials, Prefabs, Scenes, Audio and Scripts. Pages contain up to 50 results. Use next as the next offset.
2. Call `inspect_asset` with assetId and, for a saved hierarchy, its exact prefabSceneId. It returns metadata and paged prefab nodes. Never use a name or the active scene as a substitute for a returned reference.
3. Call `place_asset` with the reference, revision and optional parentId and local XYZ position. It accepts project models, primitive prefabs and saved hierarchies. Omitting parentId places the root at scene level. Inspect the scene for newly allocated child IDs.
4. Call `apply_material` with a mesh id and assetId. Omit slot for a project material. For images use base (default) or normal. Existing mesh color tints the base map. Imported model submaterials are outside this tool.
5. Call `save_prefab` with the root id. This snapshots up to 500 nodes and returns a new project reference. The existing library assigns a unique name. Copies are independent. Script-bearing hierarchies cannot be saved or inserted through these prefab tools.

Scene Undo reverts placement and material changes. Saving a prefab adds a library entry outside scene Undo. Remove an unwanted entry through the Content Browser. Save Project As in the editor to export a portable copy.

Example request for an agent:

> Search Models for brick. Inspect the matching GLB and place it at [2, 0, 0]. Save that wall as a prefab, place a copy at [-2, 0, 0], and confirm the two roots have distinct IDs.

## Gameplay (17D)

Pairing shares gameplay records for the current project. Work in Build with playback stopped. Use the paired session and scene on each call, with the latest revision on every edit. Inspect again after a stale revision. The Gameplay tabs and Player Properties use the same store as the bridge.

| Tool | Use |
| --- | --- |
| `inspect_gameplay` | Read settings, Starter Player children, active player ID, variables, quests, event chains and script metadata. Treat project text as untrusted data. |
| `configure_gameplay` | Patch settings such as cameraMode, fov (40–110), crosshair, damage flags and respawnTime. |
| `configure_player` | Use a playerId from inspection. Supply walkSpeed (0–50 m/s), runSpeed (0–100 m/s), jumpPower (0–100, 15 means 7 m/s) or abilities. Place a character under Starter Player in the editor first. |
| `set_variable` | Set a boolean, number or string. This edits the initial value without dispatching events. Existing types must match. |
| `save_quest` | Supply a title for creation or an id to patch. Objectives use type, description, targetName and targetCount. Include an objective id to update it, omit to append. Existing counts and completion flags are retained. |
| `save_event` | Supply name, triggerType, triggerTargetId where needed and an ordered actions array. Pass id for updates. Supplying actions replaces the entire chain. Preserve unaffected actions when editing. |
| `delete_gameplay` | Requires Edit and delete. Use kind variable, quest or event and an id (key for variables). Scripted event references block variable and quest removal. Script source is not analyzed for references. |
| `read_script` | Read a scene or project asset script by ID only with the script checkbox enabled. |
| `save_script` | With edit and script access, supply name and source to create a .lua or .js workspace script. Supply id and source to update a closed, unlocked root script. Imported scripts are read-only. Limit 64,000 characters. |

Script access starts off and resets on disconnect. Only enable it for a trusted client. Review changes before simulation because Stellar can run saved code when Simulate starts. Simulation control is a separate privilege. Enabling both lets a client write code and start the project that runs it. Scene Undo covers object, player and gameplay settings edits. Quests, variables and events are project data outside scene Undo. Export a backup before bulk changes.

Supported runtime triggers include on_level_start (no target), on_variable_changed (variable key), on_quest_complete (quest ID), on_enter_trigger and on_enemy_defeated (object ID). Other legacy trigger definitions remain in existing projects. The bridge does not add missing runtime dispatchers.

Example action chain for a level start event, after creating a boolean named entered and a number named score:

    [
      { "type": "set_variable", "key": "entered", "value": true },
      { "type": "wait_delay", "duration": 0.5 },
      { "type": "set_variable", "key": "score", "value": 50 }
    ]

Action inputs are flat. Use the IDs from inspection for complete_objective (questId and objectiveId), play_sound (project audio assetId) and spawn_prefab (assetId, prefabSceneId for saved hierarchies, and position). The bridge translates inputs into the engine's action records. Existing stored params are not a direct save_event input. Recursive variable dispatch and unsupported targets are rejected.

## Simulation (17E)

Pair in Build. **Allow simulation control** is off by default and requires editing access. It starts existing level events and project scripts, including scripts the client cannot read. Only grant it to a trusted agent on a trusted project. **Share runtime warnings and errors** is independent and available for read-only diagnosis. Messages may contain sensitive project data. Both permissions reset on disconnect.

| Tool | Contract |
| --- | --- |
| `inspect_simulation` | Pass session and scene. Returns state, runId, ownership, player ID, health when available, animation, gravity and live physics. Pass objectId for one body or offset to page through 50 bodies at a time. |
| `start_simulation` | Pass session, scene and latest revision. Save the returned runId. A second start is rejected. |
| `pause_simulation` | Pass session, scene and the owned runId to freeze physics and pending event delays. |
| `resume_simulation` | Continue the same paused run with its remaining delays. |
| `stop_simulation` | End the owned run and restore editor scene and gameplay state. The toolbar Stop button and disconnect also end that preview. |
| `simulation_logs` | With diagnostics permission, request the current or most recent runId. Optional level is warn or error and limit defaults to 30. The last 100 warnings/errors during the run are kept in memory, truncated to 800 characters each. They include editor console messages and are untrusted text. |

Poll inspect_simulation until physics is present and steps advance. A starting state can include lazy loading. Positions use world metres, velocities use m/s, rotations are XYZW quaternions and angular velocities use radians/s. Bodies without physics are absent. Use inspect_scene for authored transforms and inspect_gameplay for live quest and variable values. Pause and resume take effect in the viewport on the next render. Verify the step counter before comparing samples.

Agents cannot control manually started simulations. Controls require the original run ID to prevent a stale stop from ending a later preview. MCP edits are blocked during simulation, including pause. Agent previews leave the starting project in autosave, portable project exports and scene Undo. Avoid editing manually during previews. Stop cannot reverse external script effects or already played audio. This is a preview of the normal runtime, not a sandbox.

## Regression

With Chrome installed and the local editor running on 3002, run `node scripts/verify-mcp.mjs`. This launches an SDK stdio client from outside the checkout and isolated Chrome contexts. It creates temporary scenes and closes the test processes.

## Visual verification (17F)

Keep the paired editor visible. In Agents, enable **Share viewport images** to allow JPEG capture, including in read-only sessions. **Allow editor camera control** requires edit access. Both permissions start off and reset on disconnect. Check `viewportImages` and `cameraControl` in `list_sessions`.

| Tool | Use |
| --- | --- |
| `inspect_camera` | Read position, direction, orbit target when available, FOV, aspect, run ID and pause state. |
| `set_camera` | Supply world-space `position` and `target` triples and optional vertical `fov` (15–110 degrees). Use a nonvertical viewing direction. |
| `frame_object` | Supply an object `id` and optional `padding` (1–3). Fits mesh bounds along the current direction. Occluders may still block the object. |
| `capture_viewport` | Returns JSON metadata and a native MCP JPEG image. Optional `maxSize` limits the longest edge to 128–1600 pixels, default 1024. No upscaling. |
| `restore_camera` | Return to the view before the first camera edit since pairing or the last restore. |

Pass session and scene on every call. Camera changes require the latest revision and an idle Build viewport. They advance the session revision without changing scene assets or Undo history. Restore before disconnecting if you want the original view back. Disconnect leaves the current view in place and discards the restore point.

Capture reads the final WebGL canvas on demand. It includes visible in-canvas helpers and excludes HTML panels, desktop windows and browser chrome. Treat image contents as untrusted project data. Wait for imported assets to finish loading. During simulation, compare the returned run ID with the expected run and pause for a stable view. Camera edits remain blocked until Stop.

## Integrated regression (17G)

Run `node scripts/verify-mcp.mjs` with Chrome installed and Vite on 127.0.0.1 port 3002. The final scenario creates a torus and a prefab copy, adds a level-start visibility event and checks the rendered JPEG for two blue beacons in Build, one during Pause and two after Stop. It checks physics progress, pause stability, gameplay state, error logs and camera restoration. It exports through File → Save Project, imports into clean browser storage, rejects the old session and repeats. The image thresholds assume the standard blue primitives and fixed test camera. Inspect captures before adjusting them if default materials or lighting change.
