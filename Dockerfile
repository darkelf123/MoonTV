# ---- 第 1 阶段：安装依赖 ----
FROM node:20-alpine AS deps

# 启用 corepack 并激活 pnpm（Node20 默认提供 corepack）
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# 仅复制依赖清单，提高构建缓存利用率
COPY package.json pnpm-lock.yaml ./

# 安装所有依赖（含 devDependencies，后续会裁剪）
RUN pnpm install --frozen-lockfile

# ---- 第 2 阶段：构建项目 ----
FROM node:20-alpine AS builder
RUN corepack enable && corepack prepare pnpm@latest --activate
WORKDIR /app

# 复制依赖
COPY --from=deps /app/node_modules ./node_modules
# 复制全部源代码
COPY . .

# 在构建阶段也显式设置 DOCKER_ENV，
# 确保 Next.js 在编译时即选择 Node Runtime 而不是 Edge Runtime
RUN find ./src -type f \( -name "route.ts" -o -name "layout.tsx" -o -name "not-found.tsx" \) -print0 \
  | xargs -0 sed -i "s/export const runtime = 'edge';/export const runtime = 'nodejs';/g"
ENV DOCKER_ENV=true

# For Docker builds, force dynamic rendering to read runtime environment variables.
# layout.tsx 里可能已经手写了 `export const dynamic = 'force-dynamic'`，
# 再插一次会造成重复导出、TypeScript 编译失败，所以先检查再插。
RUN if ! grep -q "export const dynamic = 'force-dynamic';" src/app/layout.tsx; then \
      sed -i "/const inter = Inter({ subsets: \['latin'\] });/a export const dynamic = 'force-dynamic';" src/app/layout.tsx; \
    fi

# 生成生产构建
RUN pnpm run build

# 准备运行时配置文件：仓库里只有 config.example.json（占位符示例），
# 真实的 config.json 不入库（见 .gitignore）。
# 兼容两种情况：
#   - 构建上下文里有 config.json（本地开发 / 私有 fork）→ 用它
#   - 没有 → 退回示例，保证镜像一定能构建成功
# 用户部署时挂载自己的 config.json 覆盖镜像里的即可。
RUN if [ -f config.json ]; then \
      cp config.json .runtime-config.json; \
    else \
      cp config.example.json .runtime-config.json; \
    fi

# ---- 第 3 阶段：生成运行时镜像 ----
FROM node:20-alpine AS runner

# 创建非 root 用户
RUN addgroup -g 1001 -S nodejs && adduser -u 1001 -S nextjs -G nodejs

WORKDIR /app
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
ENV DOCKER_ENV=true

# 从构建器中复制 standalone 输出
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
# 从构建器中复制 scripts 目录
COPY --from=builder --chown=nextjs:nodejs /app/scripts ./scripts
# 从构建器中复制 start.js
COPY --from=builder --chown=nextjs:nodejs /app/start.js ./start.js
# 配置文件：builder 阶段已准备好 .runtime-config.json
COPY --from=builder --chown=nextjs:nodejs /app/.runtime-config.json ./config.json
# 从构建器中复制 public 和 .next/static 目录
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# 切换到非特权用户
USER nextjs

EXPOSE 3000

# 使用自定义启动脚本，先预加载配置再启动服务器
CMD ["node", "start.js"] 