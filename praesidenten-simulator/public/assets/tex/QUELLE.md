# Oberflächenfotos

| Dateien | Vorlage | Herkunft | Lizenz |
| --- | --- | --- | --- |
| `asphalt_*` | clean_asphalt (1k) | Poly Haven, polyhaven.com | CC0 |
| `paving_*` | large_grey_tiles (2k) | Poly Haven, polyhaven.com | CC0 |
| `plaster_*` | white_stucco (1k) | Poly Haven, polyhaven.com | CC0 |
| `stone_*` | marble_01 (2k) | Poly Haven, polyhaven.com | CC0 |
| `roof_*` | grey_roof_tiles_02 (1k) | Poly Haven, polyhaven.com | CC0 |
| `fbrick_*` | red_brick | Poly Haven, polyhaven.com | CC0 |
| `fklinker_*` | red_brick_03 | Poly Haven, polyhaven.com | CC0 |
| `fsand_*` | large_sandstone_blocks_01 | Poly Haven, polyhaven.com | CC0 |
| `fbeton_*` | concrete_wall_008 | Poly Haven, polyhaven.com | CC0 |
| `boden_eiche_*` | laminate_floor_02 (1k) | Poly Haven, polyhaven.com | CC0 |
| `boden_dielen_*` | wood_floor (1k) | Poly Haven, polyhaven.com | CC0 |
| `boden_parkett_*` | herringbone_parquet (1k) | Poly Haven, polyhaven.com | CC0 |
| `boden_bohlen_*` | dark_wooden_planks (1k) | Poly Haven, polyhaven.com | CC0 |
| `fliese_schach_*` | floor_tiles_06 (1k) | Poly Haven, polyhaven.com | CC0 |
| `stoff_leinen_*` | rough_linen (1k) | Poly Haven, polyhaven.com | CC0 |
| `stoff_samt_*` | velour_velvet (1k) | Poly Haven, polyhaven.com | CC0 |
| `stoff_strick_*` | knitted_fleece (1k) | Poly Haven, polyhaven.com | CC0 |
| `grass_*` | sparse_grass (1k) | Poly Haven, polyhaven.com | CC0 |

Umgewandelt mit `tools/tex/make_tex.py`: Farbe auf die Helligkeit der
gemalten Texturen angeglichen (damit die Hausfarben gleich bleiben),
`_c` = Farbe, `_n` = Normalen, `_r` = Rauheit (grüner Kanal), je in 512 und 1024.
Böden (`boden_*`, `fliese_*`, seit 2.7) behalten die Fotofarbe; Stoffe (`stoff_*`) sind grau
(nur das Gewebe), die Farbe von Bettwäsche und Polster gibt das Spiel. Der Rasen (`grass_*`)
nimmt Halme und Licht aus dem Foto und bekommt Stadtrasen-Grün (gut die Hälfte der Fotofarbe bleibt).

Fassaden (`f*`) umgewandelt mit `tools/tex/make_facades.py`.
