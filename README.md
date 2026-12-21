# VORIX website
Open `index.html` in any browser. No install or build step.

## Replace the logo
Replace `assets/images/logo.png` (same name; a transparent PNG with dark lettering works on the light site). `logo-light.png` is a white version for dark backgrounds. Favicon: `assets/icons/favicon.png`.

## Replace homepage photography
Hero: `assets/images/hero.jpg`. Editorial/brand photos: `assets/images/brand/` (`brand-01.jpg` homepage, `brand-02.jpg` and `brand-03.jpg` About page). Keep the file names or edit the `src` in the HTML.

## Add or edit products (all in `js/products.js`)
One object in the `products` array = ONE clothing design. Its colours live inside it, so a shirt in four colours is still one card.
1. Save every colour photo in `assets/images/products/` (e.g. `shirt-black.jpg`, `shirt-white.jpg`).
2. Copy a product object, give it a new unique `id`, and edit `name`, `category`, `description`.
3. List each colour with `C("Colour name", swatch, "file.jpg", "#backgroundHex", ["extra-photo.jpg"])`.
   - `swatch` is the colour dot: one hex like `"#151515"`, or two for two-tone: `["#D9291C", "#151515"]`.
   - `"#backgroundHex"` is the colour at the edge of the photo (it fills any empty space around tall images).
   - The extra photos list is optional (`[]` if none). Extra photos appear in the slider under that colour.
4. `price`: ONE fixed price per product, shared by every colour (a number like `25000`, or `null` for "Price on request").
5. `sizes`: `["M", "L", "XL"]` shows size buttons; `[]` hides them. `availability`: any text.
6. `featured: true` shows it on the homepage (first 8). `newArrival: true` adds it to New Arrivals.
7. `category` creates the homepage tile and the Collections filter automatically.
To change a price or description later, just edit that product's line.
The `price` on each product is its regular official price (see PRICE_UPDATES.md). A site-wide sale is set by `DISCOUNT_PERCENT` at the top of the file (currently 0, no sale): the reduced price is shown tagged "-20%" with the regular price struck through, and the bag, checkout and WhatsApp message use the reduced price. Set it to 0 to end the sale. To change a price, edit that one number: it updates everywhere automatically.

## Change WhatsApp details
In `js/products.js` change `WHATSAPP_NUMBER` (international format, no +, e.g. `2348085328076`). Also edit the visible number `+234 808 532 8076` in `contact.html` (the `tel:` link and text) and in the footer of each HTML page.

## Product photo slider (autoplay)
In the full-screen product view the photos change automatically every 3 seconds with a fade. The interval is `AUTOPLAY_MS` (3000) near the top of the product-view code in `js/collections.js`. Autoplay pauses while the pointer is over the photo (desktop), while a finger is on it (mobile), and when the tab is hidden. It stops when the view closes, never runs for single-photo products, and is switched off for visitors who prefer reduced motion. Arrows, dots, colour swatches, keyboard arrows and swipes all work and restart the 3-second countdown.

## Social media links
Open `js/products.js` and edit `SOCIAL_LINKS` at the top: put the official VORIX Instagram, TikTok and Facebook profile addresses between the quotes. The three "Follow" cards on the homepage update automatically and open in a new tab. Until you replace them, each card opens that platform's home page.

## Order / enquiry page (order.html)
Every "Order Now" button opens `order.html?product=ID&colour=NAME&size=SIZE&qty=N`. The page reads the product, price and photos straight from `js/products.js` (nothing is repeated on the page), shows the selected colour, size and quantity, totals the price, and on "Submit Order via WhatsApp" opens WhatsApp at the number in `WHATSAPP_NUMBER` with the full order message ready to send. The customer must press Send in WhatsApp; nothing is sent automatically. Invalid or unknown product links show a friendly "couldn't find that product" message.

## Shopping bag (cart.html)
- **Add to Cart** is on every product card and in the full-screen product view. Cards ask for a size first when a product has sizes; the product view also has a quantity control.
- The bag is saved in the browser (`localStorage`), so it survives page changes, refreshes and closing the browser. Only the product number, colour, size, quantity and tick state are saved. Names, photos and **prices are always read from `js/products.js`**, so changing a price there updates every bag.
- On `cart.html` customers tick the items to order now. Totals count ticked items only, and **Proceed to Checkout** opens `order.html?cart=1` with only those items. Unticked items stay in the bag. WhatsApp only ever receives the ticked items.
- After sending, the checkout page offers "remove these items from my bag". Items are never removed automatically, because the order isn't confirmed until the customer presses Send in WhatsApp.
- Delivery fee: set `DELIVERY_FEE` in `js/products.js` (for example `3000`). Leave it `null` to show "To be confirmed".
- Note: if you open the files straight from a folder, some browsers (for example Firefox) store data separately for each file, which can empty the bag when changing pages. Chrome and Edge work, and any normal web hosting works in every browser.

