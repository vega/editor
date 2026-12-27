#!/usr/bin/env bash
# requires https://www.gnu.org/software/parallel/

set -e

mkdir -p public/images/examples/vl

pushd public

echo "Generating PNGs for Vega-Lite..."
ls spec/vega-lite/*.vl.json | parallel --halt 1 "../node_modules/.bin/vl2vg {} | ../node_modules/.bin/vg2png > images/examples/vl/{/.}.png"

popd
