# HAHue Card

A custom Lovelace card for Home Assistant that shows a room's lights Hue-style, with scene buttons on the card and an Auto/Manual indicator for rooms with motion lighting.

## What it shows

- **Room tile** tinted with the current light colour and brightness
- **Scene buttons** that run a script or scene in one tap, with the active one highlighted
- **Auto/Manual pill** (optional) showing whether motion set the lights. Tap Manual to hand the room back to motion

## Installation

### Via HACS (recommended)

1. In Home Assistant, go to HACS → three-dot menu → **Custom repositories**.
2. Add `https://github.com/tzer0m/HAHueCard`, category **Dashboard**.
3. Find **HAHue Card** in HACS and install it.
4. Hard reload the browser (**Ctrl+Shift+R**).

### Manual

1. Copy `hahue-card.js` to `www/community/HAHueCard/` in your Home Assistant config directory.
2. Add `/local/community/HAHueCard/hahue-card.js` as a **JavaScript module** resource under Settings → Dashboards → Resources.
3. Hard reload the browser (**Ctrl+Shift+R**).

## Usage

Add the card to any dashboard using the manual card editor:

```yaml
type: custom:hahue-card
entity: light.room_group
```

Optional: `name`, `icon`, `lights` (the room's individual lights, for the brightness slider), `auto` (`method`, `dynamics`, `brightness_threshold`) and `scenes` (`name`, `icon`, `entity` or `actions`, `auto_entity` or `auto_actions`, `manual_entity` or `manual_actions`).

## License

Personal project, provided as-is.
