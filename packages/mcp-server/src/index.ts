#!/usr/bin/env node
import { parseArgs } from "node:util";
import { startServer } from "./server.js";
import { install } from "./install.js";

const { values } = parseArgs({
  options: {
    install: { type: "boolean", default: false },
  },
  strict: false,
});

if (values.install) {
  await install();
} else {
  await startServer();
}
