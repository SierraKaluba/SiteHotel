import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, updateProfile, onAuthStateChanged, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getDatabase, ref, get, onValue } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-functions.js";

const firebaseConfig = {
  apiKey: "AIzaSyDCKjzKbsooS52TPW473lJWO_g9wce1ra4",
  authDomain: "interro-lpm-sierra.firebaseapp.com",
  databaseURL: "https://interro-lpm-sierra-default-rtdb.firebaseio.com",
  projectId: "interro-lpm-sierra",
  storageBucket: "interro-lpm-sierra.firebasestorage.app",
  messagingSenderId: "236283157595",
  appId: "1:236283157595:web:1e0bb9d72b929edb13f37e",
};
const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const database = getDatabase(firebaseApp);
const functions = getFunctions(firebaseApp, "us-central1");
await setPersistence(auth, browserLocalPersistence);

let hotels = [];
let currentUser = null;
let currentProfile = null;
let stopBookings = null;
let provisioningClient = false;
let query = "";
let selectedStay = { checkIn: "", checkOut: "", guests: "2" };
let pendingBookId = null;
const databaseUrl = firebaseConfig.databaseURL;
const fallbackImage = "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1000&q=80";
const $ = (selector, root = document) => root.querySelector(selector);
const savedKey = "sierra-reserve-saved";
const getSaved = () => JSON.parse(localStorage.getItem(savedKey) || "[]");
const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));

function renderHotels() {
  const saved = getSaved();
  const list = hotels.filter(h => !query || `${h.name} ${h.city} ${h.address}`.toLowerCase().includes(query));
  $("#empty-state").hidden = list.length > 0;
  $("#empty-state").textContent = query ? "Aucun hôtel ne correspond à cette recherche." : "Aucun établissement n’a encore publié sa fiche. Revenez bientôt découvrir les premières adresses.";
  $("#hotel-grid").innerHTML = list.map(h => `<article class="hotel-card"><div class="hotel-image-wrap"><img class="hotel-image" src="${escapeHtml(h.image)}" alt="${escapeHtml(h.name)}" loading="lazy"><span class="hotel-tag">${escapeHtml(h.amenities[0] || "Établissement publié")}</span><button class="save-button ${saved.includes(h.id) ? "saved" : ""}" data-save="${escapeHtml(h.id)}" aria-label="${saved.includes(h.id) ? "Retirer des favoris" : "Ajouter aux favoris"}">${saved.includes(h.id) ? "♥" : "♡"}</button></div><div class="hotel-info"><div class="hotel-location">${escapeHtml(h.city)} ${h.stars ? `· ${"★".repeat(h.stars)}` : ""}</div><h3>${escapeHtml(h.name)}</h3><p class="hotel-desc">${escapeHtml(h.description || h.address || "Découvrez cet établissement et ses offres de séjour.")}</p><div class="hotel-bottom"><span class="rating"><b>${h.rooms.length ? `${h.rooms.length} offre(s)` : "Fiche publiée"}</b></span><span class="price">${h.price === null ? "Tarif à venir" : `<strong>${h.price.toLocaleString("fr-FR")} €</strong> / nuit`}</span></div>${h.rooms.length ? `<p class="room-summary">${h.rooms.map(room => `${escapeHtml(room.name)} · ${room.pricePerNight.toLocaleString("fr-FR")} €/nuit · ${room.quantity} disponible(s)`).join("<br>")}</p>` : ""}<div class="card-action"><button data-book="${escapeHtml(h.id)}" ${h.rooms.length ? "" : "disabled"}>${h.rooms.length ? "DÉCOUVRIR & RÉSERVER" : "CHAMBRES À VENIR"}</button>${h.rooms.length ? `<button data-book="${escapeHtml(h.id)}" aria-label="Réserver ${escapeHtml(h.name)}">↗</button>` : ""}</div></div></article>`).join("");
  revealElements($("#hotel-grid"));
}

