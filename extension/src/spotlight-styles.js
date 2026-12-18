export const SPOTLIGHT_CSS = String.raw`
:host, :root {
  color-scheme: light dark;
  --bg-primary: 240 8% 96%;
  --bg-secondary: 240 6% 93%;
  --bg-tertiary: 240 6% 90%;
  --bg-elevated: 240 10% 99%;
  --accent: 174 72% 36%;
  --accent-hover: 174 72% 30%;
  --text-primary: 240 10% 12%;
  --text-secondary: 240 6% 38%;
  --text-muted: 240 5% 50%;
  --border: 240 8% 86%;
  --success: 174 50% 32%;
  --scrim: 240 10% 8%;
  --scrim-alpha: 0.28;
  --glow: 174 72% 40%;
  --shadow: 0 24px 60px -12px hsl(240 20% 20% / 0.22), 0 8px 20px -8px hsl(240 20% 20% / 0.16);
  --font: "SF Pro Text", "Segoe UI", system-ui, sans-serif;
  --mono: ui-monospace, "SF Mono", Menlo, monospace;
}

@media (prefers-color-scheme: dark) {
  :host, :root {
    --bg-primary: 240 8% 8%;
    --bg-secondary: 240 7% 12%;
    --bg-tertiary: 240 7% 16%;
    --bg-elevated: 240 8% 11%;
    --accent: 174 68% 48%;
    --accent-hover: 174 72% 58%;
    --text-primary: 240 8% 94%;
    --text-secondary: 240 6% 64%;
    --text-muted: 240 5% 48%;
    --border: 240 6% 20%;
    --success: 174 50% 46%;
    --scrim: 240 10% 2%;
    --scrim-alpha: 0.45;
    --glow: 174 70% 50%;
    --shadow: 0 28px 70px -12px hsl(240 40% 2% / 0.7), 0 8px 24px -8px hsl(240 40% 2% / 0.5);
  }
}

* { box-sizing: border-box; }

.layer {
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 18vh 16px 24px;
  font-family: var(--font);
  font-size: 14px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}

.layer.page {
  position: relative;
  inset: auto;
  min-height: 100vh;
  padding-top: 14vh;
}

.scrim {
  position: absolute;
  inset: 0;
  background: hsl(var(--scrim) / var(--scrim-alpha));
  animation: scrim-in 0.2s ease-out;
}

@keyframes scrim-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.spotlight {
  position: relative;
  width: min(620px, 100%);
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: hsl(var(--text-primary));
}

@keyframes spot-in {
  from { opacity: 0; transform: translateY(-8px) scale(0.98); }
  to { opacity: 1; transform: none; }
}

@keyframes glow-pulse {
  0%, 100% {
    box-shadow:
      0 0 0 1px hsl(var(--glow) / 0.42),
      0 0 18px hsl(var(--glow) / 0.28),
      0 0 48px hsl(var(--glow) / 0.16),
      var(--shadow);
  }
  50% {
    box-shadow:
      0 0 0 1px hsl(var(--glow) / 0.62),
      0 0 28px hsl(var(--glow) / 0.42),
      0 0 72px hsl(var(--glow) / 0.22),
      var(--shadow);
  }
}

.spot-search {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 15px 18px;
  border: 1px solid hsl(var(--glow) / 0.45);
  border-radius: 14px;
  background: hsl(var(--bg-elevated));
  box-shadow:
    0 0 0 1px hsl(var(--glow) / 0.42),
    0 0 18px hsl(var(--glow) / 0.28),
    0 0 48px hsl(var(--glow) / 0.16),
    var(--shadow);
  animation:
    spot-in 0.22s cubic-bezier(0.16, 1, 0.3, 1),
    glow-pulse 3.2s ease-in-out 0.22s infinite;
}

.spot-mark {
  width: 19px;
  height: 19px;
  flex-shrink: 0;
  fill: hsl(var(--accent));
}

.spot-input {
  flex: 1;
  min-width: 0;
  border: none;
  background: none;
  color: hsl(var(--text-primary));
  font: inherit;
  font-size: 16.5px;
  outline: none;
}

.spot-input::placeholder { color: hsl(var(--text-muted)); }

kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border: 1px solid hsl(var(--border));
  border-radius: 5px;
  background: hsl(var(--bg-tertiary));
  color: hsl(var(--text-secondary));
  font-family: inherit;
  font-size: 10.5px;
  font-weight: 500;
}

.esc { font-size: 10px; }

.spot-dropdown {
  display: flex;
  flex-direction: column;
  max-height: min(380px, 56vh);
  border: 1px solid hsl(var(--glow) / 0.22);
  border-radius: 14px;
  background: hsl(var(--bg-elevated));
  box-shadow:
    0 0 24px hsl(var(--glow) / 0.12),
    var(--shadow);
  overflow: hidden;
  animation: spot-in 0.18s cubic-bezier(0.16, 1, 0.3, 1);
}

@media (prefers-reduced-motion: reduce) {
  .scrim,
  .spot-search,
  .spot-dropdown { animation: none; }
}

.spot-dropdown[hidden] { display: none; }

.spot-results {
  flex: 1;
  overflow-y: auto;
  padding: 6px;
}

.row {
  display: block;
  width: 100%;
  padding: 9px 12px;
  border: none;
  border-radius: 9px;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  position: relative;
}

.row + .row { margin-top: 1px; }

.row.is-active,
.row:hover { background: hsl(var(--accent) / 0.13); }

.row.is-active::before {
  content: "";
  position: absolute;
  left: 3px;
  top: 11px;
  bottom: 11px;
  width: 2.5px;
  border-radius: 2px;
  background: hsl(var(--accent));
}

.row-text {
  font-family: var(--mono);
  font-size: 12.5px;
  line-height: 1.5;
  color: hsl(var(--text-primary));
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.row-text mark {
  padding: 0 1px;
  border-radius: 3px;
  background: hsl(var(--accent) / 0.32);
  color: inherit;
}

.row-meta {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 5px;
  font-size: 11.5px;
  color: hsl(var(--text-muted));
}

.row-source {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: hsl(var(--text-secondary));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 240px;
}

.source-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: hsl(var(--accent));
  flex-shrink: 0;
}

.row-sep { opacity: 0.5; }

.row-empty {
  padding: 34px 16px;
  text-align: center;
  color: hsl(var(--text-muted));
  font-size: 13px;
}

.spot-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 14px;
  border-top: 1px solid hsl(var(--border));
  background: hsl(var(--bg-secondary));
  font-size: 11.5px;
  color: hsl(var(--text-muted));
}

.foot-hints { display: flex; gap: 15px; flex-wrap: wrap; }
.foot-hints span { display: inline-flex; align-items: center; gap: 4px; }
.foot-meta { display: flex; align-items: center; gap: 6px; white-space: nowrap; }
.foot-sep { opacity: 0.5; }

.local-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: hsl(var(--success));
  box-shadow: 0 0 0 3px hsl(var(--success) / 0.16);
}

.toast {
  position: fixed;
  left: 50%;
  bottom: 26px;
  transform: translate(-50%, 12px);
  padding: 9px 16px;
  border-radius: 10px;
  background: hsl(var(--text-primary));
  color: hsl(var(--bg-primary));
  font-family: var(--font);
  font-size: 12.5px;
  font-weight: 500;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.18s, transform 0.18s;
  z-index: 2147483647;
}

.toast.show {
  opacity: 1;
  transform: translate(-50%, 0);
}

body.palette {
  margin: 0;
  background: hsl(var(--bg-primary));
}
`;
