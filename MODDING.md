# SNIPZ Fahrzeug-Mods

Frankfurt Life unterstützt einfache, datenbasierte Fahrzeug-Mods im Format `.json`.

## Import

1. Öffne den SNIPZ Launcher.
2. Gehe links auf **Mods**.
3. Klicke **Mod importieren** und wähle eine `.json`-Moddatei.
4. Starte Frankfurt Life neu und wähle das Fahrzeug in der Drift-Garage aus.

## Beispiel

```json
{
  "format": "snipz-vehicle-mod",
  "version": 1,
  "id": "midnight-drift",
  "name": "Midnight Drift Coupe",
  "baseCar": "silvia",
  "color": "#8b35ff"
}
```

Erlaubte Basisfahrzeuge: `supra`, `bmw`, `silvia`, `rx7`, `mustang`, `350z`, `e46`, `gt86`, `rx8`, `lancer`, `challenger`, `m4`, `e30`, `e36`, `e92`, `g80`, `m5`.

## Kompatibilität und Sicherheit

BeamNG-Mods (`.zip`, JBeam, Lua, originale BeamNG-Fahrzeugmodelle und -Texturen) sind **nicht direkt kompatibel**. Frankfurt Life nutzt eine eigene Three.js-Fahrzeugdarstellung. Dieser Importer übernimmt ausschließlich Fahrzeugname, ein unterstütztes Basisfahrzeug und Lackfarbe. Es werden keine Mod-Skripte oder ausführbaren Dateien geladen.

Importiere nur Mod-Dateien aus Quellen, denen du vertraust.
