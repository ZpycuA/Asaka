# Asaka 物品图集

由内置 image_gen 生成，透明 RGBA PNG，每张 1254×1254，保留原始透明通道。用于物品栏、商城和详情。src/itemArt.js 按图集坐标读取，单件可用 iconUrl 覆盖。缺图时使用旧图标。枪械使用游戏实时模型投影。以下为最终生成提示。

## gear.png

Create a single transparent PNG sprite atlas for an original serious tactical extraction game. Square 4 by 4 grid, exactly 16 evenly spaced isolated three-quarter view detailed 3D inventory gear product renders, transparent background. Strict invisible equal cells with center x and y at 12.5%,37.5%,62.5%,87.5%, one object per cell occupying 74% of cell, padded, no overflow, no touching. Crisp silhouettes with dramatic white studio highlights, edge wear, olive green, tan, steel and charcoal military materials, varied realistic colors. Absolutely no text, no logos, no grid lines, no plaques, no cast shadows, no people.
ROW 1 four distinct helmets: old olive smooth steel infantry helmet, tan fabric mid-cut combat helmet, olive high-cut ballistic helmet with tactical rails, black heavy assault helmet with reinforced brow.
ROW 2: lightweight desert mesh high-cut helmet, heavy dark grey full head armored helmet with clear thick visor, curved standalone transparent visor with side bolts, pair of olive ear defenders.
ROW 3: light grey soft body armor vest, olive plate carrier vest with ammunition pouches, heavy black protective assault vest with collar, standalone dark ballistic chest armor plate.
ROW 4: small green backpack, large camouflaged hiking military rucksack, khaki ammunition chest rig with pouches, compact twin-lens night vision goggles.

## supplies.png

Original military survival video game inventory PNG sprite atlas. Transparent alpha background. Hard surface photorealistic product renders, bright studio rim lights, soft edge wear, high contrast silver highlights readable against dark slate. No labels no logos no text no shadows no grid lines. Precise invisible equal cells. Each sprite fully isolated with clear gutters on all sides.Square transparent atlas 4x4 inventory collectibles for a survival exploration game. Each item individually centered at 12.5%,37.5%,62.5%,87.5% horizontally and vertically; fit inside 74 percent of a tile. Three quarter views.
Row 1 graphite grey ID keycard with gold chip and turquoise stripe, elegant ivory keycard with gold chip and purple stripe, brown cardboard package with white tape and barcode, red cardboard box with brass foil stripe.
Row 2 roll of white gauze bandage, olive zippered first aid kit with white cross, sealed transparent blood donation bag, amber medicine pill bottle.
Row 3 blue injector pen, orange hard tool case, industrial lithium battery, cluster of gold bullion bars.
Row 4 leather wallet with folded green bank notes, rolled up engineering blueprints, silver electronic processor chip, black camera lens.

## light.png

Original military survival video game inventory PNG sprite atlas. Transparent alpha background. Hard surface photorealistic product renders, bright studio rim lights, soft edge wear, high contrast silver highlights readable against dark slate. No labels no logos no text no shadows no grid lines. Precise invisible equal cells. Each sprite fully isolated with clear gutters on all sides.Square transparent atlas 4x4 exact equal grid, each item centered inside 75% tile. Greys, sand, olive green, white highlights. Tactical protection gear, no humans. 
Row 1 four very different lightweight helmets: retro slate blue helmet with webbing, sand high-cut helmet with side rail, gray digital camo helmet with ear covers, matte charcoal ventilated helmet with white side stripe.
Row 2 four different detached impact visors, standalone curved face shields with side bolts: short clear visor, gold tinted full visor, graphite framed smoke visor, heavy steel faceplate with eye slit.
Row 3: slim beige soft body armor vest, slate blue light plate carrier vest, olive camo reinforced vest with wide straps, futuristic exoskeleton vest with black articulated steel frame and small cyan lights.
Row 4: olive curved armor plate with canvas cover, white ceramic armor plate, black front chest rig, huge tan framed expedition pack with bedroll.

## 第 35 轮

本轮用图像生成工具制作两张透明 PNG。valuables.png 按 5 × 5 取样，用于贵重物和盾牌。field.png 按 4 × 4 取样，用于护具反馈和装备类别图。两张均为二维界面素材，无网格与音轨。优先保留已有独立预览。缺图会影响物品和命中部位辨认，名称与数值仍由界面提供。
