import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "./App";

describe("Gate dashboard without external configuration", () => {
  it("shows a configuration notice and does not present demo activity as real", async () => {
    render(<App />);
    expect(await screen.findByText(/Preview only/)).toBeTruthy();
    expect(screen.getByText("No verified purchases yet.")).toBeTruthy();
    expect(screen.getByText("No links yet")).toBeTruthy();
    expect(screen.queryByText("$1,284.50")).toBeNull();
  });
});
