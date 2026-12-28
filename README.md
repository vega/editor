# Vega Editor [![Build Status](https://github.com/vega/editor/workflows/Test/badge.svg)](https://github.com/vega/editor/actions) [![Deploy to Pages](https://github.com/vega/editor/actions/workflows/publish.yml/badge.svg)](https://github.com/vega/editor/actions/workflows/publish.yml)

The **Vega editor** is a web application for authoring and testing [Vega](https://github.com/vega/vega) and [Vega-Lite](https://vega.github.io/vega-lite) visualizations. It includes a number of example specifications that showcase both the visual encodings and interaction techniques. It is deployed at https://vega.github.io/editor/.

We integrated a back-end service at https://vega-editor-backend.vercel.app/ which lets a user log in through GitHub so that they can access his/her personal gists. The code for the backend is at https://github.com/vega/editor-backend.

## Editor is stuck

You can reset the Vega Editor by going to https://vega.github.io/editor/#/reset and clicking the reset button. This will reset the saved editor state.

To avoid losing the specification you have written up until that point, open the console (F12) and type **VEGA_DEBUG.vegaLiteSpec** or **VEGA_DEBUG.vegaSpec**. See [Debugging Guide](https://vega.github.io/vega/docs/api/debugging/) for futher info.

## Usage Instructions

### Run Vega-Editor With Docker
```bash
sudo docker run -it --rm -p 1234:1234 node:21 bash -xc 'mkdir -p vega/editor && git clone --depth=1 https://github.com/vega/editor.git vega/editor && cd vega/editor && npm install && npm start'
```

### Development Setup
We assume you have [Node.js and npm](https://nodejs.org/), `bash`, `curl`, and `tar` installed.

Your working copy of this git repository must be located at least two levels below the system root `/`.
E.g. `/home/user/editor` or `/vega/editor`, but not `/editor`. 

Inside your working copy ...

1. Install the dependencies:  
   `$ npm install`
   * If you are running into issues with installing canvas, follow the [canvas installation guide](https://github.com/Automattic/node-canvas?tab=readme-ov-file#installation).

2. Launch the local web server:  
   `$ npm start`

3. The local web server will be accessible via [http://localhost:1234](http://localhost:1234).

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

## Building preview images

Build images with `npm run generate-example-images`.

## Pull request previews

Maintainers can add the `preview` label to a PR targeting `master` to build and publish the editor to Cloudflare Pages. GitHub Actions posts a link in the PR and updates the same preview on subsequent pushes. Removing the label or closing the PR stops updates. The last deployment stays available until it is deleted from Cloudflare. Preview URLs are public by default.

For one-time setup, create the `preview` label in GitHub and use a Cloudflare Pages Direct Upload project dedicated to editor previews. Choose a production branch name outside the `pr-<number>` pattern so those uploads are preview deployments.

In the GitHub repository, create an `editor-preview` Actions environment. Under **Deployment branches and tags**, select **Selected branches and tags** and allow only the `master` branch. Configure these settings in the environment.

- `CF_ACCOUNT_ID` is an environment variable containing the Cloudflare account's hexadecimal ID.
- `CF_PAGES_PROJECT` is an environment variable containing the Pages project name. For `vega-editor-preview.pages.dev`, use `vega-editor-preview`.
- `CF_API_TOKEN` is an environment secret. Give it **Account → Cloudflare Pages → Edit** permission for the Cloudflare account that owns the project.

After both workflows land on `master`, add the label to an open PR to test the setup.

## Contributing guidelines

We welcome contributions and promptly review pull requests. For instructions about how to contribute, please follow the [Vega-Lite contributing guidelines](https://github.com/vega/vega-lite/blob/master/CONTRIBUTING.md).

## Creating a release on gh-pages

Run the publish action at https://github.com/vega/editor/actions/workflows/publish.yml.
