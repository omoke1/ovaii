# OVAII Store — Owner & Team Handbook

Welcome to your store handbook. Everything in this guide is written for **store owners, managers, and team members**—no technical knowledge needed. Use the menu on the left (or the search bar) to jump straight to any task.

---

## 1. Signing In to Your Store Workspace

1. Go to **`/admin`** and sign in with your team email and password.
2. **First time only:** If you are the owner setting up the store for the first time, the sign-in screen will ask you to create your permanent owner password. Save it somewhere safe.
3. **Quick tip — Jump anywhere fast:** Press **`Cmd + K`** (Mac) or **`Ctrl + K`** (Windows) inside Admin—or click **Quick Search** in the top bar—to find any order, product, customer, or Admin page instantly.
4. **Opening & editing this handbook:** Click **Owner Docs** near the bottom of the Admin sidebar anytime (private to signed-in team members and hidden from customers and search engines). **Admins** can also click **Edit Handbook** in the top bar to update this guide right inside the browser.

---

## 2. Team Roles & What Each Person Can Access

Go to **Administration → Team** to add staff, change roles, or remove access. Each role automatically shows only the pages that person needs:

| Role | What They Can Do |
| :--- | :--- |
| **Admin** *(Owner)* | Full access to everything, including Team, Settings, and Payments |
| **Manager** | Run day-to-day operations: Orders, Products, Collections, Lookbooks, Brands, Blog, Email Templates, Support, Customers, Marketing, and Analytics |
| **Inventory Manager** | Manage Products, stock levels, Collections, Lookbooks, Featured Brands, and Support messages |
| **Order Manager** | Process Orders, shipping, returns, Customer lookups, Support messages, and Email Templates |
| **Marketing Manager** | Manage Lookbooks, Blog & SEO, Email Templates, Marketing, Exit Popup & Newsletter, Support, and Analytics |

### How to Add or Change a Team Member
1. Go to **Administration → Team**.
2. Fill in the person's **Name**, **Email**, and choose their **Role**.
3. Click **Add Member**.
4. To change someone's permissions later, switch their **Role** dropdown—their sidebar updates immediately.
5. To remove access, deactivate or remove their account from the list.

---

## 3. Managing Products, Prices & Stock

