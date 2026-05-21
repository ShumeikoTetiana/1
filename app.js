'use strict';

const API_BASE = 'https://randomuser.me/api/';
const PER_PAGE = 30;
const KEY_USER = 'ff_user';
const KEY_FAV  = 'ff_favs';

const state = {
    users: [],
    filtered: [],
    page: 1,
    search: '',
    sort: '',
    gender: '',
    ageMin: '',
    ageMax: '',
    city: '',
    onlyFav: false,
    favs: [],
};


function getUser()       { try { return JSON.parse(localStorage.getItem(KEY_USER)); } catch { return null; } }
function saveUser(u)     { localStorage.setItem(KEY_USER, JSON.stringify(u)); }
function clearUser()     { localStorage.removeItem(KEY_USER); }
function loadFavs()      { try { return JSON.parse(localStorage.getItem(KEY_FAV)) || []; } catch { return []; } }
function saveFavs()      { localStorage.setItem(KEY_FAV, JSON.stringify(state.favs)); }

const $ = id => document.getElementById(id);
const authScreen   = $('auth-screen');
const appScreen    = $('app');
const cardsGrid    = $('cards-grid');
const paginationEl = $('pagination');
const loaderEl     = $('loader');
const statusEl     = $('status-msg');
const greeting     = $('user-greeting');

function showAuth() {
    authScreen.style.display = 'flex';
    appScreen.style.display  = 'none';
}

function showApp(user) {
    authScreen.style.display = 'none';
    appScreen.style.display  = 'block';
    greeting.textContent = 'Привіт, ' + user.name;
    if (state.users.length === 0) fetchUsers();
}

document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        $('tab-' + btn.dataset.tab).classList.add('active');
    });
});

$('login-btn').addEventListener('click', () => {
    const email = $('login-email').value.trim();
    const pass  = $('login-password').value.trim();
    const err   = $('login-error');
    if (!email || !pass) { err.textContent = 'Заповніть всі поля'; return; }
    if (!email.includes('@')) { err.textContent = 'Невірний email'; return; }
    err.textContent = '';
    const user = { name: email.split('@')[0], email };
    saveUser(user);
    showApp(user);
});

$('register-btn').addEventListener('click', () => {
    const name  = $('reg-name').value.trim();
    const email = $('reg-email').value.trim();
    const pass  = $('reg-password').value.trim();
    const err   = $('reg-error');
    if (!name || !email || !pass) { err.textContent = 'Заповніть всі поля'; return; }
    if (!email.includes('@')) { err.textContent = 'Невірний email'; return; }
    if (pass.length < 4) { err.textContent = 'Пароль мінімум 4 символи'; return; }
    err.textContent = '';
    const user = { name, email };
    saveUser(user);
    showApp(user);
});

$('logout-btn').addEventListener('click', () => {
    clearUser();
    state.users = [];
    state.filtered = [];
    cardsGrid.innerHTML = '';
    paginationEl.innerHTML = '';
    showAuth();
    history.pushState({}, '', location.pathname);
});

async function fetchUsers() {
    loaderEl.style.display = 'flex';
    statusEl.style.display = 'none';
    try {
        const res = await fetch(API_BASE + '?results=300&seed=lab10');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        state.users = data.results;
        applyAndRender();
    } catch (e) {
        showError('Помилка завантаження: ' + e.message);
    } finally {
        loaderEl.style.display = 'none';
    }
}

const bySearch = (users, q) => {
    if (!q) return users;
    const lq = q.toLowerCase();
    return users.filter(u =>
        (u.name.first + ' ' + u.name.last).toLowerCase().includes(lq) ||
        u.email.toLowerCase().includes(lq)
    );
};

const byGender = (users, g) => g ? users.filter(u => u.gender === g) : users;

const byAge = (users, min, max) => users.filter(u => {
    if (min && u.dob.age < +min) return false;
    if (max && u.dob.age > +max) return false;
    return true;
});

