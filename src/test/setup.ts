import "@testing-library/jest-dom/vitest";

Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: () => {},
});

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

// The company selector talks to the server; component tests run as regular company staff.
vi.mock("@/hooks/useCompany", () => ({
  useSelectedCompany: () => null,
  useAllCompanies: () => false,
  useCompanyContext: () => ({ data: undefined }),
  useSwitchCompany: () => async () => {},
}));
