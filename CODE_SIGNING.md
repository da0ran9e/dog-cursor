# Code signing policy

**Status:** releases are not signed yet. We plan to apply to the [SignPath Foundation](https://signpath.org) for free code signing of the Windows installer. This page describes how signed releases will be made.

- **What is signed:** only the Windows installer and app built from this repository. Third-party libraries keep their own signatures.
- **How it is built:** on GitHub-hosted machines by `.github/workflows/release.yml`, from the `main` branch. Nobody signs or uploads files built on their own computer.
- **Approval:** every release is approved by hand.

| Role | Member |
| --- | --- |
| Author, reviewer, approver | [da0ran9e](https://github.com/da0ran9e) |

## Privacy

This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it. The only link it opens is the support page, in your browser, when you click "Give the dog a bone".

## Changes to your system

- The app installs for your account only and does not need administrator rights.
- "Open at login" is off until you turn it on.
- Uninstalling removes the app, its settings and the "Open at login" entry.