const byCity = (users, c) => {
    if (!c) return users;
    const lc = c.toLowerCase();
    return users.filter(u =>
        u.location.city.toLowerCase().includes(lc) ||
        u.location.country.toLowerCase().includes(lc)
    );
};

const sorted = (users, s) => {
    if (!s) return users;
    const arr = [...users];
    const map = {
        'name-asc':  (a,b) => (a.name.first+a.name.last).localeCompare(b.name.first+b.name.last),
        'name-desc': (a,b) => (b.name.first+b.name.last).localeCompare(a.name.first+a.name.last),
        'age-asc':   (a,b) => a.dob.age - b.dob.age,
        'age-desc':  (a,b) => b.dob.age - a.dob.age,
        'reg-asc':   (a,b) => new Date(a.registered.date) - new Date(b.registered.date),
        'reg-desc':  (a,b) => new Date(b.registered.date) - new Date(a.registered.date),
    };
    return map[s] ? arr.sort(map[s]) : arr;
};

function applyAndRender() {
    let u = state.users;
    if (state.onlyFav) u = u.filter(x => state.favs.includes(x.login.uuid));
    u = bySearch(u, state.search);
    u = byGender(u, state.gender);
    u = byAge(u, state.ageMin, state.ageMax);
    u = byCity(u, state.city);
    u = sorted(u, state.sort);
    state.filtered = u;
    const maxPage = Math.max(1, Math.ceil(u.length / PER_PAGE));
    if (state.page > maxPage) state.page = 1;
    renderCards();
    renderPagination();
    updateUrl();
}

function renderCards() {
    const slice = state.filtered.slice((state.page-1)*PER_PAGE, state.page*PER_PAGE);
    if (!slice.length) {
        cardsGrid.innerHTML = '<p class="empty">Нічого не знайдено</p>';
        return;
    }
    cardsGrid.innerHTML = slice.map(cardHTML).join('');
    cardsGrid.querySelectorAll('.fav-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.dataset.id;
            state.favs = state.favs.includes(id)
                ? state.favs.filter(f => f !== id)
                : [...state.favs, id];
            saveFavs();
            btn.classList.toggle('on', state.favs.includes(id));
            btn.title = state.favs.includes(id) ? 'Прибрати з обраних' : 'Додати в обрані';
        });
    });
}

function cardHTML(u) {
    const fav = state.favs.includes(u.login.uuid);
    return `<div class="card">
    <button class="fav-btn ${fav?'on':''}" data-id="${u.login.uuid}" title="${fav?'Прибрати':'Додати в обрані'}">★</button>
    <img src="${u.picture.large}" alt="${u.name.first}" loading="lazy"/>
    <div class="card-body">
      <strong>${u.name.first} ${u.name.last}</strong>
      <span>${u.dob.age} р. · ${u.gender==='male'?'♂':'♀'}</span>
      <span> ${u.phone}</span>
      <span> ${u.email}</span>
      <span> ${u.location.city}, ${u.location.country}</span>
    </div>
  </div>`;
}

function renderPagination() {
    const total = Math.ceil(state.filtered.length / PER_PAGE);
    if (total <= 1) { paginationEl.innerHTML = ''; return; }

    const nums = pageNumbers(state.page, total);
    paginationEl.innerHTML =
        btn('‹', state.page - 1, state.page === 1) +
        nums.map(n => n === '…' ? '<span class="page-dot">…</span>' : btn(n, n, false, n === state.page)).join('') +
        btn('›', state.page + 1, state.page === total);

    paginationEl.querySelectorAll('[data-p]').forEach(b => {
        b.addEventListener('click', () => {
            state.page = +b.dataset.p;
            renderCards();
            renderPagination();
            updateUrl();
            scrollTo({top:0, behavior:'smooth'});
        });
    });
}

const btn = (label, p, disabled, active=false) =>
    `<button class="pg${active?' active':''}" data-p="${p}" ${disabled?'disabled':''}>${label}</button>`;