function normalizeHotels(data) {
  if (!data || typeof data !== "object") return [];
  return Object.entries(data).flatMap(([id, record]) => {
    const profile = record?.profile;
    if (!profile?.name?.trim()) return [];
    const rooms = Object.entries(record.rooms || {}).map(([roomId, room]) => ({ id: roomId, ...room })).filter(room => room.active && Number(room.quantity) > 0).map(room => ({ ...room, pricePerNight: Number(room.pricePerNight) || 0, quantity: Number(room.quantity) || 0, capacity: Number(room.capacity) || 1 }));
    const location = [profile.city, profile.country].filter(Boolean).join(", ");
    return [{ id, name: profile.name, city: location || profile.address || "Afrique du Sud", address: profile.address || "", description: profile.description || "", amenities: Array.isArray(profile.amenities) ? profile.amenities : [], stars: Number(profile.stars) || 0, image: Array.isArray(profile.imageUrls) && profile.imageUrls[0] ? profile.imageUrls[0] : fallbackImage, rooms, price: rooms.length ? Math.min(...rooms.map(room => room.pricePerNight)) : null }];
  });
}

async function refreshHotels() {
  const status = $("#catalog-status");
  try {
    const response = await fetch(`${databaseUrl}/publicHotels.json`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    hotels = normalizeHotels(await response.json());
    status.textContent = "Fiches et chambres synchronisées avec l’application · actualisation automatique";
    status.classList.remove("catalog-error"); renderHotels();
  } catch (error) {
    status.textContent = "Le catalogue est momentanément indisponible. Vérifiez la connexion et les règles de lecture publique Firebase.";
    status.classList.add("catalog-error"); console.error("Impossible de charger les hôtels publiés", error);
  }
}

function renderBookings(items = []) {
  const count = $(".reservation-count");
  count.textContent = items.length; count.hidden = items.length === 0;
  if (!currentUser) {
    $("#booking-list").innerHTML = '<div class="booking-empty">Connectez-vous à votre compte client pour retrouver vos demandes sur vos appareils.</div>';
    $(".booking-note").textContent = "Demandes enregistrées dans votre compte client.";
    return;
  }
  $(".booking-note").textContent = `Demandes de ${currentProfile?.displayName || currentUser.email}.`;
  $("#booking-list").innerHTML = items.length ? items.map(b => `<article class="booking-item"><div><h3>${escapeHtml(b.hotelName || "Votre séjour")}</h3><p>${escapeHtml(b.checkIn)} → ${escapeHtml(b.checkOut)} · ${escapeHtml(b.guests)} voyageur(s) · ${escapeHtml(b.room || "Chambre")}</p><p>${Number(b.totalPrice || 0).toLocaleString("fr-FR")} € · ${b.paymentStatus === "paid" ? (b.paymentProvider === "demo" ? "Paye (simulation)" : "Paye") : b.paymentStatus === "checkout_pending" ? "Paiement en cours" : "À régler après confirmation"}</p></div><div class="booking-actions"><span class="status">${b.status === "confirmed" ? "Confirmée" : b.status === "cancelled" ? "Annulée" : b.status === "checked-in" ? "En cours" : b.status === "checked-out" ? "Terminée" : "En attente"}</span>${b.status === "confirmed" && b.paymentStatus !== "paid" && b.paymentStatus !== "checkout_pending" ? `<button class="booking-action" data-pay="${escapeHtml(b.id)}">Simuler le paiement</button>` : ""}${(b.status === "pending" || b.status === "confirmed") && b.paymentStatus !== "paid" ? `<button class="booking-action secondary" data-cancel="${escapeHtml(b.id)}">Annuler</button>` : ""}</div></article>`).join("") : '<div class="booking-empty">Vous n’avez pas encore de demande. Découvrez nos hôtels et préparez votre séjour.</div>';
}

function syncAccountUI() {
  $("#open-login").hidden = false;
  $("#open-register").hidden = Boolean(currentUser);
  $("#sign-out").hidden = !currentUser;
  if (currentUser) {
    $("#open-login").textContent = currentProfile?.displayName || currentUser.email || "Mon compte";
  } else {
    $("#open-login").textContent = "Se connecter";
  }
}

function openClientAccount() {
  history.replaceState(null, "", "#reservations");
  $("#reservations").scrollIntoView({ behavior: "smooth", block: "start" });
}

onAuthStateChanged(auth, async user => {
  if (provisioningClient) return;
  if (stopBookings) { stopBookings(); stopBookings = null; }
  currentUser = user;
  currentProfile = null;
  if (user) {
    try {
      const token = await user.getIdTokenResult();
      if (token.claims.accountType !== "client") {
        await signOut(auth);
        toast("Cet espace est réservé aux comptes clients du site.");
        return;
      }
      const snapshot = await get(ref(database, `users/${user.uid}/profile`));
      currentProfile = snapshot.val();
      if (!currentProfile || currentProfile.accountType !== "client") {
        await signOut(auth);
        toast("Cet espace est réservé aux comptes clients du site.");
        return;
      }
      stopBookings = onValue(ref(database, `users/${user.uid}/reservations`), snapshotBookings => {
        const values = snapshotBookings.val();
        renderBookings(values ? Object.values(values).sort((a, b) => Number(b.createdAt) - Number(a.createdAt)) : []);
      }, error => { console.error(error); renderBookings([]); });
      if (pendingBookId) { const id = pendingBookId; pendingBookId = null; openBooking(id); }
    } catch (error) {
      console.error("Impossible de charger le profil client", error);
      await signOut(auth);
      toast("Impossible de charger votre compte. Réessayez.");
    }
  } else {
    renderBookings([]);
  }
  syncAccountUI();
});

function openAuth(mode = "login") {
  const register = mode === "register";
  $("#auth-title").textContent = register ? "Créer un compte client" : "Connexion client";
  $("#auth-name-wrap").hidden = !register;
  $("#auth-form").elements.name.required = register;
  $("#auth-form").elements.password.autocomplete = register ? "new-password" : "current-password";
  $("#auth-submit").textContent = register ? "Créer mon compte" : "Se connecter";
  $("#auth-switch").hidden = register;
  $("#auth-status").textContent = "";
  $("#auth-form").dataset.mode = mode;
  $("#auth-dialog").showModal();
}

function openBooking(id) {
  const hotel = hotels.find(item => item.id === id);
  if (!hotel || !hotel.rooms.length) return;
  if (!currentUser || currentProfile?.accountType !== "client") { pendingBookId = id; openAuth("login"); return; }
  $("#booking-hotel-id").value = id;
  $("#dialog-hotel-name").textContent = hotel.name;
  $("#dialog-hotel-meta").textContent = `${hotel.city} · À partir de ${hotel.price.toLocaleString("fr-FR")} € / nuit`;
  $("#booking-user").textContent = `Connecté en tant que ${currentProfile?.displayName || currentUser.email}`;
  const roomSelect = $("#booking-room");
  roomSelect.innerHTML = hotel.rooms.map(room => `<option value="${escapeHtml(room.id)}">${escapeHtml(room.name)} · ${room.pricePerNight.toLocaleString("fr-FR")} €/nuit · ${room.quantity} disponible(s)</option>`).join("");
  const today = new Date(), tomorrow = new Date(today); tomorrow.setDate(today.getDate() + 1);
  const later = new Date(today); later.setDate(today.getDate() + 3);
  const iso = date => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const form = $("#booking-form");
  form.elements.checkIn.value = selectedStay.checkIn || iso(tomorrow);
  form.elements.checkOut.value = selectedStay.checkOut || iso(later);
  form.elements.guests.value = selectedStay.guests;
  $("#booking-dialog").showModal();
}

document.addEventListener("click", event => {
  const book = event.target.closest("[data-book]"); if (book) openBooking(book.dataset.book);
  const save = event.target.closest("[data-save]"); if (save) { const list = getSaved(), id = save.dataset.save; localStorage.setItem(savedKey, JSON.stringify(list.includes(id) ? list.filter(x => x !== id) : [...list, id])); renderHotels(); }
  const cancel = event.target.closest("[data-cancel]"); if (cancel) void cancelClientReservation(cancel.dataset.cancel);
  const pay = event.target.closest("[data-pay]"); if (pay) void payForReservation(pay.dataset.pay, pay);
});
document.querySelectorAll(".filter").forEach(button => button.addEventListener("click", () => { document.querySelector(".filter.active")?.classList.remove("active"); button.classList.add("active"); renderHotels(); }));
$("#search-form").addEventListener("submit", event => { event.preventDefault(); query = $("#destination").value.trim().toLowerCase(); selectedStay = { checkIn: $("#check-in").value, checkOut: $("#check-out").value, guests: $("#guests").value }; renderHotels(); $("#hotels").scrollIntoView({ behavior: "smooth" }); });
$("#check-in").addEventListener("change", event => { $("#check-out").min = event.target.value; if ($("#check-out").value && $("#check-out").value <= event.target.value) $("#check-out").value = ""; });
$("#destination").addEventListener("input", event => { if (!event.target.value) { query = ""; renderHotels(); } });

$("#open-login").addEventListener("click", () => currentUser ? openClientAccount() : openAuth("login"));
$("#open-register").addEventListener("click", () => openAuth("register"));
$("#auth-switch-button").addEventListener("click", () => openAuth("register"));
$("#sign-out").addEventListener("click", () => void signOut(auth).catch(error => { console.error(error); toast("Déconnexion impossible. Réessayez."); }));
$("#auth-form").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget, data = new FormData(form), mode = form.dataset.mode;
  const status = $("#auth-status"), submit = $("#auth-submit");
  status.textContent = ""; submit.disabled = true;
  try {
    const email = String(data.get("email")).trim();
    const password = String(data.get("password"));
    if (mode === "register") {
      const displayName = String(data.get("name")).trim();
      provisioningClient = true;
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(credential.user, { displayName });
      await httpsCallable(functions, "registerClientAccount")({ displayName });
      await credential.user.getIdToken(true);
      provisioningClient = false;
      currentUser = credential.user;
      currentProfile = { accountType: "client", displayName };
      syncAccountUI();
      stopBookings = onValue(ref(database, `users/${credential.user.uid}/reservations`), snapshotBookings => {
        const values = snapshotBookings.val();
        renderBookings(values ? Object.values(values).sort((a, b) => Number(b.createdAt) - Number(a.createdAt)) : []);
      });
        } else {
      provisioningClient = true;
      const credential = await signInWithEmailAndPassword(auth, email, password);
      const profileSnapshot = await get(ref(database, `users/${credential.user.uid}/profile`));
      const displayName = profileSnapshot.val()?.displayName || credential.user.displayName || email.split("@")[0];
      await httpsCallable(functions, "registerClientAccount")({ displayName });
      await credential.user.getIdToken(true);
      provisioningClient = false;
      currentUser = credential.user;
      currentProfile = { accountType: "client", displayName };
      syncAccountUI();
      stopBookings = onValue(ref(database, `users/${credential.user.uid}/reservations`), snapshotBookings => {
        const values = snapshotBookings.val();
        renderBookings(values ? Object.values(values).sort((a, b) => Number(b.createdAt) - Number(a.createdAt)) : []);
      });
    }
    $("#auth-dialog").close(); form.reset();
    if (pendingBookId) {
      const id = pendingBookId; pendingBookId = null; openBooking(id);
    } else {
      openClientAccount();
    }
    toast(mode === "register" ? "Votre compte client est créé." : "Vous êtes connecté.");
  } catch (error) {
    provisioningClient = false;
    if (auth.currentUser) await signOut(auth).catch(() => {});
    status.textContent = error instanceof Error ? error.message : "Impossible de traiter cette demande. Vérifiez vos informations.";
  } finally { submit.disabled = false; }
});

