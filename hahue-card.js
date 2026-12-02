const HAHUE_DEFAULT_COLOUR = [255, 196, 107];
const HAHUE_SCENE_SLACK_MS = 15000;
const HAHUE_OPTIMISTIC_MS = 5000;
const HAHUE_SLIDER_THROTTLE_MS = 300;

class HAHueCard extends HTMLElement {
    setConfig(config) {
        if (!config || !config.entity) {
            throw new Error("HAHueCard: 'entity' is required (the room's group light).");
        }

        if (config.auto && !["dynamics", "brightness"].includes(config.auto.method ?? "dynamics")) {
            throw new Error("HAHueCard: auto.method must be 'dynamics' or 'brightness'.");
        }

        this.config = config;
        this._scenes = (config.scenes ?? []).map(s => ({
            ...s,
            // YAML 1.1 turns unquoted On/Off into booleans
            name: s.name === false ? "Off" : s.name === true ? "On" : s.name,
            trackIds: [
                this._trackedEntity(s.entity, s.actions),
                this._trackedEntity(s.auto_entity, s.auto_actions),
                this._trackedEntity(s.manual_entity, s.manual_actions)
            ].filter(Boolean)
        }));
        this._optimistic = null;
        this._built = false;

        if (this._hass) {
            this.hass = this._hass;
        }
    }

    set hass(hass) {
        this._hass = hass;

        if (!this.shadowRoot) {
            this.attachShadow({ mode: "open" });
        }

        if (!this._built) {
            this._build();
            this._built = true;
        }

        this._update();
    }

    // ---------- Build ----------

    _build() {
        const chips = this._scenes.map((s, i) => `
            <button class="chip" data-index="${i}">
                ${s.icon ? `<ha-icon icon="${s.icon}"></ha-icon>` : ""}
                <span>${s.name ?? ""}</span>
            </button>
        `).join("");

        this.shadowRoot.innerHTML = `
            <style>
                :host {
                    --hahue-fg: var(--primary-text-color);
                    --hahue-bg: var(--ha-card-background, var(--card-background-color, #1c1d22));
                }
                ha-card {
                    padding: 14px;
                    border-radius: 16px;
                    overflow: hidden;
                    cursor: pointer;
                    color: var(--hahue-fg);
                    transition: background 0.4s ease, color 0.4s ease;
                }
                ha-card.on {
                    background: linear-gradient(135deg, var(--hahue-colour) 0%, color-mix(in srgb, var(--hahue-colour) 45%, var(--hahue-bg)) 100%);
                }
                .head {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                }
                .icon {
                    width: 40px;
                    height: 40px;
                    flex: none;
                    border-radius: 50%;
                    display: grid;
                    place-items: center;
                    background: rgba(127, 127, 127, 0.15);
                    color: var(--secondary-text-color);
                    --mdc-icon-size: 22px;
                }
                ha-card.on .icon {
                    background: rgba(255, 255, 255, 0.45);
                    color: var(--hahue-fg);
                }
                .text {
                    flex: 1;
                    min-width: 0;
                }
                .head.has-slider .text {
                    flex: 0 1 auto;
                }
                .slider-wrap {
                    display: none;
                    flex: 1 1 80px;
                    min-width: 60px;
                }
                .head.has-slider .slider-wrap {
                    display: block;
                }
                input.slider {
                    -webkit-appearance: none;
                    appearance: none;
                    display: block;
                    width: 100%;
                    height: 28px;
                    margin: 0;
                    border-radius: 999px;
                    cursor: pointer;
                    touch-action: pan-y;
                    background: linear-gradient(to right,
                        color-mix(in srgb, var(--hahue-fg) 55%, transparent) var(--pct, 0%),
                        rgba(255, 255, 255, 0.3) var(--pct, 0%));
                }
                input.slider::-webkit-slider-thumb {
                    -webkit-appearance: none;
                    appearance: none;
                    width: 4px;
                    height: 16px;
                    border-radius: 2px;
                    background: var(--hahue-fg);
                }
                input.slider::-moz-range-thumb {
                    width: 4px;
                    height: 16px;
                    border: none;
                    border-radius: 2px;
                    background: var(--hahue-fg);
                }
                input.slider:focus {
                    outline: none;
                }
                .name {
                    font-size: 15px;
                    font-weight: 500;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .state {
                    font-size: 12px;
                    opacity: 0.75;
                    margin-top: 1px;
                }
                .pill {
                    display: none;
                    align-items: center;
                    gap: 4px;
                    flex: none;
                    font: inherit;
                    font-size: 11.5px;
                    font-weight: 500;
                    padding: 5px 10px 5px 7px;
                    border-radius: 999px;
                    border: 1.5px solid transparent;
                    cursor: pointer;
                    --mdc-icon-size: 15px;
                }
                .pill.auto {
                    display: flex;
                    background: rgba(0, 0, 0, 0.72);
                    color: #fff;
                }
                .pill.disabled {
                    cursor: default;
                }
                .pill.manual {
                    display: flex;
                    background: transparent;
                    border: 1.5px dashed color-mix(in srgb, var(--hahue-fg) 50%, transparent);
                    color: color-mix(in srgb, var(--hahue-fg) 80%, transparent);
                }
                .chips {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 8px;
                    margin-top: 16px;
                }
                .chips:empty {
                    display: none;
                }
                .chip {
                    flex: 1 1 0;
                    min-width: 72px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 6px;
                    font: inherit;
                    font-size: 12.5px;
                    padding: 9px 4px;
                    border: none;
                    border-radius: 10px;
                    cursor: pointer;
                    background: rgba(127, 127, 127, 0.12);
                    color: var(--primary-text-color);
                    transition: background 0.2s ease, color 0.2s ease;
                    --mdc-icon-size: 16px;
                }
                ha-card.on .chip {
                    background: rgba(255, 255, 255, 0.32);
                    color: var(--hahue-fg);
                }
                ha-card.on .chip.active {
                    background: var(--hahue-fg);
                    color: var(--hahue-active-fg);
                }
                .chip:active,
                .pill:not(.disabled):active {
                    transform: scale(0.96);
                }
                .warning {
                    padding: 8px;
                    color: var(--error-color);
                }
            </style>

            <ha-card>
                <div class="head">
                    <div class="icon"><ha-icon id="icon"></ha-icon></div>
                    <div class="text">
                        <div class="name" id="name"></div>
                        <div class="state" id="state"></div>
                    </div>
                    <div class="slider-wrap">
                        <input type="range" class="slider" id="slider" min="1" max="100" step="1" aria-label="Brightness">
                    </div>
                    <button class="pill" id="pill">
                        <ha-icon id="pill-icon"></ha-icon>
                        <span id="pill-text"></span>
                    </button>
                </div>
                <div class="chips">${chips}</div>
            </ha-card>
        `;

        const card = this.shadowRoot.querySelector("ha-card");
        card.addEventListener("click", () => this._moreInfo());

        const slider = this.shadowRoot.getElementById("slider");
        slider.addEventListener("click", e => e.stopPropagation());
        slider.addEventListener("input", e => {
            e.stopPropagation();
            this._dragging = true;
            this._showSliderValue(parseInt(slider.value, 10));
            this._queueBrightness(parseInt(slider.value, 10));
        });
        slider.addEventListener("change", e => {
            e.stopPropagation();
            const pct = parseInt(slider.value, 10);
            this._dragging = false;
            this._heldPct = { pct, until: Date.now() + HAHUE_OPTIMISTIC_MS };
            this._sendBrightness(pct);
        });

        this.shadowRoot.getElementById("pill").addEventListener("click", e => {
            e.stopPropagation();
            this._pillTapped();
        });

        this.shadowRoot.querySelectorAll(".chip").forEach(chip => {
            chip.addEventListener("click", e => {
                e.stopPropagation();
                this._sceneTapped(parseInt(chip.dataset.index, 10));
            });
        });
    }

