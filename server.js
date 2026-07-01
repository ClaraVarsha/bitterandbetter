// Bitter & Better backend: serves website files and saves customer, activity, and order data.
const http = require("http");
const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

// Main file paths and server port used by the backend.
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIR, "customers.json");
const PORT = Number(process.env.PORT || 3000);

// Server-side menu prices. Orders are checked against this list before saving.
const PRICE_CATALOG = {
  "Espresso": 60,
  "Double Espresso": 80,
  "Americano": 80,
  "Cappuccino": 100,
  "Latte": 110,
  "Mocha": 120,
  "Macchiato": 100,
  "Flat White": 110,
  "Iced Coffee": 90,
  "Iced Latte": 110,
  "Iced Mocha": 120,
  "Cold Brew": 120,
  "Frappuccino": 140,
  "Caramel Iced Coffee": 120,
  "Black Tea": 30,
  "Green Tea": 40,
  "Milk Tea": 45,
  "Mint Tea": 45,
  "Jasmine Tea": 50,
  "Masala Tea": 45,
  "Lemon Tea": 45,
  "Peach Tea": 60,
  "Mango Tea": 60,
  "Iced Tea": 55,
  "Orange Juice": 70,
  "Lemonade": 50,
  "Mango Juice": 80,
  "Strawberry Milkshake": 110,
  "Vanilla Milkshake": 100,
  "Chocolate Milkshake": 120,
  "Hot Chocolate": 90,
  "Matcha Latte": 110,
  "Golden Milk": 80,
  "Chocolate Cake": 100,
  "Vanilla Cake": 90,
  "Red Velvet Cake": 120,
  "Cheesecake": 130,
  "Carrot Cake": 110,
  "Black Forest Cake": 120,
  "Brownie": 70,
  "Cupcake": 50,
  "Apple Pie": 90,
  "Chocolate Fudge": 80,
  "Waffles": 100,
  "Pancakes": 100,
  "Muffin": 50,
  "Croissant": 70,
  "Chicken Sandwich": 120,
  "Veg Sandwich": 80,
  "Garlic Bread": 60,
  "Cheese Roll": 70,
  "French Fries": 60,
  "Nachos": 90
};

// Payment methods that must be paired with the Online Payment mode.
const ONLINE_PAYMENT_METHODS = new Set([
  "UPI ID",
  "Google Pay",
  "PhonePe",
  "Paytm",
  "Scan QR Code",
  "Debit or Credit Card",
  "Net Banking",
  "Mobile Wallet"
]);

// File extensions mapped to browser content types for static files.
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".pdf": "application/pdf",
  ".md": "text/markdown; charset=utf-8"
};

// Sends only safe customer details to the browser and keeps password data private.
function publicCustomer(customer) {
  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    email: customer.email || "",
    address: customer.address || "",
    landmark: customer.landmark || "",
    registeredAt: customer.registeredAt,
    lastLoginAt: customer.lastLoginAt,
    updatedAt: customer.updatedAt || "",
    activityCount: (customer.activities || []).length,
    orderCount: (customer.orders || []).length
  };
}

// Creates the data folder and customers.json file the first time the backend runs.
async function ensureDataFile() {
  await fsp.mkdir(DATA_DIR, { recursive: true });

  if (!fs.existsSync(DATA_FILE)) {
    await fsp.writeFile(DATA_FILE, JSON.stringify({ customers: [] }, null, 2));
  }
}

async function readDb() {
  await ensureDataFile();
  const raw = await fsp.readFile(DATA_FILE, "utf8");
  return JSON.parse(raw || '{"customers":[]}');
}

async function writeDb(db) {
  await fsp.writeFile(DATA_FILE, JSON.stringify(db, null, 2));
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(JSON.stringify(data));
}

// Collects and parses JSON sent by forms and checkout requests.
function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";

    req.on("data", chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Request body is too large."));
        req.destroy();
      }
    });

    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(new Error("Invalid JSON body."));
      }
    });
  });
}

