const token = sessionStorage.getItem('token');
const shiftId = sessionStorage.getItem('shiftId');

if (!token || !shiftId) window.location.href = '/';

let lastLat = null, lastLng = null, lastAccuracy = null;

async function sendPing(lat, lng, accuracy, heading, speed) {
  try {
    await fetch('/api/shift/ping', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ shiftId, lat, lng, accuracy, heading, speed }),
    });
  } catch {}
}

function getLocation() {
  if ('geolocation' in navigator) {
    navigator.geolocation.getCurrentPosition(pos => {
      lastLat = pos.coords.latitude;
      lastLng = pos.coords.longitude;
      lastAccuracy = pos.coords.accuracy;
      sendPing(lastLat, lastLng, lastAccuracy, pos.coords.heading, pos.coords.speed);
    }, () => {
      sendPing(null, null, null, null, null);
    }, { enableHighAccuracy: true, timeout: 10000 });
  } else {
    sendPing(null, null, null, null, null);
  }
}

// Pertama kali langsung ambil lokasi
getLocation();

// Loop setiap 30 detik
setInterval(getLocation, 30000);
