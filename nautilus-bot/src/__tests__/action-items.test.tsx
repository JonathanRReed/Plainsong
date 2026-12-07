import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import {
  parseStoredActionItem,
  serializeActionItem,
} from "@/lib/action-items";
import { ActionItemList } from "@/components/views/meetings/action-item-list";

// These cases mirror the Rust suite in
// rust-sidecar/src/export/action_items.rs, which writes the same stored form.
describe("parseStoredActionItem", () => {
  it("reads an owner and a due date back out of the stored line", () => {
    const parsed = parseStoredActionItem(
      "Send the deck (Owner: Jane · Due: Friday)"
    );
    expect(parsed.task).toBe("Send the deck");
    expect(parsed.owner).toBe("Jane");
    expect(parsed.dueDate).toBe("Friday");
    expect(parsed.text).toBe("Send the deck (Owner: Jane · Due: Friday)");
  });

  it("reads the owner-only and due-only forms", () => {
    const ownerOnly = parseStoredActionItem("Book the room (Owner: Sam)");
    expect(ownerOnly.task).toBe("Book the room");
    expect(ownerOnly.owner).toBe("Sam");
    expect(ownerOnly.dueDate).toBeNull();

    const dueOnly = parseStoredActionItem("Book the room (Due: 2026-09-05)");
    expect(dueOnly.owner).toBeNull();
    expect(dueOnly.dueDate).toBe("2026-09-05");
  });

  it("keeps a person's own parenthetical inside the task", () => {
    for (const text of [
      "Review the plan (draft two)",
      "Call the vendor (Owner: )",
      "Ship it (Owner: Al · Owner: Bo)",
      "Ship it (Owner: Al · Note: soon)",
      "(Owner: Nobody)",
      "Plain task",
    ]) {
      const parsed = parseStoredActionItem(text);
      expect(parsed.task, text).toBe(text.trim());
      expect(parsed.owner, text).toBeNull();
      expect(parsed.dueDate, text).toBeNull();
    }
  });
});

describe("ActionItemList", () => {
  it("renders nothing when there is nothing saved", () => {
    const { container } = render(<ActionItemList items={["  "]} />);
    expect(container.firstChild).toBeNull();
  });
});


describe("serializeActionItem", () => {
  it("round-trips conditional dates and internal task whitespace", () => {
    expect(parseStoredActionItem(serializeActionItem("Send  deck", "Jane", "after approval"))).toMatchObject({ task: "Send  deck", owner: "Jane", dueDate: "after approval" });
  });
  it("rejects multiline and ambiguous field values", () => {
    expect(() => serializeActionItem("", "", "")).toThrow();
    expect(() => serializeActionItem("First\nSecond", "", "")).toThrow();
    expect(() => serializeActionItem("Send deck", "Jane · Due: now", "")).toThrow();
    expect(() => serializeActionItem("Task (Owner: fake)", "", "")).toThrow();
  });
});
