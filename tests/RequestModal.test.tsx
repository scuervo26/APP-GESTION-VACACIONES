import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RequestModal from "../src/components/RequestModal";

describe("RequestModal", () => {
  it("submits form with valid dates", async () => {
    const onSubmit = vi.fn();
    const onClose = vi.fn();
    render(
      <RequestModal
        isOpen
        onClose={onClose}
        onSubmit={onSubmit}
        availableDays={10}
      />
    );

    const startInput = screen.getByLabelText("Fecha de Inicio") as HTMLInputElement;
    const endInput = screen.getByLabelText("Fecha de Fin") as HTMLInputElement;
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2);
    const formatDate = (value: Date) => value.toISOString().slice(0, 10);

    fireEvent.change(startInput, { target: { value: formatDate(start) } });
    fireEvent.change(endInput, { target: { value: formatDate(end) } });

    await userEvent.click(screen.getByRole("button", { name: "Enviar Solicitud" }));

    expect(onSubmit).toHaveBeenCalledWith({
      startDate: formatDate(start),
      endDate: formatDate(end),
      type: "paid",
      reason: "",
    });
    expect(onClose).toHaveBeenCalled();
  });
});
