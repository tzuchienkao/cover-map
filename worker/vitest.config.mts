import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
	plugins: [
		cloudflareTest({
			wrangler: { configPath: "./wrangler.jsonc" },
			// 測試使用假的 AI 回應，不連遠端服務，所以不需要登入 Cloudflare
			remoteBindings: false,
		}),
	],
});
