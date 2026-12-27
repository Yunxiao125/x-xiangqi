/**
 * 墨码书室 / 墨云书室 — 主题与字体控制脚本 (零依赖)
 * 支持：3 种配色 (bombarda / patronus / obsidian)
 *       3 种字体颜色 (auto 跟随主题 / gold 暗夜墨黑金晕 / ice 守护神暗黑冰蓝 / silver 爆破圣银星尘)
 *       4 种字体 (brush / magic / xiaowei / song)
 *       自动持久化到 localStorage，兼容原站 site_theme / site_font / site_fcolor / nangao_ui_v1
 */
(function (global) {
  "use strict";

  var THEMES = {
    bombarda: { label: "爆破圣银", color: "#cfdbe6", bg: "#12161a" },
    patronus: { label: "守护神 · 冰蓝", color: "#60d0f2", bg: "#050b12" },
    obsidian: { label: "暗夜墨黑 · 羊皮纸金", color: "#d6caa2", bg: "#070b10" }
  };

  var FCOLORS = {
    auto: { label: "跟随主题", color: "" },
    gold: { label: "暗夜墨黑金晕", color: "#d6caa2" },
    ice: { label: "守护神暗黑冰蓝", color: "#60d0f2" },
    silver: { label: "爆破圣银星尘", color: "#cfdbe6" }
  };

  var FONTS = {
    brush: { label: "狂舞毛笔", icon: "🖌" },
    magic: { label: "魔法宋", icon: "✒" },
    xiaowei: { label: "小魏体", icon: "✎" },
    song: { label: "宋体", icon: "宋" }
  };

  var FONT_ORDER = ["brush", "magic", "xiaowei", "song"];
  var THEME_ORDER = ["bombarda", "patronus", "obsidian"];
  var FCOLOR_ORDER = ["auto", "gold", "ice", "silver"];

  var currentTheme = "bombarda";
  var currentFont = "brush";
  var currentFcolor = "auto";

  function readStorage() {
    var st = "";
    var sf = "";
    var sc = "";
    var ng = {};
    try {
      st = localStorage.getItem("site_theme") || "";
      sf = localStorage.getItem("site_font") || "";
      sc = localStorage.getItem("site_fcolor") || "";
      ng = JSON.parse(localStorage.getItem("nangao_ui_v1") || "{}");
    } catch (e) {}

    currentTheme = THEMES[st] ? st : (THEMES[ng.theme] ? ng.theme : "bombarda");
    currentFont = FONTS[sf] ? sf : (FONTS[ng.font] ? ng.font : "brush");
    currentFcolor = FCOLORS[sc] ? sc : (FCOLORS[ng.fcolor] ? ng.fcolor : "auto");
  }

  function persist() {
    try {
      localStorage.setItem("site_theme", currentTheme);
      localStorage.setItem("site_font", currentFont);
      localStorage.setItem("site_fcolor", currentFcolor);
      var ng = JSON.parse(localStorage.getItem("nangao_ui_v1") || "{}");
      ng.theme = currentTheme;
      ng.font = currentFont;
      ng.fcolor = currentFcolor;
      localStorage.setItem("nangao_ui_v1", JSON.stringify(ng));
    } catch (e) {}
  }

  function apply() {
    var root = document.documentElement;
    root.setAttribute("data-theme", currentTheme);
    root.setAttribute("data-font", currentFont);
    if (currentFcolor === "auto") {
      root.removeAttribute("data-fcolor");
    } else {
      root.setAttribute("data-fcolor", currentFcolor);
    }
    if (THEMES[currentTheme]) {
      root.style.backgroundColor = THEMES[currentTheme].bg;
    }
    root.style.colorScheme = "dark";
    syncUI();
  }

  function syncUI() {
    document.querySelectorAll("[data-set-theme]").forEach(function (el) {
      var key = el.getAttribute("data-set-theme");
      el.classList.toggle("on", key === currentTheme);
      el.classList.toggle("active", key === currentTheme);
      el.setAttribute("aria-pressed", key === currentTheme ? "true" : "false");
    });

    document.querySelectorAll("[data-set-font]").forEach(function (el) {
      var key = el.getAttribute("data-set-font");
      el.classList.toggle("on", key === currentFont);
      el.classList.toggle("active", key === currentFont);
      el.setAttribute("aria-pressed", key === currentFont ? "true" : "false");
    });

    document.querySelectorAll("[data-set-fcolor]").forEach(function (el) {
      var key = el.getAttribute("data-set-fcolor");
      el.classList.toggle("on", key === currentFcolor);
      el.classList.toggle("active", key === currentFcolor);
      el.setAttribute("aria-pressed", key === currentFcolor ? "true" : "false");
    });

    var fontInfo = FONTS[currentFont] || FONTS.brush;
    document.querySelectorAll("[data-font-label]").forEach(function (el) {
      el.textContent = "字体：" + fontInfo.label;
    });

    var fcInfo = FCOLORS[currentFcolor] || FCOLORS.auto;
    document.querySelectorAll("[data-fcolor-label]").forEach(function (el) {
      el.textContent = "字色：" + fcInfo.label;
    });

    var themeInfo = THEMES[currentTheme] || THEMES.bombarda;
    document.querySelectorAll("[data-theme-label]").forEach(function (el) {
      el.textContent = themeInfo.label;
    });
  }

  function setTheme(themeKey) {
    if (!THEMES[themeKey]) return;
    currentTheme = themeKey;
    persist();
    apply();
  }

  function setFont(fontKey) {
    if (!FONTS[fontKey]) return;
    currentFont = fontKey;
    persist();
    apply();
  }

  function setFcolor(fcolorKey) {
    if (!FCOLORS[fcolorKey]) return;
    currentFcolor = fcolorKey;
    persist();
    apply();
  }

  function cycleTheme() {
    var idx = THEME_ORDER.indexOf(currentTheme);
    setTheme(THEME_ORDER[(idx + 1) % THEME_ORDER.length]);
  }

  function cycleFont() {
    var idx = FONT_ORDER.indexOf(currentFont);
    setFont(FONT_ORDER[(idx + 1) % FONT_ORDER.length]);
  }

  function cycleFcolor() {
    var idx = FCOLOR_ORDER.indexOf(currentFcolor);
    setFcolor(FCOLOR_ORDER[(idx + 1) % FCOLOR_ORDER.length]);
  }

  function initInteractions() {
    // 主题圆点 / 按钮点击
    document.addEventListener("click", function (e) {
      var themeBtn = e.target.closest("[data-set-theme]");
      if (themeBtn) {
        setTheme(themeBtn.getAttribute("data-set-theme"));
        return;
      }

      var fontBtn = e.target.closest("[data-set-font]");
      if (fontBtn) {
        setFont(fontBtn.getAttribute("data-set-font"));
        return;
      }

      var fcolorBtn = e.target.closest("[data-set-fcolor]");
      if (fcolorBtn) {
        setFcolor(fcolorBtn.getAttribute("data-set-fcolor"));
        return;
      }

      if (e.target.closest("[data-cycle-font]")) {
        cycleFont();
        return;
      }

      if (e.target.closest("[data-cycle-fcolor]")) {
        cycleFcolor();
        return;
      }

      // 代码块复制按钮
      var copyBtn = e.target.closest(".copy-btn");
      if (copyBtn) {
        var block = copyBtn.closest(".codeblock");
        var pre = block && block.querySelector("pre");
        if (!pre) return;
        var text = (pre.innerText || "").replace(/\n$/, "");
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, done);
        } else {
          done();
        }
        function done() {
          copyBtn.textContent = "已复制";
          copyBtn.classList.add("ok");
          setTimeout(function () {
            copyBtn.textContent = "复制";
            copyBtn.classList.remove("ok");
          }, 1500);
        }
      }
    });

    // 阅读进度条与回到顶部按钮
    var progressEl = document.querySelector(".read-progress");
    var toTopBtn = document.getElementById("toTop");

    function onScroll() {
      var y = window.scrollY || 0;
      if (progressEl) {
        var max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        var pct = Math.min(100, Math.max(0, Math.round((y / max) * 100)));
        progressEl.style.width = pct + "%";
      }
      if (toTopBtn) {
        toTopBtn.classList.toggle("show", y > 400);
      }
    }

    if (toTopBtn) {
      toTopBtn.addEventListener("click", function () {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    // 移动端抽屉菜单
    var drawer = document.querySelector(".drawer");
    var backdrop = document.querySelector(".drawer-backdrop");
    var openBtn = document.querySelector(".hamburger-btn");
    var closeBtn = document.querySelector(".drawer-close");

    function setDrawer(open) {
      if (drawer) drawer.classList.toggle("open", open);
      if (backdrop) backdrop.classList.toggle("open", open);
    }

    if (openBtn) openBtn.addEventListener("click", function () { setDrawer(true); });
    if (closeBtn) closeBtn.addEventListener("click", function () { setDrawer(false); });
    if (backdrop) backdrop.addEventListener("click", function () { setDrawer(false); });
    if (drawer) {
      drawer.addEventListener("click", function (e) {
        if (e.target.closest("a")) setDrawer(false);
      });
    }
  }

  function init() {
    readStorage();
    apply();
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () {
        syncUI();
        initInteractions();
      });
    } else {
      syncUI();
      initInteractions();
    }
  }

  init();

  global.InkTheme = {
    THEMES: THEMES,
    FONTS: FONTS,
    FCOLORS: FCOLORS,
    FONT_ORDER: FONT_ORDER,
    THEME_ORDER: THEME_ORDER,
    FCOLOR_ORDER: FCOLOR_ORDER,
    getTheme: function () { return currentTheme; },
    getFont: function () { return currentFont; },
    getFcolor: function () { return currentFcolor; },
    setTheme: setTheme,
    setFont: setFont,
    setFcolor: setFcolor,
    cycleTheme: cycleTheme,
    cycleFont: cycleFont,
    cycleFcolor: cycleFcolor
  };
})(window);
