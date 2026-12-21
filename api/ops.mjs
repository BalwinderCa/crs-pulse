// admin.crspulse.com (crspulse.com/pulse-hq redirects here): the login
// form, or the dashboard shell once signed in. The shell holds no data; its script fetches
// /api/ops-stats, which checks the session cookie itself. Not linked from the site, not in
// the sitemap, noindex. Look: the Creliq "Revenue Analytics Dashboard" Dribbble shot
// (soft grey canvas, white rounded cards, black pill toggles, gauge + smooth area chart).
import { randomBytes } from 'node:crypto';
import { isAuthed, isTrustedDevice, privateHeaders } from './_ops-auth.mjs';

const LIGHT = `color-scheme:light;--bg:#e7e7e7;--canvas:#f4f4f4;--surface:#ffffff;--raise:#f3f3f3;--ink:#151515;--ink2:#5b5b5b;--ink3:#8c8c8c;
--line:#ececec;--track:#e6e6e6;--shadow:0 1px 2px rgba(0,0,0,.03);
--s1:#2eb872;--s2:#f2a900;--s3:#6c5ce7;--s4:#2f8fe0;--s5:#e8618c;--good:#1f9d55;--bad:#d64545;--focus:#2eb872`;
const DARK = `color-scheme:dark;--bg:#0b0b0b;--canvas:#141414;--surface:#1e1e1e;--raise:#272727;--ink:#f2f2f2;--ink2:#bcbcbc;--ink3:#868686;
--line:#2b2b2b;--track:#303030;--shadow:none;
--s1:#3ccf86;--s2:#e0a000;--s3:#8a7cf0;--s4:#4aa3ee;--s5:#e5739a;--good:#46c67f;--bad:#ee6b6b;--focus:#3ccf86`;

const CSS = `
:root{${LIGHT}}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){${DARK}}}
:root[data-theme="dark"]{${DARK}}
*{box-sizing:border-box}html,body{margin:0}
body{background:var(--bg);color:var(--ink);font:14px/1.45 ui-sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
button{font:inherit;cursor:pointer;color:var(--ink)}
button:focus-visible,input:focus-visible,a:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
.ico{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.mark{width:30px;height:30px;border-radius:9px;background:var(--ink);color:var(--surface);display:grid;place-items:center;flex:none}
.mark .ico{width:18px;height:18px;stroke-width:2.2}

/* Shell: sidebar on the grey canvas, the main area as one big white panel */
.shell{display:grid;grid-template-columns:252px minmax(0,1fr);min-height:100vh}
.side{position:sticky;top:0;height:100vh;display:flex;flex-direction:column;gap:22px;padding:20px 14px;background:var(--side)}
.brand{display:flex;align-items:center;gap:10px;padding:2px 8px;font-weight:650;font-size:15px}
.brand small{display:block;font-weight:400;font-size:11.5px;color:var(--ink3)}
.side nav{display:flex;flex-direction:column;gap:2px}
.navi{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:10px;color:var(--ink2);text-decoration:none;font-size:13.5px}
.navi:hover{background:var(--raise)}
.navi[aria-current="page"]{background:var(--surface);color:var(--ink);font-weight:600;box-shadow:var(--shadow)}
.navi small{margin-left:auto;font-size:11px;color:var(--ink3);font-weight:400}
.side-foot{margin-top:auto;display:flex;flex-direction:column;gap:2px}
.side-foot button{border:0;background:none;text-align:left;width:100%}
.panel{margin:12px 12px 12px 0;background:var(--surface);border-radius:28px;box-shadow:var(--shadow);min-width:0;display:flex;flex-direction:column}
.top{display:flex;align-items:center;gap:12px;padding:16px 24px;border-bottom:1px solid var(--line)}
.top h1{font-size:18px;margin:0;letter-spacing:-.01em;flex:1}
.main{padding:20px 24px 40px;width:100%;min-width:0}
.ovr{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:14px}
.ovr h2{font-size:16px;margin:0}

/* Pill segmented control (Days / Week / Month) */
.seg{display:inline-flex;gap:6px}
.seg button{border:1px solid var(--line);background:var(--surface);border-radius:999px;padding:5px 13px;font-size:12.5px;color:var(--ink2)}
.seg button:hover{color:var(--ink)}
.seg button[aria-pressed="true"]{background:var(--ink);border-color:var(--ink);color:var(--surface)}
.seg button:disabled{opacity:.4;cursor:default}
.seg.icons button{padding:6px 8px;display:grid;place-items:center}

h2{font-size:14px;font-weight:600;margin:0}
.sub{color:var(--ink3);font-size:12.5px}
.card{background:var(--raise);border:0;border-radius:24px;padding:22px;min-width:0;overflow-x:auto}
.card-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:2px}.card-h h2{flex:1}

/* KPI tiles */
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr));gap:10px;margin-bottom:12px;padding:8px;background:var(--raise);border-radius:24px}
.kpi{background:var(--surface);border-radius:18px;padding:16px 18px;box-shadow:none;min-width:0}
.kpi .l{display:flex;align-items:center;gap:8px;color:var(--ink);font-size:13px;font-weight:500}
.kpi .l .ico{color:var(--ink2)}
.kpi .v{font-size:30px;font-weight:650;letter-spacing:-.03em;font-variant-numeric:tabular-nums;margin:10px 0 2px}
.d{font-size:12px;color:var(--ink3);font-variant-numeric:tabular-nums}
.up,.down{display:inline-block;padding:1px 8px;border-radius:999px;font-weight:600;font-size:12px}
.up{color:var(--good);background:color-mix(in srgb,var(--good) 14%,transparent)}.down{color:var(--bad);background:color-mix(in srgb,var(--bad) 14%,transparent)}
.minis{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:12px;margin-bottom:12px}
.mini{background:var(--raise);border:0;border-radius:20px;padding:14px 16px;min-width:0}
.mini .l{font-size:12px;color:var(--ink3)}.mini .v{font-size:18px;font-weight:600;font-variant-numeric:tabular-nums;margin:2px 0}

.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:12px;margin-bottom:12px}
.grid.two{grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr))}
.grid.hero{grid-template-columns:minmax(0,1fr) minmax(0,2fr)}
@media (max-width:1060px){.grid.hero{grid-template-columns:minmax(0,1fr)}}
.wide{grid-column:1/-1}
h2.sec{font-size:16px;margin:28px 0 2px}.sec-sub{margin-bottom:12px}code{font-size:12px}

/* Charts */
svg{display:block;width:100%;height:auto;overflow:visible}
.axis{fill:var(--ink3);font-size:11px;font-variant-numeric:tabular-nums}
.axis.big{font-size:20px}
.grid-l{stroke:var(--line);stroke-width:1}
.legend{display:flex;gap:14px;font-size:12px;color:var(--ink2);margin:8px 0 4px}.legend i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;vertical-align:1px}
.area-wrap{position:relative;margin-top:12px;touch-action:pan-y}
.guide line{stroke:var(--s1);stroke-width:1.5;stroke-dasharray:3 4}
.guide circle{fill:var(--s1);stroke:var(--surface);stroke-width:3}
.bub{position:absolute;pointer-events:none;background:var(--surface);border:1px solid var(--line);box-shadow:0 6px 20px rgba(0,0,0,.08);border-radius:10px;padding:6px 10px;white-space:nowrap;transform:translate(-50%,calc(-100% - 14px))}
.bub.l{transform:translate(-12%,calc(-100% - 14px))}.bub.r{transform:translate(-88%,calc(-100% - 14px))}
.bub small{display:block;font-size:10.5px;color:var(--ink3);text-transform:uppercase;letter-spacing:.03em}
.bub b{font-size:17px;font-weight:600;font-variant-numeric:tabular-nums}
.gauge{position:relative;max-width:300px;margin:14px auto 0}
.gauge .c{position:absolute;left:0;right:0;bottom:0;text-align:center}
.gauge .c b{display:block;font-size:30px;font-weight:600;letter-spacing:-.02em;font-variant-numeric:tabular-nums;line-height:1.1}
.src{list-style:none;margin:16px 0 0;padding:0;display:grid;gap:9px;font-size:13px}
.src li{display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;gap:10px;align-items:center}
.src i{width:8px;height:8px;border-radius:50%}
.src span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink2)}
.src em{font-style:normal;color:var(--ink3);font-variant-numeric:tabular-nums;min-width:38px;text-align:right}
.src b{font-weight:500;font-variant-numeric:tabular-nums;min-width:64px;text-align:right}
.bars{display:grid;grid-template-columns:minmax(0,max-content) 1fr auto;gap:8px 12px;align-items:center;font-size:13px;margin-top:12px}
.bars .k{color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:150px}
.bars .t{height:8px;background:var(--track);border-radius:999px;overflow:hidden}.bars .f{height:100%;background:var(--s1);border-radius:999px}
.bars .n{font-variant-numeric:tabular-nums;text-align:right}
table{width:100%;border-collapse:collapse;font-size:13px;margin-top:10px}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid var(--line)}
th{color:var(--ink3);font-weight:500;font-size:12px}tr:last-child td{border-bottom:0}td.num,th.num{text-align:right;font-variant-numeric:tabular-nums}
#tip{position:fixed;pointer-events:none;background:var(--surface);color:var(--ink);border:1px solid var(--line);box-shadow:0 6px 20px rgba(0,0,0,.1);font-size:12px;padding:6px 9px;border-radius:8px;opacity:0;transition:opacity .08s;z-index:9;white-space:nowrap}
.msg{padding:40px 0;text-align:center;color:var(--ink2)}
details.card summary{cursor:pointer;list-style:none;display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}details.card summary::-webkit-details-marker{display:none}
details.card summary h2::before{content:'▸ ';color:var(--ink3)}details.card[open] summary h2::before{content:'▾ '}

/* Phone: sidebar becomes a top bar, the panel goes edge to edge */
@media (max-width:760px){.shell{grid-template-columns:minmax(0,1fr)}
.side{position:sticky;height:auto;flex-direction:row;align-items:center;gap:8px;padding:10px 16px;z-index:5;flex-wrap:wrap;border-bottom:1px solid var(--line)}
.brand span{display:none}.side nav{flex-direction:row;flex:1}.navi{padding:7px 10px}.navi small{display:none}
.side-foot{margin:0;flex-direction:row}.side-foot .navi span,.side-foot #forget{display:none}
.panel{margin:0;border-radius:0;box-shadow:none}.top{padding:12px 16px}.main{padding:16px 16px 40px}}


/* Look after Zajno's "Skymetrics" Shopify dashboard shot: grey canvas, floating white sidebar and cards, one green accent, mono numerals */
:root{--mono:ui-monospace,"SF Mono","JetBrains Mono",Menlo,Consolas,monospace}
body{background:var(--bg)}
.shell{grid-template-columns:240px minmax(0,1fr);gap:12px;padding:12px}
.side{position:sticky;top:12px;height:calc(100vh - 24px);background:var(--surface);border-radius:22px;padding:18px 12px;gap:18px}
.brand{padding:2px 8px;font-weight:600;font-size:15px}.mark{width:28px;height:28px;border-radius:9px}
.navi{gap:11px;padding:9px 10px;border-radius:11px;color:var(--ink2);font-size:13.5px}
.navi .ico{width:17px;height:17px;padding:0;background:none;color:inherit;border-radius:0;box-sizing:border-box;stroke-width:1.6}
.navi:hover{background:var(--raise)}
.navi[aria-current="page"]{background:var(--raise);color:var(--ink);font-weight:500;box-shadow:none}
.navi[aria-current="page"] .ico{background:none;color:var(--ink)}
.panel{margin:0;background:var(--canvas);border-radius:22px;box-shadow:none}
.top{border-bottom:0;padding:22px 28px 4px}
.top h1{font-size:28px;font-weight:500;letter-spacing:-.025em}
.main{padding:8px 28px 40px;width:100%;min-width:0}
.ovr{margin-bottom:12px}.ovr h2{display:none}
.card{background:var(--surface);border:0;border-radius:18px;padding:20px;box-shadow:none}
.card h2,.card-h h2{font-weight:500;font-size:14.5px}
.kpis{background:none;padding:0;gap:12px;border-radius:0}
.kpi{position:relative;background:var(--surface);border-radius:18px;padding:16px 18px;box-shadow:none}
.kpi .l{font-size:12.5px;font-weight:400;color:var(--ink2)}.kpi .l .ico{display:none}
.kpi .v{font:500 25px/1.15 var(--mono);letter-spacing:-.03em;margin:14px 0 8px}
.kpi .d .up,.kpi .d .down{position:absolute;top:14px;right:14px}
.up,.down{display:inline-block;padding:2px 7px;border-radius:7px;font-weight:600;font-size:11.5px}
.up{color:var(--good);background:color-mix(in srgb,var(--good) 14%,transparent)}
.down{color:var(--bad);background:color-mix(in srgb,var(--bad) 14%,transparent)}
.mini{background:var(--surface);border:0;border-radius:16px}.mini .v{font-family:var(--mono);font-weight:500}
.seg button{background:var(--surface);border:0;color:var(--ink2);border-radius:12px;padding:7px 13px}
.seg button[aria-pressed="true"]{background:var(--ink);color:var(--surface)}
.seg.icons button{padding:8px 9px}
.selpill{display:inline-flex;align-items:center;gap:8px;background:var(--surface);border-radius:12px;padding:0 10px;height:34px;color:var(--ink)}
.selpill select{border:0;background:none;font:inherit;font-size:12.5px;color:inherit;outline:0;cursor:pointer;padding-right:4px}
.selpill[hidden]{display:none}
.gauge .c b,.bub b,.axis.big{font-family:var(--mono)}
td.gr{color:var(--good);font-weight:600}
/* Dashboard page */
.chead{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap;margin-bottom:8px}
.pairs{display:flex;gap:28px;flex-wrap:wrap}
.pl{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--ink2)}.pl i{width:7px;height:7px;border-radius:50%}
.pv{font:500 26px/1.2 var(--mono);letter-spacing:-.03em;display:flex;align-items:center;gap:8px;margin-top:4px}
.hero2{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:12px;margin-bottom:12px}
.grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:12px}
@media (max-width:1100px){.hero2,.grid3{grid-template-columns:minmax(0,1fr)}}
.arc{position:relative;max-width:300px;margin:18px auto 0}
.arc .ac{position:absolute;left:0;right:0;bottom:2px;text-align:center}
.arc .ac b{display:block;font:500 34px/1.1 var(--mono);letter-spacing:-.03em}.arc .ac span{font-size:12px;color:var(--ink3)}
.arcfoot{display:flex;justify-content:space-between;border-top:1px solid var(--line);margin-top:16px;padding-top:12px;font-size:12.5px;color:var(--ink2)}
.arcfoot b{font-family:var(--mono);font-weight:500;color:var(--ink)}
.wd{display:flex;gap:12px;align-items:flex-end;height:150px;margin-top:16px}
.wc{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:8px;min-width:0}
.wb{width:100%;max-width:26px;border-radius:7px;background:var(--track)}.wb.hi{background:var(--s1)}
.wl{font-size:11.5px;color:var(--ink3)}.wl.hi{color:var(--ink);font-weight:600}
.wv{font:500 11px var(--mono);color:var(--ink)}
.stack{display:flex;gap:3px;height:10px;margin:18px 0 14px}.stack i{display:block;border-radius:99px;min-width:6px}
.rows{display:grid;gap:12px;margin-top:14px}
.rows .row{display:flex;align-items:center;gap:10px;font-size:13px;color:var(--ink2)}
.rows .row i{width:8px;height:8px;border-radius:50%;flex:none}
.rows .row span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rows .row b{font:500 13px var(--mono);color:var(--ink)}
.rows .row .d{min-width:92px;text-align:right}
@media (max-width:760px){.shell{grid-template-columns:minmax(0,1fr);padding:0;gap:0}
.side{position:sticky;top:0;height:auto;border-radius:0;flex-direction:row;align-items:center;padding:10px 14px}
.panel{border-radius:0}.top{padding:14px 16px 2px}.top h1{font-size:22px}.main{padding:8px 16px 40px}}

/* CRS Pulse mark + collapsible sidebar */
.mark{background:none;overflow:hidden;color:inherit}.mark img{display:block;width:100%;height:100%;border-radius:9px}
.sidetoggle{margin-left:auto;border:0;background:none;color:var(--ink3);width:30px;height:30px;border-radius:9px;display:grid;place-items:center;padding:0}
.sidetoggle:hover{background:var(--raise);color:var(--ink)}
.shell{transition:grid-template-columns .2s ease}
@media (min-width:761px){
.shell.collapsed{grid-template-columns:76px minmax(0,1fr)}
.collapsed .side{padding:18px 10px}
.collapsed .brand{flex-direction:column;gap:10px;padding:0;align-items:center}
.collapsed .sidetoggle{margin:0}
.collapsed .brand .bn,.collapsed .nl,.collapsed .navi small,.collapsed .caret,.collapsed .nbadge,.collapsed .navi.sub{display:none}
.collapsed .navi{justify-content:center;padding:11px 0}
.collapsed .navgroup summary{justify-content:center}}
@media (max-width:760px){.sidetoggle{display:none}}

/* Sidebar group (Community: Dashboard, Timelines) */
.navgroup summary{list-style:none;cursor:pointer}.navgroup summary::-webkit-details-marker{display:none}
.navgroup .caret{margin-left:auto;color:var(--ink3);font-size:11px;transition:transform .15s}
.nbadge{margin-left:auto;min-width:18px;padding:1px 6px;border-radius:999px;background:#dc2626;color:#fff;font-size:11px;font-weight:600;line-height:16px;text-align:center}.nbadge+.caret{margin-left:6px}
.navgroup:not([open]) .caret{transform:rotate(-90deg)}
.navi.sub{padding-left:36px}
@media (max-width:760px){.navgroup{display:contents}.navgroup summary{display:none}.navi.sub{padding-left:10px}}

/* Community (CRUD) */
.cm-bar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.cm-bar input,.cm-f input:not([type=checkbox]),.cm-f textarea,.cs-btn{font:inherit;font-size:13.5px;padding:9px 12px;border-radius:10px;border:1px solid var(--line);background:var(--surface);color:var(--ink);outline:none;transition:border-color .12s,box-shadow .12s;-webkit-appearance:none;appearance:none}
.cm-bar input:hover,.cm-f input:not([type=checkbox]):hover,.cm-f textarea:hover,.cs-btn:hover,.mp-field:hover{border-color:var(--ink3)}
.cm-bar input:focus,.cm-f input:not([type=checkbox]):focus,.cm-f textarea:focus,.cs-btn:focus-visible,.cs-btn[aria-expanded=true],.mp-field:focus-visible,.mp-field[aria-expanded=true]{border-color:var(--focus);box-shadow:0 0 0 3px color-mix(in srgb,var(--focus) 18%,transparent)}
.cm-bar input::placeholder,.cm-f input::placeholder{color:var(--ink3)}
.cm-bar input[type=search]{padding-left:36px;background:var(--surface) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Ccircle cx='9' cy='9' r='5.5' fill='none' stroke='%2386857f' stroke-width='1.6'/%3E%3Cpath d='M13.2 13.2 17 17' stroke='%2386857f' stroke-width='1.6' stroke-linecap='round'/%3E%3C/svg%3E") 12px 50%/16px no-repeat}
.cm-bar input[type=search]::-webkit-search-cancel-button{-webkit-appearance:none}
.cm-bar input{flex:1;min-width:180px}.cm-filters{margin-top:-4px}.cm-filters .cs{flex:1 1 150px;min-width:0}
/* Custom select: the real <select> stays in the DOM (hidden) so form values and change events work as before. */
.cs{position:relative;display:block;min-width:130px}.cs>select{display:none}
.cs-btn{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;text-align:left;cursor:pointer}
.cs-btn span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cs-btn svg{width:14px!important;height:14px;flex:none;color:var(--ink3);transition:transform .15s}.cs-btn[aria-expanded=true] svg{transform:rotate(180deg)}
.cs-list{position:absolute;top:calc(100% + 6px);left:0;min-width:100%;max-height:280px;overflow:auto;z-index:6;margin:0;padding:5px;list-style:none;border-radius:12px;border:1px solid var(--line);background:var(--surface);box-shadow:0 12px 32px rgba(0,0,0,.16)}
.cs-list li{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 10px;border-radius:8px;font-size:13.5px;color:var(--ink);cursor:pointer;white-space:nowrap;outline:none}
.cs-list li:hover,.cs-list li:focus{background:var(--raise)}.cs-list li[aria-selected=true]{font-weight:600}
.cs-list li[aria-selected=true]::after{content:'';width:12px;height:7px;border-left:2px solid var(--ink);border-bottom:2px solid var(--ink);transform:rotate(-45deg) translateY(-2px)}
.cm-f input[type=checkbox]{-webkit-appearance:none;appearance:none;width:18px;height:18px;margin:0;flex:none;border-radius:5px;border:1.5px solid var(--ink3);background:var(--surface);cursor:pointer;transition:background .12s,box-shadow .12s}
.cm-f input[type=checkbox]:checked{background:var(--ink);border-color:var(--ink);box-shadow:inset 0 0 0 3px var(--surface)}
.cm-f input[type=checkbox]:focus-visible{outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--focus) 25%,transparent)}
.cm-f input[type=checkbox]:checked:focus-visible{box-shadow:inset 0 0 0 3px var(--surface),0 0 0 3px color-mix(in srgb,var(--focus) 25%,transparent)}
.btn.danger{background:var(--bad);border-color:var(--bad);color:#fff}.btn.danger:hover{filter:brightness(1.06);background:var(--bad)}
.cf{width:min(420px,calc(100vw - 32px))}.cf-top{display:flex;gap:14px;align-items:flex-start}
.cf-icon{flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:color-mix(in srgb,var(--bad) 14%,transparent);color:var(--bad)}
.cf-icon svg{width:20px!important;height:20px}.cf h2{margin:2px 0 6px;font-size:16px}.cf p{margin:0;color:var(--ink2);font-size:13.5px;line-height:1.5}
.cf-who{display:flex;align-items:center;gap:10px;margin-top:14px;padding:10px 12px;border-radius:12px;background:var(--raise)}.cf-who b{font-size:13.5px}.cf-who small{display:block;color:var(--ink3);font-size:12px}
.cf .foot{display:flex;gap:8px;justify-content:flex-end;margin-top:20px}
.btn{border:1px solid var(--line);background:var(--surface);border-radius:999px;padding:6px 13px;font-size:12.5px;color:var(--ink);white-space:nowrap}
.btn:hover{background:var(--raise)}.btn.pri{background:var(--ink);border-color:var(--ink);color:var(--surface)}
.btn.bad{color:var(--bad)}.btn:disabled{opacity:.5;cursor:default}
.acts{display:flex;gap:6px;justify-content:flex-end}
.pill{display:inline-block;padding:2px 9px;border-radius:999px;font-size:11.5px;font-weight:600;background:var(--raise);color:var(--ink2)}
.pill.hid{background:var(--bad);color:var(--surface)}.pill.adm{background:var(--ink);color:var(--surface)}.pill.rep{background:var(--s4);color:#111}
td small{display:block;color:var(--ink3);font-size:11.5px}
tr.rep-row td{background:var(--raise)}
.pager{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:14px;padding-top:12px;border-top:1px solid var(--line);color:var(--ink2);font-size:12.5px}
.pg-size{display:flex;align-items:center;gap:10px}.pg-size .cs{min-width:76px}.pg-size .cs-btn{padding:6px 10px;font-size:12.5px}.pg-size .cs-list{top:auto;bottom:calc(100% + 6px)}
.pg-count{color:var(--ink3)}.pg-nav{display:flex;align-items:center;gap:4px}
.pg-btn{min-width:32px;height:32px;padding:0 9px;border-radius:9px;border:1px solid transparent;background:none;color:var(--ink);font:inherit;font-size:13px;cursor:pointer}
.pg-btn:hover:not([disabled]):not(.on){background:var(--raise)}.pg-btn[disabled]{color:var(--ink3);opacity:.45;cursor:default}
.pg-btn.on{background:var(--ink);color:var(--surface);font-weight:600}.pg-btn:focus-visible{outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--focus) 25%,transparent)}
.pg-gap{min-width:20px;text-align:center;color:var(--ink3)}
dialog{border:1px solid var(--line);border-radius:16px;background:var(--surface);color:var(--ink);padding:22px;width:min(560px,calc(100vw - 32px));box-shadow:0 20px 50px rgba(0,0,0,.25)}
dialog::backdrop{background:rgba(15,15,14,.45)}
.cm-f{display:grid;gap:12px;margin-top:14px}.cm-f label{display:grid;gap:5px;font-size:13px;color:var(--ink2)}
.mp-wrap{position:relative;display:grid;gap:5px;font-size:13px;color:var(--ink2)}
.mp-field{display:flex;align-items:center;justify-content:space-between;gap:8px;font:inherit;font-size:13.5px;padding:9px 12px;border-radius:10px;border:1px solid var(--line);background:var(--surface);outline:none;transition:border-color .12s,box-shadow .12s;color:var(--ink);text-align:left;cursor:pointer}
.mp-field:hover{border-color:var(--ink3)}.mp-field svg{width:17px!important;height:17px;flex:none;color:var(--ink3)}.mp-ph{color:var(--ink3)}
.mp{position:absolute;top:calc(100% + 6px);right:0;z-index:5;width:256px;padding:12px;border-radius:14px;border:1px solid var(--line);background:var(--surface);box-shadow:0 12px 32px rgba(0,0,0,.16)}
.mp-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}.mp-head b{font-size:14px;color:var(--ink)}
.mp-nav{width:30px;height:30px;border-radius:50%;border:0;background:none;color:var(--ink);font-size:20px;line-height:1;cursor:pointer}
.mp-nav:hover:not([disabled]){background:var(--raise)}.mp-nav[disabled]{opacity:.3;cursor:default}
.mp-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}
.mp-grid button{font:inherit;font-size:13px;padding:9px 0;border-radius:9px;border:0;background:none;color:var(--ink);cursor:pointer}
.mp-grid button:hover:not([disabled]){background:var(--raise)}.mp-grid button.now{box-shadow:inset 0 0 0 1px var(--line)}
.mp-grid button.on{background:var(--ink);color:var(--surface);font-weight:600}.mp-grid button[disabled]{color:var(--ink3);opacity:.45;cursor:default}
.mp-foot{display:flex;justify-content:space-between;margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}
.who{display:flex;align-items:center;gap:10px}.bd{flex:none;border-radius:50%;display:block}
.bd-l{display:inline-flex;align-items:center;justify-content:center;background:var(--raise);color:var(--ink2);font-weight:700}
.cm-id{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.cm-id small{color:var(--ink3);font-size:12px}
.cm-f textarea{min-height:190px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px}
.cm-f label.check{display:flex;gap:8px;align-items:center}.cm-f .row2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.cm-f .foot{display:flex;gap:8px;justify-content:flex-end}

/* Community: one timeline in a popup, laid out like the app's timeline page */
dialog.cv{width:min(620px,calc(100vw - 32px));max-height:min(86vh,900px);overflow:auto;overscroll-behavior:contain}
.cv-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
.cv-body{display:grid;gap:8px}
.cv-who{display:flex;align-items:center;gap:14px}.cv-who h2{font-size:17px}.cv-who>div{min-width:0}
.cv-tags{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px}
.cv-now{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:16px;padding-top:14px;border-top:1px solid var(--line)}
.cv-now b{font-size:24px;font-weight:600;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.cv-stage{display:inline-flex;align-items:center;gap:7px;padding:5px 12px;border-radius:999px;font-weight:600;font-size:13px;background:color-mix(in srgb,var(--tone) 15%,transparent)}
.cv-stage .ico,.cv-ic .ico{color:var(--tone)}
.cv-steps{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.cv-step{display:grid;grid-template-columns:auto minmax(0,1fr) auto 72px;gap:12px;align-items:center;padding:10px 14px;border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow)}
.cv-step.last{border-color:var(--ink);font-weight:600}
.cv-ic{width:32px;height:32px;border-radius:10px;display:grid;place-items:center;background:color-mix(in srgb,var(--tone) 15%,transparent);font-size:16px}
.cv-gap{color:var(--ink3);font-size:12.5px;font-weight:400}
.cv-day{text-align:right;font-variant-numeric:tabular-nums}

/* Login */
.login{max-width:380px;margin:12vh auto 0;padding:0 16px}
.login .card{padding:28px;background:var(--surface);border:1px solid var(--line);box-shadow:var(--shadow)}
.login .brand{padding:0;margin-bottom:6px}
.login form{display:grid;gap:12px;margin-top:18px}
.login label{display:grid;gap:5px;font-size:13px;color:var(--ink2)}
.login input{font:inherit;padding:10px 12px;border-radius:10px;border:1px solid var(--line);background:var(--raise);color:var(--ink)}
.login button{background:var(--ink);color:var(--surface);border:0;border-radius:999px;padding:11px}
.err{color:var(--bad);font-size:13px;min-height:1.2em}
.login label.check{display:flex;gap:8px;align-items:center}.login label.check input{width:16px;height:16px;padding:0}
`;

