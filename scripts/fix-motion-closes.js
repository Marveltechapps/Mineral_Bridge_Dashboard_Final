const fs = require("fs");
const p = require("path").join(__dirname, "../src/components/admin/UserManagement.tsx");
let s = fs.readFileSync(p, "utf8");

// Tab panels: </div> before )} at 18-space indent should be </motion.div>
s = s.replace(/(\n {20})<\/div>(\n {18}\)\})/g, "$1</motion.div>$2");

fs.writeFileSync(p, s);
console.log("fixed tab motion closes");
