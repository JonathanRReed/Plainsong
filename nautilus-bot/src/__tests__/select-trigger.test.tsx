import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { OptionSelect } from "@/components/settings/option-select";

const LONG = "pyannote community-1, 33 MB, recommended";

describe("SelectTrigger", () => {
  it("truncates a long value before the chevron and offers it as a title", () => {
    render(
      <OptionSelect aria-label="Speaker model" value="a" onValueChange={() => {}}>
        <option value="a">{LONG}</option>
      </OptionSelect>,
    );
    const trigger = screen.getByRole("combobox", { name: "Speaker model" });

    // jsdom lays nothing out, so assert the rules that make the value shrink
    // and ellipsize while the chevron keeps its width.
    expect(trigger).toHaveClass("[&>span]:min-w-0", "[&>span]:truncate");
    expect(trigger.querySelector("svg")).toHaveClass("shrink-0");

    fireEvent.pointerEnter(trigger);
    expect(trigger).toHaveAttribute("title", LONG);
  });
});
