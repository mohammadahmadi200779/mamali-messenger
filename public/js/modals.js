/* ==========================================================================
   Mamali Messenger — chat, profile & password-recovery modals
   ========================================================================== */
import {
  api,
  el,
  fillAvatar,
  fmtNum,
  ICONS,
  openModalShell,
  confirmDialog,
  toast,
} from './ui.js';

/** Fill a user avatar including the uploaded profile photo. */
export function fillUserAvatar(node, user, extras = {}) {
  fillAvatar(node, {
    name: user?.displayName || 'کاربر',
    seed: user?.username || 'unknown',
    avatar: user?.avatar || '',
    ...extras,
  });
}

/**
 * "New chat" modal with three tabs: direct chat, group, channel.
 * Users are only fetched after typing a search query (never listed by default).
 * deps: { online: Set<number>, onChatCreated(chat), onOpenChat(chatId) }
 */
export function openNewChatModal({ online, onChatCreated, onOpenChat }) {
  let tab = null;
  let busy = false;
  let closed = false;
  let searchTimer = null;
  let seq = 0;
  let users = [];
  let channels = [];
  const selected = new Map();
  let groupTitle = '';

  const shell = openModalShell({
    title: 'گفتگوی جدید',
    onClose: () => {
      closed = true;
      clearTimeout(searchTimer);
      seq += 1;
    },
  });
  const { modal, body } = shell;

  const mkTab = (key, icon, label) =>
    el(
      'button',
      { type: 'button', class: 'seg-btn', role: 'tab', 'aria-selected': 'false', onclick: () => switchTab(key) },
      el('span', { class: 'ico', html: icon }),
      label
    );
  const tabDirect = mkTab('direct', ICONS.user, 'دونفره');
  const tabGroup = mkTab('group', ICONS.users, 'گروه');
  const tabChannel = mkTab('channel', ICONS.megaphone, 'کانال');
  const tabs = { direct: tabDirect, group: tabGroup, channel: tabChannel };
  const seg = el('div', { class: 'seg seg-3', role: 'tablist' }, tabDirect, tabGroup, tabChannel);

  // ----- group fields -----
  const groupTitleInput = el('input', {
    class: 'input',
    type: 'text',
    maxlength: 60,
    placeholder: 'مثلاً: تیم پروژه',
    'aria-label': 'نام گروه',
    autocomplete: 'off',
  });
  groupTitleInput.addEventListener('input', () => {
    groupTitle = groupTitleInput.value;
    updateFoot();
  });
  const groupFields = el(
    'div',
    { class: 'group-fields hidden' },
    el('label', { class: 'field-label' }, 'نام گروه'),
    groupTitleInput
  );

  // ----- channel fields -----
  const channelTitleInput = el('input', {
    class: 'input',
    type: 'text',
    maxlength: 60,
    placeholder: 'مثلاً: اخبار پروژه',
    'aria-label': 'نام کانال',
    autocomplete: 'off',
    oninput: () => updateFoot(),
  });
  const channelDescInput = el('input', {
    class: 'input',
    type: 'text',
    maxlength: 300,
    placeholder: 'توضیح کوتاه دربارهٔ کانال (اختیاری)',
    'aria-label': 'توضیح کانال',
    autocomplete: 'off',
  });
  const createChannelBtn = el('button', { type: 'button', class: 'btn btn-primary btn-block' }, 'ساخت کانال جدید');
  createChannelBtn.addEventListener('click', createChannel);
  const channelFields = el(
    'div',
    { class: 'group-fields channel-fields hidden' },
    el('label', { class: 'field-label' }, 'ساخت کانال جدید'),
    channelTitleInput,
    channelDescInput,
    createChannelBtn,
    el('div', { class: 'channel-sep' }, el('span', {}, 'یا عضویت در کانال‌های عمومی'))
  );

  const searchInput = el('input', {
    class: 'input',
    type: 'search',
    placeholder: 'جستجو با نام یا نام کاربری…',
    'aria-label': 'جستجوی کاربر',
    autocomplete: 'off',
  });
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(refresh, 180);
  });

  const chips = el('div', { class: 'pick-chips hidden', 'aria-label': 'اعضای انتخاب‌شده' });
  const hint = el('p', { class: 'user-pick-hint hidden' }, 'اعضای گروه را انتخاب کنید (حداقل یک نفر).');
  const status = el('p', { class: 'modal-empty hidden', role: 'status' });
  const listEl = el('div', { class: 'user-list' });
  body.append(seg, groupFields, channelFields, searchInput, chips, hint, status, listEl);

  const cancelBtn = el('button', { type: 'button', class: 'btn btn-ghost' }, 'انصراف');
  const createBtn = el('button', { type: 'button', class: 'btn btn-primary' }, 'ساخت گروه');
  cancelBtn.addEventListener('click', () => shell.close());
  createBtn.addEventListener('click', createGroup);
  const foot = el('div', { class: 'modal-foot hidden' }, el('span', { class: 'spacer' }), cancelBtn, createBtn);
  modal.append(foot);

  function renderChips() {
    chips.replaceChildren();
    chips.classList.toggle('hidden', tab !== 'group' || selected.size === 0);
    for (const u of selected.values()) {
      const chip = el(
        'button',
        { type: 'button', class: 'pick-chip', title: 'حذف از گروه' },
        el('span', {}, u.displayName),
        el('span', { class: 'chip-x', html: ICONS.x })
      );
      chip.addEventListener('click', () => {
        selected.delete(u.id);
        const row = listEl.querySelector(`.user-row[data-user-id="${u.id}"]`);
        if (row) row.classList.remove('selected');
        renderChips();
        updateFoot();
      });
      chips.append(chip);
    }
  }

  function updateFoot() {
    createBtn.disabled = busy || !groupTitle.trim() || selected.size === 0;
    createBtn.textContent = busy
      ? 'لطفاً صبر کنید…'
      : selected.size
        ? `ساخت گروه (${fmtNum(selected.size)})`
        : 'ساخت گروه';
    createChannelBtn.disabled = busy || !channelTitleInput.value.trim();
    createChannelBtn.textContent = busy ? 'لطفاً صبر کنید…' : 'ساخت کانال جدید';
    renderChips();
  }

  function setBusy(v) {
    busy = v;
    for (const node of [searchInput, groupTitleInput, channelTitleInput, channelDescInput, cancelBtn, createChannelBtn]) {
      node.disabled = v;
    }
    for (const t of Object.values(tabs)) t.disabled = v;
    listEl.querySelectorAll('button').forEach((b) => {
      b.disabled = v;
    });
    updateFoot();
  }

  function switchTab(next) {
    if (busy || tab === next) return;
    tab = next;
    selected.clear();
    seq += 1;
    users = [];
    channels = [];
    for (const [key, t] of Object.entries(tabs)) {
      t.classList.toggle('active', tab === key);
      t.setAttribute('aria-selected', String(tab === key));
    }
    groupFields.classList.toggle('hidden', tab !== 'group');
    channelFields.classList.toggle('hidden', tab !== 'channel');
    searchInput.classList.toggle('hidden', tab === 'channel');
    searchInput.placeholder = tab === 'group' ? 'جستجوی کاربر برای افزودن به گروه…' : 'جستجو با نام یا نام کاربری…';
    hint.classList.toggle('hidden', tab !== 'group');
    foot.classList.toggle('hidden', tab !== 'group');
    status.classList.add('hidden');
    listEl.replaceChildren();
    renderChips();
    updateFoot();
    refresh();
    setTimeout(() => (tab === 'group' ? groupTitleInput : searchInput).focus(), 30);
  }

  function refresh() {
    if (tab === 'channel') return fetchChannels();
    const q = searchInput.value.trim();
    if (!q) return showHint();
    return fetchUsers(q);
  }

  function showHint() {
    seq += 1;
    status.classList.remove('hidden');
    status.textContent =
      tab === 'group'
        ? 'برای افزودن عضو، نام یا نام کاربری او را جستجو کنید و از فهرست نتایج انتخاب کنید.'
        : 'برای شروع گفتگو، نام یا نام کاربری فرد مورد نظر را جستجو کنید.';
    listEl.replaceChildren();
  }

  async function fetchUsers(q) {
    const mySeq = ++seq;
    status.classList.remove('hidden');
    status.textContent = 'در حال جستجو…';
    listEl.replaceChildren();
    try {
      const data = await api(`/api/users?q=${encodeURIComponent(q)}`);
      if (closed || mySeq !== seq) return;
      users = data.users || [];
      renderList();
    } catch (err) {
      if (closed || mySeq !== seq) return;
      status.classList.remove('hidden');
      status.textContent = 'جستجو ناموفق بود: ' + err.message;
    }
  }

  async function fetchChannels() {
    const mySeq = ++seq;
    status.classList.remove('hidden');
    status.textContent = 'در حال بارگذاری کانال‌ها…';
    listEl.replaceChildren();
    try {
      const data = await api('/api/channels');
      if (closed || mySeq !== seq) return;
      channels = data.channels || [];
      renderChannels();
    } catch (err) {
      if (closed || mySeq !== seq) return;
      status.classList.remove('hidden');
      status.textContent = 'دریافت کانال‌ها ناموفق بود: ' + err.message;
    }
  }

  function renderList() {
    listEl.replaceChildren();
    if (!users.length) {
      status.classList.remove('hidden');
      status.textContent = 'کاربری با این مشخصات پیدا نشد.';
      return;
    }
    status.classList.add('hidden');
    for (const u of users) {
      const isSelected = tab === 'group' && selected.has(u.id);
      const row = el('button', {
        type: 'button',
        class: `user-row${isSelected ? ' selected' : ''}`,
        dataset: { userId: String(u.id), name: u.displayName, seed: u.username, avatar: u.avatar || '' },
      });
      const av = el('span');
      fillUserAvatar(av, u, { size: 'md', online: online.has(u.id) });
      row.append(
        av,
        el('span', { class: 'u-info' }, el('strong', {}, u.displayName), el('small', {}, '@' + u.username))
      );
      if (tab === 'group') row.append(el('span', { class: 'pick-mark', html: ICONS.smallCheck }));
      row.addEventListener('click', () => {
        if (busy || closed) return;
        if (tab === 'direct') startDirect(u);
        else toggleSelect(u, row);
      });
      listEl.append(row);
    }
  }

  function renderChannels() {
    listEl.replaceChildren();
    if (!channels.length) {
      status.classList.remove('hidden');
      status.textContent = 'هنوز کانالی ساخته نشده است؛ اولین کانال را شما بسازید!';
      return;
    }
    status.classList.add('hidden');
    for (const ch of channels) {
      const av = el('span');
      fillAvatar(av, { name: ch.title, seed: `channel-${ch.id}`, channel: true, size: 'md' });
      const btn = el(
        'button',
        { type: 'button', class: `btn btn-sm ${ch.joined ? 'btn-ghost' : 'btn-primary'}` },
        ch.joined ? 'باز کردن' : 'عضویت'
      );
      btn.addEventListener('click', () => joinChannel(ch));
      const row = el(
        'div',
        { class: 'user-row channel-row', dataset: { channelId: String(ch.id) } },
        av,
        el(
          'span',
          { class: 'u-info' },
          el('strong', {}, ch.title),
          el('small', {}, `${fmtNum(ch.memberCount)} عضو${ch.description ? ' • ' + ch.description : ''}`)
        ),
        btn
      );
      listEl.append(row);
    }
  }

  function toggleSelect(u, row) {
    if (selected.has(u.id)) selected.delete(u.id);
    else selected.set(u.id, u);
    row.classList.toggle('selected', selected.has(u.id));
    renderChips();
    updateFoot();
  }

  async function startDirect(u) {
    if (busy) return;
    setBusy(true);
    try {
      const data = await api('/api/chats/direct', { method: 'POST', body: { userId: u.id } });
      onChatCreated(data.chat);
      if (closed) return;
      shell.close();
      onOpenChat(data.chat.id);
    } catch (err) {
      toast(err.message, 'error');
      if (!closed) setBusy(false);
    }
  }

  async function joinChannel(ch) {
    if (busy) return;
    setBusy(true);
    try {
      let chatId = ch.id;
      if (!ch.joined) {
        const data = await api(`/api/channels/${ch.id}/join`, { method: 'POST' });
        onChatCreated(data.chat);
        chatId = data.chat.id;
      }
      if (closed) return;
      shell.close();
      onOpenChat(chatId);
    } catch (err) {
      toast(err.message, 'error');
      if (!closed) setBusy(false);
    }
  }

  async function createChannel() {
    if (busy) return;
    const title = channelTitleInput.value.trim();
    if (!title) {
      toast('نام کانال را وارد کنید.', 'error');
      channelTitleInput.focus();
      return;
    }
    setBusy(true);
    try {
      const data = await api('/api/chats/channel', {
        method: 'POST',
        body: { title, description: channelDescInput.value.trim() },
      });
      onChatCreated(data.chat);
      if (closed) return;
      shell.close();
      onOpenChat(data.chat.id);
      toast('کانال ساخته شد؛ حالا می‌توانید پیام منتشر کنید. 📣', 'success');
    } catch (err) {
      toast(err.message, 'error');
      if (!closed) setBusy(false);
    }
  }

  async function createGroup() {
    if (busy) return;
    const title = groupTitle.trim();
    if (!title) {
      toast('نام گروه را وارد کنید.', 'error');
      groupTitleInput.focus();
      return;
    }
    if (!selected.size) {
      toast('حداقل یک عضو برای گروه انتخاب کنید.', 'error');
      return;
    }
    setBusy(true);
    try {
      const data = await api('/api/chats/group', {
        method: 'POST',
        body: { title, memberIds: [...selected.keys()] },
      });
      onChatCreated(data.chat);
      if (closed) return;
      shell.close();
      onOpenChat(data.chat.id);
    } catch (err) {
      toast(err.message, 'error');
      if (!closed) setBusy(false);
    }
  }

  switchTab('direct');
}

