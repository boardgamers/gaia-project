import type { Player } from "@gaia-project/engine";
import { Faction, Resource } from "@gaia-project/engine";

/** Compose a new pass, never alter engine.movePass: old saved moves must replay unchanged.
 * The displayed player already includes any free actions queued earlier in this turn.
 * getResources(gf) excludes deployed, Gaia-area and asteroid-consumed formers.
 */
export function passWithBalTaksConversion(player: Player, pass: string): string {
  if (player.faction !== Faction.BalTaks) return pass;
  const available = player.data.getResources(Resource.GaiaFormer);
  return available > 0 && Number.isInteger(available) ? `spend ${available}gf for ${available}q. ${pass}` : pass;
}
