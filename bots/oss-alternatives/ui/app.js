// Solo muestra el proyecto seleccionado de app/state.json: alternativas verificadas, especificación limpia,
// plan y riesgos. Cambiar datos es siempre un send() al Bot; la interfaz no escribe nada.
import { html, mount, useBot, useState, Page, Section, Card, Stack, Row, Grid, Field, Table, Link, Empty, Notice } from "/amb/botapp/kit/kit.js";

const VIEWS = ["candidates", "spec"];

function when(iso, lang) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric" });
}

function App() {
  const bot = useBot();
  const [tab, setTab] = useState(null);
  const [picked, setPicked] = useState(null);
  const [draft, setDraft] = useState("");
  if (!bot.ready) return null;

  const t = bot.t;
  const state = bot.state || {};
  const projects = Array.isArray(state.projects) ? state.projects : [];
  const current = projects.find((p) => p.id === (picked || state.selectedId)) || projects[0] || null;
  const view = tab && VIEWS.includes(tab) ? tab : state.view === "spec" ? "spec" : "candidates";

  const submit = (e) => {
    e.preventDefault();
    const target = draft.trim();
    if (!target || bot.busy) return;
    bot.send(t("action.research", { target }), { type: "research", target });
    setDraft("");
  };

  const form = html`<form class="oa-form" onSubmit=${submit}>
    <${Field} label=${t("form.label")} placeholder=${t("form.placeholder")} value=${draft} onInput=${(e) => setDraft(e.currentTarget.value)} />
    <button type="submit" class="btn primary" disabled=${bot.busy || !draft.trim()}>${t("form.start")}</button>
  </form>`;

  const head = html`<${Card}>
    ${form}
    <p class="kit-foot">${t("form.hint")}</p>
  <//>`;

  if (!current) {
    return html`<${Page} title=${state.title || t("empty.title")}>
      ${head}
      <${Empty}>${t("empty.body")}<//>
    <//>`;
  }

  const candidates = Array.isArray(current.candidates) ? current.candidates : [];
  const features = Array.isArray(current.features) ? current.features : [];
  const plan = Array.isArray(current.plan) ? current.plan : [];
  const risks = Array.isArray(current.risks) ? current.risks : [];

  const switcher = projects.length > 1
    ? html`<${Row}>${projects.map((p) => html`<button type="button" key=${p.id} class=${`btn sm${p.id === current.id ? " on" : ""}`} aria-pressed=${p.id === current.id ? "true" : "false"} onClick=${() => setPicked(p.id)}>${p.target}</button>`)}<//>`
    : null;

  const tabs = html`<div class="kit-tabs" role="tablist">
    ${VIEWS.map((v) => html`<button type="button" key=${v} role="tab" aria-selected=${view === v ? "true" : "false"} onClick=${() => setTab(v)}>${t(`view.${v}`)}</button>`)}
  </div>`;

  const meta = html`<p class="kit-foot">
    ${current.status ? t(`status.${current.status}`) : ""}${current.updatedAt ? ` · ${t("meta.updated")} ${when(current.updatedAt, bot.lang)}` : ""}${current.sample ? ` · ${t("sample")}` : ""}
  </p>`;

  const alternatives = html`<${Section} title=${t("candidates.title")}>
    ${candidates.length
      ? html`<${Card}><${Table}
          columns=${[
            { title: t("candidates.name"), render: (c) => (c.url ? html`<${Link} href=${c.url}>${c.name}<//>` : c.name) },
            { title: t("candidates.license"), key: "license" },
            { title: t("candidates.fit"), render: (c) => t(`fit.${c.fit || "partial"}`) },
            { title: t("candidates.note"), key: "note" },
          ]}
          rows=${candidates}
          rowKey=${(c, i) => c.name || i}
        /><//>`
      : html`<${Empty}>${t("candidates.empty")}<//>`}
  <//>`;

  const spec = html`<${Stack}>
    <${Section} title=${t("spec.title")}>
      ${features.length
        ? html`<${Grid}>${features.map((f) => html`<${Card} key=${f.name}>
            <strong>${f.name}</strong>
            ${f.evidence && html`<p class="t-meta">${t("spec.evidence")}: ${f.evidence}</p>`}
            ${f.build && html`<p>${t("spec.build")}: ${f.build}</p>`}
          <//>`)}<//>`
        : html`<${Empty}>${t("spec.empty")}<//>`}
    <//>
    ${plan.length ? html`<${Section} title=${t("plan.title")}><ol class="oa-list">${plan.map((p) => html`<li key=${p.step}>${p.text}</li>`)}</ol><//>` : null}
    ${risks.length ? html`<${Section} title=${t("risks.title")}><ul class="oa-list">${risks.map((r) => html`<li key=${r}>${r}</li>`)}</ul><//>` : null}
  <//>`;

  return html`<${Page} title=${state.title} sub=${`${current.target}${current.url ? ` · ${current.url}` : ""}`}>
    ${head}
    ${current.verdict === "not-allowed" ? html`<${Notice}>${t("blocked")}<//>` : null}
    ${switcher}
    ${meta}
    ${current.summary ? html`<p class="t-meta">${current.summary}</p>` : null}
    ${tabs}
    ${view === "spec" ? spec : alternatives}
    <p class="kit-foot">${t("legal")}</p>
  <//>`;
}

mount(App);
