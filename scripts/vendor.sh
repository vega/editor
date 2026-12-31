#!/usr/bin/env bash

set -e

DATA=public/data
SPEC=public/spec
VEGA_LITE_IMAGES=public/images/examples/vl
mode=${1:-}

if [[ "$mode" == --preview-thumbnails && -d "$VEGA_LITE_IMAGES" ]]; then
  exit 0
fi

download_dir=$(mktemp -d)
trap 'rm -rf "$download_dir"' EXIT

VEGA_LITE_VERSION=$(scripts/version.sh vega-lite)
vega_lite_dir="$download_dir/vega-lite-$VEGA_LITE_VERSION"

extract_vega_lite() {
  local archive="$download_dir/vl.tar.gz"
  # Vega's build-editor-preview.sh leaves the archive it used for the example specs here.
  if [[ "$mode" == --preview-thumbnails && -f vega-lite.tar.gz ]]; then
    archive=vega-lite.tar.gz
  else
    curl -fsSL "https://github.com/vega/vega-lite/archive/refs/tags/v$VEGA_LITE_VERSION.tar.gz" -o "$archive"
  fi
  tar -xzf "$archive" -C "$download_dir" "$@"
}

copy_vega_lite_images() {
  node scripts/vendor-example-images.js "$SPEC/vega-lite/index.json" "$vega_lite_dir/examples/compiled" "$VEGA_LITE_IMAGES" vl
}

# Vega branch previews supply their own specs and data and skip npm's prepare step.
if [[ "$mode" == --preview-thumbnails ]]; then
  extract_vega_lite "vega-lite-$VEGA_LITE_VERSION/examples/compiled"
  copy_vega_lite_images
  exit 0
fi

echo "Copying data to '$DATA'."
rm -rf "$DATA"
mkdir -p "$DATA"
cp -R node_modules/vega-datasets/data/. "$DATA/"

echo "Copy examples to '$SPEC'."

# without v!
VEGA_VERSION=$(node -p 'require("./package.json").dependencies["vega-cli"]')
vega_docs="$download_dir/vega-$VEGA_VERSION/docs"
curl -fsSL "https://github.com/vega/vega/archive/refs/tags/v$VEGA_VERSION.tar.gz" -o "$download_dir/vega.tar.gz"
tar -xzf "$download_dir/vega.tar.gz" -C "$download_dir" "vega-$VEGA_VERSION/docs"
extract_vega_lite "vega-lite-$VEGA_LITE_VERSION/examples" "vega-lite-$VEGA_LITE_VERSION/site/_data"

rm -rf "$SPEC"
mkdir -p "$SPEC/vega" "$SPEC/vega-lite"
cp "$vega_docs/examples/"*.vg.json "$SPEC/vega"
cp "$vega_lite_dir/examples/specs/"*.vl.json "$SPEC/vega-lite/"

cp "$vega_lite_dir/site/_data/examples.json" "$SPEC/vega-lite/index.json"
cp "$vega_docs/_data/examples.json" "$SPEC/vega/index.json"

echo "Copy example thumbnails."
node scripts/vendor-example-images.js "$SPEC/vega/index.json" "$vega_docs/examples/img" public/images/examples/vg vg
copy_vega_lite_images
