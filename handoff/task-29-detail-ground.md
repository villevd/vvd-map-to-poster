# Task 29: detail ground patch (19_game_detail.js)

## Goal
Make the sharp aerial ground patch around the player better and cheaper: cross-fade on rebuild, a coarser outer ring,
async tile assembly, ground-height handling at building edges, no leaks, perf gating, mipmapped anisotropic texture with a slight sharpen.

## Status
Done. `node --check` passes; static_site export to scratchpad\detailground succeeds. Not verified in a browser (not allowed for this task).

## Findings and changes
- Two rings: inner 256 m at zoom 19 (rebuilt every 64 m), outer 768 m at zoom 18, 1536 px (rebuilt every 192 m), under the inner.
- Pop removed: each rebuild is a new layer fading in over 0.4 s while old layers fade out; layers disposed when faded.
- Canvas assembly yields a frame every 12 tiles; superseded builds abort (generation counter).
- Prefetch of the next inner patch's tiles 128 m ahead in the travel direction. satBitmap LRU is 400 entries (05_imagery.js); ~110 + 36 + 110 tiles fits.
- Height: vertex takes the 3x3 minimum when it sits >0.6 m above a neighbour that is >0.9 m lower (overhang ground). Quads with raw range >1 m are skipped and the skip is dilated by one quad.
- Not done: separate small rooftop decal (roofs keep roof height where the local range is small).
- Sharpen: ctx.filter 'contrast(1.06) saturate(1.1)' when supported; texture uses mipmaps and max anisotropy.
- Gating: no work when PERF.potato, PERF.aggr > 0.5, texScale 0, gfx > 0.6 or sat imagery off.
- Leak check: renderer.info.memory.geometries and .textures in the console should return to the pre-game count after leaving.

## Files touched
- map3d/web/viewer/js/19_game_detail.js (rewritten; only this file)
- handoff/task-29-detail-ground.md

## Next steps
- Browser check of fade and frame time (not done here).