// Lucide-style 24px stroke icons, inlined (the CSP allows no external images).
const ICONS = {
  pulse: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
  dollar: '<circle cx="12" cy="12" r="9"/><path d="M15 9.2c-.5-1-1.6-1.6-3-1.6-1.8 0-3 .9-3 2.2 0 3.2 6 1.6 6 4.6 0 1.3-1.3 2.2-3 2.2-1.5 0-2.7-.7-3.1-1.8M12 6v1.6M12 16.6V18"/>',
  phone: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18h2"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>',
  logout: '<path d="M12 3v8"/><path d="M7.2 6.3a8 8 0 1 0 9.6 0"/>',
  dash: '<rect x="3" y="3" width="7.5" height="9" rx="2"/><rect x="13.5" y="3" width="7.5" height="5" rx="2"/><rect x="13.5" y="11" width="7.5" height="10" rx="2"/><rect x="3" y="15" width="7.5" height="6" rx="2"/>',
  forget: '<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10 9.5l4 4M14 9.5l-4 4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
};
const icon = (k) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;
// The app's leaf-only mark (web/assets/logo-mark-64.png, favicon.png), inlined: this host redirects other paths to crspulse.com.
const LOGO = 'data:image/png;base64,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';
const FAVICON = 'data:image/png;base64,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';
const MARK = `<span class="mark"><img src="${LOGO}" alt="" width="28" height="28"></span>`;

