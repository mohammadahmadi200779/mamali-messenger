/* ==========================================================================
   Mamali Messenger — chat & profile modals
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

/**
 * "New chat" modal with two tabs: start a direct chat or create a group.
 * deps: { online: Set<number>, onChatCreated(chat), onOpenChat(chatId) }
 */
export function openNewChatModal({ online, onChatCreated, onOpenChat }) {
  let tab = null;
  let busy = false;
  let closed = false;
  let searchTimer = null;
  let seq = 0;
  let users = [];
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

  const tabDirect = el(
    'button',
    { type: 'button', class: 'seg-btn', role: 'tab', 'aria-selected': 'false', onclick: () => switchTab('direct') },
    el('span', { class: 'ico', html: ICONS.user }),
    'گفتگوی دونفره'
  );
  const tabGroup = el(
    'button',
    { type: 'button', class: 'seg-btn', role: 'tab', 'aria-selected': 'false', onclick: () => switchTab('group') },
    el('span', { class: 'ico', html: ICONS.users }),
    'گروه جدید'
  );
  const seg = el('div', { class: 'seg', role: 'tablist' }, tabDirect, tabGroup);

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

  const searchInput = el('input', {
    class: 'input',
    type: 'search',
    placeholder: 'جستجو با نام یا نام کاربری…',
    'aria-label': 'جستجوی کاربر',
    autocomplete: 'off',
  });
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => fetchUsers(searchInput.value.trim()), 180);
  });

  const hint = el('p', { class: 'user-pick-hint hidden' }, 'اعضای گروه را انتخاب کنید (حداقل یک نفر).');
  const status = el('p', { class: 'modal-empty hidden', role: 'status' });
  const listEl = el('div', { class: 'user-list' });
  body.append(seg, groupFields, searchInput, hint, status, listEl);

  const cancelBtn = el('button', { type: 'button', class: 'btn btn-ghost' }, 'انصراف');
  const createBtn = el('button', { type: 'button', class: 'btn btn-primary' }, 'ساخت گروه');
  cancelBtn.addEventListener('click', () => shell.close());
  createBtn.addEventListener('click', createGroup);
  const foot = el('div', { class: 'modal-foot hidden' }, el('span', { class: 'spacer' }), cancelBtn, createBtn);
  modal.append(foot);

  function updateFoot() {
    createBtn.disabled = busy || !groupTitle.trim() || selected.size === 0;
    createBtn.textContent = busy
      ? 'لطفاً صبر کنید…'
      : selected.size
        ? `ساخت گروه (${fmtNum(selected.size)})`
        : 'ساخت گروه';
  }

  function setBusy(v) {
    busy = v;
    searchInput.disabled = v;
    groupTitleInput.disabled = v;
    tabDirect.disabled = v;
    tabGroup.disabled = v;
    cancelBtn.disabled = v;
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
    tabDirect.classList.toggle('active', tab === 'direct');
    tabGroup.classList.toggle('active', tab === 'group');
    tabDirect.setAttribute('aria-selected', String(tab === 'direct'));
    tabGroup.setAttribute('aria-selected', String(tab === 'group'));
    groupFields.classList.toggle('hidden', tab !== 'group');
    hint.classList.toggle('hidden', tab !== 'group');
    foot.classList.toggle('hidden', tab !== 'group');
    updateFoot();
    status.classList.add('hidden');
    listEl.replaceChildren();
    fetchUsers(searchInput.value.trim());
    setTimeout(() => (tab === 'group' ? groupTitleInput : searchInput).focus(), 30);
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

  function renderList() {
    listEl.replaceChildren();
    if (!users.length) {
      status.classList.remove('hidden');
      status.textContent = searchInput.value.trim()
        ? 'کاربری با این مشخصات پیدا نشد.'
        : 'هنوز کاربر دیگری ثبت‌نام نکرده است.';
      return;
    }
    status.classList.add('hidden');
    for (const u of users) {
      const isSelected = tab === 'group' && selected.has(u.id);
      const row = el('button', {
        type: 'button',
        class: `user-row${isSelected ? ' selected' : ''}`,
        dataset: { userId: String(u.id), name: u.displayName, seed: u.username },
      });
      const av = el('span');
      fillAvatar(av, { name: u.displayName, seed: u.username, size: 'md', online: online.has(u.id) });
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

  function toggleSelect(u, row) {
    if (selected.has(u.id)) selected.delete(u.id);
    else selected.set(u.id, u);
    row.classList.toggle('selected', selected.has(u.id));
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
 * Profile modal: edit display name & bio, or log out.
 * deps: { user, onUpdated(user), onLogout() }
 */
export function openProfileModal({ user, onUpdated, onLogout }) {
  let busy = false;
  const shell = openModalShell({ title: 'پروفایل من' });

  const av = el('span');
  fillAvatar(av, { name: user.displayName, seed: user.username, size: 'xl' });
  const top = el(
    'div',
    { class: 'profile-top' },
    av,
    el(
      'div',
      { class: 'profile-meta' },
      el('strong', {}, user.displayName),
      el('span', {}, '@' + user.username)
    )
  );

  const nameInput = el('input', {
    class: 'input',
    type: 'text',
    maxlength: 40,
    'aria-label': 'نام نمایشی',
    autocomplete: 'name',
  });
  nameInput.value = user.displayName;

  const bioInput = el('textarea', {
    class: 'input',
    rows: 3,
    maxlength: 160,
    placeholder: 'چند کلمه درباره خودتان…',
    'aria-label': 'بیوگرافی',
  });
  bioInput.value = user.bio || '';

  const errEl = el('div', { class: 'form-error hidden', role: 'alert' });
  const hint = el(
    'p',
    { class: 'profile-hint' },
    el('span', { class: 'pf-ico', html: ICONS.shield }),
    'نام کاربری قابل تغییر نیست؛ سایر اطلاعات را می‌توانید ویرایش کنید.'
  );

  shell.body.append(
    top,
    el('div', { class: 'profile-field' }, el('label', { class: 'field-label' }, 'نام نمایشی'), nameInput),
    el('div', { class: 'profile-field' }, el('label', { class: 'field-label' }, 'بیوگرافی'), bioInput),
    hint,
    errEl
  );

  const logoutBtn = el('button', {
    type: 'button',
    class: 'btn btn-danger-ghost',
    html: ICONS.logout,
  });
  logoutBtn.append(el('span', {}, 'خروج از حساب'));
  const cancelBtn = el('button', { type: 'button', class: 'btn btn-ghost' }, 'انصراف');
  const saveBtn = el('button', { type: 'button', class: 'btn btn-primary' }, 'ذخیره تغییرات');
  shell.modal.append(
    el('div', { class: 'modal-foot' }, logoutBtn, el('span', { class: 'spacer' }), cancelBtn, saveBtn)
  );

  function showErr(msg) {
    errEl.textContent = msg;
    errEl.classList.remove('hidden');
  }

  function setBusy(v) {
    busy = v;
    saveBtn.disabled = v;
    cancelBtn.disabled = v;
    logoutBtn.disabled = v;
    nameInput.disabled = v;
    bioInput.disabled = v;
    saveBtn.textContent = v ? 'در حال ذخیره…' : 'ذخیره تغییرات';
  }

  cancelBtn.addEventListener('click', () => shell.close());

  saveBtn.addEventListener('click', async () => {
    if (busy) return;
    errEl.classList.add('hidden');
    const displayName = nameInput.value.trim().replace(/\s+/g, ' ');
    const bio = bioInput.value.trim();
    if (!displayName) return showErr('نام نمایشی نمی‌تواند خالی باشد.');
    if (displayName.length > 40) return showErr('نام نمایشی حداکثر ۴۰ کاراکتر می‌تواند باشد.');
    if (bio.length > 160) return showErr('بیوگرافی حداکثر ۱۶۰ کاراکتر می‌تواند باشد.');
    setBusy(true);
    try {
      const data = await api('/api/me', { method: 'PATCH', body: { displayName, bio } });
      onUpdated(data.user);
      shell.close();
      toast('پروفایل با موفقیت به‌روزرسانی شد.', 'success');
    } catch (err) {
      showErr(err.message);
      setBusy(false);
    }
  });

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

  setTimeout(() => {
    nameInput.focus();
    nameInput.select?.();
  }, 40);
}