### How to Add a New Product
1. Go to **Store Management → Products**.
2. Click **Add Product**.
3. Fill in:
   - **Title & Brand**
   - **Department** (`Women` or `Men`) and **Category**
   - **Price:** Always enter prices in **USD** (your store's base price). Shoppers viewing the store in **NGN** or **GBP** automatically see the converted price.
   - **Original Price (for Sales):** If you want a product to show as **On Sale**, enter the higher old price here. The store automatically calculates and shows the `Now` / `Was` price and `-XX%` discount badge in every currency.
   - **Description, Sizes & Colours**
   - **Photos & Short Video:** Upload product photos and an optional short video clip (4–7 seconds works best for hover previews).
   - **Stock Count** for each size and colour.
4. Set status to **Published** (or **Draft** if you're not ready to show it yet) and click **Save**.

### How to Update Prices, Run a Sale, or Restock
1. Go to **Store Management → Products**.
2. Find the product and update the price or stock directly inline—or open it to edit full details.
3. **Out-of-stock alerts & demand:** When a size sells out, shoppers can enter their email to be notified when it comes back. Open **Products → Restock Demand** to see which products and sizes have the most shoppers waiting, mark alerts notified, or export the list to CSV.
4. **Customer review moderation:** Open **Products → Customer Reviews** to view shopper-submitted reviews, see verified-buyer badges, and delete spam or off-topic posts.

### How to Upload Many Products at Once (CSV)
1. Go to **Store Management → Products**.
2. Click **Import CSV** → **Download CSV Template**.
3. Fill in your products in Excel or Google Sheets following the template columns and save as `.csv`.
4. Click **Choose CSV File** to upload them in bulk.
5. Use **Export CSV** anytime to save a backup spreadsheet of your catalog.

---

## 4. Managing Orders, Delivery & Returns

### How to Process an Order
1. Go to **Store Management → Orders**.
2. Click any order to view:
   - Items, sizes, and colours ordered
   - Delivery address and **customer delivery notes**
   - Payment status and order timeline
3. Update the order status as it progresses:
   - `Pending payment` → `Processing` → `Packed` → `Shipped` → `Delivered` *(or `Cancelled`)*
4. **Bulk order updates:** Tick the checkboxes next to multiple orders (or the select-all box in the table header), choose a status, and click **Apply status** to update them all in one click.
5. **Private Staff Notes:** Inside any order, use the **Private Staff Notes** box for call logs, packing reminders, or escalation notes. Customers **never** see these notes.
6. Click the invoice button whenever you need a downloadable/printable **PDF invoice**.
7. Click **Export Orders CSV** to download your filtered orders for accounting or dispatch.

> **Good to know:** Customers can update their delivery address or cancel an order themselves from their account while the order is still in `Pending payment` or `Processing`. Once you move it to `Packed` or `Shipped`, they can no longer edit or cancel it.

### How to Handle a Return Request
1. Open the **Returns** view inside **Orders**.
2. Read the customer's reason and details.
3. Add a short **Admin note** if helpful, then click **Approve** or **Reject**.
4. When your email service is connected, the customer automatically receives the matching decision email.

### How to Set Up Shipping Fees & Free Delivery
1. Go to **Administration → Settings → Shipping**.
2. Set your:
   - **Free Delivery Threshold** (orders above this amount get free standard delivery)
   - **Standard Shipping Fee**
   - **Express Next-Day Shipping Fee**
3. Enter amounts in **USD**—they automatically convert for **NGN** and **GBP** shoppers.
4. Manage your delivery carriers inside the **Couriers** panel so customers can pick shipping options at checkout.

---

## 5. Changing Currency & Exchange Rates

Your store lets shoppers switch between **USD ($)**, **NGN (₦)**, and **GBP (£)** using the currency selector in the top bar (on both mobile and desktop).

### How to Update Exchange Rates
1. Go to **Administration → Settings → General**.
2. Update:
   - **GBP rate (per 1 USD)** — e.g., `0.79`
   - **NGN rate (per 1 USD)** — e.g., `1600`
3. Your updated rates immediately apply across the entire storefront: homepage drops, product cards, product pages, department carousels, shopping bag, and checkout.

### How to Change Your Default Store Currency
1. Go to **Administration → Settings → General**.
2. Choose **USD**, **NGN**, or **GBP** under the default currency dropdown.

---

## 6. Changing the Top Announcement Bar, "Download App" Button & Footer

Everything in the white bar at the very top of the site (**both mobile and desktop**) and the footer at the bottom is managed in one place.

### Top Announcement Bar & "Download our new app" Button
1. Go to **Administration → Pages & Footer → Top Utility Bar**.
2. From here you can:
   - Turn the **entire top bar** on or off.
   - Change or clear the **notice text** (for example: *New Season Edit · Express Worldwide Delivery*).
   - Turn the **Download our new app** button on or off, rename it, pick its background colour, or change where it sends people.
   - Add, rename, turn on/off, or delete **utility links** (*Journal & Style Blog*, *Track Order*, *Help & FAQs*).
   - Turn the **Region & Currency selector** on or off.

> **Note:** If you turn off **Enable PWA App Banner** in **Settings → Storefront**, the **Download our new app** button also hides automatically when it is set to open the app-download modal.

### Changing the Promo Banner & Promo Code
1. Go to **Administration → Settings → Storefront**.
2. Turn the **Promo Announcement Bar** on or off.
3. Edit the **Banner Text**, **Promo Code**, and **Discount %**.
   - If you clear the Promo Code field, the `WITH CODE:` box on mobile hides automatically.
4. **Important:** Make sure the exact same promo code is created and switched **Active** under **Growth → Marketing → Discounts**, so shoppers can actually apply it at checkout.

### Editing the Footer & Footer Newsletter Box
1. Go to **Administration → Pages & Footer → Footer Builder**.
2. Add, edit, or reorder footer columns, links, social handles, and your copyright line.
3. Use the **Newsletter** section here to switch the footer email signup box on or off and edit its wording.

### Adding or Editing Policy & Info Pages (FAQ, Delivery, Privacy, Terms)
1. Go to **Administration → Pages & Footer → Store Pages**.
2. Click any page to update its title and content, or click **Add Page** to create a new page.
3. Link any page from the **Top Utility Bar** or **Footer Builder** so customers can reach it easily.

---

## 7. Collections, Lookbooks, Featured Brands & Blog

### Collections & Categories
- Go to **Store Management → Collections**.
- Create curated groups (like *Summer Capsule* or *Streetwear Essentials*) and manage custom categories.
- Active categories assigned to `Women`, `Men`, or `All` appear automatically in your storefront navigation.

### Shoppable Lookbooks ("Shop the Look")
- Go to **Store Management → Lookbooks**.
- Upload a lookbook cover image, add a title/description, and attach the matching products so shoppers can browse and add the outfit directly to their bag.

### Featured Brands
- Go to **Store Management → Featured Brands**.
- Add or update brand cards, upload brand imagery, choose which department/category they link to, and turn brands on or off.

### Blog & SEO Articles
- Go to **Growth → Blog & SEO**.
- Write style guides and launch stories, link products directly inside the article (*Shop the Story*), and fill in your SEO title, description, and focus keyword.
- Check the live Google search preview before publishing.

---

## 8. Marketing, Promo Codes & Newsletter Popup

Go to **Growth → Marketing** and use the tabs along the top:

### Discounts (Promo Codes)
1. Click the **Discounts** tab.
2. Click **Add Discount** to create a percentage or fixed-amount code.
3. Set minimum spend (if any), expiry date, and toggle it **Active** or **Paused**.

### Campaigns & Email Broadcasts
- Use **Campaigns** to track sales pushes and seasonal drops.
- Use **Email** to send announcement broadcasts to your customer/subscriber list.

### Abandoned Carts
- View shopping bags that customers started but didn't finish checking out, and send reminder emails to recover sales.

### Ads & Tracking Links
- Build clean UTM tracking links for Instagram, TikTok, WhatsApp, and paid ads so you can see where orders come from in **Analytics**.

### Exit-Intent Newsletter Popup & Subscribers
Click the **Exit Popup & Newsletter** tab to manage the popup that appears when visitors are about to leave the site:
1. **Turn On / Off:** Flip the enable toggle anytime.
2. **Edit Content:** Change the headline, message, offer/code note, button text, delay before triggering, and upload a popup image.
3. **Preview Live:** Click **Preview Live** to see the exact popup on your storefront right away.
4. **Re-testing:** If your browser already dismissed the popup earlier, click **Reset Browser Cooldown** to test it again immediately.
5. **Manage Subscribers:**
   - Filter between **All**, **Exit Popup**, and **Footer** signups.
   - Search by email address.
   - Manually add a subscriber email.
   - Switch any subscriber between **Active** and **Unsubscribed**, or remove them.
   - Click **Export CSV** to download whichever list is currently filtered (with the exact subscriber count shown on the button).

---

## 9. Editing Automated Emails

Go to **Growth → Email Templates** to customize every automated message your store sends:
- Welcome email (new accounts & newsletter signups)
- Order confirmation
- Order packed / shipped / delivered updates
- Return approved & return rejected emails
- Login verification code (OTP)
- Abandoned cart reminder

**How to edit a template:**
1. Pick a template from the left list.
2. Toggle it **Enabled** or **Disabled**.
3. Edit the subject line, headline, message body, highlight box, button text, and footer note.
4. Preview how it looks on **Desktop** and **Mobile**.
5. Pick a real order from the preview dropdown to verify how customer names, order numbers, and totals appear.

---

## 10. Customer Support & Customer Directory

### Customers & CRM
Go to **Store Management → Customers** to manage relationships with your shoppers across three tabs:
- **Directory:** Search customers, check lifetime spend, order history, and saved addresses, merge duplicate profiles, or export your customer list. Click **360° CRM** on any row to open their full customer drawer.
- **Segments:** Automatically groups your audience into **VIP Customers**, **Repeat Buyers**, **First-Time Buyers**, **At-Risk (60d+)**, and **High-Intent Leads** (newsletter, abandoned cart, or restock signups with no order yet). Click any card to view the list and export it for follow-up campaigns.
- **Follow-Ups:** A shared team checklist to track reminders (like checking in after a delivery, following up on a return, or reaching out to a VIP shopper). Assign tasks to teammates, set due dates, filter by **Open / Done / All**, and mark them complete.

**Inside the 360° Customer Profile drawer:**
- See Total Spend, Orders, and Average Order Value at a glance.
- Add preset or custom tags (for example: *Stylist*, *Wholesale*, *Size M/L*) and toggle **VIP** status.
- Save **private team notes** (these are only visible to staff—never to customers).
- Send a personalized email with an optional promo code, schedule a follow-up reminder, and browse one unified timeline of the shopper's orders, returns, support chats, abandoned carts, restock alerts, and newsletter signups.

### Support Inbox
- Go to **Store Management → Support Inbox** to view and reply to messages sent through the floating chat widget on the storefront or from a customer's account page.
- Assign conversations to specific team members and mark them resolved when finished.

---

## 11. Complete Guide to Admin Settings

Go to **Administration → Settings**. Every tab controls a different part of the store:

| Settings Tab | What You Manage Here |
| :--- | :--- |
| **General** | Store name, support email, store address, default currency, **GBP & NGN exchange rates**, **Store Active** (pause/resume accepting orders), and **WhatsApp Support** (turn WhatsApp buttons on/off, set a dedicated WhatsApp Business number, customize the default greeting message, and test the link) |
| **Storefront** | Promo banner text/code/percentage, full-width vs. contained layout, recommended product count & columns, low-stock badges & thresholds, animations on/off, Support Widget toggle, **Enable PWA App Banner**, and **Auto-remove purchased items from Saved Items** (on by default—removes bought items once an order is confirmed) |
| **Payments** | Stripe and Paystack checkout options and payment mode controls |
| **Shipping** | Free delivery threshold, standard shipping fee, express next-day fee, and courier setup |
| **Taxes** | Tax / VAT percentage and whether prices already include tax |
| **Notifications** | Controls for automatic store and customer notifications |
| **Checkout** | **Require customer account before checkout** (leave unchecked to allow guest checkout), **Require delivery phone number**, and **Enable Email OTP sign-in for customers** |
| **Integrations** | Connection status for email, payments, and **Tracking Pixels** (Google Analytics, Meta Pixel, TikTok Pixel) |
| **Security** | **Enable Email OTP sign-in for customers** (6-digit one-time code, valid for 10 minutes), admin two-factor authentication, and session timeout settings |

---

## 12. Quick Troubleshooting

- **I changed a price, but it still looks wrong on one screen:** Refresh the page once and confirm the product price was saved in **USD** and your **GBP / NGN exchange rates** are set properly under **Settings → General**.
- **The currency selector disappeared:** Check **Pages & Footer → Top Utility Bar** and make sure both **Top Utility Bar** and **Currency Selector** are switched on.
- **The "Download our new app" button isn't showing:** Check that the highlight button is turned on in **Pages & Footer → Top Utility Bar**, and that **Enable PWA App Banner** is turned on in **Settings → Storefront**.
- **A promo code isn't working at checkout:** Check **Growth → Marketing → Discounts** and verify the exact code spelling is listed and switched **Active**.
- **The leave-page newsletter popup isn't popping up for me:** Open **Growth → Marketing → Exit Popup & Newsletter**, verify it is switched **On**, and click **Reset Browser Cooldown** (or **Preview Live**).
- **Automated emails aren't sending:** Check that the email template is switched **Enabled** in **Growth → Email Templates** and confirm with whoever manages your hosting that your email sender service is connected and verified.
- **I temporarily need to stop taking orders:** Go to **Settings → General** and switch **Store active (accepting orders)** off. Turn it back on when ready.
- **A staff member sees fewer sidebar items than me:** That's intentional—their **Role** under **Administration → Team** limits which pages they can view. Change their role if they need more access.

---

## 13. Pre-Launch Checklist for the Owner

- [ ] Sign in to `/admin` and make sure your permanent Owner password is set.
- [ ] Update your **Store Name**, **Support Email**, **Address**, and **Social Links** in **Settings**.
- [ ] Confirm your **Default Currency**, **GBP rate**, and **NGN rate** in **Settings → General**.
- [ ] Review **Shipping fees**, **Free delivery threshold**, and **Taxes**.
- [ ] Replace or delete any sample products, prices, and reviews with your real catalog.
- [ ] Create your real promo codes in **Marketing → Discounts** and update the banner code in **Settings → Storefront**.
- [ ] Review your **Top Utility Bar**, **Footer**, **FAQ**, **Delivery**, **Privacy**, and **Terms** pages in **Pages & Footer**.
- [ ] Customize your **Exit-Intent Newsletter Popup** and check your **Email Templates**.
- [ ] Invite your team members and assign the right roles in **Administration → Team**.
- [ ] Place one quick test order from start to finish to confirm checkout, invoices, and order tracking work the way you want.
