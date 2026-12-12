# PCB Lead Intelligence —— Web 前端镜像（Vue 3 + Vite 构建产物 + Nginx 托管）
#
# 构建：docker build -t pcb-web:<git-sha> front-vue
#
# 前端只做静态资源，运行时没有任何 Node 进程：构建阶段产出 dist/，
# 运行阶段由 Nginx 托管并同源反代 /api/v1 到 Java 服务。
# 同源是硬约束（D-M1-27）：浏览器请求与页面同 Origin，
# refresh cookie 才能用 Path=/api/v1/auth + SameSite=Strict。

FROM node:22-alpine AS build

WORKDIR /workspace

# 先只复制依赖清单，锁文件不变时复用缓存层。
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN corepack enable \
    && pnpm install --frozen-lockfile

COPY . .

# 生产构建：VITE_API_BASE_URL=/api/v1、VITE_USE_MOCK=false 来自 .env.production。
# 显式再传一次，避免 .env.production 被人改掉时镜像悄悄带着 Mock 或绝对地址上线。
# build:only 跳过 vue-tsc——类型检查已在 CI（pnpm typecheck）与 Q-28 扫描里做，
# 镜像构建只负责产出产物，类型错误不该拖慢发布链路。
ENV VITE_API_BASE_URL=/api/v1 \
    VITE_USE_MOCK=false
RUN pnpm run build:only \
    && test -f dist/index.html

FROM nginx:1.27-alpine AS runtime

ARG GIT_SHA=unknown
LABEL org.opencontainers.image.title="pcb-lead-intelligence-web" \
      org.opencontainers.image.description="PCB Lead Intelligence web UI served by Nginx with same-origin /api/v1 proxy" \
      org.opencontainers.image.revision="${GIT_SHA}" \
      org.opencontainers.image.base.name="nginx:1.27-alpine"

# 站点配置在仓库内维护（deploy/nginx/default.conf），镜像不自带第二份。
RUN rm -f /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/dist /usr/share/nginx/html

EXPOSE 80

# nginx 官方镜像的 entrypoint 会处理 /docker-entrypoint.d/ 并前台运行。