    // ---------- Update ----------

    _update() {
        const root = this.shadowRoot;
        const card = root.querySelector("ha-card");
        const light = this._hass.states[this.config.entity];

        if (!light) {
            root.getElementById("name").textContent = this.config.name ?? this.config.entity;
            root.getElementById("state").innerHTML = `<span class="warning">Entity not found</span>`;
            return;
        }

        const isOn = light.state === "on";
        const brightness = light.attributes.brightness;
        const pct = brightness != null ? Math.round((brightness / 255) * 100) : null;

        root.getElementById("name").textContent = this.config.name ?? light.attributes.friendly_name ?? this.config.entity;
        root.getElementById("icon").setAttribute("icon", this.config.icon ?? light.attributes.icon ?? "mdi:lightbulb-group");
        root.getElementById("state").textContent = isOn
            ? (pct != null ? `On · ${pct}%` : "On")
            : light.state === "unavailable" ? "Unavailable" : "Off";

        // Brightness slider (only shown when on and the room's lights are known)
        const showSlider = isOn && this._roomLights(light).length > 0;
        root.querySelector(".head").classList.toggle("has-slider", showSlider);
        if (showSlider) {
            const held = this._heldPct && Date.now() < this._heldPct.until ? this._heldPct.pct : null;
            if (this._dragging) {
                this._showSliderValue(parseInt(root.getElementById("slider").value, 10));
            } else if (held != null) {
                this._showSliderValue(held);
            } else if (pct != null) {
                root.getElementById("slider").value = Math.max(pct, 1);
                root.getElementById("slider").style.setProperty("--pct", `${pct}%`);
            }
        }

        // Colour
        card.classList.toggle("on", isOn);
        if (isOn) {
            const [r, g, b] = this._lightColour(light);
            const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
            const fg = lum > 0.55 ? "#1b1b1b" : "#ffffff";
            card.style.setProperty("--hahue-colour", `rgb(${r}, ${g}, ${b})`);
            card.style.setProperty("--hahue-fg", fg);
            card.style.setProperty("--hahue-active-fg", fg === "#1b1b1b" ? "#ffffff" : "#1b1b1b");
        } else {
            card.style.removeProperty("--hahue-colour");
            card.style.removeProperty("--hahue-fg");
            card.style.removeProperty("--hahue-active-fg");
        }

        // Auto pill
        const pill = root.getElementById("pill");
        const mode = this._autoMode(light);
        pill.classList.toggle("auto", mode === "auto");
        pill.classList.toggle("manual", mode === "manual");
        if (mode) {
            root.getElementById("pill-icon").setAttribute("icon", mode === "auto" ? "mdi:motion-sensor" : "mdi:hand-back-right-outline");
            root.getElementById("pill-text").textContent = mode === "auto" ? "Auto" : "Manual";
        }
        pill.classList.toggle("disabled", !this._pillTarget(light));

        // Active scene
        const active = isOn ? this._activeScene(light) : -1;
        root.querySelectorAll(".chip").forEach(chip => {
            chip.classList.toggle("active", parseInt(chip.dataset.index, 10) === active);
        });
    }

