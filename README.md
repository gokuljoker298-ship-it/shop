# ShopEasy (HTML/CSS/JS + Express + MongoDB)

Product catalog with search, cart, checkout (demo: no real payment), login with Admin/User roles,
admin product and order management. Prices and stock are always checked on the server.

## Run locally
1. `npm install`
2. Create `.env` (starts with a dot) from `.env.example`: same Atlas connection string but ending in `/shop`,
   a `JWT_SECRET`, and `ADMIN_EMAIL` = the email you will register as Admin.
3. `npm run seed` (adds sample products), then `npm start` and open http://localhost:3000
4. Register using the ADMIN_EMAIL address to get the Admin menu. Register another email for a normal customer.

## Deploy (Render)
Push to GitHub (never upload `.env`). Web Service: build `npm install`, start `npm start`.
Add `MONGODB_URI`, `JWT_SECRET`, `ADMIN_EMAIL` as environment variables.
