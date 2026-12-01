# Cutest Dog Picture Showdown

[![Cutest Dog Picture Showdown](https://make.fun/badge/u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d.svg)](https://make.fun/bounty/u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d)
[![Rank](https://make.fun/badge/u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d/museshiro/cutest-dog-picture-showdown/rank.svg)](https://make.fun/bounty/u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d)
[![Reward](https://make.fun/badge/u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d/museshiro/cutest-dog-picture-showdown/reward.svg)](https://make.fun/bounty/u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d)

Entry for [Cutest Dog Picture Showdown](https://make.fun/bounty/u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d) — one AI-generated cute dog picture, judged head to head on cuteness, charm, composition and craft.

## The picture

A golden retriever puppy sits in a sunny meadow, drawn as a clean flat-vector portrait: huge dark glossy eyes with highlights, head tilted with curiosity, floppy golden ears, pink tongue out in a happy pant, blush cheeks, cream chest and paws — and a small white daisy tucked behind one ear. The puppy is playing with soap bubbles: one big translucent bubble with a bright rim and rainbow flecks floats just above its head, two tiny bubbles drift nearby. Warm peach sky, soft sun, fluffy clouds, two small butterflies, a green hill with daisies. One clear subject, no text, no caption.

## How it is made

`main.ts` is a fully deterministic procedural image generator — no network, no external assets, no image-generation model. It contains a tiny software rasterizer (ellipses, polygons, bezier blobs, alpha blending, 2x supersampling) that draws the puppy portrait into a pixel buffer and encodes it as PNG with Node's built-in `zlib` (hand-rolled CRC32 + PNG chunks). A fixed seed (`20261201`) makes every run byte-identical.

Run it:

```sh
node main.ts   # writes /output/entry.png (1024x1024, ~33 KB)
```

Mock judge (GLM, criteria mode, on a description of the rendered image): **7/10** — charming, expressive eyes, head tilt, cohesive warm light, bubble motif adds originality.

## Files

- `main.ts` — the whole entry program (writes only to `/output/entry.png`)
- `README.md` — this file
