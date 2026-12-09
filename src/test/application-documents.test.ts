import { describe, expect, it } from "vitest";
import { documentMime, documentProblem, safeFileName } from "@/lib/application-documents";

describe("application documents rules", () => {
  it("accepts photos and PDFs, including iPhone HEIC without a type", () => {
    expect(documentMime("card.jpg", "image/jpeg")).toBe("image/jpeg");
    expect(documentMime("IMG_0001.HEIC", "")).toBe("image/heic");
    expect(documentMime("report.pdf", "application/pdf")).toBe("application/pdf");
  });
  it("rejects other files and anything over 10 MB", () => {
    expect(documentProblem({ name: "virus.exe", type: "application/x-msdownload", size: 10 })).toMatch(
      /supported/,
    );
    expect(documentProblem({ name: "big.pdf", type: "application/pdf", size: 11 * 1024 * 1024 })).toMatch(
      /10 MB/,
    );
    expect(documentProblem({ name: "ok.png", type: "image/png", size: 2000 })).toBeNull();
  });
  it("cleans file names", () => {
    expect(safeFileName("../../etc/<pay> stub.pdf")).toBe("....etcpay stub.pdf");
    expect(safeFileName("💳")).toBe("document");
  });
});
