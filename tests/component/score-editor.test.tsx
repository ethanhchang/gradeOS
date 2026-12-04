// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { ScoreEditor, type ScoreValue } from "@/components/shared/score-editor";
import { TooltipProvider } from "@/components/ui/misc";

class RO { observe() {} unobserve() {} disconnect() {} }
(globalThis as unknown as { ResizeObserver: typeof RO }).ResizeObserver = RO;

function Harness({ initial }: { initial: ScoreValue }) {
  const [v, setV] = useState(initial);
  return (
    <TooltipProvider>
      <ScoreEditor label="Quiz 1" value={v} onChange={(n) => setV(n)} />
      <output data-testid="state">{JSON.stringify(v)}</output>
    </TooltipProvider>
  );
}

const state = () => JSON.parse(screen.getByTestId("state").textContent!) as ScoreValue;

describe("ScoreEditor", () => {
  it("updates percent and slider when earned points change", () => {
    render(<Harness initial={{ earned: 8, possible: 10 }} />);
    expect(screen.getByLabelText("Percentage for Quiz 1")).toHaveValue("80");
    fireEvent.change(screen.getByLabelText("Earned points for Quiz 1"), { target: { value: "9" } });
    expect(state()).toEqual({ earned: 9, possible: 10 });
    expect(screen.getByLabelText("Percentage for Quiz 1")).toHaveValue("90");
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuenow", "90");
  });

  it("updates earned points when percent changes", () => {
    render(<Harness initial={{ earned: 8, possible: 20 }} />);
    fireEvent.change(screen.getByLabelText("Percentage for Quiz 1"), { target: { value: "75" } });
    expect(state()).toEqual({ earned: 15, possible: 20 });
    expect(screen.getByLabelText("Earned points for Quiz 1")).toHaveValue("15");
  });

  it("keeps percent in sync when possible points change", () => {
    render(<Harness initial={{ earned: 8, possible: 10 }} />);
    fireEvent.change(screen.getByLabelText("Possible points for Quiz 1"), { target: { value: "16" } });
    expect(screen.getByLabelText("Percentage for Quiz 1")).toHaveValue("50");
  });

  it("rejects negative input without emitting a change", () => {
    render(<Harness initial={{ earned: 8, possible: 10 }} />);
    const input = screen.getByLabelText("Earned points for Quiz 1");
    fireEvent.change(input, { target: { value: "-3" } });
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(state()).toEqual({ earned: 8, possible: 10 });
  });

  it("treats an empty score as ungraded, not zero", () => {
    render(<Harness initial={{ earned: 8, possible: 10 }} />);
    fireEvent.change(screen.getByLabelText("Earned points for Quiz 1"), { target: { value: "" } });
    expect(state().earned).toBeNull();
    expect(screen.getByLabelText("Percentage for Quiz 1")).toHaveValue("");
  });
});
