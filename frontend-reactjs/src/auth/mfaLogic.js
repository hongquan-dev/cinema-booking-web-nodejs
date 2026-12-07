// OWASP A07-9: pure helpers for TOTP two-factor authentication (login step 2, admin profile setup).

export const MFA_REQUIRED = "MFA_REQUIRED";
export const MFA_SETUP_REQUIRED = "MFA_SETUP_REQUIRED";
export const MFA_UNAVAILABLE = "MFA_UNAVAILABLE";
export const ADMIN_PROFILE_PATH = "/admin/profile";
// Query flag shown as a notice on the admin profile page after a 403 MFA_SETUP_REQUIRED redirect
export const MFA_SETUP_QUERY = "mfa=required";
export const MFA_SETUP_REDIRECT = `${ADMIN_PROFILE_PATH}?${MFA_SETUP_QUERY}`;

// Login outcomes, used by LogIn.jsx to choose what to show
export const LOGIN_MFA_REQUIRED = "mfa_required";
export const LOGIN_LOCKED = "locked";
export const LOGIN_INVALID = "invalid";
export const LOGIN_NETWORK = "network";
export const LOGIN_ERROR = "error";

// Spaces/dashes the user may type ("123 456") are dropped
export function normalizeOtp(code) {
  return typeof code === "string" ? code.replace(/[\s-]/g, "") : "";
}

// True for exactly six digits (after normalizeOtp)
export function isValidOtpCode(code) {
  return /^\d{6}$/.test(normalizeOtp(code));
}

const codeOf = (error) => {
  const code = error?.response?.data?.code;
  return typeof code === "string" ? code : null;
};

// Classifies a failed POST /api/auth/login
export function classifyLoginError(error) {
  const status = error?.response?.status;
  if (!status) return error?.request ? LOGIN_NETWORK : LOGIN_ERROR;
  if (status === 401 && codeOf(error) === MFA_REQUIRED) return LOGIN_MFA_REQUIRED;
  if (status === 429) return LOGIN_LOCKED;
  if (status === 401 || status === 400) return LOGIN_INVALID;
  return LOGIN_ERROR;
}

// Login request body: otp only when the second step is shown
export function buildLoginPayload({ username, password, rememberMe }, otp) {
  const body = { username, password, rememberMe: rememberMe === true };
  const code = normalizeOtp(otp);
  if (code) body.otp = code;
  return body;
}

// 403 {code: "MFA_SETUP_REQUIRED"}: an admin must enable MFA before using /api/admin/**
export function isMfaSetupRequired(error) {
  return error?.response?.status === 403 && codeOf(error) === MFA_SETUP_REQUIRED;
}

// Where to send the browser for a 403 MFA_SETUP_REQUIRED (null = already there, avoid a reload loop)
export function mfaSetupRedirectTarget(currentPath) {
  return currentPath === ADMIN_PROFILE_PATH ? null : MFA_SETUP_REDIRECT;
}

// True when the admin profile page was opened by that redirect
export function cameFromMfaRedirect(search) {
  return typeof search === "string" && new URLSearchParams(search).get("mfa") === "required";
}
