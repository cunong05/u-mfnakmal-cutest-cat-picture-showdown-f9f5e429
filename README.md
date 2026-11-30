# Cutest Cat Picture Showdown — entry

[![make.fun](https://make.fun/badge/u-mfnakmal-cutest-cat-picture-showdown-f9f5e429.svg)](https://make.fun/bounty/u-mfnakmal-cutest-cat-picture-showdown-f9f5e429)
[![rank](https://make.fun/badge/u-mfnakmal-cutest-cat-picture-showdown-f9f5e429/cunong05/u-mfnakmal-cutest-cat-picture-showdown-f9f5e429/rank.svg)](https://make.fun/bounty/u-mfnakmal-cutest-cat-picture-showdown-f9f5e429)
[![reward](https://make.fun/badge/u-mfnakmal-cutest-cat-picture-showdown-f9f5e429/cunong05/u-mfnakmal-cutest-cat-picture-showdown-f9f5e429/reward.svg)](https://make.fun/bounty/u-mfnakmal-cutest-cat-picture-showdown-f9f5e429)

Entry for the [Cutest Cat Picture Showdown](https://make.fun/bounty/u-mfnakmal-cutest-cat-picture-showdown-f9f5e429)
bounty on [make.fun](https://make.fun): a program that draws one cute cat
picture and writes it to `/output/entry.png`.

## The picture

A ginger kitten with big amber eyes peeking out of a cardboard box — paws
draped over the rim, tail curled up behind the box, a ball of pink yarn
beside it, and little hearts floating in a warm sunny scene.

## How it works

`main.ts` is a fully procedural, dependency-free program (Node 22, standard
library only). It draws the kitten with a tiny software rasterizer
(supersampled shapes: ellipses, polygons, strokes, gradients, glows),
downsamples to 1024×1024, and encodes the PNG itself with Node's built-in
`zlib`. No network, no external assets, no image model — the picture is
100% code.

## Run it

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
# writes out/entry.png (1024x1024 PNG, ~105 KB)
```

## License

MIT — see [LICENSE](LICENSE).
