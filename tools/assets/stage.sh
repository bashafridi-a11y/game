#!/usr/bin/env bash
# Copies the CC0 models Nations Through Fire uses from the upstream packs into public/models as
# self-contained .glb files (textures embedded, capped at 512 px).
# Sources (all CC0, see public/models/CREDITS.md): clone them under $SRC first.
#   KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0, KayKit-City-Builder-Bits-1.0, KayKit-Space-Base-Bits-1.0
#   GeorgeQLe/assets-kaykit-3d-characters, GeorgeQLe/assets-kaykit-3d-props (KayKit characters, animations, props)
#   trebeljahr/quaternius-showcase (Quaternius RTS, nature, crops, tanks, animals, spaceships)
#   Evolis-Work/kenney-castle-kit (Kenney Castle Kit)
# Needs: npx @gltf-transform/cli
set -euo pipefail
SRC=${SRC:-$HOME/assets-src}
OUT=${OUT:-$(cd "$(dirname "$0")/../.." && pwd)/public/models}
GT=${GT:-npx gltf-transform}
mkdir -p "$OUT"
put() { # put <dest-name> <source-path>
  local dst="$OUT/$1.glb" src="$SRC/$2"
  [ -f "$dst" ] && [ "$dst" -nt "$src" ] && return 0
  mkdir -p "$(dirname "$dst")"
  $GT copy "$src" "$dst" >/dev/null
  $GT resize "$dst" "$dst" --width 512 --height 512 >/dev/null
  echo "staged $1"
}
HEX=KayKit-Medieval-Hexagon-Pack-1.0/addons/kaykit_medieval_hexagon_pack/Assets/gltf
CITY=KayKit-City-Builder-Bits-1.0/addons/kaykit_city_builder_bits/Assets/gltf
SPACE=KayKit-Space-Base-Bits-1.0/addons/kaykit_space_base_bits/Assets/gltf
CH=tree_GeorgeQLe_assets-kaykit-3d-characters/assets/kaykit
PR=tree_props/assets/kaykit
Q=tree_trebeljahr_quaternius-showcase/public/glb
KC="castle/Models/GLB format"

# Medieval-era buildings, in both team colours.
for team in blue red; do
  for b in castle home_A home_B barracks lumbermill market; do put "hex/${b}_${team}" "$HEX/buildings/$team/building_${b}_${team}.gltf"; done
  put "hex/flag_${team}" "$HEX/decoration/props/flag_${team}.gltf"
done
put hex/grain "$HEX/buildings/neutral/building_grain.gltf"
put hex/scaffolding "$HEX/buildings/neutral/building_scaffolding.gltf"
put hex/destroyed "$HEX/buildings/neutral/building_destroyed.gltf"
for p in barrel crate_A_big crate_long_A sack resource_lumber resource_stone weaponrack tent wheelbarrow; do put "hex/$p" "$HEX/decoration/props/$p.gltf"; done

# Early-era buildings and resources (Quaternius RTS).
for n in TownCenter_FirstAge_Level2 TownCenter_FirstAge_Level3 Houses_FirstAge_1_Level1 Houses_FirstAge_2_Level2 Houses_FirstAge_3_Level3 \
  Storage_FirstAge_Level2 Barracks_FirstAge_Level1 Barracks_FirstAge_Level2 Farm_FirstAge_Level2_Wheat \
  Resource_Gold_1 Resource_Gold_2 Resource_Gold_3 Resource_Rock_1 Resource_Rock_2 Resource_Rock_3 Logs Crate_Stack1; do
  put "rts/$n" "$Q/real_time_strategy_pack/$n.glb"; done

# Modern buildings.
for n in building_A_withoutBase building_B_withoutBase building_C_withoutBase building_D_withoutBase building_E_withoutBase building_F_withoutBase building_G_withoutBase building_H_withoutBase streetlight; do
  put "city/$n" "$CITY/$n.gltf"; done
for n in basemodule_A basemodule_B basemodule_garage cargodepot_A cargodepot_B landingpad_large drill_structure lander_A lander_B lander_base structure_low spacetruck containers_A; do
  put "space/$n" "$SPACE/$n.gltf"; done

# Nature.
for n in CommonTree_1 CommonTree_2 CommonTree_3 CommonTree_4 CommonTree_5 PineTree_1 PineTree_2 PineTree_3 PineTree_4 PineTree_5 \
  BushBerries_1 BushBerries_2 Bush_1 Bush_2 Rock_1 Rock_2 Rock_3 Rock_Moss_1 Rock_Moss_2 Grass Grass_2 Grass_Short Flowers Plant_1 TreeStump WoodLog; do
  put "nature/$n" "$Q/nature_pack/$n.glb"; done
