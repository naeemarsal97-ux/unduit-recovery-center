# Design reference note

Research was time-boxed (~15 min). **No authenticated Unduit application screenshots were available**, so the UI follows verified public branding plus the product mock shown on unduit.com, with conservative inferences. This is not a replication of Unduit's internal design system.

## Sources reviewed
| Source | What it gave |
|---|---|
| https://www.unduit.com/ (computed styles via browser) | Inter loaded from Google Fonts (alongside Plus Jakarta Sans / DM Sans); text colours `#344054`, `#1A1A1A`, `#98A2B3` (Untitled-UI-style slate gray scale); dark "Book a demo" primary button; 10px radius buttons |
| unduit.com hero product mock ("Buy" app) | Dark narrow left icon rail, white canvas, page title + one-line subtitle, orange-underlined tabs, search top-right, white bordered cards, orange outline for selected card, dark primary button |
| https://www.unduit.com/lp/unduit-homepage/images/brand-logo.svg | Wordmark `#1D2939`; accent gradient `#FFA005 → #F76C1A` |
| https://www.unduit.com/platform | Module/app names: Unduit Manage, Shipment Tracking, Shipping Label, Team Manager, Insight Center, Audit Manager… Platform areas: Procure & Deploy, Track & Manage, Maintain & Support, **Recover & Secure**, Redeploy or Recycle |
| https://www.unduit.com/services/recover-and-secure/ | Terminology: "return kits for leavers", "asset recovery", "chain of custody", "shipment tracking", "pickup" |

Not reviewed (time-box): G2/Capterra screenshots, YouTube walkthroughs, docs.unduit.com, the logged-in app (app.unduit.com).

## Applied decisions
- **Hierarchy:** Platform → Recover → Employee Recovery Center (breadcrumb). "Recover" chosen because the public site groups returns under *Recover and Secure*; exact in-app naming is unverified.
- **Shell:** dark icon rail + white top bar, mirroring the public product mock. Only *Recover* is active; other rail icons are non-interactive context (labelled as not part of the prototype).
- **Colour:** slate grays for text/borders, near-black primary buttons (as on unduit.com), orange used sparingly for active tab, selection and "You" ownership. Status colours (red/amber/blue/green/violet) are inferred, always paired with an icon + text label.
- **Logo:** a text wordmark with an orange "u" is a placeholder; the real SVG logo is not embedded.
- **Terminology:** "recovery kit", "return", "warehouse", "repair vendor", "custody" follow the public Recover page. Status names are this prototype's own — Unduit's real status vocabulary is unverified.
