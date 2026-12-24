# Player face rules

Apply these rules to every portrait concept, generated asset, prototype, editor preview and game integration in this project. They cover players, regens and staff who share the portrait system.

## Art direction

1. **Use the shipped illustrated v4 portraits as the style standard.** Before generating artwork, inspect the relevant assets in `public/images/regen-faces/` and a portrait from the current game. Supply a matching illustrated reference with every generation or edit. Start with `illustrated-heads-v4.png` and `illustrated-v4-prompts.md`. Older photographic and 3D prompts and experimental demo sheets are outside the style standard.
2. **Keep the same level of detail across every layer.** Use soft painted shading, smooth matte skin, simplified facial planes, restrained highlights and grouped hair strands. Exclude photographic pores, glossy 3D surfaces, individually sharpened hairs and camera effects. Match the existing lighting, contrast, edge softness and palette.
3. **Use photos for shape and likeness only.** Study the hairline, forehead, eye spacing, brow shape, nose, mouth, cheekbones, jaw and chin. Translate those observations into the game's illustration style. When likeness needs work, correct the geometry first. Compare the bare head as well as the styled portrait.
4. **Match the portrait setup.** Keep a level, front-facing neutral pose, consistent head scale, flat grey background and charcoal jersey. Follow v4 landmarks and cell spacing for new atlas art. Leave room for the full hairstyle, ears and chin.

## Modular assets

5. **Create the requested artwork.** A preset assembled from existing options is a fit test. Label it as such. When new assets are requested, show the new source pieces and the portraits assembled from them.
6. **Keep features independently swappable.** Separate head shape, skin tone, hair, brows, eyes, ears, nose, lips, beard, moustache and accessories. Keep colour controls independent of shape. Use bald, clean-shaven bases. Keep source skin, backgrounds and unrelated features out of reusable overlays.
7. **Fit each piece to the selected head.** Anchor hair to the crown, temples and ears, facial hair to the cheeks, upper lip, jaw and chin, and internal features to their facial landmarks. Preserve natural proportions and intentional asymmetry. Check for tilted placement, floating edges, exposed scalp, clipped curls and gaps around ears.
8. **Support every combination.** Fit new pieces across all supported head shapes and skin tones, regardless of player or nationality. Fix fit problems in the artwork or shared fitting logic. Keep all combinations available to the editor.
9. **Blend into the receiving portrait.** Preserve local skin colour and shading across swaps. Check for pasted edges, halos, rectangular patches, duplicate brows, doubled moustaches and shadow seams.

## Review and integration

10. **Check style before expanding a batch.** Place a new sample beside shipped portraits at identical scale. Revise any outlier before producing more assets. A successful likeness still needs to pass the style check.
11. **Review the actual composite.** Show bare heads, intended presets and cross-swaps at profile and thumbnail sizes. Render every new hairstyle and facial hair piece on every supported head, and every existing style on each new head. Exercise light, medium and dark tones and independent beard and moustache swaps. For a demo, state the tested subset and any remaining defects.
12. **Keep demos separate until integration is requested.** For game changes, use the shared renderer and editor, preserve existing feature IDs and saved recipes, and verify old and new portraits through normal game entry points. Report which assets are new, reused, tested and integrated.