for n in Wheat_1 Wheat_2 Wheat_3 Wheat_4; do put "nature/$n" "$Q/crops_pack/$n.glb"; done

# Vehicles and mounts.
for n in Tank Tank2 Tank3 Tank4; do put "vehicles/$n" "$Q/tank_pack/$n.glb"; done
for n in Bob Spitfire; do put "vehicles/$n" "$Q/spaceships_pack/$n.glb"; done
for n in Horse Horse_White; do put "vehicles/$n" "$Q/animals_pack/$n.glb"; done
for n in siege-catapult siege-trebuchet siege-ballista siege-ram; do put "vehicles/$n" "$KC/$n.glb"; done
put vehicles/car "$CH/mystery-monthly-series-4/2 - August 2023 - Driver/assets/gltf/car.glb"

# Characters (all on KayKit's Rig_Medium skeleton) and shared animation clips.
for n in Knight Ranger Engineer Druid Barbarian Rogue_Hooded Mage; do put "chars/$n" "$CH/adventurers-2.0/Characters/gltf/$n.glb"; done
while IFS='|' read -r name path; do put "chars/$name" "$CH/$path"; done <<'LIST'
Caveman|mystery-monthly-series-5/8 - February 2025 - Caveman/characters/Caveman.glb
Marksman|mystery-monthly-series-6/10 - April 2026 - Marksman/characters/Marksman.glb
ToySoldier|mystery-monthly-series-6/6 - December 2025 - Toy Soldier/characters/ToySoldier.glb
SpaceRanger|mystery-monthly-series-4/7 - January 2024 - Space Ranger/character/SpaceRanger.glb
Survivalist|mystery-monthly-series-4/9 - March 2024 - Survivalist/character/Survivalist.glb
Paladin|mystery-monthly-series-4/10 - April 2024 - Paladin/characters/gltf/Paladin_with_Helmet.glb
Farmer_A|mystery-monthly-series-6/12 - June 2026 - Farmers/characters/Farmer_A.glb
Farmer_B|mystery-monthly-series-6/12 - June 2026 - Farmers/characters/Farmer_B.glb
Robot_One|mystery-monthly-series-4/12 - June 2024 - Robot/characters/Robot_One.glb
Hiker|mystery-monthly-series-5/11 - May 2025 - Hiker/characters/Hiker.glb
Cleric|mystery-monthly-series-6/3 - September 2025 - Cleric/characters/Cleric.glb
LIST
for n in General MovementBasic CombatMelee CombatRanged Tools Simulation; do put "anims/$n" "$CH/character-animations-1.1/Animations/gltf/Rig_Medium/Rig_Medium_$n.glb"; done

# Weapons and tools for the hand slots.
A2=$CH/adventurers-2.0/Assets/gltf
for n in sword_1handed axe_1handed axe_2handed bow_withString crossbow_2handed shield_square_color shield_round_color staff druid_staff engineer_Wrench shotgun quiver; do put "items/$n" "$A2/$n.gltf"; done
for n in spear_A halberd hammer_B; do put "items/$n" "$PR/fantasy-weapons-bits-1.0/Assets/gltf/$n.gltf"; done
for n in axe pickaxe hammer shovel; do put "items/tool_$n" "$PR/rpg-tools-bits-1.0/Assets/gltf/$n.gltf"; done
for n in Food_Basket_A_Berries Wood_Log_A Gold_Nuggets Stone_Chunks_Small; do put "items/$n" "$PR/resource-bits-1.0/Assets/gltf/$n.gltf"; done
put items/Caveman_Club "$CH/mystery-monthly-series-5/8 - February 2025 - Caveman/assets/gltf/Caveman_Club.gltf"
put items/Caveman_Spear "$CH/mystery-monthly-series-5/8 - February 2025 - Caveman/assets/gltf/Caveman_Spear.gltf"
put items/Marksman_Rifle "$CH/mystery-monthly-series-6/10 - April 2026 - Marksman/assets/gltf/Marksman_Rifle.gltf"
put items/ToySoldier_Rifle "$CH/mystery-monthly-series-6/6 - December 2025 - Toy Soldier/assets/gltf/ToySoldier_Rifle.gltf"
put items/SpaceRanger_Rifle "$CH/mystery-monthly-series-4/7 - January 2024 - Space Ranger/assets/gltf/SpaceRanger_Rifle.gltf"
put items/ballistic_shield "$CH/mystery-monthly-series-4/9 - March 2024 - Survivalist/assets/gltf/ballistic_shield_A.gltf"
