// Runs after the page is loaded so all buttons, forms, and menu cards exist before JavaScript uses them.
document.addEventListener("DOMContentLoaded", function () {
  var menuItems = document.querySelectorAll(".menu-page .menu-item");
  var cartBadge = document.querySelector(".count-badge");
  var apiBase = window.location.protocol === "file:" ? "http://localhost:3000" : "";
  // Frontend price list used to show prices and calculate cart totals in the browser.
  var priceCatalog = {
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

  function formatPrice(price) {
    return "&#8377;" + price;
  }

  // Reads saved cart or wishlist items from localStorage and removes invalid entries.
  function getItems(key) {
    var items = [];

    try {
      items = JSON.parse(localStorage.getItem(key) || "[]");
    } catch (error) {
      localStorage.removeItem(key);
      return [];
    }

    if (!Array.isArray(items)) {
      return [];
    }

    return items.filter(function (item) {
      return item && item.name && priceCatalog[item.name] !== undefined;
    }).map(function (item) {
      var savedItem = Object.assign({}, item);
      if (priceCatalog[savedItem.name] !== undefined) {
        savedItem.price = formatPrice(priceCatalog[savedItem.name]);
      }
      savedItem.quantity = getQuantity(savedItem);
      return savedItem;
    });
  }

  function setItems(key, items) {
    localStorage.setItem(key, JSON.stringify(items));
  }

  function getQuantity(item) {
    var quantity = Number(item && item.quantity);
    return Number.isFinite(quantity) ? Math.max(1, Math.floor(quantity)) : 1;
  }

  function findItem(key, itemName) {
    return getItems(key).find(function (item) {
      return item.name === itemName;
    });
  }

  // Saves one item into the cart or wishlist, updating quantity when it already exists.
  function saveItem(key, item) {
    var items = getItems(key);
    var existingItem = items.find(function (savedItem) {
      return savedItem.name === item.name;
    });

    if (existingItem) {
      existingItem.quantity = item.quantity;
    } else {
      items.push(item);
    }

    setItems(key, items);
  }

  function removeItem(key, itemName) {
    var items = getItems(key).filter(function (item) {
      return item.name !== itemName;
    });
    setItems(key, items);
  }

  function updateSavedQuantity(key, itemName, quantity) {
    var items = getItems(key);
    items.forEach(function (item) {
      if (item.name === itemName) {
        item.quantity = quantity;
      }
    });
    setItems(key, items);
  }

  // Builds a cart/wishlist object from the visible menu card clicked by the customer.
  function itemFromCard(card, quantity) {
    var image = card.querySelector("img");
    var name = card.querySelector("h3").textContent;

    return {
      name: name,
      description: card.querySelector("p").textContent,
      price: formatPrice(priceCatalog[name]),
      image: image ? image.getAttribute("src") : "",
      quantity: quantity
    };
  }

  function updateCartCount() {
    if (cartBadge) {
      var count = getItems("cartItems").reduce(function (sum, item) {
        return sum + getQuantity(item);
      }, 0);
      cartBadge.textContent = count;
    }
  }

  function makeQuantityInput(value) {
    var input = document.createElement("input");
    input.type = "number";
    input.min = "1";
    input.value = value || 1;
    input.className = "quantity-input";
    input.setAttribute("aria-label", "Item quantity");
    return input;
  }

  function getPriceNumber(priceText) {
    if (typeof priceText === "number") {
      return priceText;
    }

    var withoutEntities = String(priceText || "").replace(/&[#a-zA-Z0-9]+;/g, "");
    var match = withoutEntities.match(/\d+(?:\.\d+)?/);
    return match ? Number(match[0]) : 0;
  }

  // Wrapper for backend requests so all API calls share JSON headers and error handling.
  function apiRequest(path, options) {
    return fetch(apiBase + path, Object.assign({
      headers: {
        "Content-Type": "application/json"
      }
    }, options || {})).then(function (response) {
      return response.json().then(function (data) {
        if (!response.ok) {
          throw new Error(data.message || "Request failed.");
        }

        return data;
      });
    }).catch(function (error) {
      if (error && (error.name === "TypeError" || error.message === "Failed to fetch")) {
        throw new Error("Cannot reach the backend. Start it with npm start, then open http://localhost:3000/in.html instead of the C:/ file path.");
      }

      throw error;
    });
  }

  function currentCustomerId() {
    return localStorage.getItem("bbCustomerId") || "";
  }

  function getSavedAccount() {
    return JSON.parse(localStorage.getItem("bbAccount") || "{}");
  }

  // Stores the logged-in customer in localStorage so other pages know who is ordering.
  function saveCustomerSession(customer) {
    localStorage.setItem("bbAccount", JSON.stringify(customer));
    localStorage.setItem("bbCustomerId", customer.id);
    localStorage.setItem("bbLoggedIn", "true");
  }

  function isLoggedInCustomer() {
    return localStorage.getItem("bbLoggedIn") === "true" && Boolean(currentCustomerId());
  }

  function setFieldValue(id, value, overwrite) {
    var field = document.getElementById(id);
    if (!field || value === undefined || value === null) {
      return;
    }

    if (overwrite || !field.value) {
      field.value = value;
    }
  }

  function getFieldValue(id) {
    var field = document.getElementById(id);
    return field ? field.value.trim() : "";
  }

  function isValidName(value) {
    return /^[A-Za-z][A-Za-z .'-]{1,49}$/.test(value.trim());
  }

  function isValidPhone(value) {
    return /^[6-9][0-9]{9}$/.test(value.replace(/\D/g, ""));
  }

  function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim().toLowerCase());
  }

  function setValidationMessage(id, message) {
    var field = document.getElementById(id);
    if (field) {
      field.setCustomValidity(message || "");
    }
  }

  // Checks account and delivery fields before registration or checkout is submitted.
  function validateRegisterFields(ids) {
    setValidationMessage(ids.name, "");
    setValidationMessage(ids.phone, "");
    setValidationMessage(ids.email, "");

    var name = getFieldValue(ids.name);
    var phone = getFieldValue(ids.phone);
    var email = getFieldValue(ids.email);

    if (!isValidName(name)) {
      setValidationMessage(ids.name, "Enter a valid name using at least 2 letters.");
      return false;
    }

    if (!isValidPhone(phone)) {
      setValidationMessage(ids.phone, "Enter a valid 10-digit phone number starting with 6, 7, 8, or 9.");
      return false;
    }

    if (!isValidEmail(email)) {
      setValidationMessage(ids.email, "Enter a valid email address.");
      return false;
    }

    return true;
  }

  function validateLoginIdentifier(id) {
    setValidationMessage(id, "");

    var value = getFieldValue(id);
    var valid = value.indexOf("@") !== -1 ? isValidEmail(value) : isValidPhone(value);

    if (!valid) {
      setValidationMessage(id, "Enter a valid 10-digit phone number or email address.");
    }

    return valid;
  }

  function clearValidationWhileTyping(ids) {
    ids.forEach(function (id) {
      var field = document.getElementById(id);
      if (field) {
        field.addEventListener("input", function () {
          field.setCustomValidity("");
        });
      }
    });
  }

  // Sends customer activity to the backend, but skips quietly when no one is logged in.
  function recordActivity(type, detail) {
    var customerId = currentCustomerId();

    if (!customerId) {
      return;
    }

    apiRequest("/api/activity", {
      method: "POST",
      body: JSON.stringify({
        customerId: customerId,
        type: type,
        detail: Object.assign({
          page: window.location.pathname.split("/").pop() || "in.html"
        }, detail || {})
      })
    }).catch(function () {});
  }

  recordActivity("page_view", {
    title: document.title
  });

  // Adds wishlist, cart, and quantity controls to every menu item card.
  menuItems.forEach(function (card) {
    var itemName = card.querySelector("h3").textContent;
    var priceLabel = card.querySelector("span");
    if (priceLabel && priceCatalog[itemName] !== undefined) {
      priceLabel.innerHTML = formatPrice(priceCatalog[itemName]);
    }

    var wishlistItem = findItem("wishlistItems", itemName);
    var cartItem = findItem("cartItems", itemName);
    var startingQuantity = getQuantity(cartItem || wishlistItem || { quantity: 1 });
    var actions = document.createElement("div");
    actions.className = "item-actions";

    var wishButton = document.createElement("button");
    wishButton.type = "button";
    wishButton.textContent = "\u2661";
    wishButton.setAttribute("aria-label", "Add to wishlist");

    var cartButton = document.createElement("button");
    cartButton.type = "button";
    cartButton.textContent = "\u{1F6D2}";
    cartButton.setAttribute("aria-label", "Add to cart");

    var quantityInput = makeQuantityInput(startingQuantity);

    function setWishSelected(isSelected) {
      wishButton.classList.toggle("wish-selected", isSelected);
      wishButton.textContent = isSelected ? "\u2665" : "\u2661";
      wishButton.setAttribute("aria-label", isSelected ? "Remove from wishlist" : "Add to wishlist");
    }

    function setCartSelected(isSelected) {
      cartButton.classList.toggle("cart-selected", isSelected);
      cartButton.setAttribute("aria-label", isSelected ? "Remove from cart" : "Add to cart");
    }

    setWishSelected(Boolean(wishlistItem));
    setCartSelected(Boolean(cartItem));

    quantityInput.addEventListener("change", function () {
      var quantity = Math.max(1, Number(quantityInput.value || 1));
      quantityInput.value = quantity;
      updateSavedQuantity("wishlistItems", itemName, quantity);
      updateSavedQuantity("cartItems", itemName, quantity);
      recordActivity("quantity_update", {
        item: itemName,
        quantity: quantity
      });
      updateCartCount();
    });

    wishButton.addEventListener("click", function () {
      if (findItem("wishlistItems", itemName)) {
        removeItem("wishlistItems", itemName);
        setWishSelected(false);
        recordActivity("wishlist_remove", {
          item: itemName
        });
        return;
      }

      var quantity = Math.max(1, Number(quantityInput.value || 1));
      saveItem("wishlistItems", itemFromCard(card, quantity));
      setWishSelected(true);
      recordActivity("wishlist_add", {
        item: itemName,
        quantity: quantity
      });
    });

    cartButton.addEventListener("click", function () {
      if (findItem("cartItems", itemName)) {
        removeItem("cartItems", itemName);
        setCartSelected(false);
        recordActivity("cart_remove", {
          item: itemName
        });
        updateCartCount();
        return;
      }

      var quantity = Math.max(1, Number(quantityInput.value || 1));
      saveItem("cartItems", itemFromCard(card, quantity));
      setCartSelected(true);
      recordActivity("cart_add", {
        item: itemName,
        quantity: quantity
      });
      updateCartCount();
    });

    actions.appendChild(wishButton);
    actions.appendChild(cartButton);
    actions.appendChild(quantityInput);
    card.appendChild(actions);
  });

  function makeRemoveButton(label, onClick) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "remove-button";
    button.textContent = label;
    button.addEventListener("click", onClick);
    return button;
  }

  // Rebuilds the wishlist page from saved localStorage items.
  function renderWishlist() {
    var wishlistContainer = document.getElementById("wishlist-items");
    if (!wishlistContainer) {
      return;
    }

    var wishlistItems = getItems("wishlistItems");
    wishlistContainer.innerHTML = "";

    if (wishlistItems.length === 0) {
      wishlistContainer.innerHTML = '<p class="empty-message">No wishlist items added yet.</p>';
      return;
    }

    var wishlistTotal = 0;

    wishlistItems.forEach(function (item) {
      var quantity = getQuantity(item);
      var price = getPriceNumber(item.price);
      wishlistTotal += price * quantity;

      var card = document.createElement("div");
      card.className = "menu-item";
      card.innerHTML = (item.image ? '<img src="' + escapeHtml(item.image) + '" alt="' + escapeHtml(item.name) + '">' : "") +
        "<h3>" + escapeHtml(item.name) + "</h3><p>" + escapeHtml(item.description) + "</p><span>" + item.price + "</span>";

      var actions = document.createElement("div");
      actions.className = "item-actions";

      var quantityInput = makeQuantityInput(getQuantity(item));
      quantityInput.addEventListener("change", function () {
        var newQuantity = Math.max(1, Number(quantityInput.value || 1));
        quantityInput.value = newQuantity;
        updateSavedQuantity("wishlistItems", item.name, newQuantity);
        recordActivity("wishlist_quantity_update", {
          item: item.name,
          quantity: newQuantity
        });
        // Start all page-specific features. Functions safely do nothing on pages that do not need them.
      });

      actions.appendChild(quantityInput);
      actions.appendChild(makeRemoveButton("Remove", function () {
        removeItem("wishlistItems", item.name);
        recordActivity("wishlist_remove", {
          item: item.name
        });
        // Start all page-specific features. Functions safely do nothing on pages that do not need them.
      }));

      card.appendChild(actions);
      wishlistContainer.appendChild(card);
    });

    var totalCard = document.createElement("div");
    totalCard.className = "cart-row cart-total saved-total";
    totalCard.innerHTML = "<span>Wishlist Total</span><strong>&#8377;" + wishlistTotal + "</strong>";
    wishlistContainer.appendChild(totalCard);
  }

  // Rebuilds the cart page and recalculates the total whenever items change.
  function renderCart() {
    var cartContainer = document.getElementById("cart-items");
    if (!cartContainer) {
      return;
    }

    var cartItems = getItems("cartItems");
    var total = 0;
    cartContainer.innerHTML = "";

    if (cartItems.length === 0) {
      cartContainer.innerHTML = '<p class="empty-message">No cart items added yet.</p>';
      return;
    }

    cartItems.forEach(function (item) {
      var quantity = getQuantity(item);
      var price = getPriceNumber(item.price);
      total += price * quantity;

      var row = document.createElement("div");
      row.className = "cart-row";
      row.innerHTML = "<span>" + escapeHtml(item.name) + " x " + quantity + "</span><strong>&#8377;" + (price * quantity) + "</strong>";

      var quantityInput = makeQuantityInput(quantity);
      quantityInput.addEventListener("change", function () {
        var newQuantity = Math.max(1, Number(quantityInput.value || 1));
        quantityInput.value = newQuantity;
        updateSavedQuantity("cartItems", item.name, newQuantity);
        recordActivity("cart_quantity_update", {
          item: item.name,
          quantity: newQuantity
        });
        updateCartCount();
        renderCart();
      });

      row.appendChild(quantityInput);
      row.appendChild(makeRemoveButton("Remove", function () {
        removeItem("cartItems", item.name);
        recordActivity("cart_remove", {
          item: item.name
        });
        updateCartCount();
        renderCart();
      }));
      cartContainer.appendChild(row);
    });

    var totalRow = document.createElement("div");
    totalRow.className = "cart-row cart-total";
    totalRow.innerHTML = "<span>Total</span><strong>&#8377;" + total + "</strong>";
    cartContainer.appendChild(totalRow);
  }

  // Shows the current cart total on the purchase page before checkout.
  function renderOrderSummary() {
    var summaryContainer = document.getElementById("order-summary");
    if (!summaryContainer) {
      return;
    }

    var cartItems = getItems("cartItems");
    var total = cartItems.reduce(function (sum, item) {
      return sum + getPriceNumber(item.price) * getQuantity(item);
    }, 0);

    if (cartItems.length === 0) {
      summaryContainer.innerHTML = '<p class="empty-message">Your cart is empty.</p>';
      return;
    }

    summaryContainer.innerHTML = cartItems.map(function (item) {
      return '<div class="cart-row"><span>' + escapeHtml(item.name) + ' x ' + getQuantity(item) +
        '</span><strong>&#8377;' + (getPriceNumber(item.price) * getQuantity(item)) + '</strong></div>';
    }).join("") + '<div class="cart-row cart-total"><span>Total</span><strong>&#8377;' + total + '</strong></div>';
  }

  function deliveryProfileFromForm() {
    return {
      name: getFieldValue("customer-name"),
      phone: getFieldValue("customer-phone"),
      email: getFieldValue("customer-email"),
      address: getFieldValue("customer-address"),
      landmark: getFieldValue("customer-landmark")
    };
  }

  function fillDeliveryForm(customer, overwrite) {
    if (!customer) {
      return;
    }

    setFieldValue("customer-name", customer.name, overwrite);
    setFieldValue("customer-phone", customer.phone, overwrite);
    setFieldValue("customer-email", customer.email, overwrite);
    setFieldValue("customer-address", customer.address, overwrite);
    setFieldValue("customer-landmark", customer.landmark, overwrite);
  }

  function setCheckoutNotice(message, blocked) {
    var notice = document.getElementById("purchase-account-gate");
    var submitButton = document.querySelector(".purchase-layout button[type='submit']");

    if (notice) {
      notice.innerHTML = message;
      notice.classList.toggle("is-warning", Boolean(blocked));
    }

    if (submitButton) {
      submitButton.disabled = Boolean(blocked);
    }
  }

  // Blocks checkout until the customer is logged in, then fills saved delivery details.
  function preparePurchasePage() {
    var purchaseForm = document.querySelector(".purchase-layout");
    if (!purchaseForm) {
      return;
    }

    if (!isLoggedInCustomer()) {
      setCheckoutNotice(
        '<strong>Register or login to place an order.</strong><p>Your name, phone number, email, and delivery address are required before checkout.</p>' +
        '<div class="notice-actions"><a class="primary-button" href="register.html">Register</a><a class="secondary-button" href="login.html">Login</a></div>',
        true
      );
      return;
    }

    fillDeliveryForm(getSavedAccount(), false);
    setCheckoutNotice('<strong>Delivery profile loaded.</strong><p>Review your contact and address details before placing the order.</p>', false);

    apiRequest("/api/customer?customerId=" + encodeURIComponent(currentCustomerId()))
      .then(function (data) {
        saveCustomerSession(data.customer);
        fillDeliveryForm(data.customer, false);
      }).catch(function () {
        setCheckoutNotice('<strong>Delivery profile loaded from this browser.</strong><p>Keep the Node backend running so the order can be saved.</p>', false);
      });
  }

  // Handles the Place Order form, saves the order, clears the cart, and opens payment.
  function savePurchaseOrder() {
    var purchaseForm = document.querySelector(".purchase-layout");
    if (!purchaseForm) {
      return;
    }

    purchaseForm.addEventListener("submit", function (event) {
      event.preventDefault();

      if (!isLoggedInCustomer()) {
        alert("Please register or login before placing an order.");
        window.location.href = "register.html";
        return;
      }

      var cartItems = getItems("cartItems");
      if (cartItems.length === 0) {
        alert("Please add at least one item to your cart before ordering.");
        return;
      }

      if (!purchaseForm.reportValidity()) {
        return;
      }

      var paymentMethod = (document.querySelector('input[name="payment-method"]:checked') || {}).value || "";
      var paymentMode = (document.querySelector('input[name="payment-mode"]:checked') || {}).value || "";
      var profile = deliveryProfileFromForm();
      var deliveryIds = {
        name: "customer-name",
        phone: "customer-phone",
        email: "customer-email"
      };

      if (!validateRegisterFields(deliveryIds) || !purchaseForm.reportValidity()) {
        return;
      }

      if (!isMatchingPayment(paymentMethod, paymentMode)) {
        alert("Please choose Cash on Delivery for both payment fields, or choose Online Payment for online methods.");
        return;
      }

      var order = {
        orderId: "BB" + Date.now().toString().slice(-6),
        customerName: profile.name,
        customerPhone: profile.phone,
        customerEmail: profile.email,
        customerAddress: profile.address,
        customerLandmark: profile.landmark,
        deliveryInstructions: getFieldValue("delivery-instructions"),
        paymentMethod: paymentMethod,
        paymentMode: paymentMode,
        items: cartItems,
        total: cartItems.reduce(function (sum, item) {
          return sum + getPriceNumber(item.price) * getQuantity(item);
        }, 0),
        createdAt: new Date().toISOString()
      };

      apiRequest("/api/order", {
        method: "POST",
        body: JSON.stringify({
          customerId: currentCustomerId(),
          profile: profile,
          order: order
        })
      }).then(function (data) {
        if (data.order) {
          localStorage.setItem("lastOrder", JSON.stringify(data.order));
        } else {
          localStorage.setItem("lastOrder", JSON.stringify(order));
        }

        if (data.customer) {
          saveCustomerSession(data.customer);
        }

        localStorage.removeItem("cartItems");
        window.location.href = getPaymentPage(paymentMethod) || purchaseForm.getAttribute("action") || "order-accepted.html";
      }).catch(function (error) {
        if (error && error.message && error.message.indexOf("Cannot reach the backend") === 0) {
          localStorage.setItem("lastOrder", JSON.stringify(order));
          localStorage.removeItem("cartItems");
          window.location.href = getPaymentPage(paymentMethod) || purchaseForm.getAttribute("action") || "order-accepted.html";
          return;
        }

        alert(error.message || "Order could not be saved. Please keep the Node backend running and try again.");
      });
    });
  }

  function getPaymentPage(paymentMethod) {
    var paymentPages = {
      "UPI ID": "upi-payment.html",
      "Google Pay": "google-pay.html",
      "PhonePe": "phonepe.html",
      "Paytm": "paytm.html",
      "Scan QR Code": "qr-payment.html",
      "Debit or Credit Card": "card-payment.html",
      "Net Banking": "net-banking.html",
      "Mobile Wallet": "mobile-wallet.html",
      "Cash on Delivery": "cash-on-delivery.html"
    };

    return paymentPages[paymentMethod] || "";
  }

  function isMatchingPayment(paymentMethod, paymentMode) {
    if (!paymentMethod || !paymentMode) {
      return false;
    }

    return paymentMethod === "Cash on Delivery" ?
      paymentMode === "Cash on Delivery" :
      paymentMode === "Online Payment";
  }

  // Keeps payment method and payment mode matched so checkout validation passes.
  function connectPaymentOptions() {
    var purchaseForm = document.querySelector(".purchase-layout");
    if (!purchaseForm) {
      return;
    }

    var methods = purchaseForm.querySelectorAll('input[name="payment-method"]');
    var onlineMode = purchaseForm.querySelector('input[name="payment-mode"][value="Online Payment"]');
    var codMode = purchaseForm.querySelector('input[name="payment-mode"][value="Cash on Delivery"]');

    methods.forEach(function (method) {
      method.addEventListener("change", function () {
        if (method.value === "Cash on Delivery" && codMode) {
          codMode.checked = true;
        } else if (onlineMode) {
          onlineMode.checked = true;
        }
      });
    });
  }

  // Escapes text before inserting it into HTML to avoid broken layout or unsafe markup.
  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  // Chooses the tracker stage based on how much time has passed since the order was placed.
  function getTrackerStep(order) {
    var createdAt = new Date(order.createdAt || new Date().toISOString()).getTime();
    var elapsedSeconds = Math.max(0, (Date.now() - createdAt) / 1000);

    if (elapsedSeconds >= 120) {
      return 4;
    }

    if (elapsedSeconds >= 80) {
      return 3;
    }

    if (elapsedSeconds >= 45) {
      return 2;
    }

    if (elapsedSeconds >= 20) {
      return 1;
    }

    return 0;
  }

  function completeOrderProfile(order, customer) {
    if (!order || !customer) {
      return order;
    }

    return Object.assign({}, order, {
      customerName: order.customerName || customer.name || "",
      customerPhone: order.customerPhone || customer.phone || "",
      customerEmail: order.customerEmail || customer.email || "",
      customerAddress: order.customerAddress || customer.address || "",
      customerLandmark: order.customerLandmark || customer.landmark || ""
    });
  }

  function renderTrackerOrder(trackerContainer, order, customer) {
    var steps = [
      { title: "Order Accepted", detail: "Your order has been received." },
      { title: "Preparing", detail: "The cafe team is preparing your items." },
      { title: "Packed", detail: "Your order is packed and ready." },
      { title: "Out for Delivery", detail: "Your order is on the way." },
      { title: "Delivered", detail: "Your order has reached you." }
    ];
    var activeStep = getTrackerStep(order);
    var placedOn = order.createdAt ? new Date(order.createdAt).toLocaleString() : "Recently";
    var total = order.total || order.items.reduce(function (sum, item) {
      return sum + getPriceNumber(item.price) * getQuantity(item);
    }, 0);

    var timeline = steps.map(function (step, index) {
      var state = index < activeStep ? "completed" : index === activeStep ? "active" : "pending";
      return '<div class="tracker-step ' + state + '">' +
        '<div class="tracker-dot">' + (index + 1) + '</div>' +
        '<div><h3>' + step.title + '</h3><p>' + step.detail + '</p></div>' +
        '</div>';
    }).join("");

    var items = order.items.map(function (item) {
      var quantity = getQuantity(item);
      var itemTotal = getPriceNumber(item.price) * quantity;
      return '<div class="tracker-item">' +
        '<span>' + escapeHtml(item.name) + ' x ' + quantity + '</span>' +
        '<strong>&#8377;' + itemTotal + '</strong>' +
        '</div>';
    }).join("");

    trackerContainer.innerHTML =
      '<div class="tracker-summary">' +
        '<div><span class="eyebrow">Order ID</span><strong>' + escapeHtml(order.orderId || "BBORDER") + '</strong></div>' +
        '<div><span class="eyebrow">Status</span><strong>' + steps[activeStep].title + '</strong></div>' +
        '<div><span class="eyebrow">Placed On</span><strong>' + placedOn + '</strong></div>' +
        '<div><span class="eyebrow">Total</span><strong>&#8377;' + total + '</strong></div>' +
      '</div>' +
      '<div class="tracker-layout">' +
        '<div class="tracker-timeline">' + timeline + '</div>' +
        '<div class="tracker-details">' +
          '<h2>Delivery Details</h2>' +
          '<p><strong>Name:</strong> ' + escapeHtml(order.customerName || "Not added") + '</p>' +
          '<p><strong>Phone:</strong> ' + escapeHtml(order.customerPhone || "Not added") + '</p>' +
          '<p><strong>Email:</strong> ' + escapeHtml(order.customerEmail || (customer && customer.email) || "Not added") + '</p>' +
          '<p><strong>Address:</strong> ' + escapeHtml(order.customerAddress || "Not added") + '</p>' +
          '<p><strong>Landmark:</strong> ' + escapeHtml(order.customerLandmark || "Not added") + '</p>' +
          '<p><strong>Instructions:</strong> ' + escapeHtml(order.deliveryInstructions || "No special instructions") + '</p>' +
          '<p><strong>Payment:</strong> ' + escapeHtml(order.paymentMethod || "Not selected") + '</p>' +
          '<p><strong>Mode:</strong> ' + escapeHtml(order.paymentMode || "Not selected") + '</p>' +
          '<h2>Items</h2>' +
          items +
        '</div>' +
      '</div>';
  }

  // Loads the latest saved order and displays its delivery timeline.
  function renderOrderTracker() {
    var trackerContainer = document.getElementById("order-tracker");
    if (!trackerContainer) {
      return;
    }

    if (!isLoggedInCustomer()) {
      trackerContainer.innerHTML =
        '<div class="checkout-notice is-warning"><strong>Register or login to track orders.</strong>' +
        '<p>Your order tracker is connected to your customer account and delivery address.</p>' +
        '<div class="notice-actions"><a class="primary-button" href="register.html">Register</a><a class="secondary-button" href="login.html">Login</a></div></div>';
      return;
    }

    trackerContainer.innerHTML = '<p class="empty-message">Loading your latest order...</p>';

    apiRequest("/api/customer?customerId=" + encodeURIComponent(currentCustomerId()))
      .then(function (data) {
        var orders = data.orders || [];
        var latestOrder = orders.length ? orders[orders.length - 1] : null;

        saveCustomerSession(data.customer);

        if (!latestOrder) {
          trackerContainer.innerHTML = '<p class="empty-message">No saved orders found for this account yet.</p>' +
            '<a class="primary-button" href="in.html#categories">Browse Menu</a>';
          return;
        }

        latestOrder = completeOrderProfile(latestOrder, data.customer);
        localStorage.setItem("lastOrder", JSON.stringify(latestOrder));
        renderTrackerOrder(trackerContainer, latestOrder, data.customer);
      }).catch(function () {
        var localOrder = JSON.parse(localStorage.getItem("lastOrder") || "null");
        var account = getSavedAccount();

        if (!localOrder || !localOrder.items || localOrder.items.length === 0) {
          trackerContainer.innerHTML = '<p class="empty-message">Keep the Node backend running to load your saved order tracker.</p>';
          return;
        }

        renderTrackerOrder(trackerContainer, completeOrderProfile(localOrder, account), account);
      });
  }

  // Connects register, sign-in, and login forms to the backend account APIs.
  function connectAccountForms() {
    var registerForm = document.querySelector("#register-phone") ? document.querySelector(".account-box") : null;
    var signInForm = document.querySelector("#signin-phone") ? document.querySelector(".account-box") : null;
    var loginForm = document.querySelector("#login-phone") ? document.querySelector(".account-box") : null;

    function connectRegisterForm(form, ids) {
      clearValidationWhileTyping([ids.name, ids.phone, ids.email]);

      form.addEventListener("submit", function (event) {
        event.preventDefault();

        if (!validateRegisterFields(ids) || !form.reportValidity()) {
          return;
        }

        apiRequest("/api/register", {
          method: "POST",
          body: JSON.stringify({
            name: document.getElementById(ids.name).value,
            phone: document.getElementById(ids.phone).value,
            email: getFieldValue(ids.email),
            address: getFieldValue(ids.address),
            landmark: getFieldValue(ids.landmark),
            password: document.getElementById(ids.password).value,
            page: window.location.pathname.split("/").pop()
          })
        }).then(function (data) {
          saveCustomerSession(data.customer);
          window.location.href = "user.html";
        }).catch(function (error) {
          alert(error.message || "Registration failed. Please start the Node backend and try again.");
        });
      });
    }

    if (registerForm) {
      connectRegisterForm(registerForm, {
        name: "register-name",
        phone: "register-phone",
        email: "register-email",
        address: "register-address",
        landmark: "register-landmark",
        password: "register-code"
      });
    }

    if (signInForm) {
      connectRegisterForm(signInForm, {
        name: "signin-name",
        phone: "signin-phone",
        email: "signin-email",
        address: "signin-address",
        landmark: "signin-landmark",
        password: "signin-code"
      });
    }

    if (loginForm) {
      clearValidationWhileTyping(["login-phone"]);

      loginForm.addEventListener("submit", function (event) {
        event.preventDefault();

        var phone = document.getElementById("login-phone").value;
        var password = document.getElementById("login-code").value;

        if (!validateLoginIdentifier("login-phone") || !loginForm.reportValidity()) {
          return;
        }

        apiRequest("/api/login", {
          method: "POST",
          body: JSON.stringify({
            identifier: phone,
            password: password,
            page: window.location.pathname.split("/").pop()
          })
        }).then(function (data) {
          saveCustomerSession(data.customer);
          window.location.href = "user.html";
        }).catch(function (error) {
          alert(error.message || "Login failed. Please start the Node backend and try again.");
        });
      });
    }
  }

  // Updates the account page with the logged-in customer and activity panel.
  function renderAccountState() {
    var accountChoice = document.querySelector(".account-choice");
    if (!accountChoice) {
      return;
    }

    var account = getSavedAccount();
    var isLoggedIn = localStorage.getItem("bbLoggedIn") === "true";
    var customerId = currentCustomerId();

    if (!isLoggedIn || !account.name || !customerId) {
      return;
    }

    accountChoice.innerHTML = '<div class="choice-card"><h2>Welcome, ' + escapeHtml(account.name) +
      '</h2><p>Phone: ' + escapeHtml(account.phone) + '</p>' +
      '<p>Email: ' + escapeHtml(account.email || "Not added") + '</p>' +
      '<p>Address: ' + escapeHtml(account.address || "Not added") + '</p>' +
      '<span>Your cafe account is active.</span></div>' +
      '<a class="primary-button account-action" href="purchase.html">Continue to Checkout</a>' +
      '<a class="secondary-button account-action" href="order-tracker.html">Track Latest Order</a>' +
      '<button type="button" class="primary-button account-action" id="logout-button">Logout</button>' +
      '<div class="activity-panel" id="customer-activities"><h2>Customer Activity</h2><p>Loading saved activity...</p></div>';

    document.getElementById("logout-button").addEventListener("click", function () {
      recordActivity("logout", {});
      localStorage.removeItem("bbLoggedIn");
      localStorage.removeItem("bbCustomerId");
      window.location.reload();
    });

    renderCustomerActivities();
  }

  function renderCustomerActivities() {
    var panel = document.getElementById("customer-activities");
    var customerId = currentCustomerId();

    if (!panel || !customerId) {
      return;
    }

    apiRequest("/api/customer?customerId=" + encodeURIComponent(customerId))
      .then(function (data) {
        saveCustomerSession(data.customer);
        var activities = data.activities || [];
        var orders = data.orders || [];
        var activityRows = activities.slice().reverse().map(function (activity) {
          return '<div class="activity-row">' +
            '<strong>' + escapeHtml(activity.type.replace(/_/g, " ")) + '</strong>' +
            '<span>' + new Date(activity.createdAt).toLocaleString() + '</span>' +
            '<p>' + escapeHtml(JSON.stringify(activity.detail || {})) + '</p>' +
          '</div>';
        }).join("");

        panel.innerHTML = '<h2>Customer Activity</h2>' +
          '<p>Total saved activities: ' + activities.length + ' | Total orders: ' + orders.length + '</p>' +
          (activityRows || '<p class="empty-message">No activity saved yet.</p>');
      }).catch(function () {
        panel.innerHTML = '<h2>Customer Activity</h2><p class="empty-message">Start the Node backend to view saved customer activity.</p>';
      });
  }

  function renderAcceptedOrder() {
    var summary = document.getElementById("accepted-order-summary");
    if (!summary) {
      return;
    }

    var order = JSON.parse(localStorage.getItem("lastOrder") || "null");
    if (!order) {
      summary.innerHTML = '<p class="empty-message">Your order details will appear in the tracker.</p>';
      return;
    }

    summary.innerHTML =
      '<div><span>Order ID</span><strong>' + escapeHtml(order.orderId || "BBORDER") + '</strong></div>' +
      '<div><span>Total</span><strong>&#8377;' + escapeHtml(order.total || 0) + '</strong></div>' +
      '<div><span>Delivery To</span><strong>' + escapeHtml(order.customerName || "Customer") + '</strong></div>';
  }

  // Sends simple keyword searches to the matching menu category page.
  function connectSearch() {
    var searchForm = document.querySelector(".search-form");
    if (!searchForm) {
      return;
    }

    var routes = {
      coffee: "coffee.html",
      espresso: "coffee.html",
      latte: "coffee.html",
      tea: "tea.html",
      cake: "cakes.html",
      brownie: "cakes.html",
      snack: "snacks.html",
      sandwich: "snacks.html",
      juice: "non-coffee.html",
      milkshake: "non-coffee.html",
      lemonade: "non-coffee.html"
    };

    searchForm.addEventListener("submit", function (event) {
      event.preventDefault();

      var query = searchForm.querySelector("input").value.toLowerCase();
      var match = Object.keys(routes).find(function (key) {
        return query.indexOf(key) !== -1;
      });

      recordActivity("search", {
        query: query,
        matchedPage: match ? routes[match] : ""
      });

      if (match) {
        window.location.href = routes[match];
      }
    });
  }

  // Start all page-specific features. Functions safely do nothing on pages that do not need them.
  renderCart();
  renderOrderSummary();
  preparePurchasePage();
  connectPaymentOptions();
  savePurchaseOrder();
  renderOrderTracker();
  connectAccountForms();
  renderAccountState();
  renderAcceptedOrder();
  connectSearch();
  updateCartCount();
});
