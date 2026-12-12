# Huawei FusionSolar on the Echo Show 15 — private Alexa skill + widget

Huawei offers no official Alexa skill or widget for FusionSolar.
This is a private custom Alexa skill with an APL homescreen widget that shows
your solar plant on the Echo Show 15. It is **not** published in the Skill
Store and runs only on your own devices.

Shown values: PV power, house consumption, grid (feed-in negative/green,
import positive/red), daily yield, self-consumption, and an animated
energy-flow graphic (house with garage, dots travelling panel → house → grid,
direction, colour and speed following the actual power flow).

Built in one weekend with Muse, which had just launched in Switzerland.

## Architecture

- **Alexa skill** (Custom, German DE, invocation "meine solaranlage")
  with APL + Data Store interfaces and a homescreen widget
  (`widget/widget-document.json`).
- **AWS Lambda** in `eu-west-1`, Node.js 26, async handler
  (callback handlers are deprecated since Node.js 24).
- **Data sources:**
  - FusionSolar kiosk JSON for PV power and day/month/total yield.
  - Unofficial web-portal login client (`lambda/web.js`) for house
    consumption, grid feed-in/import and self-consumption, with kiosk
    fallback. The official route is the FusionSolar Northbound API via
    your installer (see below).
- **Widget updates:** Alexa Data Store push on skill invocation and widget
  install, plus an EventBridge Scheduler (`rate(15 minutes)`) that calls the
  Lambda with an empty event to refresh the widget automatically.

## Setup

1. **Alexa Developer Console** (same Amazon account as the Echo):
   create a Custom skill, language Deutsch (DE), hosting
   "Provision your own endpoint", start from scratch.
   Enable interfaces: Alexa Presentation Language (APL), Data Store,
   Data Store Package Manager. Save and build.
2. **Interaction model:** paste
   `skill-package/interactionModels/custom/de-DE.json` into the JSON editor,
   save, build.
3. **Lambda:** create a function in `eu-west-1` (Node.js 26), upload a zip
   of `lambda/` including `node_modules` (`npm install` first), set timeout
   to 30 s, add an Alexa Skills Kit trigger with your skill ID, and paste the
   Lambda ARN into the skill endpoint (Default + Europe/India regions).
4. **Widget:** in the console under Multimodal Responses, create a widget and
   replace its document with `widget/widget-document.json`. Install it on
   your Echo Show 15 via Install / Send to Device, then add it from the
   widget gallery.
5. **FusionSolar kiosk URL:** in the FusionSolar web portal, open your plant,
   click **Kiosk**, enable it and copy the URL. Treat it like a password:
   anyone with the link sees your plant data. The `kk` token typically
   expires after about a year.
6. **Environment variables** on the Lambda (see `.env.example`):
   `FUSIONSOLAR_KIOSK_URL`, optionally `FUSIONSOLAR_WEB_USER` /
   `FUSIONSOLAR_WEB_PASSWORD` (portal login for consumption/grid),
   `FUSIONSOLAR_STATION_DN`, `ALEXA_CLIENT_ID` / `ALEXA_CLIENT_SECRET`
   (from the console, for the Data Store push),
   `ALEXA_API_ENDPOINT=https://api.eu.amazonalexa.com`, and `ALEXA_USER_ID`
   (from the CloudWatch log line after the first invocation) for auto-refresh.
7. **Auto-refresh:** add an EventBridge Scheduler trigger,
   `rate(15 minutes)`, empty payload. The handler detects the scheduled
   event and pushes fresh values to the widget.

## Honest limitations

- Kiosk data can be up to ~30 minutes old. This is a wall display, not
  real-time monitoring.
- The web-portal client is unofficial. If Huawei changes the login or
  endpoints, the widget falls back to kiosk-only values (PV + yield).
- Invoking the skill on the Echo gives audio only; the fullscreen APL view
  renders in the Developer Console simulator.
- Tapping the widget stops the flow animation until the next refresh.

## Official alternative: Northbound API

For real consumption/grid data there is the official FusionSolar Northbound
API (`thirdData/getStationRealKpi`, `getDevRealKpi`). It needs an API account
created by your installer, with username, password and station code.
Cleaner, but slower to get. The kiosk + web-portal route works without the
installer and is plenty for a wall widget.

## Lessons learned (Echo Show 15, Dec 2026)

- AVG graphics: put the graphic in the document `graphics` block and reference
  it by plain name (`"source": "houseGraphic"`, no `@`). Inline AVG objects
  and `@name` references render as blank space.
- Animating a `VectorGraphic` component's opacity did not work on the device.
  Animated flow dots are absolutely positioned `Text` components (`●`) with
  `AnimateItem` opacity, per-dot `delay` for travel direction, and a
  data-bound `duration` that scales with power.
- "Send again" in the Alexa Developer Console adds another widget copy on the
  Echo instead of replacing it. Remove all copies on the device and add the
  widget once from the gallery after code changes (cache!).
- Copy `ALEXA_USER_ID` exactly from the CloudWatch log line. A truncated ID
  fails the Data Store push with `Invalid input length 222`.
- All credentials live only in Lambda environment variables. Never commit them.

## Tests

```bash
cd lambda && npm test
```

## Sources

- Amazon: About Widgets and APL —
  https://developer.amazon.com/en-GB/docs/alexa/alexa-presentation-language/about-widgets-and-apl.html
- Amazon: APL Data Store Extension —
  https://developer.amazon.com/en-GB/docs/alexa/alexa-presentation-language/apl-ext-data-store-extension.html
- Amazon: Data Store REST API Reference —
  https://developer.amazon.com/en-US/docs/alexa/alexa-presentation-language/data-store-rest-api-reference.html

## License

MIT
