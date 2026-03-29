import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import LoginPage from "../src/views/LoginPage";

const { loginMock, clearErrorMock } = vi.hoisted(() => ({
  loginMock: vi.fn(),
  clearErrorMock: vi.fn(),
}));

vi.mock("../src/hooks/useAuth", () => ({
  useAuth: () => ({
    login: loginMock,
    loadingState: { login: false, logout: false, refresh: false, fetchProfile: false },
    error: null,
    clearError: clearErrorMock,
    isLoading: false,
  }),
  __mocks: {
    login: loginMock,
    clearError: clearErrorMock,
  },
}));

vi.mock("../src/hooks/useAuthGuard", () => ({
  usePublicOnlyGuard: () => ({ shouldRender: true, isLoading: false }),
}));

describe("LoginPage", () => {
  it("renders login button and triggers login", async () => {
    render(<LoginPage />);

    const button = screen.getByRole("button", {
      name: /iniciar sesi[oó]n con google/i,
    });
    expect(button).toBeInTheDocument();

    await userEvent.click(button);
    expect(loginMock).toHaveBeenCalledWith("google");
  });
});
