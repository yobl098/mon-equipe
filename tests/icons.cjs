const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); for (const n of [180, 192, 512]) { const p = await b.newPage({ viewport: { width: n, height: n } });
await p.setContent(`<body style="margin:0"><svg width="${n}" height="${n}" viewBox="0 0 100 100"><rect width="100" height="100" fill="#0b131e"/><g transform="translate(14 21) scale(.72)"><path d="M50 26C50 48 14 36 14 56M50 26V56M50 26C50 48 86 36 86 56" fill="none" stroke="#5fd4ff" stroke-width="4"/><circle cx="50" cy="14" r="15" fill="#5fd4ff"/><g fill="#152232" stroke="#5fd4ff" stroke-width="4"><circle cx="14" cy="66" r="11"/><circle cx="50" cy="66" r="11"/><circle cx="86" cy="66" r="11"/></g></g></svg>`);
await p.screenshot({ path: `icons/icon-${n}.png` }); } await b.close(); })();