const page = (nonce, body, script) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>CRS Pulse</title><link rel="icon" type="image/png" href="${FAVICON}"><link rel="apple-touch-icon" href="${LOGO}"><style>${CSS}</style>
<script nonce="${nonce}">try{var t=localStorage.getItem('ops-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}</script>
</head><body>${body}
<script nonce="${nonce}">${script}</script></body></html>`;

const LOGIN_JS = `
const f=document.getElementById('f'),e=document.getElementById('e'),b=f.querySelector('button');
f.addEventListener('submit',async ev=>{ev.preventDefault();e.textContent='';b.disabled=true;b.textContent='Checking…';
try{const r=await fetch('/api/ops-login',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',
body:JSON.stringify({passphrase:f.passphrase?f.passphrase.value:undefined,code:f.code.value,remember:!!(f.remember&&f.remember.checked)})});
if(r.ok){location.reload();return}const j=await r.json().catch(()=>({}));
if(r.status===401&&j.passphraseNeeded&&!f.passphrase){location.reload();return}
e.textContent=r.status===401?(f.passphrase?'Passphrase or code is wrong.':'That code is wrong.'):'Login is not available right now.';}
catch{e.textContent='Network error.'}f.code.value='';b.disabled=false;b.textContent='Sign in';f.code.focus();});`;

const CODE_FIELD = (autofocus) => `<label>Authenticator code<input name="code" inputmode="numeric" pattern="[0-9 ]{6,7}" maxlength="7" autocomplete="one-time-code" required${autofocus ? ' autofocus' : ''}></label>`;
const LOGIN_HEAD = (sub) => `<div class="brand">${MARK}<span>CRS Pulse<small>Admin</small></span></div><div class="sub">${sub}</div>`;

// Full login: passphrase + code, with the option to remember this browser for 90 days.
const LOGIN_FULL = `<main class="login"><div class="card">${LOGIN_HEAD('App stats. Private.')}
<form id="f" autocomplete="on"><label>Passphrase<input name="passphrase" type="password" autocomplete="current-password" required autofocus></label>
${CODE_FIELD(false)}<label class="check"><input type="checkbox" name="remember" checked> Remember this device for 90 days (code only next time)</label>
<div class="err" id="e" role="alert"></div><button type="submit">Sign in</button></form></div></main>`;

// Remembered device: the code alone.
const LOGIN_CODE = `<main class="login"><div class="card">${LOGIN_HEAD('This device is remembered. Enter your authenticator code.')}
<form id="f" autocomplete="on">${CODE_FIELD(true)}
<div class="err" id="e" role="alert"></div><button type="submit">Sign in</button></form></div></main>`;

const DASH = `<div class="shell"><aside class="side"><div class="brand">${MARK}<span class="bn">CRS Pulse</span><button type="button" class="sidetoggle" id="sidetoggle" aria-label="Collapse sidebar" aria-expanded="true">${icon('panel')}</button></div>
<nav aria-label="Dashboards"><a class="navi" href="#summary" data-view="summary">${icon('dash')}<span class="nl">Dashboard</span></a>
<a class="navi" href="#posthog" data-view="posthog">${icon('users')}<span class="nl">App usage</span></a>
<a class="navi" href="#admob" data-view="admob">${icon('dollar')}<span class="nl">Revenue</span></a>
<a class="navi" href="#subs" data-view="subs">${icon('users')}<span class="nl">Subscriptions</span></a>
<details class="navgroup" open><summary class="navi">${icon('chat')}<span class="nl">Community</span><span class="nbadge" id="cm-badge" hidden></span><span class="caret" aria-hidden="true">▾</span></summary>
<a class="navi sub" href="#community" data-view="cdash">Dashboard</a>
<a class="navi sub" href="#community-timelines" data-view="community">Timelines</a></details></nav>
<div class="side-foot"><button class="navi" id="forget" title="Ask for the passphrase again next time on this browser">${icon('forget')}<span class="nl">Forget this device</span></button>
<button class="navi" id="out">${icon('logout')}<span class="nl">Sign out</span></button></div></aside>
<div class="panel"><div class="top"><h1 id="title">App usage</h1>
<label class="selpill" id="perwrap" hidden>${icon('calendar')}<select id="persel" aria-label="Period"></select></label>
<div class="seg" id="cur" role="group" aria-label="Currency"><button data-cur="USD" aria-pressed="false">🇺🇸 USD</button><button data-cur="CAD" aria-pressed="false">🇨🇦 CAD</button></div>
<div class="seg icons" role="group" aria-label="Theme"><button data-theme-set="dark" aria-label="Dark theme" aria-pressed="false">${icon('moon')}</button><button data-theme-set="light" aria-label="Light theme" aria-pressed="false">${icon('sun')}</button></div></div>
<div class="main"><div class="ovr"><h2>Overview</h2><span class="sub" id="meta">Loading…</span></div><main id="app"><div class="msg">Loading…</div></main></div></div></div>
<div id="tip" role="tooltip"></div>`;

// Icons the client script needs, handed over as data so DASH_JS stays free of markup quirks.
const ICON_JSON = JSON.stringify(Object.fromEntries(Object.keys(ICONS).map((k) => [k, icon(k)])));

// NB: this is a template literal. No backticks and no dollar-brace inside it, and avoid
// backslashes (they're consumed here before the browser ever sees them).
const DASH_JS = `
const ICON=${ICON_JSON};
const $=s=>document.querySelector(s),fmt=n=>Number(n).toLocaleString('en-CA');
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const f1=n=>n.toFixed(1);
const tip=$('#tip');
document.addEventListener('mousemove',ev=>{const t=ev.target.closest('[data-tip]');if(!t){tip.style.opacity=0;return}
tip.textContent=t.dataset.tip;tip.style.opacity=1;const w=tip.offsetWidth;
tip.style.left=Math.min(innerWidth-w-8,ev.clientX+12)+'px';tip.style.top=(ev.clientY-36)+'px';});
const out=forget=>fetch('/api/ops-logout',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({forget})}).then(()=>location.reload());
$('#out').onclick=()=>out(false);$('#forget').onclick=()=>out(true);

