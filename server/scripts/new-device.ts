// Makes an access token for one device. The token is shown once; the server keeps only its hash.
import { randomBytes } from "node:crypto";
import { hashToken } from "../src/app.ts";

const name = process.argv[2]?.trim();
if (!name) {
  process.stderr.write("Usage: npm run new-device -w server -- <device name>\n");
  process.exit(1);
}
const token = randomBytes(32).toString("base64url");
process.stdout.write(`Token: ${token}
Enter it in the extension's settings on "${name}". It is not shown again.

Add this device to DEVICES on the server. With no other device, the whole line is:
DEVICES=${JSON.stringify({ [name]: hashToken(token) })}
`);
