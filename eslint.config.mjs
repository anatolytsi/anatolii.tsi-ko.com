import nextVitals from "eslint-config-next/core-web-vitals";

// React Compiler rules added by eslint-config-next 16 flag existing component
// patterns. Kept as warnings until those components are reworked.
const compilerRulesAsWarnings = {
  "react-hooks/set-state-in-effect": "warn",
  "react-hooks/refs": "warn",
  "react-hooks/immutability": "warn",
};

export default [
  { ignores: [".next/**", "node_modules/**", "uploads/**", "data/**"] },
  ...nextVitals.map((config) =>
    config.plugins?.["react-hooks"]
      ? { ...config, rules: { ...config.rules, ...compilerRulesAsWarnings } }
      : config,
  ),
];