// Theme: follows the system until a choice is made; the choice is remembered per browser.
const mq=matchMedia('(prefers-color-scheme: dark)');
const effTheme=()=>document.documentElement.dataset.theme||(mq.matches?'dark':'light');
function syncTheme(){const t=effTheme();document.querySelectorAll('[data-theme-set]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.themeSet===t)))}
document.querySelectorAll('[data-theme-set]').forEach(b=>b.onclick=()=>{const t=b.dataset.themeSet;document.documentElement.dataset.theme=t;
try{localStorage.setItem('ops-theme',t)}catch(e){}syncTheme()});
mq.addEventListener('change',syncTheme);syncTheme();

const day=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-CA',{month:'short',day:'numeric',timeZone:'UTC'});
const dayLong=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-CA',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
const monthLab=k=>new Date(k+'-01T00:00:00Z').toLocaleDateString('en-CA',{month:'short',year:'2-digit',timeZone:'UTC'});
const monthLong=k=>new Date(k+'-01T00:00:00Z').toLocaleDateString('en-CA',{month:'long',year:'numeric',timeZone:'UTC'});

// "↑ 13.8% vs prior 7 days", or a plain note when there is no prior number to compare with.
function delta(cur,prev,o){o=o||{};const vs=o.vs||'vs prior 7 days';
if(!prev)return '<span class="d">'+(o.none||'no prior week')+'</span>';const p=(cur-prev)/prev*100;
const cls=p>0.05?'up':p<-0.05?'down':'',ar=p>0.05?'↑ ':p<-0.05?'↓ ':'';
return '<span class="d"'+(o.prev?' data-tip="'+esc('Prior: '+o.prev)+'"':'')+'><span class="'+cls+'">'+ar+f1(Math.abs(p))+'%</span> '+vs+'</span>'}
const kpi=(ic,l,v,d)=>'<div class="kpi"><div class="l">'+ICON[ic]+esc(l)+'</div><div class="v">'+v+'</div>'+(d||'')+'</div>';
const mini=(l,v,d)=>'<div class="mini"><div class="l">'+esc(l)+'</div><div class="v">'+v+'</div>'+(d?'<div class="d">'+d+'</div>':'')+'</div>';

function ticks(max){const raw=max/4,m=Math.pow(10,Math.floor(Math.log10(raw||1))),s=[1,2,5,10].map(x=>x*m).find(x=>x>=raw)||m;
const top=Math.max(s,Math.ceil(max/s)*s);const out=[];for(let i=0;i*s<=top+1e-9;i++)out.push(i*s);return out}

// Monotone cubic (Fritsch–Carlson): smooth like the reference, but never overshoots below 0.
function mono(P){const n=P.length,r=v=>v.toFixed(1);if(!n)return'';if(n===1)return'M'+r(P[0][0])+','+r(P[0][1]);
const s=[],t=[];for(let i=0;i<n-1;i++)s.push((P[i+1][1]-P[i][1])/(P[i+1][0]-P[i][0]));
t[0]=s[0];t[n-1]=s[n-2];for(let i=1;i<n-1;i++)t[i]=s[i-1]*s[i]<=0?0:(s[i-1]+s[i])/2;
for(let i=0;i<n-1;i++){if(s[i]===0){t[i]=0;t[i+1]=0;continue}const a=t[i]/s[i],b=t[i+1]/s[i],h=a*a+b*b;
if(h>9){const k=3/Math.sqrt(h);t[i]=k*a*s[i];t[i+1]=k*b*s[i]}}
let d='M'+r(P[0][0])+','+r(P[0][1]);for(let i=0;i<n-1;i++){const h=(P[i+1][0]-P[i][0])/3;
d+='C'+r(P[i][0]+h)+','+r(P[i][1]+t[i]*h)+' '+r(P[i+1][0]-h)+','+r(P[i+1][1]-t[i+1]*h)+' '+r(P[i+1][0])+','+r(P[i+1][1])}return d}

// Smooth area chart with pill ranges and a dashed crosshair + value bubble (the hero chart).
// def: {sets:{Days:[{lab,full,v}],...}, cur, money, fv, label}
const charts={};
function areaSvg(id){const c=charts[id],pts=c.sets[c.cur]||[],W=680,H=310,L=c.money?58:44,R=16,T=50,B=30,pw=W-L-R,ph=H-T-B;
if(!pts.length)return '<div class="msg">No data for this range.</div>';
const tk=ticks(Math.max(c.money?0.05:1,...pts.map(p=>p.v))),top=tk[tk.length-1];
const X=i=>pts.length<2?L+pw/2:L+i*pw/(pts.length-1),Y=v=>T+ph-v/top*ph;
const tl=v=>c.money?'$'+v.toFixed(v>=10||v===0?0:2):fmt(+v.toFixed(2));
let g='<defs><linearGradient id="ag-'+id+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--s1);stop-opacity:.2"/><stop offset="1" style="stop-color:var(--s1);stop-opacity:0"/></linearGradient></defs>';
g+=tk.map(v=>'<line class="grid-l" x1="'+L+'" x2="'+(W-R)+'" y1="'+Y(v)+'" y2="'+Y(v)+'"/><text class="axis" x="'+(L-10)+'" y="'+(Y(v)+4)+'" text-anchor="end">'+tl(v)+'</text>').join('');
const P=pts.map((p,i)=>[X(i),Y(p.v)]),d=mono(P),every=Math.max(1,Math.ceil(pts.length/6));
if(P.length>1)g+='<path d="'+d+'L'+P[P.length-1][0].toFixed(1)+','+(T+ph)+'L'+P[0][0].toFixed(1)+','+(T+ph)+'Z" fill="url(#ag-'+id+')"/>';
g+='<path d="'+d+'" fill="none" stroke="var(--s1)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
pts.forEach((p,i)=>{if(i%every===0||i===pts.length-1&&pts.length<=12)g+='<text class="axis" x="'+X(i)+'" y="'+(H-8)+'" text-anchor="middle">'+esc(p.lab)+'</text>'});
g+='<g class="guide"><line y1="0" y2="'+(T+ph)+'"/><circle r="6"/></g>';
c.geo={P,W,H,base:T+ph,L,pw};
return '<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(c.label+', '+c.cur)+'">'+g+'</svg><div class="bub"><small></small><b></b></div>'}
function guideAt(wrap,i){const c=charts[wrap.dataset.chart];if(!c||!c.geo)return;const pts=c.sets[c.cur],G=c.geo,p=G.P[i];if(!p)return;
const gl=wrap.querySelector('.guide'),b=wrap.querySelector('.bub'),fx=p[0]/G.W;
gl.querySelector('line').setAttribute('x1',p[0]);gl.querySelector('line').setAttribute('x2',p[0]);gl.querySelector('line').setAttribute('y1',p[1]);gl.querySelector('line').setAttribute('y2',G.base);
gl.querySelector('circle').setAttribute('cx',p[0]);gl.querySelector('circle').setAttribute('cy',p[1]);
b.style.left=(fx*100)+'%';b.style.top=(p[1]/G.H*100)+'%';b.className='bub'+(fx<.15?' l':fx>.85?' r':'');
b.querySelector('small').textContent=pts[i].full;b.querySelector('b').textContent=c.fv(pts[i].v);}
function restGuide(wrap){const c=charts[wrap.dataset.chart];if(!c)return;const pts=c.sets[c.cur]||[];if(!pts.length)return;
let mx=0;pts.forEach((p,i)=>{if(p.v>pts[mx].v)mx=i});guideAt(wrap,mx)}
document.addEventListener('pointermove',ev=>{const w=ev.target.closest&&ev.target.closest('.area-wrap');if(!w)return;
const c=charts[w.dataset.chart];if(!c||!c.geo)return;const r=w.querySelector('svg').getBoundingClientRect(),G=c.geo;
const x=(ev.clientX-r.left)/r.width*G.W,n=G.P.length;const i=n<2?0:Math.max(0,Math.min(n-1,Math.round((x-G.L)/G.pw*(n-1))));guideAt(w,i)});
document.addEventListener('pointerout',ev=>{const w=ev.target.closest&&ev.target.closest('.area-wrap');if(w&&!w.contains(ev.relatedTarget))restGuide(w)});
function areaCard(id,title,sub,def){charts[id]=def;const keys=Object.keys(def.sets);
const pills='<div class="seg" role="group" aria-label="'+esc(title)+' range">'+keys.map(k=>'<button data-chart="'+id+'" data-k="'+esc(k)+'" aria-pressed="'+(k===def.cur)+'"'+(def.sets[k]&&def.sets[k].length?'':' disabled')+'>'+esc(k)+'</button>').join('')+'</div>';
return '<section class="card"><div class="card-h"><h2>'+esc(title)+'</h2>'+pills+'</div><div class="sub">'+sub+'</div><div class="area-wrap" data-chart="'+id+'">'+areaSvg(id)+'</div></section>'}
document.getElementById('app').addEventListener('click',ev=>{const b=ev.target.closest('button[data-chart]');if(!b||b.disabled)return;
const id=b.dataset.chart,c=charts[id];c.cur=b.dataset.k;
b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
const w=document.querySelector('.area-wrap[data-chart="'+id+'"]');w.innerHTML=areaSvg(id);restGuide(w)});

// Half-ring gauge, segments in fixed series order with round caps and a gap, legend below.
// items: [{key,n}] already sorted; fv formats a value; center/centerSub are HTML.
function gaugeCard(title,sub,items,fv,center,centerSub){const cx=160,cy=160,r=134,sw=16,cap=(sw/2+3)/r*180/Math.PI;
let list=items.filter(i=>i.n>0);if(list.length>5){const rest=list.slice(4);list=list.slice(0,4).concat([{key:'Other',n:rest.reduce((a,i)=>a+i.n,0)}])}
const tot=list.reduce((a,i)=>a+i.n,0),col=j=>list[j].key==='Other'?'var(--ink3)':'var(--s'+(j+1)+')';
const pt=a=>(cx+r*Math.cos(a*Math.PI/180)).toFixed(2)+','+(cy+r*Math.sin(a*Math.PI/180)).toFixed(2);
const arc=(a0,a1)=>'M'+pt(a0)+' A'+r+' '+r+' 0 0 1 '+pt(a1);
let g='';if(!tot)g='<path d="'+arc(180,360)+'" fill="none" stroke="var(--track)" stroke-width="'+sw+'" stroke-linecap="round"/>';
let a=180;list.forEach((it,j)=>{const span=it.n/tot*180;let a0=a+(j?cap:0),a1=a+span-(j<list.length-1?cap:0);
if(a1<=a0){const m=a+span/2;a0=m;a1=m+0.01}
g+='<path d="'+arc(a0,a1)+'" fill="none" stroke="'+col(j)+'" stroke-width="'+sw+'" stroke-linecap="round" data-tip="'+esc(it.key+' · '+fv(it.n)+' · '+f1(it.n/tot*100)+'%')+'"/>';a+=span});
const leg='<ul class="src">'+list.map((it,j)=>'<li><i style="background:'+col(j)+'"></i><span title="'+esc(it.key)+'">'+esc(it.key)+'</span><em>'+(tot?Math.round(it.n/tot*100):0)+'%</em><b>'+fv(it.n)+'</b></li>').join('')+'</ul>';
return '<section class="card"><div class="card-h"><h2>'+esc(title)+'</h2></div><div class="sub">'+sub+'</div><div class="gauge"><svg viewBox="0 0 320 172" role="img" aria-label="'+esc(title)+'">'+g+'</svg><div class="c"><b>'+center+'</b>'+centerSub+'</div></div>'+(list.length?leg:'<div class="msg">Nothing yet this week.</div>')+'</section>'}

// Columns over days (or months via o.lab): one series, or stacked with a 2px surface gap.
function columns(rows,keys,labels,o){o=o||{};const fv=o.fv||fmt,lab=o.lab||day,money=!!o.money,W=o.wide?1000:400,H=o.wide?240:210,L=o.wide?48:36,B=22,T=8,pw=W-L-8,ph=H-B-T;
const tot=rows.map(r=>keys.reduce((a,k)=>a+r[k],0)),tk=ticks(Math.max(money?0.05:1,...tot)),top=tk[tk.length-1],bw=pw/rows.length,every=rows.length<=12?1:7;
const tl=v=>money?'$'+v.toFixed(v>=10?0:2):+v.toFixed(2);
let g=tk.map(v=>{const y=T+ph-v/top*ph;return '<line class="grid-l" x1="'+L+'" x2="'+(W-8)+'" y1="'+y+'" y2="'+y+'"/><text class="axis" x="'+(L-6)+'" y="'+(y+4)+'" text-anchor="end">'+tl(v)+'</text>'}).join('');
rows.forEach((r,i)=>{let base=T+ph;const x=L+i*bw+bw*.2,w=bw*.6;
keys.forEach((k,j)=>{const h=r[k]/top*ph;if(h<=0)return;const gap=j>0?2:0;const y=base-h;
g+='<rect x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+Math.max(0,h-gap).toFixed(1)+'" rx="'+(j===keys.length-1||keys.length===1?3:0)+'" fill="var(--s'+(j+1)+')"/>';base=y;});
g+='<rect x="'+(L+i*bw)+'" y="'+T+'" width="'+bw+'" height="'+ph+'" fill="transparent" data-tip="'+esc(lab(r.d)+' · '+keys.map((k,j)=>labels[j]+' '+fv(r[k])).join(' · '))+'"/>';
if(i%every===0)g+='<text class="axis" x="'+(L+i*bw+bw/2)+'" y="'+(H-6)+'" text-anchor="middle">'+lab(r.d)+'</text>'});
const leg=keys.length>1?'<div class="legend">'+labels.map((l,j)=>'<span><i style="background:var(--s'+(j+1)+')"></i>'+l+'</span>').join('')+'</div>':'';
return leg+'<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(labels.join(', '))+'">'+g+'</svg>'}

function hbars(items,limit,unit){const top=items.slice(0,limit),max=Math.max(1,...top.map(i=>i.n));
return '<div class="bars">'+top.map(i=>'<div class="k" title="'+esc(i.key)+'">'+esc(i.key)+'</div><div class="t" data-tip="'+esc(i.key+' · '+fmt(i.n)+' '+unit)+'"><div class="f" style="width:'+(i.n/max*100).toFixed(1)+'%"></div></div><div class="n">'+fmt(i.n)+'</div>').join('')+'</div>'}
const card=(t,s,body,cls)=>'<section class="card'+(cls?' '+cls:'')+'"><h2>'+t+'</h2><div class="sub">'+s+'</div>'+body+'</section>';
const dur=s=>s<60?s+' s':Math.floor(s/60)+' min '+(s%60?s%60+' s':'');

const money=(v,c)=>new Intl.NumberFormat('en-CA',{style:'currency',currency:c||'CAD',minimumFractionDigits:2,maximumFractionDigits:2}).format(v);
const pc=v=>(v*100).toFixed(v>0&&v<0.1?1:0)+'%';

function admobSection(a,err,users7){
if(!a)return '<div class="card msg" style="margin-bottom:12px">'+esc(err||'AdMob not connected')+'. Run <code>node scripts/admob-setup.mjs</code> to connect it.</div>';
const m=v=>money(v,a.currency),na='<div class="msg">Not available right now.</div>';
const label=k=>k.replace(/_/g,' ').toLowerCase().replace(/^./,c=>c.toUpperCase());
const tbl=(rows,first,lab,limit,share)=>{const tot=share?rows.reduce((x,r)=>x+r.earnings,0):0;
return '<table><thead><tr><th>'+first+'</th><th class="num">Earnings</th>'+(share?'<th class="num">Share</th>':'')+'<th class="num">Impr.</th><th class="num">eCPM</th><th class="num">Match</th><th class="num">Show</th><th class="num">Clicks</th></tr></thead><tbody>'+
rows.slice(0,limit||99).map(r=>'<tr><td>'+esc(lab(r.key))+'</td><td class="num">'+m(r.earnings)+'</td>'+(share?'<td class="num">'+(tot?pc(r.earnings/tot):'–')+'</td>':'')+'<td class="num">'+fmt(r.impressions)+'</td><td class="num">'+m(r.ecpm)+'</td><td class="num">'+pc(r.matchRate)+'</td><td class="num">'+pc(r.showRate)+'</td><td class="num">'+fmt(r.clicks)+'</td></tr>').join('')+'</tbody></table>'};
const best=a.days.reduce((b,x)=>x.earnings>b.earnings?x:b,a.days[0]);
const daily='<details class="card wide"><summary><h2>Daily detail</h2><span class="sub">Every day of the last 30, newest first</span></summary><table><thead><tr><th>Day</th><th class="num">Earnings</th><th class="num">iOS</th><th class="num">Android</th><th class="num">Requests</th><th class="num">Impr.</th><th class="num">Match</th><th class="num">Show</th><th class="num">eCPM</th><th class="num">Clicks</th></tr></thead><tbody>'+
a.days.slice().reverse().map(x=>'<tr><td>'+day(x.d)+'</td><td class="num">'+m(x.earnings)+'</td><td class="num">'+m(x.ios)+'</td><td class="num">'+m(x.android)+'</td><td class="num">'+fmt(x.requests)+'</td><td class="num">'+fmt(x.impressions)+'</td><td class="num">'+(x.requests?pc(x.matched/x.requests):'–')+'</td><td class="num">'+(x.matched?pc(x.impressions/x.matched):'–')+'</td><td class="num">'+m(x.ecpm)+'</td><td class="num">'+fmt(x.clicks)+'</td></tr>').join('')+'</tbody></table></details>';
const l7=a.last7,p7=a.prev7;
const adBy={today:a.today,d7:a.last7,d30:a.last30,month:a.monthToDate,lastMonth:a.lastMonth,lifetime:a.lifetime||a.last30};
const cur=adBy[PER]||l7,prv=PER==='today'?a.yesterday:PER==='d7'?a.prev7:null,pl=PLOW[PER]||'7 days',vsT=PER==='today'?'vs yesterday':'vs prior 7 days';
const dd=(c,p,f)=>prv&&p>0?delta(c,p,{prev:f(p),vs:vsT}):'<span class="d">'+pl+'</span>';
// Revenue growth: daily (30 days), weekly (last four full 7-day blocks), monthly (6 months).
const wk=[];for(let s=a.days.length-28;s<a.days.length;s+=7){const ch=a.days.slice(Math.max(0,s),s+7);if(ch.length)wk.push({lab:day(ch[0].d),full:'Week of '+day(ch[0].d),v:Math.round(ch.reduce((x,y)=>x+y.earnings,0)*100)/100})}
const growth=areaCard('rev','Revenue growth','Estimated earnings · best day '+day(best.d)+' ('+m(best.earnings)+')',{cur:'Days',money:true,fv:m,label:'Earnings',sets:{
Days:a.days.map(x=>({lab:day(x.d),full:dayLong(x.d),v:x.earnings})),Week:wk,
Month:a.months?a.months.map(x=>({lab:monthLab(x.key),full:monthLong(x.key),v:x.earnings})):[]}});
const src=gaugeCard('Revenue by source','By ad format, last 7 days',a.formats.map(f=>({key:label(f.key),n:f.earnings})),m,m(l7.earnings),
'<div class="d" style="margin-top:2px">'+delta(l7.earnings,p7.earnings,{prev:m(p7.earnings)})+'</div>');
return '<div class="kpis">'+kpi('dollar','Earnings, '+pl,m(cur.earnings),dd(cur.earnings,prv?prv.earnings:0,m))+
kpi('calendar','Impressions, '+pl,fmt(cur.impressions),dd(cur.impressions,prv?prv.impressions:0,fmt))+
kpi('trend','eCPM, '+pl,m(cur.ecpm),dd(cur.ecpm,prv?prv.ecpm:0,m))+
kpi('target','Match rate, '+pl,pc(cur.matchRate),dd(cur.matchRate,prv?prv.matchRate:0,pc))+'</div>'+
'<div class="grid hero">'+src+growth+'</div>'+
'<div class="minis">'+mini('Today so far',m(a.today.earnings),fmt(a.today.impressions)+' impressions')+
mini('Yesterday',m(a.yesterday.earnings),fmt(a.yesterday.impressions)+' impr. · '+fmt(a.yesterday.clicks)+' clicks')+
mini('Last 30 days',m(a.last30.earnings),fmt(a.last30.impressions)+' impressions')+
mini('Show rate, '+pl,pc(cur.showRate),fmt(cur.impressions)+' of '+fmt(cur.matched)+' filled ads seen')+
mini('Click rate, '+pl,pc(cur.ctr),fmt(cur.clicks)+' clicks')+
mini('Per 100 users, 7 days',users7?m(l7.earnings/users7*100):'–',users7?fmt(users7)+' active users (PostHog)':'no PostHog users')+'</div>'+
'<div class="grid">'+card('Earnings per day','Last 30 days by platform',columns(a.days,['ios','android'],['iOS','Android'],{fv:m,money:true,wide:true}),'wide')+'</div>'+
'<div class="grid two">'+card('Impressions per day','Last 30 days',columns(a.days,['impressions'],['Impressions']))+
card('eCPM per day','Earnings per 1,000 impressions; small days swing a lot',columns(a.days,['ecpm'],['eCPM'],{fv:m,money:true}))+'</div>'+
'<div class="grid two">'+card('Top countries','Last 30 days',a.countries?tbl(a.countries,'Country',k=>k,10,true):na)+
card('By app','Last 7 days'+(a.other7.earnings?' · other apps on the account earned '+m(a.other7.earnings)+', not counted above':''),tbl(a.apps,'App',k=>k))+'</div>'+
'<div class="grid">'+card('Ad units','Last 30 days',a.adUnits?tbl(a.adUnits,'Ad unit',k=>k,20,true):na,'wide')+'</div>'+
'<div class="grid">'+card('By ad format','Last 7 days',tbl(a.formats,'Format',label),'wide')+'</div>'+
'<div class="grid">'+daily+'</div>';}

var RC={cur:localStorage.getItem('curPick')==='USD'?'USD':'CAD',data:null,err:''};
function subsSection(rc,err){
if(rc){RC.data=rc;RC.err=err}
rc=RC.data;err=RC.err;
if(!rc)return '<div class="card msg" style="margin-bottom:12px">'+esc(err||'RevenueCat not connected')+'. Run <code>node scripts/revenuecat-setup.mjs</code> to connect it.</div>';
const cu=rc.currencies[RC.cur],M=cu.metrics,m=x=>money(x,RC.cur);
const val=k=>!M[k]?'–':(k==='mrr'||k==='revenue')?m(M[k].value):fmt(M[k].value);
const sub=k=>M[k]?esc(M[k].description||''):'';
const fmtT=t=>new Date(t).toLocaleString('en-CA',{dateStyle:'medium',timeStyle:'short'});
const asof=k=>M[k]&&M[k].updated?' · as of '+fmtT(M[k].updated):' · fetched '+fmtT(rc.fetchedAt);
const tiles=cu.order.map(k=>mini(M[k].name,val(k),sub(k)+asof(k))).join('');
return '<div class="kpis">'+kpi('dollar','MRR',val('mrr'),'<span class="d">monthly recurring revenue</span>')+
kpi('users','Active subscriptions',val('active_subscriptions'),'<span class="d">paying now</span>')+
kpi('calendar','Active trials',val('active_trials'),'<span class="d">in a free period</span>')+
kpi('dollar','Revenue, '+(PLOW[PER]||'7 days'),rc.periods&&rc.periods[RC.cur]?m(rc.periods[RC.cur][PER]):'–','<span class="d">selected period</span>')+
kpi('target','New customers',val('new_customers'),'<span class="d">'+esc(M.new_customers?M.new_customers.description:'')+'</span>')+'</div>'+
'<div class="minis">'+tiles+'</div>'+
'<div class="card msg" style="margin-top:12px">Totals include the developer purchases and any sandbox ones RevenueCat counts. Amounts are RevenueCat\u2019s own conversion; Apple and Google payouts differ (fees, taxes).</div>'}
// AdMob reports in CAD; in USD mode its money fields are divided by RevenueCat's CAD-per-USD rate.
function admobIn(a){if(!a||RC.cur==='CAD'||!RC.data||!RC.data.rate)return a;const r=RC.data.rate;
const sc=o=>Array.isArray(o)?o.map(sc):o&&typeof o==='object'?Object.fromEntries(Object.entries(o).map(([k,v])=>[k,(k==='earnings'||k==='ios'||k==='android'||k==='ecpm')&&typeof v==='number'?v/r:(k==='cur'||k==='prev')&&Array.isArray(v)?v.map(x=>x/r):sc(v)])):o;
const c=sc(a);c.currency='USD';return c}
function buildMoney(){const d=LAST;if(!d)return;const upd='updated '+new Date(d.generatedAt).toLocaleString('en-CA',{dateStyle:'medium',timeStyle:'short'});
const a=admobIn(d.admob),note=d.admob&&RC.cur==='USD'&&!(RC.data&&RC.data.rate)?' · CAD (no USD rate yet)':'';
views.subs={title:'Subscriptions',meta:'RevenueCat · all stores · '+upd,html:subsSection(d.revenuecat,d.revenuecatError)};
views.admob={title:'Revenue',meta:'AdMob · CRS Pulse apps only · estimated'+(a?' · '+a.currency+(a.currency!==d.admob.currency?' (converted from '+d.admob.currency+' at '+RC.data.rate.toFixed(3)+')':'')+' · days in '+a.timeZone:'')+note+' · '+upd,html:admobSection(a,d.admobError,d.summary.users_7)};
buildOverview(a,d)}
var OVCM=null,PER=localStorage.getItem('per')||'d30';
var PERS=[['today','Today'],['d7','7 days'],['d30','30 days'],['month','This month'],['lastMonth','Last month'],['lifetime','Lifetime']];
function buildOverview(a,d){const m=x=>money(x,RC.cur),sm=d.summary,rt=d.retention;
const rcm=RC.data&&RC.data.currencies?RC.data.currencies[RC.cur].metrics:null;
const adBy=a?{today:a.today,d7:a.last7,d30:a.last30,month:a.monthToDate,lastMonth:a.lastMonth,lifetime:a.lifetime}:{};
const rcBy=RC.data&&RC.data.periods?RC.data.periods[RC.cur]:null;
const plab=(PERS.find(x=>x[0]===PER)||PERS[2])[1],plow=plab.toLowerCase();
const ad=adBy[PER]?adBy[PER].earnings:0,imp=adBy[PER]?adBy[PER].impressions:0,rc=rcBy?rcBy[PER]:0,tot=ad+rc;
const mrr=rcm&&rcm.mrr?rcm.mrr.value:0,subs=rcm&&rcm.active_subscriptions?rcm.active_subscriptions.value:0,trials=rcm&&rcm.active_trials?rcm.active_trials.value:0;
let prevTot=null,prevAd=null;
if(a){if(PER==='today')prevAd=a.yesterday.earnings;else if(PER==='d7')prevAd=a.prev7.earnings;
if(rcBy){if(PER==='today')prevTot=a.yesterday.earnings+rcBy.yesterday;else if(PER==='d7')prevTot=a.prev7.earnings+rcBy.prev7}}
const vs='vs previous '+(PER==='today'?'day':'7 days');
const miss=(!a?'AdMob is not connected, so it counts as 0. ':'')+(!rcm?'RevenueCat is not connected, so it counts as 0. ':'');
const pill=(c,p)=>{if(!(p>0))return '';const x=(c-p)/p*100,u=x>=0;return '<span class="'+(u?'up':'down')+'">'+(u?'+':'-')+Math.abs(x).toFixed(1)+'%</span>'};
// period dropdown in the header
const ps=document.getElementById('persel');
if(ps){const nm={today:'Today',d7:'Last 7 days',d30:'Last 30 days',month:'This month',lastMonth:'Last month',lifetime:'Lifetime'};
ps.innerHTML=PERS.map(x=>'<option value="'+x[0]+'"'+(PER===x[0]?' selected':'')+'>'+nm[x[0]]+'</option>').join('')}
// ads this month against last month (dashed = last month)
const cu=a&&a.monthCmp?a.monthCmp.cur:[],pv=a&&a.monthCmp?a.monthCmp.prev:[];
const sc=arr=>arr.reduce((x,y)=>x+y,0),sumC=sc(cu),sumP=sc(pv.slice(0,cu.length));
const cmp=(function(){if(!cu.length)return '<div class="msg">No AdMob data.</div>';const n=Math.max(cu.length,pv.length,2);
const mx=Math.max(0.01,...cu,...pv),nice=Math.pow(10,Math.floor(Math.log10(mx))),top=Math.ceil(mx/nice*2)/2*nice||mx;
const W=640,H=230,L=46,R=10,T=12,B=28,pw=W-L-R,ph=H-T-B,X=i=>L+i/(n-1)*pw,Y=v=>T+ph-v/top*ph;
const line=arr=>arr.map((v,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(v).toFixed(1)).join(' ');
let g='';[0,.5,1].forEach(f=>{const y=Y(top*f);g+='<line class="grid-l" x1="'+L+'" x2="'+(W-R)+'" y1="'+y+'" y2="'+y+'"/><text class="axis" x="'+(L-8)+'" y="'+(y+4)+'" text-anchor="end">'+(Math.round(top*f*100)/100)+'</text>'});
[1,8,15,22,29].forEach(dn=>{if(dn<=n)g+='<text class="axis" x="'+X(dn-1)+'" y="'+(H-8)+'" text-anchor="middle">'+dn+'</text>'});
g+='<path d="'+line(pv)+'" fill="none" stroke="var(--ink3)" stroke-width="1.6" stroke-dasharray="4 5" opacity=".75"/>';
g+='<path d="'+line(cu)+'" fill="none" stroke="var(--s1)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>';
for(let i=0;i<n;i++)g+='<rect x="'+(X(i)-pw/(n-1)/2)+'" y="'+T+'" width="'+(pw/(n-1))+'" height="'+ph+'" fill="transparent" data-tip="'+esc('Day '+(i+1)+(i<cu.length?' · '+m(cu[i])+' this month':'')+(i<pv.length?' · '+m(pv[i])+' last month':''))+'"/>';
return '<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Ads earnings, this month against last month">'+g+'</svg>'})();
// thin arc gauge
const arc=(pct,big,small)=>{const cx=120,cy=120,r=100,th=Math.PI*(1-Math.min(1,Math.max(0,pct/100))),ex=cx+r*Math.cos(th),ey=cy-r*Math.sin(th);
return '<div class="arc"><svg viewBox="0 0 240 130" role="img" aria-label="'+esc(big)+'"><path d="M20 120 A100 100 0 0 1 220 120" fill="none" stroke="var(--track)" stroke-width="11" stroke-linecap="round"/>'+(pct>0?'<path d="M20 120 A100 100 0 0 1 '+ex.toFixed(1)+' '+ey.toFixed(1)+'" fill="none" stroke="var(--s1)" stroke-width="11" stroke-linecap="round"/>':'')+'</svg><div class="ac"><b>'+esc(big)+'</b><span>'+esc(small)+'</span></div></div>'};
const wk1=rt.cohort?rt.week1/rt.cohort*100:0,later=rt.cohort?rt.later/rt.cohort*100:0;
// busiest weekday
const wd=(function(){const names=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],sum=Array(7).fill(0),cnt=Array(7).fill(0);
d.daily.forEach(x=>{const w=new Date(x.d+'T00:00:00Z').getUTCDay();sum[w]+=x.opens;cnt[w]++});
const avg=sum.map((v,i)=>cnt[i]?v/cnt[i]:0),mx=Math.max(1,...avg),hi=avg.indexOf(Math.max(...avg));
return '<div class="wd">'+avg.map((v,i)=>'<div class="wc" data-tip="'+esc(names[i]+' · '+fmt(Math.round(v))+' opens on average')+'">'+(i===hi?'<div class="wv">'+fmt(Math.round(v))+'</div>':'')+'<div class="wb'+(i===hi?' hi':'')+'" style="height:'+Math.max(6,v/mx*100*0.82).toFixed(0)+'%"></div><div class="wl'+(i===hi?' hi':'')+'">'+names[i]+'</div></div>').join('')+'</div>'})();
// platforms: stacked bar
const osT=d.os.reduce((x,y)=>x+y.n,0),osC=['var(--s1)','var(--s2)','var(--s3)','var(--s4)','var(--s5)'];
const plat=osT?'<div class="stack">'+d.os.map((o,i)=>'<i style="flex:'+o.n+';background:'+osC[i%5]+'" data-tip="'+esc(o.key+' · '+fmt(o.n)+' users')+'"></i>').join('')+'</div><div class="rows">'+
d.os.map((o,i)=>'<div class="row"><i style="background:'+osC[i%5]+'"></i><span>'+esc(o.key)+'</span><b>'+fmt(o.n)+'</b><span style="flex:none;color:var(--ink3);min-width:38px;text-align:right">'+Math.round(o.n/osT*100)+'%</span></div>').join('')+'</div>':'<div class="msg">No data.</div>';
const cm=OVCM?OVCM.total:0;
const row=(l,v,dl)=>'<div class="row"><span>'+l+'</span><b>'+v+'</b><span class="d" style="flex:none">'+(dl||'')+'</span></div>';
const week=[row('Active users',fmt(sm.users_7),delta(sm.users_7,sm.users_prev,{prev:fmt(sm.users_prev),vs:' '})),row('App opens',fmt(sm.opens_7),delta(sm.opens_7,sm.opens_prev,{prev:fmt(sm.opens_prev),vs:' '})),
row('Installs',fmt(sm.installs_7),delta(sm.installs_7,sm.installs_prev,{prev:fmt(sm.installs_prev),vs:' '})),row('Sessions',fmt(sm.sessions_7),delta(sm.sessions_7,sm.sessions_prev,{prev:fmt(sm.sessions_prev),vs:' '})),
row('Shared timelines',fmt(cm),'')].join('');
const units=a&&a.adUnits&&a.adUnits.length?'<section class="card"><div class="chead"><div><h2>Top ad units</h2><div class="sub">AdMob, last 30 days</div></div></div><table><thead><tr><th>Ad unit</th><th class="num">Impressions</th><th class="num">eCPM</th><th class="num">Earnings</th></tr></thead><tbody>'+
a.adUnits.slice(0,5).map(u=>'<tr><td>'+esc(u.key)+'</td><td class="num">'+fmt(u.impressions)+'</td><td class="num">'+m(u.ecpm)+'</td><td class="num gr">'+m(u.earnings)+'</td></tr>').join('')+'</tbody></table></section>':'';
const link=(h,t)=>'<a class="btn" href="'+h+'" style="text-decoration:none;display:inline-block">'+t+'</a>';
const dTot=prevTot>0?delta(tot,prevTot,{prev:m(prevTot),vs:vs}):'<span class="d">ads + subscriptions</span>';
const dAd=prevAd>0?delta(ad,prevAd,{prev:m(prevAd),vs:vs}):'<span class="d">'+fmt(imp)+' impressions</span>';
views.summary={title:'Dashboard',meta:'All dashboards · '+(RC.cur==='USD'?'US dollars':'Canadian dollars')+' · updated '+new Date(d.generatedAt).toLocaleString('en-CA',{dateStyle:'medium',timeStyle:'short'}),html:
'<div class="kpis">'+kpi('dollar','Total earned · '+plow,m(tot),dTot)+kpi('trend','Ads (AdMob)',m(ad),dAd)+kpi('dollar','Subscriptions',m(rc),'<span class="d">revenue, '+plow+'</span>')+
kpi('calendar','MRR',m(mrr),'<span class="d">'+fmt(subs)+' paying · '+fmt(trials)+' in trial</span>')+kpi('users','Active users, 7 days',fmt(sm.users_7),delta(sm.users_7,sm.users_prev,{prev:fmt(sm.users_prev)}))+'</div>'+
'<div class="hero2"><section class="card"><div class="chead"><div><h2>Ads, this month against last month</h2><div class="sub">Daily AdMob earnings · dashed line is last month</div></div>'+
'<div class="pairs"><div><div class="pl"><i style="background:var(--s1)"></i>This month</div><div class="pv">'+m(sumC)+pill(sumC,sumP)+'</div></div><div><div class="pl"><i style="background:var(--ink3)"></i>Last month</div><div class="pv">'+m(sc(pv))+'</div></div></div></div>'+cmp+'</section>'+
'<section class="card"><div class="chead"><div><h2>Back in week 1</h2><div class="sub">Installed 8–30 days ago, opened again within a week</div></div></div>'+arc(wk1,Math.round(wk1)+'%',fmt(rt.week1)+' of '+fmt(rt.cohort)+' came back')+
'<div class="arcfoot"><span>Active after day 7</span><b>'+Math.round(later)+'%</b></div></section></div>'+
'<div class="grid3"><section class="card"><div class="chead"><div><h2>Busiest day</h2><div class="sub">Average app opens per weekday, 30 days</div></div></div>'+wd+'</section>'+
'<section class="card"><div class="chead"><div><h2>Platforms</h2><div class="sub">Active users, last 7 days</div></div></div>'+plat+'</section>'+
'<section class="card"><div class="chead"><div><h2>This week</h2><div class="sub">Against the 7 days before</div></div></div><div class="rows">'+week+'</div></section></div>'+
'<div class="grid">'+units+'</div>'+
(miss?'<div class="card msg" style="margin:8px 0">'+esc(miss)+'</div>':'')+
'<div class="sub" style="margin:6px 0 12px">Estimates. AdMob and RevenueCat count different things (AdMob days are Pacific time, RevenueCat UTC); the total is a guide, not what lands in the bank.</div>'+
'<div>'+link('#admob','Revenue details')+' '+link('#subs','Subscription details')+' '+link('#posthog','Usage details')+' '+link('#community','Community')+'</div>'}}
const na0='<div class="msg">Not available right now.</div>';
function setCur(c,keep){RC.cur=c;if(keep)localStorage.setItem('curPick',c);document.querySelectorAll('button[data-cur]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.cur===c)));buildMoney();show()}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('button[data-cur]');if(b)setCur(b.dataset.cur,true)});
document.addEventListener('change',e=>{if(e.target.id!=='persel'||!LAST)return;PER=e.target.value;localStorage.setItem('per',PER);buildUsage();buildMoney();show()});
var LAST=null;


var USAGE={},USAGE_LOADING={};
var PLOW={today:'today',d7:'7 days',d30:'30 days',month:'this month',lastMonth:'last month',lifetime:'lifetime'};
function buildUsage(){const d=LAST;if(!d)return;
const u=PER==='d7'?d:USAGE[PER];
const upd='updated '+new Date(d.generatedAt).toLocaleString('en-CA',{dateStyle:'medium',timeStyle:'short'});
if(!u){views.posthog={title:'App usage',meta:'PostHog · '+upd,html:'<div class="msg">Loading…</div>'};
if(!USAGE_LOADING[PER]){const want=PER;USAGE_LOADING[want]=1;
fetch('/api/ops-stats?range='+want,{credentials:'same-origin'}).then(async r=>{if(r.status===401){location.reload();return}
if(!r.ok)throw new Error((await r.json().catch(()=>({}))).error||r.status);USAGE[want]=await r.json();delete USAGE_LOADING[want];buildUsage();show()})
.catch(e=>{delete USAGE_LOADING[want];views.posthog.html='<div class="msg">Could not load this period: '+esc(e.message)+'</div>';show()})}
return}
const s=u.summary,r=d.retention,ss=u.sessions,pct=(a,b)=>b?Math.round(a/b*100)+'%':'–',pl=PLOW[PER]||'7 days';
const dl=(c,p)=>PER==='lifetime'?'<span class="d">all time</span>':delta(c,p,{prev:fmt(p),vs:PER==='d7'?undefined:'vs previous period'});
const evs='<table><thead><tr><th>Event</th><th class="num">Count</th><th class="num">Users</th></tr></thead><tbody>'+
u.events.map(e=>'<tr><td>'+esc(e.key)+'</td><td class="num">'+fmt(e.n)+'</td><td class="num">'+fmt(e.users)+'</td></tr>').join('')+'</tbody></table>';
const ser=k=>d.daily.map(x=>({lab:day(x.d),full:dayLong(x.d),v:x[k]}));
const growth=areaCard('dau','Daily activity','Last 30 days, UTC days · hover for a day',{cur:'Users',fv:fmt,label:'Daily activity',sets:{Users:ser('users'),Opens:ser('opens'),Installs:ser('installs')}});
const plat=gaugeCard('Users by platform',pl.charAt(0).toUpperCase()+pl.slice(1),u.os.map(o=>({key:o.key,n:o.n})),fmt,fmt(s.users_7),
'<div class="d" style="margin-top:2px">active users · '+fmt(s.users_30)+' in 30 days</div>');
views.posthog={title:'App usage',meta:'PostHog · '+pl+' · excludes Apple review and Play pre-launch devices · '+upd,html:'<div class="kpis">'+
kpi('users','Active users, '+pl,fmt(s.users_7),dl(s.users_7,s.users_prev))+
kpi('phone','App opens',fmt(s.opens_7),dl(s.opens_7,s.opens_prev))+
kpi('download','Installs',fmt(s.installs_7),dl(s.installs_7,s.installs_prev))+
kpi('activity','Sessions',fmt(s.sessions_7),dl(s.sessions_7,s.sessions_prev))+'</div>'+
'<div class="grid hero">'+plat+growth+'</div>'+
'<div class="minis">'+mini('Users, 30 days',fmt(s.users_30))+mini('Median session',dur(ss.median_s),fmt(ss.n)+' sessions, '+pl)+
mini('Back in week 1',pct(r.week1,r.cohort),fmt(r.week1)+' of '+fmt(r.cohort)+' installed 8–30 days ago')+
mini('Active after day 7',pct(r.later,r.cohort),fmt(r.later)+' users')+'</div>'+
'<div class="grid">'+card('Installs per day','First launch after install · last 30 days',columns(d.daily,['installs'],['Installs']))+
card('Ads loaded per day','ad_shown fires on load, not on an impression · last 30 days',columns(d.daily,['ads_native','ads_app_open'],['Native','App open']))+
card('Milestones added per day','The action most tied to coming back · last 30 days',columns(d.daily,['milestones'],['Milestones']))+
card('Pushes opened per day','Taps on any push; spikes follow a new-draw push · last 30 days',columns(d.daily,['push_opened'],['Push opens']))+'</div>'+
'<h2 class="sec">Engagement</h2><div class="sub sec-sub">PostHog, '+pl+'.</div>'+
'<div class="grid">'+card('Screens','Users who viewed each screen, '+pl,hbars(u.screen,12,'users'))+
card('Custom events',pl,evs)+'</div>'+
'<div class="grid">'+card('Countries','Users, '+pl,hbars(u.country,10,'users'))+
card('App version','Version each user was last seen on',hbars(u.version,6,'users'))+
card('Days active','How many days each user opened the app, '+pl,hbars(u.daysActive.map(x=>({key:x.key+(x.key==='1'?' day':' days'),n:x.n})),7,'users'))+'</div>'}}


function render(d){
if(!OVCM)cmApi('GET','stats=1').then(function(c){OVCM=c;if(LAST){buildOverview(admobIn(LAST.admob),LAST);if(current()==='summary')show()}}).catch(function(){});
LAST=d;RC.data=d.revenuecat||null;RC.err=d.revenuecatError;buildUsage();buildMoney();setCur(RC.cur);}
const views={};let statsErr='';
const current=()=>({'#summary':'summary','#posthog':'posthog','#admob':'admob','#subs':'subs','#community':'cdash','#community-timelines':'community'})[location.hash]||'summary';
function show(){const k=current(),v=views[k];const pw=document.getElementById('perwrap');if(pw)pw.hidden=['summary','posthog','admob','subs'].indexOf(k)<0;
document.querySelectorAll('.side nav a').forEach(a=>a.dataset.view===k?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
// Community has its own data and controls (COMMUNITY_JS); mount it once, so a stats refresh doesn't wipe an edit.
if(k==='community'){$('#title').textContent='Community · Timelines';document.title='Timelines · CRS Pulse';if(!document.getElementById('cm'))setTimeout(cmMount);return}
if(k==='cdash'){$('#title').textContent='Community';document.title='Community · CRS Pulse';if(!document.getElementById('cd'))setTimeout(cdMount);return}
$('#title').textContent=v?v.title:({summary:'Dashboard',admob:'Revenue',subs:'Subscriptions'})[k]||'App usage';document.title=(v?v.title:'CRS Pulse')+' · CRS Pulse';
if(!v){$('#meta').textContent='';$('#app').innerHTML='<div class="msg">'+esc(statsErr||'Loading…')+'</div>';return}
if(v){$('#meta').textContent=v.meta;$('#app').innerHTML=v.html;
// The cached view HTML holds the default range; redraw from the chart's current one.
document.querySelectorAll('.area-wrap').forEach(w=>{const id=w.dataset.chart;w.innerHTML=areaSvg(id);
document.querySelectorAll('button[data-chart="'+id+'"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.k===charts[id].cur)));restGuide(w)})}}
addEventListener('hashchange',()=>{show();scrollTo(0,0)});show();

// Collapsible sidebar (state kept in this browser)
(function(){const sh=document.querySelector('.shell'),bt=document.getElementById('sidetoggle');if(!sh||!bt)return;
const set=c=>{sh.classList.toggle('collapsed',c);bt.setAttribute('aria-expanded',String(!c));bt.setAttribute('aria-label',c?'Expand sidebar':'Collapse sidebar');bt.title=c?'Expand sidebar':'Collapse sidebar';try{localStorage.setItem('ops-side',c?'1':'0')}catch(e){}};
let c0=false;try{c0=localStorage.getItem('ops-side')==='1'}catch(e){}set(c0);
bt.addEventListener('click',()=>set(!sh.classList.contains('collapsed')));
document.querySelectorAll('.side .navi').forEach(a=>{const n=a.querySelector('.nl');if(n&&!a.title)a.title=n.textContent});
const cs=document.querySelector('.navgroup>summary');if(cs)cs.addEventListener('click',e=>{if(sh.classList.contains('collapsed')){e.preventDefault();location.hash='#community'}})})();

fetch('/api/ops-stats',{credentials:'same-origin'}).then(async r=>{if(r.status===401){location.reload();return}
if(!r.ok)throw new Error((await r.json().catch(()=>({}))).error||r.status);render(await r.json())})
.catch(e=>{statsErr='Could not load stats: '+e.message;show()});`;

// NB: same rules as DASH_JS (it's appended to it): no backticks, no dollar-brace, no backslashes.
// Functions and var only, so show() can call cmMount before this part has run.
const COMMUNITY_JS = `
// ---- Community dashboard: counts, breakdowns, most-reported (via /api/ops-community?stats=1) ----
var CD_STAGE={none:'No steps',ita:'ITA',aor:'AOR',bio:'Biometrics',medical:'Medical',ppr:'Passport',decision:'Decision'};
var CD_REASON={spam:'Spam or advertising',offensive:'Offensive name',misleading:'Fake or misleading',other:'Something else'};
function cdMount(){$('#meta').textContent='Cloudflare D1 · live';$('#app').innerHTML='<div id="cd"><div class="msg">Loading…</div></div>';
cmApi('GET','stats=1').then(cdRender).catch(function(e){var el=document.getElementById('cd');if(el)el.innerHTML='<div class="msg">Could not load Community stats: '+esc(e.message)+'</div>'})}
function cdRender(d){var el=document.getElementById('cd');if(!el)return;
var pct=function(a,b){return b?Math.round(a/b*100)+'%':'–'};
var none='<div class="msg">Nothing yet.</div>';
var bars=function(list,map){return list.length?hbars(list.map(function(x){return {key:map?(map[x.key]||x.key):String(x.key).toUpperCase(),n:x.n}}),8,'timelines'):none};
var review=d.review.length?'<table><thead><tr><th>Name</th><th>Program</th><th class="num">Reports</th><th>Status</th><th></th></tr></thead><tbody>'+
d.review.map(function(t){return '<tr><td><div class="who">'+buddySvg(t.avatar,t.alias||'Anonymous',28)+'<div><b>'+esc(t.alias||'Anonymous')+'</b><small>'+esc(t.id.slice(0,8))+'</small></div></div></td><td>'+esc(t.program.toUpperCase())+'</td><td class="num">'+t.reports+'</td><td>'+
(t.hidden?'<span class="pill hid">Hidden</span>':'<span class="pill">Visible</span>')+'</td><td><div class="acts"><button class="btn" data-cd-open="'+esc(t.id)+'">Open</button></div></td></tr>'}).join('')+'</tbody></table>'
:'<div class="msg">No reports. Nothing to review.</div>';
el.innerHTML='<div class="kpis">'+kpi('chat','Shared timelines',fmt(d.total),'<span class="d">'+fmt(d.active7)+' updated in the last 7 days</span>')+
kpi('users','Visible in the app',fmt(d.visible),'<span class="d">'+pct(d.visible,d.total)+' of all</span>')+
kpi('key','Hidden',fmt(d.hidden),'<span class="d">by reports or by you</span>')+
kpi('target','Reported',fmt(d.reported),'<span class="d">'+fmt(d.reports7)+' new reports in 7 days</span>')+'</div>'+
'<div class="grid">'+card('Needs review','Most-reported timelines first · 3 reports hide one automatically',review,'wide')+'</div>'+
'<div class="grid">'+card('By program','All shared timelines',bars(d.byProgram))+
card('By stage','Furthest step reached',bars(d.byStage,CD_STAGE))+
card('Report reasons',fmt(d.reportsTotal)+' reports in total',d.byReason.length?hbars(d.byReason.map(function(x){return {key:CD_REASON[x.key]||x.key,n:x.n}}),4,'reports'):none)+'</div>'+
'<div style="margin-top:12px"><a class="btn pri" href="#community-timelines" style="text-decoration:none;display:inline-block">Manage timelines</a></div>';
el.addEventListener('click',function(ev){var b=ev.target.closest('[data-cd-open]');if(!b)return;
CM.q=b.dataset.cdOpen;CM.status='all';CM.offset=0;CM.f={program:'',aor:'',stage:'',sort:''};var old=document.getElementById('cm');if(old)old.remove();location.hash='#community-timelines'})}

// ---- Community: list, create, edit, hide, delete, reports (via /api/ops-community) ----
// Buddy avatars: an SVG copy of mobile/src/features/community/components/BuddyAvatar.tsx. Keep the part lists in step.
var BD_INK='#1F2937',BD_COLORS=['#F97316','#F59E0B','#10B981','#3B82F6','#8B5CF6','#EC4899','#EF4444','#14B8A6','#0EA5E9','#84CC16'];
var BD_EYES=[
'<circle cx="25" cy="36" r="2.6" fill="I"/><circle cx="39" cy="36" r="2.6" fill="I"/>',
'<g stroke="I" stroke-width="2.2" fill="none" stroke-linecap="round"><path d="M22 37 Q25 33 28 37"/><path d="M36 37 Q39 33 42 37"/></g>',
'<circle cx="25" cy="35" r="4.5" fill="#FFFFFF"/><circle cx="39" cy="35" r="4.5" fill="#FFFFFF"/><circle cx="26" cy="36" r="2.2" fill="I"/><circle cx="40" cy="36" r="2.2" fill="I"/>',
'<g stroke="I" stroke-width="2.2" stroke-linecap="round"><path d="M22 36 L28 36"/><path d="M36 36 L42 36"/></g>',
'<g fill="I"><rect x="19" y="32" width="11" height="7" rx="3"/><rect x="34" y="32" width="11" height="7" rx="3"/><path d="M30 34.5 L34 34.5" stroke="I" stroke-width="1.6"/></g>',
'<circle cx="25" cy="36" r="2.6" fill="I"/><path d="M36 37 Q39 33 42 37" stroke="I" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
'<circle cx="25" cy="36" r="2.2" fill="I"/><circle cx="39" cy="36" r="2.2" fill="I"/><g stroke="I" stroke-width="1.6" fill="none"><circle cx="25" cy="36" r="5"/><circle cx="39" cy="36" r="5"/><path d="M30 36 L34 36"/></g>',
'<circle cx="25" cy="37" r="2.4" fill="I"/><circle cx="39" cy="37" r="2.4" fill="I"/><g stroke="I" stroke-width="2" stroke-linecap="round"><path d="M21 31 L28 33"/><path d="M43 31 L36 33"/></g>'];
var BD_MOUTHS=[
'<path d="M27 44 Q32 49 37 44" stroke="I" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
'<path d="M26 43 Q32 52 38 43 Z" fill="I"/>',
'<circle cx="32" cy="46" r="2.4" fill="I"/>',
'<path d="M28 46 L36 46" stroke="I" stroke-width="2.2" stroke-linecap="round"/>',
'<path d="M29.5 46 Q32 52 34.5 46 Z" fill="#F43F5E"/><path d="M27 44 Q32 48 37 44" stroke="I" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
'<path d="M26 45 Q29 48 32 45 Q35 48 38 45" stroke="I" stroke-width="2" fill="none" stroke-linecap="round"/>'];
var BD_EXTRAS=['',
'<g fill="#F472B6" opacity="0.55"><circle cx="20" cy="43" r="3"/><circle cx="44" cy="43" r="3"/></g>',
'<path d="M26 41 Q29 38.5 32 40.5 Q35 38.5 38 41 Q35 43 32 42 Q29 43 26 41 Z" fill="I"/>',
'<g fill="#92400E" opacity="0.6"><circle cx="19" cy="42" r="0.9"/><circle cx="22" cy="44" r="0.9"/><circle cx="18.5" cy="45" r="0.9"/><circle cx="45" cy="42" r="0.9"/><circle cx="42" cy="44" r="0.9"/><circle cx="45.5" cy="45" r="0.9"/></g>'];
var BD_HATS=['',
'<path d="M14 30 Q32 6 50 30 Z" fill="#DC2626"/><rect x="13" y="26" width="38" height="6" rx="3" fill="#FFFFFF"/><circle cx="32" cy="10" r="4" fill="#FFFFFF"/>',
'<g fill="I"><path d="M14 30 Q32 10 50 30 Z"/><rect x="30" y="26" width="24" height="4" rx="2"/></g>',
'<path d="M14 38 Q14 15 32 15 Q50 15 50 38" stroke="I" stroke-width="3.5" fill="none"/><rect x="9" y="33" width="8" height="12" rx="3" fill="I"/><rect x="47" y="33" width="8" height="12" rx="3" fill="I"/>',
'<path d="M32 20 L32 11" stroke="C" stroke-width="2.5" stroke-linecap="round"/><path d="M32 12 Q24 4 21 11 Q27 15 32 12 Z" fill="#16A34A"/><path d="M32 12 Q40 4 43 11 Q37 15 32 12 Z" fill="#22C55E"/>',
'<path d="M19 25 L19 13 L25.5 19 L32 9 L38.5 19 L45 13 L45 25 Z" fill="#FACC15"/><circle cx="32" cy="20" r="1.8" fill="#EF4444"/>',
'<path d="M22 22 L22 27 Q32 31 42 27 L42 22 Z" fill="I"/><path d="M10 19 L32 10 L54 19 L32 28 Z" fill="I"/><path d="M51 20 L51 30" stroke="#FACC15" stroke-width="1.6"/><circle cx="51" cy="31" r="1.8" fill="#FACC15"/>',
'<path d="M44 19 L36 13 L36 25 Z" fill="#DB2777"/><path d="M44 19 L52 13 L52 25 Z" fill="#DB2777"/><circle cx="44" cy="19" r="2.6" fill="#9D174D"/>',
'<path d="M32 5 L23 22 L41 22 Z" fill="#6366F1"/><path d="M27.5 13.5 L36.5 13.5 M25.5 18 L38.5 18" stroke="#FACC15" stroke-width="1.6"/><circle cx="32" cy="5" r="3" fill="#FACC15"/>',
'<ellipse cx="32" cy="11" rx="12" ry="3.5" stroke="#FACC15" stroke-width="2.6" fill="none"/>'];
/** The avatar as an SVG string, or a letter disc when the id isn't a buddy (no avatar = the app shows the initial). */
function buddySvg(id,alias,size){var m=/^b(\\d)(\\d)(\\d)(\\d)(\\d)?$/.exec(id||''),p=m&&m.slice(1).map(function(d){return d===undefined?0:+d});
if(!p||p[0]>9||p[1]>7||p[2]>5||p[3]>9||p[4]>3){var ch=((alias||'').trim()[0]||'?').toUpperCase();
return '<span class="bd bd-l" style="width:'+size+'px;height:'+size+'px;font-size:'+Math.round(size*.42)+'px">'+esc(ch)+'</span>'}
var c=BD_COLORS[p[0]],fill=function(x){return x.replace(/"I"/g,'"'+BD_INK+'"').replace(/"C"/g,'"'+c+'"')};
return '<svg class="bd" width="'+size+'" height="'+size+'" style="width:'+size+'px;height:'+size+'px" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="'+c+'2E"/><circle cx="32" cy="38" r="19" fill="'+c+'"/>'+
'<g transform="translate(0 2)">'+fill(BD_EYES[p[1]]+BD_MOUTHS[p[2]]+BD_EXTRAS[p[4]])+'</g>'+fill(BD_HATS[p[3]])+'</svg>'}
var CM={q:'',status:'all',offset:0,limit:10,data:null,editing:null,timer:0,f:{program:'',aor:'',stage:'',sort:''}};
// Rows per page is remembered in this browser only.
try{var CM_L=+localStorage.getItem('cm-limit');if([10,25,50,100].indexOf(CM_L)>=0)CM.limit=CM_L}catch(e){}
// The app's feed filters. Stage values are the worker's STOPS; labels match CM_STAGES.
var CM_PROGRAM_LABELS={cec:'CEC',fsw:'FSW',fst:'FST',pnp_ee:'PNP (Express Entry)',pnp:'PNP (base)',aip:'AIP',other:'Other'};
var CM_STOPS=['ita','aor','bio','medical','ppr','decision'];
var CM_SORTS=[['','Recently updated'],['longest','Longest waiting'],['furthest','Furthest along']];
var CM_STAGES=['ITA','AOR','Biometrics','Medical','Passport','Decision'];
var CM_PROGRAMS=['cec','fsw','fst','pnp_ee','pnp','aip','other'];
function cmApi(method,qs,body){
return fetch('/api/ops-community'+(qs?'?'+qs:''),{method:method,credentials:'same-origin',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})
.then(function(r){if(r.status===401){location.reload();throw new Error('Signed out')}if(r.status===204)return null;
return r.json().catch(function(){return {}}).then(function(j){if(!r.ok)throw new Error(cmMsg(j.error||j.message||('HTTP '+r.status)));return j})})
.then(function(j){if(method!=='GET')cmBadge();return j})}
// Sidebar count of timelines with open reports (replaces the per-report email). Refreshes every 5 minutes and after each write.
function cmBadge(){cmApi('GET','stats=1').then(function(d){var b=document.getElementById('cm-badge');if(!b)return;var n=(d&&d.reported)||0;
b.hidden=!n;b.textContent=n>99?'99+':String(n);b.title=n+' reported timeline'+(n===1?'':'s')+' to review';b.setAttribute('aria-label',b.title)}).catch(function(){})}
cmBadge();setInterval(cmBadge,300000);
function cmMsg(m){return m==='alias not allowed'?'That display name is blocked by the name filter (offensive words, links, contact details, IRCC/official names).':m}
function cmErr(m){document.getElementById('cm-err').textContent=m||''}
function cmDate(ms){return new Date(ms).toLocaleDateString('en-CA',{month:'short',day:'numeric',year:'numeric'})}
function cmMount(){
$('#meta').textContent='Shared timelines in Cloudflare D1 · changes show in the app straight away';
$('#app').innerHTML='<div id="cm"><div class="cm-bar"><input id="cm-q" type="search" placeholder="Search by name or id" aria-label="Search">'+
'<select id="cm-s" aria-label="Status"><option value="all">All</option><option value="visible">Visible</option><option value="hidden">Hidden</option><option value="reported">Reported</option></select>'+
'<button class="btn pri" data-act="new">New timeline</button></div>'+
'<div class="cm-bar cm-filters" id="cm-filters">'+
'<select data-f="program" aria-label="Program"><option value="">All programs</option>'+CM_PROGRAMS.map(function(p){return '<option value="'+p+'">'+CM_PROGRAM_LABELS[p]+'</option>'}).join('')+'</select>'+
'<select data-f="aor" aria-label="AOR month"><option value="">Any AOR month</option></select>'+
'<select data-f="stage" aria-label="Stage"><option value="">Any stage</option>'+CM_STOPS.map(function(v,i){return '<option value="'+v+'">'+CM_STAGES[i]+'</option>'}).join('')+'</select>'+
'<select data-f="sort" aria-label="Sort">'+CM_SORTS.map(function(o){return '<option value="'+o[0]+'">'+o[1]+'</option>'}).join('')+'</select>'+
'<button class="btn" data-act="clearf" id="cm-clearf" hidden>Clear filters</button></div>'+
'<div id="cm-err" class="err" role="alert"></div>'+
'<section class="card" id="cm-list"><div class="msg">Loading…</div></section></div>'+
'<dialog id="cm-vw" class="cv" aria-labelledby="cv-name"></dialog>'+
'<dialog id="cm-dlg" aria-labelledby="cm-dt"><h2 id="cm-dt">Edit timeline</h2><form class="cm-f" id="cm-form">'+
'<div class="row2"><label>Display name<input name="alias" maxlength="30" placeholder="Generated if empty"></label>'+
'<label>Avatar id<input name="avatar" placeholder="e.g. b32014"></label></div>'+
'<div class="cm-id"><span id="cm-av"></span><button type="button" class="btn" data-act="random">Generate again</button><small>New random name and avatar. You can still type your own.</small></div>'+
'<div class="row2"><label>Program<select name="program">'+CM_PROGRAMS.map(function(p){return '<option value="'+p+'">'+CM_PROGRAM_LABELS[p]+'</option>'}).join('')+'</select></label>'+
'<div class="mp-wrap"><span class="mp-lab" id="mp-lab">AOR month</span><input type="hidden" name="aorMonth">'+
'<button type="button" class="mp-field" id="mp-btn" aria-haspopup="dialog" aria-expanded="false" aria-labelledby="mp-lab mp-btn"><span id="mp-val"></span>'+
'<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="4.5" width="14" height="12" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3 8.5h14M7 3v3M13 3v3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>'+
'<div class="mp" id="mp" role="dialog" aria-label="Choose AOR month" hidden></div></div></div>'+
'<label>Steps (JSON: type, day, optional month)<textarea name="steps" spellcheck="false"></textarea></label>'+
'<label class="check" id="cm-hid-l"><input type="checkbox" name="hidden"> Hidden (not shown in the app)</label>'+
'<div class="err" id="cm-ferr" role="alert"></div><div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button type="submit" class="btn pri">Save</button></div></form></dialog>'+
'<dialog id="cm-cf" class="cf" aria-labelledby="cf-t" aria-describedby="cf-b"><div class="cf-top"><span class="cf-icon"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3.5 2.8 16h14.4L10 3.5Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 8.5v3.4M10 14.2v.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span>'+
'<div><h2 id="cf-t"></h2><p id="cf-b"></p></div></div><div id="cf-who"></div>'+
'<div class="foot"><button type="button" class="btn" data-cf="no">Cancel</button><button type="button" class="btn danger" data-cf="yes" id="cf-ok"></button></div></dialog>';
var q=document.getElementById('cm-q'),st=document.getElementById('cm-s');q.value=CM.q;st.value=CM.status;
q.addEventListener('input',function(){clearTimeout(CM.timer);CM.timer=setTimeout(function(){CM.q=q.value.trim();CM.offset=0;cmLoad()},250)});
st.addEventListener('change',function(){CM.status=st.value;CM.offset=0;cmLoad()});
var fb=document.getElementById('cm-filters');fb.querySelectorAll('select').forEach(function(s){s.value=CM.f[s.dataset.f]});
fb.addEventListener('change',function(ev){var k=ev.target.dataset.f;if(!k)return;CM.f[k]=ev.target.value;CM.offset=0;cmLoad()});
csEnhance(document.getElementById('app'));
document.getElementById('cm').addEventListener('click',cmClick);
document.getElementById('cm-list').addEventListener('change',function(ev){if(!ev.target.hasAttribute('data-pg'))return;
CM.limit=+ev.target.value;CM.offset=0;try{localStorage.setItem('cm-limit',String(CM.limit))}catch(e){}cmLoad()});
document.getElementById('cm-dlg').addEventListener('click',function(ev){if(ev.target.closest('[data-act="close"]'))document.getElementById('cm-dlg').close();if(ev.target.closest('[data-act="random"]'))cmRandom()});
document.getElementById('cm-form').addEventListener('submit',cmSave);
mpInit();
document.getElementById('cm-form').addEventListener('input',function(ev){if(ev.target.name==='alias'||ev.target.name==='avatar')cmPreview()});
var vw=document.getElementById('cm-vw');
// The dialog's own padding counts as a click on it, so close only when the pointer is outside its box.
vw.addEventListener('click',function(ev){var r=vw.getBoundingClientRect();
if(ev.target.closest('[data-cv="close"]')||(ev.target===vw&&(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)))vw.close()});
cmLoad()}
// ---- One timeline in a popup, mirroring the app's CommunityTimelineScreen ----
// Step types: [tone, icon]. Tones follow the app's stages: start, checks, passport, decision.
var CV_ICONS={mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',up:'<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
doc:'<path d="M6 3h8l4 4v14H6z"/><path d="M9 12h6M9 16h6"/>',shield:'<path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
med:'<path d="M3 12h4l3-7 4 14 3-7h4"/>',card:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M14 10h4M14 14h4"/>',
send:'<path d="M21 3 3 10l7 3 3 7z"/>',check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'};
var CV_STEPS={'ITA':['s1','mail'],'Application Submitted':['s1','up'],'AOR Received':['s1','doc'],'Biometrics Requested':['s3','shield'],'Biometrics Completed':['s3','shield'],
'Medical Requested':['s3','med'],'Medical Passed':['s3','med'],'ADR':['s2','doc'],'Passport Requested':['s4','card'],'Passport Submitted':['s4','send'],'Passport Collected':['s4','send'],
'Final Decision':['bad','check'],'Portal 1':['bad','globe'],'Portal 2':['bad','globe'],'COPR':['bad','🎉']};
function cvIcon(type){var m=CV_STEPS[type]||['s1','doc'];return CV_ICONS[m[1]]?'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">'+CV_ICONS[m[1]]+'</svg>':'<span aria-hidden="true">'+m[1]+'</span>'}
function cvTone(type){return '--tone:var(--'+(CV_STEPS[type]||['s1'])[0]+')'}
function cvMonth(m,long){var p=String(m||'').split('-');return p.length<2?'':new Date(+p[0],+p[1]-1,1).toLocaleDateString('en-CA',{month:long?'long':'short',year:'numeric'})}
function cvOpen(t){var d=document.getElementById('cm-vw');d.innerHTML=cvHtml(t);d.showModal();d.scrollTop=0}
function cvHtml(t){var name=t.alias||'Anonymous',steps=t.steps,last=steps[steps.length-1],first=steps[0]&&steps[0].month;
var ago=Math.max(0,Math.floor((Date.now()-t.updatedAt)/86400000));
var sub=(CM_PROGRAM_LABELS[t.program]||t.program)+(first?' · Started '+cvMonth(first,true):'')+(t.aorMonth?' · AOR '+cvMonth(t.aorMonth):'');
return '<div class="cv-body"><div class="cv-head"><div class="cv-who">'+buddySvg(t.avatar,name,56)+'<div><h2 id="cv-name">'+esc(name)+'</h2><div class="sub">'+esc(sub)+'</div>'+
'<div class="cv-tags">'+cmBy(t)+(t.hidden?'<span class="pill hid">Hidden</span>':'<span class="pill">Visible</span>')+
(t.reports?'<span class="pill rep">'+t.reports+' report'+(t.reports===1?'':'s')+'</span>':'')+
'<span class="sub">Updated '+(ago===0?'today':ago===1?'1 day ago':ago+' days ago')+'</span></div></div></div><button type="button" class="btn" data-cv="close">Close</button></div>'+
(last?'<div class="cv-now"><span class="cv-stage" style="'+cvTone(last.type)+'">'+cvIcon(last.type)+esc(last.type)+'</span><b>Day '+last.day+'</b></div>':'')+
'<ol class="cv-steps">'+steps.map(function(x,i){var d=i?x.day-steps[i-1].day:0,gap=i?'+'+d+(d===1?' day':' days'):(x.month?cvMonth(x.month):'Start');
return '<li class="cv-step'+(i===steps.length-1?' last':'')+'"><span class="cv-ic" style="'+cvTone(x.type)+'">'+cvIcon(x.type)+'</span><span>'+esc(x.type)+'</span><span class="cv-gap">'+esc(gap)+'</span><span class="cv-day">Day '+x.day+'</span></li>'}).join('')+'</ol></div>'}
function cmBy(t){return t.byAdmin?'<span class="pill adm">Admin</span>':'<span class="pill">User</span>'}
function cmFiltered(){return !!(CM.f.program||CM.f.aor||CM.f.stage)}
// AOR options come from the list response; the current choice stays even when nothing matches it any more.
function cmAorOptions(months){var sel=document.querySelector('#cm-filters [data-f="aor"]');if(!sel)return;var cur=CM.f.aor,ms=months.slice();
if(cur&&cur!=='none'&&ms.indexOf(cur)<0)ms.unshift(cur);
sel.innerHTML='<option value="">Any AOR month</option>'+ms.map(function(m){var p=m.split('-');return '<option value="'+m+'">'+MP_NAMES[+p[1]-1]+' '+p[0]+'</option>'}).join('')+'<option value="none">No AOR month</option>';sel.value=cur;csSync(sel);
document.getElementById('cm-clearf').hidden=!cmFiltered()}
function cmLoad(){cmErr('');var qs=new URLSearchParams({status:CM.status,offset:String(CM.offset),limit:String(CM.limit)});if(CM.q)qs.set('q',CM.q);
Object.keys(CM.f).forEach(function(k){if(CM.f[k])qs.set(k,CM.f[k])});
return cmApi('GET',qs.toString()).then(function(d){CM.data=d;cmAorOptions(d.aorMonths||[]);cmRender()}).catch(function(e){cmErr('Could not load: '+e.message)})}
function cmRender(){var d=CM.data,el=document.getElementById('cm-list');if(!el)return;
// A delete can empty the last page: step back to the one before.
if(!d.items.length&&d.offset>0&&d.total>0){CM.offset=Math.max(0,(Math.ceil(d.total/CM.limit)-1)*CM.limit);return cmLoad()}
if(!d.items.length){el.innerHTML='<div class="msg">'+(CM.q||CM.status!=='all'||cmFiltered()?'Nothing matches.':'No one has shared a timeline yet.')+'</div>';return}
var rows=d.items.map(function(t){var last=t.steps[t.steps.length-1];
return '<tr data-id="'+t.id+'"><td><div class="who">'+buddySvg(t.avatar,t.alias||'Anonymous',32)+'<div><b>'+esc(t.alias||'Anonymous')+'</b><small>'+esc(t.id.slice(0,8))+(t.avatar?' · '+esc(t.avatar):'')+'</small></div></div></td>'+
'<td>'+esc(t.program.toUpperCase())+'</td><td>'+esc(t.aorMonth||'–')+'</td>'+
'<td>'+esc(CM_STAGES[t.stage]||'–')+'<small>'+esc(last?last.type:'')+' · day '+t.lastDay+'</small></td>'+
'<td>'+cmDate(t.updatedAt)+'</td>'+
'<td class="num">'+(t.reports?'<button class="btn" data-act="reports">'+t.reports+'</button>':'0')+'</td>'+
'<td>'+cmBy(t)+'</td>'+
'<td>'+(t.hidden?'<span class="pill hid">Hidden</span>':'<span class="pill">Visible</span>')+'</td>'+
'<td><div class="acts"><button class="btn" data-act="view">View</button><button class="btn" data-act="edit">Edit</button>'+
'<button class="btn" data-act="'+(t.hidden?'unhide':'hide')+'">'+(t.hidden?'Unhide':'Hide')+'</button>'+
'<button class="btn bad" data-act="del">Delete</button></div></td></tr>'}).join('');
var end=Math.min(d.offset+d.items.length,d.total);
el.innerHTML='<table><thead><tr><th>Name</th><th>Program</th><th>AOR</th><th>Stage</th><th>Updated</th><th class="num">Reports</th><th>Shared by</th><th>Status</th><th></th></tr></thead><tbody>'+rows+'</tbody></table>'+
cmPager(d,end);csEnhance(el)}
// Numbered pages: first, last, and one either side of the current one, with … for the gaps.
function cmPageList(cur,last){var out=[],i;for(i=1;i<=last;i++){if(i===1||i===last||Math.abs(i-cur)<=1)out.push(i);else if(out[out.length-1]!=='…')out.push('…')}return out}
function cmPager(d,end){var size=d.pageSize||CM.limit,cur=Math.floor(d.offset/size)+1,last=Math.max(1,Math.ceil(d.total/size));
var nav=function(p,label,aria,dis){return '<button class="pg-btn" data-act="page" data-p="'+p+'" aria-label="'+aria+'"'+(dis?' disabled':'')+'>'+label+'</button>'};
var nums=cmPageList(cur,last).map(function(p){return p==='…'?'<span class="pg-gap" aria-hidden="true">…</span>':
'<button class="pg-btn pg-num'+(p===cur?' on':'')+'" data-act="page" data-p="'+p+'" aria-label="Page '+p+'"'+(p===cur?' aria-current="page"':'')+'>'+p+'</button>'}).join('');
return '<nav class="pager" aria-label="Pages"><div class="pg-size"><span>Rows per page</span>'+
'<select data-pg aria-label="Rows per page">'+[10,25,50,100].map(function(n){return '<option value="'+n+'"'+(n===size?' selected':'')+'>'+n+'</option>'}).join('')+'</select>'+
'<span class="pg-count">'+fmt(d.offset+1)+'–'+fmt(end)+' of '+fmt(d.total)+'</span></div>'+
'<div class="pg-nav">'+nav(1,'«','First page',cur===1)+nav(cur-1,'‹','Previous page',cur===1)+nums+nav(cur+1,'›','Next page',cur===last)+nav(last,'»','Last page',cur===last)+'</div></nav>'}
function cmFind(id){return CM.data&&CM.data.items.find(function(t){return t.id===id})}
function cmClick(ev){var b=ev.target.closest('button[data-act]');if(!b||b.disabled)return;var act=b.dataset.act,tr=b.closest('tr'),id=tr&&tr.dataset.id,t=id&&cmFind(id);
if(act==='new')return cmOpen(null);
if(act==='clearf'){CM.f={program:'',aor:'',stage:'',sort:CM.f.sort};CM.offset=0;document.querySelectorAll('#cm-filters select').forEach(function(s){s.value=CM.f[s.dataset.f];csSync(s)});return cmLoad()}
if(act==='page'){CM.offset=(Math.max(1,+b.dataset.p)-1)*CM.limit;cmLoad().then(function(){var l=document.getElementById('cm-list');if(l)l.scrollIntoView({block:'start',behavior:'smooth'})});return}
if(act==='view')return cvOpen(t);
if(act==='edit')return cmOpen(t);
if(act==='hide'||act==='unhide'){b.disabled=true;return cmApi('PATCH','id='+id,{hidden:act==='hide'}).then(cmLoad).catch(function(e){cmErr(e.message);b.disabled=false})}
if(act==='del')return cmConfirm({title:'Delete this timeline?',body:'It disappears from the app. If someone shared it, they will see it as no longer shared. This cannot be undone.',ok:'Delete timeline',who:t})
.then(function(yes){if(!yes)return;b.disabled=true;return cmApi('DELETE','id='+id).then(cmLoad).catch(function(e){cmErr(e.message);b.disabled=false})});
if(act==='reports'){var nx=tr.nextElementSibling;if(nx&&nx.classList.contains('rep-row')){nx.remove();return}
return cmApi('GET','id='+id+'&reports=1').then(function(list){var r=document.createElement('tr');r.className='rep-row';
r.innerHTML='<td colspan="9"><b>Reports</b> '+list.map(function(x){return '<span class="pill rep">'+esc(x.reason)+'</span> <small style="display:inline">'+cmDate(x.createdAt)+'</small>'}).join(' · ')+
' <span class="acts" style="display:inline-flex;margin-left:12px"><button class="btn" data-act="dismiss" data-for="'+id+'">Dismiss reports</button></span></td>';tr.after(r)}).catch(function(e){cmErr(e.message)})}
if(act==='dismiss'){var fid=b.dataset.for;return cmConfirm({title:'Dismiss these reports?',body:'The reports are cleared. This does not un-hide the timeline.',ok:'Dismiss reports',who:cmFind(fid)})
.then(function(yes){if(!yes)return;b.disabled=true;return cmApi('DELETE','id='+fid+'&reports=1').then(cmLoad).catch(function(e){cmErr(e.message);b.disabled=false})})}}
function cmOpen(t){CM.editing=t;var f=document.getElementById('cm-form');document.getElementById('cm-ferr').textContent='';
document.getElementById('cm-dt').textContent=t?'Edit '+(t.alias||'Anonymous'):'New timeline';
f.alias.value=t?t.alias:'';f.avatar.value=t&&t.avatar?t.avatar:'';f.program.value=t?t.program:'cec';f.aorMonth.value=t&&t.aorMonth?t.aorMonth:'';
f.steps.value=JSON.stringify(t?t.steps:[{type:'ITA',day:0},{type:'AOR Received',day:30}],null,1);
f.hidden.checked=!!(t&&t.hidden);cmPreview();csSync(f.program);mpSet(f.aorMonth.value);document.getElementById('cm-hid-l').style.display=t?'':'none';
document.getElementById('cm-dlg').showModal();if(!t)cmRandom()}
// AOR month picker: a year with arrows over a 4×3 month grid. Future months are off (the worker rejects them).
var MP_NAMES=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],MP={year:0};
function mpNow(){var d=new Date();return d.getFullYear()*12+d.getMonth()}
function mpSet(v){var f=document.getElementById('cm-form');f.aorMonth.value=v||'';var m=/^(\\d{4})-(\\d{2})$/.exec(v||'');
var el=document.getElementById('mp-val');el.textContent=m?MP_NAMES[+m[2]-1]+' '+m[1]:'No AOR month';el.className=m?'':'mp-ph'}
function mpRender(){var box=document.getElementById('mp'),cur=document.getElementById('cm-form').aorMonth.value,now=mpNow(),y=MP.year;
box.innerHTML='<div class="mp-head"><button type="button" class="mp-nav" data-mp="prev" aria-label="Previous year"'+(y<=2015?' disabled':'')+'>‹</button><b>'+y+'</b>'+
'<button type="button" class="mp-nav" data-mp="next" aria-label="Next year"'+(y*12>=now-11?' disabled':'')+'>›</button></div><div class="mp-grid">'+
MP_NAMES.map(function(n,i){var v=y+'-'+(i<9?'0':'')+(i+1),off=y*12+i>now;
return '<button type="button" data-mp="'+v+'" class="'+(v===cur?'on':'')+(y*12+i===now?' now':'')+'"'+(off?' disabled':'')+'>'+n+'</button>'}).join('')+
'</div><div class="mp-foot"><button type="button" class="btn" data-mp="clear">Clear</button><button type="button" class="btn" data-mp="this">This month</button></div>'}
function mpOpen(open){var box=document.getElementById('mp'),btn=document.getElementById('mp-btn');if(open===undefined)open=box.hidden;
if(open){var m=/^(\\d{4})/.exec(document.getElementById('cm-form').aorMonth.value);MP.year=m?+m[1]:Math.floor(mpNow()/12);mpRender()}
box.hidden=!open;btn.setAttribute('aria-expanded',String(open));if(open)(box.querySelector('.on')||box.querySelector('.mp-grid button:not([disabled])')).focus()}
function mpInit(){var box=document.getElementById('mp');document.getElementById('mp-btn').addEventListener('click',function(){mpOpen()});
box.addEventListener('click',function(ev){var b=ev.target.closest('button[data-mp]');if(!b)return;var a=b.dataset.mp;
if(a==='prev'||a==='next'){MP.year+=a==='prev'?-1:1;mpRender();return}
if(a==='clear')mpSet('');else if(a==='this'){var n=mpNow();mpSet(Math.floor(n/12)+'-'+(n%12<9?'0':'')+(n%12+1))}else mpSet(a);
mpOpen(false);document.getElementById('mp-btn').focus()});
// Escape closes the picker only, not the whole popup.
box.addEventListener('keydown',function(ev){if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();mpOpen(false);document.getElementById('mp-btn').focus()}});
document.getElementById('cm-dlg').addEventListener('click',function(ev){if(!box.hidden&&!ev.target.closest('.mp-wrap'))mpOpen(false)})}
// Confirm popup in the dashboard's style (replaces window.confirm). Resolves true on the red button.
function cmConfirm(o){var d=document.getElementById('cm-cf');document.getElementById('cf-t').textContent=o.title;document.getElementById('cf-b').textContent=o.body;
document.getElementById('cf-ok').textContent=o.ok;var t=o.who;
document.getElementById('cf-who').innerHTML=t?'<div class="cf-who">'+buddySvg(t.avatar,t.alias||'Anonymous',36)+'<div><b>'+esc(t.alias||'Anonymous')+'</b><small>'+esc((CM_PROGRAM_LABELS[t.program]||t.program)+(t.aorMonth?' · AOR '+t.aorMonth:'')+' · '+t.id.slice(0,8))+'</small></div></div>':'';
return new Promise(function(done){function end(v){d.removeEventListener('click',onClick);d.removeEventListener('close',onClose);if(d.open)d.close();done(v)}
function onClick(ev){var b=ev.target.closest('[data-cf]');if(b)end(b.dataset.cf==='yes')}
function onClose(){end(false)}
d.addEventListener('click',onClick);d.addEventListener('close',onClose);d.showModal();d.querySelector('[data-cf="no"]').focus()})}
// Custom selects: a button + listbox drawn over each native <select>, which stays (hidden) as the source of truth.
var CS_CHEV='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 7.5 10 12.5 15 7.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function csEnhance(root){root.querySelectorAll('select:not([data-cs])').forEach(function(sel){sel.dataset.cs='1';
var w=document.createElement('div');w.className='cs';sel.parentNode.insertBefore(w,sel);
var b=document.createElement('button');b.type='button';b.className='cs-btn';b.setAttribute('aria-haspopup','listbox');b.setAttribute('aria-expanded','false');
if(sel.getAttribute('aria-label'))b.setAttribute('aria-label',sel.getAttribute('aria-label'));
var l=document.createElement('ul');l.className='cs-list';l.setAttribute('role','listbox');l.hidden=true;
// Button first, so a wrapping <label> activates it.
w.appendChild(b);w.appendChild(sel);w.appendChild(l);sel.tabIndex=-1;
b.addEventListener('click',function(){csOpen(w,l.hidden)});
b.addEventListener('keydown',function(ev){if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){ev.preventDefault();csOpen(w,true)}});
l.addEventListener('click',function(ev){var li=ev.target.closest('li');if(li)csPick(w,li.dataset.v)});
l.addEventListener('keydown',function(ev){var items=[].slice.call(l.children),i=items.indexOf(document.activeElement);
if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){ev.preventDefault();var n=items[Math.max(0,Math.min(items.length-1,i+(ev.key==='ArrowDown'?1:-1)))];if(n)n.focus()}
else if(ev.key==='Home'||ev.key==='End'){ev.preventDefault();items[ev.key==='Home'?0:items.length-1].focus()}
else if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();if(i>=0)csPick(w,items[i].dataset.v)}
// Escape closes the list only, not the popup it sits in.
else if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();csOpen(w,false);b.focus()}
else if(ev.key==='Tab')csOpen(w,false)});
csSync(sel)})}
function csSync(sel){var w=sel&&sel.parentNode;if(!w||!w.classList||!w.classList.contains('cs'))return;var o=sel.options[sel.selectedIndex];
var b=w.querySelector('.cs-btn');b.innerHTML='<span>'+esc(o?o.text:'')+'</span>'+CS_CHEV;
// Screen readers hear the field and its value ("Program: CEC"), as with a native select.
if(sel.getAttribute('aria-label'))b.setAttribute('aria-label',sel.getAttribute('aria-label')+': '+(o?o.text:''))}
function csOpen(w,open){var sel=w.querySelector('select'),b=w.querySelector('.cs-btn'),l=w.querySelector('.cs-list');
if(open){document.querySelectorAll('.cs-list:not([hidden])').forEach(function(x){if(x!==l)csOpen(x.parentNode,false)});
l.innerHTML=[].map.call(sel.options,function(o){return '<li role="option" tabindex="-1" data-v="'+esc(o.value)+'" aria-selected="'+(o.selected?'true':'false')+'">'+esc(o.text)+'</li>'}).join('')}
l.hidden=!open;b.setAttribute('aria-expanded',String(open));
if(open)(l.querySelector('[aria-selected=true]')||l.firstChild).focus()}
function csPick(w,v){var sel=w.querySelector('select');csOpen(w,false);w.querySelector('.cs-btn').focus();if(sel.value===v)return;
sel.value=v;csSync(sel);sel.dispatchEvent(new Event('change',{bubbles:true}))}
document.addEventListener('mousedown',function(ev){document.querySelectorAll('.cs-list:not([hidden])').forEach(function(l){if(!l.parentNode.contains(ev.target))csOpen(l.parentNode,false)})});
function cmPreview(){var f=document.getElementById('cm-form');document.getElementById('cm-av').innerHTML=buddySvg(f.avatar.value.trim(),f.alias.value||'Anonymous',56)}
// Fills the form with a generated name + avatar; "Anonymous" is only for people sharing from the app.
function cmRandom(){var f=document.getElementById('cm-form');cmApi('GET','random=1').then(function(r){f.alias.value=r.alias;f.avatar.value=r.avatar;cmPreview()})
.catch(function(e){document.getElementById('cm-ferr').textContent='Could not generate a name: '+e.message})}
function cmSave(ev){ev.preventDefault();var f=ev.target,fe=document.getElementById('cm-ferr'),sb=f.querySelector('[type=submit]'),steps;
try{steps=JSON.parse(f.steps.value)}catch(e){fe.textContent='Steps are not valid JSON.';return}
var av=f.avatar.value.trim(),aor=f.aorMonth.value.trim(),body={alias:f.alias.value.trim(),program:f.program.value,steps:steps},t=CM.editing;
if(t){body.avatar=av||null;body.aorMonth=aor||null;body.hidden=f.hidden.checked}else{if(av)body.avatar=av;if(aor)body.aorMonth=aor}
sb.disabled=true;fe.textContent='';
(t?cmApi('PATCH','id='+t.id,body):cmApi('POST','',body)).then(function(){document.getElementById('cm-dlg').close();return cmLoad()})
.catch(function(e){fe.textContent=e.message}).then(function(){sb.disabled=false})}
`;

export default function handler(req, res) {
  privateHeaders(res);
  const nonce = randomBytes(16).toString('base64');
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`,
  );
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const authed = isAuthed(req);
  const login = isTrustedDevice(req) ? LOGIN_CODE : LOGIN_FULL;
  res.status(200).send(authed ? page(nonce, DASH, DASH_JS + COMMUNITY_JS) : page(nonce, login, LOGIN_JS));
}
