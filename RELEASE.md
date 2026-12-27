<!--
  ~ Copyright (c) 2024-2025 Datalayer, Inc.
  ~
  ~ BSD 3-Clause License
-->

# Making a new release of jupyter_ai_agents

A tag publishes the release: the Python package to PyPI and the JavaScript package to npm, both from the [Release workflow](.github/workflows/release.yaml).

1. Bump `version` in `package.json`. The Python version is read from it at build time (`hatch-nodejs-version`), so there is nothing else to bump.
2. Add the release to `CHANGELOG.md`.
3. Merge to `main`, then tag the merged commit and push the tag:

   ```bash
   git tag vX.Y.Z
   git push origin vX.Y.Z
   ```

The workflow runs the tests, checks the tag names the version in `package.json`, builds the library and the labextension with `jlpm` (JupyterLab's yarn, never npm), packs the npm package, builds the sdist and the wheel, and checks the wheel carries the labextension and reports the tag's version. Only then does it publish.

A failed release is not re-tagged: the fix ships as the next patch.

## Publishing setup

No token is stored. PyPI and npm trust the workflow through OIDC (trusted publishing):

- PyPI, project `jupyter-ai-agents`: a trusted publisher for the repository `datalayer/jupyter-ai-agents`, the workflow `release.yaml` and the environment `pypi`.
- npm, package `@datalayer/jupyter-ai-agents`: a trusted publisher for the same repository and the workflow `release.yaml`, environment `npm`.

## Building by hand

```bash
pip install build "jupyterlab>=4.6.1,<5"
jlpm install
jlpm build:prod
python -m build --sdist --wheel
```
