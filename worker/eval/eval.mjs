import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER_DIR = path.resolve(__dirname, "..");

const VALID_IDS = new Set([
  "long_term_care",
  "critical_illness",
  "cancer",
  "medical_expense",
  "hospital_daily",
  "accident_medical",
  "accident_disability",
  "life",
]);

function loadPasscode() {
  if (process.env.ADMIN_PASSCODE) return process.env.ADMIN_PASSCODE;
  const devVarsPath = path.join(WORKER_DIR, ".dev.vars");
  if (!fs.existsSync(devVarsPath)) return "";
  const content = fs.readFileSync(devVarsPath, "utf8");
  const match = content.match(/^ADMIN_PASSCODE\s*=\s*(.+)$/m);
  return match ? match[1].trim().replace(/^["']|["']$/g, "") : "";
}

function imageToDataUrl(imgPath) {
  const absPath = path.isAbsolute(imgPath)
    ? imgPath
    : path.resolve(__dirname, imgPath);
  const ext = path.extname(absPath).toLowerCase();
  const mime =
    ext === ".jpg" || ext === ".jpeg"
      ? "image/jpeg"
      : ext === ".webp"
        ? "image/webp"
        : "image/png";
  const b64 = fs.readFileSync(absPath).toString("base64");
  return `data:${mime};base64,${b64}`;
}

async function runEval() {
  const casesFile = process.argv[2]
    ? path.resolve(process.cwd(), process.argv[2])
    : path.join(__dirname, "cases.json");

  if (!fs.existsSync(casesFile)) {
    console.error(`找不到測試設定檔：${casesFile}`);
    console.error("請先複製 cases.example.json 為 cases.json 並填入你的截圖路徑。");
    process.exit(1);
  }

  const workerUrl = process.env.WORKER_URL || "http://localhost:8787";
  const passcode = loadPasscode();
  if (!passcode) {
    console.error("找不到 ADMIN_PASSCODE，請確認 worker/.dev.vars 已設定。");
    process.exit(1);
  }

  const cases = JSON.parse(fs.readFileSync(casesFile, "utf8"));
  let schemaPassCount = 0;
  let totalExpectedFields = 0;
  let matchedRecallCount = 0;
  let matchedValueCount = 0;
  let totalAbsentFields = 0;
  let absentOkCount = 0;

  console.log(`\n開始執行解析準確率評估（共 ${cases.length} 組測試，目標：${workerUrl}）\n`);

  for (let i = 0; i < cases.length; i++) {
    const tc = cases[i];
    const imageUrls = tc.images.map(imageToDataUrl);

    const start = Date.now();
    let res, data;
    try {
      res = await fetch(workerUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Passcode": passcode,
        },
        body: JSON.stringify({ images: imageUrls }),
      });
      data = await res.json();
    } catch (err) {
      console.log(`❌ [${tc.name}] 連線失敗：${err.message}`);
      continue;
    }
    const elapsedMs = Date.now() - start;

    const blocks = Array.isArray(data?.blocks) ? data.blocks : null;
    const isSchemaValid =
      res.ok &&
      blocks !== null &&
      blocks.every(
        (b) =>
          VALID_IDS.has(b?.id) &&
          typeof b?.uncertain === "boolean" &&
          Array.isArray(b?.items) &&
          b.items.every((it) => typeof it?.amount === "number")
      );

    if (isSchemaValid) schemaPassCount++;

    console.log(
      `${isSchemaValid ? "✅" : "❌"} [${tc.name}] HTTP ${res.status} (${elapsedMs}ms) | Schema: ${isSchemaValid ? "PASS" : "FAIL"}`
    );

    if (!blocks) {
      console.log(`   錯誤細節：${JSON.stringify(data).slice(0, 200)}`);
      continue;
    }

    // 總額由明細加總（W1）；同一張截圖不會同時是總覽頁與明細頁，所以不需要去重
    const sumOf = (b) => Math.round(b.items.reduce((n, it) => n + (Number(it.amount) || 0), 0) * 100) / 100;
    const blockById = new Map(blocks.map((b) => [b.id, b]));
    const showItems = (b) => {
      for (const it of b.items) console.log(`       · ${it.name || "（沒有名稱）"}｜${it.raw_text || "（沒有原文）"}｜${it.amount}`);
    };
    for (const exp of tc.expected || []) {
      // absent：截圖上沒有這項保障，出現就算誤抓
      if (exp.absent) {
        totalAbsentFields++;
        const extra = blockById.get(exp.id);
        if (!extra) {
          absentOkCount++;
          console.log(`   - ✔ [${exp.id}] 沒有出現，正確`);
        } else {
          console.log(`   - ⚠ 誤抓 [${exp.id}] 實際=${sumOf(extra)}${extra.uncertain ? " (uncertain)" : ""} / 不該出現`);
          showItems(extra);
        }
        continue;
      }
      totalExpectedFields++;
      const actual = blockById.get(exp.id);
      if (!actual) {
        console.log(`   - 漏抓欄位 [${exp.id}] (預期 ≈ ${exp.value})`);
        continue;
      }
      matchedRecallCount++;

      const actualValue = sumOf(actual);
      const diff = Math.abs(actualValue - exp.value);
      const tolerance = exp.tolerance ?? 0.5;
      const valueOk =
        diff <= tolerance || (exp.allowUncertain && actual.uncertain === true);

      if (valueOk) matchedValueCount++;
      console.log(
        `   - ${valueOk ? "✔" : "⚠"} [${exp.id}] 實際=${actualValue}${actual.uncertain ? " (uncertain)" : ""} / 預期=${exp.value}`
      );
      if (!valueOk) showItems(actual);
    }

    // 預期裡沒寫到的分類只列出來，不計分
    const listed = new Set((tc.expected || []).map((e) => e.id));
    for (const b of blocks.filter((b) => !listed.has(b.id))) {
      console.log(`   - ℹ 另外抓到 [${b.id}] 實際=${sumOf(b)}${b.uncertain ? " (uncertain)" : ""}（未計分）`);
      showItems(b);
    }

    if (i < cases.length - 1) {
      await new Promise((r) => setTimeout(r, 1200));
    }
  }

  console.log("\n=== 評估總結 ===");
  console.log(`Schema 通過率：${schemaPassCount}/${cases.length} (${((schemaPassCount / cases.length) * 100).toFixed(0)}%)`);
  if (totalExpectedFields > 0) {
    console.log(`欄位召回率 (Recall)：${matchedRecallCount}/${totalExpectedFields} (${((matchedRecallCount / totalExpectedFields) * 100).toFixed(0)}%)`);
    console.log(`數值/狀態準確率：${matchedValueCount}/${totalExpectedFields} (${((matchedValueCount / totalExpectedFields) * 100).toFixed(0)}%)`);
  }
  if (totalAbsentFields > 0) {
    console.log(`沒有誤抓：${absentOkCount}/${totalAbsentFields} (${((absentOkCount / totalAbsentFields) * 100).toFixed(0)}%)`);
  }
  console.log("");
}

runEval();
