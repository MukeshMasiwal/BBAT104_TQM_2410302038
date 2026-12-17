/**
 * Maintainable Indian vehicle registration number normalization & validation.
 *
 * Supported formats:
 * 1. Standard Indian format (MV Act 1989+):
 *    - SS RR L{1,3} NNNN (e.g., DL01AB1234, MH12DE1433, KA05MG9999, DL01CAB1234)
 *    - Delhi single-digit RTO format: DL R L{1,3} NNNN (e.g., DL4C4488, DL8CAF5030)
 * 2. Legacy Indian format:
 *    - Early 1989 no-series: SS RR NNNN (e.g., MH011234, DL014567)
 *    - Pre-1989 3-letter series: LLL NNNN with valid state or legacy prefix (e.g., DEB1234, BMR4567, MYA5678, KLO4321)
 * 3. Bharat Series (BH) format (MoRTH 2021+):
 *    - YY BH NNNN XX where YY >= 21, NNNN is 0001-9999, XX is 1-2 letters excluding I and O (e.g., 22BH1234AA)
 *
 * Security / Data-Integrity Guarantees:
 * - Never silently strips illegal symbols to turn an invalid input into a valid one.
 * - Normalizes only whitespace and hyphens, converting letters to uppercase.
 */

export const VALID_INDIAN_STATE_CODES = new Set<string>([
  // 28 States
  "AP", "AR", "AS", "BR", "CG", "GA", "GJ", "HR", "HP", "JH",
  "KA", "KL", "MP", "MH", "MN", "ML", "MZ", "NL", "OD", "PB",
  "RJ", "SK", "TN", "TS", "TG", "TR", "UP", "UK", "WB",
  // 8 Union Territories
  "AN", "CH", "DD", "DN", "DL", "JK", "LA", "LD", "PY",
  // Pre-renaming state codes still valid on older registered vehicles
  "OR", // Odisha (legacy)
  "UA", // Uttarakhand (legacy)
]);

/** Historic pre-1989 2-letter regional RTO prefixes still found on vintage/legacy Indian vehicles. */
export const LEGACY_TWO_LETTER_PREFIXES = new Set<string>([
  "BM", "MR", // Bombay / Maharashtra
  "MY", "ME", "CA", "CN", // Mysore / Karnataka
  "DE", "DH", "DI", // Delhi
  "MD", "MS", "TM", // Madras / Tamil Nadu
  "HY", "AA", "AB", // Hyderabad / Andhra Pradesh
  "US", "UT", // Uttar Pradesh
  "PU", "PC", // Punjab
  "WM", // West Bengal
  "GB", "GT", // Gujarat
  "RA", // Rajasthan
]);

export type VehicleFormatType = "STANDARD" | "LEGACY" | "BHARAT_SERIES";

export interface VehicleValidationResult {
  valid: boolean;
  normalized: string;
  format?: VehicleFormatType;
  error?: string;
}

/**
 * Normalizes a vehicle registration number by trimming, removing spaces and hyphens,
 * and converting ASCII letters to uppercase. Does NOT strip invalid symbols.
 */
export function normalizeVehicleNumber(raw: string): string {
  return raw.trim().replace(/[\s-]+/g, "").toUpperCase();
}

/**
 * Validates an Indian vehicle registration number (Standard, Legacy, or Bharat Series)
 * and returns a clear, human-readable error message when invalid.
 */
