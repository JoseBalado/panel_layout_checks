# Automatic layout findings: `reference-charging`

Each language contains the latest successful analyzed capture. Results are detector output, not human review.

<!-- language:hu:start -->
## `hu`

**11 automatic findings**

- `text-clipping`: text `Connector CCS or something`
- `text-overflow`: text `Töltés folyamatban` (text ink 304 x 77 px extends 2 px beyond its 304 x 80 px box and reaches image `show_button_more.png`)
- `text-overflow`: text `Kövesse a töltést mobilon` (text ink 147 x 83 px extends 23 px beyond its 225 x 63 px box and reaches no other text or image)
- `text-overflow`: text `Connector CCS or something` (text ink 436 x 142 px extends 35 px beyond its 512 x 88 px box and reaches text `7.2` and image `icon_limit_001_car.gif`)
- `text-icon-intersection`: text `Töltés folyamatban` and image `show_button_more.png` (visible image contact: 2773 painted pixels, max alpha 255/255)
- `text-icon-intersection`: text `Demo mód - Szimuláció` and image `400v_middle.png` (visible image contact: 76 painted pixels, max alpha 255/255)
- `text-icon-intersection`: text `Connector CCS or something` and image `icon_limit_001_car.gif` (visible image contact: 84 painted pixels, max alpha 255/255)
- `text-icon-intersection`: text `Connector CCS or something` and image `icon_language.png` (visible image contact: 712 painted pixels, max alpha 255/255)
- `text-covered`: text `Connector CCS or something` behind decorative image `img` (`toolbar_top_middle.png`) (1222 glyph pixels hidden)
- `text-covered`: text `Connector CCS or something` behind decorative image `img` (`toolbar_top_right.png`) (2595 glyph pixels hidden)
- `text-invisible`: text `Connector CCS or something` (258 of 11312 glyph pixels show the text color and do not change when the text is removed, text color `rgb(255, 255, 255)`)

Ignored by rule: 2 `allowed-image-pair`.

[JSON report](../output/reports/reference-charging-hu.json) | [Annotated screenshot](../output/screenshots/reference-charging-hu-annotated.png)
<!-- language:hu:end -->