$("#booking-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (!currentUser || currentProfile?.accountType !== "client") { $("#booking-dialog").close(); pendingBookId = $("#booking-hotel-id").value; openAuth("login"); return; }
  const form = event.currentTarget, data = new FormData(form), checkIn = String(data.get("checkIn")), checkOut = String(data.get("checkOut"));
  const today = new Date().toISOString().slice(0, 10);
  if (checkIn < today || checkOut <= checkIn) { toast("Vérifiez les dates de votre séjour."); return; }
  const hotel = hotels.find(item => item.id === $("#booking-hotel-id").value);
  const room = hotel?.rooms.find(item => item.id === data.get("roomId"));
  const guests = Number(data.get("guests")), rooms = Number(data.get("rooms"));
  if (!hotel || !room || rooms < 1 || rooms > room.quantity || guests > room.capacity * rooms) { toast("Vérifiez la chambre, le nombre de voyageurs et les disponibilités affichées."); return; }
  try {
    await httpsCallable(functions, "createReservation")({
      hotelId: hotel.id, roomId: room.id, checkIn, checkOut, guests, adults: guests, children: 0, rooms,
      specialRequest: String(data.get("request") || "").trim(),
    });
    form.reset(); $("#booking-dialog").close(); toast("Votre demande a été envoyée à l’hôtelier."); $("#reservations").scrollIntoView({ behavior: "smooth" });
  } catch (error) {
    console.error("Échec de création de la réservation", error);
    toast("Envoi impossible. Vérifiez votre connexion et réessayez.");
  }
});

