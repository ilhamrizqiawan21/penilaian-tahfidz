"""Membuat docs/mockup/mutabaah-tahfidz.figcraft lewat figcraft-cli.

Pemakaian:
  FONT_DIR=<folder PJS-*.ttf> LUCIDE_ICONS=<lucide-static/icons> python3 main.py <folder-ekspor-png>
  figcraft-cli run build.json --out ../mutabaah-tahfidz.figcraft --automation-read-root ... --automation-write-root ...
"""
import json
import sys

from components import FD, H, place, screen_today, sheet
from fc import token_steps
from screens import SCREENS
from screens2 import SCREENS2

out_dir = sys.argv[1]
steps = [{"command": "text.loadFont", "params": {"path": f"{FD}/PJS-{w}.ttf"}}
         for w in ["Regular", "Medium", "SemiBold", "Bold"]]
steps += token_steps()
screens = [("01-hari-ini", screen_today)] + SCREENS + SCREENS2
for i, (key, fn) in enumerate(screens):
    steps += place(fn(), 0, i * (H + 160), f"{key}-gelap")
steps += place(sheet(), 0, len(screens) * (H + 160), "00-komponen-gelap")
steps.append({"command": "select.none", "params": {}})
steps.append({"command": "file.exportLayers", "params": {"dir": out_dir}})
json.dump(steps, open("build.json", "w"), ensure_ascii=False)
print(len(steps), "langkah")
