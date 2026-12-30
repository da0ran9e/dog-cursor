# Changelog

Versions follow [Semantic Versioning](https://semver.org): the last number changes for fixes, the middle one for new features. Each version has a `vX.Y.Z` tag and a page under [Releases](https://github.com/da0ran9e/dog-cursor/releases).

## 1.1.0 - 2026-12-30

New pets and a break reminder.

- Goose: waddles, runs with its wings out, honks on a right click, grazes when you scroll and sleeps with its head on its back.
- Red parrot and blue parrot: walk when the pointer is slow and fly when it is fast, say hello on a right click and dance when you scroll.
- Break reminder: every 30 or 60 minutes your pet tells you to stretch. Five minutes away from the computer count as a break. Off by default.
- The dogs look and move as before.

## 1.0.0 - 2026-12-26

First version prepared for the Microsoft Store. 0.3.0 was skipped because the Store does not accept version numbers that start with 0. The macOS download is still 0.2.0.

- Windows: the panel from 0.2.0 is now in the Windows app, above the taskbar.
- Windows: clicks and scrolling are read with raw input, for the mouse only. The app no longer uses a keyboard and mouse hook.
- Windows: uninstalling now also removes the settings, the "Open at login" entry and the leftover copy of the installer (122 MB) that 0.1.0 kept.
- Microsoft Store version: "Open at login" is switched on in Windows Settings and is off by default.
- macOS: a paw icon in the menu bar, placed at the right end so the notch does not hide it.
- "Give the dog a bone" in the panel opens a page where you can support the project. The app stays free and nothing is locked.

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
