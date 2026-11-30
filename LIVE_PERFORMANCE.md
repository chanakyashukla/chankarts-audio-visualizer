# Live Performance Mode

**From studio creation to live stage performance.**

Live Performance Mode turns ChankArts Audio Visualizer into a real-time
visual instrument: connect a microphone or audio interface, choose a
visualizer, point a projector at the wall and play. No song file, no project,
no export, no internet - just live sound becoming live visuals.

© 2026 Chanakya Shukla. All Rights Reserved. · ChankArts Digital Labs

## Recommended live setup

The cleanest signal is a **stereo line-level feed from a mixing console into
a USB audio interface** connected to the laptop. The laptop's built-in
microphone also works for small rooms and rehearsals.

> **Safety:** never connect speaker-level or amplifier outputs directly to a
> line or microphone input. Speaker outputs require suitable attenuation
> hardware. Use line-level (mixer main/booth out) or a DI box.

## Quick start

1. Home → **● LIVE PERFORMANCE** (or the top navigation).
2. The **Setup Wizard** opens on first use:
   Step 1 select input → Step 2 test signal (watch the meter) →
   Step 3 choose the projector display → Step 4 choose a visualizer →
   Step 5 go live. Experienced users can skip it and reopen it any time.
3. Press **Start** - the meter reacts to your music within milliseconds.
4. **Open projector output** sends a clean, fullscreen visual window to the
   chosen display while the laptop keeps the control panel.

## The control panel

**Input** - device selector (built-in mic, USB mic, audio interface), mono /
stereo, refresh (for hot-plugged USB devices), level meter with peak marker,
signal / clipping / BPM / noise-floor status, sensitivity, gain, noise gate
and threshold with one-click **calibrate to room noise**. If a device
disconnects you get a clear warning - the app never switches silently.

**Visualizer** - the full 66-preset library with preview, previous/next and
random for live set changes, plus live response controls (bass/mid/treble
response, beat sensitivity, smoothing, attack/release, motion) and a
**Reset live response** action.

**Display** - detected monitors with resolutions, choose the projector,
open/close the output window.

**Performance** - Start / Stop / **Blackout** / **Freeze**, performance
presets (Performance / Balanced / High Quality) and **reduced-flash visual
safety** mode for public events.

**Live Scenes** - save the current look (visualizer + response profile) as a
named scene and switch between scenes instantly mid-show.

## Display modes - choose how the audience sees the visuals

**Fullscreen on This Screen** (no projector needed) turns the display the
app is on into the performance screen: visuals only, with a slim floating
control overlay that appears when you move the pointer and fades away
after a moment. Works perfectly with a single display.

**External display / projector** keeps the laptop as the control surface and
sends a clean fullscreen output window to the chosen external display. When
no external display is connected this option explains itself and suggests
This Screen mode instead. Displays are listed as "This Screen" and
"External display - name - resolution".

Both modes share the same live engine: switching between them never stops
audio capture or changes your scene.

## Keyboard shortcuts (Live Studio)

| Key | Action |
|-----|--------|
| `B` | Blackout toggle (instant black output) |
| `Space` | Freeze / resume visuals |
| `N` / `P` | Next / previous visualizer |
| `Esc` | Exit fullscreen |
| `H` | Hide/show inspector |

Shortcuts never fire while you are typing in a text field.

## Projector behaviour

- The output (and This Screen fullscreen) is **visuals only** - no menus,
  no editor, no settings.
- Blackout sends a clean black frame instantly while audio analysis keeps
  running. Freeze holds the current frame.
- The output scales to the projector's resolution and aspect ratio without
  stretching (16:9, 16:10, 4:3 and custom modes).
- The mouse cursor hides after a moment of inactivity on the output.
- If the projector disconnects, the control panel keeps working - reopen the
  output when it returns.

## Privacy

Live audio is analysed **on your machine only**. It is never recorded, never
saved, never uploaded. Microphone permission is requested only when you
start live mode, and the app explains why before the system prompt appears.

## Troubleshooting

- **No signal** - check the selected input device, raise Sensitivity/Input
  gain, and verify the meter moves. Reconnect USB interfaces and press
  *Refresh devices*.
- **Clipping** - lower Input gain; the red indicator shows when the input is
  too hot for clean analysis.
- **Visuals react to room noise** - raise the Noise gate or press *Calibrate
  noise floor* with the room quiet.
- **Projector shows the control panel** - pick the projector display in the
  Display panel and press *Open projector output*.

## Live output and licensing

Live output respects the same visualizer licensing as the rest of the app:
premium visualizers are previewable, and live output of premium presets
follows the licensing policy in LICENSING.md. Live output branding is
handled independently from MP4 export branding - nothing is forced onto
the projector except what you enable yourself.
