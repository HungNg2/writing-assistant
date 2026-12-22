// Compares the AIs in .env on the same cases. Without --yes it only says how many calls it would make.
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { z } from "zod";
import { correct, lookup, rewrite } from "../src/assistant.ts";
import { loadConfig } from "../src/config.ts";
import { CORRECT, LOOKUP, rewritePrompt } from "../src/prompts.ts";
import { type AiProvider, createProvider, ProviderError } from "../src/providers.ts";
import { type Case, CasesSchema, hasContext, judge, type Run, summarize, toRequest, withoutContext } from "./judge.ts";

const here = new URL(".", import.meta.url);
const mine = new URL("private/", here);
const print = (text = "") => process.stdout.write(`${text}\n`);
const read = async (url: URL) => CasesSchema.parse(JSON.parse(await readFile(url, "utf8")));

const config = loadConfig(process.env);
const prices = z.record(z.string(), z.tuple([z.number(), z.number()])).parse(JSON.parse(process.env.EVAL_PRICES || "{}"));
const ownFiles = (await readdir(mine).catch(() => [])).filter((name) => name.endsWith(".json"));
const cases = [await read(new URL("cases.json", here)), ...(await Promise.all(ownFiles.map((name) => read(new URL(name, mine)))))].flat();
const jobs = cases.flatMap((one) => [
  { one, context: true },
  ...(hasContext(one) && !one.needsContext ? [{ one: withoutContext(one), context: false }] : []),
]);

/** Three characters to a token is on the safe side for German. The answer is a guess that leaves room for thinking. */
const TOKENS_OUT = 500;
const promptOf = (one: Case) => (one.action === "lookup" ? LOOKUP : one.action === "correct" ? CORRECT : rewritePrompt(one.tone ?? "natural"));
const tokensIn = jobs.reduce((sum, { one }) => sum + (promptOf(one).length + one.before.length + one.target.length + one.after.length + 1500) / 3, 0);

print(`${cases.length} câu (${ownFiles.length} file riêng), ${jobs.length} lượt gọi cho mỗi AI.`);
for (const { id, label, model } of config.providers) {
  const price = prices[id];
  const cost = price && (tokensIn * price[0] + jobs.length * TOKENS_OUT * price[1]) / 1e6;
  print(`- ${label} (${model}): ${cost === undefined ? "chưa có giá trong EVAL_PRICES" : `khoảng ${cost.toFixed(3)} USD`}`);
}
if (!process.argv.includes("--yes")) {
  print("\nChưa gọi AI nào. Chạy thật: npm run eval -w server -- --yes");
  process.exit();
}

const details: string[] = [];
async function run(ai: AiProvider, id: string): Promise<Run[]> {
  const runs: Run[] = [];
  // One after the other, so that the times are what a user would see.
  for (const { one, context } of jobs) {
    const started = performance.now();
    let problems: string[];
    let usage = { input: 0, output: 0 };
    let value: unknown;
    try {
      const reply = await answer(ai, one, id);
      ({ usage, value } = reply);
      problems = judge(one, reply.value);
    } catch (error) {
      if (!(error instanceof ProviderError)) throw error;
      problems = [`error: ${error.code}`];
      if (error.code === "provider_key") {
        print(`${id}: API key bị từ chối, bỏ qua AI này.`);
        return [];
      }
    }
    runs.push({ ai: id, context, ok: problems.length === 0, ms: Math.round(performance.now() - started), ...usage });
    if (problems.length > 0) {
      const name = `${id} · ${one.id}${context ? "" : " (không ngữ cảnh)"}`;
      print(`✗ ${name}: ${problems.join("; ")}`);
      details.push(`### ${name}\n\n- ${problems.join("\n- ")}\n\n\`\`\`json\n${JSON.stringify({ target: one.target, value }, null, 2)}\n\`\`\`\n`);
    }
  }
  return runs;
}
function answer(ai: AiProvider, one: Case, id: string) {
  const signal = AbortSignal.timeout(20_000);
  const request = toRequest(one, id);
  if (request.action === "lookup") return lookup(ai, request.body, signal);
  if (request.action === "rewrite") return rewrite(ai, request.body, signal);
  return correct(ai, request.body, signal);
}

const runs = (await Promise.all(config.providers.map((provider) => run(createProvider(provider), provider.id)))).flat();
const modelOf = new Map(config.providers.map(({ id, model }) => [id, model]));
const table = [
  "| AI | Model | Ngữ cảnh | Đạt | Thời gian giữa | Chậm nhất | USD cho 1.000 lượt |",
  "|---|---|---|---|---|---|---|",
  ...summarize(runs, prices).map(({ ai, context, passed, total, medianMs, slowestMs, costPer1000 }) =>
    `| ${ai} | ${modelOf.get(ai)} | ${context ? "Có" : "Không"} | ${passed}/${total} | ${(medianMs / 1000).toFixed(1)} s | ${(slowestMs / 1000).toFixed(1)} s | ${costPer1000?.toFixed(2) ?? "?"} |`),
].join("\n");
print(`\n${table}`);

// The details quote the sentences, so they stay in the folder that git ignores.
await mkdir(mine, { recursive: true });
await writeFile(new URL("ket-qua.md", mine), `${table}\n\n${details.join("\n")}`);
print("\nChi tiết các câu không đạt: server/eval/private/ket-qua.md");
