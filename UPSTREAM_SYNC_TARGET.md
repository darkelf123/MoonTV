# 上游同步目标

本仓库已从 `senshinya/MoonTV`（2025-08-15 停更，仓库已删）迁移到
`stardm0/MoonTV`（MIT 许可，2026-12-01 仍在更新）。

## 当前状态

- `.github/workflows/sync.yml` —— **旧版**，仍指向已停更的 `senshinya/MoonTV`，每 6 小时失败一次。
- 需要的新同步配置已存在于上游 `Stardm0/MoonTV` 的 `.github/workflows/upstream-sync.yml`，
  其中 `upstream_sync_repo: stardm0/MoonTV`。

## 为什么还没换掉

修改 `.github/workflows/` 下的文件需要 GitHub PAT 带 `workflow` scope。
当前使用的 token 只有 `repo` scope，GitHub 会拒绝：

```
refusing to allow a Personal Access Token to create or update workflow
`.github/workflows/ci.yml` without `workflow` scope
```

`contents API PUT` 和 `git data API`（create_blob → create_tree）同样被拒（404）。

## 怎么修

**方案 A（推荐）**：给 PAT 加 `workflow` scope，然后：

```bash
git checkout stardm0/MoonTV -- .github/workflows/upstream-sync.yml
git rm .github/workflows/sync.yml
git commit -m "fix(sync): replace stale senshinya/MoonTV sync with stardm0/MoonTV"
git push
```

**方案 B**：直接在 GitHub 网页上编辑 `.github/workflows/sync.yml`，
把 `upstream_sync_repo: senshinya/MoonTV` 改成 `upstream_sync_repo: stardm0/MoonTV`，
再删掉 `sync.yml`、新增 `upstream-sync.yml`（从上游仓库复制）。

**方案 C（最省事）**：仓库里已备好成品文件 `.github/upstream-sync.yml`，
内容与上游一致且 `upstream_sync_repo` 已是 `stardm0/MoonTV`。
在 GitHub 网页上把它改名移到 `.github/workflows/upstream-sync.yml` 即可，
再删掉旧的 `sync.yml`。

## 旧 sync.yml 的影响

旧 `sync.yml` 会持续失败，但**不影响 Vercel 部署** —— Vercel 是独立的 GitHub App，
不依赖 GitHub Actions 的结果。它只会污染 Actions 面板。