function pageNumbers(cur, total) {
    if (total <= 7) return Array.from({length:total},(_,i)=>i+1);
    if (cur <= 4) return [1,2,3,4,5,'…',total];
    if (cur >= total-3) return [1,'…',total-4,total-3,total-2,total-1,total];
    return [1,'…',cur-1,cur,cur+1,'…',total];
}

function updateUrl() {
    const p = new URLSearchParams();
    if (state.search)  p.set('q', state.search);
    if (state.sort)    p.set('sort', state.sort);
    if (state.gender)  p.set('gender', state.gender);
    if (state.ageMin)  p.set('amin', state.ageMin);
    if (state.ageMax)  p.set('amax', state.ageMax);
    if (state.city)    p.set('city', state.city);
    if (state.page>1)  p.set('page', state.page);
    if (state.onlyFav) p.set('fav', '1');
    history.pushState({}, '', location.pathname + (p.toString() ? '?'+p : ''));
}

function readUrl() {
    const p = new URLSearchParams(location.search);
    state.search  = p.get('q')      || '';
    state.sort    = p.get('sort')   || '';
    state.gender  = p.get('gender') || '';
    state.ageMin  = p.get('amin')   || '';
    state.ageMax  = p.get('amax')   || '';
    state.city    = p.get('city')   || '';
    state.page    = +(p.get('page')) || 1;
    state.onlyFav = p.get('fav') === '1';

    $('search-input').value    = state.search;
    $('sort-select').value     = state.sort;
    $('filter-gender').value   = state.gender;
    $('filter-age-min').value  = state.ageMin;
    $('filter-age-max').value  = state.ageMax;
    $('filter-city').value     = state.city;
    $('fav-btn').classList.toggle('active', state.onlyFav);

    if (state.users.length) applyAndRender();
}

window.addEventListener('popstate', readUrl);

const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(()=>fn(...a), ms); }; };

$('search-input').addEventListener('input', debounce(e => { state.search = e.target.value.trim(); state.page=1; applyAndRender(); }, 350));
$('sort-select').addEventListener('change', e => { state.sort = e.target.value; state.page=1; applyAndRender(); });
$('filter-gender').addEventListener('change', e => { state.gender = e.target.value; state.page=1; applyAndRender(); });
$('filter-age-min').addEventListener('input', debounce(e => { state.ageMin = e.target.value; state.page=1; applyAndRender(); }, 400));
$('filter-age-max').addEventListener('input', debounce(e => { state.ageMax = e.target.value; state.page=1; applyAndRender(); }, 400));
$('filter-city').addEventListener('input', debounce(e => { state.city = e.target.value.trim(); state.page=1; applyAndRender(); }, 400));

$('reset-btn').addEventListener('click', () => {
    state.search=state.sort=state.gender=state.ageMin=state.ageMax=state.city='';
    state.onlyFav=false; state.page=1;
    $('search-input').value=$('sort-select').value=$('filter-gender').value=
        $('filter-age-min').value=$('filter-age-max').value=$('filter-city').value='';
    $('fav-btn').classList.remove('active');
    applyAndRender();
});

$('fav-btn').addEventListener('click', () => {
    state.onlyFav = !state.onlyFav;
    $('fav-btn').classList.toggle('active', state.onlyFav);
    state.page=1;
    applyAndRender();
});

let scrollLocked = false;
window.addEventListener('scroll', () => {
    if (scrollLocked) return;
    const { scrollTop, scrollHeight, clientHeight } = document.documentElement;
    if (scrollTop + clientHeight >= scrollHeight + 550) {
        const maxPage = Math.ceil(state.filtered.length / PER_PAGE);
        if (state.page < maxPage) {
            scrollLocked = true;
            state.page++;
            renderCards();
            renderPagination();
            updateUrl();
            setTimeout(() => { scrollLocked = false; }, 1000);
        }
    }
});


function showError(msg) {
    statusEl.textContent = msg;
    statusEl.style.display = 'block';
}

state.favs = loadFavs();
const user = getUser();
if (user) { showApp(user); readUrl(); }
else showAuth();