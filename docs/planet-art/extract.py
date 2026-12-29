"""Extract the nine illustrations in the user-supplied Gaia Planets.svg.

Usage: python3 docs/planet-art/extract.py '/path/to/Gaia Planets.svg'
The measured view boxes belong to this particular supplied sheet, not arbitrary SVGs.
"""

from pathlib import Path
import sys
import xml.etree.ElementTree as ET

SVG = "http://www.w3.org/2000/svg"
ET.register_namespace("", SVG)

# Top-level group number (1-based), name, and its measured artwork bounds (x, y, w, h).
PLANETS = [
    (1, "volcanic", (324.00, 401.00, 93.67, 50.08)),
    (2, "desert", (188.15, 224.19, 89.52, 89.52)),
    (3, "terra", (188.14, 120.38, 90.28, 90.28)),
    (4, "titanium", (188.14, 733.46, 90.44, 90.44)),
    (5, "oxide", (188.14, 527.21, 90.28, 90.32)),
    (6, "swamp", (188.13, 429.65, 89.55, 89.29)),
    (7, "gaia", (188.14, 634.89, 90.28, 90.28)),
    (8, "transdim", (188.15, 327.53, 90.42, 90.42)),
    (9, "ice", (188.14, 14.67, 90.28, 90.28)),
]


def square_viewbox(bounds):
    x, y, width, height = bounds
    size = max(width, height) + 6  # 3 units of transparent breathing room
    return f"{x + width / 2 - size / 2:.2f} {y + height / 2 - size / 2:.2f} {size:.2f} {size:.2f}"


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    source = ET.parse(sys.argv[1]).getroot()
    groups = source.findall(f"{{{SVG}}}g")
    if len(groups) != len(PLANETS):
        sys.exit(f"Expected 9 top-level drawings, found {len(groups)}")
    dest = Path(__file__).resolve().parents[2] / "viewer" / "src" / "assets" / "planets"
    dest.mkdir(exist_ok=True)
    for number, name, bounds in PLANETS:
        output = ET.Element(f"{{{SVG}}}svg", {
            "viewBox": square_viewbox(bounds),
            "role": "img",
            "aria-label": f"{name.title()} planet",
        })
        # The paths refer to the sheet's .st* style rules; copy the defs into each SVG.
        output.append(ET.fromstring(ET.tostring(source.find(f"{{{SVG}}}defs"))))
        output.append(ET.fromstring(ET.tostring(groups[number - 1])))
        ET.indent(output, space="  ")
        ET.ElementTree(output).write(dest / f"{name}.svg", encoding="utf-8", xml_declaration=True)
        print(dest / f"{name}.svg")


if __name__ == "__main__":
    main()
