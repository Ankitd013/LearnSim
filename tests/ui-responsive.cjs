/** Responsive and accessibility checks use the same isolated browser harness. */
"use strict";
process.argv.push("--responsive-only");
require("./guided-browser.cjs");
