#!/bin/bash
# usage: stills.sh name fmt t...
name=$1; f=$2; shift 2
for t in "$@"; do fr=$(python3 -c "print(round($t*30))"); npx remotion still src/index.ts $f ../out/v3-stills/${name}_${f}_$t.png --frame=$fr --image-format=png >/dev/null 2>&1; done
