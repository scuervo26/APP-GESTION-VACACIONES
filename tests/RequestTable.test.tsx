import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RequestTable from "../src/components/RequestTable";
import type { VacationRequest } from "../src/types";

const baseRequest: VacationRequest = {
  id: "req-1",
  organization_id: "org-1",
  employee_id: "emp-1",
  start_date: "2025-02-10",
  end_date: "2025-02-12",
  days_count: 3,
  type: "paid",
  status: "pending",
  reason: null,
  created_at: "2025-02-01",
  updated_at: "2025-02-01",
};

describe("RequestTable", () => {
  it("confirms approval action", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();

    render(
      <RequestTable
        requests={[baseRequest]}
        actionType="approve-reject"
        onAction={onAction}
      />
    );

    await user.click(screen.getByRole("button", { name: "Aprobar" }));
    await user.click(screen.getByRole("button", { name: "Confirmar" }));

    expect(onAction).toHaveBeenCalledWith("req-1", "approved", "");
  });

  it("confirms cancellation", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();

    render(
      <RequestTable requests={[baseRequest]} onDelete={onDelete} />
    );

    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await user.click(
      screen.getByRole("button", { name: "Cancelar Solicitud" })
    );

    expect(onDelete).toHaveBeenCalledWith("req-1");
  });
});
