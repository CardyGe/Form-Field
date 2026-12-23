# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
One person, Greg, who makes generative visuals and plays them live: a VJ-and-installation artist working on an Apple Silicon Mac, with a projector, a camera, DJ audio and a MIDI controller (Akai MIDImix). Two situations: making looks at a desk (calm, close to the screen), and performing in a dark room at a party or installation (glancing at the screen between actions, hands on the controller). First real-room test: a party around 6 December 2026.

## Product Purpose
Form & Field is a local desktop instrument for making, mapping and performing generative visuals. Thirty-odd instruments and camera looks, up to four layers with effects, projection mapping onto real shapes, and a beat-synced scene launcher. The one-shell work turns four separate programs (Create, Camera, Map, Perform) into one show with one library of looks. Success: the operator never fights the interface in the dark, and the software feels like professional software.

## Positioning
The instruments themselves: shader-based looks (liquid fields, folded foil, kaleidoscope, Meridian light, Orbital Chroma) that react to sound and play through a mapped projector with flash guards and Blackout built in. Few tools combine a look maker, a mapper and a launcher in one show file.

## Operating Context
Electron 45, React 19, TypeScript, three.js with WebGL2, Vite, Apple Silicon only. A separate projector window with its own renderer. The shell is a top bar (workspaces, tempo, sound, MIDI, projector, Blackout), a library panel, a centre that changes per workspace, and a status line. Keys run through one command list; B is Blackout everywhere except while typing.

## Capabilities and Constraints
- Every existing project, show and Live settings file must keep opening.
- Blackout, crash recovery and installation mode must work at least as well as today. The Output guard is the one switch for flash limiting on an output: off (the default) leaves the picture exactly as drawn, on works at least as well as today.
- No performance action may gain a click, a dialog or a confirmation.
- Version 0.17 stays the show build until the new build has passed a show-Mac rehearsal.
- Terms used the same everywhere: show, look, layer, library, clip, scene, zone, wall.
- Scripted Electron checks (`scripts/verify-*.mjs`) find controls by accessible name and role; renaming a control means updating them.

## Brand Commitments
The product is named Form & Field. Greg's stated bar (25 Nov 2026): tight, intuitive, quick, "nice quality-of-life systems", and "not feeling like AI". References he approved: Ableton Live, Resolume, MadMapper, DaVinci Resolve, Blender. No emoji, sparkle icons, gradient buttons, glass cards, toasts that repeat what the screen shows, or vague words like "magic" and "smart". One accent colour for selection and the main action.

## Evidence on Hand
Screenshots of every workspace: `work/shell/2026-11-29T15-35-49-730Z/*.png`. The approved one-shell mockup: `.superpowers/brainstorm/91391-1795648271/content/shell.html`. Design spec: `docs/superpowers/specs/2026-11-25-one-shell-design.md`. The instruments' own output (rendered looks) is the colour in the product; there is no logo beyond the small "f" mark.

## Product Principles
- The picture is the colour; the interface stays out of its way.
- One control grammar on every screen: the same control looks and behaves the same everywhere.
- Fixed positions beat clever layouts: a performer finds a control by place, in the dark.
- Short labels, no instructional sentences once a state is understood.
- Safety controls (Blackout, flash guard, Master) are always visible and never styled like ordinary buttons.

## Accessibility & Inclusion
Readable in a dark room: text at least 4.5:1, control edges at least 3:1, 11px as the smallest text, hit areas at least 28px. Keyboard operable throughout; focus visible.
