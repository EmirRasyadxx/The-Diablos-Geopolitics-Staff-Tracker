function showError(msg) {
  const el = document.getElementById('error-msg');
  el.textContent = msg;
  el.classList.add('show');
}
function hideError() {
  document.getElementById('error-msg').classList.remove('show');
}

document.getElementById('employeeId').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('name').focus();
});
document.getElementById('name').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('phone').focus();
});
document.getElementById('phone').addEventListener('keydown', e => {
  if (e.key === 'Enter') doLogin();
});

async function doLogin() {
  hideError();
  const employeeId = document.getElementById('employeeId').value.trim();
  const name = document.getElementById('name').value.trim();
  const phone = document.getElementById('phone').value.trim();

  if (!employeeId || !name || !phone) {
    showError('Semua field wajib diisi.');
    return;
  }

  const digits = phone.replace(/\D/g, '');
  if (digits.length < 8) {
    showError('Nomor HP tidak valid.');
    return;
  }

  const btn = document.getElementById('login-btn');
  btn.disabled = true;
  btn.innerHTML = '<div class="spinner"></div> Memverifikasi...';

  try {
    // 1. Login
    const loginRes = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeId, name }),
    });
    const loginData = await loginRes.json();
    if (!loginRes.ok) {
      showError(loginData.error || 'Login gagal. Periksa ID dan nama kamu.');
      btn.disabled = false;
      btn.textContent = 'Masuk ke Sistem';
      return;
    }

    sessionStorage.setItem('token', loginData.token);
    sessionStorage.setItem('employee', JSON.stringify(loginData.employee));

    // Admin langsung ke dashboard
    if (loginData.employee.role === 'admin') {
      window.location.href = '/admin';
      return;
    }

    // 2. Auto start shift
    btn.innerHTML = '<div class="spinner"></div> Memulai shift...';
    const shiftRes = await fetch('/api/shift/start', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${loginData.token}`,
      },
      body: JSON.stringify({ phoneNumber: phone, consentGiven: true }),
    });
    const shiftData = await shiftRes.json();
    if (!shiftRes.ok) {
      showError(shiftData.error || 'Gagal memulai shift. Coba lagi.');
      btn.disabled = false;
      btn.textContent = 'Masuk ke Sistem';
      return;
    }

    sessionStorage.setItem('shiftId', shiftData.shiftId);
    sessionStorage.setItem('startedAt', shiftData.startedAt);
    window.location.href = '/tracking';

  } catch {
    showError('Tidak dapat menghubungi server. Coba lagi.');
    btn.disabled = false;
    btn.textContent = 'Masuk ke Sistem';
  }
}