/**
 * Profile / settings modal: photo, name & bio, security questions, 2-step login, logout.
 * deps: { user, onUpdated(user), onLogout() }
 */
export function openProfileModal({ user, onUpdated, onLogout }) {
  let busy = false;
  let current = { ...user };
  const shell = openModalShell({ title: 'پروفایل و امنیت' });

  // ----- header -----
  const av = el('span');
  const avatarPreview = () => fillUserAvatar(av, current, { size: 'xl' });
  avatarPreview();
  const top = el(
    'div',
    { class: 'profile-top' },
    av,
    el(
      'div',
      { class: 'profile-meta' },
      el('strong', {}, current.displayName),
      el('span', {}, '@' + current.username)
    )
  );

  // ----- avatar upload -----
  const fileInput = el('input', {
    type: 'file',
    accept: 'image/jpeg,image/png,image/webp',
    class: 'sr-only',
    'aria-label': 'انتخاب عکس پروفایل',
  });
  const pickBtn = el('button', { type: 'button', class: 'btn btn-sm btn-ghost' }, 'تغییر عکس');
  const removeBtn = el('button', { type: 'button', class: 'btn btn-sm btn-danger-ghost' }, 'حذف عکس');
  const uploadMsg = el('span', { class: 'profile-hint small' });
  pickBtn.addEventListener('click', () => fileInput.click());
  const avatarBox = el('div', { class: 'avatar-edit' }, pickBtn, removeBtn, fileInput, uploadMsg);
  // Move avatar into the edit row for a clearer settings layout
  top.replaceChildren(
    el('div', { class: 'avatar-edit-col' }, av, avatarBox),
    el(
      'div',
      { class: 'profile-meta' },
      el('strong', {}, current.displayName),
      el('span', {}, '@' + current.username),
      uploadMsg
    )
  );

  async function resizeImage(file) {
    const bitmap = await createImageBitmap(file);
    const max = 256;
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
  }

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      uploadMsg.textContent = 'فقط تصویر JPEG، PNG یا WebP مجاز است.';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      uploadMsg.textContent = 'حجم عکس حداکثر ۵ مگابایت باشد.';
      return;
    }
    uploadMsg.textContent = 'در حال آماده‌سازی عکس…';
    try {
      const blob = await resizeImage(file);
      if (!blob) throw new Error('resize');
      uploadMsg.textContent = 'در حال بارگذاری…';
      const res = await fetch('/api/me/avatar', {
        method: 'POST',
        headers: { 'Content-Type': 'image/jpeg' },
        body: blob,
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message || 'بارگذاری عکس ناموفق بود.');
      current = { ...current, ...data.user };
      applyUser();
      pickBtn.textContent = 'تغییر عکس';
      uploadMsg.textContent = 'عکس پروفایل به‌روزرسانی شد.';
      toast('عکس پروفایل ذخیره شد.', 'success');
    } catch (err) {
      uploadMsg.textContent = err.message === 'resize' ? 'این تصویر قابل پردازش نیست.' : err.message;
    }
  });

  removeBtn.addEventListener('click', async () => {
    removeBtn.disabled = true;
    try {
      const data = await api('/api/me/avatar', { method: 'DELETE' });
      current = { ...current, ...data.user };
      applyUser();
      uploadMsg.textContent = 'عکس پروفایل حذف شد.';
    } catch (err) {
      uploadMsg.textContent = err.message;
    } finally {
      removeBtn.disabled = false;
    }
  });

  function applyUser() {
    avatarPreview();
    const meta = top.querySelector('.profile-meta');
    if (meta) {
      const strong = meta.querySelector('strong');
      if (strong) strong.textContent = current.displayName;
    }
    onUpdated(current);
  }

  // ----- name & bio -----
  const nameInput = el('input', {
    class: 'input',
    type: 'text',
    maxlength: 40,
    'aria-label': 'نام نمایشی',
    autocomplete: 'name',
    value: current.displayName,
  });
  const bioInput = el('textarea', {
    class: 'input',
    rows: 2,
    maxlength: 160,
    placeholder: 'چند کلمه درباره خودتان…',
    'aria-label': 'بیوگرافی',
  });
  bioInput.value = current.bio || '';

  const errEl = el('div', { class: 'form-error hidden', role: 'alert' });
  const profileHint = el(
    'p',
    { class: 'profile-hint' },
    el('span', { class: 'pf-ico', html: ICONS.shield }),
    'نام کاربری قابل تغییر نیست؛ سایر اطلاعات را می‌توانید ویرایش کنید.'
  );

  const saveBtn = el('button', { type: 'button', class: 'btn btn-primary' }, 'ذخیره تغییرات');
  const nameBioSection = el(
    'div',
    { class: 'profile-section' },
    el('h4', { class: 'ps-title' }, 'اطلاعات پروفایل'),
    el('div', { class: 'profile-field' }, el('label', { class: 'field-label' }, 'نام نمایشی'), nameInput),
    el('div', { class: 'profile-field' }, el('label', { class: 'field-label' }, 'بیوگرافی'), bioInput),
    el('div', { class: 'ps-actions' }, saveBtn),
    profileHint,
    errEl
  );

  function showErr(msg) {
    errEl.textContent = msg;
    errEl.classList.remove('hidden');
  }

  saveBtn.addEventListener('click', async () => {
    if (busy) return;
    errEl.classList.add('hidden');
    const displayName = nameInput.value.trim().replace(/\s+/g, ' ');
    const bio = bioInput.value.trim();
    if (!displayName) return showErr('نام نمایشی نمی‌تواند خالی باشد.');
    if (displayName.length > 40) return showErr('نام نمایشی حداکثر ۴۰ کاراکتر می‌تواند باشد.');
    if (bio.length > 160) return showErr('بیوگرافی حداکثر ۱۶۰ کاراکتر می‌تواند باشد.');
    saveBtn.disabled = true;
    saveBtn.textContent = 'در حال ذخیره…';
    try {
      const data = await api('/api/me', { method: 'PATCH', body: { displayName, bio } });
      current = { ...current, ...data.user };
      applyUser();
      toast('پروفایل با موفقیت به‌روزرسانی شد.', 'success');
    } catch (err) {
      showErr(err.message);
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'ذخیره تغییرات';
    }
  });

  // ----- security questions -----
  const qDefs = [
    ['birth_date', 'تاریخ تولد', 'مثلاً ۱۳۷۰/۰۵/۱۲'],
    ['father_name', 'نام پدر', 'مثلاً احمد'],
    ['birth_city', 'شهر تولد', 'مثلاً تهران'],
  ];
  const qInputs = {};
  const secErr = el('div', { class: 'form-error hidden', role: 'alert' });
  const secBtn = el('button', { type: 'button', class: 'btn btn-sm btn-ghost' }, 'ذخیره سؤال‌های امنیتی');
  const secBody = el('div', { class: 'profile-section' });
  secBody.append(
    el('h4', { class: 'ps-title' }, 'سؤال‌های امنیتی برای بازیابی رمز عبور'),
    el(
      'p',
      { class: 'profile-hint small' },
      'حداقل دو سؤال را پاسخ دهید. پاسخ‌ها رمزنگاری‌شده ذخیره می‌شوند و برای بازیابی رمز عبور به کار می‌روند. با ذخیرهٔ دوباره، پاسخ‌های قبلی جایگزین می‌شوند.'
    )
  );
  for (const [id, label, ph] of qDefs) {
    const input = el('input', {
      class: 'input',
      type: 'text',
      maxlength: 80,
      placeholder: ph,
      'aria-label': label,
      autocomplete: 'off',
    });
    qInputs[id] = input;
    secBody.append(el('div', { class: 'profile-field' }, el('label', { class: 'field-label' }, label), input));
  }
  secBody.append(el('div', { class: 'ps-actions' }, secBtn), secErr);
  secBtn.addEventListener('click', async () => {
    secErr.classList.add('hidden');
    const security = {};
    for (const [id] of qDefs) {
      const v = qInputs[id].value.trim();
      if (v) security[id] = v;
    }
    if (Object.keys(security).length < 2) {
      secErr.textContent = 'لطفاً حداقل دو سؤال امنیتی را پاسخ دهید.';
      secErr.classList.remove('hidden');
      return;
    }
    secBtn.disabled = true;
    try {
      await api('/api/me', { method: 'PATCH', body: { security } });
      for (const id of Object.keys(qInputs)) qInputs[id].value = '';
      toast('سؤال‌های امنیتی ذخیره شد.', 'success');
    } catch (err) {
      secErr.textContent = err.message;
      secErr.classList.remove('hidden');
    } finally {
      secBtn.disabled = false;
    }
  });

  // ----- two-factor authentication -----
  const tfaSection = el('div', { class: 'profile-section' });
  const tfaErr = el('div', { class: 'form-error hidden', role: 'alert' });
  tfaSection.append(el('h4', { class: 'ps-title' }, 'ورود دو مرحله‌ای (2FA)'));
  const tfaContainer = el('div', { class: 'tfa-box' });
  tfaSection.append(tfaContainer, tfaErr);
  tfaErr.classList.add('hidden');

  function tfaError(msg) {
    tfaErr.textContent = msg;
    tfaErr.classList.toggle('hidden', !msg);
  }

  function setTwoFactor(enabled) {
    current = { ...current, twoFactorEnabled: enabled };
    onUpdated(current);
    renderTfa();
  }

  function renderTfa() {
    tfaContainer.replaceChildren();
    tfaError('');
    if (current.twoFactorEnabled) {
      tfaContainer.append(
        el(
          'p',
          { class: 'profile-hint small' },
          el('span', { class: 'tfa-on' }, 'فعال است'),
          ' هنگام ورود، علاوه بر رمز عبور، کد ۶ رقمی برنامهٔ احراز هویت (Google Authenticator، Aegis، 1Password و…) خواسته می‌شود.'
        )
      );
      const code = el('input', {
        class: 'input code-input',
        type: 'text',
        inputmode: 'numeric',
        maxlength: 7,
        placeholder: 'کد ۶ رقمی فعلی',
        'aria-label': 'کد فعلی برنامهٔ احراز هویت',
        autocomplete: 'one-time-code',
      });
      const off = el('button', { type: 'button', class: 'btn btn-sm btn-danger-ghost' }, 'غیرفعال‌سازی');
      off.addEventListener('click', async () => {
        tfaError('');
        off.disabled = true;
        try {
          await api('/api/me/2fa/disable', { method: 'POST', body: { code: code.value.trim() } });
          setTwoFactor(false);
          toast('ورود دو مرحله‌ای غیرفعال شد.', 'success');
        } catch (err) {
          tfaError(err.message);
          off.disabled = false;
        }
      });
      tfaContainer.append(el('div', { class: 'tfa-row' }, code, off));
    } else {
      const start = el('button', { type: 'button', class: 'btn btn-sm btn-ghost' }, 'راه‌اندازی ورود دو مرحله‌ای');
      start.addEventListener('click', async () => {
        tfaError('');
        start.disabled = true;
        try {
          const data = await api('/api/me/2fa/setup', { method: 'POST' });
          renderTfaSetup(data);
        } catch (err) {
          tfaError(err.message);
          start.disabled = false;
        }
      });
      tfaContainer.append(
        el('p', { class: 'profile-hint small' }, 'با فعال‌سازی، امنیت حساب شما در برابر حدس زدن رمز عبور بیشتر می‌شود.'),
        el('div', { class: 'ps-actions' }, start)
      );
    }
  }

  function renderTfaSetup({ secret, otpauth }) {
    tfaContainer.replaceChildren();
    const secretBox = el('code', { class: 'tfa-secret', dir: 'ltr' }, secret);
    const copyBtn = el('button', { type: 'button', class: 'btn btn-sm btn-ghost' }, 'کپی کلید');
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(secret);
        copyBtn.textContent = 'کپی شد ✓';
      } catch {
        copyBtn.textContent = 'کپی ناموفق بود';
      }
    });
    const uriBox = el('code', { class: 'tfa-uri', dir: 'ltr' }, otpauth);
    const code = el('input', {
      class: 'input code-input',
      type: 'text',
      inputmode: 'numeric',
      maxlength: 7,
      placeholder: 'کد ۶ رقمی',
      'aria-label': 'کد ۶ رقمی برنامهٔ احراز هویت',
      autocomplete: 'one-time-code',
    });
    const confirm = el('button', { type: 'button', class: 'btn btn-sm btn-primary' }, 'تأیید و فعال‌سازی');
    const cancel = el('button', { type: 'button', class: 'btn btn-sm btn-ghost' }, 'انصراف');
    cancel.addEventListener('click', () => renderTfa());
    confirm.addEventListener('click', async () => {
      tfaError('');
      confirm.disabled = true;
      try {
        await api('/api/me/2fa/enable', { method: 'POST', body: { code: code.value.trim() } });
        setTwoFactor(true);
        toast('ورود دو مرحله‌ای فعال شد. کد پشتیبان را در جای امن نگه دارید.', 'success');
      } catch (err) {
        tfaError(err.message);
        confirm.disabled = false;
      }
    });
    tfaContainer.append(
      el(
        'p',
        { class: 'profile-hint small' },
        '۱) برنامهٔ احراز هویت را باز کنید و کلید زیر را وارد کنید (یا پیوند otpauth را باز کنید). ۲) کد ۶ رقمی نمایش‌داده‌شده را وارد کنید.'
      ),
      el('div', { class: 'tfa-secret-row' }, secretBox, copyBtn),
      el('details', { class: 'tfa-details' }, el('summary', {}, 'نمایش پیوند otpauth'), uriBox),
      el('div', { class: 'tfa-row' }, code, confirm, cancel)
    );
    code.focus();
  }

  renderTfa();

  const logoutBtn = el('button', {
    type: 'button',
    class: 'btn btn-sm btn-danger-ghost',
    html: ICONS.logout,
  });
  logoutBtn.append(el('span', {}, 'خروج از حساب'));
  const cancelBtn = el('button', { type: 'button', class: 'btn btn-ghost' }, 'بستن');
  cancelBtn.addEventListener('click', () => shell.close());
  shell.modal.append(el('div', { class: 'modal-foot' }, logoutBtn, el('span', { class: 'spacer' }), cancelBtn));

  logoutBtn.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'خروج از حساب',
      message: 'آیا می‌خواهید از حساب کاربری خود خارج شوید؟',
      confirmText: 'خروج',
      cancelText: 'انصراف',
      danger: true,
    });
    if (!ok) return;
    shell.close();
    onLogout();
  });

  shell.body.append(top, nameBioSection, secBody, tfaSection);
  setTimeout(() => nameInput.focus(), 40);
}

