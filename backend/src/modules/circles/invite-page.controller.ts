import { Controller, Get, Header, Param, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';

/**
 * The page a shared circle invite link opens (D-090): https://<api>/c/<code>.
 *
 * Deliberately says nothing about the circle — no name, no database lookup —
 * because anyone can open a link; only a signed-in Kinnred user who enters the
 * code learns which circle it is. It shows the code to type into the app, and
 * an "Open Kinnred" button for app builds that handle kinnred:// links.
 */
@Public()
@ApiExcludeController()
@Controller({ path: 'c', version: VERSION_NEUTRAL })
export class InvitePageController {
  @Get(':code')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  page(@Param('code') raw: string): string {
    const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    const pretty = code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : '';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>You're invited to a circle on Kinnred</title>
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#FFF8F1;color:#460B06}
.card{max-width:380px;margin:24px;padding:32px 28px;background:#FFFEFB;border:1px solid #F5D7C7;
border-radius:24px;text-align:center}
.dot{width:72px;height:72px;border-radius:50%;margin:0 auto 18px;
background:linear-gradient(135deg,#F69300,#F1300B)}
h1{font-size:22px;margin:0 0 8px}p{color:#885442;line-height:1.5;margin:0 0 18px}
.code{font-size:30px;font-weight:700;letter-spacing:3px;padding:14px;border-radius:14px;
background:#FFEDDB;margin:0 0 18px;user-select:all}
a.btn{display:block;padding:14px;border-radius:999px;color:#fff;text-decoration:none;font-weight:600;
background:linear-gradient(90deg,#F69300,#F1300B)}
small{display:block;color:#946452;margin-top:14px}
</style></head><body><div class="card"><div class="dot"></div>
<h1>You're invited to a circle</h1>
${
  pretty
    ? `<p>Open Kinnred, go to <b>Circles</b>, tap <b>Join with code</b> and enter:</p>
<div class="code">${pretty}</div>
<a class="btn" href="kinnred://c/${code}">Open Kinnred</a>
<small>Don't have Kinnred yet? Ask the person who invited you for the app.</small>`
    : `<p>This invite link isn't complete. Ask for the link again.</p>`
}
</div></body></html>`;
  }
}
