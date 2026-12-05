import { render } from "@testing-library/vue";
import { expect } from "chai";
import { makeStore } from "../store";
import Resource from "./Resource.vue";

// Costs in logs and deficits in simulation use the same signed resource counts as player boards
// and the mobile resource bar. The minus sign must remain visible independently of color.
describe("Resource", () => {
  // Knowledge and QIC read the store for their icon variant, so every case gets one.
  const count = (kind: string, value: number) => {
    const { container } = render(Resource, { props: { kind, count: value }, store: makeStore() });
    return container.querySelector("text");
  };

  it("centers a legible Roman numeral in the area-III token badge", () => {
    const { container } = render(Resource, { props: { kind: "ta3", count: 1 }, store: makeStore() });
    const circle = container.querySelector(".token-area-badge circle");
    const label = container.querySelector(".token-area-badge text");

    expect(label.textContent).to.equal("III");
    expect(label.getAttribute("x")).to.equal(circle.getAttribute("cx"));
    expect(label.getAttribute("y")).to.equal(circle.getAttribute("cy"));
    expect(Number(circle.getAttribute("r"))).to.be.at.least(4);
    expect(container.querySelector(".resource > text").textContent.trim()).to.equal("+1");
  });

  it("does not add an area-III badge to ordinary power tokens", () => {
    const { container } = render(Resource, { props: { kind: "t", count: 1 }, store: makeStore() });
    expect(container.querySelector(".token-area-badge")).to.equal(null);
  });

  it("renders an ordinary count without the overdrawn class", () => {
    const text = count("c", 7);
    expect(text.textContent.trim()).to.equal("7");
    expect(text.classList.contains("overdrawn")).to.equal(false);
  });

  it("marks a negative count as overdrawn, keeping the minus sign", () => {
    const text = count("c", -7);
    expect(text.textContent.trim()).to.equal("-7");
    expect(text.classList.contains("overdrawn")).to.equal(true);
  });

  it("treats zero as ordinary, not overdrawn", () => {
    expect(count("o", 0).classList.contains("overdrawn")).to.equal(false);
  });

  it("marks every overdrawable resource kind, not just credits", () => {
    for (const kind of ["c", "o", "k", "q"]) {
      expect(count(kind, -2).classList.contains("overdrawn"), kind).to.equal(true);
    }
  });
});
