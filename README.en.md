<div align="center">

[<picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/readme/banner-dark.webp"><img src="docs/img/readme/banner-light.webp" width="100%" alt="PGR Atlas: the story of Punishing: Gray Raven on a 3D map"></picture>][site-en]

# The ultimate PGR map

**PGR Atlas (战双世界地图) is a 3D map system that runs in your browser. It renders the story world of Punishing: Gray Raven (PGR, 战双帕弥什) in real time with three.js and WebGL2.**

337 3D landmarks spread from real-world terrain and low orbit to the Moon and other worlds. Zoom straight into 207 of them.<br>Inside, the game's own shaders run live while you walk, run and fly. All you need is a browser.

`interactive map` `3D web map` `WebGL2` `three.js` `real-time rendering` `original game shaders` `real terrain elevation`<br>
`LOD streaming` `meshopt compression` `Web Workers` `BVH collision` `bloom and color grading`<br>
`auto-directed story routes` `story timeline` `relationship chart` `community voting` `live chat` `5 languages`

[![Open the map][badge-open]][site-en] [![Help build it][badge-join]](#join-in)

[简体中文](README.md) · **English** · [日本語（パニグレ マップ）][site-ja] · [한국어][site-ko] · [繁體中文][site-tw]

[![Last commit][badge-commit]][commits] [![Check][badge-check]][check] [![Code: MIT][badge-license]](LICENSE)

</div>

<img src="docs/img/readme/tour.webp" width="100%" alt="Zooming from the whole world into Kowloong and landing in the stage">

<div align="center">

| 337 | 121 | 207 | 46 | 139 | 5 |
| :---: | :---: | :---: | :---: | :---: | :---: |
| 3D landmark models | built by players | you can walk into | chapters of routes | characters | languages |

Nothing to install and no account needed. Works in desktop and phone browsers.

</div>

## Places from the story, standing on the map

This is an interactive Punishing: Gray Raven world map. Click a landmark to read about it and why it was placed there. 216 of the models are cut from the game's stages, and 121 were built by players.

<table>
<tr>
<td width="25%"><img src="docs/img/readme/mark-winter-fort.webp" alt="Fort Winter"><br><b>Fort Winter</b></td>
<td width="25%"><img src="docs/img/readme/mark-ziolkovsky.webp" alt="Tsiolkovsky Aerospace City"><br><b>Tsiolkovsky Aerospace City</b></td>
<td width="25%"><img src="docs/img/readme/mark-lopratos.webp" alt="Las Prados"><br><b>Las Prados</b></td>
<td width="25%"><img src="docs/img/readme/mark-atlantis.webp" alt="Atlantis"><br><b>Atlantis</b></td>
</tr>
<tr>
<td width="25%"><img src="docs/img/readme/mark-rainbow-base.webp" alt="Rainbow Bridge Base"><br><b>Rainbow Bridge Base</b></td>
<td width="25%"><img src="docs/img/readme/mark-citong-port.webp" alt="Citong Port"><br><b>Citong Port</b></td>
<td width="25%"><img src="docs/img/readme/mark-hydrangea-island.webp" alt="Hydrangea Island"><br><b>Hydrangea Island</b></td>
<td width="25%"><img src="docs/img/readme/mark-atlantic-eye.webp" alt="Atlantic Eye"><br><b>Atlantic Eye</b></td>
</tr>
</table>

## Walk into the game's scenes

Keep zooming in on a landmark and the camera drops into its stage from the game. Walk, run, jump, or double-tap Space to fly. Get close to where something happened and it tells you what. Press P to take a photo.

<img src="docs/img/readme/walk.webp" width="100%" alt="Walking through a stage, then flying up">

**[Walk around Kowloong →][go-walk]**

## Follow the characters through a chapter

Every chapter from the prologue to 45 plays on its own. Portraits move along their routes, the camera follows, and a line or two of story runs below. Click anywhere to stop.

<img src="docs/img/readme/follow.webp" width="100%" alt="Portraits moving along their routes with the camera following">

**[Start from the prologue →][go-follow]**

## Play together

<table>
<tr>
<td width="50%"><img src="docs/img/readme/vote.webp" alt="Several player marks for one place, each with its vote count"></td>
<td width="50%"><img src="docs/img/readme/chat.webp" alt="The chat box at the bottom right of the map"></td>
</tr>
<tr>
<td valign="top">

**Vote on where a place is**

The story never says exactly where some places are. Mark where you think one belongs, or vote for someone else's mark. The map shows the spot with the most votes. The votes in this picture are from a test run.

</td>
<td valign="top">

**Chat while you look around**

Open it at the bottom right and start talking. No account, and any name you like. The messages in this picture are a demo.

</td>
</tr>
</table>

## Your model, your name on it

<table>
<tr>
<td width="56%"><img src="docs/img/readme/model.webp" alt="Rainbow Bridge Base, built by a player, with the author's name on its card"></td>
<td>

Players have built **121** places that have no stage in the game. Build one yourself, or improve one that's already there.

1. Click a landmark on the map
2. Choose "Upload a model" on its card and pick a `.glb`
3. Once it's accepted, your name goes on the card

No GitHub account needed, and you can stay anonymous. If you don't model, the card has instructions you can paste to an AI.

**[Learn to make one (in Chinese) →](docs/做一座地标.md)**

</td>
</tr>
</table>

## More to explore

The PGR world map also comes with a story timeline and a character relationship chart.

<table>
<tr>
<td width="33%"><img src="docs/img/readme/time.webp" alt="Timeline"><br><b>PGR story timeline</b><br>Click an event and the map flies there</td>
<td width="33%"><img src="docs/img/readme/kin.webp" alt="Relationship chart"><br><b>Character relationship chart</b><br>Family, mentors, teammates and rivals in one chart</td>
<td width="33%"><img src="docs/img/readme/people.webp" alt="Character list"><br><b>Characters</b><br>Origins, companions, places visited, things said</td>
</tr>
<tr>
<td><img src="docs/img/readme/moon.webp" alt="Map of the Moon"><br><b>Beyond the ground</b><br>Low orbit, the Moon, other worlds and places unknown</td>
<td><img src="docs/img/readme/stat.webp" alt="Statistics"><br><b>Statistics</b><br>Who talks most, which chapter is longest</td>
<td><img src="docs/img/readme/words.webp" alt="Quotes"><br><b>Quotes and small games</b><br>Quotes, Degrees Apart, Element Table, Today</td>
</tr>
</table>

## Three looks

<table>
<tr>
<td width="33%"><img src="docs/img/readme/look-paper.webp" alt="Paper"></td>
<td width="33%"><img src="docs/img/readme/look-night.webp" alt="Night"></td>
<td width="33%"><img src="docs/img/readme/look-sand.webp" alt="Sand Table"></td>
</tr>
<tr>
<td align="center"><b>Paper</b></td>
<td align="center"><b>Night</b></td>
<td align="center"><b>Sand Table</b></td>
</tr>
</table>

Phones get their own layouts, upright and sideways:

<div align="center">
<img src="docs/img/readme/phone-map.webp" width="24%" alt="The map on a phone">
<img src="docs/img/readme/phone-card.webp" width="24%" alt="A place card on a phone">
<img src="docs/img/readme/phone-follow.webp" width="24%" alt="Following characters on a phone">
<img src="docs/img/readme/phone-walk.webp" width="24%" alt="Walking in a stage on a phone">
</div>

## Join in

Found a mistake, a wrong translation or a place in the wrong spot? [Tell us][issues-new] in any language. The [contributing guide](CONTRIBUTING.md) and the other docs are in Chinese.

## Run it on your computer

You need [Node.js](https://nodejs.org/) 22 or later.

```
npm ci --ignore-scripts
node node_modules/esbuild/install.js
npm run dev
```

Then open <http://127.0.0.1:4173/en/>.

## License and rights

The code written for this project is under the [MIT License](LICENSE). That does not cover names, characters, story, models, images, quotes or anything else taken from Punishing: Gray Raven, which belong to their owners. This is a fan project with no affiliation with Kuro Games. Full sources and credits are in the [Chinese README](README.md#来源和权利).

<!-- 网址要和 README.md 末尾那一段一起改 -->

[site-en]: https://atlas.050818.xyz/en/
[site-ja]: https://atlas.050818.xyz/ja/
[site-ko]: https://atlas.050818.xyz/ko/
[site-tw]: https://atlas.050818.xyz/tw/
[go-walk]: https://atlas.050818.xyz/en/map/#in-kowloon
[go-follow]: https://atlas.050818.xyz/en/map/#follow-shengge-1
[issues-new]: https://github.com/Gray-Raven-Fan-Club/pgr-atlas/issues/new/choose
[commits]: https://github.com/Gray-Raven-Fan-Club/pgr-atlas/commits/main
[check]: https://github.com/Gray-Raven-Fan-Club/pgr-atlas/actions/workflows/check.yml
[badge-open]: https://img.shields.io/badge/Open%20the%20map-0b8f8a?style=for-the-badge
[badge-join]: https://img.shields.io/badge/Help%20build%20it-41494e?style=for-the-badge
[badge-commit]: https://img.shields.io/github/last-commit/Gray-Raven-Fan-Club/pgr-atlas?style=flat-square&label=last%20commit&labelColor=0a0b0d&color=0b8f8a
[badge-check]: https://img.shields.io/github/actions/workflow/status/Gray-Raven-Fan-Club/pgr-atlas/check.yml?branch=main&style=flat-square&label=check&labelColor=0a0b0d&color=0b8f8a
[badge-license]: https://img.shields.io/badge/code-MIT-0b8f8a?style=flat-square&labelColor=0a0b0d
