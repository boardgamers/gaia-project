import { expect } from "chai";
import {
  ARTIFACT_SHORT_LABELS,
  AdvTechTile,
  ArtifactToken,
  BOARD_ACTION_SHORT_LABELS,
  BOOSTER_SHORT_LABELS,
  BoardAction,
  Booster,
  FEDERATION_SHORT_LABELS,
  Federation,
  SpaceshipFederation,
  SpaceshipTechTile,
  TECH_TILE_SHORT_LABELS,
  TINKERING_SHORT_LABELS,
  TechTile,
  TinkeringTile,
  formatLogSource,
  formatMoveNotation,
} from "../index";

describe("notation", () => {
  it("covers every board action, booster, tech tile, federation, artifact, and tinkering enum value", () => {
    for (const v of Object.values(BoardAction)) {
      if (typeof v === "string") expect(BOARD_ACTION_SHORT_LABELS[v]).to.be.a("string").and.not.empty;
    }
    for (const v of Object.values(Booster)) {
      if (typeof v === "string") expect(BOOSTER_SHORT_LABELS[v]).to.be.a("string").and.not.empty;
    }
    for (const v of [...Object.values(TechTile), ...Object.values(AdvTechTile), ...Object.values(SpaceshipTechTile)]) {
      if (typeof v === "string") expect(TECH_TILE_SHORT_LABELS[v]).to.be.a("string").and.not.empty;
    }
    for (const v of [...Object.values(Federation), ...Object.values(SpaceshipFederation)]) {
      if (typeof v === "string") expect(FEDERATION_SHORT_LABELS[v]).to.be.a("string").and.not.empty;
    }
    for (const v of Object.values(ArtifactToken)) {
      if (typeof v === "string") expect(ARTIFACT_SHORT_LABELS[v]).to.be.a("string").and.not.empty;
    }
    for (const v of Object.values(TinkeringTile)) {
      if (typeof v === "string") expect(TINKERING_SHORT_LABELS[v]).to.be.a("string").and.not.empty;
    }
  });

  it("formats Lost Fleet and base AI review labels into compact self-describing notation", () => {
    const ctx = {
      tiles: {
        techs: {
          terra: { tile: TechTile.Tech1 },
          free3: { tile: TechTile.Tech6 },
          "adv-nav": { tile: AdvTechTile.AdvTech4 },
        },
        spaceshipTechs: {
          rebellion: { tile: SpaceshipTechTile.Range },
        },
      },
    };

    expect(formatMoveNotation("spaceshipAction eclipse credit at IS7", ctx)).to.equal("Eclipse (6c>ast m) at IS7");
    expect(formatMoveNotation("pass booster-lostfleet-instant", ctx)).to.equal("pass (2pw/=>gaia)");
    expect(formatMoveNotation("pass booster2", ctx)).to.equal("pass (1o/2t)");
    expect(formatMoveNotation("pass booster-lostfleet-deep", ctx)).to.equal("pass (3c/ds→2vp)");
    expect(formatMoveNotation("action power1", ctx)).to.equal("action 7pw>3k");
    expect(formatMoveNotation("action qic2", ctx)).to.equal("action 3q>fed");
    expect(formatMoveNotation("Technology on rebellion", ctx)).to.equal("Tech on Rebellion (+1rng)");
    expect(formatMoveNotation("Technology on free3", ctx)).to.equal("Tech on free3 (+k,c)");
    expect(formatMoveNotation("taklons build ac2 6B2. tech terra. up terra. endturn", ctx)).to.equal(
      "taklons build ac2 6B2. tech terra (o,q). up terra."
    );
    expect(formatMoveNotation("gleens fedtile gleens. pass booster10", ctx)).to.equal(
      "gleens fedtile (o,k,2c). pass (4c/gaia→1vp)"
    );
    expect(formatMoveNotation("xenos chooseArtifactToken artifact-knowledgeore", ctx)).to.equal(
      "xenos artifact (+k,o)"
    );
    expect(formatMoveNotation("tinkeroids chooseTinkeringTile tinkering-step3", ctx)).to.equal(
      "tinkeroids tinker (=>3step)"
    );
  });

  it("formats AdvancedLog change sources cleanly", () => {
    const ctx = {
      tiles: {
        techs: {
          free3: { tile: TechTile.Tech6 },
          "adv-terra": { tile: AdvTechTile.AdvTech4 },
        },
      },
    };
    expect(formatLogSource("power1", ctx)).to.equal("7pw>3k");
    expect(formatLogSource("booster-lostfleet-deep", ctx)).to.equal("3c/ds→2vp");
    expect(formatLogSource("tech-free3", ctx)).to.equal("free3 (+k,c)");
    expect(formatLogSource("adv-terra", ctx)).to.equal("adv-terra (m>2vp)");
    expect(formatLogSource("fed1", ctx)).to.equal("12vp");
    expect(formatLogSource("artifact-deepspace", ctx)).to.equal("3vp/ds");
    expect(formatLogSource("income", ctx)).to.equal("income");
  });
});
