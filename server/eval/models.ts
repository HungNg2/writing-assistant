// Lists the model names that each AI in .env offers, to fill in PROVIDERS.
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { loadConfig } from "../src/config.ts";

const print = (text: string) => process.stdout.write(`${text}\n`);

for (const { label, kind, key, baseUrl } of loadConfig(process.env).providers) {
  const options = { apiKey: key, logLevel: "off", maxRetries: 0, ...(baseUrl && { baseURL: baseUrl }) } as const;
  print(`\n${label}`);
  try {
    const models = kind === "claude" ? new Anthropic({ ...options, authToken: null }).models.list() : new OpenAI(options).models.list();
    for await (const { id } of models) print(`- ${id.replace(/^models\//, "")}`);
  } catch (error) {
    // Only the number: the message of an SDK may quote the request.
    const status = (error as { status?: number }).status;
    print(status ? `Không đọc được danh sách (HTTP ${status}). Kiểm tra lại API key.` : "Không kết nối được.");
  }
}
