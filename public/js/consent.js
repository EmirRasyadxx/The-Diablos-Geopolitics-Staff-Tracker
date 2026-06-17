const token = sessionStorage.getItem('token');
if (!token) window.location.href = '/';

function showError(msg) {
  const el = document.getElementById('error-msg');
  el.textContent = msg;
  el.classList.add('show');
}
function hideError() {
  document.getElementById('error-msg').classList.remove('show');
}

document.getElementById('phone').addEventListener('keydown', e => {
  if (e.key === 'Enter') startShift();
});

async function startShift() {
  hideError();
  const phone = document.getElementById('phone').value.trim();
  if (!phone) { showError('Nomor HP wajib diisi.'); return; }

  const digits = phone.replace(/\D/g, '');
  if (digits.length < 8) {
    showError('Nomor HP tidak valid. Minimal 8 digit.');
    return;
  }

  const btn = document.getElementById('start-btn');
  btn.disabled = true;
  btn.innerHTML = '<div class="spinner"></div> Memulai shift...';

  try {
    const res = await fetch('/api/shift/start', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ phoneNumber: phone, consentGiven: true }),
    });
    const data = await res.json();
    if (!res.ok) {
      showError(data.error || 'Gagal memulai shift. Coba lagi.');
      btn.disabled = false;
      btn.textContent = 'Mulai Shift';
      return;
    }
    sessionStorage.setItem('shiftId', data.shiftId);
    sessionStorage.setItem('startedAt', data.startedAt);
    window.location.href = '/tracking';
  } catch {
    showError('Tidak dapat menghubungi server. Coba lagi.');
    btn.disabled = false;
    btn.textContent = 'Mulai Shift';
  }
}