async function cancelClientReservation(reservationId) {
  if (!currentUser || !reservationId) return;
  if (!window.confirm("Annuler cette demande ? Les chambres seront libérées pour ces dates.")) return;
  try {
    await httpsCallable(functions, "cancelReservation")({ reservationId });
    toast("La demande est annulée et les chambres ont été libérées.");
  } catch (error) {
    toast(error instanceof Error ? error.message : "Impossible d’annuler la demande.");
  }
}

async function payForReservation(reservationId, button) {
  if (!currentUser || !reservationId) return;
  button.disabled = true;
  try {
    const result = await httpsCallable(functions, "simulatePayment")({ reservationId });
    if (!result.data?.simulated) throw new Error("La simulation n?a pas pu ?tre enregistr?e.");
    toast("Paiement simul? enregistr?. Aucun montant n?a ?t? d?bit?.");
  } catch (error) {
    toast(error instanceof Error ? error.message : "Simulation indisponible. R?essayez.");
  } finally {
    button.disabled = false;
  }
}

$("#booking-dialog .dialog-close").addEventListener("click", () => $("#booking-dialog").close());
$(".auth-close").addEventListener("click", () => $("#auth-dialog").close());
$("#booking-dialog").addEventListener("click", event => { if (event.target === $("#booking-dialog")) $("#booking-dialog").close(); });
$("#auth-dialog").addEventListener("click", event => { if (event.target === $("#auth-dialog")) $("#auth-dialog").close(); });
$(".menu-toggle").addEventListener("click", event => { const open = $(".nav-links").classList.toggle("open"); event.currentTarget.setAttribute("aria-expanded", String(open)); });
document.querySelectorAll(".nav-links a").forEach(link => link.addEventListener("click", () => $(".nav-links").classList.remove("open")));
$("#newsletter-form").addEventListener("submit", event => { event.preventDefault(); event.currentTarget.reset(); toast("Merci ! Votre inscription est enregistrée pour la démonstration."); });

function toast(message) { const box = $("#toast"); box.textContent = message; box.classList.add("show"); setTimeout(() => box.classList.remove("show"), 2600); }
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
const revealObserver = (!motionPreference.matches && "IntersectionObserver" in window) ? new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.add("is-visible"); revealObserver.unobserve(entry.target); } }), { threshold: .12, rootMargin: "0px 0px -25px 0px" }) : null;
function revealElements(root = document) { if (motionPreference.matches || !revealObserver) return; root.querySelectorAll(".hotel-card").forEach((element, index) => { element.classList.add("reveal"); element.style.setProperty("--reveal-delay", `${(index % 3) * 90}ms`); revealObserver.observe(element); }); }
if (!motionPreference.matches && revealObserver) document.querySelectorAll(".section-heading,.filters,.experience-photo,.experience-copy,.booking-note,.newsletter").forEach(element => { element.classList.add("reveal"); revealObserver.observe(element); });

renderHotels(); renderBookings(); void refreshHotels(); setInterval(() => void refreshHotels(), 20000);
const today = new Date(), todayValue = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
$("#check-in").min = todayValue; $("#check-out").min = todayValue;
