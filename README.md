# Tiffany's Maleny – wedding seating planner

A web app where each couple signs in, uploads their guest list from Excel and gives every guest a seat on the floor plan agreed at their planning meeting.

- **Venue dashboard (staff):** create a couple, pick their floor plan from the 2026 table layouts (filter by guest numbers, bridal table position and table style), email them a sign-in link, change a layout, open any couple's planner.
- **Couple planner:** guest list on the left, floor plan on the right. Drag guests onto seats (or tap a guest, then a seat). Remove tables, restore them, or add extra tables of the types used in that layout, up to the layout's maximum.
- **Guest details:** first and last name, dietary requirement, age group (adult, adolescent, child, infant), highchair (takes one place), wheelchair with no chair needed (takes one place), and role (VIP, Mother/Father of the Bride, Mother/Father of the Groom, Best Man, Maid of Honour, Couple).
- **Outputs:** floor plan with names and tags on every seat, a table-by-table list, totals for dietary needs, highchairs and wheelchairs, and Print / PDF.

There is no build step: it is plain HTML, CSS and JavaScript.

## Files

| File | What it is |
|---|---|
| `index.html`, `app.js` | The app |
| `config.js` | Supabase keys (leave empty for demo mode) |
| `layouts.json` | All 49 seated floor plans from the PDF: table positions, shapes and seat counts |
| `plans/` | Floor plan backgrounds (`L26.jpg` = PDF page 26) and picker thumbnails |
| `guest-template.xlsx` | The Excel template couples download |
| `supabase/schema.sql` | Database tables and security rules |
| `tools/` | The scripts that turned the PDF into `layouts.json` and `plans/` |

## Demo mode

With `config.js` empty, everything is stored in the browser you are using. That is good for trying it out, but data is not shared between devices. The sample couple signs in with `kelly@example.com`, code `TIFF26`.

## Going live (about 30 minutes, once)

1. **Supabase** (database and sign-in): create a free project at supabase.com and choose the **Sydney** region so guest details stay in Australia.
   - SQL Editor → paste `supabase/schema.sql` → Run.
   - Add your staff emails: `insert into public.staff (email) values ('name@yourvenue.com.au');`
   - Authentication → URL Configuration: set **Site URL** to the address where the app will live (step 2).
   - Authentication → Emails → SMTP: connect your own email sender (for example your Microsoft 365 or Google Workspace account). Supabase's built-in sender only allows a few emails an hour.
   - Project Settings → API: copy the **Project URL** and the **anon public** key into `config.js`.
2. **Hosting** with GitHub Pages: in this repository go to Settings → Pages → Deploy from branch → `main` / root. The app will be at `https://<your-account>.github.io/<repo-name>/`. You can point a subdomain like `seating.tiffanysmaleny.com.au` at it later.
3. Sign in on the **Tiffany's staff** tab with your email, create a couple, and the couple gets their sign-in link by email.

## Updating floor plans

If the PDF changes, run `tools/extract.py` then `tools/build_layouts.py` (Python with `pdfplumber` and `opencv-python`, plus `pdftoppm`) to rebuild `layouts.json` and `plans/`. Each layout keeps its PDF page number as its id, so if pages move, existing couples need their layout checked.

## Layout notes taken from the PDF

A few layouts list a maximum that differs from the tables drawn on the page. The app uses the drawn tables for seats and the PDF maximum for the limit on adding tables. Please check these: p.11 (max 140, 6 long tables = 120 seats), p.12 (max 120, 7 long tables = 140 seats), p.28 (max 70 + bridal, 8 round tables = 80 seats), p.55 (max 50 + bridal, 6 round tables = 60 seats). The cocktail layout (p.57) has no seat allocation and is not included.
