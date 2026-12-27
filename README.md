# x象棋

本地完全解锁的中国象棋 & 揭棋 AI 桌面应用（基于 **React 19 + TypeScript + Vite 8 + Electron 45**），内置双顶级原生 NNUE 引擎与「墨码书室」多主题视觉系统，离线开箱即用。

## 核心特性

- **顶级象棋原生引擎**：内置 `Pikafish 2026-09-06`（Linux / Windows / macOS / Android 通用版 + NNUE）及浏览器 `Pikafish WASM` 备选引擎。
- **顶级揭棋原生引擎**：内置当前开源冠军 **`AB-JChess 2.1（2026-12-15 大网络 NNUE）`**（C++20 Star1/ChanceMix 概率节点搜索 + HNN W=768 + JQT1 威胁特征），支持 `/ws/jieqi-uci` 实时流式分析、AI 执红/执黑、立即出着与 `searchmoves` 换着。
- **完整揭棋功能**：10 键分析工具栏、随机/手动揭子浮层选子器、棋子计数（未知 + 吃子）、揭棋编辑模式与暗子池、`#/jieqi/play` 面对面对弈模式。
- **马善政毛笔楷书棋子**：内嵌 `MaShanZheng-Regular.ttf`，统一简体棋字（`帅 仕 相 马 车 炮 兵` / `将 士 象 马 车 炮 卒`）与河界 `x象棋`，32 枚棋子立体烤漆质感，0 宋体回退。
- **墨码书室多主题系统**：内置 `爆破圣银`、`守护神·冰蓝`、`暗夜墨黑·羊皮纸金` 3 套暗夜魔法主题、2 套经典浅/深色模式、5 种显示字体与 4 种标题发光字色；另含 12 套棋盘主题与 8 套棋子主题。
- **全套棋谱与训练工具**：人机对弈、棋谱库（12 位棋手、ECCO 34 个细分代码、10 部古谱、5 组排局、15 盘校验示范局）、12 道绝杀验证题库、错题本、局势曲线、双人棋钟、瑞士制比赛编排与 PGN/XQG/XQF/东萍格式导入导出。

## 桌面安装包构建

```bash
npm install
npm run electron:win     # 生成 Windows NSIS 安装包 + 单文件便携版
npm run electron:linux   # 生成 Linux AppImage
```

## 绿色便携启动（无需 `npm install`）

- Windows：双击运行 `start.bat`
- Linux / macOS：运行 `./start.sh`

## 致谢与许可

- [Pikafish](https://github.com/official-pikafish/Pikafish)（GPL-3.0）
- [AB-JChess](https://github.com/lxsgx23/AB-JChess)（GPL-3.0）
- [Ma Shan Zheng](https://fonts.google.com/specimen/Ma+Shan+Zheng)（SIL OFL 1.1）
