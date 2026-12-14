import { Hono } from "hono";
import { createDb } from "./db";
import type { AppEnv } from "./types";
import auth from "./routes/auth";
import designs from "./routes/designs";
import samples from "./routes/samples";
import quotes from "./routes/quotes";
import payments from "./routes/payments";
import paymentRecords from "./routes/payment-records";
import shipments from "./routes/shipments";
import orders from "./routes/orders";
import admin from "./routes/admin";

const app = new Hono<AppEnv>();

app.use("/api/*", async (c, next) => {
  c.set("db", createDb(c.env.DB));
  await next();
});

app.get("/api/health", (c) =>
  c.json({
    ok: true,
    app: c.env.APP_NAME,
    domain: c.env.PORTAL_DOMAIN,
    notify: c.env.NOTIFY_EMAIL,
  }),
);

app.route("/api/auth", auth);
app.route("/api/designs", designs);
app.route("/api/samples", samples);
app.route("/api/quotes", quotes);
app.route("/api/payments", payments);
app.route("/api/payment-records", paymentRecords);
app.route("/api/shipments", shipments);
app.route("/api/orders", orders);
app.route("/api/admin", admin);

app.notFound((c) => {
  if (c.req.path.startsWith("/api/")) {
    return c.json({ error: "Not found" }, 404);
  }
  return c.text("Not found", 404);
});

app.onError((err, c) => {
  console.error(JSON.stringify({ err: String(err), path: c.req.path }));
  return c.json({ error: "Internal error" }, 500);
});

export default app;
