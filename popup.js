/**
 * 2FA Authenticator – Main popup logic
 * Features: PIN lock, encrypted storage, search, drag-reorder, export, service icons
 */

(function () {
  'use strict';

  // ── DOM Elements ──
  const viewLock = document.getElementById('view-lock');
  const viewList = document.getElementById('view-list');
  const viewAdd = document.getElementById('view-add');
  const viewEdit = document.getElementById('view-edit');
  const viewChangePin = document.getElementById('view-change-pin');
  const mainHeader = document.getElementById('main-header');
  const searchBar = document.getElementById('search-bar');
  const searchInput = document.getElementById('search-input');
  const accountsList = document.getElementById('accounts-list');
  const emptyState = document.getElementById('empty-state');

  const btnAdd = document.getElementById('btn-add');
  const btnMenu = document.getElementById('btn-menu');
  const dropdownMenu = document.getElementById('dropdown-menu');
  const btnBack = document.getElementById('btn-back');
  const btnBackEdit = document.getElementById('btn-back-edit');
  const btnBackPin = document.getElementById('btn-back-pin');
  const btnDelete = document.getElementById('btn-delete');

  const tabs = document.querySelectorAll('.tab');
  const tabQR = document.getElementById('tab-qr');
  const tabManual = document.getElementById('tab-manual');
  const tabImport = document.getElementById('tab-import');

  const qrFile = document.getElementById('qr-file');
  const uploadArea = document.getElementById('upload-area');
  const qrStatus = document.getElementById('qr-status');

  const btnImport = document.getElementById('btn-import');
  const inputImport = document.getElementById('input-import');
  const importStatus = document.getElementById('import-status');

  const formManual = document.getElementById('form-manual');
  const formEdit = document.getElementById('form-edit');
  const formChangePin = document.getElementById('form-change-pin');

  const pinDots = document.getElementById('pin-dots');
  const lockTitle = document.getElementById('lock-title');
  const lockSubtitle = document.getElementById('lock-subtitle');
  const lockError = document.getElementById('lock-error');

  // ── State ──
  let accounts = [];
  let currentPIN = '';
  let pinBuffer = '';
  let isSetupMode = false;
  let setupStep = 0;
  let setupPIN = '';
  let updateInterval = null;
  let searchQuery = '';

  // ── Storage Helpers ──
  function storageGet(keys) {
    return new Promise(r => chrome.storage.local.get(keys, r));
  }
  function storageSet(data) {
    return new Promise(r => chrome.storage.local.set(data, r));
  }

  // ── PIN Lock ──
  async function initLock() {
    const data = await storageGet({ pinHash: null, authCheck: null });
    if (!data.pinHash && !data.authCheck) {
      isSetupMode = true;
      setupStep = 1;
      lockTitle.textContent = 'Create PIN';
      lockSubtitle.textContent = 'Set a 4-8 digit PIN to protect your accounts';
    } else {
      isSetupMode = false;
      lockTitle.textContent = 'Enter PIN';
      lockSubtitle.textContent = 'Enter your PIN to unlock';
    }
    pinBuffer = '';
    updatePinDots();
    showLockError('');
  }

  document.querySelectorAll('.pin-key').forEach(btn => {
    btn.addEventListener('click', () => handlePinKey(btn.dataset.key));
  });

  function handlePinKey(key) {
    if (key === 'clear') {
      pinBuffer = '';
    } else if (key === 'submit') {
      submitPIN();
      return;
    } else {
      if (pinBuffer.length < 8) pinBuffer += key;
    }
    updatePinDots();
  }

  function updatePinDots() {
    const dots = pinDots.querySelectorAll('.pin-dot');
    dots.forEach((dot, i) => {
      dot.classList.toggle('filled', i < pinBuffer.length);
      dot.classList.remove('error');
    });
  }

  function showLockError(msg) {
    lockError.textContent = msg;
    lockError.classList.toggle('hidden', !msg);
    if (msg) {
      pinDots.querySelectorAll('.pin-dot').forEach(d => d.classList.add('error'));
      setTimeout(() => {
        pinBuffer = '';
        updatePinDots();
      }, 600);
    }
  }

  async function submitPIN() {
    if (pinBuffer.length < 4) {
      showLockError('PIN must be at least 4 digits');
      return;
    }

    if (isSetupMode) {
      if (setupStep === 1) {
        setupPIN = pinBuffer;
        pinBuffer = '';
        setupStep = 2;
        lockTitle.textContent = 'Confirm PIN';
        lockSubtitle.textContent = 'Enter the same PIN again';
        updatePinDots();
      } else {
        if (pinBuffer !== setupPIN) {
          showLockError('PINs do not match. Try again.');
          setupStep = 1;
          lockTitle.textContent = 'Create PIN';
          lockSubtitle.textContent = 'Set a 4-8 digit PIN to protect your accounts';
          return;
        }
        const authCheck = await Vault.encrypt('VALID', pinBuffer);
        await storageSet({ authCheck });
        const data = await storageGet({ pinHash: null });
        if (data.pinHash) await chrome.storage.local.remove('pinHash');
        currentPIN = pinBuffer;
        await saveAccounts();
        unlock();
      }
    } else {
      const data = await storageGet({ pinHash: null, authCheck: null });
      if (data.authCheck) {
        try {
          const dec = await Vault.decrypt(data.authCheck, pinBuffer);
          if (dec !== 'VALID') throw new Error();
        } catch {
          showLockError('Incorrect PIN');
          return;
        }
      } else if (data.pinHash) {
        // Legacy support
        const encoder = new TextEncoder();
        const hash = await crypto.subtle.digest('SHA-256', encoder.encode(pinBuffer));
        const hashStr = Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
        if (hashStr !== data.pinHash) {
          showLockError('Incorrect PIN');
          return;
        }
        // Migrate to authCheck
        const authCheck = await Vault.encrypt('VALID', pinBuffer);
        await storageSet({ authCheck });
        await chrome.storage.local.remove('pinHash');
      }
      currentPIN = pinBuffer;
      unlock();
    }
  }

  async function unlock() {
    await loadAccounts();
    viewLock.classList.add('hidden');
    mainHeader.classList.remove('hidden');
    searchBar.classList.remove('hidden');
    showView(viewList);
  }

  function lock() {
    currentPIN = '';
    pinBuffer = '';
    accounts = [];
    stopUpdating();
    mainHeader.classList.add('hidden');
    searchBar.classList.add('hidden');
    hideAllViews();
    viewLock.classList.remove('hidden');
    dropdownMenu.classList.add('hidden');
    initLock();
  }

  // ── Encrypted Storage ──
  async function loadAccounts() {
    const data = await storageGet({ vault: null, accounts: null });
    if (data.vault) {
      try {
        accounts = await Vault.decrypt(data.vault, currentPIN);
      } catch {
        accounts = [];
      }
    } else if (data.accounts) {
      // Migrate unencrypted data
      accounts = data.accounts;
      await saveAccounts();
      await new Promise(r => chrome.storage.local.remove('accounts', r));
    } else {
      accounts = [];
    }
  }

  async function saveAccounts() {
    if (!currentPIN) return;
    const vault = await Vault.encrypt(accounts, currentPIN);
    await storageSet({ vault });
  }

  // ── Navigation ──
  function hideAllViews() {
    [viewList, viewAdd, viewEdit, viewChangePin].forEach(v => v.classList.add('hidden'));
  }

  function showView(view) {
    hideAllViews();
    view.classList.remove('hidden');

    if (view === viewList) {
      btnAdd.parentElement.style.display = '';
      startUpdating();
    } else {
      stopUpdating();
    }
  }

  btnAdd.addEventListener('click', () => showView(viewAdd));
  btnBack.addEventListener('click', () => { resetAddForm(); showView(viewList); });
  btnBackEdit.addEventListener('click', () => showView(viewList));
  btnBackPin.addEventListener('click', () => showView(viewList));

  // ── Dropdown Menu ──
  btnMenu.addEventListener('click', (e) => {
    e.stopPropagation();
    dropdownMenu.classList.toggle('hidden');
  });
  document.addEventListener('click', () => dropdownMenu.classList.add('hidden'));

  document.getElementById('menu-export').addEventListener('click', exportPlain);
  document.getElementById('menu-export-encrypted').addEventListener('click', exportEncrypted);
  document.getElementById('menu-change-pin').addEventListener('click', () => {
    dropdownMenu.classList.add('hidden');
    showView(viewChangePin);
  });
  document.getElementById('menu-lock').addEventListener('click', lock);

  // ── Export ──
  function exportPlain() {
    const data = accounts.map(a => [a.issuer, a.secret, a.account]);
    downloadJSON(data, '2fa-backup.json');
    dropdownMenu.classList.add('hidden');
  }

  async function exportEncrypted() {
    const vault = await Vault.encrypt(accounts, currentPIN);
    downloadJSON({ encrypted: true, vault }, '2fa-backup-encrypted.json');
    dropdownMenu.classList.add('hidden');
  }

  function downloadJSON(data, filename) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Change PIN ──
  formChangePin.addEventListener('submit', async (e) => {
    e.preventDefault();
    const curr = document.getElementById('pin-current').value;
    const newPin = document.getElementById('pin-new').value;
    const confirm = document.getElementById('pin-confirm').value;
    const statusEl = document.getElementById('pin-change-status');

    const data = await storageGet({ pinHash: null, authCheck: null });

    let isCurrValid = false;
    if (data.authCheck) {
      try {
        const dec = await Vault.decrypt(data.authCheck, curr);
        if (dec === 'VALID') isCurrValid = true;
      } catch {}
    } else if (data.pinHash) {
      const encoder = new TextEncoder();
      const hash = await crypto.subtle.digest('SHA-256', encoder.encode(curr));
      const hashStr = Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
      if (hashStr === data.pinHash) isCurrValid = true;
    }

    if (!isCurrValid) {
      showPinChangeStatus('Current PIN is incorrect', 'error');
      return;
    }
    if (newPin.length < 4) {
      showPinChangeStatus('New PIN must be at least 4 digits', 'error');
      return;
    }
    if (newPin !== confirm) {
      showPinChangeStatus('New PINs do not match', 'error');
      return;
    }

    const authCheck = await Vault.encrypt('VALID', newPin);
    currentPIN = newPin;
    await storageSet({ authCheck });
    if (data.pinHash) await chrome.storage.local.remove('pinHash');
    await saveAccounts();
    formChangePin.reset();
    showPinChangeStatus('PIN updated successfully!', 'success');
    setTimeout(() => showView(viewList), 800);
  });

  function showPinChangeStatus(msg, type) {
    const el = document.getElementById('pin-change-status');
    el.textContent = msg;
    el.className = 'status ' + type;
    el.classList.remove('hidden');
  }

  // ── Tabs ──
  const allTabContents = { qr: tabQR, manual: tabManual, import: tabImport };
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      Object.entries(allTabContents).forEach(([key, el]) => {
        el.classList.toggle('hidden', key !== tab.dataset.tab);
      });
    });
  });

  // ── Search ──
  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value.trim().toLowerCase();
    renderAccounts();
  });

  // ── Scan from Tab ──
  const btnScanTab = document.getElementById('btn-scan-tab');
  btnScanTab.addEventListener('click', async () => {
    btnScanTab.disabled = true;
    btnScanTab.textContent = 'Scanning…';
    showStatus('Capturing current tab…', '');
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
      const img = new Image();
      img.src = dataUrl;
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('Failed to load screenshot')); });
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height);
      if (!code) throw new Error('No QR code found on the current tab');
      const parsed = QRScanner.parseOtpauthURI(code.data);
      addAccount(parsed);
      showStatus('Account added successfully!', 'success');
      setTimeout(() => showView(viewList), 800);
    } catch (err) {
      showStatus(err.message, 'error');
    } finally {
      btnScanTab.disabled = false;
      btnScanTab.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <path d="M3 7V5a2 2 0 0 1 2-2h2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        <path d="M17 3h2a2 2 0 0 1 2 2v2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        <path d="M21 17v2a2 2 0 0 1-2 2h-2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        <path d="M7 21H5a2 2 0 0 1-2-2v-2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        <line x1="3" y1="12" x2="21" y2="12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      </svg> Scan QR from current tab`;
    }
  });

  // ── QR Upload ──
  uploadArea.addEventListener('click', () => qrFile.click());
  uploadArea.addEventListener('dragover', e => { e.preventDefault(); uploadArea.classList.add('dragover'); });
  uploadArea.addEventListener('dragleave', () => uploadArea.classList.remove('dragover'));
  uploadArea.addEventListener('drop', e => {
    e.preventDefault();
    uploadArea.classList.remove('dragover');
    if (e.dataTransfer.files.length) handleQRFile(e.dataTransfer.files[0]);
  });
  qrFile.addEventListener('change', () => { if (qrFile.files.length) handleQRFile(qrFile.files[0]); });

  async function handleQRFile(file) {
    showStatus('Scanning...', '');
    try {
      const data = await QRScanner.decodeFromFile(file);
      const parsed = QRScanner.parseOtpauthURI(data);
      addAccount(parsed);
      showStatus('Account added successfully!', 'success');
      setTimeout(() => showView(viewList), 800);
    } catch (err) { showStatus(err.message, 'error'); }
  }

  function showStatus(msg, type) {
    qrStatus.textContent = msg;
    qrStatus.className = 'status ' + type;
    qrStatus.classList.remove('hidden');
  }

  // ── Manual Entry ──
  formManual.addEventListener('submit', e => {
    e.preventDefault();
    const issuer = document.getElementById('input-issuer').value.trim();
    const account = document.getElementById('input-account').value.trim();
    const secret = document.getElementById('input-secret').value.trim().replace(/\s/g, '').toUpperCase();
    if (!issuer || !secret) return;
    addAccount({ issuer, account, secret, period: 30, digits: 6 });
    resetAddForm();
    showView(viewList);
  });

  function resetAddForm() {
    formManual.reset();
    qrFile.value = '';
    qrStatus.classList.add('hidden');
    inputImport.value = '';
    importStatus.classList.add('hidden');
  }

  // ── Import ──
  btnImport.addEventListener('click', async () => {
    const raw = inputImport.value.trim();
    if (!raw) return;
    try {
      let data;
      const parsed = JSON.parse(raw);

      // Handle encrypted backup
      if (parsed && parsed.encrypted && parsed.vault) {
        const pin = prompt('Enter the PIN used to encrypt this backup:');
        if (!pin) return;
        try {
          data = await Vault.decrypt(parsed.vault, pin);
        } catch {
          showImportStatus('Failed to decrypt. Wrong PIN?', 'error');
          return;
        }
        // Encrypted backup stores full account objects
        let imported = 0;
        for (const acc of data) {
          const exists = accounts.some(a => a.secret === acc.secret && a.issuer === acc.issuer);
          if (exists) continue;
          accounts.push({ ...acc, id: acc.id || crypto.randomUUID() });
          imported++;
        }
        await saveAccounts();
        if (imported === 0) showImportStatus('No new accounts (all duplicates)', 'error');
        else {
          showImportStatus(`Imported ${imported} account${imported > 1 ? 's' : ''}!`, 'success');
          setTimeout(() => showView(viewList), 800);
        }
        return;
      }

      // Plain JSON array
      data = parsed;
      if (!Array.isArray(data) || data.length === 0) throw new Error('Expected a non-empty JSON array');
      let imported = 0;
      for (const entry of data) {
        if (!Array.isArray(entry) || entry.length < 2) continue;
        const [issuer, secret] = entry;
        if (!issuer || !secret) continue;
        const secretClean = secret.replace(/\s/g, '').toUpperCase();
        const exists = accounts.some(a => a.secret === secretClean && a.issuer === issuer);
        if (exists) continue;
        addAccount({ issuer: issuer.trim(), account: entry[2] ? entry[2].trim() : '', secret: secretClean, period: 30, digits: 6 });
        imported++;
      }
      if (imported === 0) showImportStatus('No new accounts to import', 'error');
      else {
        showImportStatus(`Imported ${imported} account${imported > 1 ? 's' : ''}!`, 'success');
        setTimeout(() => showView(viewList), 800);
      }
    } catch (err) {
      showImportStatus('Invalid JSON: ' + err.message, 'error');
    }
  });

  function showImportStatus(msg, type) {
    importStatus.textContent = msg;
    importStatus.className = 'status ' + type;
    importStatus.classList.remove('hidden');
  }

  // ── Account CRUD ──
  function addAccount(data) {
    accounts.push({
      id: crypto.randomUUID(),
      issuer: data.issuer,
      account: data.account || '',
      secret: data.secret,
      period: data.period || 30,
      digits: data.digits || 6,
      createdAt: Date.now(),
    });
    saveAccounts();
  }

  function deleteAccount(id) {
    accounts = accounts.filter(a => a.id !== id);
    saveAccounts();
  }

  function updateAccount(id, updates) {
    const acc = accounts.find(a => a.id === id);
    if (acc) { Object.assign(acc, updates); saveAccounts(); }
  }

  // ── Edit View ──
  function openEdit(id) {
    const acc = accounts.find(a => a.id === id);
    if (!acc) return;
    document.getElementById('edit-id').value = acc.id;
    document.getElementById('edit-issuer').value = acc.issuer;
    document.getElementById('edit-account').value = acc.account;
    showView(viewEdit);
  }

  formEdit.addEventListener('submit', e => {
    e.preventDefault();
    const id = document.getElementById('edit-id').value;
    updateAccount(id, {
      issuer: document.getElementById('edit-issuer').value.trim(),
      account: document.getElementById('edit-account').value.trim(),
    });
    showView(viewList);
  });

  btnDelete.addEventListener('click', () => {
    const id = document.getElementById('edit-id').value;
    if (confirm('Delete this account? This cannot be undone.')) {
      deleteAccount(id);
      showView(viewList);
    }
  });

  // ── Drag & Drop Reorder ──
  let draggedId = null;

  function setupDragListeners() {
    accountsList.querySelectorAll('.account-card').forEach(card => {
      card.setAttribute('draggable', 'true');

      card.addEventListener('dragstart', e => {
        draggedId = card.dataset.id;
        card.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
      });

      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        accountsList.querySelectorAll('.drag-over').forEach(c => c.classList.remove('drag-over'));
        draggedId = null;
      });

      card.addEventListener('dragover', e => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (card.dataset.id !== draggedId) {
          accountsList.querySelectorAll('.drag-over').forEach(c => c.classList.remove('drag-over'));
          card.classList.add('drag-over');
        }
      });

      card.addEventListener('dragleave', () => card.classList.remove('drag-over'));

      card.addEventListener('drop', e => {
        e.preventDefault();
        card.classList.remove('drag-over');
        if (!draggedId || card.dataset.id === draggedId) return;
        const fromIdx = accounts.findIndex(a => a.id === draggedId);
        const toIdx = accounts.findIndex(a => a.id === card.dataset.id);
        if (fromIdx === -1 || toIdx === -1) return;
        const [moved] = accounts.splice(fromIdx, 1);
        accounts.splice(toIdx, 0, moved);
        saveAccounts();
        renderAccounts();
      });
    });
  }

  // ── Rendering ──
  async function renderAccounts() {
    let filtered = accounts;
    if (searchQuery) {
      filtered = accounts.filter(a =>
        a.issuer.toLowerCase().includes(searchQuery) ||
        a.account.toLowerCase().includes(searchQuery)
      );
    }

    if (filtered.length === 0) {
      accountsList.innerHTML = '';
      if (searchQuery) {
        emptyState.querySelector('p').textContent = 'No matching accounts';
        emptyState.querySelector('.sub').textContent = 'Try a different search term';
        emptyState.classList.remove('hidden');
      } else if (accounts.length === 0) {
        emptyState.querySelector('p').textContent = 'No accounts yet';
        emptyState.querySelector('.sub').innerHTML = 'Click <strong>+</strong> to add your first 2FA account';
        emptyState.classList.remove('hidden');
      } else {
        emptyState.classList.add('hidden');
      }
      return;
    }

    emptyState.classList.add('hidden');

    const period = 30;
    const remaining = OTP.getSecondsRemaining(period);
    const circumference = 2 * Math.PI * 10;
    const dashOffset = circumference * (1 - remaining / period);

    const fragment = document.createDocumentFragment();
    
    // Safely create elements to avoid innerHTML parsing of user input
    for (const acc of filtered) {
        const code = await OTP.generateTOTP(acc.secret, acc.period, acc.digits);
        const formatted = code.slice(0, 3) + ' ' + code.slice(3);
        const svc = ServiceIcons.get(acc.issuer);
        const avatarBg = svc ? svc.color : 'var(--primary)';
        const avatarText = svc ? svc.icon : acc.issuer.charAt(0).toUpperCase();
        const urgentClass = remaining <= 5 ? ' urgent' : '';

        const card = document.createElement('div');
        card.className = 'account-card';
        card.dataset.id = acc.id;

        const top = document.createElement('div');
        top.className = 'account-top';

        const info = document.createElement('div');
        info.className = 'account-info';

        const avatar = document.createElement('div');
        avatar.className = 'account-avatar';
        avatar.style.background = avatarBg;
        if (svc) {
            avatar.innerHTML = avatarText;
        } else {
            avatar.textContent = avatarText;
        }

        const names = document.createElement('div');
        names.className = 'account-names';

        const issuerDiv = document.createElement('div');
        issuerDiv.className = 'account-issuer';
        issuerDiv.textContent = acc.issuer;
        names.appendChild(issuerDiv);

        if (acc.account) {
            const accNameDiv = document.createElement('div');
            accNameDiv.className = 'account-name';
            accNameDiv.textContent = acc.account;
            names.appendChild(accNameDiv);
        }

        info.appendChild(avatar);
        info.appendChild(names);

        const editBtn = document.createElement('button');
        editBtn.className = 'account-edit';
        editBtn.dataset.edit = acc.id;
        editBtn.title = 'Edit';
        editBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 20 20" fill="none"><path d="M14.5 3.5l2 2L7 15H5v-2L14.5 3.5z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
        editBtn.addEventListener('click', e => { e.stopPropagation(); openEdit(acc.id); });

        top.appendChild(info);
        top.appendChild(editBtn);

        const bottom = document.createElement('div');
        bottom.className = 'account-bottom';

        const codeSpan = document.createElement('span');
        codeSpan.className = 'otp-code';
        codeSpan.textContent = formatted;

        const actions = document.createElement('div');
        actions.className = 'account-actions';

        const copyBtn = document.createElement('button');
        copyBtn.className = 'btn-copy';
        copyBtn.dataset.code = code;
        copyBtn.title = 'Copy code';
        copyBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 20 20" fill="none"><rect x="7" y="7" width="10" height="10" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M13 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" stroke="currentColor" stroke-width="1.5"/></svg> Copy`;
        copyBtn.addEventListener('click', e => { e.stopPropagation(); copyCode(copyBtn); });

        const timerSvgStr = `<svg class="timer-ring" viewBox="0 0 28 28"><circle class="bg" cx="14" cy="14" r="10"/><circle class="fg${urgentClass}" cx="14" cy="14" r="10" stroke-dasharray="${circumference}" stroke-dashoffset="${dashOffset}"/><text x="14" y="14">${remaining}</text></svg>`;
        
        actions.appendChild(copyBtn);
        actions.insertAdjacentHTML('beforeend', timerSvgStr);

        bottom.appendChild(codeSpan);
        bottom.appendChild(actions);

        card.appendChild(top);
        card.appendChild(bottom);

        fragment.appendChild(card);
    }

    accountsList.innerHTML = '';
    accountsList.appendChild(fragment);

    setupDragListeners();
  }

  async function copyCode(btn) {
    const code = btn.dataset.code;
    try {
      await navigator.clipboard.writeText(code);
      btn.classList.add('copied');
      const orig = btn.innerHTML;
      btn.innerHTML = `<svg width="12" height="12" viewBox="0 0 20 20" fill="none">
        <polyline points="4,10 8,14 16,6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg> Copied!`;
      setTimeout(() => { btn.classList.remove('copied'); btn.innerHTML = orig; }, 1500);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
  }

  // ── Timer ──
  function startUpdating() {
    stopUpdating();
    renderAccounts();
    updateInterval = setInterval(() => renderAccounts(), 1000);
  }

  function stopUpdating() {
    if (updateInterval) { clearInterval(updateInterval); updateInterval = null; }
  }

  // ── Init ──
  initLock();
})();
