# Происхождение материалов

Оригинальные сцены, ангарные конструкции и модели создаются программно в dist/land.js и dist/airport.js. В основе — код проекта владельца о летнем лагере. В репозитории нет чужих извлечённых игровых моделей, ливрей авиакомпаний и записей музыки. Все звуки синтезируются Web Audio API. Иллюстрации dist/afterfall.webp и dist/art/episodes.webp созданы с помощью OpenAI для этого проекта. Предварительные изображения сгруппированы в один атлас 4 × 5.

Полный перечень исходных материалов и лицензий доступен в [credits.txt](dist/credits.txt). Текстуры, растительность и панорама взяты из [Poly Haven](https://polyhaven.com/license) на условиях CC0 и подготовлены для сайта в WebP. Отдельные карты нормалей загружаются только в режиме WebGL. Включены лицензии [Three.js](dist/three-license.txt), [Manrope](dist/manrope-license.txt) и [Oswald](dist/oswald-license.txt). Шрифты подготовлены через Fontsource. Обозначение модели самолёта служит для идентификации.

## Персонажи и животные (версия 0.9.0)

| Источник | Что это | Файл в игре | Лицензия |
|---|---|---|---|
| [MakeHuman](https://github.com/makehumancommunity/makehuman) | базовая сетка, скелет и веса для двух персонажей | hero-f.bin, hero-m.bin | CC0 1.0 |
| tools/human.py | кожа, волосы, одежда, глаза, текстуры | hero-*.webp, cloth-*.webp | оригинальная работа проекта |
| tools/beasts.py | модели, скелеты и окраска животных, птиц, рыб и акул, текстура меха | beasts.bin, fur*.webp | оригинальная работа проекта |

<!-- scans -->
## Фотосканы Poly Haven (версия 0.3.0)

Скачаны и преобразованы скриптом tools/fetch-assets.py в GitHub Actions. Модели упрощены, тяжёлые деревья и трава запечены в текстуры-карточки скриптом tools/bake.py.

| Источник | Что это | Файл в игре | Лицензия |
|---|---|---|---|
| [brown_mud_leaves_01](https://polyhaven.com/a/brown_mud_leaves_01) | текстура поверхности | mud | CC0 1.0 |
| [dead_tree_trunk](https://polyhaven.com/a/dead_tree_trunk) | фотоскан, упрощённая модель | trunk1 | CC0 1.0 |
| [dead_tree_trunk_02](https://polyhaven.com/a/dead_tree_trunk_02) | фотоскан, упрощённая модель | trunk2 | CC0 1.0 |
| [dry_branches_medium_01](https://polyhaven.com/a/dry_branches_medium_01) | фотоскан, упрощённая модель | twigs | CC0 1.0 |
| [evening_road_01_puresky](https://polyhaven.com/a/evening_road_01_puresky) | панорама неба HDRI | golden | CC0 1.0 |
| [fern_02](https://polyhaven.com/a/fern_02) | фотоскан, упрощённая модель | fern | CC0 1.0 |
| [fir_sapling](https://polyhaven.com/a/fir_sapling) | фотоскан, запечён в карточку | sapling | CC0 1.0 |
| [fir_tree_01](https://polyhaven.com/a/fir_tree_01) | фотоскан, запечён в карточку | fir | CC0 1.0 |
| [forrest_ground_03](https://polyhaven.com/a/forrest_ground_03) | текстура поверхности | needles | CC0 1.0 |
| [grass_medium_01](https://polyhaven.com/a/grass_medium_01) | фотоскан, запечён в карточку | grass | CC0 1.0 |
| [island_tree_01](https://polyhaven.com/a/island_tree_01) | фотоскан, запечён в карточку | broadleaf | CC0 1.0 |
| [kloofendal_38d_partly_cloudy_puresky](https://polyhaven.com/a/kloofendal_38d_partly_cloudy_puresky) | панорама неба HDRI | day | CC0 1.0 |
| [kloofendal_48d_partly_cloudy_puresky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) | панорама неба HDRI | noon | CC0 1.0 |
| [leafy_grass](https://polyhaven.com/a/leafy_grass) | текстура поверхности | meadow | CC0 1.0 |
| [qwantani_moon_noon_puresky](https://polyhaven.com/a/qwantani_moon_noon_puresky) | панорама неба HDRI | night | CC0 1.0 |
| [rock_moss_set_01](https://polyhaven.com/a/rock_moss_set_01) | фотоскан, упрощённая модель | rocks1 | CC0 1.0 |
| [rock_moss_set_02](https://polyhaven.com/a/rock_moss_set_02) | фотоскан, упрощённая модель | rocks2 | CC0 1.0 |
| [rocky_trail](https://polyhaven.com/a/rocky_trail) | текстура поверхности | trail | CC0 1.0 |
| [shrub_02](https://polyhaven.com/a/shrub_02) | фотоскан, запечён в карточку | shrub | CC0 1.0 |
<!-- /scans -->

В 0.8.0 добавлены карты нормалей CC0 из уже указанных наборов Poly Haven asphalt_02, brown_planks_03, concrete_floor_02, metal_plate_02 и rusty_metal_sheet. Они уменьшены до 640 × 640 и сжаты в WebP. Панели S-2 рисуются кодом, звук двигателя синтезируется средствами Web Audio. Встроенный модуль WebAssembly собирается из исходников этого проекта.