/**
 * Password recovery modal using the user's security questions.
 * deps: { onDone(username) }
 */
export function openResetModal({ onDone } = {}) {
  const shell = openModalShell({ title: 'بازیابی رمز عبور' });
  let username = '';
  let busy = false;

  function renderStep1(message) {
    const input = el('input', {
      class: 'input',
      type: 'text',
      placeholder: 'نام کاربری (مثلاً sara)',
      'aria-label': 'نام کاربری',
      autocomplete: 'username',
      autocapitalize: 'none',
      spellcheck: 'false',
      dir: 'ltr',
    });
    input.value = username;
    const err = el('div', { class: 'form-error hidden', role: 'alert' });
    if (message) {
      err.textContent = message;
      err.classList.remove('hidden');
    }
    const next = el('button', { type: 'button', class: 'btn btn-primary' }, 'ادامه');
    const submit = async () => {
      if (busy) return;
      const name = input.value.trim().toLowerCase();
      if (!name) {
        err.textContent = 'نام کاربری را وارد کنید.';
        err.classList.remove('hidden');
        return;
      }
      busy = true;
      next.disabled = true;
      next.textContent = 'در حال بررسی…';
      try {
        const data = await api('/api/auth/reset/questions', { method: 'POST', body: { username: name } });
        username = name;
        renderStep2(data.questions || []);
      } catch (e) {
        err.textContent = e.message;
        err.classList.remove('hidden');
        next.disabled = false;
        next.textContent = 'ادامه';
      } finally {
        busy = false;
      }
    };
    next.addEventListener('click', submit);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submit();
    });
    shell.body.replaceChildren(
      el('p', { class: 'modal-text' }, 'نام کاربری خود را وارد کنید تا سؤال‌های امنیتی شما نمایش داده شود.'),
      el('div', { class: 'profile-field' }, el('label', { class: 'field-label' }, 'نام کاربری'), input),
      err
    );
    shell.modal.querySelector('.modal-foot')?.remove();
    shell.modal.append(el('div', { class: 'modal-foot' }, el('span', { class: 'spacer' }), next));
    setTimeout(() => input.focus(), 30);
  }

  function renderStep2(questions) {
    const answerInputs = questions.map((q) => {
      const input = el('input', {
        class: 'input',
        type: 'text',
        maxlength: 80,
        placeholder: 'پاسخ',
        'aria-label': q.label,
        autocomplete: 'off',
      });
      return { id: q.id, label: q.label, input };
    });
    const pw = el('input', {
      class: 'input',
      type: 'password',
      maxlength: 128,
      placeholder: 'حداقل ۶ کاراکتر',
      'aria-label': 'رمز عبور جدید',
      autocomplete: 'new-password',
    });
    const pw2 = el('input', {
      class: 'input',
      type: 'password',
      maxlength: 128,
      placeholder: 'تکرار رمز عبور جدید',
      'aria-label': 'تکرار رمز عبور جدید',
      autocomplete: 'new-password',
    });
    const err = el('div', { class: 'form-error hidden', role: 'alert' });
    const backup = el('button', { type: 'button', class: 'btn btn-ghost' }, 'بازگشت');
    backup.addEventListener('click', () => renderStep1());
    const submitBtn = el('button', { type: 'button', class: 'btn btn-primary' }, 'تغییر رمز عبور');
    submitBtn.addEventListener('click', async () => {
      if (busy) return;
      err.classList.add('hidden');
      const answers = {};
      for (const a of answerInputs) answers[a.id] = a.input.value.trim();
      if (Object.values(answers).some((v) => !v)) {
        err.textContent = 'لطفاً به همهٔ سؤال‌ها پاسخ دهید.';
        err.classList.remove('hidden');
        return;
      }
      if (pw.value.length < 6) {
        err.textContent = 'رمز عبور جدید باید حداقل ۶ کاراکتر باشد.';
        err.classList.remove('hidden');
        return;
      }
      if (pw.value !== pw2.value) {
        err.textContent = 'تکرار رمز عبور با رمز جدید یکسان نیست.';
        err.classList.remove('hidden');
        return;
      }
      busy = true;
      submitBtn.disabled = true;
      submitBtn.textContent = 'در حال تغییر…';
      try {
        await api('/api/auth/reset', {
          method: 'POST',
          body: { username, answers, newPassword: pw.value },
        });
        shell.close();
        toast('رمز عبور تغییر کرد؛ اکنون با رمز جدید وارد شوید.', 'success', 5000);
        onDone?.(username);
      } catch (e) {
        err.textContent = e.message;
        err.classList.remove('hidden');
        submitBtn.disabled = false;
        submitBtn.textContent = 'تغییر رمز عبور';
      } finally {
        busy = false;
      }
    });
    const nodes = [
      el('p', { class: 'modal-text' }, `بازیابی حساب «${username}»: به سؤال‌های امنیتی پاسخ دهید و رمز جدید انتخاب کنید.`),
    ];
    for (const a of answerInputs) {
      nodes.push(el('div', { class: 'profile-field' }, el('label', { class: 'field-label' }, a.label), a.input));
    }
    nodes.push(
      el('div', { class: 'profile-field' }, el('label', { class: 'field-label' }, 'رمز عبور جدید'), pw),
      el('div', { class: 'profile-field' }, el('label', { class: 'field-label' }, 'تکرار رمز عبور جدید'), pw2),
      err
    );
    shell.body.replaceChildren(...nodes);
    shell.modal.querySelector('.modal-foot')?.remove();
    shell.modal.append(el('div', { class: 'modal-foot' }, backup, el('span', { class: 'spacer' }), submitBtn));
    setTimeout(() => answerInputs[0]?.input.focus(), 30);
  }

  renderStep1();
}
