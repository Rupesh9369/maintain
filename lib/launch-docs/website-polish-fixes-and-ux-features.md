# Website Launch Polish: 19 Essential Fixes & 20 UX Features

A two-part website quality checklist: **Part 1** covers the 19 must-fix fundamentals before shipping any site, and **Part 2** covers 20 high-impact UX, accessibility, and polish features that make a website feel complete.

---

## Part 1: 19 Essential Pre-Launch Fixes

1. **Find Broken Links**
   - Crawl all internal and external `<a href>` links so zero pages return `404` or dead anchors.
2. **Add a Mobile Menu**
   - Provide a clean hamburger/drawer menu on small screens with clear open/close states and keyboard accessibility.
3. **Add a Favicon**
   - Include modern favicon formats (`favicon.ico`, `icon.svg`, `apple-touch-icon.png`) so your site stands out in browser tabs and bookmarks.
4. **Fix Page Titles**
   - Give every route a unique, descriptive `<title>` (e.g., `Pricing — BrandName`) instead of repeating the same generic title everywhere.
5. **Add Meta Descriptions**
   - Add concise, accurate `<meta name="description">` tags per page for search snippets and link previews.
6. **Fix Footer Links**
   - Verify every link in the footer (Privacy Policy, Terms, Contact, Socials, Docs) goes to a real, working page—no `#` placeholders.
7. **Add a Custom 404 Page**
   - Design a helpful `404` page with a clear message and a button back to the homepage (or search) instead of a raw server error.
8. **Fix the Copyright Year**
   - Render the current year dynamically (`new Date().getFullYear()`) so your footer never looks abandoned in an old year.
9. **Compress Images**
   - Convert large PNGs/JPEGs to WebP/AVIF and resize them to their rendered dimensions to keep load times fast.
10. **Fix Broken Buttons**
    - Test every CTA, icon button, and link across the site to ensure nothing is dead, un-wired, or pointing to `#`.
11. **Add Success Messages**
    - Show clear confirmation feedback (toast, inline banner, or confirmation state) whenever a user saves settings, submits a form, or completes an action.
12. **Add Error Messages**
    - Display helpful, human-readable error messages whenever validation fails or a network/server request errors out.
13. **Remove Placeholder Text**
    - Search the codebase for `Lorem ipsum`, `TODO`, `Coming soon`, `Example Corp`, or dummy numbers and replace them with real copy.
14. **Remove Unused Navigation**
    - Delete empty tabs, unfinished menu items, and dead links—only ship navigation items that lead to complete features.
15. **Fix Mobile Overflow**
    - Check every page at `375px` width for horizontal scrolling (`overflow-x`), oversized tables, or elements sticking past the viewport edge.
16. **Make the Logo Clickable**
    - Wrap your header/navbar logo in a link back to `/` (the homepage), as every user expects.
17. **Make the Phone Number Clickable**
    - Wrap phone numbers in `<a href="tel:+1234567890">` so mobile visitors can tap to call immediately.
18. **Make the Email Clickable**
    - Wrap support/contact emails in `<a href="mailto:hello@yourdomain.com">` so visitors can launch their mail client in one click.
19. **Make Every Page Mobile Optimized**
    - Verify readable font sizes, comfortable spacing, stackable grids, and `44×44px` tap targets on every single route—not just the homepage.

---

## Part 2: 20 High-Impact UX & Polish Features

1. **Full Site Search**
   - Let visitors quickly search pages, docs, products, or FAQs (e.g., a `Cmd+K` / `Ctrl+K` modal or header search bar).
2. **Dark Mode Toggle**
   - Support light/dark themes with a clean toggle, persisted preference, and zero flash on page refresh.
3. **Floating Contact Button**
   - An unobtrusive floating support/chat/WhatsApp/contact button (when appropriate) for high-intent visitors with questions.
4. **Loading Animations**
   - Use smooth skeleton loaders and subtle transition states while data fetches so the UI never feels frozen.
5. **Sticky Headers**
   - Keep primary navigation accessible while scrolling (paired with `scroll-margin-top` so anchor links don't hide headings underneath).
6. **Simple Cookie Banner**
   - Provide a clear, non-intrusive consent banner with equal **Accept** and **Reject** options before loading non-essential trackers.
7. **Hover States**
   - Give every clickable button, card, and link clear hover/focus-visible feedback (`transition`, color/elevation shift) so interactivity is obvious.
8. **Scroll Progress Bars**
   - Show a thin top reading-progress bar on long articles, docs, or guides so readers know how far they've scrolled.
9. **Password Visibility Toggle**
   - Add an eye icon (`Show / Hide`) inside password inputs so users can verify typos without frustration.
10. **Accessible Mobile Menus**
    - Ensure mobile drawers trap focus properly, close on `Escape` or backdrop click, and lock background scrolling while open.
11. **Copy-to-Clipboard Buttons**
    - Add one-click copy buttons (with a *"Copied!"* checkmark state) on code blocks, API keys, referral links, promo codes, and emails.
12. **Expandable FAQ Sections**
    - Use clean accordion components (`<details>`/`<summary>` or accessible ARIA buttons) to answer common objections without cluttering the page.
13. **Scroll-to-Top Button**
    - Show a subtle "Back to top" button after the user scrolls down long pages.
14. **Confirmation Modals**
    - Always prompt with a clear confirmation dialog before destructive actions (deleting an account, canceling a subscription, purging data).
15. **Last Updated Dates**
    - Display *"Last updated: [Date]"* on documentation, changelogs, Privacy Policy, and Terms of Service pages to build trust.
16. **Print Stylesheets (`@media print`)**
    - Hide navbars, sidebars, and ads when printing invoices, receipts, tickets, or documentation pages.
17. **Skip-to-Content Links**
    - Add a visually hidden *"Skip to main content"* link as the first focusable element so keyboard and screen-reader users can bypass repetitive navbars.
18. **UTM Tracking**
    - Capture and preserve `utm_source`, `utm_medium`, and `utm_campaign` parameters across navigation and sign-up/checkout so you know which channels actually convert.
19. **Form Error States**
    - Highlight invalid fields clearly with `aria-invalid`, inline error text below the field, and preserve everything the user already typed.
20. **Form Success States**
    - Show a clear, reassuring success state after form submission (e.g., *"Message sent! We'll reply within 24 hours"*), and disable duplicate submits while sending.
