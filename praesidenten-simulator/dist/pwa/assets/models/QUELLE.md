# Stadtmodelle

| Datei | Vorlage | Herkunft | Lizenz |
| --- | --- | --- | --- |
| `laterne.glb` | street_lamp_01 (1k) | Poly Haven, polyhaven.com | CC0 |
| `bank.glb` | modular_street_seating (1k) | Poly Haven, polyhaven.com | CC0 |
| `baeume.glb` | ez-tree (Eiche, Esche, Espe, Kiefer) | Daniel Greenheck, github.com/dgreenheck/ez-tree | MIT, siehe `EZ-TREE-LICENSE.md` |

Erzeugt mit `tools/models/make_models.mjs` aus den Vorlagen in `grafik-probe/`:
weniger Dreiecke (meshoptimizer), Texturen verkleinert, Bäume in zwei Stufen
(voll für „Hoch“, leichter `_lo` für „Mittel“).

## Echte Gegenstände (Version 2.4)

| Datei | Inhalt | Herkunft | Lizenz |
| --- | --- | --- | --- |
| `props-strasse.glb` | 29 Gegenstände für draußen: fire_hydrant, utility_box_01, utility_box_02, power_box_01, concrete_road_barrier, security_camera_01, exterior_aircon_unit, metal_trash_can, trashbag, cardboard_box_01, wooden_crate_01, Barrel_01, planter_box_01, planter_box_02, outdoor_table_chair_set_01, wooden_picnic_table, plastic_monobloc_chair_01, garden_gnome, horse_statue_01, boulder_01, fern_02, covered_car, old_tyre, lifebuoy, flower_gazania, flower_ursinia, flower_heliophila, dandelion_01 | Poly Haven, polyhaven.com | CC0 |
| `props-innen.glb` | 51 Möbel und Deko: Sofa_01, sofa_02, ArmChair_01, modern_arm_chair_01, CoffeeTable_01, modern_coffee_table_01, dining_table, dining_chair_02, WoodenTable_01, Shelf_01, wooden_bookshelf_worn, side_table_01, metal_office_desk, SchoolDesk_01, SchoolChair_01, drawer_cabinet, modern_wooden_cabinet, bar_chair_round_01, Ottoman_01, Television_01, television_02, CashRegister_01, ceiling_fan, classic_laptop, modern_ceiling_lamp_01, desk_lamp_arm_01, hanging_industrial_lamp, wall_clock, hanging_picture_frame_01, hanging_picture_frame_02, ceramic_vase_01, throw_pillows_01, marble_bust_01, book_encyclopedia_set_01, binder_notebook, standing_chalkboard_01, calathea_orbifolia_01, anthurium_botany_01, pachira_aquatica_01, planter_pot_clay, food_apple_01, lemon, food_pears_asian_01, food_lime_01, bananas, wine_bottles_01, tea_set_01, dartboard, chess_set, Chandelier_01, vintage_grandfather_clock_01 | Poly Haven, polyhaven.com | CC0 |
| `props-strasse.glb` (neu in 2.5) | 14 weitere Gegenstände draußen: CoffeeCart_01, modular_street_seating (große Platzbank), dead_tree_trunk, nettle_plant, periwinkle_plant, fir_sapling, plastic_crate_02, propane_tank, metal_jerrycan, hand_truck, wine_barrel_01, compost_bags, football | Poly Haven, polyhaven.com | CC0 |
| `props-innen.glb` (neu in 2.5) | 25 weitere Gegenstände drinnen: croissant, carrot_cake, strawberry_chocolate_cake, hamburger_buns, food_avocado_01, food_kiwi_01, food_pomegranate_01, yellow_onion, sweet_potato, wooden_cutting_board, pot_enamel_01, wooden_bowl_01, alarm_clock_01, gaming_console, gamepad, boombox, Camera_01, Megaphone_01, clipboard, office_notepads, stationery_supplies, vintage_stapler, ClassicNightstand_01, standing_picture_frame_01, ceramic_vase_02 | Poly Haven, polyhaven.com | CC0 |
| `props-strasse.glb` (neu in 2.6) | 14 weitere Gegenstände draußen: water_manhole_cover, portable_generator, cement_bag, flood_lights (eine Ausführung), metal_jerrycan_green, plastic_jerrycan, wooden_bucket_01, planter_box_03, wooden_crate_02, stone_fire_pit, concrete_cat_statue, grass_medium_01 und grass_medium_02 (je eine Ausführung), namaqualand_boulder_02 | Poly Haven, polyhaven.com | CC0 |
| `props-innen.glb` (neu in 2.6) | 21 weitere Gegenstände drinnen: vintage_microwave, vintage_electric_kettle, round_wooden_table_01, Lantern_01, steel_frame_shelves_01 (auf Meter umgerechnet), tool_cart, fancy_picture_frame_01, ornate_mirror_01, mantel_clock_01, vintage_video_camera, vintage_microscope, chemistry_set, postcard_set_01, plastic_thermos, Ukulele_01, sofa_03, coffee_table_round_01, side_table_tall_01, ceramic_vase_03, jug_01, wicker_basket_02 | Poly Haven, polyhaven.com | CC0 |
| `props-*-ultra.glb` | dieselben Gegenstände für die Stufe „Ultra“: doppelt so viele Dreiecke, Texturen bis 1024 px | Poly Haven, polyhaven.com | CC0 |

Erzeugt mit `tools/models/make_props.mjs` (Liste: `tools/models/props-list.js`,
Quellen mit Prüfsummen: `tools/models/props-src.txt`, Download: `tools/models/fetch_props.sh`).
Die Vorlagen kamen aus einem öffentlichen GitHub-Spiegel der Poly-Haven-Dateien
(CC0, Prüfsummen aus dessen MANIFEST.tsv). Jedes Modell wurde vereinfacht
(meshoptimizer), auf den Boden gestellt und mittig ausgerichtet; Texturen verkleinert.
