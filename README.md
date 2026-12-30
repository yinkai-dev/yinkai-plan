# Yinkai Plan · 余量计划与图书馆出征舱

一款围绕「**适度紧迫感 + 留有余量防破窗**」与「**去图书馆/人多的地方高效专注**」两大效率机制设计的轻游戏化每日计划 Web 应用，采用 **Apple × Anthropic 温润精密视觉风格**，支持 **GitHub Pages 0 元静态托管 + Supabase 0 元云数据库多端实时同步**。

## 核心能力

1. **余量护栏与 Apple 双环进度**
   - 默认保留 **20% 安全缓冲余量（80% 黄金满载标尺）**，实时预警过载与破窗风险。
   - 「核心必做（防破窗底线）」与「弹性加分（无愧疚余力池）」分层管理，支持昨日未完成一键带入与顺延。
2. **图书馆自习通行证 & 专注节奏舱**
   - 一键打卡学习阵地（图书馆 / 咖啡馆自习室 / 实验室 / 居家），记录具体位置与自习搭子。
   - 内置极简环形专注时钟（25m / 50m 番茄钟 & 正计时），结束后自动累计至对应任务。
3. **减少决策摩擦与前额叶保护（规划/执行解耦 + 默认协议）**
   - **今日第一物理动作 & 纯净执行态**：顶部支持一键切换「规划态 / 执行态」；执行态隐藏待办杂音，仅呈现第一物理动作、当前唯一核心工单与物理环境清场（手机离桌 / 关无关标签 / 窗口就位）。
   - **晚间 5 分钟交接**：收工前直接写好明天的第一物理动作、预排明日核心任务并完成清场检查，彻底剥离「规划者」与「执行者」。
   - **30 天周期默认协议 & 决策卡点扫描**：在「默认协议」页管理启动、饮食休息、环境隔离与低谷兜底协议，并随时捕获日常纠结小选择，一键升级为永久默认协议。
4. **防破窗护盾与 16 周热力图**
   - 连续 5 天守住底线自动锻造 1 枚防破窗护盾（上限 2 枚），偶发漏打卡时自动缓冲保住连胜。
   - 支持「计划守卫 / 图书馆出征」双视角热力图与 6 枚效率勋章。
5. **0 元云端账号与毫秒级实时同步（Supabase）**
   - **邮箱 + 密码登录**：台式机、图书馆笔记本、手机打开同一个网址登录即可无缝互通，以后也能分享给自习搭子各自注册使用（RLS 行级隐私隔离）。
   - **Realtime 实时推送 + Local-First 离线兜底**：另一台设备打卡后毫秒级自动同步；图书馆偶发断网时本地照常使用，恢复联网自动合并。

---

## 本地启动与测试

```bash
npm install
npm run dev      # 启动本地开发服务
npm test         # 运行核心算法与云同步单元测试
npm run build    # 构建生产包至 dist/
```

---

## 3 分钟免费上线指南（0 元免租服务器）

### 第一步：创建 0 元 Supabase 云数据库（只需做一次）
1. 访问 [supabase.com](https://supabase.com)，直接用 GitHub 账号免费登录，点击 **New Project** 创建一个免费项目（无需绑卡）。
2. 在左侧点击 **SQL Editor → New query**，复制并运行本项目 [supabase/schema.sql](supabase/schema.sql) 里的全部 SQL（自动建表、开启 RLS 隐私隔离、启用 Realtime 实时同步）。
3. *(推荐小技巧)* 在左侧 **Authentication → Providers → Email**，可关闭 `Confirm email`，这样你注册账号后不用翻邮件确认，直接秒登。
4. 在 **Project Settings → Data API / API Keys** 复制你的：
   - `Project URL`（形如 `https://xxxx.supabase.co`）
   - `anon / publishable key`

> 你现在就可以在本地 `npm run dev` 或预览页面右上角点击 **「连接 Supabase 云同步」** 填入这两个值，立刻体验登录和实时同步。

### 第二步：免费部署成通用公网网页（GitHub Pages）
1. 在 GitHub 创建一个公开仓库（例如 `yinkai-plan`），把本目录推送上去：
   ```bash
   git init
   git branch -M main
   git add .
   git commit -m "feat: yinkai plan with supabase realtime sync"
   git remote add origin https://github.com/<你的用户名>/yinkai-plan.git
   git push -u origin main
   ```
2. 在该 GitHub 仓库的 **Settings → Secrets and variables → Actions** 新增两个 Repository Secrets：
   - `VITE_SUPABASE_URL` = 你的 Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = 你的 Supabase Anon / Publishable Key
3. 在仓库 **Settings → Pages → Source** 选择 **GitHub Actions**。
4. 推送完成后，打开 `https://<你的用户名>.github.io/yinkai-plan/` —— **任何设备打开网页都无需再填任何配置，直接输入邮箱和密码登录即可毫秒级跨设备同步！**
