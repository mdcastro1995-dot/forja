#!/bin/bash
# Arma app.js e index.html de la app (carpeta de arriba) a partir de estas partes.
set -e
cd "$(dirname "$0")"
{ echo "(function () {"; cat p2_core.js p3_logic.js p4_ui.js; echo "const TEC = $(cat tecnica.json);"; cat p5_coach.js p6_screens.js; echo "})();"; } > app.js
node --check app.js && echo "sintaxis ok"
python3 build-pwa.py
