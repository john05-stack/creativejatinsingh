# Jatin Singh · Video Editor Portfolio

A dark, cinematic, one-page portfolio. A 3D Yamaha R7 with a rider built from my face rides along a video-editing timeline as you scroll.

**Live:** https://creativejatinsingh.vercel.app/

---

## What's on the page

| Section | What it shows |
|---|---|
| **Loader** | An "ignition" HUD: a tachometer needle, a timecode, and V1/A1/FX tracks filling while the 3D loads |
| **Hero** | Name, a one-line intro and *View My Work*; the bike rides in |
| **About** | Bio, *4+ years editing*, *35+ clients* |
| **Toolkit** | 4 service cards, plus the software I use (Premiere Pro, After Effects, Photoshop, Higgsfield, Claude, ChatGPT) |
| **Selected Work** | AI Ads, Event (ISB Stepathon), Showreels, Reels, Posters and Logos. Videos play in a pop-up player |
| **Experience** | The work timeline, July 2022 to now |
| **Contact** | Email (copies on desktop, opens the mail app on phones), Behance, YouTube, WhatsApp |

Extras:
- A HUD shows the REC timecode, speed and gear.
- Hold the speedometer button to throttle: exhaust flame, sparks, tyre smoke, speed lines, camera shake.
- Night sky: a soft blue aurora, stars, and one or two shooting stars every few seconds. Three mountain ridges and the road fade into the same blue haze on the horizon.
- The sky moves with the ride: stars and mountains drift past, and the aurora rushes on throttle. The direction follows the camera: sideways when it is beside the bike, away into the distance when it faces the bike (as on phones).
- Headings, text and boxes animate once, the first time they come on screen. Refresh the page to see them again.
- Buttons have a blue line running round the edge. On hover, glass buttons fill blue with a white edge, and blue buttons turn white with blue text.
- The bike leans and surges with your scroll.
- Boxes are Apple-style glass. The Toolkit cards are solid and look like clips on an editing timeline.
- Cinematic 3D look: real dawn HDRI lighting, soft shadows, wet asphalt, carbon weave, leather grain, baked ambient occlusion, headlight beam, dust, smoke, sparks and a colour grade.
- On desktop the bike also reflects in the wet road, and holding the throttle adds motion blur. Phones skip these two to stay smooth.
- If a device runs slow, the page switches off the reflection first, then the blur, then lowers the 3D resolution.
- The page works on phones and respects *Reduce motion*.

---

## Files

```
index.html            the site (HTML + CSS + JS)
models/
  bike.glb            Yamaha R7 (Icon Blue), compressed with meshopt
  rider.glb           3D rider
lib/
  three.min.js        Three.js r128 (3D)
  GLTFLoader.js       loads the .glb models
  meshopt_decoder.js  decodes the compressed models
  fx.js               the cinematic look: lighting, sky, mountains, road, reflection, blur, particles
  gsap.min.js         GSAP (animations)
  ScrollTrigger.min.js
  SplitText.min.js    text reveals
fonts/                Big Shoulders Display, Space Grotesk, JetBrains Mono
img/icons/            software logos (svg)
img/fx/               lighting and textures used by fx.js
  sky.webp            dawn HDRI (lighting and reflections)
  sky-soft.webp       blurred version for the horizon glow
  road.webp           asphalt surface
  noise.webp          patches, smudges, leather grain
  ao.webp             baked ambient occlusion for bike.glb + rider.glb
  ground.webp         baked contact shadow under the bike
```

There's no build step: it's a plain static site.

---

## How to update things

Text, videos and links are in `index.html`. The 3D look is in `lib/fx.js`. Use **Ctrl+F** to find the spot.

### Add or change a YouTube video
Every video card looks like this:
```html
<a class="work vid reel reveal" data-yt="VIDEO_ID" href="https://youtube.com/shorts/VIDEO_ID" ...>
  ...<small class="mono">Reel · 01</small><h3>Reel 01</h3>...
</a>
```
- Put the video ID in `data-yt` and in the `href`. The ID is the part after `youtu.be/` or `shorts/` and before `?`. Example: `https://youtube.com/shorts/dsh1T6JuaFA?feature=share` has the ID `dsh1T6JuaFA`.
- Change the title in `<h3>`.
- `reel` in the class means a vertical (9:16) card. Remove `reel` to get a wide 16:9 card.
- The thumbnail comes from YouTube automatically.
- For vertical videos, `data-thumb` picks the full-HD frame: `oardefault` (your own cover), `oar1`, `oar2` or `oar3` (frames from the video). Leave it out and the site finds one itself. For a 16:9 cover use `data-thumb="maxresdefault" data-fit="wide"`.

