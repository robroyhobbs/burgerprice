import { register } from "node:module";

// node --test strips TypeScript but does not resolve the extensionless
// imports the Next app uses. Load the resolver before any test module.
register(new URL("./ts-resolve-hook.mjs", import.meta.url));
