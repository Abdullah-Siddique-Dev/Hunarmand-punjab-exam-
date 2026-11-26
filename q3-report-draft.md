# MERN Stack Final Examination — Question 3

**Name:** [YOUR FULL NAME]  
**Roll Number (N):** [YOUR ROLL NUMBER]  
**Gmail ID:** [YOUR GMAIL ID]  

---

## Question 3 — Shopping Cart and Safe Checkout (CartCraft)

### 1. Personal Shipping Rules

Let **N** = `[YOUR ROLL NUMBER]`.

- **Flat shipping fee:** `50 + N` = `[50 + N]`
- **Free shipping threshold:** `1000 + N` = `[1000 + N]` (shipping = `0` when `subtotal >= 1000 + N`)

Configured centrally in `q3/backend/src/config.js` via `ROLL_NUMBER` in `q3/backend/.env` and exposed to the React client through `/api/config` and `/api/cart`.

---

### 2. Implemented Features & Verification

- **Accounts & Roles:** JWT authentication (`POST /api/auth/register`, `POST /api/auth/login`) with `admin` (creates/updates products) and `customer` (browses products, manages cart, places/cancels orders).
- **Server-Side Cart:** `Cart` stores only `{ product, quantity }`. Whole-number quantities (`>= 1` and `<= product.stock`) are validated on `POST /api/cart/items` and `PATCH /api/cart/items/:productId`. Product prices are always read from MongoDB.
- **Safe Checkout (`POST /api/checkout`):** Ignores any client-sent prices or totals; computes `subtotal`, `shipping`, and `total` on the server; atomically decrements stock with rollback if any item is short; enforces `Idempotency-Key` via a unique `{ user, key }` index; clears the cart on success.
- **Orders & Cancel:** `GET /api/orders` returns only the signed-in user's orders; `GET /api/orders/:id` allows only the owner or an `admin`; `POST /api/orders/:id/cancel` atomically transitions `status` from `'placed'` to `'cancelled'` so stock is restored once even if called twice.

---

### 3. Screenshots & Test Output

#### A. Cart Page Screenshot
> *[Insert screenshot of `/cart` showing items, Subtotal, Shipping (`50 + N`), Total, and Checkout button]*

#### B. Order Details Screenshot
> *[Insert screenshot of `/orders` showing a placed/cancelled order and its totals]*

#### C. Repeated-Key & Safety Test Output
Below is the verified output of `npm run test:safety` (shown with placeholder `ROLL_NUMBER=0`; re-run after setting your `ROLL_NUMBER=N` in `q3/backend/.env`):

```text
Personal shipping config: N=0, flatFee=50 (50+N), freeThreshold=1000 (1000+N)
PASS 1: JWT auth and Admin/Customer role guards
PASS 2: Cart ignores tampered prices, validates PATCH/DELETE; subtotal=800 -> shipping=50, total=850
PASS 3: Same Idempotency-Key (order-key-001) sent concurrently & sequentially -> 1 order (6b0861f39c1d13142d542deb), stock 10 -> 8, cart emptied
PASS 4: All-or-nothing low-stock failure left Mouse stock at 8 and Keyboard stock at 1
PASS 5: Order owner-only and Admin access enforced
PASS 6: Cancelling order multiple times restored Mouse stock once (8 -> 10)
ALL SAFETY CHECKS PASSED
```

---

### 4. Decision Log

Three main choices shaped my CartCraft backend. First, for all-or-nothing stock reduction, `POST /api/checkout` decrements each item using `Product.findOneAndUpdate` with a `stock >= quantity` condition and rolls back earlier items with `$inc` if any item runs short. I chose atomic conditional updates with rollback over multi-document transactions so the app works on a standalone local MongoDB server without needing a replica set. Second, to handle double-clicks and concurrent retries with the same `Idempotency-Key`, I added a separate `IdempotencyKey` collection with a unique `{ user, key }` index. Claiming the key before touching stock ensures a duplicate request hits `E11000` and returns the original order instead of creating a second one. Third, `Cart` stores only product IDs and whole-number quantities—never prices—so `/api/cart` and `/api/checkout` always fetch prices from MongoDB and calculate the `50 + N` shipping rule strictly on the server.
