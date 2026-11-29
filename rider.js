
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";

import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
  getFirestore,
  doc,
  getDoc,
  collection,
  query,
  where,
  onSnapshot,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";


/* FIREBASE CONFIG */
const firebaseConfig = {
  apiKey: "AIzaSyB_ob4H4sPagwhRR39WfdrCqWI-iklx4Hu4",
  authDomain: "aquatrack-98c27.firebaseapp.com",
  projectId: "aquatrack-98c27",
  storageBucket: "aquatrack-98c27.firebasestorage.app",
  messagingSenderId: "12171925372",
  appId: "1:71925372:web:814a9d3786f03f90dbf6f9"
};


/* INITIALIZE FIREBASE */
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);


/* HTML ELEMENTS */
const loginPanel = document.getElementById("rider-login");
const dashboard = document.getElementById("rider-dashboard");

const emailInput = document.getElementById("rider-email");
const passwordInput = document.getElementById("rider-password");
const loginButton = document.getElementById("rider-login-btn");
const welcome = document.getElementById("rider-welcome");


/* RIDER CUSTOMER DESTINATION MAP */
let riderCustomerMap = null;
let customerDestinationMarker = null;

function initRiderCustomerMap() {
  const mapElement = document.getElementById("rider-map");

  if (!mapElement || !window.L) return;

  if (riderCustomerMap) {
    riderCustomerMap.invalidateSize();
    return;
  }

  riderCustomerMap = L.map("rider-map").setView([8.95, 124.78], 11);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors"
  }).addTo(riderCustomerMap);
}


/* RIDER LIVE GPS SHARING */
let riderGpsWatchId = null;

const startGpsButton = document.getElementById("start-rider-gps");
const stopGpsButton = document.getElementById("stop-rider-gps");
const riderGpsStatus = document.getElementById("rider-status");

function updateRiderGpsButtons(isSharing) {
  if (startGpsButton) {
    startGpsButton.style.display = isSharing ? "none" : "block";
  }

  if (stopGpsButton) {
    stopGpsButton.style.display = isSharing ? "block" : "none";
  }
}

function startRiderGpsSharing() {
  const currentRider = auth.currentUser;

  if (!currentRider) {
    riderGpsStatus.textContent = "Please log in first.";
    return;
  }

  if (!navigator.geolocation) {
    riderGpsStatus.textContent =
      "GPS is not supported by this browser.";
    return;
  }

  if (riderGpsWatchId !== null) {
    return;
  }

  riderGpsStatus.textContent =
    "Getting your GPS location...";

  riderGpsWatchId = navigator.geolocation.watchPosition(
    async position => {
      const lat = position.coords.latitude;
      const lng = position.coords.longitude;

      try {
        await setDoc(
          doc(db, "riderLocations", currentRider.uid),
          {
            riderId: currentRider.uid,
            lat: lat,
            lng: lng,
            updatedAt: serverTimestamp()
          },
          { merge: true }
        );

        riderGpsStatus.textContent =
          "GPS sharing is active. Your location is updating.";

        updateRiderGpsButtons(true);

      } catch (error) {
        console.error("Rider GPS save error:", error);

        riderGpsStatus.textContent =
          "Unable to save GPS location. Check your permissions.";
      }
    },

    error => {
      console.error("Rider GPS error:", error);

      riderGpsStatus.textContent =
        "Unable to get your location. Please check GPS permission.";

      stopRiderGpsSharing();
    },

    {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 20000
    }
  );
}

function stopRiderGpsSharing() {
  if (riderGpsWatchId !== null) {
    navigator.geolocation.clearWatch(riderGpsWatchId);
    riderGpsWatchId = null;
  }

  riderGpsStatus.textContent = "GPS sharing stopped.";
  updateRiderGpsButtons(false);
}

if (startGpsButton) {
  startGpsButton.addEventListener("click", startRiderGpsSharing);
}

if (stopGpsButton) {
  stopGpsButton.addEventListener("click", stopRiderGpsSharing);
}


/* SHOW CUSTOMER GPS LOCATION */
function showCustomerDestination(order) {
  const status = document.getElementById("rider-status");

  if (
    typeof order.customerLat !== "number" ||
    typeof order.customerLng !== "number"
  ) {
    if (status) {
      status.textContent =
        "This order has no customer GPS pin yet.";
    }
    return;
  }

  initRiderCustomerMap();

  if (!riderCustomerMap) {
    if (status) {
      status.textContent = "Map is unavailable. Please refresh the page.";
    }
    return;
  }

  const destination = [order.customerLat, order.customerLng];

  if (!customerDestinationMarker) {
    customerDestinationMarker = L.marker(destination)
      .addTo(riderCustomerMap);
  } else {
    customerDestinationMarker.setLatLng(destination);
  }

  customerDestinationMarker
    .bindPopup("Customer delivery location")
    .openPopup();

  riderCustomerMap.setView(destination, 16);

  if (status) {
    status.textContent = "Customer destination pinned on map.";
  }

  setTimeout(() => {
    riderCustomerMap.invalidateSize();
  }, 300);
}


