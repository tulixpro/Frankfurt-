# Frankfurt Life

Frankfurt Life ist ein natives 3D-Arcade-Fahrspiel für Windows. Es wird mit Godot exportiert und als eigenständige Windows-EXE im SNIPZ Launcher mitgeliefert. Das Spiel läuft nicht in einem Browser und verwendet kein WebGL.

## Aktueller 3D-Prototyp

- Prozedural aufgebaute nächtliche Stadt mit Straßengitter, Gebäuden, beleuchteten Fenstern und Straßenlaternen
- Third-person-Verfolgerkamera mit umschaltbarer Entfernung
- Arcade-Fahrzeugsteuerung mit Handbremse und Drift-Modus
- Mehrere Fahrzeug-Farb-/Modellvarianten über die Garage-Taste
- Verkehrsdarstellung und Stadtrundfahrt mit Checkpoints
- Native Windows-Ausgabe mit Godot 4.5.1

## Steuerung

- WASD oder Pfeiltasten: fahren und lenken
- Leertaste: Handbremse / Drift
- G: Fahrzeug wechseln
- C: Kamera-Abstand wechseln
- R: Fahrzeug zurücksetzen

## Bauen

Das native Spielprojekt liegt in `game-native/`. Der Windows-Workflow exportiert daraus `Frankfurt Life Game.exe` und bündelt diese mit den Spieldaten im einzigen Installer `SNIPZ-Launcher-Setup.exe`.

Der aktuelle Stand ist ein spielbarer 3D-Prototyp mit prozeduralen Platzhalter-Assets. Hochwertige Fahrzeugmodelle, echte Frankfurter Gebäude/Umgebung, Fußgänger, Missionen, Sounds und ein umfangreiches Speichersystem sind noch weitere Entwicklungsarbeit.