The videos on the site now:

| Section | Video IDs |
|---|---|
| AI Ads | `_7Zm1iV3RSA`, `DX3t32YzZR4`, `d4TrhoXXi0M`, `02AxEMKbBrw` |
| Event | `B9jqNlmQO5c` (ISB Stepathon Event) |
| Showreels | `Y5BtFMw2mds` (Mohit Modanwal), `ApzWXn9U39I` (Madhur Sharma), `odQB4rjtPzg` (Anchor) |
| Reels | `dsh1T6JuaFA`, `s-Yj4gd66KY`, `ryEVvh67tjM`, `JG68v6Dq7as` |

### Playlist buttons
AI Ads opens the "AI Videos" playlist. Showreels and Reels both open the "Editing Work" playlist. To change one, search for `Full playlist` and edit the link in that button's `href`.

### Add the WhatsApp number
Search for `wa-soon`. Replace that button with:
```html
<a class="btn btn-ghost" href="https://wa.me/91XXXXXXXXXX?text=Hi%20Jatin%2C%20I%20have%20a%20video%20project" target="_blank" rel="noopener">WhatsApp</a>
```
Put your number with the country code and no `+` or spaces. Until then, the button shows "WhatsApp coming soon".

### Change text
Search for the sentence you want to change and edit it in place. The bio is in `<section id="about">`, the services are in `<section id="skills">`, and the jobs are in `<section id="experience">`.

### Change the 3D look
Open `lib/fx.js`. The settings are at the top, in `LOOK`:

| Setting | What it does |
|---|---|
| `backdrop` | What is behind the bike: `'aurora'` (in use now), `'city'`, `'gates'` or `'none'` |
| `starSpeed`, `hillSpeed` | How fast the stars and the mountains drift past. `0` = still |
| `hills` | Mountains on the horizon. `0` = none, `1.5` = taller |
| `mist` | Blue haze on the horizon that the road and mountains fade into |
| `aurora` | How strong the aurora colours are. `0` = off, `1` = bright |
| `auroraRush` | How much faster the aurora streams past on throttle. `1` = no change |
| `fill` | Soft light from the camera side, opens up dark parts |
| `bright` | Brightness of the bike and rider only |
| `texture` | Surface detail on the bike and rider. `0` = smooth |
| `shade` | How dark the gaps and folds get |
| `sky` | Glow on the horizon. `0` = black background |
| `contrast`, `saturation` | Colour grade |
| `wet` | How wet the road is. `0` = dry |
| `reflection` | Strength of the bike's reflection (desktop) |
| `beam` | Headlight beam. `0` = off |
| `blur` | Motion blur on throttle (desktop) |
| `shadowSoft` | Bigger = softer shadows |

To compare, add `?fx=low` (phone version), `?fx=high` (everything on) or `?bg=city` (another backdrop) to the end of the address.

`ao.webp` is baked for these exact models. If you replace `bike.glb` or `rider.glb`, delete `img/fx/ao.webp` until a new one is baked, or the shading will land in the wrong places.

### Posters and logos
These images load from `creativejatinsingh.odoo.com`. If that site ever goes down, put the images in `img/` and change their `src` to `img/your-file.webp`.

---

## Deploy (GitHub + Vercel)

1. Upload the files (with `index.html` at the top of the repo, not inside a folder) to the GitHub repo `john05-stack/jatin-portfolio`.
2. Vercel is linked to that repo. **Every commit goes live automatically in about a minute.**
3. To update, open GitHub, use **Add file → Upload files**, drop in the changed files and press **Commit changes**. `index.html` and `lib/fx.js` work together, so if both changed, upload both.
4. To add a custom domain, go to the Vercel project, then **Settings → Domains**.

Vercel settings: Framework **Other**, no build command, no output directory.

---

## Test locally (optional)
Double-clicking `index.html` won't load the 3D, because browsers block local files. Run a small server in the folder instead:
```
npx serve .
```
Then open the address it shows (for example http://localhost:3000).

---

## Credits
- 3D bike: Yamaha YZF-R7 (2021) model, recoloured to Icon Blue
- 3D rider: generated from my photos with Higgsfield (Meshy)
- Dawn sky HDRI: [Poly Haven](https://polyhaven.com), CC0
- [Three.js](https://threejs.org), [GSAP](https://gsap.com)
- Software logos belong to their owners (Adobe, Higgsfield, Anthropic, OpenAI) and are shown only to list the tools I use.

---

**Jatin Singh**, Video Editor, New Delhi · creativejatinsingh@gmail.com · [Behance](https://www.behance.net/_jatinsingh)