/* LOAD ORDERS ASSIGNED TO THIS RIDER */
let riderOrdersListener = null;

function listenToRiderOrders(riderUid) {
  const ordersContainer = document.getElementById("rider-orders");

  if (!ordersContainer) return;

  if (riderOrdersListener) {
    riderOrdersListener();
  }

  ordersContainer.textContent = "Loading assigned orders...";

  const riderOrdersQuery = query(
    collection(db, "orders"),
    where("assignedRiderId", "==", riderUid)
  );

  riderOrdersListener = onSnapshot(
    riderOrdersQuery,

    snapshot => {
      ordersContainer.replaceChildren();

      // UPDATE DELIVERY SUMMARY CARDS
const assignedCount = snapshot.size;

const completedCount = snapshot.docs.filter(orderDoc => {
  const status = String(orderDoc.data().status || "").toLowerCase();

  return status === "completed" || status === "delivered";
}).length;

const pendingCount = snapshot.docs.filter(orderDoc => {
  const status = String(orderDoc.data().status || "").toLowerCase();

  return status === "pending";
}).length;

// DISPLAY SUMMARY
const assignedElement = document.getElementById("assigned-count");
const pendingElement = document.getElementById("pending-count");
const completedElement = document.getElementById("completed-count");

if (assignedElement) {
  assignedElement.textContent = assignedCount;
}

if (pendingElement) {
  pendingElement.textContent = pendingCount;
}

if (completedElement) {
  completedElement.textContent = completedCount;
}

      if (snapshot.empty) {
        ordersContainer.textContent =
          "No orders assigned to you yet.";
        return;
      }

      snapshot.forEach(orderDocument => {
        const order = {
          id: orderDocument.id,
          ...orderDocument.data()
        };

        const card = document.createElement("div");
        card.className = "rider-order-card";

        const customer = document.createElement("h3");
        customer.textContent =
          order.customerName || "Customer";

        const address = document.createElement("p");
        address.textContent =
          "Address: " + (order.address || "No address provided");

        const status = document.createElement("p");
        status.textContent =
          "Status: " + (order.status || "Unknown");

        const locationButton = document.createElement("button");
        locationButton.type = "button";
        locationButton.className = "rider-primary-btn";
        locationButton.textContent = "View Customer Location";

        locationButton.addEventListener("click", () => {
          showCustomerDestination(order);
        });

        card.append(
          customer,
          address,
          status,
          locationButton
        );

        ordersContainer.appendChild(card);
      });
    },

    error => {
      console.error("Rider orders error:", error);

      ordersContainer.textContent =
        "Unable to load assigned orders. Please check your access.";
    }
  );
}


/* RIDER LOGIN */
loginButton.addEventListener("click", async () => {
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!email || !password) {
    alert("Please enter your email and password.");
    return;
  }

  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (error) {
    alert("Login failed: " + error.message);
  }
});


/* CHECK RIDER AUTHENTICATION */
onAuthStateChanged(auth, async user => {
  if (!user) {

  // STOP GPS IF USER IS LOGGED OUT
  stopRiderGpsSharing();

  if (riderOrdersListener) {
    riderOrdersListener();
    riderOrdersListener = null;
  }

  loginPanel.style.display = "";
  dashboard.style.display = "none";

  return;
}

  try {
    const userDoc = await getDoc(doc(db, "users", user.uid));

    if (!userDoc.exists() || userDoc.data().role !== "rider") {
      alert("This account is not registered as a Rider.");

      await signOut(auth);
      return;
    }

   loginPanel.style.display = "none";
dashboard.style.display = "";

welcome.textContent = "Welcome, " +
  (userDoc.data().name || user.email);

// SHOW START GPS BUTTON AFTER RIDER LOGIN
updateRiderGpsButtons(false);

listenToRiderOrders(user.uid);

  } catch (error) {
    console.error(error);
    alert("Unable to verify Rider account.");
    await signOut(auth);
  }
});


/* RIDER LOGOUT */
document.getElementById("rider-logout").addEventListener("click", async () => {

  // STOP GPS SHARING
  stopRiderGpsSharing();

  // STOP ORDERS LISTENER
  if (riderOrdersListener) {
    riderOrdersListener();
    riderOrdersListener = null;
  }

  // LOG OUT RIDER
  await signOut(auth);
});
