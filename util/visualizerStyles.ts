export const VISUALIZER_CSS = `
.ov {
  max-width:1280px;
  margin:0 auto;
  padding:24px 20px 56px;
  font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif
}
.ov h1 {font-size:22px;font-weight:650;margin:0 0 4px}
.ov .sub {opacity:.7;margin:0 0 20px;font-size:14px}
.ov-grid {
  display:grid;
  grid-template-columns:340px minmax(0,1fr);
  gap:28px;
  align-items:start
}
@media(max-width:920px) {
  .ov-grid {grid-template-columns:1fr}
}
@media(min-width:921px) {
  .ov-main {
    position:sticky;
    top:16px;
    max-height:calc(100vh - 32px);
    overflow-y:auto;
    overscroll-behavior:contain;
    padding-right:4px
  }
}
.ov-panel {display:flex;flex-direction:column;gap:18px}
.ov label.sel {
  display:flex;
  flex-direction:column;
  gap:6px;
  font-size:13px;
  font-weight:600
}
.ov fieldset label.sel {margin-top:12px}
.ov select,.ov input,.ov textarea {
  font:inherit;
  color:inherit;
  background:transparent;
  border:1px solid rgba(128,128,128,.45);
  border-radius:6px;
  padding:7px 9px;
  box-sizing:border-box;
  width:100%
}
.ov select {font-size:15px;padding:9px;background:#fff;color:#171717;color-scheme:light}
.ov select option,.ov select optgroup {background:#fff;color:#171717}
.ov textarea {resize:vertical;font-weight:400;font-size:14px}
.ov select:focus-visible,
.ov input:focus-visible,
.ov textarea:focus-visible,
.ov button:focus-visible {
  outline:2px solid #2f5597;
  outline-offset:1px
}
.ov fieldset {
  border:1px solid rgba(128,128,128,.35);
  border-radius:8px;
  padding:4px 14px 14px;
  margin:0;
  min-width:0
}
.ov legend {font-size:13px;font-weight:650;padding:0 6px}
.ov .row {
  display:grid;
  grid-template-columns:1fr 104px;
  gap:8px;
  align-items:center;
  margin-top:8px
}
.ov .row span.l {font-size:13px;line-height:1.25}
.ov .row small {display:block;opacity:.6;font-size:11px}
.ov .row input {text-align:right}
.ov .row input.client {background:rgba(255,235,0,.18)}
.ov .row input.bad {border-color:#b3261e}
.ov .sheet {
  border:1px solid rgba(128,128,128,.35);
  border-radius:8px;
  overflow:hidden;
  background:#fff
}
.ov .sheetbar {
  display:flex;
  justify-content:space-between;
  align-items:center;
  gap:12px;
  margin:0 0 10px
}
.ov .sheetbar h2 {font-size:16px;margin:0;font-weight:650}
.ov button {
  font:inherit;
  font-size:13px;
  color:inherit;
  background:transparent;
  border:1px solid rgba(128,128,128,.5);
  border-radius:6px;
  padding:7px 12px;
  cursor:pointer
}
.ov button:hover {background:rgba(128,128,128,.12)}
.ov button:disabled {opacity:.4;cursor:not-allowed}
.ov .strips {display:grid;gap:10px;margin-top:12px}
.ov .warn {
  border:1px solid #b3261e;
  border-radius:8px;
  padding:14px 16px;
  font-size:14px;
  color:#b3261e;
  background:rgba(179,38,30,.08)
}
.ov .status {
  display:inline-block;
  font-size:12px;
  font-weight:650;
  padding:3px 9px;
  border-radius:99px
}
.ov .status.ok {background:rgba(46,125,50,.16);color:#2e7d32}
.ov .status.bad {background:rgba(179,38,30,.14);color:#b3261e}
.ov table {
  width:100%;
  border-collapse:collapse;
  margin-top:16px;
  font-size:14px
}
.ov td {
  padding:7px 4px;
  border-bottom:1px solid rgba(128,128,128,.25)
}
.ov td.n {
  text-align:right;
  font-variant-numeric:tabular-nums;
  white-space:nowrap
}
.ov td.u {width:34px;opacity:.6;font-size:12px}
.ov tr.main td {font-weight:650}
.ov label.check {display:flex;gap:8px;align-items:center;margin-top:12px;font-size:13px;font-weight:600}
.ov label.check input {width:auto}
.ov .slot-need {font-weight:400;font-size:12px;opacity:.65}
.ov .slot-warn {font-weight:400;font-size:12px;color:#b3261e}
.ov select.bad {border-color:#b3261e}
.ov input:disabled {opacity:.6;cursor:not-allowed}
.ov table.recipe {margin-top:28px}
.ov table.recipe caption {text-align:left;font-size:13px;font-weight:650;padding-bottom:6px}
.ov table.recipe caption small {display:block;font-weight:400;font-size:12px;opacity:.7;margin-top:2px}
.ov table.recipe th {text-align:left;font-size:12px;font-weight:600;opacity:.65;padding:6px 4px;border-bottom:1px solid rgba(128,128,128,.35)}
.ov table.recipe th.n {text-align:right}
.ov table.recipe td small {display:block;font-size:11px;opacity:.6}
.ov table.recipe td .u {opacity:.6;font-size:12px}
.ov table.recipe tr.bad td {color:#b3261e}
.ov table.recipe tfoot td {border-bottom:none}
.ov table.recipe tfoot tr:first-child td {border-top:1px solid rgba(128,128,128,.35);padding-top:10px}
.ov table.recipe input.cell {width:76px;text-align:right;padding:4px 6px;font-variant-numeric:tabular-nums}
.ov table.recipe input.cell.edited {border-color:#d9a400;background:rgba(217,164,0,.12)}
.ov table.recipe td.act {white-space:nowrap;text-align:right;width:1%}
.ov table.recipe td.act button {padding:3px 8px;font-size:13px;margin-left:4px}
.ov table.recipe tr.add td {border-bottom:none;padding-top:12px;vertical-align:top}
.ov table.recipe tr.add select {font-size:13px;padding:5px 7px}
.ov table.recipe tr.add .free {display:flex;gap:6px;margin-top:6px}
.ov table.recipe tr.add .free .unit {width:60px;flex:none}
.ov button.link {border:none;background:none;padding:0;text-decoration:underline;cursor:pointer;color:inherit;font:inherit}
.ov .legend {
  display:flex;
  gap:16px;
  flex-wrap:wrap;
  font-size:12px;
  opacity:.75;
  margin-top:10px
}
.ov .legend i {
  display:inline-block;
  width:12px;
  height:12px;
  border:1px solid #1d2733;
  vertical-align:-2px;
  margin-right:5px
}
.ov-side { display: flex; flex-direction: column; gap: 16px; min-width: 0; }

.ov-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
.ov-actions .hint { flex-basis: 100%; margin: 0; font-size: 12px; color: #b3261e; }

.ov-card {
  border:1px solid rgba(128,128,128,.35);
  border-radius:10px;
  padding:14px 16px 16px;
}
.ov-projcard {display:flex;flex-direction:column;gap:14px;margin-bottom:24px}
.card-head {display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.card-head h2 {font-size:16px;margin:0;font-weight:650}
.card-head h2 span {font-weight:500;opacity:.75}
.card-head-actions {display:flex;align-items:center;gap:12px}
.ov .muted {font-size:13px;opacity:.65}
.ov button.primary {font-weight:600;background:#2f5597;border-color:#2f5597;color:#fff}
.ov button.primary:hover {background:#264a85}
.order-grid {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
@media(max-width:920px) {.order-grid {grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:520px) {.order-grid {grid-template-columns:1fr}}
.order-notes summary {font-size:13px;font-weight:600;cursor:pointer}
.order-notes textarea {margin-top:8px}
.ov .step {
  display:inline-grid;place-items:center;
  width:18px;height:18px;margin-right:6px;
  border-radius:99px;background:#2f5597;color:#fff;
  font-size:11px;font-weight:700;vertical-align:1px
}
.ov .step-l {display:inline-flex;align-items:center}

.ov-project {border-top:1px solid rgba(128,128,128,.25);padding-top:12px}
.proj-head {
display: flex; justify-content: space-between; align-items: center;
margin-bottom: 10px;
}
.proj-head h3 { font-size: 14px; margin: 0; font-weight: 650; }
.proj-empty { margin: 0; font-size: 13px; color: #5b6572; }

.proj { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 8px; }
.proj li {
display: grid;
grid-template-columns: 1fr auto auto;
gap: 4px 10px;
align-items: center;
padding: 8px 10px;
border: 1px solid #e3e7ec;
border-radius: 8px;
}
.proj li.editing { border-color: #2563eb; background: #eff5ff; }

.proj-name {
text-align: left; background: none; border: 0; padding: 0;
font-weight: 600; cursor: pointer; min-width: 0;
}
.proj-meta { grid-column: 1 / -1; font-size: 12px; color: #5b6572; }

.qty { display: flex; align-items: center; gap: 6px; }
.ov .qty button, .ov .proj-del {
  width: 26px; height: 26px; padding: 0; line-height: 1;
  display: inline-flex; align-items: center; justify-content: center;
}
.qty span { min-width: 20px; text-align: center; font-variant-numeric: tabular-nums; }

/* ── saved projects (Supabase) ── */
.ov-bar {display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px}
.ov-bar-actions {display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.save-status {font-size:13px;opacity:.75}
.save-status.saved {color:#1e7a3c;opacity:1}
.save-status.error {color:#b3261e;opacity:1;font-weight:600}
.ov .login-error {margin:0 0 12px;font-size:13px;color:#b3261e}
.ov-login {max-width:380px;margin-top:20px}
.ov-login h2 {font-size:16px;margin:0 0 4px;font-weight:650}
.ov-login form {display:flex;flex-direction:column;gap:12px;margin-top:14px}
.picker {
  border:1px solid rgba(128,128,128,.35);border-radius:10px;
  padding:12px 14px;margin-bottom:16px
}
.picker-head {display:flex;gap:10px;margin-bottom:10px}
.picker-head input {flex:1}
.picker-list {
  list-style:none;margin:0;padding:0;max-height:360px;overflow-y:auto;
  display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:8px
}
.picker-list li {
  display:flex;align-items:flex-start;gap:8px;
  padding:8px 10px;border:1px solid #e3e7ec;border-radius:8px
}
.picker-list li.current {border-color:#2563eb;background:#eff5ff}
.ov button.picker-open {
  flex:1;min-width:0;text-align:left;background:none;border:0;padding:0;
  display:flex;flex-direction:column;gap:2px;cursor:pointer
}
.ov button.picker-open:hover {background:none}
.picker-open b {font-size:14px}
.picker-open .muted {font-size:12px}
`;
