# Contributing to Vega Editor

Follow the [Vega-Lite contributing guidelines](https://github.com/vega/vega-lite/blob/master/CONTRIBUTING.md) for general contribution guidance.

## Pull request previews

Maintainers can add the `preview` label to a PR targeting `master` to build and publish the editor to Cloudflare Pages. GitHub Actions posts a link in the PR and updates the same preview on subsequent pushes. Removing the label or closing the PR stops updates. The last deployment stays available until it is deleted from Cloudflare. Preview URLs are public by default.

### One-time setup for maintainers

Create the `preview` label in GitHub and use a Cloudflare Pages Direct Upload project dedicated to editor previews. Choose a production branch name outside the `pr-<number>` pattern so those uploads are preview deployments.

In the GitHub repository, create an `editor-preview` Actions environment. Under **Deployment branches and tags**, select **Selected branches and tags** and allow only the `master` branch. Configure these settings in the environment.

- `CF_ACCOUNT_ID` is an environment variable containing the Cloudflare account's hexadecimal ID.
- `CF_PAGES_PROJECT` is an environment variable containing the Pages project name. For `vega-editor-preview.pages.dev`, use `vega-editor-preview`.
- `CF_API_TOKEN` is an environment secret. Give it **Account → Cloudflare Pages → Edit** permission for the Cloudflare account that owns the project.

To verify the setup, add `preview` to an open PR targeting `master`. Check that GitHub Actions posts a preview link, then open the examples gallery and render a chart.
