import { expect, it } from "vitest";
import { formatTimeWithMs } from "@/lib/format-time";

it.each([
  [0.29, "0:00.29"],
  [1.1999999999999997, "0:01.19"],
  [1.2, "0:01.20"],
  [2.3, "0:02.30"],
  [12.34, "0:12.34"],
  [59.999, "0:59.99"],
  [60, "1:00.00"],
  [60.999, "1:00.99"],
  [61.01, "1:01.01"],
  [3600.12, "60:00.12"],
])("shows the hundredths at %s seconds without rounding up", (seconds, label) => {
  expect(formatTimeWithMs(seconds)).toBe(label);
});
