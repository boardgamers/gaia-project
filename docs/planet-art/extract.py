"""Extract illustrations from the user-supplied Gaia planet sheets.

Original nine: python3 docs/planet-art/extract.py '/path/to/Gaia Planets.svg'
New two only: python3 docs/planet-art/extract.py --new-planets '/path/to/Gaia Planets w asteroids proto.svg'
Lost only: python3 docs/planet-art/extract.py --lost-planet '/path/to/Gaia Planets.svg'
Enhanced all twelve: python3 docs/planet-art/extract.py --enhanced '/path/to/Gaia Planets chroma brightness enhanced.svg'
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


# The chroma/brightness-enhanced sheet has TEN top-level groups, not twelve.
# Group 9 contains Titanium, Swamp, and Gaia as three child groups, in that
# order. Paths below are 1-based group indices at each level. Visually checked:
# Titanium is the dark disk, Transdim is purple, Lost has the cube and ring.
# Geometry is scaled/repositioned from the old sheet; these are fresh Chromium
# SVG getBBox() measurements, not the old sheet's bounds. Keep source styles
# intact (the enhanced sheet also renumbers the .st* classes).
ENHANCED_PLANETS = [
    ((1,), "volcanic", (309.449982, 387.539978, 87.180084, 46.589935)),
    ((2,), "desert", (183.039993, 222.980011, 83.319992, 83.320007)),
    ((3,), "terra", (183.040009, 126.370010, 84.019989, 84.020004)),
    ((9, 1), "titanium", (182.892334, 696.932434, 84.155304, 84.155212)),
    ((4,), "oxide", (183.050446, 504.968994, 83.994476, 84.062500)),
    ((9, 2), "swamp", (182.893494, 414.193359, 83.307983, 83.103241)),
    ((9, 3), "gaia", (182.900009, 605.190002, 84.020004, 84.020020)),
    ((5,), "transdim", (183.039993, 319.150024, 84.160019, 84.160004)),
    ((6,), "ice", (183.040009, 28.000004, 84.019989, 84.020004)),
    ((7,), "asteroid", (319.038086, 148.476898, 75.185394, 80.569656)),
    ((8,), "protoplanet", (312.024963, 266.897919, 78.941223, 86.166473)),
    ((10,), "lost", (312.012360, 468.602386, 84.152832, 84.155243)),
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
    modes.add_argument(
        "--enhanced", action="store_true",
        help="Extract all twelve planets from the chroma/brightness-enhanced sheet",
    )
    args = parser.parse_args()
    source = ET.parse(args.source).getroot()
    groups = source.findall(f"{{{SVG}}}g")
    if args.enhanced:
        drawings, expected_groups = ENHANCED_PLANETS, 10
    elif args.lost_planet:
        drawings, expected_groups = LOST_PLANET, 12
    elif args.new_planets:
        drawings, expected_groups = NEW_PLANETS, 11
    else:
        drawings, expected_groups = PLANETS, 9
    if len(groups) != expected_groups:
        sys.exit(f"Expected {expected_groups} top-level drawings, found {len(groups)}")
    if args.enhanced and len(groups[8].findall(f"{{{SVG}}}g")) != 3:
        sys.exit("Expected Titanium, Swamp, and Gaia as three child groups in drawing 9")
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
        group_path = (number,) if isinstance(number, int) else number
        drawing = source
        for index in group_path:
            drawing = drawing.findall(f"{{{SVG}}}g")[index - 1]
        output.append(ET.fromstring(ET.tostring(drawing)))
        ET.indent(output, space="  ")
        ET.ElementTree(output).write(dest / f"{name}.svg", encoding="utf-8", xml_declaration=True)
        print(dest / f"{name}.svg")


if __name__ == "__main__":
    main()
