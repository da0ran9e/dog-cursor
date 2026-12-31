# Dog Cursor

![Dog Cursor](preview.webp)

A little dog, goose or parrot that follows your mouse pointer around the screen. **[Try it in your browser](https://da0ran9e.github.io/dog-cursor/demo.html)** · [Tiếng Việt](README.vi.md)

> Dog Cursor is experimental. It has been tried on one Windows 11 machine with a single display and on Apple silicon Macs. It has not been run on Linux yet.

## Download

**Windows 10 or 11 (64-bit):** [get it from Microsoft Store](https://apps.microsoft.com/detail/9MZBF8SLL59M?cid=github). It is free, shows no warning screen and updates itself.

You can also use the installer: get the newest `.exe` from the [releases page](https://github.com/da0ran9e/dog-cursor/releases) and double-click it. It installs for your account only.

This installer is not code-signed yet (see the [code signing policy](CODE_SIGNING.md)), so Windows may show a blue "Windows protected your PC" screen. Choose **More info**, then **Run anyway**. The release page lists the file's SHA-256 so you can check your download.

To change settings or quit, click **^** at the right end of the taskbar, then the dog icon. To remove the app, use Windows Settings > Apps.

**macOS (Apple silicon, M1 or newer):** get `DogCursor-mac-apple-silicon.zip` from [version 0.2.0](https://github.com/da0ran9e/dog-cursor/releases/tag/v0.2.0), unzip it, open the `.dmg` inside and drag Dog Cursor to Applications. The app is not notarized by Apple, so macOS blocks it the first time. Go to System Settings > Privacy & Security and choose **Open Anyway**.

Click the paw in the menu bar (the dog in version 0.2.0) to change settings or quit. If you cannot see it, open Dog Cursor again and its panel appears. To remove the app, choose **Remove…** in the panel.

**Intel Macs and Linux:** no download yet. You can run it from source.

## What it does

Move the mouse and the dog walks, trots or gallops after it. Wiggle the mouse and it shakes its fur. Shake hard and it falls over, dizzy. Leave it alone and it sits, then falls asleep. With "React to clicks and scrolling" on, it nudges on a left click, barks on a right click, jumps on a middle click and digs when you scroll.

**Goose:** waddles, runs with its wings out, honks on a right click and grazes when you scroll. **Parrots (red or blue):** walk when you move slowly and fly when you move fast, say hello on a right click and dance when you scroll. Both ruffle their feathers when you wiggle the mouse.

**Cats (coming soon, on the demo page now):** a black cat, a ginger tabby, a calico, a Siamese, a British Shorthair, a Scottish Fold and a Persian. They are in `black-cat.js` and `cats.js` and are not part of the app yet.

**Break reminder:** choose 30 or 60 minutes and your pet tells you when it is time to stretch. Five minutes away from the computer count as a break and start the clock again. It is off by default.

Clicks pass straight through the pet, so it never gets in the way. Click the paw in the menu bar (macOS) or the dog in the tray (Windows) to turn it on or off, pick another pet, change its size, sound, ball, break reminder and language, or quit. If you cannot see the icon, open the app again and the panel appears.

## Privacy

- The app sends nothing over the network and collects no personal information.
- Pointer positions are used only to draw the dog and are not stored.
- Click and scroll reactions on Windows use raw input, registered for the mouse only. On macOS the app reads the system's mouse click and scroll counters. Neither can see the keyboard, and neither needs a hook or a permission. On Linux they use `uiohook-napi`, which hooks both mouse and keyboard at system level; the app subscribes to mouse events only. Turning the reactions off stops all of this.
- The break reminder, off by default, asks the system how many seconds have passed since the last mouse or keyboard input. It learns only that number.
- "Give the dog a bone" opens a web page in your browser. Nothing in the app depends on it.
- Full text: [privacy page](https://da0ran9e.github.io/dog-cursor/privacy.html).

## Run from source

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm start
```

`npm test` runs the tests and `npm run dist` packages the app for the system you are on. `.github/workflows/build.yml` packages all three systems on GitHub Actions.

Builds are not code-signed, so macOS Gatekeeper will warn on first launch as well.

## Use it on a web page

You only need `app/dog-cursor.js`. See `demo.html` for a playground.

```html
<script src="dog-cursor.js"></script>
<script>const dog = DogCursor.start({ coat: 'golden' });</script>
```

Coats: `golden`, `black`, `spotted`, `goose`, `parrot`, `blueparrot`. `dog.setCoat(name)` switches while it runs. Call `dog.stop()` to remove it.

## Files

| File | Purpose |
| --- | --- |
| `app/dog-cursor.js` | The pets: skeletons, shaders, moves, sound, pointer following |
| `app/breaks.js` | When to remind about a break |
| `app/clicks-win.js` | Raw mouse input on Windows |
| `app/clicks-mac.js` | Click and scroll counters on macOS |
| `app/main.js` | Transparent window, pointer position, panel and menu |
| `app/panel.html`, `app/panel.js` | The panel under the menu bar or tray icon |
| `app/overlay.*`, `app/preload.js` | Connect the window to the dog |
| `app/settings.js` | Saved settings |

## Versions

See [CHANGELOG.md](CHANGELOG.md).

## Inspiration

The idea comes from [Cat cursor](https://cat-cursor-xi.vercel.app/) by [@bitan_builds](https://x.com/bitan_builds). The code, artwork and sounds here were written from scratch. The black cat on the demo page follows the look of the cat there. This project is not affiliated with Cat cursor.
