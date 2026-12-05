import { Reward } from "@gaia-project/engine";
import { render } from "@testing-library/vue";
import { createLocalVue } from "@vue/test-utils";
import BootstrapVue from "bootstrap-vue";
import { expect } from "chai";
import { makeStore } from "../../store";
import Resource from "../Resource.vue";
import RichTextView from "./RichTextView.vue";

describe("RichTextView", () => {
  it("keeps the larger area-III badge visible in Xenos's conversion", () => {
    const localVue = createLocalVue();
    localVue.use(BootstrapVue);
    localVue.component("Resource", Resource);
    const { container } = render(RichTextView, {
      localVue,
      store: makeStore(),
      props: { content: [{ rewards: Reward.parse("o") }, { text: "arrow" }, { rewards: Reward.parse("ta3") }] },
    });

    const badge = container.querySelector(".token-area-badge text");
    expect(badge.textContent).to.equal("III");
    // The resource is scaled inside a tight SVG viewport. Its raised destination badge must not be clipped.
    expect(badge.closest("svg").style.overflow).to.equal("visible");
    expect(container.querySelector(".ore").closest("svg").style.overflow).to.equal("");
  });
});
