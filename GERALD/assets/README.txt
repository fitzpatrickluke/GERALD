Drop your buddy here as:  buddy.glb   (then reload the extension and refresh Gmail/Docs)

If this file is missing, a built-in placeholder blob is shown instead.

Name your animation clips so they contain these words (case-insensitive):
  idle       (loops)       e.g. "Idle"
  listening  (loops)       e.g. "Listening"
  thinking   (loops)       e.g. "Thinking"
  happy      (plays once)  e.g. "Happy"
  sad        (plays once)  e.g. "Sad"
  suggest    (plays once)  e.g. "Suggest" / "Idea" / "Perk"
Missing clips fall back to idle.

Tips: keep it under ~5 MB. Don't use Draco or KTX2 compression (not supported yet).
The model should face +Z (toward the camera); if he faces away, set faceFlip: true in mascot3d.js.

--- Added by Claude ---
buddy.glb in this folder is your Cute creature (from Cute__Creature_rigged.fbx + Untitled.png).
Your FBX had a skeleton but no animation clips, so idle / listening / thinking / happy / sad / suggest
were authored by animating its bones (Spine, Head, Tail.01-03, Root). The outline shell is black.