export function validateVehicleRegistration(raw: string): VehicleValidationResult {
  if (!raw || !raw.trim()) {
    return {
      valid: false,
      normalized: "",
      error: "Vehicle registration number is required.",
    };
  }

  // Do not silently strip illegal characters to make an invalid string look valid
  if (/[^A-Za-z0-9\s-]/.test(raw)) {
    return {
      valid: false,
      normalized: raw.trim().toUpperCase(),
      error:
        "Registration number contains invalid characters. Only letters, digits, spaces, and hyphens are allowed.",
    };
  }

  const normalized = normalizeVehicleNumber(raw);

  if (normalized.length < 7) {
    return {
      valid: false,
      normalized,
      error:
        "Registration number is too short (missing characters). Expected formats like DL01AB1234, MH011234, DEB1234, or 22BH1234AA.",
    };
  }

  if (normalized.length > 11) {
    return {
      valid: false,
      normalized,
      error:
        "Registration number is too long. Expected formats like DL01AB1234 (standard), DEB1234 (legacy), or 22BH1234AA (Bharat Series).",
    };
  }

  // 1. Bharat Series (BH) format: starts with 2 digits + BH
  if (/^[0-9]{2}BH/.test(normalized)) {
    const bhMatch = /^([0-9]{2})BH([0-9]{4})([A-Z]{1,2})$/.exec(normalized);
    if (!bhMatch) {
      return {
        valid: false,
        normalized,
        error:
          "Invalid Bharat Series format. Expected YYBH####XX (e.g. 22BH1234AA: 2-digit year, BH, 4 digits, and 1–2 letters).",
      };
    }
    const year = Number(bhMatch[1]);
    const serial = bhMatch[2];
    const suffix = bhMatch[3];
    const maxAllowedYear = (new Date().getFullYear() % 100) + 2;

    if (year < 21 || year > maxAllowedYear) {
      return {
        valid: false,
        normalized,
        error: `Invalid Bharat Series year '${bhMatch[1]}'. Bharat Series registration started in 2021 (21–${maxAllowedYear}).`,
      };
    }
    if (serial === "0000") {
      return {
        valid: false,
        normalized,
        error: "Registration numeric section cannot be 0000.",
      };
    }
    if (/[IO]/.test(suffix)) {
      return {
        valid: false,
        normalized,
        error: "Bharat Series suffix letters cannot contain 'I' or 'O'.",
      };
    }
    return { valid: true, normalized, format: "BHARAT_SERIES" };
  }

  // Reject other digit-leading strings (non-BH)
  if (/^[0-9]/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error:
        "Invalid registration prefix. Standard/legacy numbers must start with a valid Indian state code (e.g. DL, MH, KA), or use Bharat Series (e.g. 22BH1234AA).",
    };
  }

  // Must start with at least 2 letters
  if (!/^[A-Z]{2}/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: "Registration number must begin with a 2-letter Indian state/UT code (e.g. DL, MH, KA).",
    };
  }

  const prefix2 = normalized.slice(0, 2);

  // 2. Legacy pre-1989 3-letter + 4-digit format (e.g., DEB1234, BMR4567, MYA5678, KLO4321)
  const legacy3Match = /^([A-Z]{3})([0-9]{4})$/.exec(normalized);
  if (legacy3Match) {
    const num = legacy3Match[2];
    if (!VALID_INDIAN_STATE_CODES.has(prefix2) && !LEGACY_TWO_LETTER_PREFIXES.has(prefix2)) {
      return {
        valid: false,
        normalized,
        error: `Invalid state or legacy RTO prefix '${prefix2}'. Use a valid Indian state/UT code (e.g. DL, MH, KA).`,
      };
    }
    if (num === "0000") {
      return {
        valid: false,
        normalized,
        error: "Registration numeric section cannot be 0000.",
      };
    }
    return { valid: true, normalized, format: "LEGACY" };
  }

  // All remaining formats require a valid Indian State/UT code
  if (!VALID_INDIAN_STATE_CODES.has(prefix2)) {
    return {
      valid: false,
      normalized,
      error: `Invalid Indian state/UT code '${prefix2}'. Expected a valid state/UT code (e.g. DL, MH, KA, TN, UP) or Bharat Series (e.g. 22BH1234AA).`,
    };
  }

  // 3. Legacy early-1989 no-series format: SS RR NNNN (e.g., MH011234, DL014567)
  const legacyNoSeriesMatch = /^([A-Z]{2})([0-9]{2})([0-9]{4})$/.exec(normalized);
  if (legacyNoSeriesMatch) {
    const rto = legacyNoSeriesMatch[2];
    const num = legacyNoSeriesMatch[3];
    if (rto === "00") {
      return {
        valid: false,
        normalized,
        error: "Invalid RTO district code '00'. District code must be between 01 and 99.",
      };
    }
    if (num === "0000") {
      return {
        valid: false,
        normalized,
        error: "Registration numeric section cannot be 0000.",
      };
    }
    return { valid: true, normalized, format: "LEGACY" };
  }

  // 4. Standard Indian format:
  //    - Most states: SS RR L{1,3} NNNN (2-digit RTO 01-99)
  //    - Delhi (DL): also permits 1-digit RTO 1-9 (e.g., DL4C4488, DL8CAF5030)
  const stdMatch = /^([A-Z]{2})([0-9]{1,2})([A-Z]{1,3})([0-9]{1,4})$/.exec(normalized);
  if (!stdMatch) {
    return {
      valid: false,
      normalized,
      error:
        "Invalid registration structure. Expected State (2 letters) + RTO (2 digits) + Series (1–3 letters) + Number (4 digits), e.g. DL01AB1234.",
    };
  }

  const [, state, rto, , digits] = stdMatch;

  if (rto.length === 1 && state !== "DL") {
    return {
      valid: false,
      normalized,
      error: `Invalid RTO district code '${rto}' for ${state}. District code must be 2 digits (01–99), e.g. ${state}0${rto}AB1234.`,
    };
  }

  if (rto === "0" || rto === "00") {
    return {
      valid: false,
      normalized,
      error: `Invalid RTO district code '${rto}'. District code cannot be zero.`,
    };
  }

  if (digits.length !== 4) {
    return {
      valid: false,
      normalized,
      error: `Registration numeric section '${digits}' must be 4 digits (e.g. 0001–9999).`,
    };
  }

  if (digits === "0000") {
    return {
      valid: false,
      normalized,
      error: "Registration numeric section cannot be 0000.",
    };
  }

  return { valid: true, normalized, format: "STANDARD" };
}

export function isValidVehicleNumber(raw: string): boolean {
  return validateVehicleRegistration(raw).valid;
}
