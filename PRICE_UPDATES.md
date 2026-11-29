# VORIX price record

## 20% SALE (active)
`DISCOUNT_PERCENT = 20` at the top of `js/products.js` takes 20% off every product automatically. The prices in the table below are the REGULAR prices (shown struck through). Customers see and pay the reduced price:

| Product | Regular (struck through) | Sale price |
|---|---|---|
| Wear Your Vision Tee | ₦60,000 | ₦48,000 |
| Basketball Tank | ₦40,000 | ₦32,000 |
| Racer Crop Top | ₦40,000 | ₦32,000 |
| Quarter-Zip Sweatshirt | ₦75,000 | ₦60,000 |
| Red & Black Track Jacket Set | ₦150,000 | ₦120,000 |
| Black & Orange Track Set | ₦190,000 | ₦152,000 |
| Wide-Leg Joggers | ₦45,000 | ₦36,000 |
| Stay In Motion - Hoodie & Jogger | ₦220,000 | ₦176,000 |

To end the sale set `DISCOUNT_PERCENT = 0`; to change it, change the number (for example 10 or 30).

## Official prices (confirmed by VORIX, Nov 2026)
| ID | Product | Price | Previous (sample or earlier) |
|---|---|---|---|
| 1 | VORIX Wear Your Vision Tee | ₦60,000 | ₦22,000 (sample) |
| 2 | VORIX Basketball Tank | ₦40,000 | ₦18,000 (sample) |
| 3 | VORIX Racer Crop Top | ₦40,000 | ₦65,000 (read from price-list image), ₦16,000 (sample) |
| 4 | VORIX Quarter-Zip Sweatshirt | ₦75,000 | ₦38,000 (sample) |
| 5 | Red & Black Track Jacket Set | ₦150,000 | ₦55,000 (sample) |
| 6 | Black & Orange Track Set | ₦190,000 | ₦150,000 (earlier official price), ₦58,000 (sample) |
| 7 | VORIX Wide-Leg Joggers | ₦45,000 | new product |
| 8 | VORIX Stay In Motion - Hoodie & Jogger | ₦220,000 | new product |

Notes
- The earlier price-list image showed Crop Top ₦65,000. VORIX then confirmed the Racer Crop Top is ₦40,000, so ₦40,000 is used.
- Joggers (₦45,000) are now on the website as product 7. The price list also shows a Jersey at ₦80,000, which has no matching product yet.

Note: once Supabase is connected, prices are edited in /admin/ > Products. The prices in `js/products.js` are then only the offline fallback.
