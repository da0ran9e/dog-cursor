# Changelog

Versions follow [Semantic Versioning](https://semver.org): the last number changes for fixes, the middle one for new features. Each version has a `vX.Y.Z` tag and a page under [Releases](https://github.com/da0ran9e/dog-cursor/releases).

## 0.2.0 - 2026-12-25

First macOS version, for Apple silicon. The Windows installer is still 0.1.0.

- A panel drops down from the menu bar icon (macOS) or tray icon (Windows): turn the dog on or off, pick a dog, change size, sound, ball and language, or quit. It also appears on first start and whenever you open the app again, for when the icon is hidden behind the notch.
- macOS: the dog reacts to clicks and scrolling right away, without the Accessibility permission. It no longer uses a keyboard and mouse hook there.
- macOS: "Remove" in the panel quits the app and moves it to the Trash.
- Uses less power while the dog sleeps, and draws at most 60 times a second on faster displays.

## 0.1.0 - 2026-12-25

First public version.

- A dog that follows the mouse pointer across the screen. It walks, trots, gallops, shakes its fur, gets dizzy, sits and sleeps.
- Reacts to clicks and scrolling: nudge, bark, jump, dig.
- Three coats, three sizes, sound, a ball, English and Vietnamese menus.
- Windows installer (64-bit).
- `app/dog-cursor.js` also works on its own on any web page.
