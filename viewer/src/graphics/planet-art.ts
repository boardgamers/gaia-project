import { Planet } from "@gaia-project/engine";
import asteroid from "../assets/planets/asteroid.svg?inline";
import desert from "../assets/planets/desert.svg?inline";
import gaia from "../assets/planets/gaia.svg?inline";
import ice from "../assets/planets/ice.svg?inline";
import lost from "../assets/planets/lost.svg?inline";
import oxide from "../assets/planets/oxide.svg?inline";
import protoplanet from "../assets/planets/protoplanet.svg?inline";
import swamp from "../assets/planets/swamp.svg?inline";
import terra from "../assets/planets/terra.svg?inline";
import titanium from "../assets/planets/titanium.svg?inline";
import transdim from "../assets/planets/transdim.svg?inline";
import volcanic from "../assets/planets/volcanic.svg?inline";

// Inline data URLs work both in the Vite dev app and in BGS's standalone IIFE bundle,
// where there is no public/ directory or predictable URL for emitted assets.
const art: Partial<Record<Planet, string>> = {
  [Planet.Ice]: ice,
  [Planet.Terra]: terra,
  [Planet.Desert]: desert,
  [Planet.Titanium]: titanium,
  [Planet.Swamp]: swamp,
  [Planet.Oxide]: oxide,
  [Planet.Volcanic]: volcanic,
  [Planet.Gaia]: gaia,
  [Planet.Transdim]: transdim,
  [Planet.Asteroid]: asteroid,
  [Planet.Protoplanet]: protoplanet,
  [Planet.Lost]: lost,
};

export function planetArtUrl(planet: Planet): string | undefined {
  return art[planet];
}