---

# Admin dashboard (Supabase)

The storefront keeps working exactly as before. Connecting Supabase adds a private owner dashboard at **/admin/** and makes products, homepage text/photos, pages, prices and settings editable without touching code.

## What you need
A Supabase project (free tier is fine). No `npm install` and no build step: serve the folder with any static host or locally with `python -m http.server 5500`, then open `http://localhost:5500/` (storefront) and `http://localhost:5500/admin/` (dashboard). The dashboard needs a web server (not `file://`) and internet access for the Supabase library.

## One-time setup (about 10 minutes)
1. **Create the database.** Supabase dashboard > SQL Editor > paste and run `supabase/setup.sql` (tables, Row Level Security, storage buckets `product-images` and `site-media`, order function, default content). It is safe to run again. The same SQL is split into `supabase/migrations/` for the Supabase CLI.
2. **Add your keys.** Project Settings > API: copy the *Project URL* and the *anon / publishable* key into `js/supabase-config.js`. **Never** use the `service_role` / secret key anywhere in this project.
3. **Create the administrator.** Authentication > Users > *Add user* > enter the owner's email and password, tick *Auto Confirm User*. Then in the SQL Editor run: `select public.make_admin('owner@example.com');` (use that email). Only accounts passed to `make_admin` can use the dashboard; every table is protected by Row Level Security, so a signed-up stranger sees nothing.
4. **Turn off public sign-ups.** Authentication > Sign In / Providers > disable "Allow new users to sign up" (and keep email confirmations as you prefer). The storefront never needs customer accounts.
5. **Copy your 8 existing products into the database (optional but recommended).** SQL Editor > run `supabase/seed_existing_products.sql`. It uses a starting stock of **10 per product, which is only a placeholder**: set the real quantity in Products. While the database has no published products, the website keeps showing `js/products.js`.
6. Open `/admin/`, sign in, and open Settings to review the store details.

## Changing the administrator password
- In the dashboard: **Settings > Your account > Change password** (minimum 10 characters), or
- Supabase dashboard > Authentication > Users > the user > *Send password recovery* / *Update user*.

## What each section does
| Section | Notes |
|---|---|
| Overview | Counts, paid revenue, recent orders/products and low stock, all read live from the database. Revenue only counts orders you marked **paid**. |
| Products | Create/edit/delete, publish/unpublish, price + discounted price, stock, category, colours (with swatches), sizes, multiple images with a primary image, per-colour images, featured / new-arrival flags. Deleting a product also deletes its stored images. |
| Categories | Name, description, image, visibility, display order, assign products. Hidden categories hide their products from the storefront. |
| Media | Upload banners/promos/content images into folders, copy URL, replace (same URL), delete. Images are resized to max 1600 px and converted to WebP in the browser. |
| Homepage | Hero, announcement bar, scrolling banner, section headings, brand story, closing banner, featured products. A section switched off shows its original wording. |
| Pages | Rich-text pages. `about` and `contact` appear as an extra section under the designed pages; other pages open at `page.html?slug=…` and can be linked in the footer. |
| Orders | The storefront checkout still opens WhatsApp; it now also saves the order (prices are recomputed by the database). Update status (pending, processing, shipped, completed, cancelled), payment status (manual), internal notes. |
| Customers | Created from orders (the storefront has no customer accounts): profile and order history. |
| Settings | Store name, email, phone, WhatsApp number, social links, store-wide sale %, delivery fee, low-stock level. |

## Notes and limits
- **No payment gateway is connected.** Orders start as `unpaid`; you set `paid` yourself after confirming payment. Nothing is simulated.
- Stock is **not** reduced automatically when an order arrives (orders are confirmed over WhatsApp). Update stock in Products.
- The dashboard page files are static and public, but they contain no data. Access is enforced by Supabase Auth + Row Level Security (see `supabase/migrations/20261129000200_rls_and_storage.sql`). Admin pages send `noindex`.
- Order recording is a public database function with input validation but no rate limiting; consider Supabase's bot protection (CAPTCHA) or an edge function if you see spam.
- Environment variables: none. The only configuration is `js/supabase-config.js` (public URL + anon key).
