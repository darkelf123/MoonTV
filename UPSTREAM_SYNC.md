# 手动同步上游

本仓库与上游已经**分成两条独立的产品线**，不再使用自动同步 workflow。
本文说明为什么，以及以后想同步上游时该怎么做。

## 为什么不用自动同步

### 上游谱系

```
MoonTechLab/LunaTV (11k★) ──2025-08-12 起点 8b9be4b──┬─► stardm0/MoonTV (1k★, 377 commits, 活跃)
                                                          │
本仓库 main (543 commits, 起点 5616228 / 2025-06-17) ───┘
  = shinya 的旧 MoonTV 线（358 个 shinya 的 commit）
```

本仓库的历史始于 2025-06-17，早于 LunaTV 约两个月 —— 两者是**平行产品线**。

### 实测结论（2026-12-07 验证）

| 检查 | 结果 |
|---|---|
| `git merge-base main <upstream>` | **空** —— 无共同祖先 |
| `git pull --no-edit upstream main` | **exit 128**，`refusing to merge unrelated histories` |
| `git merge --allow-unrelated-histories` | **40+ 文件全部 `add/add` 冲突**，无法自动合并 |
| merge 后 `config.json` 是否进 index | **会** —— `.gitignore` 管不住已被 git 跟踪的文件 |

最后一条是关键：上游 `stardm0/MoonTV` 的 `config.json` 有 10 个源，一旦被 merge 进来
就会进入 git index，下次 push 就会把播放源配置公开出去。

自动同步 action（`aormsby/Fork-Sync-With-Upstream-action`）基于
`git pull --no-edit upstream <branch>` 做 merge，不支持排除文件，
也没有冲突后的兜底 —— 对我们这种无共同祖先的情况，它只会失败或造成更糟的结果。

## 现在怎么手动同步

用 GitHub 的 compare 界面，它有专门的冲突处理 UI：

1. 打开 `https://github.com/darkelf123/MoonTV/compare/main...stardm0:MoonTV:main`
   （或 `https://github.com/stardm0/MoonTV/compare/main...darkelf123:MoonTV:main`）
2. 浏览上游的改动，挑需要的
3. 用 **Create pull request** 发起 PR —— GitHub 会用其三方合并工具处理冲突
4. **合并前务必检查**：合并结果里如果出现了 `config.json`，必须删掉

### 合并后的必做检查

```bash
# 1. config.json 不该出现在 index 里
git ls-files | grep -x "config.json" && echo "❌ 必须 git rm --cached config.json"

# 2. 构建要能过
pnpm install && pnpm build

# 3. 测试要全绿
pnpm test
```

## 本 fork 与上游的差异

我们不是「原版 MoonTV + 几个补丁」，产品定位已经分化：

- **服务端**：精确直取（`/api/play-target`）、渐进式播放、毫秒级搜索超时、配置读取缓存
- **配置**：真实播放源配置已移出仓库，改用 `config.example.json` + 数据库运行时配置
- **客户端**：配套原生 TV 客户端 [darkelf123/OrionTV](https://github.com/darkelf123/OrionTV)，
  共享源排序口径与播放记录

详见 [`fork-docs/FORK_NOTES.md`](fork-docs/FORK_NOTES.md)。

## 相关仓库

| 仓库 | 说明 |
|---|---|
| `stardm0/MoonTV` | 当前活跃的上游（MIT） |
| `MoonTechLab/LunaTV` | 11066★，与 stardm0 同起点，CC BY-NC-SA |
| `senshinya/MoonTV` | 已停更，仓库仅剩一个 README 指向 LunaTV |
| `samqin123/MoonTV` | 已 404（GitHub 记录的 fork parent 已失效） |
