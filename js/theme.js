(function (global) {
  "use strict";

  var Marea = (global.Marea = global.Marea || {});

  var STORAGE_KEY = "marea.theme";
  var VERSION = 1;
  var DEFAULT_ID = "padrao";

  var ESTACOES = ["padrao", "primavera", "verao", "outono", "inverno", "personalizado"];
  var ESTACAO_LABELS = {
    padrao: "Padrão",
    primavera: "Primavera",
    verao: "Verão",
    outono: "Outono",
    inverno: "Inverno",
    personalizado: "Personalizado"
  };

  /*
   * Temas prontos. O tema padrão usa exatamente as cores originais da Maréa.
   * A cor escura é declarada para que o valor padrão não mude com arredondamentos.
   */
  var PRESETS = [
    {
      id: "padrao",
      nome: "Padrão Maréa",
      estacao: "padrao",
      primaria: "#6b776a",
      escura: "#5c675b",
      logo: "#6b776a",
      descricao: "As cores originais da loja.",
      builtin: true
    },
    {
      id: "primavera",
      nome: "Primavera",
      estacao: "primavera",
      primaria: "#5f7d5a",
      escura: "#486447",
      logo: "#46613f",
      descricao: "Verdes suaves para a estação das flores.",
      builtin: true
    },
    {
      id: "verao",
      nome: "Verão",
      estacao: "verao",
      primaria: "#a65f36",
      escura: "#7f4525",
      logo: "#7e4324",
      descricao: "Tons quentes e solares para os dias longos.",
      builtin: true
    },
    {
      id: "outono",
      nome: "Outono",
      estacao: "outono",
      primaria: "#8f5237",
      escura: "#6c3d28",
      logo: "#673922",
      descricao: "Tons terrosos para a estação das folhas.",
      builtin: true
    },
    {
      id: "inverno",
      nome: "Inverno",
      estacao: "inverno",
      primaria: "#4d6f8a",
      escura: "#39566f",
      logo: "#35526a",
      descricao: "Azuis profundos para os dias mais frios.",
      builtin: true
    }
  ];

  var listeners = new Set();
  var config = defaultConfig();
  var formatter = null;

  var els = {};
  var initialized = false;
  var editorState = { open: false, mode: "full", id: null, builtin: false, intent: null, theme: null };
  var previewThemeId = null;

  /* Cores ------------------------------------------------------------------ */

  function normalizeHex(value, fallback) {
    var hex = String(value == null ? "" : value).trim().toLowerCase();

    if (!hex) return fallback == null ? "" : fallback;
    if (hex.charAt(0) !== "#") hex = "#" + hex;

    if (/^#[0-9a-f]{3}$/.test(hex)) {
      hex = "#" + hex.charAt(1) + hex.charAt(1) +
        hex.charAt(2) + hex.charAt(2) +
        hex.charAt(3) + hex.charAt(3);
    }

    if (/^#[0-9a-f]{6}$/.test(hex)) return hex;
    return fallback == null ? "" : fallback;
  }

  function hexToRgb(hex) {
    var clean = normalizeHex(hex, PRESETS[0].primaria).slice(1);
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16)
    };
  }

  function toHex(number) {
    var value = Math.max(0, Math.min(255, Math.round(number)));
    return value.toString(16).padStart(2, "0");
  }

  function mix(hex, target, amount) {
    var rgb = hexToRgb(hex);
    return "#" + toHex(rgb.r + (target.r - rgb.r) * amount) +
      toHex(rgb.g + (target.g - rgb.g) * amount) +
      toHex(rgb.b + (target.b - rgb.b) * amount);
  }

  function darken(hex, amount) {
    return mix(hex, { r: 0, g: 0, b: 0 }, amount);
  }

  function soften(hex, amount) {
    return mix(hex, { r: 255, g: 255, b: 255 }, amount);
  }

  function derive(primary, dark) {
    var base = normalizeHex(primary, PRESETS[0].primaria);
    return {
      primary: base,
      dark: normalizeHex(dark, "") || darken(base, 0.14),
      soft: soften(base, 0.86)
    };
  }

  /* Utilidades -------------------------------------------------------------- */

  function clone(value) {
    if (value == null) return value;
    return JSON.parse(JSON.stringify(value));
  }

  function escapeHTML(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[char];
    });
  }

  function parseTime(value) {
    var time = new Date(value).getTime();
    return isFinite(time) ? time : NaN;
  }

  function normalizeDateInput(value) {
    var text = String(value || "").trim();
    if (!text) return "";
    return isFinite(parseTime(text)) ? text : "";
  }

  function themeError(message, field) {
    var erro = new Error(message);
    erro.field = field || "";
    return erro;
  }

  function formatDate(value) {
    var date = new Date(value);
    if (!isFinite(date.getTime())) return "";

    if (!formatter) {
      try {
        formatter = new Intl.DateTimeFormat("pt-BR", {
          dateStyle: "short",
          timeStyle: "short"
        });
      } catch (erro) {
        formatter = {
          format: function (item) {
            return item.toLocaleString("pt-BR");
          }
        };
      }
    }

    return formatter.format(date);
  }

  function formatSchedule(schedule) {
    if (!schedule || !schedule.inicio || !schedule.fim) return "Sem agendamento";

    var now = Date.now();
    var start = parseTime(schedule.inicio);
    var end = parseTime(schedule.fim);

    if (!isFinite(start) || !isFinite(end)) return "Sem agendamento";
    if (now >= start && now <= end) return "Em uso até " + formatDate(schedule.fim);
    if (now < start) {
      return "Agendado: " + formatDate(schedule.inicio) + " até " + formatDate(schedule.fim);
    }
    return "Agendamento encerrado em " + formatDate(schedule.fim);
  }

  function isScheduleActive(schedule, moment) {
    if (!schedule || !schedule.inicio || !schedule.fim) return false;

    var now = moment instanceof Date ? moment.getTime() : Number(moment);
    if (!isFinite(now)) now = Date.now();

    var start = parseTime(schedule.inicio);
    var end = parseTime(schedule.fim);

    return isFinite(start) && isFinite(end) && now >= start && now <= end;
  }

  /* Configuração ----------------------------------------------------------- */

  function defaultConfig() {
    return {
      version: VERSION,
      mode: "auto",
      activeId: DEFAULT_ID,
      custom: [],
      schedules: {},
      updatedAt: null
    };
  }

  function findPreset(id) {
    return PRESETS.filter(function (preset) {
      return preset.id === id;
    })[0] || null;
  }

  function findThemeIn(cfg, id) {
    var preset = findPreset(String(id || ""));
    if (preset) return preset;

    var custom = (cfg.custom || []).filter(function (theme) {
      return theme.id === id;
    })[0];

    return custom || null;
  }

  function allThemes(cfg) {
    return PRESETS.concat(cfg.custom || []);
  }

  function sanitizeTheme(raw, index) {
    if (!raw || typeof raw !== "object") return null;

    var nome = String(raw.nome || "").trim().slice(0, 40);
    if (!nome) return null;

    var primaria = normalizeHex(raw.primaria, "");
    if (!primaria) return null;

    var logo = normalizeHex(raw.logo, "") || primaria;
    var estacao = ESTACOES.indexOf(raw.estacao) >= 0 ? raw.estacao : "personalizado";
    var id = String(raw.id || "").trim();

    if (!/^[a-z0-9-]{3,80}$/i.test(id) || findPreset(id)) {
      id = "custom-" + String(index + 1) + "-" + Date.now().toString(36);
    }

    return {
      id: id,
      nome: nome,
      estacao: estacao,
      primaria: primaria,
      logo: logo,
      criadoEm: typeof raw.criadoEm === "string" ? raw.criadoEm : new Date().toISOString(),
      builtin: false
    };
  }

  function normalizeConfig(raw) {
    var cfg = defaultConfig();
    if (!raw || typeof raw !== "object") return cfg;

    cfg.mode = raw.mode === "manual" ? "manual" : "auto";
    cfg.activeId = typeof raw.activeId === "string" ? raw.activeId : DEFAULT_ID;

    var seen = {};

    if (Array.isArray(raw.custom)) {
      raw.custom.forEach(function (item, index) {
        var theme = sanitizeTheme(item, index);
        if (!theme || seen[theme.id]) return;
        seen[theme.id] = true;
        cfg.custom.push(theme);
      });
    }

    if (raw.schedules && typeof raw.schedules === "object") {
      Object.keys(raw.schedules).forEach(function (id) {
        var schedule = raw.schedules[id];
        if (!schedule || typeof schedule !== "object") return;

        var inicio = normalizeDateInput(schedule.inicio);
        var fim = normalizeDateInput(schedule.fim);
        if (!inicio || !fim || parseTime(fim) <= parseTime(inicio)) return;

        cfg.schedules[id] = { inicio: inicio, fim: fim };
      });
    }

    Object.keys(cfg.schedules).forEach(function (id) {
      if (!findThemeIn(cfg, id)) delete cfg.schedules[id];
    });

    if (!findThemeIn(cfg, cfg.activeId)) {
      cfg.activeId = DEFAULT_ID;
      cfg.mode = "manual";
    }

    return cfg;
  }

  function readConfig() {
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultConfig();
      return normalizeConfig(JSON.parse(raw));
    } catch (erro) {
      return defaultConfig();
    }
  }

  function writeConfig(next) {
    config = normalizeConfig(next);
    config.updatedAt = new Date().toISOString();

    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch (erro) {
      /* Mantém a configuração em memória mesmo sem localStorage. */
    }

    applySaved();
    notify("change", config);
    return config;
  }

  /* Resolução e aplicação -------------------------------------------------- */

  function resolveTheme(cfg, now) {
    var moment = now instanceof Date ? now.getTime() : Number(now);
    if (!isFinite(moment)) moment = Date.now();

    if (cfg.mode === "auto") {
      var scheduled = [];

      allThemes(cfg).forEach(function (theme) {
        var schedule = cfg.schedules[theme.id];
        if (!schedule || !isScheduleActive(schedule, moment)) return;

        scheduled.push({
          theme: theme,
          schedule: schedule,
          start: parseTime(schedule.inicio)
        });
      });

      if (scheduled.length) {
        scheduled.sort(function (a, b) {
          return b.start - a.start;
        });

        return {
          theme: scheduled[0].theme,
          source: "schedule",
          schedule: scheduled[0].schedule
        };
      }
    }

    var active = findThemeIn(cfg, cfg.activeId);
    if (!active) {
      return {
        theme: findThemeIn(cfg, DEFAULT_ID),
        source: "default",
        schedule: null
      };
    }

    return {
      theme: active,
      source: cfg.mode === "manual" ? "manual" : "active",
      schedule: cfg.schedules[active.id] || null
    };
  }

  function applyTheme(theme, source) {
    var primary = normalizeHex(theme && theme.primaria, PRESETS[0].primaria);
    var logo = normalizeHex(theme && theme.logo, primary);
    var derived = derive(primary, theme && theme.escura);
    var root = document.documentElement;

    root.style.setProperty("--color-primary", derived.primary);
    root.style.setProperty("--color-primary-dark", derived.dark);
    root.style.setProperty("--color-primary-soft", derived.soft);
    root.style.setProperty("--color-sage", derived.primary);
    root.style.setProperty("--color-sage-dark", derived.dark);
    root.style.setProperty("--logo-color", logo);

    root.setAttribute("data-theme", (theme && theme.id) || DEFAULT_ID);
    root.setAttribute("data-theme-source", source || "active");

    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", derived.primary);
  }

  function applySaved() {
    var resolved = resolveTheme(config, new Date());
    applyTheme(resolved.theme, resolved.source);
    return resolved;
  }

  function getCurrent() {
    var resolved = resolveTheme(config, new Date());
    return {
      theme: clone(resolved.theme),
      source: resolved.source,
      schedule: resolved.schedule ? clone(resolved.schedule) : null
    };
  }

  function getThemes() {
    var now = new Date();
    var current = resolveTheme(config, now);

    return allThemes(config).map(function (theme) {
      var schedule = config.schedules[theme.id] || null;

      return Object.assign({}, theme, {
        schedule: schedule ? clone(schedule) : null,
        active: current.theme.id === theme.id,
        scheduledNow: schedule ? isScheduleActive(schedule, now.getTime()) : false,
        source: current.theme.id === theme.id ? current.source : null
      });
    });
  }

  function getTheme(id) {
    var theme = findThemeIn(config, String(id || ""));
    return theme ? clone(theme) : null;
  }

  function subscribe(listener) {
    listeners.add(listener);
    return function () {
      listeners.delete(listener);
    };
  }

  function notify(type, detail) {
    listeners.forEach(function (listener) {
      try {
        listener(type, detail);
      } catch (erro) {
        /* Um listener com erro não impede os demais. */
      }
    });

    try {
      if (typeof global.dispatchEvent === "function" && typeof global.CustomEvent === "function") {
        global.dispatchEvent(new global.CustomEvent("marea:theme", {
          detail: {
            type: type,
            config: clone(config),
            current: getCurrent()
          }
        }));
      }
    } catch (erro) {
      /* Ambientes sem CustomEvent continuam funcionando. */
    }
  }

  /* Operações -------------------------------------------------------------- */

  function setActive(id) {
    var theme = findThemeIn(config, String(id || ""));
    if (!theme) return false;

    var next = clone(config);
    next.activeId = theme.id;
    next.mode = "manual";
    writeConfig(next);
    return true;
  }

  function setMode(mode) {
    var next = clone(config);
    next.mode = mode === "manual" ? "manual" : "auto";
    writeConfig(next);
    return next.mode;
  }

  function setSchedule(id, inicio, fim) {
    var theme = findThemeIn(config, String(id || ""));
    if (!theme) return false;

    var next = clone(config);

    if (!inicio && !fim) {
      delete next.schedules[theme.id];
      writeConfig(next);
      return true;
    }

    var start = normalizeDateInput(inicio);
    var end = normalizeDateInput(fim);

    if (!start || !end) {
      throw themeError("Informe o início e o fim do agendamento.", "schedule");
    }

    if (parseTime(end) <= parseTime(start)) {
      throw themeError("O fim do agendamento deve ser posterior ao início.", "schedule");
    }

    next.schedules[theme.id] = { inicio: start, fim: end };
    writeConfig(next);
    return true;
  }

  function generateId(custom) {
    var base = "custom-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
    var id = base;
    var count = 1;

    while (findPreset(id) || custom.some(function (theme) { return theme.id === id; })) {
      id = base + "-" + count;
      count += 1;
    }

    return id;
  }

  function saveTheme(payload, options) {
    var data = payload || {};
    var nome = String(data.nome || "").trim().slice(0, 40);

    if (!nome) throw themeError("Dê um nome ao tema.", "nome");

    var primaria = normalizeHex(data.primaria, "");
    if (!primaria) throw themeError("Informe uma cor principal válida.", "primaria");

    var logo = normalizeHex(data.logo, "");
    if (!logo) throw themeError("Informe uma cor de logo válida.", "logo");

    var estacao = ESTACOES.indexOf(data.estacao) >= 0 ? data.estacao : "personalizado";
    var next = clone(config);
    var id = data.id ? String(data.id) : "";
    var index = -1;

    if (id) {
      index = next.custom.findIndex(function (theme) {
        return theme.id === id;
      });

      if (index < 0) {
        throw themeError("Temas prontos não podem ser editados. Use Duplicar.", "nome");
      }
    }

    var theme = {
      id: index >= 0 ? id : generateId(next.custom),
      nome: nome,
      estacao: estacao,
      primaria: primaria,
      logo: logo,
      criadoEm: index >= 0 ? next.custom[index].criadoEm : new Date().toISOString(),
      builtin: false
    };

    if (index >= 0) next.custom[index] = theme;
    else next.custom.push(theme);

    if (data.scheduleEnabled) {
      var inicio = normalizeDateInput(data.inicio);
      var fim = normalizeDateInput(data.fim);

      if (!inicio || !fim) {
        throw themeError("Informe o início e o fim do agendamento.", "schedule");
      }

      if (parseTime(fim) <= parseTime(inicio)) {
        throw themeError("O fim do agendamento deve ser posterior ao início.", "schedule");
      }

      next.schedules[theme.id] = { inicio: inicio, fim: fim };
    } else {
      delete next.schedules[theme.id];
    }

    if (options && options.applyNow) {
      next.activeId = theme.id;
      next.mode = "manual";
    }

    writeConfig(next);
    return clone(theme);
  }

  function deleteTheme(id) {
    var key = String(id || "");
    var index = config.custom.findIndex(function (theme) {
      return theme.id === key;
    });

    if (index < 0) return false;

    var next = clone(config);
    next.custom.splice(index, 1);
    delete next.schedules[key];

    if (next.activeId === key) {
      next.activeId = DEFAULT_ID;
      next.mode = "manual";
    }

    writeConfig(next);
    return true;
  }

  function restoreDefaults() {
    var next = clone(config);
    next.activeId = DEFAULT_ID;
    next.mode = "manual";
    next.schedules = {};
    writeConfig(next);
    return getCurrent();
  }

  /* Painel administrativo -------------------------------------------------- */

  function toast(message) {
    if (Marea.ui && typeof Marea.ui.showToast === "function") {
      Marea.ui.showToast(message);
    }
  }

  function cacheElements() {
    els.root = document.querySelector("#admin-theme");
    els.grid = document.querySelector("#theme-grid");
    els.current = document.querySelector("#theme-current");
    els.mode = document.querySelector("#theme-mode");
    els.newButton = document.querySelector("#theme-new");
    els.restoreButton = document.querySelector("#theme-restore");
    els.workspace = document.querySelector("#theme-workspace");
    els.editor = document.querySelector("#theme-editor");
    els.editorTitle = document.querySelector("#theme-editor-title");
    els.builtinSummary = document.querySelector("#theme-builtin-summary");
    els.builtinPrimary = document.querySelector("#theme-builtin-primary");
    els.builtinLogo = document.querySelector("#theme-builtin-logo");
    els.builtinName = document.querySelector("#theme-builtin-name");
    els.form = document.querySelector("#theme-form");
    els.id = document.querySelector("#theme-id");
    els.intent = document.querySelector("#theme-intent");
    els.colorFields = document.querySelector("#theme-color-fields");
    els.name = document.querySelector("#theme-name");
    els.nameError = document.querySelector("#theme-name-error");
    els.season = document.querySelector("#theme-season");
    els.primaryColor = document.querySelector("#theme-primary-color");
    els.primaryHex = document.querySelector("#theme-primary-hex");
    els.primaryError = document.querySelector("#theme-primary-error");
    els.logoColor = document.querySelector("#theme-logo-color");
    els.logoHex = document.querySelector("#theme-logo-hex");
    els.logoError = document.querySelector("#theme-logo-error");
    els.scheduleEnabled = document.querySelector("#theme-schedule-enabled");
    els.scheduleFields = document.querySelector("#theme-schedule-fields");
    els.start = document.querySelector("#theme-start");
    els.end = document.querySelector("#theme-end");
    els.scheduleError = document.querySelector("#theme-schedule-error");
    els.save = document.querySelector("#theme-save");
    els.saveApply = document.querySelector("#theme-save-apply");
    els.cancel = document.querySelector("#theme-cancel");
    els.preview = document.querySelector("#theme-preview");
    els.previewHint = document.querySelector("#theme-preview-hint");
    els.previewLabel = document.querySelector("#theme-preview-label");
  }

  function showError(element, message) {
    if (!element) return;

    element.textContent = message || "";

    if (element === els.scheduleError) {
      if (els.start) els.start.setAttribute("aria-invalid", message ? "true" : "false");
      if (els.end) els.end.setAttribute("aria-invalid", message ? "true" : "false");
      return;
    }

    var field = element.closest(".field");
    var input = field ? field.querySelector("input, select, textarea") : null;
    if (input) input.setAttribute("aria-invalid", message ? "true" : "false");
  }

  function clearError(element) {
    showError(element, "");
  }

  function clearAllErrors() {
    [els.nameError, els.primaryError, els.logoError, els.scheduleError].forEach(clearError);
  }

  function setPreview(theme, label, note) {
    if (!els.preview) return;

    var derived = derive(theme && theme.primaria, theme && theme.escura);
    var logo = normalizeHex(theme && theme.logo, derived.primary);

    els.preview.style.setProperty("--preview-primary", derived.primary);
    els.preview.style.setProperty("--preview-primary-dark", derived.dark);
    els.preview.style.setProperty("--preview-primary-soft", derived.soft);
    els.preview.style.setProperty("--preview-logo", logo);

    if (els.previewLabel) els.previewLabel.textContent = label || "Prévia";
    if (els.previewHint) {
      els.previewHint.textContent =
        (note ? note + " · " : "") +
        "Principal " + derived.primary +
        " · Logo " + logo +
        " · Escura " + derived.dark +
        " · Suave " + derived.soft + ".";
    }
  }

  function updatePreviewFromCurrent() {
    var current = getCurrent();
    setPreview(current.theme, "Tema atual", current.theme.nome);
  }

  function updatePreviewFromForm() {
    if (!editorState.open) return;

    if (editorState.mode === "schedule" && editorState.theme) {
      setPreview(editorState.theme, "Agendamento", editorState.theme.nome);
      return;
    }

    var primary = normalizeHex(els.primaryHex.value, "");
    var logo = normalizeHex(els.logoHex.value, "");

    if (!primary || !logo) return;

    setPreview({ primaria: primary, logo: logo }, "Prévia do editor");
  }

  function updateCurrentStatus(cfg) {
    if (!els.current) return;

    var current = getCurrent();
    var sourceLabel = current.source === "schedule"
      ? "aplicado por agendamento"
      : current.source === "manual"
        ? "selecionado manualmente"
        : current.source === "default"
          ? "tema padrão"
          : "tema selecionado";

    var modeNote = cfg.mode === "manual"
      ? " Os agendamentos estão pausados no modo manual."
      : " Agendamentos ativos têm prioridade.";

    els.current.innerHTML =
      "Tema em uso: <strong>" + escapeHTML(current.theme.nome) + "</strong> · " +
      sourceLabel + "." + modeNote;
  }

  function renderGrid() {
    if (!els.grid) return;

    var themes = getThemes();

    els.grid.innerHTML = themes.map(function (theme) {
      var badge = theme.active
        ? '<span class="badge badge--active">Em uso</span>'
        : theme.scheduledNow
          ? '<span class="badge badge--scheduled">Agendado</span>'
          : '<span class="badge badge--custom">' +
            (theme.builtin ? "Tema pronto" : "Personalizado") + "</span>";

      var actions = [
        '<button type="button" class="button button--ghost button--small" data-theme-action="preview" data-theme-id="' + theme.id + '">Prévia</button>',
        '<button type="button" class="button button--small" data-theme-action="apply" data-theme-id="' + theme.id + '">Aplicar agora</button>',
        '<button type="button" class="button button--ghost button--small" data-theme-action="schedule" data-theme-id="' + theme.id + '">Agendar</button>'
      ];

      if (theme.builtin) {
        actions.push('<button type="button" class="button button--ghost button--small" data-theme-action="duplicate" data-theme-id="' + theme.id + '">Duplicar</button>');
      } else {
        actions.push('<button type="button" class="button button--ghost button--small" data-theme-action="edit" data-theme-id="' + theme.id + '">Editar</button>');
        actions.push('<button type="button" class="button button--ghost button--small" data-theme-action="delete" data-theme-id="' + theme.id + '">Excluir</button>');
      }

      return '<article class="theme-card' + (theme.active ? " is-active" : "") + '" data-theme-card="' + theme.id + '">' +
        '<div class="theme-card__top">' +
          '<div class="theme-card__swatches" aria-hidden="true">' +
            '<span class="theme-card__swatch" style="background:' + theme.primaria + '"></span>' +
            '<span class="theme-card__swatch" style="background:' + theme.logo + '"></span>' +
          "</div>" +
          badge +
        "</div>" +
        "<div>" +
          "<h3>" + escapeHTML(theme.nome) + "</h3>" +
          '<p class="muted">' + ESTACAO_LABELS[theme.estacao] + " · " +
            (theme.builtin ? "Tema pronto" : "Tema personalizado") + "</p>" +
        "</div>" +
        '<p class="theme-card__schedule">' + formatSchedule(theme.schedule) + "</p>" +
        '<div class="theme-card__actions">' + actions.join("") + "</div>" +
        "</article>";
    }).join("");
  }

  function refreshAdmin() {
    if (!initialized) return;

    var cfg = getConfig();
    if (els.mode) els.mode.checked = cfg.mode === "auto";

    renderGrid();
    updateCurrentStatus(cfg);

    if (!editorState.open) {
      if (previewThemeId) {
        var theme = getTheme(previewThemeId);
        if (theme) setPreview(theme, "Prévia: " + theme.nome);
        else {
          previewThemeId = null;
          updatePreviewFromCurrent();
        }
      } else {
        updatePreviewFromCurrent();
      }
      return;
    }

    updatePreviewFromForm();
  }

  function bindColorPair(colorInput, hexInput, errorElement) {
    colorInput.addEventListener("input", function () {
      hexInput.value = colorInput.value;
      clearError(errorElement);
      updatePreviewFromForm();
    });

    hexInput.addEventListener("input", function () {
      var normalized = normalizeHex(hexInput.value, "");
      if (!normalized) return;

      colorInput.value = normalized;
      clearError(errorElement);
      updatePreviewFromForm();
    });

    hexInput.addEventListener("blur", function () {
      var normalized = normalizeHex(hexInput.value, "");
      if (!normalized) return;

      hexInput.value = normalized;
      colorInput.value = normalized;
    });
  }

  function openEditor(theme, options) {
    var opts = options || {};
    var intent = opts.intent || (theme ? "edit" : "create");
    var isSchedule = intent === "schedule";
    var source = theme || null;
    var cfg = getConfig();

    editorState = {
      open: true,
      intent: intent,
      mode: isSchedule ? "schedule" : "full",
      id: isSchedule || intent === "edit" ? (source ? source.id : null) : null,
      builtin: source ? Boolean(source.builtin) : false,
      theme: source ? clone(source) : null
    };

    els.form.reset();
    clearAllErrors();
    els.intent.value = "save";

    if (isSchedule) {
      els.editorTitle.textContent = "Agendar tema";
      els.colorFields.hidden = true;
      els.builtinSummary.hidden = false;
      els.builtinName.textContent = source ? source.nome : "";
      els.builtinPrimary.style.background = source ? source.primaria : "";
      els.builtinLogo.style.background = source ? source.logo : "";
      els.saveApply.hidden = true;
      els.save.textContent = "Salvar agendamento";
      els.scheduleEnabled.checked = true;
      els.scheduleFields.hidden = false;

      var schedule = source ? cfg.schedules[source.id] : null;
      els.start.value = schedule ? schedule.inicio : "";
      els.end.value = schedule ? schedule.fim : "";

      if (source) setPreview(source, "Agendamento", source.nome);
    } else {
      els.editorTitle.textContent = intent === "edit"
        ? "Editar tema"
        : intent === "duplicate"
          ? "Duplicar tema"
          : "Criar tema";

      els.colorFields.hidden = false;
      els.builtinSummary.hidden = true;
      els.saveApply.hidden = false;
      els.save.textContent = "Salvar tema";
      els.scheduleEnabled.checked = false;
      els.scheduleFields.hidden = true;
      els.start.value = "";
      els.end.value = "";

      var base = source || getCurrent().theme;
      var nome = source ? source.nome : "";

      if (intent === "duplicate") nome += " (cópia)";

      els.name.value = nome;
      els.season.value = source ? source.estacao : "personalizado";
      els.primaryColor.value = base.primaria;
      els.primaryHex.value = base.primaria;
      els.logoColor.value = base.logo;
      els.logoHex.value = base.logo;

      // Ao duplicar, copiamos apenas a aparência; o agendamento fica no original.
      if (intent === "edit" && source && cfg.schedules[source.id]) {
        els.scheduleEnabled.checked = true;
        els.scheduleFields.hidden = false;
        els.start.value = cfg.schedules[source.id].inicio;
        els.end.value = cfg.schedules[source.id].fim;
      }

      setPreview(
        base,
        "Prévia do editor",
        intent === "duplicate"
          ? "Cópia de " + base.nome
          : source
            ? "Editando " + source.nome
            : "Novo tema"
      );
    }

    els.workspace.classList.add("is-editing");
    els.editor.hidden = false;

    var focusTarget = isSchedule ? els.start : els.name;

    try {
      focusTarget.focus({ preventScroll: true });
    } catch (erro) {
      focusTarget.focus();
    }

    if (els.editor.scrollIntoView) {
      els.editor.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function closeEditor() {
    editorState = {
      open: false,
      mode: "full",
      id: null,
      builtin: false,
      intent: null,
      theme: null
    };

    if (!els.editor) return;

    els.editor.hidden = true;
    els.workspace.classList.remove("is-editing");
    els.form.reset();
    clearAllErrors();
    previewThemeId = null;
    updatePreviewFromCurrent();
  }

  function readSchedule() {
    return {
      enabled: Boolean(els.scheduleEnabled.checked),
      inicio: els.start.value,
      fim: els.end.value
    };
  }

  function validateSchedule(data) {
    var start = normalizeDateInput(data.inicio);
    var end = normalizeDateInput(data.fim);

    if (!start || !end) {
      showError(els.scheduleError, "Informe o início e o fim do agendamento.");
      return false;
    }

    if (parseTime(end) <= parseTime(start)) {
      showError(els.scheduleError, "O fim do agendamento deve ser posterior ao início.");
      return false;
    }

    clearError(els.scheduleError);
    return true;
  }

  function onSubmit(event) {
    event.preventDefault();
    if (!editorState.open) return;

    clearAllErrors();

    var intent = els.intent.value === "apply" ? "apply" : "save";
    els.intent.value = "save";

    if (editorState.mode === "schedule") {
      var schedule = readSchedule();

      if (schedule.enabled && !validateSchedule(schedule)) return;

      try {
        setSchedule(
          editorState.id,
          schedule.enabled ? schedule.inicio : "",
          schedule.enabled ? schedule.fim : ""
        );
      } catch (erro) {
        showError(els.scheduleError, erro.message);
        return;
      }

      var mode = getConfig().mode;
      closeEditor();
      refreshAdmin();

      toast(schedule.enabled
        ? (mode === "manual"
            ? "Agendamento salvo. Ative o modo automático para aplicá-lo."
            : "Agendamento salvo.")
        : "Agendamento removido.");
      return;
    }

    var nome = els.name.value.trim();
    var primaria = normalizeHex(els.primaryHex.value, "");
    var logo = normalizeHex(els.logoHex.value, "");
    var valid = true;

    if (!nome) {
      showError(els.nameError, "Dê um nome ao tema.");
      valid = false;
    }

    if (!primaria) {
      showError(els.primaryError, "Informe uma cor principal válida.");
      valid = false;
    }

    if (!logo) {
      showError(els.logoError, "Informe uma cor de logo válida.");
      valid = false;
    }

    var scheduleData = readSchedule();
    if (scheduleData.enabled && !validateSchedule(scheduleData)) valid = false;
    if (!valid) return;

    try {
      saveTheme({
        id: editorState.id,
        nome: nome,
        estacao: els.season.value,
        primaria: primaria,
        logo: logo,
        scheduleEnabled: scheduleData.enabled,
        inicio: scheduleData.inicio,
        fim: scheduleData.fim
      }, { applyNow: intent === "apply" });

      closeEditor();
      refreshAdmin();
      toast(intent === "apply" ? "Tema salvo e aplicado." : "Tema salvo.");
    } catch (erro) {
      if (erro.field === "schedule") showError(els.scheduleError, erro.message);
      else if (erro.field === "nome") showError(els.nameError, erro.message);
      else if (erro.field === "primaria") showError(els.primaryError, erro.message);
      else if (erro.field === "logo") showError(els.logoError, erro.message);
      else toast(erro.message || "Não foi possível salvar o tema.");
    }
  }

  function onGridClick(event) {
    var target = event.target;
    if (!target || !target.closest) return;

    var button = target.closest("[data-theme-action]");
    if (!button) return;

    var action = button.getAttribute("data-theme-action");
    var id = button.getAttribute("data-theme-id");
    var theme = getTheme(id);
    if (!theme) return;

    if (action === "preview") {
      previewThemeId = id;
      setPreview(theme, "Prévia", theme.nome);
      if (els.preview && els.preview.scrollIntoView) {
        els.preview.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }

    if (action === "apply") {
      setActive(id);
      previewThemeId = null;
      refreshAdmin();
      toast('Tema "' + theme.nome + '" aplicado.');
      return;
    }

    if (action === "schedule") {
      openEditor(theme, { intent: "schedule" });
      return;
    }

    if (action === "edit") {
      openEditor(theme, { intent: "edit" });
      return;
    }

    if (action === "duplicate") {
      openEditor(theme, { intent: "duplicate" });
      return;
    }

    if (action === "delete") {
      if (!global.confirm('Excluir o tema "' + theme.nome + '"? Esta ação não pode ser desfeita.')) {
        return;
      }

      if (editorState.open && editorState.id === id) closeEditor();

      deleteTheme(id);
      previewThemeId = null;
      refreshAdmin();
      toast("Tema excluído.");
    }
  }

  function onRestoreDefaults() {
    var message = "Restaurar as cores padrão da Maréa? Os agendamentos serão removidos " +
      "e o tema Padrão Maréa será aplicado. Seus temas personalizados serão mantidos.";

    if (!global.confirm(message)) return;

    restoreDefaults();
    previewThemeId = null;
    closeEditor();
    refreshAdmin();
    toast("Cores padrão restauradas.");
  }

  function bindAdmin() {
    els.newButton.addEventListener("click", function () {
      openEditor(null, { intent: "create" });
    });

    els.restoreButton.addEventListener("click", onRestoreDefaults);

    els.mode.addEventListener("change", function () {
      setMode(els.mode.checked ? "auto" : "manual");
      refreshAdmin();
      toast(els.mode.checked ? "Modo automático ativado." : "Modo manual ativado.");
    });

    els.grid.addEventListener("click", onGridClick);
    els.form.addEventListener("submit", onSubmit);

    els.save.addEventListener("click", function () {
      els.intent.value = "save";
    });

    els.saveApply.addEventListener("click", function () {
      els.intent.value = "apply";
    });

    els.cancel.addEventListener("click", closeEditor);

    els.scheduleEnabled.addEventListener("change", function () {
      els.scheduleFields.hidden = !els.scheduleEnabled.checked;
      clearError(els.scheduleError);
    });

    bindColorPair(els.primaryColor, els.primaryHex, els.primaryError);
    bindColorPair(els.logoColor, els.logoHex, els.logoError);

    els.form.addEventListener("input", function (event) {
      if (event.target === els.name) clearError(els.nameError);
      if (event.target === els.primaryHex) clearError(els.primaryError);
      if (event.target === els.logoHex) clearError(els.logoError);
      updatePreviewFromForm();
    });
  }

  function initAdmin() {
    if (initialized) return;
    if (typeof document === "undefined") return;
    if (Marea.session && !Marea.session.isAdmin()) return;

    cacheElements();

    if (!els.root || !els.form || !els.grid || !els.preview) return;

    initialized = true;
    bindAdmin();
    refreshAdmin();
  }

  /* Inicialização ---------------------------------------------------------- */

  config = readConfig();
  applySaved();

  if (typeof global.addEventListener === "function") {
    global.addEventListener("storage", function (event) {
      if (event.key !== STORAGE_KEY && event.key !== null) return;

      config = readConfig();
      applySaved();
      notify("storage", config);

      if (initialized) refreshAdmin();
    });
  }

  function getConfig() {
    return clone(config);
  }

  Marea.theme = {
    STORAGE_KEY: STORAGE_KEY,
    PRESETS: PRESETS.map(function (preset) { return clone(preset); }),
    defaultConfig: defaultConfig,
    getConfig: getConfig,
    getCurrent: getCurrent,
    getThemes: getThemes,
    getTheme: getTheme,
    resolveTheme: resolveTheme,
    apply: applyTheme,
    applySaved: applySaved,
    derive: derive,
    normalizeHex: normalizeHex,
    darken: darken,
    soften: soften,
    isScheduleActive: isScheduleActive,
    formatSchedule: formatSchedule,
    setActive: setActive,
    setMode: setMode,
    setSchedule: setSchedule,
    saveTheme: saveTheme,
    deleteTheme: deleteTheme,
    restoreDefaults: restoreDefaults,
    subscribe: subscribe,
    initAdmin: initAdmin,
    refreshAdmin: refreshAdmin
  };
})(window);