    // Returns "auto", "manual", or null (no pill)
    _autoMode(light) {
        const auto = this.config.auto;

        if (!auto || light.state !== "on") {
            return null;
        }

        if ((auto.method ?? "dynamics") === "brightness") {
            const threshold = auto.brightness_threshold ?? 127;
            return (light.attributes.brightness ?? 255) < threshold ? "auto" : "manual";
        }

        const expected = auto.dynamics ?? true;
        return String(light.attributes.dynamics) === String(expected) ? "auto" : "manual";
    }

    // Most recently run scene (manual or auto counterpart), if it ran around or after the lights last changed
    _activeScene(light) {
        const opt = this._optimistic;
        if (opt && Date.now() < opt.until) {
            return opt.index;
        }

        const lightChanged = new Date(light.last_changed).getTime();
        let best = -1;
        let bestTime = 0;

        this._scenes.forEach((s, i) => {
            for (const id of s.trackIds) {
                const t = this._lastRun(id);
                if (t && t > bestTime) {
                    best = i;
                    bestTime = t;
                }
            }
        });

        return bestTime >= lightChanged - HAHUE_SCENE_SLACK_MS ? best : -1;
    }

    _lastRun(entityId) {
        const e = this._hass.states[entityId];
        if (!e) {
            return 0;
        }

        const raw = entityId.startsWith("scene.") ? e.state : e.attributes.last_triggered;
        const t = raw ? new Date(raw).getTime() : NaN;
        return isNaN(t) ? 0 : t;
    }

    _lightColour(light) {
        const a = light.attributes;

        if (Array.isArray(a.rgb_color)) {
            return a.rgb_color;
        }

        if (a.color_temp_kelvin) {
            return this._kelvinToRgb(a.color_temp_kelvin);
        }

        if (Array.isArray(a.hs_color)) {
            return this._hsToRgb(a.hs_color[0], a.hs_color[1]);
        }

        return HAHUE_DEFAULT_COLOUR;
    }

    // ---------- Brightness ----------

    // Individual lights in the room: config list, an HA light group's members, or the entity itself if it's a single light
    _roomLights(light) {
        if (Array.isArray(this.config.lights)) {
            return this.config.lights;
        }

        const members = light.attributes.entity_id;
        if (Array.isArray(members)) {
            return members.filter(id => id.startsWith("light."));
        }

        if (light.attributes.is_hue_group) {
            return [];
        }

        return [this.config.entity];
    }

    _showSliderValue(pct) {
        const slider = this.shadowRoot.getElementById("slider");
        slider.value = pct;
        slider.style.setProperty("--pct", `${pct}%`);
        this.shadowRoot.getElementById("state").textContent = `On · ${pct}%`;
    }

    // Throttle calls while dragging so the lights follow without flooding HA
    _queueBrightness(pct) {
        const now = Date.now();
        clearTimeout(this._brightnessTimer);

        if (!this._lastBrightnessSent || now - this._lastBrightnessSent > HAHUE_SLIDER_THROTTLE_MS) {
            this._sendBrightness(pct);
            return;
        }

        this._brightnessTimer = setTimeout(() => this._sendBrightness(pct), HAHUE_SLIDER_THROTTLE_MS);
    }

