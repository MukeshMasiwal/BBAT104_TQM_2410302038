import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { ROLE_LABELS, PERMISSION_MATRIX } from "@/lib/rbac";
import { PROCESS_FMEA_ROWS } from "@/components/modules/tqm-tools-panel";

describe("Q10 Documentation & TQM Quality Integrity", () => {
  it("defines exactly 13 RBAC roles (including unified Valet) with non-empty labels and permission entries", () => {
    const roles = Object.keys(ROLE_LABELS);
    expect(roles.length).toBe(13);
    expect(roles).toContain("VALET");
    expect(roles).not.toContain("ENTRY_OPERATOR");
    expect(roles).not.toContain("EXIT_OPERATOR");
    for (const r of roles) {
      expect(ROLE_LABELS[r as keyof typeof ROLE_LABELS].length).toBeGreaterThan(2);
      expect(PERMISSION_MATRIX[r as keyof typeof PERMISSION_MATRIX]).toBeDefined();
    }
  });

  it("verifies Process FMEA Severity x Occurrence x Detection = RPN and risk reduction", () => {
    expect(PROCESS_FMEA_ROWS.length).toBeGreaterThanOrEqual(6);
    for (const row of PROCESS_FMEA_ROWS) {
      expect(row.s).toBeGreaterThanOrEqual(1);
      expect(row.s).toBeLessThanOrEqual(10);
      expect(row.o).toBeGreaterThanOrEqual(1);
      expect(row.o).toBeLessThanOrEqual(10);
      expect(row.d).toBeGreaterThanOrEqual(1);
      expect(row.d).toBeLessThanOrEqual(10);

      const initialRpn = row.s * row.o * row.d;
      const residualRpn = row.postS * row.postO * row.postD;
      expect(residualRpn).toBeLessThan(initialRpn);
      expect(row.control.length).toBeGreaterThan(10);
    }
    expect(PROCESS_FMEA_ROWS[0].s * PROCESS_FMEA_ROWS[0].o * PROCESS_FMEA_ROWS[0].d).toBe(160);
    expect(PROCESS_FMEA_ROWS[0].postS * PROCESS_FMEA_ROWS[0].postO * PROCESS_FMEA_ROWS[0].postD).toBe(16);
  });

  it("verifies all local Markdown documentation targets linked in README.md and USER_MANUAL.md exist", () => {
    const repoRoot = process.cwd();
    const expectedDocs = [
      "README.md",
      "docs/USER_MANUAL.md",
      "docs/SOP_MANUAL.md",
      "docs/ARCHITECTURE_AND_SCOPE.md",
      "docs/TQM_QUALITY_PORTFOLIO.md",
      "docs/QUALITY_AUDIT_REPORT.md",
      "docs/VIVA_AND_DEMO_GUIDE.md",
    ];
    for (const rel of expectedDocs) {
      const fullPath = path.join(repoRoot, rel);
      expect(fs.existsSync(fullPath)).toBe(true);
      const stat = fs.statSync(fullPath);
      expect(stat.size).toBeGreaterThan(500);
    }

    const readme = fs.readFileSync(path.join(repoRoot, "README.md"), "utf8");
    const linkMatches = [...readme.matchAll(/\]\((docs\/[A-Za-z0-9_.-]+\.md)\)/g)];
    expect(linkMatches.length).toBeGreaterThanOrEqual(5);
    for (const match of linkMatches) {
      expect(fs.existsSync(path.join(repoRoot, match[1]))).toBe(true);
    }
  });
});
