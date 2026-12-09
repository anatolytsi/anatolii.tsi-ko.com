// One place for the end-to-end settings, shared by the server script and the specs. The password is a throw-away
// value for the sample database only.
const port = Number(process.env.E2E_PORT || 3100);

export const E2E = {
  port,
  baseURL: `http://127.0.0.1:${port}`,
  mongoUri: process.env.E2E_MONGO_URI || 'mongodb://127.0.0.1:27017',
  db: process.env.E2E_DB || 'resume_e2e',
  username: 'e2e-admin',
  password: 'e2e-password-sample-only',
};
