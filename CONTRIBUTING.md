# Contributing to Vega Editor

Follow the [Vega-Lite contributing guidelines](https://github.com/vega/vega-lite/blob/master/CONTRIBUTING.md).

## Development Setup

Install [Node.js 24 and npm](https://nodejs.org/), `bash`, `curl`, and `tar`.

Your working copy of this git repository must be located at least two levels below the system root `/`.
E.g. `/home/user/editor` or `/vega/editor`, but not `/editor`.

1. Run `npm install` in your working copy.
   * If you are running into issues with installing canvas, follow the [canvas installation guide](https://github.com/Automattic/node-canvas?tab=readme-ov-file#installation).
2. Run `npm start` and open [http://localhost:1234](http://localhost:1234).

### Run Vega-Editor With Docker

```bash
sudo docker run -it --rm -p 127.0.0.1:1234:1234 node:24 bash -xc 'mkdir -p vega/editor && git clone --depth=1 https://github.com/vega/editor.git vega/editor && cd vega/editor && npm install && npm start -- --host 0.0.0.0'
```

## Local Testing & Debugging

The editor is useful for testing if you are involved in Vega and Vega-Lite development. To use Vega, Vega-Lite, or Vega Datasets from another directory on your computer, you need to link it. For this, run `npm link` in the directory of the library that you want to link. Then, in this directory run `npm link <name of library>`, e.g. `npm link vega` or `npm link vega-lite`.

For example, to link Vega, run

```bash
cd VEGA_DIR/packages/vega
npm link

cd VEGA_EDITOR_DIR
npm link vega
```

Restart the development server after linking. The version pickers (in Settings) mark a linked Vega or Vega-Lite checkout as **local** and select it by default. You can switch to a published release and back while working on the same spec.

The Vega editor supports [React Developer Tools](https://github.com/facebook/react-devtools) and [Redux DevTools](https://github.com/zalmoxisus/redux-devtools-extension).

## Example thumbnails

`npm run vendor` copies gallery thumbnails from the same Vega and Vega-Lite releases as the example specs.

To override a release thumbnail, add a PNG under `scripts/thumbnail-overrides/` named `<example-name>.vg.png` for Vega or `<example-name>.vl.png` for Vega-Lite. Use the exact example name from the gallery index. Run `npm run vendor` and open the Editor's Examples gallery to check the result.

## Pull request previews

Previews let reviewers try editor changes in a browser without building the app locally. Maintainers can add `preview` to a PR targeting `master`.

## Creating a release on gh-pages

Run the publish action at https://github.com/vega/editor/actions/workflows/publish.yml.