function normalizePhone(phone) {
  return String(phone || "").replace(/\D/g, "").trim();
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function cleanText(value) {
  return String(value || "").trim();
}

function formatPrice(price) {
  return `&#8377;${price}`;
}

function normalizeQuantity(quantity) {
  const parsed = Number(quantity);
  return Number.isFinite(parsed) ? Math.max(1, Math.floor(parsed)) : 1;
}

function getOrderTotal(items) {
  return items.reduce((sum, item) => {
    const price = PRICE_CATALOG[item.name] || 0;
    return sum + price * normalizeQuantity(item.quantity);
  }, 0);
}

// Cleans cart items and rejects anything that is not in the official price catalog.
function normalizeOrderItems(items) {
  return items.reduce((normalizedItems, item) => {
    const sourceItem = item || {};
    const name = cleanText(sourceItem.name);
    const price = PRICE_CATALOG[name];

    if (price === undefined) {
      return normalizedItems;
    }

    normalizedItems.push({
      name,
      description: cleanText(sourceItem.description),
      price: formatPrice(price),
      image: cleanText(sourceItem.image),
      quantity: normalizeQuantity(sourceItem.quantity)
    });

    return normalizedItems;
  }, []);
}

function isMatchingPayment(paymentMethod, paymentMode) {
  if (!ONLINE_PAYMENT_METHODS.has(paymentMethod) && paymentMethod !== "Cash on Delivery") {
    return false;
  }

  return paymentMethod === "Cash on Delivery" ?
    paymentMode === "Cash on Delivery" :
    paymentMode === "Online Payment";
}

function isValidName(name) {
  return /^[A-Za-z][A-Za-z .'-]{1,49}$/.test(cleanText(name));
}

function isValidPhone(phone) {
  return /^[6-9]\d{9}$/.test(normalizePhone(phone));
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(email));
}

// Hashes passwords with a unique salt so plain passwords are never stored.
function hashPassword(password, salt) {
  return crypto.createHash("sha256").update(String(password) + salt).digest("hex");
}

function applyProfile(customer, profile) {
  const name = cleanText(profile.name);
  const phone = normalizePhone(profile.phone);
  const email = normalizeEmail(profile.email);
  const address = cleanText(profile.address);
  const landmark = cleanText(profile.landmark);

  if (name) customer.name = name;
  if (phone) customer.phone = phone;
  if (email) customer.email = email;
  if (address) customer.address = address;
  customer.landmark = landmark || customer.landmark || "";
  customer.updatedAt = new Date().toISOString();
}

// Adds a timeline entry for page views, cart actions, logins, and orders.
function addActivity(customer, type, detail) {
  customer.activities = customer.activities || [];
  customer.activities.push({
    id: "ACT" + Date.now() + crypto.randomBytes(2).toString("hex"),
    type,
    detail: detail || {},
    createdAt: new Date().toISOString()
  });
}

// Handles all /api routes used by registration, login, checkout, and tracking.
async function handleApi(req, res, url) {
  if (req.method === "OPTIONS") {
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "GET" && url.pathname === "/api/health") {
    return sendJson(res, 200, { ok: true, message: "Bitter & Better backend is running." });
  }

  if (req.method === "GET" && url.pathname === "/api/customers") {
    const db = await readDb();
    return sendJson(res, 200, { ok: true, customers: db.customers.map(publicCustomer) });
  }

  if (req.method === "GET" && url.pathname === "/api/customer") {
    const customerId = url.searchParams.get("customerId");
    const db = await readDb();
    const customer = db.customers.find(item => item.id === customerId);

    if (!customer) {
      return sendJson(res, 404, { ok: false, message: "Customer not found." });
    }

    return sendJson(res, 200, {
      ok: true,
      customer: publicCustomer(customer),
      activities: customer.activities || [],
      orders: customer.orders || []
    });
  }

  if (req.method === "GET" && url.pathname === "/api/activities") {
    const customerId = url.searchParams.get("customerId");
    const db = await readDb();
    const customer = db.customers.find(item => item.id === customerId);

    if (!customer) {
      return sendJson(res, 404, { ok: false, message: "Customer not found." });
    }

    return sendJson(res, 200, { ok: true, activities: customer.activities || [] });
  }

  // Registers a new customer after validating name, phone, email, address, and password.
  if (req.method === "POST" && url.pathname === "/api/register") {
    const body = await readBody(req);
    const name = String(body.name || "").trim();
    const phone = normalizePhone(body.phone);
    const email = normalizeEmail(body.email);
    const address = cleanText(body.address);
    const landmark = cleanText(body.landmark);
    const password = String(body.password || "");

    if (!name || !phone || !email || !address || !password) {
      return sendJson(res, 400, { ok: false, message: "Name, phone, email, delivery address, and password are required." });
    }

    if (!isValidName(name)) {
      return sendJson(res, 400, { ok: false, message: "Enter a valid name using letters, spaces, apostrophes, hyphens, or dots." });
    }

    if (!isValidPhone(phone)) {
      return sendJson(res, 400, { ok: false, message: "Enter a valid 10-digit phone number starting with 6, 7, 8, or 9." });
    }

    if (!isValidEmail(email)) {
      return sendJson(res, 400, { ok: false, message: "Enter a valid email address." });
    }

    const db = await readDb();
    if (db.customers.some(customer => customer.phone === phone)) {
      return sendJson(res, 409, { ok: false, message: "This phone number is already registered." });
    }

    if (db.customers.some(customer => normalizeEmail(customer.email) === email)) {
      return sendJson(res, 409, { ok: false, message: "This email address is already registered." });
    }

    const salt = crypto.randomBytes(16).toString("hex");
    const customer = {
      id: "CUST" + Date.now(),
      name,
      phone,
      email,
      address,
      landmark,
      passwordSalt: salt,
      passwordHash: hashPassword(password, salt),
      registeredAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
      activities: [],
      orders: []
    };

    addActivity(customer, "register", { page: body.page || "register.html" });
    db.customers.push(customer);
    await writeDb(db);

    return sendJson(res, 201, { ok: true, customer: publicCustomer(customer) });
  }

  // Logs in a customer using either phone number or email plus password.
  if (req.method === "POST" && url.pathname === "/api/login") {
    const body = await readBody(req);
    const identifier = cleanText(body.identifier || body.phone || body.email);
    const phone = normalizePhone(identifier);
    const email = normalizeEmail(identifier);
    const password = String(body.password || "");
    const db = await readDb();
    const isEmailLogin = identifier.indexOf("@") !== -1;

    if (isEmailLogin && !isValidEmail(identifier)) {
      return sendJson(res, 400, { ok: false, message: "Enter a valid email address." });
    }

    if (!isEmailLogin && !isValidPhone(identifier)) {
      return sendJson(res, 400, { ok: false, message: "Enter a valid 10-digit phone number starting with 6, 7, 8, or 9." });
    }

    const customer = db.customers.find(item => {
      return isEmailLogin ? normalizeEmail(item.email) === email : normalizePhone(item.phone) === phone;
    });

    if (!customer || customer.passwordHash !== hashPassword(password, customer.passwordSalt)) {
      return sendJson(res, 401, { ok: false, message: "Invalid phone/email or password." });
    }

    customer.activities = customer.activities || [];
    customer.orders = customer.orders || [];
    customer.lastLoginAt = new Date().toISOString();
    addActivity(customer, "login", { page: body.page || "login.html" });
    await writeDb(db);

    return sendJson(res, 200, { ok: true, customer: publicCustomer(customer) });
  }

  if (req.method === "POST" && url.pathname === "/api/activity") {
    const body = await readBody(req);
    const db = await readDb();
    const customer = db.customers.find(item => item.id === body.customerId);

    if (!customer) {
      return sendJson(res, 200, { ok: false, message: "Activity skipped because no customer is logged in." });
    }

    addActivity(customer, String(body.type || "activity"), body.detail || {});
    await writeDb(db);

    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "POST" && url.pathname === "/api/profile") {
    const body = await readBody(req);
    const db = await readDb();
    const customer = db.customers.find(item => item.id === body.customerId);

    if (!customer) {
      return sendJson(res, 401, { ok: false, message: "Please register or login before saving delivery details." });
    }

    const profile = body.profile || {};
    const name = cleanText(profile.name);
    const phone = normalizePhone(profile.phone);
    const email = normalizeEmail(profile.email);
    const address = cleanText(profile.address);

    if (!name || !phone || !email || !address) {
      return sendJson(res, 400, { ok: false, message: "Name, phone, email, and delivery address are required." });
    }

    if (!isValidName(name)) {
      return sendJson(res, 400, { ok: false, message: "Enter a valid name using letters, spaces, apostrophes, hyphens, or dots." });
    }

    if (!isValidPhone(phone)) {
      return sendJson(res, 400, { ok: false, message: "Enter a valid 10-digit phone number starting with 6, 7, 8, or 9." });
    }

    if (!isValidEmail(email)) {
      return sendJson(res, 400, { ok: false, message: "Enter a valid email address." });
    }

    applyProfile(customer, profile);
    addActivity(customer, "profile_update", {
      page: body.page || "profile",
      hasAddress: Boolean(customer.address)
    });
    await writeDb(db);

    return sendJson(res, 200, { ok: true, customer: publicCustomer(customer) });
  }

  // Saves a checkout order only after account, cart, address, and payment details are valid.
  if (req.method === "POST" && url.pathname === "/api/order") {
    const body = await readBody(req);
    const db = await readDb();
    const customer = db.customers.find(item => item.id === body.customerId);

    if (!customer) {
      return sendJson(res, 401, { ok: false, message: "Please register or login before placing an order." });
    }

    const orderInput = body.order || {};
    const profile = body.profile || {};
    const submittedItems = Array.isArray(orderInput.items) ? orderInput.items : [];
    const items = normalizeOrderItems(submittedItems);
    const customerName = cleanText(orderInput.customerName || profile.name || customer.name);
    const customerPhone = normalizePhone(orderInput.customerPhone || profile.phone || customer.phone);
    const customerEmail = normalizeEmail(orderInput.customerEmail || profile.email || customer.email);
    const customerAddress = cleanText(orderInput.customerAddress || profile.address || customer.address);
    const customerLandmark = cleanText(orderInput.customerLandmark || profile.landmark || customer.landmark);
    const deliveryInstructions = cleanText(orderInput.deliveryInstructions || "");
    const paymentMethod = cleanText(orderInput.paymentMethod);
    const paymentMode = cleanText(orderInput.paymentMode);

    if (submittedItems.length === 0) {
      return sendJson(res, 400, { ok: false, message: "Please add at least one item to the cart before ordering." });
    }

    if (items.length === 0) {
      return sendJson(res, 400, { ok: false, message: "Please order items from the current menu." });
    }

    if (!customerName || !customerPhone || !customerEmail || !customerAddress || !paymentMethod || !paymentMode) {
      return sendJson(res, 400, { ok: false, message: "Name, phone, email, delivery address, and payment details are required." });
    }

    if (!isMatchingPayment(paymentMethod, paymentMode)) {
      return sendJson(res, 400, { ok: false, message: "Choose Cash on Delivery for both payment fields, or choose Online Payment for online methods." });
    }

    if (!isValidName(customerName)) {
      return sendJson(res, 400, { ok: false, message: "Enter a valid customer name." });
    }

    if (!isValidPhone(customerPhone)) {
      return sendJson(res, 400, { ok: false, message: "Enter a valid 10-digit phone number starting with 6, 7, 8, or 9." });
    }

    if (!isValidEmail(customerEmail)) {
      return sendJson(res, 400, { ok: false, message: "Enter a valid email address." });
    }

    applyProfile(customer, {
      name: customerName,
      phone: customerPhone,
      email: customerEmail,
      address: customerAddress,
      landmark: customerLandmark
    });

    const order = Object.assign({}, orderInput, {
      orderId: cleanText(orderInput.orderId) || "BB" + Date.now().toString().slice(-6),
      customerName,
      customerPhone,
      customerEmail,
      customerAddress,
      customerLandmark,
      deliveryInstructions,
      paymentMethod,
      paymentMode,
      items,
      total: getOrderTotal(items),
      storedAt: new Date().toISOString()
    });

    customer.orders = customer.orders || [];
    customer.orders.push(order);
    addActivity(customer, "order_placed", {
      orderId: order.orderId,
      total: order.total,
      itemCount: Array.isArray(order.items) ? order.items.length : 0
    });
    await writeDb(db);

    return sendJson(res, 200, { ok: true, order, customer: publicCustomer(customer) });
  }

  return sendJson(res, 404, { ok: false, message: "API endpoint not found." });
}

// Serves HTML, CSS, JS, images, and videos while blocking private data files.
async function serveStatic(req, res, url) {
  let requestedPath = decodeURIComponent(url.pathname);

  if (requestedPath === "/") {
    requestedPath = "/in.html";
  }

  if (requestedPath.startsWith("/data/")) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  const filePath = path.normalize(path.join(ROOT, requestedPath));

  if (!filePath.startsWith(ROOT) || filePath.startsWith(DATA_DIR)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  try {
    const stat = await fsp.stat(filePath);
    if (!stat.isFile()) {
      res.writeHead(404);
      return res.end("Not found");
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": mimeTypes[ext] || "application/octet-stream"
    });
    fs.createReadStream(filePath).pipe(res);
  } catch (error) {
    res.writeHead(404);
    res.end("Not found");
  }
}

// Sends API requests to handleApi and everything else to the static file server.
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  try {
    if (url.pathname.startsWith("/api/")) {
      return await handleApi(req, res, url);
    }

    return await serveStatic(req, res, url);
  } catch (error) {
    return sendJson(res, 500, { ok: false, message: error.message });
  }
});

server.on("error", error => {
  if (error.code === "EADDRINUSE") {
    console.log(`Port ${PORT} is already in use. Your Bitter & Better backend may already be running.`);
    console.log(`Open http://localhost:${PORT}/in.html in your browser, or stop the existing server before starting a new one.`);
    process.exit(1);
  }

  throw error;
});

server.listen(PORT, () => {
  console.log(`Bitter & Better backend running at http://localhost:${PORT}`);
});
