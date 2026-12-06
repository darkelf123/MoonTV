#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-var-requires */

const fs = require("fs");
const path = require("path");

// 读取 config.json 文件路径
// config.json 是**本机实际使用的播放源配置**，不纳入版本管理（见 .gitignore）。
// config.example.json 是给访客看的格式示例，随仓库公开。
const configPath = path.join(process.cwd(), "config.json");
const examplePath = path.join(process.cwd(), "config.example.json");
const outputPath = path.join(process.cwd(), "src/lib/runtime.ts");

try {
  /** @type {Record<string, any>} */
  let config = {};

  if (fs.existsSync(configPath)) {
    // 有 config.json 就读取
    const configContent = fs.readFileSync(configPath, "utf-8");
    try {
      config = JSON.parse(configContent);
    } catch (err) {
      console.error("解析 config.json 失败");
    }
  } else if (fs.existsSync(examplePath)) {
    // 没有本地 config.json 时，退回示例配置。
    // 这样部署环境（仓库里没有真实源）也能正常构建，
    // 而运行时在非 localstorage 模式下会以数据库里的管理员配置为准。
    console.warn("⚠️ 未找到 config.json，使用 config.example.json 作为构建期默认值");
    const exampleContent = fs.readFileSync(examplePath, "utf-8");
    try {
      config = JSON.parse(exampleContent);
    } catch (err) {
      console.error("解析 config.example.json 失败");
    }
  } else {
    console.warn("⚠️ 未找到 config.json 也没有 config.example.json");
  }

  // 生成 TypeScript 代码
  const tsContent = `// 该文件由 scripts/generate-runtime.js 自动生成，请勿手动修改
/* eslint-disable */

export default ${JSON.stringify(config, null, 2)};
`;

  // 确保目录存在
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  // 写入文件
  fs.writeFileSync(outputPath, tsContent, "utf-8");
  console.log("✅ runtime.ts 文件生成成功");
} catch (error) {
  console.error("❌ 生成 runtime.ts 文件失败:", error.message);
  process.exit(1);
}
