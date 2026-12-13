// Creates a local test account: node seed.ts
import { writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { signup } from "./lib/auth.ts";
import { get } from "./lib/db.ts";

const email = "test@local.test";
if (get("SELECT 1 FROM users WHERE email=?", email)) {
  console.log("Test account already exists, see test-login.txt");
} else {
  const password = randomBytes(6).toString("hex");
  signup(email, password, "Test User");
  writeFileSync("test-login.txt", `Email: ${email}\nPassword: ${password}\n`);
  console.log("Created, see test-login.txt. Users now:", get("SELECT count(*) n FROM users")!.n);
}
