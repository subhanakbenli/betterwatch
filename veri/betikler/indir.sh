#!/usr/bin/env bash
# Ham verileri veri/ham/<kaynak>/ altına indirir ve açar (yalnız veri dosyaları; içlerinden hiçbir şey çalıştırılmaz).
# Kullanım: bash veri/betikler/indir.sh   (sonra: nice -n 15 node --max-old-space-size=3000 veri/betikler/uret.mjs)
set -euo pipefail
HAM="$(cd "$(dirname "$0")/.." && pwd)/ham"
UA="kalori-takip-veri-indirici/1.0"

indir() { # url hedef
  if [[ -s "$2" ]]; then echo "var: $2"; return; fi
  echo "indiriliyor: $1"
  nice -n 15 curl -fsSL -A "$UA" -o "$2.part" "$1"
  mv "$2.part" "$2"
}

# USDA FoodData Central (CC0)
mkdir -p "$HAM/usda-fdc"
for f in FoodData_Central_foundation_food_json_2026-10-29.zip \
         FoodData_Central_sr_legacy_food_json_2018-04.zip \
         FoodData_Central_survey_food_json_2024-10-31.zip; do
  indir "https://fdc.nal.usda.gov/fdc-datasets/$f" "$HAM/usda-fdc/$f"
  nice -n 15 unzip -o -q "$HAM/usda-fdc/$f" -d "$HAM/usda-fdc"
done

# CoFID 2021 (Open Government Licence v3.0)
mkdir -p "$HAM/cofid/xlsx"
indir "https://assets.publishing.service.gov.uk/media/60538b91e90e07527df82ae4/McCance_Widdowsons_Composition_of_Foods_Integrated_Dataset_2021..xlsx" \
      "$HAM/cofid/McCance_Widdowsons_Composition_of_Foods_Integrated_Dataset_2021..xlsx"
indir "https://assets.publishing.service.gov.uk/media/60538e66d3bf7f03249bac58/McCance_and_Widdowsons_Composition_of_Foods_integrated_dataset_2021.pdf" \
      "$HAM/cofid/McCance_and_Widdowsons_Composition_of_Foods_integrated_dataset_2021.pdf"
nice -n 15 unzip -o -q "$HAM/cofid/McCance_Widdowsons_Composition_of_Foods_Integrated_Dataset_2021..xlsx" -d "$HAM/cofid/xlsx"

# BLS 4.0 (CC BY 4.0). İndirme bağlantısı oturum jetonu ister: önce indirme sayfası açılır.
mkdir -p "$HAM/bls/daten-xlsx" "$HAM/bls/comp-xlsx"
if [[ ! -s "$HAM/bls/BLS_4_0_2025_DE.zip" ]]; then
  JAR="$(mktemp)"
  PAGE="$(nice -n 15 curl -fsSL -A "$UA" -c "$JAR" -b "$JAR" https://www.blsdb.de/download)"
  LINK="$(sed 's/&#47;/\//g; s/&#95;/_/g; s/&#46;/./g' <<<"$PAGE" | grep -o 'assets/uploads/BLS[^"]*\.zip?token=[A-Z0-9-]*' | head -1)"
  [[ -n "$LINK" ]] || { echo "BLS indirme bağlantısı bulunamadı (sayfa değişmiş olabilir)"; exit 1; }
  indir "https://blsdb.de/$LINK" "$HAM/bls/BLS_4_0_2025_DE.zip"
  rm -f "$JAR"
fi
nice -n 15 unzip -o -q "$HAM/bls/BLS_4_0_2025_DE.zip" -d "$HAM/bls"
nice -n 15 unzip -o -q "$HAM/bls/BLS_4_0_2025_DE/BLS_4_0_Daten_2025_DE.xlsx" -d "$HAM/bls/daten-xlsx"
nice -n 15 unzip -o -q "$HAM/bls/BLS_4_0_2025_DE/BLS_4_0_Components_DE_EN.xlsx" -d "$HAM/bls/comp-xlsx"
echo "tamam: $HAM"