    // Only adjusts lights that are already on, so lights that are off stay off
    _sendBrightness(pct) {
        clearTimeout(this._brightnessTimer);
        this._lastBrightnessSent = Date.now();

        const light = this._hass.states[this.config.entity];
        if (!light) {
            return;
        }

        const on = this._roomLights(light).filter(id => this._hass.states[id]?.state === "on");
        if (on.length === 0) {
            return;
        }

        this._hass.callService("light", "turn_on", { brightness_pct: pct }, { entity_id: on });
    }

    // ---------- Actions ----------

    _sceneTapped(index) {
        const s = this._scenes[index];
        if (!s) {
            return;
        }

        this._haptic();
        this._run(s.entity, s.actions);
        this._optimistic = { index, until: Date.now() + HAHUE_OPTIMISTIC_MS };
        this._update();
    }

    _pillTapped() {
        const light = this._hass.states[this.config.entity];
        const target = light ? this._pillTarget(light) : null;
        if (!target) {
            return;
        }

        this._haptic();
        this._run(target.entity, target.actions);
        this._optimistic = { index: target.index, until: Date.now() + HAHUE_OPTIMISTIC_MS };
        this._update();
    }

    // What the pill runs: Auto -> active scene's manual counterpart, Manual -> its auto counterpart (or the scene itself)
    _pillTarget(light) {
        const mode = this._autoMode(light);
        if (!mode || this._scenes.length === 0) {
            return null;
        }

        let index = this._activeScene(light);
        if (index < 0) {
            index = 0;
        }

        const s = this._scenes[index];

        if (mode === "auto") {
            return s.manual_entity || s.manual_actions
                ? { index, entity: s.manual_entity, actions: s.manual_actions }
                : null;
        }

        return s.auto_entity || s.auto_actions
            ? { index, entity: s.auto_entity, actions: s.auto_actions }
            : { index, entity: s.entity, actions: s.actions };
    }

    _run(entityId, actions) {
        if (Array.isArray(actions) && actions.length) {
            for (const a of actions) {
                const service = a.action ?? a.service;
                if (!service || !service.includes(".")) {
                    continue;
                }
                const [domain, name] = service.split(".");
                this._hass.callService(domain, name, a.data ?? {}, a.target);
            }
            return;
        }

        if (entityId) {
            const domain = entityId.split(".")[0];
            const target = { entity_id: entityId };
            if (domain === "scene" || domain === "script") {
                this._hass.callService(domain, "turn_on", {}, target);
            } else {
                this._hass.callService("homeassistant", "turn_on", {}, target);
            }
        }
    }

    // First scene/script entity referenced by a scene entry, used to work out which chip is active
    _trackedEntity(entityId, actions) {
        if (entityId) {
            return entityId;
        }

        if (!Array.isArray(actions)) {
            return null;
        }

        for (const a of actions) {
            const ids = [a.target?.entity_id, a.entity_id, a.data?.entity_id].flat().filter(Boolean);
            const found = ids.find(id => id.startsWith("script.") || id.startsWith("scene."));
            if (found) {
                return found;
            }

            const service = a.action ?? a.service ?? "";
            if (service.startsWith("script.") && !["script.turn_on", "script.turn_off", "script.toggle", "script.reload"].includes(service)) {
                return service;
            }
        }

        return null;
    }

    _moreInfo() {
        this.dispatchEvent(new CustomEvent("hass-more-info", {
            detail: { entityId: this.config.entity },
            bubbles: true,
            composed: true
        }));
    }

    _haptic() {
        this.dispatchEvent(new CustomEvent("haptic", { detail: "light", bubbles: true, composed: true }));
    }

    // ---------- Colour helpers ----------

    _kelvinToRgb(kelvin) {
        const t = Math.min(Math.max(kelvin, 1000), 40000) / 100;
        let r, g, b;

        if (t <= 66) {
            r = 255;
            g = 99.4708025861 * Math.log(t) - 161.1195681661;
            b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
        } else {
            r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
            g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
            b = 255;
        }

        const clamp = v => Math.round(Math.min(Math.max(v, 0), 255));
        return [clamp(r), clamp(g), clamp(b)];
    }

    _hsToRgb(h, s) {
        s /= 100;
        const k = n => (n + h / 60) % 6;
        const f = n => 1 - s * Math.max(0, Math.min(k(n), 4 - k(n), 1));
        return [Math.round(255 * f(5)), Math.round(255 * f(3)), Math.round(255 * f(1))];
    }

    // ---------- Lovelace ----------

    getCardSize() {
        return 2;
    }

    static getStubConfig(hass) {
        const light = Object.keys(hass.states).find(id => id.startsWith("light."));
        return { entity: light ?? "light.example", scenes: [] };
    }
}

customElements.define("hahue-card", HAHueCard);

window.customCards = window.customCards || [];
window.customCards.push({
    type: "hahue-card",
    name: "HAHue Card",
    description: "Hue-style room light card with scene buttons and motion auto/manual indicator."
});
