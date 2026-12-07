import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  SettingsSwitch,
  SettingsInput,
  SettingsSelect,
} from "@/components/ui/settings-control";

describe("SettingsSwitch", () => {
  // The description used to be optional, "omit it if it only restates the
  // label". That licensed rows like "While dictating" with nothing under them.
  // It is required now, and it is wired to the control so a screen reader
  // hears the consequence too.
  it("wires the description to the switch with aria-describedby", () => {
    render(
      <SettingsSwitch
        label="Test Label"
        description="Test Description"
        checked={false}
        onCheckedChange={vi.fn()}
      />
    );
    const switchElement = screen.getByRole("switch");
    const describedBy = switchElement.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy as string)?.textContent).toBe(
      "Test Description",
    );
  });
});

describe("SettingsInput", () => {
  it("wires the description to the input with aria-describedby", () => {
    render(
      <SettingsInput
        label="Test Label"
        description="Test Description"
        value="test"
        onChange={vi.fn()}
      />
    );
    const input = screen.getByRole("textbox");
    const describedBy = input.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy as string)?.textContent).toBe(
      "Test Description",
    );
  });

  it("is disabled when disabled prop is true", () => {
    render(
      <SettingsInput
        label="Test Label"
        description="Test Description"
        value="test"
        onChange={vi.fn()}
        disabled
      />
    );
    const input = screen.getByRole("textbox");
    expect(input).toBeDisabled();
  });
});

describe("SettingsSelect", () => {
  it("wires the description to the select with aria-describedby", () => {
    render(
      <SettingsSelect
        label="Test Label"
        description="Test Description"
        value="a"
        onChange={vi.fn()}
      >
        <option value="a">A</option>
        <option value="b">B</option>
      </SettingsSelect>
    );
    const select = screen.getByRole("combobox", { name: "Test Label" });
    const describedBy = select.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy as string)?.textContent).toBe(
      "Test Description",
    );
  });
});
