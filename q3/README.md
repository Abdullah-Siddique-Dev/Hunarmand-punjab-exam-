# CartCraft — Shopping Cart & Safe Checkout (Question 3)

MERN stack shopping cart and checkout system built with Express, Mongoose, MongoDB, and React (Vite).

## Personal Shipping Rule

Configured via `ROLL_NUMBER` (`N`) in `backend/.env`:
- Flat shipping fee: `50 + N`
- Free shipping when order subtotal is `>= 1000 + N`
- All prices, quantities, and totals are whole currency units calculated strictly on the server.

> Note: `ROLL_NUMBER` is currently set to `0` as a placeholder in `backend/.env`. Update `ROLL_NUMBER=<your roll number>` before running final demos or recording screenshots.

## Project Structure

- `backend/` — Express API, Mongoose models, seed script, and safety verification script
- `frontend/` — React + Vite client (`Products`, `Cart`, `Orders`, `Login/Register`)
- `docker-compose.yml` — Local MongoDB 7 container

## Setup & Execution

### 1. Start MongoDB

Using Docker:
```bash
docker compose up -d
```

Or set `MONGO_URI` in `backend/.env` to any running MongoDB instance.

### 2. Backend Setup

```bash
cd backend
cp .env.example .env   # edit ROLL_NUMBER=N and MONGO_URI if needed
npm install
npm run seed           # creates Admin, two Customers, and sample products
npm run dev            # starts API on http://localhost:5000
```

Seeded accounts:
- Admin: `admin@cartcraft.test` / `admin123`
- Customer 1: `customer@cartcraft.test` / `customer123`
- Customer 2: `other@cartcraft.test` / `other123`

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev            # starts React app on http://localhost:5173
```

## Automated Safety & Idempotency Tests

With MongoDB running:

```bash
cd backend
npm run test:safety
```

This verifies:
1. Role guards (Customer blocked from creating products, Admin allowed).
2. Whole-number cart quantity checks and server-side pricing (tampered client totals ignored).
3. Personal shipping rule calculation (`50 + N`, free at `>= 1000 + N`).
4. Repeated `Idempotency-Key` requests (concurrent and sequential) returning the same order without creating duplicates or deducting stock twice.
5. All-or-nothing stock handling when one cart item lacks stock.
6. Owner-only and Admin order access (`403` for other customers).
7. Repeated/concurrent order cancellation restoring stock exactly once.
