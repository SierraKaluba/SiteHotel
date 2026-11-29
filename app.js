let hotels = [];
const databaseUrl="https://interro-lpm-sierra-default-rtdb.firebaseio.com";
const fallbackImage="https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1000&q=80";
const $ = (selector, root=document) => root.querySelector(selector);
let query = "";
let selectedStay = { checkIn: "", checkOut: "", guests: "2" };
const savedKey="sierra-reserve-saved", bookingKey="sierra-reserve-bookings";
const getSaved=()=>JSON.parse(localStorage.getItem(savedKey)||"[]");
const getBookings=()=>JSON.parse(localStorage.getItem(bookingKey)||"[]");
const escapeHtml=(value="")=>String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
function renderHotels(){
  const saved=getSaved();
  const list=hotels.filter(h=>!query||`${h.name} ${h.city} ${h.address}`.toLowerCase().includes(query));
  $("#empty-state").hidden=list.length>0;
  $("#empty-state").textContent=query?"Aucun hôtel ne correspond à cette recherche.":"Aucun établissement n’a encore publié sa fiche. Revenez bientôt découvrir les premières adresses.";
  $("#hotel-grid").innerHTML=list.map(h=>`<article class="hotel-card"><div class="hotel-image-wrap"><img class="hotel-image" src="${escapeHtml(h.image)}" alt="${escapeHtml(h.name)}" loading="lazy"><span class="hotel-tag">${escapeHtml(h.amenities[0]||"Établissement publié")}</span><button class="save-button ${saved.includes(h.id)?"saved":""}" data-save="${h.id}" aria-label="${saved.includes(h.id)?"Retirer des favoris":"Ajouter aux favoris"}">${saved.includes(h.id)?"♥":"♡"}</button></div><div class="hotel-info"><div class="hotel-location">${escapeHtml(h.city)} ${h.stars?`· ${"★".repeat(h.stars)}`:""}</div><h3>${escapeHtml(h.name)}</h3><p class="hotel-desc">${escapeHtml(h.description||h.address||"Découvrez cet établissement et ses offres de séjour.")}</p><div class="hotel-bottom"><span class="rating"><b>${h.rooms.length?`${h.rooms.length} offre(s)`:"Fiche publiée"}</b></span><span class="price">${h.price===null?"Tarif à venir":`<strong>${h.price.toLocaleString("fr-FR")} €</strong> / nuit`}</span></div>${h.rooms.length?`<p class="room-summary">${h.rooms.map(room=>`${escapeHtml(room.name)} · ${room.pricePerNight.toLocaleString("fr-FR")} €/nuit · ${room.quantity} disponible(s)`).join("<br>")}</p>`:""}<div class="card-action"><button data-book="${h.id}" ${h.rooms.length?"":"disabled"}>${h.rooms.length?"DÉCOUVRIR & RÉSERVER":"CHAMBRES À VENIR"}</button>${h.rooms.length?`<button data-book="${h.id}" aria-label="Réserver ${escapeHtml(h.name)}">↗</button>`:""}</div></div></article>`).join("");
  revealElements($("#hotel-grid"));
}
function normalizeHotels(data){
  if(!data||typeof data!=="object")return [];
  return Object.entries(data).flatMap(([id,record])=>{
    const profile=record?.profile;
    if(!profile?.name?.trim())return [];
    const rooms=Object.entries(record.rooms||{}).map(([roomId,room])=>({id:roomId,...room})).filter(room=>room.active&&Number(room.quantity)>0).map(room=>({...room,pricePerNight:Number(room.pricePerNight)||0,quantity:Number(room.quantity)||0}));
    const location=[profile.city,profile.country].filter(Boolean).join(", ");
    return [{id,name:profile.name,city:location||profile.address||"Afrique du Sud",address:profile.address||"",description:profile.description||"",amenities:Array.isArray(profile.amenities)?profile.amenities:[],stars:Number(profile.stars)||0,image:Array.isArray(profile.imageUrls)&&profile.imageUrls[0]?profile.imageUrls[0]:fallbackImage,rooms,price:rooms.length?Math.min(...rooms.map(room=>room.pricePerNight)):null,isLive:true}];
  });
}
async function refreshHotels(){
  const status=$("#catalog-status");
  try{
    const response=await fetch(`${databaseUrl}/publicHotels.json`);
    if(!response.ok)throw new Error(`HTTP ${response.status}`);
    hotels=normalizeHotels(await response.json());
    status.textContent="Fiches et chambres synchronisées avec l’application · actualisation automatique";
    status.classList.remove("catalog-error");renderHotels();
  }catch(error){
    status.textContent="Le catalogue est momentanément indisponible. Vérifiez la connexion et les règles de lecture publique Firebase.";
    status.classList.add("catalog-error");console.error("Impossible de charger les hôtels publiés",error);
  }
}
function renderBookings(){
  const bookings=getBookings();
  const count=$(".reservation-count");count.textContent=bookings.length;count.hidden=bookings.length===0;
  $("#booking-list").innerHTML=bookings.length?bookings.map(b=>`<article class="booking-item"><div><h3>${escapeHtml(b.hotelName)}</h3><p>${escapeHtml(b.checkIn)} → ${escapeHtml(b.checkOut)} · ${escapeHtml(b.guests)} voyageur(s) · ${escapeHtml(b.name)}</p></div><span class="status">Demande envoyée</span></article>`).join(""):`<div class="booking-empty">Vous n’avez pas encore de demande de réservation. Découvrez nos adresses et préparez votre prochain séjour.</div>`;
}
function toast(message){const box=$("#toast");box.textContent=message;box.classList.add("show");setTimeout(()=>box.classList.remove("show"),2600)}
function openBooking(id){
  const hotel=hotels.find(item=>item.id===id);if(!hotel||!hotel.rooms.length)return;
  $("#booking-hotel-id").value=id;$("#dialog-hotel-name").textContent=hotel.name;$("#dialog-hotel-meta").textContent=`${hotel.city} · À partir de ${hotel.price.toLocaleString("fr-FR")} € / nuit`;
  const today=new Date(),tomorrow=new Date(today);tomorrow.setDate(today.getDate()+1);const later=new Date(today);later.setDate(today.getDate()+3);
  const iso=date=>new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,10);
  const form=$("#booking-form");form.elements.checkIn.value=selectedStay.checkIn||iso(tomorrow);form.elements.checkOut.value=selectedStay.checkOut||iso(later);form.elements.guests.value=selectedStay.guests;
  $("#booking-dialog").showModal();
}
document.addEventListener("click",event=>{
  const book=event.target.closest("[data-book]");if(book)openBooking(book.dataset.book);
  const save=event.target.closest("[data-save]");if(save){const list=getSaved(),id=save.dataset.save;localStorage.setItem(savedKey,JSON.stringify(list.includes(id)?list.filter(x=>x!==id):[...list,id]));renderHotels()}
});
document.querySelectorAll(".filter").forEach(button=>button.addEventListener("click",()=>{document.querySelector(".filter.active")?.classList.remove("active");button.classList.add("active");renderHotels()}));
$("#search-form").addEventListener("submit",event=>{event.preventDefault();query=$("#destination").value.trim().toLowerCase();selectedStay={checkIn:$("#check-in").value,checkOut:$("#check-out").value,guests:$("#guests").value};renderHotels();$("#hotels").scrollIntoView({behavior:"smooth"})});
$("#check-in").addEventListener("change",event=>{$("#check-out").min=event.target.value;if($("#check-out").value&&$("#check-out").value<=event.target.value)$("#check-out").value=""});
$("#destination").addEventListener("input",event=>{if(!event.target.value){query="";renderHotels()}});
$("#booking-form").addEventListener("submit",event=>{
  event.preventDefault();const form=event.currentTarget,data=new FormData(form),checkIn=data.get("checkIn"),checkOut=data.get("checkOut");
  if(checkIn<new Date().toISOString().slice(0,10)||checkOut<=checkIn){toast("Vérifiez les dates de votre séjour.");return}
  const hotel=hotels.find(item=>item.id===$("#booking-hotel-id").value);const bookings=getBookings();
  bookings.unshift({id:crypto.randomUUID?.()||String(Date.now()),hotelName:hotel.name,name:data.get("name"),email:data.get("email"),checkIn,checkOut,guests:data.get("guests"),request:data.get("request"),createdAt:new Date().toISOString()});
  localStorage.setItem(bookingKey,JSON.stringify(bookings));form.reset();$("#booking-dialog").close();renderBookings();toast("Votre demande a été enregistrée sur cet appareil.");$("#reservations").scrollIntoView({behavior:"smooth"});
});
$(".dialog-close").addEventListener("click",()=>$("#booking-dialog").close());
$("#booking-dialog").addEventListener("click",event=>{if(event.target===$("#booking-dialog"))$("#booking-dialog").close()});
$(".menu-toggle").addEventListener("click",event=>{const open=$(".nav-links").classList.toggle("open");event.currentTarget.setAttribute("aria-expanded",String(open))});
document.querySelectorAll(".nav-links a").forEach(link=>link.addEventListener("click",()=>$(".nav-links").classList.remove("open")));
$("#newsletter-form").addEventListener("submit",event=>{event.preventDefault();event.currentTarget.reset();toast("Merci ! Votre inscription est enregistrée pour la démonstration.")});
const motionPreference=window.matchMedia("(prefers-reduced-motion: reduce)");
const revealObserver=(!motionPreference.matches&&"IntersectionObserver" in window)?new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add("is-visible");revealObserver.unobserve(entry.target)}}),{threshold:.12,rootMargin:"0px 0px -25px 0px"}):null;
function revealElements(root=document){
  if(motionPreference.matches||!revealObserver)return;
  root.querySelectorAll(".hotel-card").forEach((element,index)=>{element.classList.add("reveal");element.style.setProperty("--reveal-delay",`${(index%3)*90}ms`);revealObserver.observe(element)});
}
if(!motionPreference.matches&&revealObserver){
  document.querySelectorAll(".section-heading,.filters,.experience-photo,.experience-copy,.booking-note,.newsletter").forEach(element=>{element.classList.add("reveal");revealObserver.observe(element)});
}
renderHotels();renderBookings();void refreshHotels();setInterval(()=>void refreshHotels(),20000);
const today=new Date(),todayValue=new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10);$("#check-in").min=todayValue;$("#check-out").min=todayValue;
