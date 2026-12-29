"""Extract illustrations from the user-supplied Gaia planet sheets.

Original nine: python3 docs/planet-art/extract.py '/path/to/Gaia Planets.svg'
New two only: python3 docs/planet-art/extract.py --new-planets '/path/to/Gaia Planets w asteroids proto.svg'
Lost only: python3 docs/planet-art/extract.py --lost-planet '/path/to/Gaia Planets.svg'
The measured view boxes belong to these particular supplied sheets, not arbitrary SVGs.
"""

import argparse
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


# Visually verified in Gaia Planets w asteroids proto.svg: group 10 is the
# cluster of pink asteroids; group 11 is the slate-blue protoplanet with cyan
# wisps. Bounds measured with browser SVG getBBox(); padding also covers strokes.
NEW_PLANETS = [
    (10, "asteroid", (334.29, 144.16, 80.77, 86.55)),
    (11, "protoplanet", (326.76, 271.39, 84.82, 92.59)),
]


# Visually verified in the updated 12-drawing Gaia Planets.svg: group 12 is
# Lost Planet, the charcoal disk with a white orbital ring, small white moon,
# and a faceted gray/white cube. Browser SVG getBBox() measured the bounds;
# square_viewbox's padding covers its strokes without adding a background.
LOST_PLANET = [
    (12, "lost", (323.76068115234375, 488.11065673828125,
                  90.43865966796875, 90.438720703125)),
]


def square_viewbox(bounds):
    x, y, width, height = bounds
    size = max(width, height) + 6  # 3 units of transparent breathing room
    return f"{x + width / 2 - size / 2:.2f} {y + height / 2 - size / 2:.2f} {size:.2f} {size:.2f}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", help="Path to the supplied SVG sheet")
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument(
        "--new-planets", action="store_true",
        help="Extract only Asteroid and Protoplanet from the newer 11-drawing sheet",
    )
    modes.add_argument(
        "--lost-planet", action="store_true",
        help="Extract only Lost Planet from the updated 12-drawing Gaia Planets.svg sheet",
    )
    args = parser.parse_args()
    source = ET.parse(args.source).getroot()
    groups = source.findall(f"{{{SVG}}}g")
    if args.lost_planet:
        drawings, expected_groups = LOST_PLANET, 12
    elif args.new_planets:
        drawings, expected_groups = NEW_PLANETS, 11
    else:
        drawings, expected_groups = PLANETS, 9
    if len(groups) != expected_groups:
        sys.exit(f"Expected {expected_groups} top-level drawings, found {len(groups)}")
    dest = Path(__file__).resolve().parents[2] / "viewer" / "src" / "assets" / "planets"
    dest.mkdir(exist_ok=True)
    for number, name, bounds in drawings:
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
