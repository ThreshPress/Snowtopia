# Selling the Family Pack

Snowball Kingdom sells one thing: **the Family Pack**, 14 extra looks (2 pets, 4 hats, scarves, snowball trails, a freeze burst, board designs, a title). One payment, one code, every device in the family. The game stays free and complete without it.

**It's off until you switch it on.** With nothing set up, the game never mentions it.

- See it on your phone now: open the game with `?shop=preview` on the end of the address. A small **For grown-ups** button appears at the foot of the title screen.
- See the pages: `/family-pack?preview`, `/privacy?preview`, `/terms?preview`.

## Decide first
| What | Suggestion |
|---|---|
| Price | $4.99 to $7.99. Start at one and leave it a month |
| Who's selling | Your name or business name. It's shown on the pages |
| A contact address | One you read, and don't mind being public. Not your personal one |
| Refunds | 14 days, no questions, is what the pages say. Change it with `SHOP_REFUND_DAYS` |

Read the privacy and terms pages before you open. They describe what the game really does, but they're a starting draft, not legal advice. Selling to families may bring tax and children's-privacy rules with it (in the US, sales tax and COPPA), so it's worth an hour with somebody who knows them.

## Set it up with Stripe
1. Make a Stripe account and a product called *Snowball Kingdom Family Pack*, with a one-off price.
2. Make a **Payment Link** for it. In its *After payment* settings, choose to **redirect customers to your website** instead of showing Stripe's confirmation page, with this address (keep the curly brackets as they are):
   `https://snowtopia.onrender.com/thanks?session_id={CHECKOUT_SESSION_ID}`
3. Make a **restricted API key** that can only *read* **Checkout Sessions**. Nothing else.
4. In Render: the snowtopia service → **Environment** → add these, then save:

| Variable | What to put | |
|---|---|---|
| `SHOP_SECRET` | Press **Generate**. Never change it: every code is made from it | needed |
| `SHOP_LINK` | The Payment Link's address | needed |
| `SHOP_PRICE` | The same price, as people read it: `$6.99` | needed |
| `SHOP_CONTACT` | Your contact address (not needed if `CONTACT` is set) | needed |
| `STRIPE_KEY` | The restricted key | needed for Stripe |
| `SHOP_SELLER` | Your name or business name | |
| `SHOP_OWNER` | A long password of your own, for `/shopkeeper` | |
| `SHOP_REFUND_DAYS` | `14` | |
| `SHOP_STRIPE_LINK_ID` | `plink_...`, if this Stripe account sells other things as well | |
| `SHOP_REVOKED` | Codes that should stop working, with commas between | |

Type keys and passwords into Render yourself. Don't paste them into a chat, an email or the code.

**Try it with Stripe's test mode first**: a test Payment Link and a test key (`rk_test_...`), and Stripe's test card. The pages say "test payments", and codes made in test mode stop working by themselves when you put the live key in.

## Day to day
- **Is it working?** Render's log has a line like `[shop] since starting: 14 looked, 3 went to pay, 2 thank-you pages, 2 codes used`. It's a tally only: nothing about who.
- **Free codes** for friends, reviewers or a giveaway: `/shopkeeper`, with your `SHOP_OWNER` password.
- **A refund:** refund it in Stripe, open that payment's thank-you page (`/thanks?session_id=cs_live_...`, the id is on the payment in Stripe) to see its code, and add the code to `SHOP_REVOKED`.
- **"I've lost my code":** the same page shows it again.

## Selling somewhere else
Any shop that can hand out codes works. For **itch.io**: make a batch at `/shopkeeper`, then upload them under *Distribute → External keys → Other*. Put your itch.io page in `SHOP_LINK`. No `STRIPE_KEY` needed.

**App stores** have rules of their own about selling, and usually want their own checkout. If you wrap the game for one, open it at `/?app=store`: the Buy button goes, and codes still work.

## Before a lot of people come
- Render's free plan sleeps after 15 quiet minutes and takes about a minute to wake. Render itself says it isn't meant for production. Somebody who's just paid shouldn't meet that, so move to a paid plan when you open.
- Progress lives on each device. **Move my progress** in Settings is the backup.

## The rules it keeps (please don't break them)
Looks only. Nothing random. No prompts to children, no countdowns, no "only today". A question for a grown-up before anything about money. What you get is all on show first. `tests/shop.test.js` and `npm run test:shop` check them.
