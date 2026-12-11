export const E2E_PORT = Number(process.env.E2E_PORT) || 3195;
export const E2E_URL = `http://localhost:${E2E_PORT}`;
export const E2E_HOST_CODE = 'e2e';
/** Set by the global setup: the fake Gemini the server talks to. */
export const GEMINI_URL_VARIABLE = 'E2E_GEMINI_URL';
