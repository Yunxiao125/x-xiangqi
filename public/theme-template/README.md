# 墨码书室 · 主题模板 (`ink-studio` 提取版)

本目录提取并整理了 `ink-studio`（含代码复习首页与科研平台）的完整视觉主题系统：**3 种暗夜魔法配色主题 + 3 种字体发光颜色（可独立叠加） + 4 种字体模式 + 星空迷雾背景 + 毛玻璃 UI 组件**，零前端构建依赖，直接打开或复制到新项目即可使用。

## 目录结构

```text
主题模版/
├── index.html          # 主题效果演示页 & 起步模板（可直接浏览器打开预览）
├── theme.css           # 完整主题样式表（字体声明、3 套配色变量、组件与响应式布局）
├── theme.js            # 主题/字体切换与持久化脚本（提供 window.InkTheme API）
├── favicon.png         # 站点图标
├── fonts/              # 4 套本地字体文件
│   ├── hp-brush.woff2  # 狂舞毛笔 (brush)
│   ├── hp-cn.woff2     # 魔法宋中文 (magic)
│   ├── hp-en.woff2     # 魔法英文与数字 (HP-En)
│   └── hp-xiaowei.woff2# 小魏体 (xiaowei)
└── README.md
```

## 三种配色主题 (`data-theme`)

| Key | 名称 | 主色调 | 说明 |
| :--- | :--- | :--- | :--- |
| `bombarda` | **爆破圣银**（默认） | `#cfdbe6` / `#12161a` | 银灰冷调、星空微粒点缀、柔和银雾光晕 |
| `patronus` | **守护神 · 冰蓝** | `#60d0f2` / `#050b12` | 深海极光蓝、高对比霓虹发光标题 |
| `obsidian` | **暗夜墨黑 · 羊皮纸金** | `#d6caa2` / `#070b10` | 沉稳墨黑底、暖调羊皮纸鎏金光泽 |

## 四种字体模式 (`data-font`)

| Key | 名称 | 字体栈说明 |
| :--- | :--- | :--- |
| `brush` | **狂舞毛笔**（默认） | 英文数字 `HP-En` + 中文 `HP-Brush`（毛笔手写风） |
| `magic` | **魔法宋** | 英文数字 `HP-En` + 中文 `HP-Cn`（古典魔法衬线风） |
| `xiaowei` | **小魏体** | 英文数字 `HP-En` + 中文 `HP-Xiaowei`（清秀碑体风） |
| `song` | **宋体** | 系统宋体（`SimSun` / `Songti SC` / `Noto Serif CJK SC`） |

## 三种字体颜色 (`data-fcolor`，独立于主题叠加)

只覆盖标题发光变量（`--title-core` / `--title-shadow` / `--h2-color` / `--h2-shadow`），不改动背景与正文配色，可与任意主题自由组合；缺省或 `auto` 时跟随当前主题。

| Key | 名称 | 发光色调 | 说明 |
| :--- | :--- | :--- | :--- |
| `auto` | **跟随主题**（默认） | — | 不设置 `data-fcolor`，标题发光随主题变化 |
| `gold` | **暗夜墨黑金晕** | `#d6caa2` / `#f0e2b6` | 暗核金字双层幽光，沉稳鎏金 |
| `ice` | **守护神暗黑冰蓝** | `#60d0f2` / `#9eebff` | 深海冰蓝高亮霓虹发光 |
| `silver` | **爆破圣银星尘** | `#cfdbe6` / `#f4f7fa` | 银白星尘冷调辉光 |

另外，任意元素加上 `class="fcolor-scope"` 与 `data-fcolor="gold|ice|silver"` 可让局部区域固定展示某种字色（见 `index.html` 的预览卡片与 `.fcolor-card` 组件）。

## 新项目快速使用

1. 将 `theme.css`、`theme.js` 与 `fonts/` 复制到新项目的静态资源目录。
2. 在 HTML 中引入 `./theme.css` 与 `./theme.js`。
3. 任意按钮添加以下属性即可自动绑定切换行为（无需额外写事件）：
   - `data-set-theme="bombarda" | "patronus" | "obsidian"`：切换配色主题
   - `data-set-fcolor="auto" | "gold" | "ice" | "silver"`：切换字体发光颜色
   - `data-set-font="brush" | "magic" | "xiaowei" | "song"`：切换指定字体
   - `data-cycle-font` / `data-cycle-fcolor`：在字体 / 字色间循环切换
   - `data-font-label` / `data-fcolor-label` / `data-theme-label`：自动同步显示当前字体、字色或主题名称
4. 如需在 JS 中主动控制，可调用全局对象 `window.InkTheme`：
   - `InkTheme.setTheme('patronus')`
   - `InkTheme.setFcolor('ice')`
   - `InkTheme.setFont('xiaowei')`
   - `InkTheme.cycleFont()` / `InkTheme.cycleTheme()` / `InkTheme.cycleFcolor()`
